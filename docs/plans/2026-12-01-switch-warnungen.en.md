[English](2026-12-01-switch-warnungen.en.md) · [Deutsch](2026-12-01-switch-warnungen.md)

# Plan: Switch Alerts (1.55.0, Managed Switch part)

<!-- Keine IPs, MACs, Hostnamen echter Geräte, keine Community. -->

## Status

- **Status:** 2026-12-02 · **Phase:** implemented (W0–W5), merged with PR #101, delivered in 1.55.0
- **Base:** `origin/main` @ 810654e (v1.54.0). All line information below refers to this status.
- **User decisions (2026-12-01):** all recommendations accepted. F1 = 2 (broadcast 1000/s, multicast 5000/s, additional 20 × baseline), F2 = 1 (fixed in the code), F3 = 1 (storm as binary sensor + event, repair instructions only R1–R3), F4 = 1 (C not in 1.55.0), F5 = 1 (loop state every 120 s + immediately at the start of the storm). Version 1.55.0; Manifest version and CHANGELOG version heading is made by the release PR of the master.
- **Completed:** see section 16 (implementation status) · **Open:** C1–C4 (1.56.0), validation V1–V4 on the real device
- **Blockers:** none
- **Next step:** Validation V1-V4 on the real switch (read only), then C1-C4 (1.56.0)

Marking: **verified** = seen in the code of main or in the raw data/MIBs; **Assumption** = not yet proven; **Suggestion** = Draft for decision.

---

## 1. Problem and target behavior

The TL-SG3424 has been integrated since 1.54.0 (link, rates, error counter per port). What's missing is the part that **warns** the owner: a broadcast storm or network loop will paralyze everything in the home network in seconds (ESP devices, WiFi, Home Assistant itself), and today you only see increasing rates of this in HA on sensors that are off by default. Additionally, HA doesn't know if the switch even has loop protection.

After 1.55.0:

- **A:** For each port there are broadcast and multicast rates (packets/s) and storm detection with threshold, smoothing, minimum duration and hysteresis. A “broadcast storm” device sensor turns on when any port storms; plus an HA event at the start and end.
- **B:** HA shows whether loopback detection and spanning tree are on, which ports are protected and whether the switch is currently reporting a loop or has blocked a port. A repair notice appears if the switch has **no** loop protection, and one as long as it reports a loop.
- **C (Recommendation: 1.56.0):** The switch's private MAC table automatically maps routers to switch ports with origin "measured" next to "enlisted".

Error case: A failed additional query (protection status, MAC table) **does not** make the switch “unreachable” and does not affect the link/rates; their values ​​become “unknown.” A query after which the switch restarts is switched off.

**Non-targets:** No SNMP SET, ever (nor unlocking a port via `loopbackDetectionRecoverPort`). The integration does not enable Storm Control/STP (note only). No CPU/memory/temperature values ​​(not present via SNMP with this firmware, verified: `hostres.txt`, `entsensor.txt`, `ucd.txt` empty). No RMON evaluation (reason 5.4). No panel/frontend change in 1.55.0 (Reason 9, D7). No new options in the options dialog in 1.55.0 (thresholds fixed, see F2).

## 2. Acceptance criteria

- [ ] **AK1** For each port, `in_bcast_rate` and `in_mcast_rate` deliver packets/s from the 64-bit counters (`ifHCInBroadcastPkts` `.31.1.1.1.9`, `ifHCInMulticastPkts` `.31.1.1.1.8`); without 64-bit counter from `ifInBroadcastPkts`/`ifInMulticastPkts` (`.31.1.1.1.3`/`.2`). Unassignable values (first poll, restart, gap > 900 s, incomplete column, rate > 1.5 × line rate) are “unknown”, never 0.
- [ ] **AK2** The storm binary sensor of a port only turns on when the on condition (section 5.2) is met over a total measurement window of ≥ 60 s, and only turns off when the off condition ≥ 180 s applies. A single outlier poll does not switch. Tested with synthetic counter rows (stairs, peak, flutter, gap, restart).
- [ ] **AK3** Device sensor `storm` = on if at least one port is storming; Attribute `ports` names the port numbers. During transition, `openwrt_router_switch_storm_event` (`started`/`ended`, port, type, rate, threshold; no MAC, no community) fires.
- [ ] **AK4** For the TL-SG3424 (sysObjectID `1.3.6.1.4.1.11863.1.1.3`) the integration reads loopback detection (global + per port), STP status/mode, storm control per port and DoS protection globally, **only with GET/GETBULK**, and only on precisely named columns (no walk over a subtree).
- [ ] **AK5** Repair note `switch_no_loop_protection_<entry>` exactly according to rule R1 (section 6.3); disappears as soon as the rule no longer applies; remains unchanged for unknown data.
- [ ] **AK6** Repair note `switch_loop_detected_<entry>` as long as at least one port reports a loop or lock (rule R2); names the ports.
- [ ] **AK7** If an additional query fails (timeout, noSuchObject, broken answer), `reachable`, link and rates remain unaffected; the protection entities become “unknown”; Repeat with backoff up to 60 min.
- [ ] **AK8** If the switch restarts within 120 s after a private query (sysUpTime back), this type of query is switched off until the entry is reloaded and a repair note `switch_private_poll_suspended_<entry>` explains this.
- [ ] **AK9** The 221 unique_ids from 1.54.0 are unchanged (test `tests/test_unique_ids_snapshot_switch_v1540.py` keeps them as a frozen subset); the new IDs are also there.
- [ ] **AK10** Other switches (other sysObjectID) get A (if the ifX counters are there), but no B entities and no private queries.
- [ ] **AK11** Diagnosis contains the protection status (including DoS types) without community, without Portalias/sysName (redacted as before).
- [ ] **AK12** Nothing changes without a switch entry (router snapshot `test_unique_ids_snapshot_v1494`, mesh golden `mesh_no_switch_golden_v1540.json` unchanged).

## 3. Findings in the code (verified, main @ 810654e)

- `snmp_api.py:69` `MAX_ROWS_PER_TABLE = 64`: Cap per column. Enough for port columns (27 interfaces), **not** for the MAC table (measured 78 entries, capacity of the switch significantly larger). C needs its own cap.
- `snmp_api.py:164` `COUNTER_POLL_BUDGET` = 10 columns × 65 + 2 = 652; `tests/test_snmp_api.py:804–807` pins 652/526 and `MAX_VARBINDS_PER_POLL == COUNTER_POLL_BUDGET`. Two additional counter columns change these numbers (adjust test, aware).
- `snmp_api.py:825` `_async_walk_columns`: runs multiple columns in parallel with `max_reps = 32 // n`; no cycle between requests. `snmp_api.py:1114` `_rows_by_index` expects an index of **a** number (ifIndex). The MAC table has a 7-part index (6 MAC bytes + VLAN) → own index parser required.
- `snmp_api.py:659` `async_poll(static=...)` only knows two query types. A third method with its own column list, budget and error handling is required for protection status and MAC table.
- `switch_coordinator.py:217` `_async_poll_cycle`: each `SnmpError` makes the switch “unreachable” (`mark_unreachable`). Private queries must run **outside** this path (AK7).
- `switch_coordinator.py:99/101` `STATIC_INTERVAL_S = 600`, `POLL_DEADLINE_S = 45`. The restart path (`outcome.reboot`) already exists and is the starting point for the crash monitor (AK8).
- `switch_model.py:113` `MODELS` maps sysObjectID → model; A profile “has private TP-Link MIB” can be attached there. The rate rules (module docstring rules 1–7, `_compute_rates`) apply analogously to packet counters.
- `switch_entities.py:258/267/293` description tuple for port/device; new metrics are additive. Port entities are created from the port list during setup, later ports via listener.
- `switch_setup.py:100–116` shows the pattern for a repair notice from the snapshot (listener, `raised` flag, delete on unload). `issues.py:23/43/113` provides `async_raise_issue`/`async_clear_issue` (non-persistent, non-repairable).
- `const.py:633/638` Event names following the pattern `f"{DOMAIN}_..._event"` (`EVENT_WIFI`, `EVENT_DFS`), fired in `coordinator.py:1758/1975`.
- `diagnostics.py:792` `_SWITCH_REDACT_KEYS = {"alias", "sys_name", "title"}`; Switch diagnostics is a separate branch (`:776`).
- `tests/test_unique_ids_snapshot_switch_v1540.py:286–295` checks **equality** with 221 IDs (75 on) → must be converted to “old 221 unchanged + new list” for 1.55.0.
- `tests/snmp_switch_kit.py` has `put()`/`remove()` on the simulated agent → Storm (increase counter), loop text, restart and missing tables can be simulated without a new tool.
- `topology_mesh.py:357` `_build_known_router_index` collects all MACs (LAN MAC, interface MACs, BSSIDs, STA MACs) for each router → Source of the router MACs for C.
- `topology_switch.py:463–690` `build_switch_topology`: Origin `observed`/`configured`/`inferred` and conflict list exist; C adds a provenance source for Switch→Router.
- `docs/managed-switch.md:105` says “No MAC table via SNMP” → obsolete by the new measurement (private table `.2.3.2.2.1`), documentation correction necessary (in C, or as a sentence in W5).

### Raw data (verified, `/tmp/claude-1000/sw/snmp-walk/`, base private `1.3.6.1.4.1.11863.1.1.3`)

- `bcast.json`: two measurements at an interval of ~30 s (+ running time). Differences in 30 s: Uplink port 2 input broadcast 601, multicast 592 (≈ 20 points/s per type); remaining ports with link input broadcast 0–67 (≤ 2.3 points/s); Output broadcast per port with link ≈ 650–713 (≈ 23 points/s, this is the flooded network). **Normal level in the home network: ≈ 20-25 broadcast/s and ≈ 12-20 multicast/s.**
- `tplink.txt` (5353 lines, entire private tree with GETBULK max-rep 10 and 0.1 s pause read, without crash): Loopback detection global `.2.1.5.1.0` = 1, interval `.2.0` = 30, recovery `.3.0` = 3; per Port State `.4.1.2.n` = 1 on ports 8, 9, 12-24, ProcessMode `.4.1.3.n` = 1 on the same ports, RecoverMode `.4.1.4.n` = 0, LoopState/BlockState/LagState `.4.1.5/.6/.7.n` = `---` on all 24 ports (also on the switched off ones). STP `.4.1.1.{1,2,3}.0` = 0, `stpEnableStatus` `.4.1.3.1.0` = 0, `stpMode` `.4.1.3.2.0` = 0 (outside enum 1-3), `stpTopologyChangeCounter` `.4.1.3.11.0` = 0. Storm Control `.6.2.2.1.1.{2,3,4}.n` = 0 on all ports, `.5.n` (PortLag) = `N/A`. DoS `.8.4.1.1.0` = 0, 8 types with names in `.8.4.2.1.1.2.n`. MAC table `.2.3.2.2.1.{1..5}`: 78 rows, column 3 text (`PORT2` ×67, `PORT11` ×4, `PORT10` ×3, 1× each `PORT4/8/9/14`), VLAN 10 ×74, 30 ×2, 20 ×1, 1 ×1; AgeStatus and Status 1 each; Aging `.2.3.2.1.0` = 300.
- `rmon.txt`: etherStats for 24 ports; DropEvents and CRCAlign 0 everywhere; **Oversize on many ports very high** (up to 2.5 billion) → apparently counts tagged/large frames with this firmware, useless as an error indicator.
- `dot1dStp.txt`: `dot1dStpTopChanges` (`1.3.6.1.2.1.17.2.4.0`) = 0, present.
- MIB v150713 `loopbackDetection.mib`: State disable(0)/enable(1); ProcessMode alert(0)/portbased(1); RecoverMode auto(0)/manual(1); Loop/Block/LagState `OCTET STRING (0..255)`; Column 8 `RecoverPort` is **read-write** (never touched). MIB v140515 `bridgeManage.mib`: Index `{DynMac (OCTET STRING SIZE 6), DynVlanId}`, `DynPort OCTET STRING (1..6)`, `DynStatus` read-write (deleting an entry, is never touched).
- Console (`/tmp/claude-1000/sw/loop.txt`, before switching on LD): when LD is switched off, the CLI shows `N/A`, SNMP shows `---` on all ports after switching on. **The text for a real loop is unknown.**
- User memory (as of 2026-12-01, reading on the console): all six routers are learned via uplink port 2, **none is directly connected to the switch**. Ports 1-7 Trunk, 8-24 Access; LD deliberately out on 1-7, 10, 11.

### Assumptions

- **A-1** The “SNMP walk crash” of firmware 130609 (fix only 150713) is triggered by a walk over specific subtrees, not by GETBULK on individual columns. Evidence only indirectly: the complete private tree and `enterprises` ran once with max-rep 10 and 0.1 s pause without crashing. Check: 24-hour run on the real switch, sysUpTime must increase (decrease V3).
- **A-2** A loop/block text not equal to `---`, `N/A` and empty means loop or lock. Check: controlled loop test by the user (acceptance V4).
- **A-3** HA also allows “ignore” for non-repairable, non-persistent issues and remembers this across reboots. Checking in W4 against HA-Core in the test.
- **A-4** A free unit `p/s` for packets/s is permitted in HA (no device class requirement). Testing in W4 (hateproof/tests); otherwise unit `packets/s`.

## 4. Components and data flow

```mermaid
flowchart LR
  SW["TL-SG3424 (SNMP v2c, nur GET/GETBULK)"] --> API["snmp_api.py<br/>async_poll (Zähler + bcast/mcast)<br/>async_poll_private(kind)"]
  API --> CO["switch_coordinator.py<br/>Zeitplan, Rückoff, Absturzwächter"]
  CO --> MO["switch_model.py<br/>pps-Raten"]
  MO --> ST["switch_storm.py (neu, rein)<br/>Sturm-Erkennung"]
  CO --> PR["switch_protection.py (neu, rein)<br/>Schutz-Status parsen"]
  MO --> SN["Snapshot 7.3 + additive Felder"]
  PR --> SN
  SN --> EN["switch_entities.py"]
  SN --> AL["switch_alerts.py (neu)<br/>Issues R1/R2/R3, Ereignis"]
  SN --> DG["diagnostics.py"]
```

New files: `switch_storm.py`, `switch_protection.py`, `switch_alerts.py` (all with `from __future__ import annotations`, `_LOGGER`). Changed files: `snmp_api.py`, `switch_model.py`, `switch_coordinator.py`, `switch_entities.py`, `switch_setup.py` (wire listener), `diagnostics.py` (switch branch), `strings.json`, `translations/en.json`, `translations/de.json`, Tests, `docs/managed-switch.md`, `docs/plans/2026-11-30-managed-switch.md` (Contract 7.11), `CLAUDE.md` (Module List), `CHANGELOG.md`.

**Not changed:** `issues.py` (imported only), `const.py` (event name and issue IDs live in `switch_alerts.py`), `topology_*.py`, frontend. This keeps the overlap with the master router feature small (Section 9).

## 5. Part A: Port abnormalities

### 5.1 Data and Rates

- Counter poll (all `scan_interval`, standard 30 s) reads two additional columns: for 64-bit switches `ifHCInBroadcastPkts` (`.31.1.1.1.9`) and `ifHCInMulticastPkts` (`.31.1.1.1.8`), otherwise `ifInBroadcastPkts` (`.31.1.1.1.3`) and `ifInMulticastPkts` (`.31.1.1.1.2`). **Input Only:** A storm becomes visible at the port where it enters the switch; the output is the same on all ports (flooded) and says nothing about the source (measured: output ≈ 23/s on each port with link).
- Rate in packets/s according to the same rules as the bit rates (`switch_model.py` Docstring 1-7): same time base, restart/gap rule, incompleteness → `None`. Difference 32 bits: Packet counters only overflow after 2886 s at 1 Gbit/s and minimum frames (1.488 Mpps); the 900 s window rule is sufficient, no 25 s cover necessary. Plausibility limit: > 1.5 × line rate in packets (`speed_bps / 672`) → `None`; Speed ​​unknown → limit at 1 Gbit/s.
- Snapshot (additive, contract 7.11): `ports[].counters.in_broadcast_pkts`, `.in_multicast_pkts`; `ports[].in_bcast_pps`, `ports[].in_mcast_pps` (float | None); `ports[].storm` (see 5.2); Device: `storm_ports: list[int] | None`.

### 5.2 Storm detection (pure module `switch_storm.py`)

Entry for each counter poll and port: `in_bcast_pps`, `in_mcast_pps`, measuring window length (s). State in memory (not aware of reboots).

**On condition per type** (suggestion “recommended”, see F1):

| Type | absolutely | relative |
|---|---|---|
| Broadcast | ≥ 1000 pts/s | ≥ 20 × baseline **and** ≥ 200 pts/s |
| Multicast | ≥ 5000 pts/s | ≥ 20 × baseline **and** ≥ 1000 pts/s |

A port storms if either column is satisfied for broadcast **or** multicast.

- **Minimum duration:** On condition in successive measurement windows that together cover ≥ 60 s (at 30 s: two polls in a row; at 300 s: one poll, the average of which already covers 300 s).
- **Hysteresis:** Off only when both types are below 50% of their absolute threshold **and** below 5 × baseline, over windows of ≥ 180 s together. The longer off time bridges the pattern “Loopback detection locks, releases again after 3 × 30 s, loop comes back” (measured configuration: interval 30 s, recovery 3), so that the sensor is not in the 90 s beat flutters.
- **Smoothing:** Each rate is already an average over the entire poll window (30 s); Additionally, no further smoothing of the on-decision (a real storm is orders of magnitude above the threshold). The **baseline** is an exponential moving average with a time constant of 1 h, only from windows without a storm and with a known rate; it is only considered resilient after 10 windows (previously only the absolute rule).
- **Unknown:** If the rate is unknown, the state lasts for a maximum of two windows, then `None`. Restart the switch or `reachable: False` → state `None`, baseline remains.
- Output per port: `storm: {"active": bool | None, "kinds": ["broadcast"|"multicast"], "since": iso | None, "peak_pps": float | None}`.

**Justification for the standard values ​​(1G home network):** Measured normal level ≈ 20 broadcast/s on the uplink, ≈ 2 on end device ports. 1000/s is 50 times that and is still far below what a real loop creates (quickly 10⁵ to 10⁶ packets/s at 1 Gbit/s). At the same time, weak devices (ESP32, IoT) sense broadcast load in the range of a few hundred to a thousand packets/s, so the warning comes before the network is shut down. For comparison: the smallest storm control level of the switch (128 kbit/s) corresponds to ≈ 190 minimum frames/s. Multicast is higher because IPTV legitimately generates a lot of multicast (HD ≈ 700-1300 pt/s, 4K to ≈ 3000 pt/s at 1316 byte packets, **assumption** from typical bit rates). The relative rule catches smaller storms on otherwise quiet ports.

### 5.3 Entities A (Proposal)

| unique_id | Platform | Default | Content |
|---|---|---|---|
| `{entry}_swport_{n}_in_bcast_rate` | sensor | from | Broadcast input, `p/s`, measurement |
| `{entry}_swport_{n}_in_mcast_rate` | sensor | from | Multicast input, `p/s`, measurement |
| `{entry}_swport_{n}_storm` | binary_sensor (problem) | from | Storm at this port; Attributes: species, since, tip, threshold |
| `{entry}_switch_storm` | binary_sensor (problem) | **to** | some port storms; Attribute `ports` |

Consideration of contract 7.5 (“Link and RX/TX per port on, everything else off”): 72 additional **switched on** port entities (24 × 3) would put a strain on the recorder and overview without you needing them individually. A switched on device sensor is sufficient for automations and dashboard; The port entities are activated by those who want to monitor individual ports. Event `openwrt_router_switch_storm_event` (`switch_alerts.py`) delivers the port even without the port entity turned on.

### 5.4 CRC/Errors and RMON

Not in 1.55.0. `ifInErrors` (contains CRC) already exists as a counter entity (off); Measured CRC and DropEvents are 0 everywhere, RMON oversize is misleadingly high with this firmware, RMON octets are only 32 bits. A derived error rate can be built in HA using the Derivative helper; A separate “Error rise” sensor is located under “Later”.

## 6. Part B: Protection status

### 6.1 Query

Only if sysObjectID is in the profile `PRIVATE_TPLINK_SG3424` (`switch_model.MODELS` extended by a profile field). Two private query types (`snmp_api.async_poll_private(kind)`):

| Type | Content | Interval | load |
|---|---|---|---|
| `protection` | 1 GET with 9 scalars: LD global/Interval/Recovery (`.2.1.5.1–3.0`), `stpEnable`/`rstpEnable`/`mstpEnable` (`.4.1.1.1–3.0`), `stpEnableStatus` (`.4.1.3.1.0`), `stpMode` (`.4.1.3.2.0`), DoS global (`.8.4.1.1.0`); plus public `dot1dStpTopChanges` (`1.3.6.1.2.1.17.2.4.0`). Columns (24 lines + 1 each): LD State `.2.1.5.4.1.2`, ProcessMode `.3`, RecoverMode `.4`; Storm Control `.6.2.2.1.1.2/.3/.4`; DoS Types Name/On `.8.4.2.1.1.{2,3}` (8 lines). | 10 min (with the static poll) | ≈ 1 GET + 8 GETBULK |
| `loop_state` | Columns LoopState `.2.1.5.4.1.5`, BlockState `.6` | 120 s, additionally immediately at the start of the storm (maximum 1 × every 60 s) | 3 GETBULK |

DoS columns verified (MIB v150713 `dosPrevention.mib`: `dosDefendListType` = entry 2, `dosDefendListEntryEnable` = entry 3, disable(0)/enable(1); measured: 8 types, all 0).

Query rules (2013 firmware, walk crash bug, see 8): only exactly named columns, never a subtree; max repetitions at most 10; 0.1 s pause between two private requests (exactly the conditions of successful measurement); own cap per column = measured table size (24 port lines, 8 DoS types; addendum review, previously 32), so no GETBULK reads more than one object behind the end of the column; Time limit 2 s, 1 repeat (like the client today); Total time of a private query ≤ 10 s.

### 6.2 Values (pure module `switch_protection.py`)

All values defensive: INTEGER only as `integer` type, text only as `octets`; everything else `None`. Port number → ifIndex via the port name of the static poll (`port N: …` → N, like `switch_entities.port_label`), not via the assumption “ifIndex = port number”; without a clear assignment, the value remains unused.

- `loop_detection`: `enabled` (bool|None), `interval_s`, `recovery_intervals`.
- `stp`: `enabled` = `stpEnableStatus == 1` or one of the three enable columns 1; `mode` from `stpMode` 1/2/3 → `stp`/`rstp`/`mstp`, at `enabled is False` → `off`, otherwise `None`; `topology_changes` (Counter32 from `dot1dStpTopChanges`).
- `dos_prevention`: `enabled` + list `{name, enabled}` (diagnosis only).
- per port (in `ports[].protection`): `ld_enabled`, `ld_mode` (`alert`/`port_based`), `ld_recover` (`auto`/`manual`), `loop_state`/`block_state` (raw text, shortened to 32 characters), `looped`/`blocked` (bool|None), `storm_control` `{broadcast, multicast, unknown_unicast}` per level 0–11 → `None` 0 (off) or rate in kbit/s according to the MIB table.
- `looped`/`blocked`: text empty or `---` or `N/A` (uppercase/lowercase irrelevant, spaces trimmed) → `False`; any other text → `True` and raw text in the attribute (assumption A-2, consciously preferring one too many warnings rather than an overlooked loop). Column missing/incomplete → `None`.
- Head: `protection: {"supported": bool, "polled_at", "loop_polled_at", "complete": bool, "suspended": list[str], ...}`.

### 6.3 Rules for Notes (Suggestion)

- **R1 “Switch without loop protection”** (`switch_no_loop_protection_<entry>`, warning): applies if the last complete poll shows `protection`
  `(LD global == aus ODER kein Port mit ld_enabled == an) UND stp.enabled == False`.
  If a value is involved `None`, nothing is decided (the existing notice remains, not a new one). Storm Control **doesn't** count as loop protection (only limits damage); the information text also recommends it. With today's current state (LD global on, 15 ports on, STP off) R1 **does not** apply.
- **R2 “Switch reports loop”** (`switch_loop_detected_<entry>`, warning): applies as long as any port `looped` or `blocked` == True; names ports and whether they are blocked (port-based) or just reported (alert). Disappears as soon as all known ports report `False`.
- **R3 “Query switched off”** (`switch_private_poll_suspended_<entry>`, warning): Crash monitor has struck (8).
- No indication for ports with link without LD (the trunk/infrastructure ports 1–7, 10, 11 are deliberately off); they are only in the attribute `unprotected_ports_with_link`.

### 6.4 Entities B (proposal, only with profile)

| unique_id | Platform | Default | Content |
|---|---|---|---|
| `{entry}_switch_loop_detected` | binary_sensor (problem) | **to** | R2 as a state; Attribute `ports` |
| `{entry}_switch_loop_protection` | binary_sensor, diagnostic | **to** | an = R1 does not apply; Attributes: LD global, LD ports, STP mode, storm control ports, unprotected ports with link |
| `{entry}_switch_stp_mode` | sensor enum, diagnostic | from | `off`/`stp`/`rstp`/`mstp` |
| `{entry}_switch_stp_topology_changes` | sensor, diagnostic | from | total_increasing |
| `{entry}_swport_{n}_loop` | binary_sensor (problem) | from | loop/lock on port; Attributes: LD on, mode, raw texts, storm control levels |

DoS only in diagnostics (no added value as an entity without counters). Entities are created by profile (sysObjectID), not by successful first read, so that the ID set remains stable; without data they are “unknown”.

### 6.5 Numbers for the unique_id test

New per port: 4 (`in_bcast_rate`, `in_mcast_rate`, `storm`, `loop`) × 24 = 96; per device: 5 (`storm`, `loop_detected`, `loop_protection`, `stp_mode`, `stp_topology_changes`). Total **101 new → 322**, of which **3 on → 78 on**. Test structure: `EXPECTED_V1540` (the 221 unchanged, frozen) + `ADDED_V1550`; Equality is checked with the union **and** that `EXPECTED_V1540` is byte-equal to the old version.

## 7. Part C: Automatic port assignment from the MAC table

### 7.1 Query

Query type `fdb`: only walk column 3 (`l2BridgeManageDynPort`, `.2.3.2.2.1.3`); MAC and VLAN are in the index (6 numbers + 1), columns 1/2 are not needed. Own cap 1024 lines (budget 1025), max-rep 10, 0.1s pause; measured 78 rows → 8 GETBULK. Interval 5 min (aging 300 s). Index check: 7 parts, MAC bytes 0-255, VLAN 1-4094; Port text `^PORT(\d{1,2})$` → port number → ifIndex over the name; other text (LAG or similar) → ignored. Over the cap or incomplete → **no** measured assignment (truth or unknown).

### 7.2 Uplink detection (reason)

Ranking:

1. **Entered:** `switch_port_map[<Gateway-Eintrag>]` (contract 7.2, the gateway names the switch port towards the gateway).
2. **Measured:** the port on which a MAC of the gateway is learned (`_build_known_router_index`), exactly one port across all VLANs. The gateway routes and answers ARP/DHCP/DNS for the entire network, its LAN MAC is practically always in the table (measured: all routers learned via port 2, including the gateway).
3. Otherwise: Uplink unknown → **no** measured assignment. “Port with most MACs” (measured 67/78 on port 2) is only shown as a diagnostic note, never used: a second switch or an AP with many WLAN clients could have more MACs.

Contradiction 1 ↔ 2 → conflict `uplink_port_differs`, the entry applies.

### 7.3 Assignment rule

A router R is considered **measured behind switch port n** if all entries of its MACs (across all VLANs) are on **exactly one** port, this is not the uplink and the table has been read completely. MACs on the uplink port don't count (routers behind the gateway all appear there). MACs on two non-uplink ports → no assignment, diagnostic note.

Chains and intermediate switches: If AP-B is connected to port 8 behind AP-A, the switch sees both on port 8. If several routers share a port, only the router that does not have an uplink to one of the others in the topology gets the port (the “top”); the others keep their uplink to the top one. Otherwise (unclear) → shared port as an indication, no edge. Wording as in contract 7.4: “behind port 8”, never “on port 8”.

### 7.4 Merge with the entry from 5b

| Entry | Measurement | Result |
|---|---|---|
| Port n | Port n | Edge `observed` (method `switch_fdb`), attribute `configured_matches: true` |
| Port n | Port m ≠ n | Edge remains `configured` (entry wins, contract 7.4), conflict `fdb_port_differs` {`observed`: m, `configured`: n} |
| Port n | on the uplink / not seen | `configured`, conflict `fdb_seen_at_uplink` only if R is learned on the uplink (then it is proven not to be connected to this switch) |
| — | Port m | new edge `observed`, `switch_port: m`; replaces `inferred`/Gateway edges like an entry |
| — | — | like today |

Hold time: a measured assignment remains 2 missed table polls (≈ 10 min) with `seen_at`, then unknown (aging 300 s, quiet router).

### 7.5 Data protection

The full table includes client MACs. Snapshot only keeps them in memory (`fdb.mac_ports`), the diagnostics replaces them with count values ​​per port; Logs only give numbers; the topology result only contains router assignments (router IDs are MACs there anyway).

### 7.6 Does C belong in 1.55.0? Assessment: **no, own package (1.56.0)**

- **Small benefit today:** According to measurements, **no** router is directly connected to the switch; C would only confirm the uplink port with the owner and, if necessary, mark entries as contradictory.
- **Scope large:** C changes `snmp_api` (index parser, new cap), model, schedule, `topology_switch.py` (new source of origin, two reasons for conflict), `topology_mesh._switch_inputs` (router MACs handed over), contract 7.4/7.6, panel (marker “measured”, conflict texts) including new bundle construction and `_PANEL_VERSION`.
- **Conflict with master router feature:** C needs “who is the gateway” (uplink rule 2, `_ordered_gateways`); This is exactly what the master router feature is expected to touch on. Only build after it has been merged.
- Small anticipation in W5: Documentary sentence “private MAC table available, evaluation follows” instead of “no MAC table”.

## 8. Query load and timeout behavior

| Query | today | after 1.55.0 | Interval |
|---|---|---|---|
| Counter poll | 8 columns × 28 rows, ≈ 7 GETBULK + 1 GET | 10 columns, ≈ 10 GETBULK + 1 GET (32 // 10 = 3 rows per request) | 30s |
| static poll | ≈ 10 requests | unchanged | 10 min |
| `protection` | — | ≈ 1 GET + 8 GETBULK (max-rep 10, 0.1 s pause) | 10 min |
| `loop_state` | — | ≈ 3 GETBULK | 120s |
| `fdb` (C) | — | ≈ 8 GETBULK | 5 min |

Average: ≈ 0.37 instead of 0.27 requests/s; all requests from a switch instance strictly one after the other (existing lock). Budgets: `COUNTER_POLL_BUDGET` 12 × 65 + 2 = 782 (adjust test `test_snmp_api.py:804–807`); private budget per type from the column list (`protection` 8 columns × 33 + 10 scalars = 274 with cap 32 rows; `loop_state` 2 × 33 = 66). After the review: cap = table size, `protection` 6 × 25 + 2 × 9 + 10 = 178, `loop_state` 2 × 25 = 50.

Schedule in the Coordinator (one update = one lock):
1. static poll (due?) → counter poll (like today; error → `reachable: False`, like today).
2. After that, only if 1. successful and ≥ 15 s of the 45 s deadline remaining: at most **one** due private query (order `loop_state` before `protection` before `fdb`), own deadline 10 s.
3. Private query error: no `UpdateFailed`, `reachable` remains; Values ​​of this type → `None`; Feedback off per type: 2 × interval, doubling up to 60 min, one INFO line on the first error, one on recovery. `noSuchObject`/empty column → type “not supported” until reload (one INFO line). Addendum Review: only applies to `protection` (no private scalar responds); an empty `loop_state` table is called “no data” and does not switch anything off.
4. **Crash guard:** If the next counter poll detects a restart (existing sysUpTime rule) and if there was a private query ≤ 120 s beforehand, this type is switched off until the reload and R3 is opened. The note states the type and says that a power outage may be the cause (then reload entry).
5. No SET: `snmp_api` gets a test that rejects any PDU type except GET/GETNEXT/GETBULK when encoding (protection against later errors). The list of private OIDs is fixed in the code; The fact that there are read-write objects underneath (LD-State, `RecoverPort`, `DynStatus`) has no effect when read only.

## 9. Keep conflicts with the master router feature small

- `issues.py`, `const.py`, `topology_*.py`, frontend: **unchanged** in 1.55.0 (D3, D7).
- `strings.json`, `translations/en.json`, `translations/de.json`: only one package (W4) changes them, all new keys are directly behind the existing `switch_*` keys (`entity.binary_sensor`, `entity.sensor`, `issues`), none Reordering, no formatting change to the file.
- Order: W4 before or after the master router PR, whoever merges first, the other rebased; Conflicts are then limited to adjacent lines in `issues`.
- `CHANGELOG.md`/Manifest version: only in release PR 1.55.0, not in package PRs.

## 10. Work packages (1.55.0)

| ID | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|
| **W0** | Contract 7.11 (snapshot additional fields, query types, rules R1-R3, storm parameters, entities/IDs) + simulator data from the raw data | `docs/plans/2026-11-30-managed-switch.md` (section 7.11), `docs/plans/2026-12-01-switch-warnungen.md`, `tests/snmp_switch_kit.py` (variant `tl_sg3424_measured` supplemented with private OIDs + bcast/mcast counters), `tests/fixtures/tl_sg3424_private_v1550.json` | — | S | Kit provides the measured values ​​(LD, STP, Storm Control, DoS, counters from `bcast.json`); no real MAC, no community, no IP in the repo (fixture MACs administered locally `02:…`, a test checks the bit) |
| **W1** | Client: bcast/mcast columns in the counter poll, `async_poll_private(kind)` with fixed column list per type, multi-part index parser, max-rep 10, pause 0.1 s, own budgets/caps | `snmp_api.py`, `tests/test_snmp_api.py` | W0 | M | Tests: budgets, cap, max-rep ≤ 10 on private types, pause taken (fake clock), noSuchObject/empty column, broken response, timeout; only GET/GETBULK codeable |
| **W2** | Pure: pps rates in the model, `switch_storm.py`, `switch_protection.py`, snapshot fields | `switch_model.py`, `switch_storm.py`, `switch_protection.py`, `tests/test_switch_model.py`, `tests/test_switch_storm.py`, `tests/test_switch_protection.py` | W0 (W1 only for types; possible in parallel, other files) | M | Synthetic Series: Staircase, Single Peak, Flutter (LD Recovery Pattern), Gap, Restart, Unknown Rate, 32/64 Bit; Protection parser with measured values ​​and with unknown loop text; `test_switch_panel_fixture_v1540` and Mesh Golden unchanged |
| **W3** | Coordinator: Private Species Schedule, Fault Separation, Backoff, Crash Monitor, Instant Read at Storm Start | `switch_coordinator.py`, `tests/test_switch_coordinator.py` | W1, W2 | M | Tests with fake clock and kit: private timeout leaves `reachable` on; backoff sequence; Restart ≤ 120 s after private query switches off Art; Deadline 45 s never exceeded |
| **W4** | Entities A/B, Event, Issues R1-R3, Diagnostics, Translations, unique_id test | `switch_entities.py`, `switch_alerts.py`, `switch_setup.py`, `diagnostics.py`, `strings.json`, `translations/en.json`, `translations/de.json`, `tests/test_switch_entities.py`, `tests/test_unique_ids_snapshot_switch_v1540.py`, `tests/test_switch_alerts.py`, `tests/test_diagnostics.py` | W3 | M | 221 old IDs unchanged, 101 new (78 on), router snapshot 130 unchanged; R1/R2/R3 open/close in HA core test; Event without MAC/Community; hateproof green |
| **W5** | Documentary | `docs/managed-switch.md`, `README.md` (en), `CLAUDE.md` (module list `switch_*`), plan status | W4 | S | Document checked against code; Example automation “Storm notification” (YAML) in the documentation; Private MAC table sentence corrected |
| Release | `manifest.json` 1.55.0, `CHANGELOG.md` | — | W5 + master router | S | via `release/1.55.0`, user release for merge |

Each package a PR, stacked on `origin/main`; Review (mandatory, risk trigger: new network calls in the poll path, diagnosis, unique_ids) according to W1, W3 and W4.

**C (1.56.0, suggestion):** C1 client/model `fdb` (reuse index parser from W1) · C2 `topology_switch.py` origin `observed` for switch→router, conflicts `fdb_port_differs`/`fdb_seen_at_uplink`/`uplink_port_differs`, `topology_mesh._switch_inputs` transfers router MACs · C3 panel (LED marker “measured”, conflict texts, bundle, `_PANEL_VERSION`) · C4 documentation. Base: after the master router merge.

## 11. Testing strategy

- **Fixtures from raw data:** a script (not in the repo, unique in W0) converts `tplink.txt`, `bcast.json`, `dot1dStp.txt` into `tests/fixtures/tl_sg3424_private_v1550.json`: only the required OIDs; MACs in the MAC table replaced by locally administered replacement MACs (distribution per port and VLAN remains: 67/4/3/1/1/1/1), bridge MAC as modeled in the kit; no community (the raw files do not contain any, checked: they only read the measurement scripts from a file). Types set according to MIB (INTEGER, OCTET STRING, Counter64) because the raw dumps do not show any types.
- **Pure modules** (`switch_storm`, `switch_protection`): Table tests, no HA required.
- **Client vs Kit:** private columns, timeout (`slow` variant), missing table (`remove()`), restart (sysUpTime returned via `put()`).
- **HA-Core in test** (`switch_hass_kit.py`): Entities, availability, issues, events, diagnostics.
- **Regression:** `test_unique_ids_snapshot_v1494` (130), `test_switch_panel_fixture_v1540`, Mesh Golden without switch, `test_switch_dispatch` (fleet loops skip the switch).
- **Local:** `python ~/.claude/skills/project/scripts/checks.py` (ruff check, ruff format, pytest). **CI:** tests (3.13/3.14), hateproof, hacs.

## 12. Validation on the real device (gaps, after release)

- **V1** Reading: one round of `protection`/`loop_state` against the real switch, values = raw data.
- **V2** Reading: 24 h operation in the real HA instance; `poll_duration` < 3 s, no private types timeout.
- **V3** Reading: sysUpTime increases continuously for 24 hours (no crash due to private queries, assumption A-1).
- **V4** **Change to the network, only by the user and according to his decision:** controlled loop test on an access port with LD port-based (cable between two free LD ports) to read the real texts from LoopState/BlockState and to occupy A-2. Without V4, A-2 remains a named gap.
- The HA test instance was not reachable when scheduling (connection `ha-dev` failed).

## 13. Decisions (made in this plan, suggestion)

- **D1** Storm only on **input** meters, separate thresholds for each type - the input shows the source, the output is the same everywhere.
- **D2** No RMON evaluation – oversize misleading, CRC 0, octets only 32 bits, ifX is enough.
- **D3** New issue IDs, sync functions and event name in new `switch_alerts.py`; `issues.py`/`const.py` unchanged – smaller conflict area with the master router feature.
- **D4** Private queries only by sysObjectID profile, only named columns, max-rep 10, 0.1 s pause, own error path, crash guard - Firmware 2013 with known walk bug; the parameters are exactly those of a successful measurement.
- **D5** Create B entities after profile, not after first successful read - stable unique_id set.
- **D6** Non-rest text in LoopState/BlockState = loop/lock (defensive), raw text in attribute.
- **D7** No topology/panel change in 1.55.0 – avoids bundle rebuilds and conflicts; Storm/Loop panel marker under Later (along with C3).
- **D8** Port number of the private tables → ifIndex via the port name, never via equation.
- **D9** Protection configuration every 10 min, loop state every 120 s + immediately at storm start.

## 14. Later (not in 1.55.0)

- C (1.56.0), panel marker for storm/loop per port LED.
- Thresholds in the options dialog (if F2 decides so).
- Derived “Error Rise” sensor from `ifInErrors`.
- Traps (the newer firmware can only use CPU/temperature as a trap) – needs a trap receiver, separate topic.

## 15. Open questions for the user

**F1 Storm Thresholds (Standard)**
1. conservative: broadcast 3000/s, multicast 10000/s, only absolute - hardly any false alarms, smaller storms are overlooked.
2. **recommended:** Broadcast 1000/s, Multicast 5000/s, plus a relative 20 × baseline (with lower limit 200/1000) - 50 times the reserve of the measured normal level, warns before IoT devices fail.
3. sensitive: broadcast 300/s, multicast 2000/s, relative 10 × – early, but IPTV/mDNS spikes can trigger.

**F2 thresholds adjustable?**
1. **fixed in code for 1.55.0** (no options change, no conflict with master router feature in `strings.json` options).
2. Can be set in the options dialog of the switch (more code, more translations).

**Q3 How to warn?**
1. **Repair note for configuration and reported loop only (R1, R2, R3); Storm as a switched-on binary sensor + event**, the user creates notification via automation (example in the documentation).
2. Additionally, a permanent HA notification at the start of a storm through the integration.
3. Also storm as a repair note.

**F4 C now?**
1. **Own package 1.56.0 after the master router feature** (today no router is directly attached to the switch, C is large and touches gateway logic and panel).
2. In 1.55.0 after W5.
3. Not at all, manual assignment is enough.

**F5 Interval Loop State**
1. **120 s + immediately at storm start.**
2. 60 s (double load of this query).
3. Only every 10 minutes with the protection configuration (lowest load, loop is reported late; the storm sensor still reports it early).

## 16. Implementation status

- **W0** (done): plan in the repo, contract 7.11 in `docs/plans/2026-11-30-managed-switch.md`, fixture `tests/fixtures/tl_sg3424_private_v1550.json` (from the raw data, without MAC table, without address, without community), simulator `tl_sg3424_measured` answers the private objects and packet counters, test `tests/test_switch_private_fixture_v1550.py`.
- **W1** (done): `snmp_api.py` reads the packet counters in the counter query (budget 782 varbinds), new method `async_poll_private(kind)` (`loop_state`, `protection`; one column per GETBULK with pause, budgets 66 and 274), encoder only allows GET/GETBULK to. Tests `tests/test_snmp_api_private_v1550.py`.
- **W2** (completed): `switch_storm.py` (storm detection), `switch_protection.py` (protection status, rules R1/R2), model with packet rates, `storm_if_indexes`, block `protection` and `device.private_profile`; Contract 7.11 added `thresholds` in the storm block. Tests `test_switch_storm.py`, `test_switch_protection.py`, `test_switch_model_warnings_v1550.py`.
- **W3** (done): `switch_coordinator.py` plans the private queries (120/600 s, immediately at the start of the storm, a maximum of one per update, not at the first), withdrawal in the event of errors up to 1 hour, "unsupported" switches off, crash protection (see deviations). Tests `test_switch_coordinator_private_v1550.py`.
- **W4** (done): Entities (101 new, 322 total, 78 on; the 221 from 1.54.0 unchanged), `switch_alerts.py` with event `openwrt_router_switch_storm_event` and repair notes R1–R3, translations en/de. Tests `test_switch_alerts.py`, `test_switch_entities.py`, `test_unique_ids_snapshot_switch_v1540.py`.
- **W5** (done): `docs/managed-switch.md` (Warnings section, example automation, private MAC table sentence), README, CLAUDE.md module list, CHANGELOG “Unreleased”.
- **Deviations from plan** (small, listed in PR): one column per GETBULK instead of several (more requests, but smaller answers); Field `storm_if_indexes` instead of `storm_ports`; Crash protection: one type is considered suspicious after a failed query and is only switched off if the next counter query finds a restart (a fixed 120 s window would have switched off on every foreign restart); a window is considered unknown if either rate is missing; `since` is the start of the first “on” window; the measured loopback ports are set to “port based”; Profile entities also arise if the switch does not respond to the private objects later (they then remain unknown); `diagnostics.py` unchanged (the snapshot already contains the new block); **Off threshold with additional lower limit:** `min(absolut / 2, max(5 × Grundlinie, Untergrenze / 2))` instead of just `min(absolut / 2, 5 × Grundlinie)` (Section 5.2, Hysteresis), so that a port with a baseline close to 0 does not remain “in the storm” with just a few packets/s; without a reliable baseline, absolute / 2 applies (broadcast 500/s, multicast 2500/s, lower limit / 2 = 100/s or 500/s).
- **Review Round (PR #101):** (1) A storm going through a restart no longer briefly goes "off": from "unknown" an "on" window keeps the state unknown until the 60 s are decided; `storm_if_indexes` then remains `None`. (2) An incomplete packet column no longer makes the counter poll `truncated`, it only costs its packet rate. (3) An empty `loop_state` table is called “no data” and does not switch anything off. (4) Cap per private column = measured table size (24 ports, 8 DoS types), no GETBULK reads more than one object behind the end of the column; Budgets 178 and 50, max-rep further ≤ 10. (5) MAC patterns in the raw texts of LoopState/BlockState are blacked out before attribute and diagnosis.
