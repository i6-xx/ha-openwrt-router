[English](2026-11-16-realtime-rca.en.md) · [Deutsch](2026-11-16-realtime-rca.md)

# Real-time diagnostics and automated root cause analysis (RT) plan

As of: 2026-11-16 · Author: Session RT-1 · Basis: `feature/network-intelligence` @ 4cef6a8 (NI P1–P6)
Status: **Phase A (Analysis and Plan).** No production code. Phase B only starts after approval by the
Master after NI-1 (P5 Review Fixes, P7, P8) is finished; then rebase to the new status.

Principle: RT **extends the NI** (`net_events.py`, `net_rules.py`, `net_engine.py`, `log_parser.py`,
`api.py`, panel). No second event, incident or alarm system is created. There are only new modules
for things that NI doesn't have yet: the event stream, the reason code table and the AI interface.

Marking in this document:
- **[live]**: seen reading on the routers on 2026-11-16.
- **[Source]**: proven in the source code (source indicated), not seen live.
- **[unverified]**: Acceptance. Checked in phase B before code is built on top of it.
- **[RT decision]**: small decision from RT-1, master can overturn it.

---

## 1. Key message feasibility

1. **Real time works without a new packet.** `uhttpd-mod-ubus` provides the endpoint on all six routers
   `GET /ubus/subscribe/<objekt>` as server sent events (`text/event-stream`) to **[live + source]**.
   - Without a session it responds with `{"code":-13,"message":"Permission denied"}` (HTTP 200).
   - Unknown paths return 404 **[live]**.
   - The session comes via `Authorization: Bearer <sid>` **[Source]**.
2. **Only one ACL right is missing.** `uh_ubus_allowed(sid, path, ":subscribe")` is checked **[Source]**.
   - No ACL file on the routers contains `subscribe` **[live]**.
   - The HA-ACL (`ha-openwrt-router.json`, version 8) only allows `get_clients` and `hostapd.*`
     `get_status` **[live]**.
   - A small ACL extension is therefore necessary (Section 9). It needs the user's approval.
3. **hostapd delivers push events via ubus.** A one-time `ubus subscribe` via SSH (45 s, after
   terminated) immediately delivered `probe` events on the gateway, ap5 and ap6, and one on the gateway too
   `link-measurement-report` **[live]**.
   - According to binary strings and ucode sources, wpad also knows `auth`, `assoc`, `disassoc`,
     `sta-authorized`, `beacon-report`, `bss-transition-query/-response` and `bss.add/remove`
     via the object `hostapd` **[Source]**.
   - In a 10-minute measurement on all six, there were no auth, assoc or disassoc events. In
     However, there were no connection changes in this window. The live proof is therefore
     **open** and part of pilot P0.
   - 802.11k reports (`beacon-report`, `link-measurement-report`) came live on the gateway
     RCPI (Section 3.4).
4. **No numeric reason codes in normal operation.**
   - wpad does not contain the string `reason_code` **[live]**.
   - The log only writes plain text like “deauthenticated due to inactivity”, “disconnected due to
     excessive missing ACKs” or “local deauth request” **[live]**.
   - Numbers are only available with higher hostapd log levels. I don't recommend that (RAM on ap6, log rate).
   - RT therefore maps plain text **and** number to the same categories (Section 6.3).
5. **Last.** The stream costs practically nothing on the router. On ap6 the free changed
   Memory only decreased by −0.5 MB during the trial, and that was for the SSH testing process, not SSE.
   - The **data volume of the sample events** is expensive: gateway ≈ 107 events or 40 KB per 30 s
     (≈ 1.3 KB/s, ≈ 115 MB/day), ap6 ≈ 4 events or 1.4 KB per 30 s **[live]**.
   - Probes cannot be filtered on the server side via SSE **[Source]**. HA immediately discards it
     Parse.
6. **One connection per object.**
   - SSE subscribes to exactly one object per request, without wildcards **[Source]**.
   - That's 6 to 9 HTTPS streams per router, around 45 across the fleet.
   - According to source ubus does not count against `max_requests=3` (`ubus_dispatch` without `.script`)
     **[Source]**.
   - `max_connections=100` is enough **[live]**.
   - The storage per TLS connection on ap6 is **[unverified]** and pilot criteria (Section 9).
7. **The stream has no timeout and no keepalive.** It ends when the object disappears
   (`remove_cb` → `request_done`, i.e. with hostapd restart, WLAN reload or router restart) or
   if the connection breaks **[source]**.
   - The ACL is only checked when subscribing. A running stream therefore survives the expiration of the
     300s tokens **[Source]**.
   - Whether uhttpds `network_timeout=30` separates quiet streams is **[unverified]**. The pilot clarifies that.
     The client can handle it with backoff anyway.
8. **Fallback remains the existing log ingest** (`ubus log read` with cursor). It is necessary and
   remains active because it provides dnsmasq, netifd, kernel and plaintext reasons that the stream does not have.
   - The logd ring is small: `log_size=64` KB, about 610-630 lines. That’s ≈ 1 day on gateway,
     on ap5 ≈ 8.5 h, on ap6 ≈ 22 h **[live]**.
   - If HA fails for a longer period of time, gaps arise. The NI already reports it as `system.log_gap`.

> **As of 2026-11-16 according to Pilot P0: This recommendation is outdated.** SSE released uhttpd 2025.10.03
> crash (9.4). The cause is a known uhttpd bug (9.5), which was later fixed. **Decided
> (User, via the master): Way D.** Real time runs via the log ingest for every poll (9.6, construction steps
> in 8). SSE will come later, with its own release for a cross-check on ap5 and separate release
> for a uhttpd update. Points 1-7 below remain as measurement reports.

**Original recommendation (Phase A, deprecated):** Real-time via HTTP-SSE over the existing ubus session.
- New packages: none.
- New processes on the router: none.
- SSH: none.
- An ACL line is required, introduced as a pilot on two routers.
- If a stream is not running, the NI continues to work via log and poll, just like today.

---

## 2. Gap analysis (sections 2-8 of the assignment)

Status: **fulfilled** (by NI, with reference) · **partial** · **new**.
Locations relative to `custom_components/openwrt_router/`, lines as of 4cef6a8.

### 2.1 Real-time WiFi events (Order §2)

| Requirement | Status | Location / gap |
|---|---|---|
| Event-based, persistent, asynchronous capture | **new** | Today only polling: `api.get_log_entries` (`api.py:1908`, `stream:false`) all `LOG_READ_INTERVAL_CYCLES=2` polls (`const.py:518`). → RT2/RT3 |
| hostapd via ubus | partially | Poll `get_clients` and `get_status` only. No subscription. → RT2/RT3 |
| netifd, syslog, hostapd/wpad logs | fulfilled | `log_parser.py` `_HOSTAPD_PATTERNS` (Z.167-218), netifd/kernel/dnsmasq pattern. `parse_entry` (Z.315) |
| iwinfo and station statistics | partially | Poll (`api.py`). No RSSI history per client |
| Assoc and Disassoc | fulfilled (log) | `AP-STA-CONNECTED/DISCONNECTED`, `IEEE 802.11: associated/disassociated`. Real time via stream: new |
| Auth Failures, WPA Handshake | fulfilled (log) | `AP-STA-POSSIBLE-PSK-MISMATCH`, “handshake failed”, EAPOL timeout, invalid MIC, SAE. Detectors `wifi_auth_failures`, `wifi_auth_wave` |
| Deauth | fulfilled (log) | “deauthenticated [due to X]” |
| Repeated reconnects | fulfilled | `net_rules._reconnects` (Z.3443-3525), rule `wifi_reconnect_storm` |
| Roaming, frequent AP changes | fulfilled | `_roam_finding` (Z.4077), `_band_finding` (Z.4037), `_steer_moves` (Z.4132, usteer) |
| Aborts when RSSI is weak | partially | `_weak_cause` (Z.2966) only confirms when measuring ≤ −75 dBm, at most one poll old. RSSI “before termination” is missing → RT5 |
| Simultaneous Disconnects | fulfilled | `_mass_disconnect_log` (Z.3595), `_mass_disconnect_poll` (Z.3699) |
| Reason Codes according to specification | partially | Plaintext normalization only `log_parser._wifi_reason` (`REASON_*`, Z.65-74). No 802.11 table → RT1 |
| Observed vs. Inferred | fulfilled | `Origin` (`net_events.py:55`), `INFERRED_CONFIDENCE_CAP=0.6` (`net_rules.py:69`) |
| Resource-saving fallback | fulfilled | Log cursor, adaptive line count 100-700, `LOG_EVENTS_PER_FETCH` |
| Data losses documented | partially | `system.log_gap` (`net_engine.py:187, 1274`). Stream gaps missing (→ RT3); User documentation is missing (P8 + RT10) |

### 2.2 Reconnect and roaming analysis per client (assignment §3)

| Requirement | Status | Location / gap |
|---|---|---|
| Reconnects per 5/10/60 min | partially | Control window 600 s (`DEFAULT_SETTINGS`, `net_rules.py:142`), `client_stability.RECONNECT_WINDOW_SECONDS=300`. No 60-minute window per client |
| Disconnect frequency | partially | `client_stability.AssociationTracker.counts` (Z.193), `EventCounters`. No rate per client |
| Average connection time | **new** | `get_clients` does not return `connected_time`. Can only be derived from assoc/disassoc pairs |
| AP change | fulfilled | `wifi_roam_flapping`, `wifi_band_flapping` |
| RSSI before and after cancellation | **new** | `NetEvent.signal` has only one value |
| Auth and Assoc Errors | fulfilled | `wifi_auth_failures`, `wifi.assoc_rejected`, `wifi.sae_failed` |
| Disconnect reasons | partially | `params["reasons"]` to `wifi.reconnect` (Z.3521), plain text only |
| Configurable thresholds | partially | `DEFAULT_SETTINGS["thresholds"]` and `merge_settings` (Z.247) with limit test. UI only with P7 route `/intelligence/settings` |
| Report with severity, evidence, confidence | fulfilled | Incident: `severity`, `evidence[]`, `confidence` |
| Recommendation | **new** | No recommendation text in `net_*.py`, `strings.json` or `translations` → RT7 |

**Overlap with CS-1** (“Client Stability Intelligence”: History, Score, AP Comparison): §3 is
almost identical. Suggestion in Section 11, Question F3.

### 2.3 Correlation Engine (Assignment §4)

| Scenario | Status | Location / gap |
|---|---|---|
| A: AP down, 12 clients | fulfilled | `router_unreachable` is root (tier 2, `ROOT_TIERS` `net_rules.py:4405`), children over `AlarmMachine.correlate`. Test with 20 clients: `test_ak1_ap_outage_with_20_clients_is_one_root` |
| B: LAN uplink flaps plus client aborts | partially | `lan_port_flap`, `lan_uplink_down` (Tier 5), `wifi_mass_disconnect` as a child. `lan_port_flap` is **not** in `ROOT_TIERS`; no combined test → RT7 |
| C: single ESP32 unstable, rest ok | partially | That leaves `Scope.CLIENT`, hypotheses in `_reconnects`. No explicit check “other clients on the same AP/radio inconspicuously” as an indicator → RT7 |
| D: multiple clients without DNS, IP ok | partially | dnsmasq log lines only (`dns.query_limit`, `dns.no_servers`), hypothesis 0.5. No measurement of the client view → RT7 (option HA-DNS-Probe, F4) |
| E: multiple APs simultaneously | fulfilled | `lan_unreachable` (Tier 1), `build_topology` (Z.4475/4524) separates LLDP-observed from trunk-derived. Derived uplink only as a warning and with 0.6 |

### 2.4 Root Cause (Order §5)

| building block | Status | Location / gap |
|---|---|---|
| Sliding Window | fulfilled | `_Track` (`net_rules.py:418`), `WifiState.window_count` |
| Grouping, topology, temporal causality | fulfilled | `_ROOT_WINDOWS` (Z.4428), `correlate`, `_incident_link`, `_event_link` |
| Baselines | partially | Conntrack median only (`detect_conntrack`). No client or radio baseline → RT7 (small: reconnect baseline per client, F3 dependent) |
| Anomaly detection | partially | Thresholds. Intentionally not a statistical model (deterministic, comprehensible) |
| Confidence | fulfilled | `_confidence` (Z.1454), Derived Cause Cap |
| Confirmed / probable / possible | partially | Two levels (`CauseStatus`, `net_events.py:92`) plus number → RT6, Section 5 |
| Local AI interface | **new** | → RT8, Section 7 |

### 2.5 Dashboard (Assignment §6)

| Requirement | Status | Location / gap |
|---|---|---|
| Incident list, detail, timeline, alert icons | open in **P7** (NI-1) | Routes according to NI Plan c10. No Intel data in the panel today |
| Confidence level, chain of events, recommendations, duration, expand children | **new** (on P7) | → RT9 |
| Stream status per router | **new** | → RT9 |

### 2.6 Performance (Order §7)

| Requirement | Status | Location / gap |
|---|---|---|
| No SSH storms | fulfilled | Engine does not make router calls (`test_engine_adds_no_router_calls`). Log via ubus. RT remains SSH-free |
| Limited queues and history | fulfilled | `MAX_EVENTS=3000`, `MAX_INCIDENTS=500`, Store ≤ 1.5MB. Stream Queue → RT3 |
| Exponential Backoff | partially | Only adaptive row count and `USTEER_RETRY_CYCLES` → RT3 |
| Clean shutdown | fulfilled | `async_unload_net_intelligence`. Stream Tasks → RT3 |
| Robust during router and HA reboot | fulfilled (Log/Poll) | Baseline with log mark, `.bak` store. Stream Reconstruction → RT3 |
| Minimum required ACLs documented | partially | `acl_provisioning.py` ACL v8. `:subscribe` new → Section 9 |

### 2.7 The 12 test scenarios (assignment §8) against `tests/test_net_*.py`

| # | Scenario | Available | Gap → construction phase | Occupied in 1.41.0 (Path D) |
|---|---|---|---|---|
| 1 | 8 reconnects in 10 min | `test_net_wifi.py::test_reconnect_storm_with_weak_signal_confirms_the_cause`, `::test_reconnects_with_good_signal_list_hypotheses_only` | Additionally via stream events (RT5) | `test_net_rt_log.py::test_scenario_1_reconnects_in_ten_minutes_with_reason_category` (Log with basic category instead of stream) |
| 2 | Normal roaming without false alarms | `test_band_steering_and_roaming_are_no_reconnect`, `test_net_wifi_review.py::test_m4_ping_pong_roaming_counts_no_reconnect`, `::test_m3_deep_sleep_client_is_no_reconnect_storm` | With stream events, including FT-Roam (RT5) | `test_net_rt_log.py::test_scenario_2_steering_roam_is_no_alarm` |
| 3 | Roaming flapping between two APs | `test_roam_flapping_with_usteer_is_observed`, `test_roam_flapping_without_usteer_from_poll_differences` | – (Stream variant RT5) | `test_net_rt_log.py::test_scenario_3_roam_flapping_with_reason_lines` |
| 4 | AP failure with 12 clients | `test_net_correlation.py::test_ak1_ap_outage_with_20_clients_is_one_root`, `test_net_p6.py::test_ak1_scenario_fires_only_the_outage` | Exactly 12 clients, stream stops (RT10) | `test_net_rt_scenarios.py::test_scenario_4_ap_outage_with_12_clients_is_one_root` (exactly 12 clients; no stream, the aborts come with the next log) |
| 5 | Single unstable ESP32 | **none** in the strict sense | New test with comparison to the other clients (RT7) | `test_net_rt_scenarios.py::test_scenario_5_*` (5 tests: quiet neighbors, too few, different radio, own cancellations, no client list) |
| 6 | LAN uplink flapping | `test_net_infra.py::test_scenario_lan_port_flapping_opens_one_port_incident`, `test_net_correlation.py::test_inferred_uplink_down_from_the_topology_port` | Flap **plus** client aborts as one incident (RT7) | `test_net_rt_scenarios.py::test_scenario_6_*` (9 tests: port flap as root, own uplink, derived edge, foreign port, WLAN events, uplink down over it, no login errors as a result, windows per flap, no auth events as a result) |
| 7 | Common DNS failure | `test_scenario_dns_trouble_is_one_aggregated_hypothesis_event`, `test_wan_down_with_dns_lines_explains_them` | Multiple clients, DNS view (RT7, F4) | `test_net_rt_scenarios.py::test_scenario_7_shared_dns_failure_is_one_event_not_per_client` (dnsmasq lines only, no DNS sample, F4 open) |
| 8 | Multiple APs at the same time | `test_ak2_all_routers_down_is_one_lan_incident`, `test_staggered_polls_settle_into_one_root` | – | unchanged, see “Existing” |
| 9 | Dedup | `test_duplicate_log_lines_count_once`, `test_same_event_id_fed_twice_counts_once`, `test_scenario_duplicate_polls_and_lines_count_once` | Stream vs Log (RT5) | `test_net_rt_log.py::test_scenario_9_lines_read_twice_count_once` (Stream omitted; duplicate lines in one batch) |
| 10 | Missing event data | `test_missing_log_lowers_coverage_and_never_reads_healthy`, `test_scenario_missing_log_and_missing_acl_rights`, `test_net_score.py::test_no_data_is_unknown_never_100` | Missing `:subscribe` right (RT3) | `test_net_rt_scenarios.py::test_scenario_10_no_right_to_read_the_log`, `::test_log_age_per_router_in_the_summary` (no `log read`; `:subscribe` omitted with RT4) |
| 11 | Router and HA reboot | `test_save_and_restart_restore_everything`, `test_baseline_after_restart_fills_the_gap_from_the_mark`, `test_scenario_router_reboot` | Stream reconstruction after reboot (RT3) | `test_net_rt_scenarios.py::test_scenario_11_log_gap_after_a_router_reboot` |
| 12 | Cancel and restore event stream | only log variants (`test_open_storm_stays_open_while_the_log_is_unreadable`, `test_baseline_starting_after_the_mark_records_a_log_gap`) | **new** (RT3) | `test_net_rt_scenarios.py::test_scenario_12_log_read_fails_and_comes_back` (Log instead of Stream) |

The mapping for 5-8 comes from test names and docstrings. Added to RT10: the last column
lists the new tests for path D (log every poll, no stream); the “Existing” column is unchanged.
English version of the table: `docs/realtime-rca.md`.

---

## 3. Measurement results per router (2026-11-16, read only)

Method: SSH aliases, one-time shell scripts, no writes except sample `/tmp` files that
were then deleted. No packages, ACLs or configurations changed. Every testing process was followed
The runtime ended with `kill` and checked “clean”. Note: BusyBox does not have a `timeout` here; the first
The attempt therefore did not start at all (checked: no residual process).

### 3.1 Inventory

| Routers | OpenWrt/Target | uhttpd + mod-ubus | rpcd | wpad | usteer | RAM available | Uptime |
|---|---|---|---|---|---|---|---|
| gateway | 25.12.1 mediatek/filogic | 2026.08.24 | 2026.10.04 | wpad-mesh-openssl 2025.08.26-r6 | yes | ≈ 117 MB | 11d |
| ap2 | 25.12.1 mediatek/filogic | 2025.10.03 | 2025.12.03 | wpad-mesh-openssl -r1 | yes | ≈ 120MB | 11d |
| ap3 | 25.12.1 mediatek/filogic | 2025.10.03 | 2025.12.03 | wpad-mesh-openssl -r1 | **no** | ≈ 119 MB | 11d |
| ap4 | 25.12.1 mediatek/filogic | 2025.10.03 | 2025.12.03 | wpad-mesh-openssl -r1 | yes | ≈ 120MB | 11d |
| ap5 | 25.12.6 ipq40xx | 2026.08.24 | 2026.10.04 | wpad-mesh-openssl -r6 | yes | ≈ 88 MB | 5d |
| ap6 | 25.12.2 ath79 (mips) | 2025.10.03 | 2025.12.03 | wpad-mbedtls -r2 | **no** | **≈ 16 MB** | 10 pm |

Together on all six **[live]**:
- uhttpd: `-u /ubus -t 60 -T 30 -k 20 -A 1 -n 3 -N 100`, HTTPS on 443.
- `/usr/lib/uhttpd_ubus.so` includes `subscribe/`, `:subscribe`, `Bearer`, `text/event-stream` and `data: %s`.
- rpcd login `root` with `read='*'`/`write='*'`. So every ACL group gets the HA session from `acl.d`.
- logd `-S 64`, `log_size=64`, `log_proto=udp`. No `log_level` set for hostapd.
- ubus objects: `hostapd`, `hostapd-auth`, `hostapd.phyX-apY` (gateway 6, ap2 7, ap3 6, ap5 8, ap6 7), `iwinfo`, `log`, `network.*`.

### 3.2 SSE endpoint (unauthenticated, from this PC)

| Routers | `GET /ubus/subscribe/hostapd.phy0-ap0` | `GET /ubus/list/` | `GET /ubus/doesnotexist` |
|---|---|---|---|
| gateway | 200 `{"code":-13,"message":"Permission denied"}` | 500 Invalid argument | 404 |
| ap6 | 200 `{"code":-13,"message":"Permission denied"}` | 500 Invalid argument | 404 |

The endpoint exists on old (2025.10.03) and new (2026.08.24) uhttpd versions. A real one
I couldn't test event transmission via SSE: I don't have a router password and a session via
Creating SSH would be a (cursory) change → Pilot P0 in Section 9.

### 3.3 ubus push events (SSH, `ubus subscribe` to all `hostapd.*`, one-time)

| Routers | Duration | Events | Bytes | RAM available before → during |
|---|---|---|---|---|
| gateway | 45s | 136 samples, 1 link measurement report | – | 122 080 → 122 268 KB |
| gateway | 30s | 107 | 40 626 | – |
| ap5 | 45s | 40 sample | – | 85 688 → 85 480 KB |
| ap6 | 45s | 55 sample | – | 16,704 → 16,212 KB |
| ap6 | 30s | 4 | 1 376 | – |

`ubus listen` (global events) did nothing on all three in 45 s.
CPU according to `top`: `ubusd`, `hostapd` and test process 0% each.

sample payload **[live]**: `address`, `ifname`, `target`, `signal`, `freq`, `ht_capabilities`,
`vht_capabilities` … (≈ 380 bytes).

**10-minute measurement (all six, probes filtered out on the router):** see 3.4.

### 3.4 10 minute measurement

Schedule: 18:07:27–18:17:27, all six at the same time. `hostapd` and all `hostapd.*` were subscribed.
`probe` was discarded on the router via `awk`. `ubus listen` ran in parallel. After that everything was done
`kill` finished and checked “clean” on all six.

| Routers | Events (without rehearsal) |
|---|---|
| gateway | 51 `beacon-report`, 22 `link-measurement-report` |
| ap2, ap3, ap4, ap5, ap6 | none |

- `ubus listen` remained silent on all six.
- **Cross-check in the log:** Between 6:07 p.m. and 6:17 p.m. there was **no** router on
  `AP-STA-CONNECTED/DISCONNECTED`, deauth or disassoc **[live]**. That none
  `auth`/`assoc`/`disassoc` events came, so doesn't mean anything. The live proof remains the responsibility of P0.
- **New and useful [live]:** The gateway delivers 802.11k measurement reports via push, presumably on
  Request from usteer **[unverified]**:
  - `link-measurement-report` with `address`, `rcpi`, `rsni`.
  - `beacon-report` with `address`, `bssid`, `channel`, `rcpi`, `rsni`.
  - According to 802.11, RCPI = 2 (dBm+110), so e.g. B. `rcpi 74` ≈ −73 dBm **[Source: 802.11-2020
    §9.4.2.37, Check formula in RT1 against the text]**.
  - Values ​​like `rcpi 198–202` at `antenna-id 3` are implausible and are discarded.
  - This means that for clients with 802.11k there is an RSSI history without polling, an option for “RSSI
    the demolition” (Section 6.1).
  - Volume: ≈ 7 events/min on the gateway.

### 3.5 What wpad can do (binary strings and ucode sources on the gateway)

- Strings in `/usr/sbin/wpad` (exact words) **[Source]**:
  - `probe`, `auth`, `assoc`, `disassoc`, `deauth`, `sta-authorized`, `beacon-report`,
    `bss-transition-query`, `bss-transition-response`, `link-measurement-report`.
  - Plus `reason` and `status_code`; `reason_code` is missing.
- `/usr/share/hostap/hostapd.uc` **[Source]**:
  - `hostapd` object: `notify("bss.<type>")` for BSS changes (Z.1380).
  - `hostapd-auth` object: `notify("sta_auth")` and `notify("sta_connected")` **with 1000 ms waiting time
    for an answer** (Z.1415, 1425).
  - → **RT does not subscribe to `hostapd-auth`.** A subscriber there influences auth decisions and
    delays every login. **[RT decision]**
- Whether `disassoc` contains a reason and how `auth`/`assoc` fill out their payload is
  **[unverified]** and will be verified live in P0. The code doesn't rely on it: reasons come
  still from the log (section 4.5).

### 3.6 Log inventory (last ≈ 24 h, `logread`)

- Most common hostapd patterns **[live]**:
  - `AP-STA-CONNECTED/DISCONNECTED`, `EAPOL-4WAY-HS-COMPLETED`.
  - `deauthenticated due to inactivity` (ap5: 27, ap6: 19).
  - `disassociated due to inactivity`.
  - ap5 only: `local deauth request` (4), `disconnected due to excessive missing ACKs` (3),
    `group key handshake failed` (1).
- The ring contains approximately 610-630 lines (gateway from 5:09 p.m. the previous day, ap5 from 9:30 a.m. the same day).

---

## 4. Event stream architecture

### 4.1 Overview

```
Router (uhttpd)                    HA
GET /ubus/subscribe/hostapd.phyX-apY ──SSE──► api.OpenWrtAPI.async_subscribe()   (einziger HTTP-Ort)
GET /ubus/subscribe/hostapd          ──SSE──►        │ parse → StreamEvent
                                                    ▼
                                       net_stream.RouterEventStream (1 je Router)
                                         • Task je Objekt, Backoff, Discovery
                                         • begrenzte Queue (deque, 512)
                                         • probe-Filter, Rate-Limit
                                                    │ Batch (≤ 2 s / ≤ 64 Events)
                                                    ▼
                                       net_engine.NetIntelligence.ingest_stream()
                                         • Dedup Stream ↔ Log
                                         • NetEvent(source=hostapd, origin=observed)
                                         • WLAN-Detektoren (entprellt, ≤ 1×/5 s)
                                                    ▼
                                       AlarmMachine / Korrelation / Score (unverändert)
```

The coordinator continues polling as today (60 s, adaptive). The stream does **not** trigger a coordinator refresh
out. **[RT decision]**: Real time should not lead to more router load.

### 4.2 Connection

- `api.py` gets `async_subscribe(obj) -> AsyncIterator[tuple[str, dict]]`.
  - Same `async_get_clientsession(hass)`, same TLS setup (`ssl_util.py`), `Authorization: Bearer
    <aktueller Token>`.
  - `ClientTimeout(total=None, sock_connect=10, sock_read=STREAM_IDLE_TIMEOUT)`.
- SSE parser in `api.py`: lines `event:`, `data:`, blank line. Maximum 64 KB per event, otherwise
  discard and count. Non-JSON-`data` is discarded.
- Answer `{"code":-13}` instead of `text/event-stream` means: Law is missing. Then no retry storm; the
  Stream status becomes `no_permission`, retry only after 1 hour or after successful ACL deployment.
- **Discovery:** `ubus list` via JSON-RPC (`hostapd.*`) at startup and after each `bss.add/remove`
  or Reconnect the `hostapd` object. `hostapd` and all `hostapd.<bss>` are never subscribed to
  `hostapd-auth`.
- **Silence detection:** There is no server keepalive. `STREAM_IDLE_TIMEOUT=600 s`. In silence
  The health check in the poll decides: If the object is still there according to `ubus list` and the stream is open,
  it remains open. If TCP aborts, reconnect. If `network_timeout=30` is a problem (P0), it will
  instead periodically reconnected; This is cheap because it is secured via log without event loss.

### 4.3 Backoff and restore

- Exponential with jitter: 2s, 4s, 8s... maximum 300s. Reset after 120s of stable connection.
- Router not reachable (coordinator reports `router_unreachable`): pause streams and follow this
  Coordinator status. No separate accessibility poll.
- Router restart: streams end (`remove_cb` or TCP reset), backoff. New object IDs via discovery.
  The log ingest covers the gap: cursor and baseline remain unchanged, Dedup (4.5) is prevented
  Double counting.
- Token expired or error code 6 when re-subscribing: use the existing re-login in `api.py`.
- **Stream gap as an event:** Every abort over 30 s generates a `system.stream_gap` (like `log_gap`,
  Severity info, not alarming). Coverage shows `stream: up | degraded | down | no_permission |
  disabled`.

### 4.4 Limit and load

- One `collections.deque(maxlen=512)` per router. If it overflows, the oldest one is discarded and
  counted (`dropped`). From the first loss onwards, a `system.stream_gap` is created with `reason=overflow`.
- **probe** is discarded immediately after parsing. The only exception is one counter per known
  Client MAC (privacy, volume). Foreign MACs are never saved. **[RT Decision]**
- `link-measurement-report` and `beacon-report` (live on the gateway, ≈ 7/min) provide RCPI for
  known clients. At most, the last value per client with a time stamp is saved (source for
  “RSSI before cancellation”). `bss-transition-*` is only counted.
- Engine batch: Flush every 2 s or at 64 events. Detectors run debounced at most every 5 s per
  routers. No event loop block: parsing happens incrementally per line; there is no blocking,
  because everything is async and no executor is necessary.
- Rough estimate: gateway ≈ 3.5 events/s sample, of which after the filter < 0.1/s. CPU load in HA
  negligible **[untested, measurement in RT3 with fixture replay]**.

### 4.5 Dedup between stream and log

- Stream events will be `NetEvent(source=Source.HOSTAPD, origin=OBSERVED)`. `Source.HOSTAPD` is there
  already (`net_events.py:62`).
- Key: `(router, mac, Klasse)` with class ∈ {connect, disconnect, auth_fail} and time window
  ±10 s.
- **The stream has priority.** A matching log line does not generate a second event. But it **complements**
  the stream event with the plain text reason (`params.reason`) and, if available, a reason number.
  This means that the cause of “inactivity” or “excessive missing ACKs” also has a reason in real time.
- If the log line comes before the stream (e.g. after reconnect), the same applies in reverse: the first event
  counts, the second just adds.
- Dedup storage: LRU with a maximum of 2048 keys per router, expiry after 60 s.
- Time: Stream events get the HA reception time (SSE has no timestamp). Carry log lines
  the router time. The existing `clock_skew` correction from NI is used for the comparison.

### 4.6 Shutdown and HA restart

- Cancel tasks via `entry.async_create_background_task` and in `async_unload_entry`. To the end
  is waited with a timeout of 5 s. The response is then closed so that uhttpd can serve its subscribers
  logs out (`uh_ubus_subscription_free`, **[source]**). **Correction after P0:** The function only exists
  from uhttpd commit `506e249` (2025-12-24). Missing in version 2025.10.03~ebb92e6b on ap2–ap4 and ap6
  her. A client abort leads to the well-known crash, see 9.5.
- `EVENT_HOMEASSISTANT_STOP`: same procedure.
- After HA restart: Streams restart. The time in between is covered by the log ingest (baseline with
  Log mark, already present).
- Nothing on the stream is persisted except counters in the coverage.

### 4.7 What in real time, what only via poll or log

| event | Real-time (stream) | Log (≤ 2 polls) | Poll |
|---|---|---|---|
| Assoc/Connect | yes, `assoc`/`sta-authorized` **[Check P0]** | yes | Client list |
| Disassoc/Deauth | yes, `disassoc` **[Check P0]** | yes, with plain text reason | Diff |
| Auth error, PSK incorrect, handshake | partial (`auth` with status **[unchecked]**) | yes | – |
| Roaming | yes (assoc on the new AP + disassoc on the old) | yes | usteer/Diff |
| RSSI | at probe/assoc (momentary value) | no | `get_clients` |
| BSS gone or new (radio off, DFS) | yes, `bss.*` | yes | Status |
| WAN, DNS, DHCP, Ports, Uplink, Services | no | yes | yes |
| AP completely gone | indirectly (all streams stop) | no | yes (`router_unreachable`) |

---

## 5. Confidence model (three levels, backwards compatible)

### 5.1 Today

- `cause_status`: `confirmed` | `hypothesis` (`net_events.py:92`).
- `confidence`: Number 0-1.
- `origin`: `observed` | `inferred`.
- Persists in store (event and incident), in bus event `openwrt_router_incident_event` (`cause`,
  `cause_status`, `confidence`) and in the Diagnostics whitelist. Entities do not carry any
  Cause attributes (`net_entities.py:190–198`).
- Unknown enum values ​​invalidate a store record when loading (`_enum` → `_InvalidRecord`).

### 5.2 Proposal: derived level `cause_level`

- `CauseStatus` and the store remain **unchanged**. New is `cause_level` ∈ {`confirmed`,
  `probable`, `possible`, `unknown`}. It is **calculated**, never persisted. A downgrade reads the
  Store continues to be error-free.
- Pure function `cause_level(cause, cause_status, confidence, evidence)` in `net_rules.py`:

| stage | Condition |
|---|---|
| `confirmed` (confirmed) | `cause_status == confirmed`. This already means: direct measurement available (basic rule for the user) |
| `probable` (probably) | `hypothesis` **and** ≥ 2 **independent** indicators **and** `confidence ≥ 0,5` |
| `possible` (possible) | `hypothesis`, otherwise |
| `unknown` | no cause (`cause is None`) or data missing (coverage `unknown`) |

- **Independent** means: different source families among the documents. Families: `log`, `stream`
  (hostapd), `poll`, `usteer`, `lldp`/`topology`, `fleet`, `ha_probe`. Two log lines are one
  Indicator. The receipts already have their `source` (`Evidence.from_event`). RT6 only complements them where
  she is missing.
- Derived topology (trunk map) counts as an indicator but never claims a physical one
  connection. The existing cap of 0.6 remains.
- Output additive:
  - Bus event also gets `cause_level` (existing keys unchanged).
  - API/Panel (P7 routes) show `cause_level`.
  - Diagnostics whitelist added.
  - Entities: optional attribute `top_cause_level` on the health sensor.
- Translation: `confirmed` = “confirmed”, `probable` = “probable”, `possible` = “possible”,
  `unknown` = “unknown”.
- Old automations on `cause_status` continue to run unchanged.

### 5.3 Exam

- Table test for all combinations.
- Store round trip: load old store fixture, `cause_level` appears, and nothing is created when saving
  new field in the store.

---

## 6. Further technical modules

### 6.1 Per-client key figures (order §3)

Depends on F3 (differentiation from CS-1). Required:
- Reconnects per 5/10/60 min.
- Disconnect rate.
- Average connection duration from assoc/disassoc pairs. If only one end is observed, the duration is considered
  `unknown`.
- AP change, auth and assoc errors, reasons.
- RSSI before and after abort: last poll value before disassoc and first value after
  Reconnect. Without value younger than 120 s: `unknown`.

Storage: LRU per MAC (≤ 1024 clients fleet-wide), ring buffer per client with ≤ 64 timestamps, only
in RAM. The reconstruction after a restart is done from the event store.

### 6.2 Recommendations (Assignment §3, §6)

- Per cause one key `rec_<cause>` in `strings.json`/`translations` (de, en), e.g. E.g.:
  - `weak_signal` → “Check signal: AP closer, antenna, force 2.4 GHz”.
  - `power_supply` → “Check the power supply of the device”.
  - `channel_interference` → “Check channel and sources of interference”.
- Recommendations are text about the cause. They never trigger an action.

### 6.3 Reason Codes (IEEE 802.11-2020, Table 9-49)

- New module `wifi_reasons.py`: Number → Key, Category (`client`, `ap`, `security`,
  `inactivity`, `unknown`) and whether it is an indication of weak signal, auth problem or AP action.
- Likewise plain text → Category for the forms seen live: inactivity, local deauth request, excessive
  missing ACKs (= `disassoc_low_ack`), group key handshake failed, PSK mismatch.
- Unknown numbers → `unknown`, never guessed.
- The table is checked against the specification and cited with the reference in the module docstring. None
  Values from memory: In RT1 the list with the hostapd source
  `src/common/ieee802_11_defs.h` (`WLAN_REASON_*`).

### 6.4 Scenarios B, C, D (assignment §4)

- **B:** `lan_port_flap` of AP uplink port as root candidate. A `ROOT_TIERS` entry between
  Router and uplink. `wifi_mass_disconnect` and client reconnects on the same AP within the
  Root window becomes children. Status: `confirmed` if the port flap is measured (netifd/Kernel
  link down); `probable` if only derived.
- **C:** New indicator “Peer comparison”: There are ≥ 3 other clients on the same AP/radio in the window
  Noticeable, and the radio was continuously active. Then the cause is `client_side` (radio link
  or device), never `router_*`. If the peer comparison is not possible (too few clients), the following applies
  `possible`.
- **D:** Today NI only sees dnsmasq log lines. Option (F4): HA checks the DNS servers itself as a client
  of the network (gateway `10.10.10.1`) via UDP DNS request for a fixed name. This works with the stdlib,
  without new dependencies, and at most every 60 s. “DNS faulty, IP accessible” is then one
  **Measurement**. Several clients with `no_ip` = no, but DHCP ok and DNS probe negative → an incident
  “common DNS disorder”.

---

## 7. Interface for a later local AI (without dependency)

- New module `net_explain.py`:
  - `class IncidentExplainer(Protocol)` with `async def explain(snapshot: dict) -> ExplainResult | None`.
  - `snapshot` = redacted incident view. It is the same editorial team as in Diagnostics: MACs
    shortened, no hostnames unless the user allows it.
  - `ExplainResult` = `{text, suggested_cause?, references[]}`.
- Registration: `hass.data[DOMAIN]["explainer"]`, standard `None`. No calls online, none
  Model file, not a new requirement line.
- A later add-on or other integration can be done using function `async_register_explainer`
  enter.
- Rules:
  - Result only as a note `ai_note` on the incident.
  - **It never changes** `cause`, `cause_status`, `cause_level` or `severity`.
  - Origin is marked as `origin=inferred, source=ai`.
  - Time limit 5 s. Errors are logged silently.
- Test with a fake explainer: Note appears, cause remains the same, timeout is observed.

---

## 8. Construction phases (Phase B, after approval)

### 8.0 Switch to path D (as of 2026-11-16, applies before the table in 8.1)

**Done (committed locally, not pushed):**
- RT1 `50b3944` (`wifi_reasons.py`);
- RT8 `39d4489` (`net_explain.py`, without hook in the engine);
- RT2 `7e086fc` (SSE client and `ubus_stream.py`, **remains unwired**).

**Locked until NI 1.40.0 is merged.** The reason is the shared files `net_engine.py`,
`net_rules.py` and `coordinator.py`. This is followed by a rebase and the master releases.

| step | Contents under path D | Files | Done when |
|---|---|---|---|
| **RT3-D** (replaces RT3) | Log for every poll | `const.py`: `LOG_READ_INTERVAL_CYCLES = 2 → 1`, **new** `USTEER_READ_INTERVAL_CYCLES = 2`; `coordinator.py` (usteer clock); Tests | See caution below. Log is read for every poll starting from the 2nd poll; usteer continues to run every 2 polls; Channel change continues to trigger log retrieval immediately; SSH fallback (300s) and CPU throttle (120s) remain unchanged. Full suite green |
| ~~RT4~~ | ACL `:subscribe` | – | **Not applicable under path D** (no ACL change). Only comes back with path B |
| **RT5-D** (replaces RT5) | Engine input from the log | `log_parser.py` (Reason enrichment via `wifi_reasons.from_log_reason`/`classify_text`), `net_events.py` (Kinds `wifi.disassoc`, `wifi.auth_failed` with category), `net_rules.py` (`LOG_EVENT_META`), `net_engine.py`; Tests | Scenarios 1/2/3/9 from log lines with basic category. No `ingest_stream`, no `system.stream_gap`, no additional router calls |
| **RT6** | `cause_level` | like 8.1 | like 8.1 |
| **RT7** | Correlation B/C/D, Per-Client, Recommendations | like 8.1 | like 8.1 |
| **RT8 hook** | Call explainer in the engine | `net_engine.py` (according to RT5-D) | Fake explainer in engine testing |
| **RT9** | Panel on P7 | like 8.1, but instead of “stream status per router”: age of the last log retrieval per router | like 8.1 |
| **RT10** | Scenarios, documentary | like 8.1 | Scenario 10: missing `log read` right instead of `:subscribe`. Scenario 11: Log gap after router reboot. Scenario 12: Log retrieval fails and returns (`system.log_gap`). Scenario 4 without stream termination. Documentation mentions the delay up to 60 s open |

**Attention RT3-D (found in the code, `coordinator.py` Z. 988-1008):**
- usteer runs today at the clock `LOG_READ_INTERVAL_CYCLES` and **never in the same poll as the log**
  (`self._last_log_poll != self._board_poll_count`).
- If only the constant is set to 1, every poll reads the log. Then usteer would **never again**
  queried, and client stability (F4) would be silently broken.
- RT3-D therefore needs its own usteer clock. In addition, usteer must be in the same poll as the log
  allowed to run, or it runs in the polls without changing the channel after the log has been retrieved.
- There is also a regression test: usteer is further queried at `LOG_READ_INTERVAL_CYCLES = 1`.
- The comment in `const.py` lines 541–543 needs to be adjusted.

**Way B later** (only after cross-checking on ap5 and uhttpd update, both with their own release): RT3
(Stream Manager with RT2) and RT4 (ACL v9) from 8.1 then apply again. Scenarios 10-12 then get
additionally their stream variants.

### 8.1 Original construction steps (Phase A, SSE route)

Order due to file conflicts:
- Without conflict with NI-1/CS-1: **RT1, RT2, RT8** (new files or `api.py`).
- Only after NI-1 and rebase: **RT3–RT7** (engine files).
- After P7: **RT9**.
- CS-1 and RT are never allowed to modify engine files at the same time; the master determines the order.

| Commit | Content | Files | Done when |
|---|---|---|---|
| **RT1** | Reason code table and plain text categories | new `wifi_reasons.py`, `tests/test_wifi_reasons.py` | Table matched with hostapd `WLAN_REASON_*`. Tests for all plain texts seen live. Ruff and pytest green |
| **RT2** | SSE client in `api.py` | `api.py`, `const.py` (stream constants), `tests/test_api_stream.py` | Parser tests (chunks across line boundaries, large events, `-13` response, abort). Same session and TLS. No new dependency |
| **RT3** | Stream Manager | new `net_stream.py`; `__init__.py` (Start/Stop); `const.py`; `config_flow.py` (option `realtime_events`, default off); `strings.json`, `translations/*`; `tests/test_net_stream.py` | Scenarios 10/11/12: missing permission, router reboot (object gone → discovery), abort with backoff (fake clock), queue overflow → `stream_gap`, clean unload without open tasks |
| **RT4** | ACL extension `:subscribe` | `acl_provisioning.py` (ACL v9), `tests/test_acl_provisioning*.py` | Only `hostapd` and `hostapd.*` get `:subscribe`. **Deploy only after user approval.** See Section 9: Auto-Deploy takes effect with every HA start |
| **RT5** | Engine input and Dedup | `net_engine.py` (`ingest_stream`), `net_events.py` (Kinds `wifi.assoc`, `wifi.disassoc`, `wifi.auth_failed`, `system.stream_gap`), `net_rules.py` (`LOG_EVENT_META`, Dedup), `log_parser.py` (Reason enrichment), `tests/test_net_stream_engine.py` | Scenarios 1/2/3/9 via stream events. Stream plus log counts once. Reasons are added from the log. No additional router calls |
| **RT6** | Confidence level `cause_level` | `net_rules.py`, `net_engine.py` (bus event), `net_events.py` (diagnostics whitelist), `net_entities.py` (attribute), `tests/test_net_cause_level.py` | Table test. Old Store is loading. Store schema unchanged. Bus event additive |
| **RT7** | Correlation B/C/D, Per-Client Metrics, Recommendations | `net_rules.py`, `net_engine.py`, `strings.json`, `translations/*`, if applicable `client_stability.py` (F3), if applicable `api.py` (DNS sample, F4), `tests/test_net_rt_scenarios.py` | Scenarios 5/6/7 green. Peer comparison. Recommendation for each cause in de and en |
| **RT8** | AI interface | new `net_explain.py`, small hook in `net_engine.py` (according to RT5), `tests/test_net_explain.py` | Fake explainer test. No network or model dependency |
| **RT9** | Panel extension on P7 | `topology_panel.py` (fields), `frontend/topology/src/*`, `frontend/dist/*` | Per incident: level, chain, measured values, recommendation, duration, expandable children. Stream status per router. Affected nodes marked. `--frontend` build green |
| **RT10** | Scenario Suite, Documentary, CHANGELOG | `tests/test_net_rt_scenarios.py` (Scenario 4 with exactly 12 clients and stream abort), `docs/realtime-rca.md`, `README.md`, `CHANGELOG.md`, this plan (Table 2.7) | All 12 scenarios assigned test names. Documentation says what real time is, what poll or log, what causes are certain or probable, what rights are necessary, what limits

Check per commit: `uvx ruff@0.17.3 check` + `format --check`, `py -3.13 -m pytest` complete,
from RT9 frontend build. No push, no PR without approval.

---

## 9. Necessary router changes (suggestion only, approved by the user)

### 9.1 P0 – Pilot (before RT3 acceptance)

- **Goal:** Confirm SSE live. Event payloads need to be clarified (`assoc`, `disassoc`, `auth`,
  `sta-authorized`), the behavior of `network_timeout=30` and the storage per TLS stream on ap6.
- **Router:** ap4 (normal) and ap6 (bare). Not gateway.
- **Change:**

  1. Backup:
     ```sh
     cp /usr/share/rpcd/acl.d/ha-openwrt-router.json /root/ha-openwrt-router.json.bak-rt
     ```
  2. Add to `read.ubus`:
     ```json
     "hostapd": [":subscribe"],
     "hostapd.*": ["get_clients", "get_status", ":subscribe"]
     ```
  3. `/etc/init.d/rpcd restart`. This only terminates the running LuCI and HA sessions; HA speaks up
     new.

- **Measurement:** Using the dev script (`scripts/`, HA password from the user) one stream per object for 30 minutes
  hold. Read `free` and `ps` on the router every 5 minutes and specifically reconnect a client
  (by the user).
- **Return route:**
  ```sh
  cp /root/ha-openwrt-router.json.bak-rt /usr/share/rpcd/acl.d/ha-openwrt-router.json && /etc/init.d/rpcd restart
  ```
- **Attention:** If HA is running with the old integration (ACL v8), `acl_provisioning` will overwrite the file
  next time HA starts again with v8. This happens because it compares content, not versions
  (`acl_provisioning.py:179–189`). This is an automatic return path for the pilot. For business
  it needs RT4.
- **Abort criterion ap6:** available RAM permanently drops by more than 2 MB or below 12 MB. Then for
  ap6 only subscribe to the `hostapd` object and the BSS with IoT clients, or ap6 sticks to log fallback.

### 9.2 Operation (with RT4)

- `RPCD_ACL_CONTENT` gets the same two entries, `ACL_VERSION = 9`.
- The integration distributes the file to all routers via `file write` the next time it starts and starts
  rpcd new. **This is an automatic change on six routers and requires explicit approval
  of the user before the release.**
- Suggestion: The v9 extension will only be deployed if option `realtime_events` is set for the
  Entry is active. **[RT decision]**
- **Return route:** Option off. Then the next time you start, ACL v8 will be restored (same
  provisioning route); or manually as in 9.1.
- **Not necessary:** new packages (all six have `uhttpd-mod-ubus` with subscribe), uhttpd configuration,
  hostapd log level, usteer, continuous processes on the router.

### 9.3 Changelog Pilot P0 (2026-11-16, ap4 and ap6)

Release: User via the master (“Yes, ap4 + ap6 (Recommended)”) and directly in RT-1 (“Yes, do the
pilot”). Only ap4 (10.10.10.4) and ap6 (10.10.10.6). No packets, no reboot, no WLAN reload.
Deviation from 9.1: Backup under `/etc/` instead of `/root/`, measurement with `curl` instead of dev script and your own
Pilot session instead of HA password.

| time | Routers | command | Way back |
|---|---|---|---|
| 18:23 | ap4, ap6 | `cp /usr/share/rpcd/acl.d/ha-openwrt-router.json /etc/ha-openwrt-router.json.bak-rt-20261116T182300` (sha256 `c7740216…1df1`); plus a local copy in Scratchpad | `rm` of the copy (left for now) |
| 18:23:41 / 18:23:44 | ap4/ap6 | ACL file replaced: only `"hostapd": [":subscribe"]` new and `":subscribe"` appended to `"hostapd.*"` (sha256 `ec7864c4…0a40`), checked with `jsonfilter` | Copy backup back and restart rpcd |
| 18:23:41 / 18:23:44 | ap4/ap6 | `/etc/init.d/rpcd restart`, previously waited until no HA connection was open | — |
| 18:25 | ap4, ap6 | `ubus call session create {"timeout":3600}` and `session grant` with only `hostapd`/`hostapd.*` `:subscribe` | `ubus call session destroy` |
| 18:26:01 | PC | 17 × `curl -N -H "Authorization: Bearer <sid>" https://apX/ubus/subscribe/<obj>`: ap4 9 objects, ap6 8; without `hostapd-auth` | exit curl |
| 18:45:14 | ap4 | `session destroy`, backup back, sha256 = `c7740216…1df1` checked, `rpcd restart` (an HA connection was still open) | — |
| 18:45:45 | ap6 | same thing, no HA connection open | — |

**Status after the dismantling:** ACL on both routers has the same byte as the original. The pilot sessions are
deleted and the streams are ended. HA continues to poll both routers every 61 s (CPU sensor history up to
18:47); both remain `online`.

**Backups deleted** (user release, confirmed directly in RT-1): 18:51:18 on ap4 and ap6
`rm /etc/ha-openwrt-router.json.bak-rt-20261116T182300`. Checked before: The backups and the local ones
Copies `ap4.acl.orig.json` and `ap6.acl.orig.json` in scratchpad have the same sha256 `c7740216…1df1`.
The active ACL is then unchanged `c7740216…`.
**Return route:** `ssh apX 'cat > /etc/ha-openwrt-router.json.bak-rt-20261116T182300' < apX.acl.orig.json`.
The copies in the scratchpad are lost at the end of the session. But they are the same byte as the
active ACL and with `RPCD_ACL_CONTENT` v8.

### 9.4 Result P0 – **Abort: uhttpd crashes**

- **Crash:** On both routers, uhttpd crashed during the pilot and procd restarted.
  - ap6, 18:35:20, kernel log: `do_page_fault(): sending SIGSEGV to uhttpd for invalid read access from 00000000`,
    `epc … in libubus.so.20251202`, `ra … in libubox.so.20260213`.
  - ap4 (aarch64, doesn't log segfaults): All 9 streams ended at 18:26:59-18:27:01. The new one
    uhttpd process (PID 28042, previously 2141) has been running since 18:27:03 according to `/proc/<pid>/stat`.
  - On each router, all streams ended in the same second (curl: clean end, HTTP 200).
  - Consequence for HA: According to the CPU sensor history, a poll was missing on ap6 (≈18:35:40). There is no gap on ap4
    to see that fits the crash; the gap at 18:25:55 belongs to the rpcd restart.
- **Cause:** not proven. Before the crash only `probe` events came, no `assoc`, `disassoc` or
  `auth`. The crashes occurred 1 and 9 minutes after the start, respectively. Assumptions, all untested:
  - an error in the subscribe path of uhttpd-mod-ubus for multiple simultaneous subscribers;
  - an interaction with HA requests or HAs `session destroy` when re-login.
  Deliberately not reproduced because it needs a new release.
- **Measured while the streams were running:**
  - Memory ap6: MemAvailable 15.5-16.2 MB during streams and 16.1-16.5 MB after, so approximately
    0.3-0.6 MB less.
  - uhttpd RSS:
    - ap6: 2.6-2.7 MB with 8 streams, 2.1-2.2 MB after that.
    - ap4: 3.0MB with 9 streams, 2.1-2.3MB after that.
    - That's roughly 50-100 kB per TLS stream.
  - CPU: Load below 0.4. No noticeable difference from normal operation.
  - Volume: Each `probe` arrives individually on **each** BSS of the radio module, i.e. multiple times. had ap6
    ≈134 events or 49 kB per BSS stream in 9 minutes. The object `hostapd` itself delivered 0 events.
  - `network_timeout=30`: A stream without events is **not** disconnected after 30 s. The ap6 streams on
    `phy0-ap*` remained open from 18:26:01 to 18:34:47 (8.7 min) without an event and delivered thereafter
    another `probe`.
- **Unclarified:**
  - the payloads of `assoc`, `disassoc`, `auth` and `sta-authorized` because no client reconnected
    has as long as the streams were running;
  - whether a `session destroy` of the bearer session ends a running stream (open RT2 question). The
    Streams were already dead when they were dismantled.
- **Consequence:** SSE over uhttpd is **not operationally safe** in this state. HA polls over the same
  uhttpd, so a crash also affects normal polling. RT3 and RT4 remain blocked until the cause is determined
  is occupied. RT2 (client with backoff) remains valid because it survives stream interruptions.
- **Suggested next step:**
  1. Only reading the source code of uhttpd-mod-ubus (subscribe path, `uh_ubus_subscription_*`) and
     Check libubus of the installed version and search for known fixes.
  2. Only then, with a new release, a minimal repro on ap4 with **one** stream.
  3. Until then, real time remains with log fallback.

### 9.5 Analysis crash uhttpd (read only, 2026-11-16)

**Result:** The crash matches a known uhttpd bug in the SSE subscribe path. He is upstream
fixed, but only **after** version 2025.10.03~ebb92e6b installed on ap2-ap4 and ap6.
What exactly triggered it in the pilot is **not proven**.

**Versions (only read-only, ap4 and ap6 the same):**
- uhttpd and uhttpd-mod-ubus 2025.10.03~ebb92e6b-r1
- libubus 2025.12.02~3cc98db1-r1
- libubox 2026.03.13~81563384-r2
- rpcd 2025.12.03~ffb9961c

**Known bug and fix.** RT-1 checked unbranded information itself via the GitHub API.
Information marked (R) comes from the researcher, with source, and has not been verified by RT-1.
- openwrt/uhttpd Issue #1, April 17, 2023: “SIGSEGV in uhttpd when subscribed to ubus messages over HTTP”.
  - Kernel log with the same pattern as on ap6 (R): invalid read from `00000000`, epc in libubus, ra in
    libubox.
  - Repro there (R): ACL `:subscribe` on `hostapd.*`, then a `curl` with Bearer on
    `/ubus/subscribe/hostapd.wlan0`.
  - https://github.com/openwrt/uhttpd/issues/1
- Fix `506e249`, 2025-12-24: “ubus: unregister ubus subscriber on HTTP client disconnect – Fixes a
  potential SIGSEGV when a client disconnects from a /ubus/subscribe/... endpoint without
  unsubscribing.” This is the direct successor to `ebb92e6b` (GitHub comparison: 1 commit ahead).
  - https://github.com/openwrt/uhttpd/commit/506e24987b97fbc866005bfb71316bd63601a1ef
  - PR: https://github.com/openwrt/uhttpd/pull/18
- Follow-up fix `3c48b9e`, 2026-08-03: “ubus: release client refcount on successful /ubus/subscribe”.
  - Advisory GHSA-wvgh-cm54-q6f6 (R). Without this fix, a Subscribe client will never be released; that can
    `max_connections` exhaust (R).
  - https://github.com/openwrt/uhttpd/commit/3c48b9e17d2086f9756b97e5825c2ebdf3ed233a
- The branch `openwrt-25.12` ships a uhttpd version with both fixes (R). gateway and ap5 are running
  already with 2026.08.24 (3.1).
  https://github.com/openwrt/openwrt/commits/openwrt-25.12/package/network/services/uhttpd
- libubus `3cc98db1` is just a CI commit (R). There is no libubus fix for this error (R).

**Mechanism at ebb92e6b** (R, from the source code:
https://github.com/openwrt/uhttpd/blob/ebb92e6b339b88bbc6b76501b6603c52d4887ba1/ubus.c and `client.c`):
- `uh_ubus_handle_get_subscribe` only checks the ACL at startup. It then logs the subscriber in
  (`ubus_register_subscriber`, `ubus_subscribe`). The subscriber is directly in `cl->dispatch.ubus`.
- It is only logged out in `remove_cb` (the object disappears) and in the error path.
- At the end of a request, `uh_request_done` zeros the memory (`memset(&cl->dispatch, 0, …)`). The
  The subscriber then remains in the libubus object tree.
- The next event (here a `probe`) reads the zeroed node and is followed by a SIGSEGV at address 0.
- The same mechanism is already described in a fix from 2020 for the `remove_cb` case:
  https://lists.openwrt.org/pipermail/openwrt-devel/2020-November/032111.html
- Offsets 0x11b3 (libubus) and 0x2913 (libubox): match `ubus_cmp_id` from the AVL tree.
  **Conjecture**, not checked using symbol table.

**Trigger in pilot: open.**
- In Issue #1, a client abort triggers the error. In the pilot, the curl streams remained open until
  the crash came. It is **unknown** which path led us to `uh_request_done`. This comes into question
  Network timeout, a TLS error, or `remove_cb`.
- HAs `session destroy` during re-login (`api.py` Z. 1464-1468) touches the subscribe path according to the source code
  not. An influence is therefore unlikely (**assumption**).
- probe load alone is not the cause: 49 kB in 9 minutes is not a lot. But there are tests
  **Igniter**. After nulling, uhttpd crashes on the next event. So a lot of traffic means earlier
  Crash, and that matches ap4 (1 min) versus ap6 (9 min). **Guess.**
- Multiple streams in a process are not a requirement, as Issue #1 only had one.
- Security of statements:
  - “known bug not fixed in ebb92e6b”: **high**;
  - accurate trigger: **low**.

**Episode:**
- With uhttpd 2025.10.03, SSE is not operationally secure. Any stream can crash uhttpd and with it
  also interrupt HAs polling.
- A minimal repro on ap4 (old version) would only confirm the known bug. It is omitted.
  **[RT decision]**

### 9.6 Alternatives and recommendation

| way | RAM ap6 | Reconnect | Security | Router load | Fits integration |
|---|---|---|---|---|---|
| A) SSE via uhttpd 2025.10.03 | ≈ 50–100 kB per stream (9.4) | Backoff (RT2) | ACL `:subscribe` | low | **no, crash** |
| B) SSE after uhttpd update to ≥ 2026.08.24 | like A | like A | like A, plus package update | low | good (RT2 finished). Needs `apk upgrade` on 4 routers; Whether it runs stably under continuous load is unproven |
| C) Persistent SSH session with `ubus subscribe` | dropbear + ubus + sh/awk: **unmeasured**, guess 1-2 MB | own restart (`-t`) and backoff | Permanent login as root; `known_hosts=None` (`api.py` Z. 3036) | low if probes are filtered on the router | medium: contradicts “no aggressive SSH”; today the integration closes SSH after every poll (`api.py` Z. 3065-3073) |
| D) Log ingest for each poll (`LOG_READ_INTERVAL_CYCLES` 2 → 1) | 0 | omitted, runs with the Poll | unchanged (ACL v8, `log read`) | one `log read` more per minute | **very good**: Parser, Dedup and gap detection already exist |

**To C** (R, from `ubus` cli.c, status master: https://github.com/openwrt/ubus/blob/master/cli.c):
- `ubus subscribe` takes multiple objects in one call.
- `-t <s>` also limits `subscribe`. The process ends safely, without BusyBox-`timeout`.
- There is no `remove_cb`. If a BSS disappears, the process continues silently. That's why he has to
  be restarted regularly.
- probes could be filtered with `awk` on the router. Whether the output then arrives line by line is
  **unverified**.
- Never subscribe to `hostapd-auth` (3.5).

**To D:**
- Delay at most ≈ 60 s; with throttling 120 s, with SSH fallback 300 s.
- The reasons for the separation are in plain text in the log (3.6), the event payloads are not needed.
- The logd ring (64 kB, ≈ 620 lines) practically does not overflow at 60 s.

**Decision (User, via Master, 2026-11-16): Path D is confirmed.** SSE (Path B) comes later
with own release: first the cross-check on ap5, a uhttpd update only after separate release. Until
Nothing happens on the routers. RT2 remains unwired in code. For construction steps see section 8.

**Recommendation: D, so log ingest with every poll, as a real-time way for now.**
- Reasons:
  - no change to routers, no new process;
  - no risk for uhttpd and therefore for polling;
  - ap6 remains untouched;
  - uses the existing parser and correlation;
  - adheres to the ironclad rules (network only in `api.py`, no permanent SSH).
- Costs:
  - Delay up to 60 s instead of seconds;
  - twice as many `log read` views;
  - no RCPI push (802.11k reports are only available via ubus).
- RT2 remains in code. It will only be wired when B is occupied.
- C will not be pursued further as long as D lasts. **[RT decision]**

**Later option B (user's own approval required):**
1. Cross-check on **ap5** (already has 2026.08.24) with **one** stream, 30 min.
   - ACL extension as in 9.3, previously backup.
   - Measure every 60 s: `pidof uhttpd`, `VmRSS`, `MemAvailable`, `logread | grep -i segfault`.
   - Then consciously quit curl once (this is the trigger from Issue #1) and continue for 5 minutes
     observe.
   - Aborts with a new uhttpd PID or a missing HA poll.
   - Way back: `session destroy`, backup back, check the sha256 against that of the ap5 backup (ap5 has
     a separate file), restart rpcd.
2. Only if the cross-check runs smoothly: uhttpd update to ap2–ap4 and ap6. This is a package change
   and needs its own release.

---

## 10. Dependencies on NI P7

| P7 delivers (according to NI plan c10, P7) | RT added (RT9) |
|---|---|
| Routes `intelligence/summary`, `events`, `incidents`, `incidents/{id}`, `settings` | Fields `cause_level`, `recommendation_key`, `ai_note`, `children[]` with short info, `duration`, stream status per router |
| Diagnostics tab with incident list and timeline | Detailed view: event chain, measured values, recommendation, children can be opened |
| Warning Icons on Router Node (`attributes.incidents`) | Marking affected APs **and clients** and marking “cause here” at the root node |
| Settings (thresholds) | Thresholds for per-client window (5/10/60 min), real-time option |

RT9 only starts when P7 is merged. It uses its types in `types.ts`/`api.ts` and does not build any
second routes.

---

## 11. Open questions (with recommendation)

| # | Question | Recommendation |
|---|---|---|
| F1 | Transport: HTTP-SSE (needs ACL right `:subscribe`) or persistent SSH session with `ubus subscribe` (no ACL, but SSH access and dropbear RAM on ap6)? | **SSE.** No SSH, no processes on the router, same session as today |
| F2 | Release P0 pilot on ap4 and ap6 (ACL line, rpcd restart, 30 min measurement, user reconnects a device once)? | **Yes.** Without P0, payload and timeout behavior remain unassigned |
| F3 | Who owns the per-client metrics (§3): CS-1 or RT? | **CS-1** has history and score. RT delivers stream events, reason categories and RSSI before/after. RT7 only uses the key figures |
| F4 | DNS scenario D via a small HA-side DNS test (stdlib-UDP, ≤ 1/min, only against configured routers)? | **Yes.** Otherwise D remains a hypothesis made up of log lines |
| F5 | Sample events: discard completely or count for known clients? | **Only count for known MACs**, never save strangers |
| F6 | Real-time option: standard on or off? | **Off** until RT4 is released and rolled out; then on |
| F7 | `cause_level` persist or just calculate? | **Calculate only.** Store remains compatible, even when downgrading |

---

## 12. Test protocol phase A

- Checked:
  - Reading all six routers: packages, uhttpd options, ACL files, rpcd logins, ubus objects,
    hostapd methods, RAM, log inventory.
  - SSE endpoint unauthenticated on gateway and ap6.
  - `ubus subscribe` and `listen` 45 s and 30 s respectively on gateway, ap5, ap6; 10 minutes on all six.
  - wpad strings and `hostapd.uc` on the gateway.
  - uhttpd source (`ubus.c`, `file.c`, master on GitHub) for subscribe, ACL, timeout and request limit.
  - Repo: NI code and tests (gap analysis with the help of a reading agent, samples read yourself:
    `acl_provisioning.py`, `api.py` session, plan sections c10 and P7).
- Not checked:
  - True SSE transfer with session (P0).
  - Payload of `assoc`/`disassoc`/`auth`. There was no connection change in the 10 minutes; that is per
    Log cross-checked.
  - Storage per TLS stream.
  - Impact of `network_timeout`.
  - Whether the uhttpd source on GitHub master exactly matches the router versions 2025.10.03 and 2026.08.24
    corresponds. The binary strings match.
  - Tests not executed (Phase A does not change any code).
- Nothing changed on routers or HA.
