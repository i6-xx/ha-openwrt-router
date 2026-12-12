[English](2026-10-27-wlan-diagnose-features.en.md) · [Deutsch](2026-10-27-wlan-diagnose-features.md)

# Plan: WLAN diagnostic features (rest program 9, 2, 6, 3, 5, 4, 8)

<!-- Ablage: docs/plans/ · wird mit dem ersten umsetzenden PR (Feature 9) committet,
     spätere PRs aktualisieren den Status-Kopf. Keine IPs, MACs, Hostnamen echter
     Geräte, Passwörter oder Tokens. -->

## Status

- **Status:** 2026-10-27 · **Phase:** implemented, PRs open
- **Branch/PR:** stacked to v1.30.0 (PR #22, includes #19 and #20)
  - P1 `feature/ram-pressure-repairs` · 1.31.0 · PR #23
  - P2 `feature/channel-plan` · 1.32.0 · PR #24
  - P3 `feature/log-ingest` · 1.33.0 · PR #25
  - P4 `feature/dfs-events` · 1.34.0 · PR #26
  - P5 `feature/dhcp-health` · 1.35.0 · PR #27
  - P6 `feature/client-stability` · 1.36.0 · PR #28
  - P7 `feature/random-mac` · 1.37.0 · PR #29
- **Completed (outside of this plan):** Feature 1 (#19), Feature 7 (#20), Feature 10 (#22), rpcd leak (#21)
- **Completed:** P1 (F9, PR #23), P2 (F2, PR #24), P3 (F6 + ACL v6, PR #25), P4 (F3, PR #26), P5 (F5, PR #27), P6 (F4, PR #28), P7 (F8 Stage 1, PR #29) - all with independent review without open P0/P1
- **Open:** – (all packages as PR; merge in batch order by user)
- **Blockers:** —
- **Next step:** Users: merge PRs in order #19 → #20 → #22 → #23 … (each merge creates a release) or bundle them via `release/<x.y.z>`

## Problem and target behavior

Live diagnostics from 2026-10-27 showed errors that were not visible in HA:
- double occupied DFS channel, HE160 everywhere,
- adhesive IoT clients,
- clients without lease,
- rpcd with 110 MB RSS on a dumb AP.

Goal: Such states will appear in HA in the future as a sensor, event or repair note, without SSH diagnosis. Each feature is its own stacked PR.

**Non-targets:**
- Changes to router configurations.
- Feature 8 Level 2 (Merge Trackers).
- SSH fallback as repairs issue and notification-i18n (stay in TODO).
- A persistent history across HA reboots.

## Acceptance criteria

- [x] AK1 (F9) Storage pressure = 1 − available/total. If it is above 85% for more than 15 minutes or `available` is below 16 MB, issue `ram_high_<entry_id>` appears. It disappears below 80% and when unloading the entry. The formula of the existing sensor `memory_usage` remains unchanged; it gets the attributes `available_mb` and `pressure_pct`.
- [x] AK2 (F2) diagnostic sensor `<entry_id>_channel_plan` per router, attribute `findings[]`:
  - `same_channel`, `overlap` (also 40 MHz: 44/48 is a block; 160 MHz on 36 includes 36-64), `non_standard_24` (outside 1/6/11), `dfs` (partial channel in 52-144)
  - two SSIDs on the same radio module do not result in a finding
  - Issue `channel_plan_conflict` only after two evaluations in a row, without `dfs`
- [x] AK3 (F6) Log retrieval every 2 polls via ubus `log read` with duplicate detection via the `id`.
  - Lines that are already in the buffer when they are first retrieved are only counted, without events.
  - Events `openwrt_router_wifi_event` / `openwrt_router_dhcp_event`, limited to a maximum of 10 per retrieval and 5 min block per type and MAC.
  - If the method is not enabled, `log_status` is set to `unavailable` and the poll does not fail.
- [x] AK4 (F3) Channel change per radio module between two polls or a DFS log line triggers `openwrt_router_dfs_event`. `dfs_related` is only true with evidence. There is also the `dfs_events_24h` sensor.
- [x] AK5 (F5)
  - (a) `dhcp_missing` only if everything is true: associated for at least 180 s, no lease on any router, not in the ARP table of any router. A static `host` without a lease results in `static_no_lease`.
  - (b) Pool utilization sensor in % per active pool.
  - (c) dnsmasq NAK/DECLINE/“no address available” trigger an event.
- [x] AK6 (F4)
  - Tracker attributes `associations_24h` and `reconnects_24h`, sensor `unstable_clients` (Top 10).
  - Binary sensor `sticky_clients` per router: With usteer this means “other AP hears it at least 8 dB stronger, and has been doing so for N min”, without usteer “alternative available in the same band”.
- [x] AK7 (F8 Level 1) Locally administered MACs get the attribute `random_mac` and no OUI manufacturer.
- [x] AK8 (all) New unique_ids do not include `_rate`, `_ap_`, `_port_`, `_radio_`, `_iface_`, due to the legacy migration substring pattern.

## Findings in the code (verified, status #22 @ 83533be)

- `issues.py` and `fleet.py` (from #20) provide the issue wrapper and fleet view. Reuse.
- `sensor.py:155-171`: `memory_usage` = `_calc_memory_pct(data.memory)`, calculates (total − free)/total.
- `coordinator.py:538` (History) and `:836-846` (Timeline, threshold 90%) each use their own formula. Inventory: three formulas.
- `api.py:1502`/`:1516`: For `ap_interfaces` from `iwinfo info`, `htmode`, `channel` and `frequency` are adopted. `phy` and `center_chan1/2` are in the same answer but are discarded.
- `acl_provisioning.py:36`: `ACL_VERSION = 5`; neither `log` nor `usteer` are released. `file/exec` only applies to `/etc/init.d/rpcd`.
- No `logbook.py` available. New events need it so that they appear legible in the logbook.

**Live sample 2026-10-27, reading, profiles `openwrt`, `ap2`, `ap4`, OpenWrt 25.12.1:**
- `ubus call system info`: `memory` = {total, free, shared, buffered (0), available, cached}. Memory pressure after rpcd fix 43-48% on all three routers. Previously on `ap4` approx. 93% (rpcd 110 MB): F9 would have reported the leak.
- `ubus -v list log`: `read {lines, stream, oneshot}`. `log read {"lines":2,"stream":false}` returns `{"log":[{msg,id,priority,source,time}]}` with monotonic `id` and `time` in ms.
- `ubus call iwinfo info {"device":"phy1-ap0"}` on the gateway: `phy`, `channel`, `center_chan1`, `htmode` are present.
- `ubus call usteer get_clients` on `ap2`: one map per client MAC from nodes (local `hostapd.<ifname>`, remote `<ip>#hostapd.<ifname>`) → `{connected, signal}`. usteer has been running on all three routers since 2026-10-27.

## Components and data flow

```mermaid
flowchart LR
  SI["system info"] --> C9["coordinator: _mem_high_since"] --> I9["issues: ram_high_*"]
  IW["iwinfo info (+phy, center_chan)"] --> A2["api: ap_interfaces"] --> CP["channel_plan.py (rein)"] --> FL["fleet: collect_radios"] --> S2["Sensor channel_plan + Issue"]
  LR["log read (ACL v6)"] --> A6["api: get_log_entries (gedrosselt)"] --> LP["log_parser.py"] --> C6["coordinator: log_stats"] --> E6["Events + Sensoren"]
  US["usteer get_clients (ACL v6)"] --> A4["api: get_usteer_clients"] --> FL
  LP --> D3["DFS-Event"] & D5["DHCP-Event"]
```

**Poll costs:**
- F9: no additional calls.
- F2: no additional calls (fields from existing answer).
- F6: 1 call every 2 polls per router, approx. 15-40 KB JSON.
- F4: `usteer get_clients` every 2 polls, only on routers running usteer.
- F5b: `uci get dhcp` all 10 polls, only on the gateway.

**ACL change:** once, in P3 (F6): ACL v6 with `"log": ["read"]` and `"usteer": ["get_clients"]`, `scripts/ha-openwrt-router.json`. When installing the release, rpcd restarts once per router.

## Alternatives

| option | Advantages | Disadvantages |
|---|---|---|
| A One PR per feature, stacked | small reviews, individually mergable, releases fine | many version jumps, batch must be merged in order |
| B A big PR for everyone | a release | difficult to review, one error blocks everything |
| C release branch `release/1.31.0` bundles the feature PRs | a public release | more Git administration |

**Recommendation:** A. This is as before (#19-#22), each package is small enough for an independent review. Bundling via C remains possible upon release.

## Risks and Compatibility

- **HA floor (`hacs.json`):** unchanged. `issue_registry` and `logbook` have been around for a long time.
- **OpenWrt 24.x/25.x:**
  - `log read` with `stream:false` only tested on 12/25. On older versions, F6 falls back to `log_status=unavailable`.
  - Without usteer, F4 reverts to the variant without signal comparison.
  - Dumb APs without DHCP server: F5b only on the gateway.
- **Multiple routers:** F2, F4 and F5a calculate via `fleet.py`. Entity reads data from other entries (pattern `device_tracker.py`). Calculation while reading, not in the poll.
- **`unique_id`/Registry:** only new entities, no migration. For naming rules see AK8.
- **ACL v6 (P3):** Risk triggers. The deploy restarts rpcd per router, and after #21 there is no more rpcd load by `rc list`.
- **Logs and Events:** Event payloads contain MACs and hostnames (like the trackers), but no credentials. Diagnostics remain redacted.

## Work packages

| ID | role | Content | Files (core) | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| P1 | HA | F9 RAM Warning | `coordinator.py`, `issues.py`, `sensor.py`, `__init__.py`, texts | #22 | S | AK1, tests for hold time, hysteresis, replacement formula without `available`, Unload |
| P2 | HA+OpenWrt | F2 channel plan | `api.py`, `channel_plan.py` (new), `fleet.py`, `sensor.py`, texts | P1 | M | AK2, `tests/test_channel_plan.py` with all cases |
| P3 | OpenWrt+HA | F6 log ingest + ACL v6 | `acl_provisioning.py`, `scripts/ha-openwrt-router.json`, `api.py`, `log_parser.py` (new), `coordinator.py`, `logbook.py` (new), `sensor.py`, texts | P2 | M | AK3, ACL sync test, parser tests with real example lines (without MACs) |
| P4 | HA | F3 DFS | `coordinator.py`, `log_parser.py`, `sensor.py` | P2, P3 | S | AK4 |
| P5 | HA | F5 DHCP Health | `fleet.py`, `dhcp_health.py` (new), `api.py`, `device_tracker.py`, `sensor.py` | P3 | M | AK5 |
| P6 | HA | F4 Client Stability | `api.py` (usteer), `coordinator.py`, `fleet.py`, `device_tracker.py`, `binary_sensor.py`, `sensor.py` | P3 | M | AK6 |
| P7 | HA | F8 level 1 | `mac_utils.py` (new), `api.py`, `device_tracker.py` | – | S | AK7 |

Per package: own branch on the previous one, own PR, CHANGELOG entry, minor version +1 (1.31.0 …). README section only when entities or options visibly change.

## Validation plan

- **Local (G3):** `python ~/.claude/skills/project/scripts/checks.py --repo <worktree> --ruff-ci` (ruff like the CI, pinned to 0.17.3, plus pytest), plus new tests per package.
- **CI:** tests (Py 3.13/3.14), hateproof, hacs after PR creation; Auto-fix on every PR.
- **Hardware, read only:**
  - P2: `iwinfo info` of all radio modules.
  - P3: `log read` on all three routers, response size at `lines:200`.
  - P6: `usteer get_clients`.
  - No router change, no ACL deployment by hand.
- **Review (G4):** per PR independent (`/code-review` or fresh agent who only gets Diff and AK). P3 mandatory due to ACL and poll path.
- **Gap:** The behavior in a real HA instance is only checked when the release is installed. The tests are MagicMock-based, `pytest-homeassistant-custom-component` does not exist.

## Decisions

- 2026-10-27 - F9 with fixed constants (85%, 15 min, hysteresis 5%, < 16 MB), keine neue Option – keine Änderung an der Struktur der Options (Risikoauslöser), später erweiterbar – vom Nutzer freigegeben (2026-10-27)
- 2026-10-27 – Nur ein ACL-Sprung (v6 in P3) mit `log read` und `usteer get_clients` – nur ein rpcd-Neustart pro Router – vom Nutzer freigegeben (2026-10-27)
- 2026-10-27 – F8 nur Stufe 1 – Zusammenführen ist bei Familien-iPhones fehleranfällig – vom Nutzer freigegeben (2026-10-27)
- 2026-10-27 – Gestapelte PRs, ein Feature pro PR – wie #19–#22 – vom Nutzer freigegeben (2026-10-27)
- 2026-10-27 – P1: Das Issue verschwindet erst, wenn der Druck unter 80 % liegt **und** wieder mindestens 16 MB verfügbar sind – sonst würde ein kleiner Router (z. B. 64 MB, 79 %, 13 MB frei) im 15-min-Takt flattern; betrifft nur Router unter 80 MB RAM – Abweichung vom Wortlaut von AK1, vom Coordinator entschieden, im PR zur Bestätigung durch den Nutzer genannt
- 2026-10-27 – P2: Das Issue `channel_plan_conflict` ist flottenweit (eins für alle Router). „Zwei Auswertungen in Folge“ = zwei aufeinanderfolgende Polls desselben Routers, in denen er an einem Konflikt beteiligt ist; ausgewertet wird nach jedem Poll über einen Coordinator-Listener. Konflikt = alle Befundtypen außer `dfs`, also auch `non_standard_24` (wörtlich nach AK2) – Umsetzungsdetail
- 2026-10-27 – P6: Konstanten N = 10 min Haltezeit (AK: „seit N min“), schwaches Signal ohne usteer ≤ −75 dBm, Reconnect = Anmeldung ≤ 5 min nach Abmeldung am selben Router (Roaming zählt nicht), instabil ab 3 Reconnects/24 h; „anderer AP“ = Knoten eines anderen Routers (usteer `<ip>#…`), nicht ein anderes Funkmodul desselben Routers. `usteer get_clients` liefert auf jedem Knoten die Flottensicht (~38 KB); jeder Router wertet nur Clients an seinen eigenen Knoten aus, Abfrage nie im selben Poll wie der Log-Abruf; ein entfernter Knoten zählt nur mit gleichem Band und gleicher SSID (unbekannt → wird verglichen); Reconnect nur am selben Interface – Umsetzungsdetail
- 2026-10-27 – P5: `dhcp_status` als Tracker-Attribut (`ok`/`pending`/`dhcp_missing`/`static_no_lease`), berechnet beim Lesen über alle Router (Leases, ARP, statische Hosts); ohne sichtbare Lease bei irgendeinem Router bleibt es leer, damit ein Netz ohne lesbare Leases nicht nur `dhcp_missing` zeigt. Pool-Sensor pro aktivem Pool, unique_id `<entry>_dhcp_pool-<pool>` (Bindestrich, damit Pool-Namen nie die Legacy-Teilstrings bilden). `uci get dhcp` beim 2. Poll auf jedem Router, danach alle 10 Polls nur bei aktivem Pool (Plan: „nur Gateway“) – Umsetzungsdetail
- 2026-10-27 – P4: Kanalwechsel = Kanal **oder** Kanalbreite eines Funkmoduls (phy, Band) ändert sich zwischen zwei Polls (Radar im Nebenkanal verkleinert oft nur die Breite); Beleg = DFS-Logzeile desselben Funkmoduls in den letzten 15 min; ein Kanalwechsel zieht den Log-Abruf vor und startet dessen Takt neu; `dfs_events_24h` zählt alle DFS-Logzeilen und Kanalwechsel; als Beleg zählen nur `radar_detected`, `new_channel`, `cac_failed` (ein manueller Wechsel auf einen DFS-Kanal startet auch einen CAC) – Umsetzungsdetail
- 2026-10-27 – P3 (nach Review): Status `not_permitted` statt `unavailable` – `unavailable` ist in HA reserviert (Frontend/Automationen zeigen ihn als Ausfall); Abweichung vom Wortlaut von AK3, vom Coordinator entschieden, im PR genannt
- 2026-10-27 – P3 (nach Review): Zeilenzahl adaptiv (zuerst 250, dann 1,5 × zuletzt gesehene Zeilen + 20, 100–700; nach Lücke 700); Events nach Priorität (PSK/Handshake/DHCP vor Inaktivität); logd-Neustart auch über die Zeit der letzten Zeile erkannt; unplausible Router-Zeit → Empfangszeit; `device_id` im Event fürs Geräte-Logbuch – Umsetzungsdetail
- 2026-10-27 – P3: Abruf mit `lines: 250` statt 200 – live füllt eine DHCP-DISCOVER-Schleife den Gateway-Puffer mit ~120 Zeilen/min, 250 Zeilen (~40 KB) decken 2 Polls ab; was trotzdem fehlt, zählt `missed_lines` – Umsetzungsdetail
- 2026-10-27 – P3: Events nur für Problemfälle (`psk_mismatch`, `inactivity_timeout`, `handshake_failed`, DHCP `nak`/`decline`/`no_address`); An-/Abmeldungen und DHCPACK nur zählen (Grundlage für P6) – sonst verdrängen Routine-Events bei 10 pro Abruf die Fehler – Umsetzungsdetail
- 2026-10-27 – P3: DHCP-Events aus AK5 (c) sind mit P3 umgesetzt, P5 nutzt sie – Umsetzungsdetail
- 2026-10-27 – P2 (nach Review): Funkmodule mit STA-/Mesh-Uplink (Repeater, 802.11s) sind `backhaul` und bilden nie `same_channel`/`overlap` – sie müssen den Kanal des Partners teilen; Issue wird erst nach zwei konfliktfreien Auswertungen aufgehoben, ein fehlgeschlagener Poll ändert nichts; Funkmodule nach (phy, Band) zusammengefasst; Band aus dem Namen wird über die Kanalnummer korrigiert – Umsetzungsdetail
- 2026-10-27 – P1 (nach Review): Grenzwerte gegen den ungerundeten Druck; nicht lesbares `available` (oder 0 bei freiem Speicher) → Ersatzformel statt 100 %; eine Lücke > 2 poll intervals without measured value restarts the hold time - implementation detail
- 2026-10-27 - P1: Replacement formula without `available` = free + buffer + max(Cache − Shared, 0) - tmpfs pages are in the cache but cannot be released - implementation detail

## Test protocol

- 2026-10-27 – Plan P1–P7 released by user (Gate G2)

- 2026-10-27 `feature/extended-wifi-sensors-option@83533be` - Live sample reading on `openwrt`/`ap2`/`ap4` (see findings) · CI #22: green
- 2026-10-27 `feature/ram-pressure-repairs` (P1) - local: ruff 0.17.3 check/format ✓ · pytest green (Py 3.13, HA 2026.2.3) · Hardware: no new query (fields from `system info`, live sample above) · Review: independent (fresh agent) - none P0/P1; Fixed P2 (broken `available`, 16MB condition text) and P3 (rounding, poll gap, two-entry test); open P3: wall clock instead of monotonous time
- Documentation checked: https://contributors.home-assistant.io/core/integrations/repairs/, 2026-10-27, `async_create_issue`/`async_delete_issue` unchanged, no deprecation
- 2026-10-27 `feature/channel-plan` (P2) – Live sample reading `iwinfo info` of all AP interfaces on `openwrt`/`ap2`/`ap4`: `phy`, `channel`, `center_chan1`, `htmode`, `frequency` available (20 MHz: `center_chan1` = channel; HE40 on 36: 38). Current plan 1/6/11 and 36@40, 44, 48 → no findings (shown as test) · local: ruff 0.17.3 ✓ · pytest 830 passed · Review: independent – ​​no P0/P1; P2 (issue flutter on failed poll, mesh/repeater false alarm, band/phy assignment) and P3 (own radio modules during setup, `band` in the attribute, counter during unload, tests 1/5 and 144/149); open P3: Sensor calculates twice per status letter (low), UCI fallback does not recognize deactivated radio modules
- 2026-10-27 `feature/log-ingest` (P3) - Live sample reading `log read` on `openwrt`/`ap2`/`ap4`: Answer `{"log":[{msg,id,priority,source,time}]}`, `id` continuous, `time` in ms; Buffer ~620-640 lines, ~166 B/line (200 lines ≈ 32-34 KB); Time span of the gateway buffer ~5.5 min (DHCP DISCOVER/OFFER loop of a client + SSH logins of the measurement), APs 15–36 min. Line formats hostapd/dnsmasq-dhcp/usteer shown as tests (without real MACs) · local: ruff 0.17.3 ✓ · pytest green · rpcd-RSS at `log read` not measured over HTTP (needs a session with ACL v6, i.e. deploy) – gap · Review: independent (mandatory) – no P0/P1; P2 (`unavailable` reserved, 250 lines too few on the gateway) and P3 (error after retrieval, logd restart, router time, priority, `--log-dhcp`/DUID, logbook name/`device_id`); open P3: Default timeout 10 s for `log read`
- 2026-10-27 `feature/dfs-events` (P4) - Live sample reading `logread | grep DFS/radar/CAC` on `openwrt`/`ap2`/`ap4`: no DFS lines (currently no DFS channel in use); Line formats therefore taken from hostapd (`DFS-RADAR-DETECTED freq=…`, `DFS-CAC-START freq=… chan=…`, `DFS-NEW-CHANNEL …`) – gap: not seen live · local: ruff 0.17.3 ✓ · pytest 935 passed · Review: independent – ​​no P0/P1; P2 (clock after early log retrieval, receipt assignment via iwinfo-`phy` and only 5 GHz, limiter key with frequency) and P3 (forgotten radio modules, missing `htmode`, time base of the receipts, logbook width, own counter for channel changes, README, receipt only `radar_detected`/`new_channel`/`cac_failed`) fixed
- 2026-10-27 `feature/dhcp-health` (P5) - Live sample reading on `openwrt`: rpcd login `root` has allowed `read '*'`, `uci get dhcp` via luci-mod-network; 4 active pools (/24, start 100, limit 150) plus `wan` with `ignore`, 40 static hosts, 40 leases. On the gateway a client hangs in a DHCP DISCOVER/OFFER loop (case for `dhcp_missing`) · local: ruff 0.17.3 ✓ · pytest green · Review: independent – ​​no P0/P1; Fixed P2 (stale leases of a failed DHCP server, anonymous pool names) and P3 (stopped dnsmasq, infrequent prompts, static host with ARP, documentation); open P3: Borderline cases `start` ≥ subnet size/double MAC in two pools; Pool sensor deliberately active by default (one sensor per pool, few)
- 2026-10-27 `feature/client-stability` (P6) - Live probe reading `ubus -v list usteer` and `usteer get_clients` on `openwrt`/`ap2`: Method exists, response {client MAC: {node: {connected, signal}}}, local nodes `hostapd.<if>`, removed `<ip>#hostapd.<if>`, on each node the fleet view, ~38 KB; `remote_info`/`local_info` would have `freq`/`ssid` per node, but are not in ACL v6 (release: only `get_clients`) - band/SSID of remote nodes therefore via router host + AP interfaces of the fleet · local: ruff 0.17.3 ✓ · pytest green · Review: independent - **2 × P1** (usteer failure left old sticky candidates standing, old baseline lines counted as reconnects) and P2 (same poll as log retrieval, comparison across bands, band steering as reconnect, `unstable_clients` 0 instead of unknown) fixed; open P3: one usteer query per router instead of per fleet, standard timeout 10 s, `connected` state 2 from usteer, mesh repeater with a radio module in fallback
- 2026-10-27 `feature/random-mac` (P7) – no router call necessary (bit 0x02 of the first octet) · local: ruff 0.17.3 ✓ · pytest green · Review: independent – no P0/P1; P2 (`random_mac` in the topology snapshot, OUI entry `d24e4f` in the locally managed area) and P3 (SSH fallback without enrichment, stricter MAC check, constant, test MACs from RFC 7042) fixed · Gap: the panel (`frontend/topology/src/api.ts`, own OUI table) checks `random_mac` not yet
