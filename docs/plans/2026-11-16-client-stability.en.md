[English](2026-11-16-client-stability.en.md) · [Deutsch](2026-11-16-client-stability.md)

# Plan: Client Stability Intelligence (expanding Network Intelligence)

<!-- Ablage: docs/plans/2026-11-16-client-stability.md · Branch claude/client-stability-f9a22b
     (abgezweigt von feature/network-intelligence @ 4cef6a8). Keine IPs, MACs, Hostnamen echter
     Geräte, Passwörter oder Tokens. Rollen statt Namen. -->

Labeling as in the NI plan: **verified** (with `datei:zeile`, status `4cef6a8`), **acceptance**
(with test path), **Proposal** (plan decision, release by the master), **[CS decision]**
(small decision by CS-1, marked, can be overruled by the master).

## Status

- **As of:** 2026-11-17 · **Phase:** B built (B1–B6, B7, B8, B9), release 1.42.0 as PR;
  **B7a open** (waiting for F10/F11). Adjustments during construction: Section 14 (included in the text
  **[Adjustment]** marked).
- **Branch:** `claude/client-stability-f9a22b` · Base original
  `feature/network-intelligence@4cef6a8`, then `origin/main` (1.40.0, 1.41.0) merged.
- ~~Blockers for phase B~~: done, NI P5-P8 and RT are in `main`.
- **Rules:** 0 new router calls, 0 new SSH commands, no router changes.

---

## 1. Inventory analysis (assignment section 1, phase 1)

### 1.1 What already exists and is reused

| building block | Location | What it delivers | Usage by CS |
|---|---|---|---|
| Client list per poll | `api.py:2741-2775` (`hostapd.<if> get_clients`) | MAC, `signal`, SSID, `radio` (ifname), rx/tx bytes, `rx_rate`/`tx_rate` (momentary value, unit live unchecked, NI W12) | Presence, RSSI, rates. **No** `connected_time` (live confirmed, master), `CLIENT_KEY_CONNECTED_SINCE` is there 0 |
| IP/Hostname | `api.py:2811` (`_enrich_clients_with_ip`, Leases) | IP and hostname per MAC | Advertisement, Identity (Note) |
| “Online since” in the Coordinator | `coordinator.py:806-826` | `_client_first_seen` per router, **only in memory**, is omitted every time it is missing in a poll | Is **not** used: no roaming/gap protection, separate for each router. CS does not replace it (existing attributes remain) |
| Engine ingest | `net_engine.py:630-734` (`NetIntelligence.ingest`) | per poll: `WifiContext` (`net_rules.py:3002-3068`), accepted log lines, saved events, findings, clock `_sync` | **Single entry point** for CS (Hook, Section 2.1). No second listener on the coordinator |
| Location per MAC across the fleet | `net_rules.py:3104-3151` (`_Loc`, `WifiState.loc`, `present`, `steer_loc`) | current router/band/iface, “undecided” on two fresh lists (W9), usteer node | Location and roaming decision, no own location logic |
| Reconnect / Roam / Band change | `net_rules.py:2893-2901` (`wifi.reconnect`, `wifi.roam`, `wifi.band_change`), Rules R2/R3 in NI Plan | Reconnect = Down→Up ≤ 30 s; Roam observed (usteer+log line) or derived ≤ 0.6 | Counter per client hour, no own detection |
| Auth/Assoc/Handshake error | `log_parser.py` + `net_rules.py:2903` (`WIFI_AUTH_KINDS`), `wifi.assoc_rejected`, `wifi.sae_failed` | MAC, reason in plain text (`LogEvent.reason`) | Counter per client hour |
| DHCP problems | `wifi.no_ip`, `wifi.dhcp_after_connect`, NAK rule R5 | MAC, derived | Counter per client hour |
| Connect/Disconnect lines | `log_parser.py:109-117` (`COUNT_ONLY_KINDS`) | are **not** stored in the ring, just counted | CS gets the lines in the hook (time, reason) and only stores aggregates → no duplication |
| Disconnect reasons | `LogEvent.reason` (`inactivity`, `local_request`, `prune`, `timeout`, `invalid_mic`, `psk`, `max_sta`, `blocked`, `other`) | Plain text instead of 802.11 number | Reasons histogram. Numerical codes: only as far as the parser provides them (NI: `reason=` codes not seen live) |
| Event ring, hour counter | `net_events.py:536-669` (`EventRing`), `:669-770` (`EventCounters` hour 48 h / day 30 d) | Problem events with `subject.mac`, counters per router×type | Detail view links NI events via filter `mac` (not a copy). Sample `EventCounters` for Client Buckets |
| Correlation | `net_rules.py` `AlarmMachine`, P5-4..P5-7 (Roots `router_unreachable`, `system_reboot`, `wifi_radio_change`, `wifi_mass_disconnect`, `lan_unreachable`) | Incidents with time window and cause (`confirmed`/`hypothesis`) | Disconnects in the window of a root are marked (`infra`), CS generates **no** own incidents or bus events |
| Failures | `fleet.FleetOutageTracker` + observer (P5-1) | Router in failure | Time of a client on a failed router = measurement gap, not offline |
| Store pattern | `net_engine.py:425-601`, `const.py:582-590` | Load with backup, `_save_pending`, size cap with `prepare_save_json`, flush on last unload | Same pattern, own key (Section 4) |
| Settings pattern | `net_rules.py:247-306` (`merge_settings`, limits) | verified overlays from the store | Same pattern for CS settings |
| Exclusions | NI `settings.exclusions.macs/ssids` (R4, P6-7) | excluded MACs | also apply to CS (no history for excluded MACs) |
| Entities pattern | `net_entities.py`, `sensor.py:96`, Dispatcher `openwrt_router_net_intel_updated`, Fleet Anchor P6-9 | read only `engine.view` | CS entities only read `cs.view`, at the fleet anchor |
| Devices per client | `device_tracker.py:233-280` (ScannerEntity, device via MAC connection) | existing device registration | CS entities attach to the same device via `connections={(mac, MAC)}` |
| Panel | `frontend/topology/src/components/Sidebar.tsx:15` (tabs), `ClientsView.tsx`, `CompareView.tsx`, `SpeedChart.tsx` (own SVG, no chart library) | Tab framework, charts without dependencies | new tab “Stability”, SVG charts without new library |
| Panel routes | `topology_panel.py:119-165` (Access Check), NI-P7 Routes | Auth/Admin/410 | same check, subpath `/api/openwrt_topology/intelligence/clients/...` |

### 1.3 Existing module `client_stability.py` (since v1.36.0) — Addendum after master note

**Verified** (`client_stability.py`, 220 lines, pure, without HA import):

| part | Content | caller |
|---|---|---|
| `parse_usteer_clients`, `NodeSignal`, `sticky_candidates`, `_comparable` | usteer fleet image, “sticky” clients (≥ 8 dB better, same band/SSID) | `coordinator.py` (Sticky Timer), `api.py:1933` (Documentary) |
| `HoldTimer` | Holding time 10 min for sticky/weak | `coordinator.py` |
| `iface_band` | Tape of an AP interface | `fleet.py:45`, `net_rules.py:49` |
| `AssociationTracker` | per **router**, **only in memory**, 24-hour window: Associations = Connect lines; Reconnect = Connect a maximum of **300 s** after `AP-STA-DISCONNECTED` of the same router on the **same interface** | fed into `coordinator.py:1466-1474` from the log lines (`WIFI_CONNECTED`/`WIFI_DISCONNECTED`); read in `_client_stability_snapshot` (`coordinator.py:1639-1700`) |
| `unstable_top`, `UNSTABLE_RECONNECTS = 3`, `TOP_CLIENTS = 10` | Ranking | `coordinator.py:1667-1698` |

Result in the coordinator: `data.client_stability = {usteer, sticky, weak, clients{mac:{associations_24h,
reconnects_24h}}, unstable, unstable_count}` (`coordinator.py:1009`). Reader:
- `sensor.py:483-494` `unstable_clients` (unique_id `{entry_id}_unstable_clients`, condition
  `unstable_count`, attribute `top`);
- `binary_sensor.py:168-184` `sticky_clients` (`{entry_id}_sticky_clients`);
- `device_tracker.py:433-438` → `fleet.client_counts` (`fleet.py:470-488`): Tracker attributes
  `associations_24h`/`reconnects_24h`, sum across all routers;
- `diagnostics.py:102` (without `clients`), `net_engine.py:1930` (`usteer` status only);
- Tests `tests/test_client_stability.py`.

**Three reconnect definitions coexist today:**

| Source | Window Down→Up | Area | Ping pong A→B→A | Down species | Persistence |
|---|---|---|---|---|---|
| v1.36 `AssociationTracker` | ≤ 300 s | per router, same interface | counts as a reconnect to A | only `AP-STA-DISCONNECTED` | none (restart = 0) |
| NI `wifi.reconnect` (R3, `net_rules.py` `_reconnects`) | ≤ 30s (`max_gap`) | Fleet, same interface, band change/`Prune` no reconnect | **doesn't count** | `disconnected`, `deauth`, `disassoc`, `inactivity_timeout` (`_DOWN_KINDS`) | Event in the Ring (NI Store) |
| CS Plan (Section 3, R) | took over NI | – | – | – | buckets |

**Decision [proposal to be confirmed by master]: CS expands, only replaces the counting part.**
- **A source for reconnects:** the NI event `wifi.reconnect` (R3). CS ever counts these events
  Client and hour (from `stored_events` of the hook), nothing else. NI `wifi_reconnect_storm`
  (5 in 600 s) uses the same events → storm alarm, CS counter, sensor and tracker attribute
  are congruent.
- **Associations:** CS counts the connect lines (`COUNT_ONLY_KINDS`, which the hook sees anyway)
  per client and hour in bucket field `associations`.
- **`AssociationTracker` and `unstable_top` will be replaced** (construction phase B7a): The coordinator
  don't feed him anymore; `data.client_stability["clients"]`, `["unstable"]`,
  `["unstable_count"]` come from a CS reading interface (`cs.counts_24h(router)`), which
  based on the hour buckets plus the current hour. `client_stability.py` keeps sticky,
  usteer parser, `HoldTimer`, `iface_band` (unchanged, continued from `fleet.py`/`net_rules.py`
  used); `AssociationTracker` remains in the module only for testing until the end of the deprecation,
  then removed (F10).
- **Unchanged Entities:** `{entry_id}_unstable_clients`, `{entry_id}_sticky_clients`,
  Tracker attribute names `associations_24h`/`reconnects_24h` remain the same (test). The sensor
  counts clients with ≥ `UNSTABLE_RECONNECTS` (3) reconnects in 24 h **on this router** (Router
  of the `wifi.reconnect` event), `top` as before (10, with hostname).
- **Conscious behavior change (CHANGELOG “Changed”):** Reconnect window 300 s → 30 s,
  Ping-Pong roaming no longer counts, deauth/disassoc/inactivity count as down, values
  survive restarts. As a result, the numbers tend to decrease (sleeping IoT clients that...
  1-5 minutes back are no longer a reconnect; NI R3 justifies this).
- **“Unknown without log”** remains: without a readable router log, `unstable_clients` is unknown,
  the CS coverage for R/A is 0.
- **Weak signal:** CS `weak_s` uses `WEAK_SIGNAL_DBM` (−75) from `client_stability.py`
  (a constant). Sticky/weak detection remains unchanged in the coordinator (no duplication:
  CS only stores time portions, not sticky states).
- **Overall switch `enabled` (F8):** only switches off history, analysis, panel and store; the
  24-hour counting for the existing entities always runs (in memory, without store), so
  v1.36 features never disappear.

**Name check (verified):** The only store key for the integration is
`openwrt_router.intelligence` (`const.py:581-582`); `openwrt_router.client_stability` is free.
**[CS decision]** Nevertheless, key `openwrt_router.client_history`, so file and module
`client_stability.py` (v1.36, without store) should not be confused. New modules are called
`client_history.py`, `client_analysis.py`, `client_engine.py`, `client_entities.py`,
`client_views.py` (no hit in repo). New translation key `stability_score`,
`connection_quality`, `reconnects_24h`, `connection_uptime`, `last_disconnect`: no hit
in `strings.json`. The new unique_ids start with `openwrt_router_client_`; existing
Patterns are `{entry_id}_…` and the tracker shapes (`device_tracker.py:81-90`) → no collision.

### 1.4 Live Test TX/RX Rate (F7, Read Only, 2026-11-16)

`ubus call hostapd.<if> get_clients` (`rate.rx/tx`) vs `iwinfo <if> assoclist` and
`ubus call iwinfo assoclist` on the gateway and a dumb AP with usteer (2.4 GHz):
- 5,200,000 ↔ 52.0 MBit/s (MCS 5, 20 MHz); 6,500,000 ↔ 65,000 kbit/s; 3,900,000 ↔ 39,000 kbit/s.
- **Result:** Unit of hostapd `rate` is **10 bit/s**; Mbit/s = value / 100 000. It is the
  PHY rate of the last frame (momentary value), no throughput measurement.
- Consequence: Rates are displayed as hourly average/min in MBit/s. **Not in the score**: with little
  Traffic reports hostapd low base rates (observed 12 vs. 54 Mbps on the same client
  rx/tx), that would be a misjudgment about idle IoT devices.
- Not tested: 5/6 GHz (no clients on these interfaces at this time), HE/EHT rates.

### 1.2 Missing data source dependencies and boundaries (documented)

- **`connected_time` is missing** in `get_clients` → Connection duration only from my own observation.
  After HA restart, the start of the session is unknown: Display “≥ x” (lower limit).
- **Cable clients:** hostapd only lists WiFi. ARP (`api.py:4741`, only complete entries, without
  Age/condition) and leases say nothing reliable about online/offline →
  **not feasible with OpenWrt data** without new queries. Cable clients don't get any
  Stability history (table does not show it; documentation states the reason).
- **End-to-end reachability:** HA does not ping clients; a ping would be a new query path
  (Assignment 1/11). **Not possible without additional queries.** Only shown separately
  “IP visible” (lease and/or ARP entry in the same poll, derived).
- **802.11 numerical reason codes:** just the plain text from the parser; Codes only if the
  Parser reads them from the line (assumption, check path: live lines in `tests/test_net_wifi.py`).
- **TX/RX rates:** Momentary values every 60 s, unit checked live (1.4: 10 bit/s) → display only
  (Hourly average in MBit/s), **not in the score** (F7).
- **VLAN per client:** only indirectly via SSID → network; whether `ap_interfaces` carries the network,
  is open (assumption, test path in B6). Without a reliable assignment, the VLAN filter is no longer necessary.
- **APs without usteer and random MACs:** Limits K5/K6 from NI continue to apply (roaming under-detection,
  new identity per connection).
- **Log not readable:** Disconnect time only based on poll accuracy, reason unknown,
  Reconnects (≤ 30 s) invisible → Coverage of the log-based score parts decreases (Section 5).

---

## 2. Data Model (Assignment Section 2, Phase 2)

### 2.1 Data flow

```mermaid
flowchart LR
  C["coordinator.py (unverändert, 60 s)"] -->|Listener je Entry| E["net_engine.NetIntelligence.ingest"]
  E -->|"PollFacts (neuer Hook, nach detect_wifi und _run_machine)"| CS["client_engine.ClientStability"]
  F["FleetOutageTracker"] --> E
  CS --> M["client_history: Zustandsautomat je MAC → Stunden-/Tagesbuckets"]
  M --> A["client_analysis: Score, Muster, Trend, AP-Vergleich, Empfehlungen"]
  CS --> S[("Store openwrt_router.client_history")]
  CS -->|Dispatcher| N["client_entities (nur ausgewählte Clients)"]
  CS --> P["/api/openwrt_topology/intelligence/clients/*"]
```

Hook **[Suggestion]**: `NetIntelligence.add_poll_observer(cb)`; after every `ingest` the engine calls
the observers with an immutable `PollFacts`:
`router, now (engine clock), interval, fresh_clients (bool), context (WifiContext), wifi_lines
(accepted log lines from the wifi/dhcp category, fresh retrieval only), log_ok, stored_events
(the NetEvents stored in this ingest), loc (read access to WifiState.loc/steer_loc),
lease_macs, arp_macs`. Dazu `on_outage_changed`, `on_clock_shift(delta)`, `on_unregister/remove`.
Errors in the observer are logged and do not reach the engine (pattern P5-1).
Cost: O(clients + rows) per poll, 0 network calls.

### 2.2 Identity

- Key: MAC (large). Locally administered MAC (bit 0x02) → `private_mac = true`.
- Hostname/IP: only last value plus time of last change (display, filter).
- Impersonation: no automatic merge. Same hostname on new private MAC
  → Note “possible earlier MAC” (hypothesis) in the detailed view. **[CS Decision]**
- Excluded MACs (NI `exclusions`) are not recorded; existing history will be deleted.

### 2.3 Online detection with tolerance (state machine per MAC)

States: `online`, `grace` (missing, decision pending), `offline`, `unknown` (no statement possible).

Rules per poll from router R (time t, poll interval i, `roam_grace = max(2·i, 150 s)`):

1. MAC in the fresh list from R → `online` (location from `WifiState.loc`; “undecided” counts
   than online at the previous location). If there was a connect line, the session begins
   Line time (more accurate than poll).
2. MAC was last on R and is missing there:
   - is it on another fresh router (≤ 300 s, `_PRESENT_MAX_AGE`) or is one coming
     Connect/usteer line of another router within `roam_grace` → **Roam**, no abort;
   - Disconnect line from R since last read → `grace` with timestamp and reason for the line;
   - otherwise `grace` from the previous poll from R.
3. `grace` → `offline` only when the MAC is in **all** fresh lists of the fleet for
   `offline_after` (default: 2 polls from R and ≥ 150 s) is missing. The cancellation will be at the beginning
   backdated by `grace`. If it appears again beforehand: no termination, just `blip` (diagnosis).
4. **AP failure / poll gap:** If R is not fresh (data > 1.25 intervals old, failure loud
   Tracker, restart detected) → all MACs with location R go to `unknown` from the last fresh one
   Poll. This time is **measuring gap**, never offline. If R returns and the MAC is missing: abort with
   unknown date (`dc_unknown_time`), with an open NI root (`router_unreachable`,
   `system_reboot`, `wifi_radio_change`, `wifi_mass_disconnect`) marked as `infra`.
5. **Obsolete tables:** Two routers list the MAC → location according to NI W9/R2; time counts once.
6. **WLAN Association vs. IP:** `online` means associated. Regardless of each poll
   `ip_visible` = Lease or ARP entry (derived) → own key figure, never with availability
   mixed.
7. **HA restart:** Open sessions are started with `unknown` from the last saved time
   continued; the time until the first fresh poll is the measurement gap.

Abort classes (for score and pattern): `error` (timeout, handshake, mic, psk, max_sta,
blocked, `other`), `inactivity`, `leave` (`local_request`, STA leaves), `unknown` (poll only),
`infra` (in the window of an NI root). `prune` is roaming, not canceling.

### 2.4 Storage levels

| stage | Content | Resolution | Storage | Location |
|---|---|---|---|---|
| Live state | State, location, session start, last abort (time, reason, class), hostname/IP | – | as long as known | Storage + Store |
| Pipe ring short | per poll `(t, ap, band, rssi, state)` | Poll | 1 h, ≤ 120 entries per MAC | **memory only** (1-hour view; empty after reboot, gap visible) |
| Transitions | `(t, art, ap, grund, klasse, incident_id?)` | exactly | 24 h, ≤ 64 per MAC stored | Storage + Store |
| Hour Buckets | each (MAC, hour, AP) | 1 hour | 7 days (168 h) | Store, packed upon closing |
| Daily Buckets | ever (MAC, day, AP) + disconnect hour histogram (thin) | 1d | `retention_days` (hr. 30, max. 90) | Store |

Fields of a bucket: `observed_s, online_s, gap_s, sessions, associations, longest_stable_s,
dc_error, dc_inactivity, dc_leave, dc_unknown, dc_infra, reconnects, roams_in, roams_out,
roam_flaps, band_changes, auth_fail, assoc_fail, dhcp_fail, rssi_n, rssi_sum, rssi_min,
rssi_max, weak_s (≤ −75 dBm), ip_visible_n, rate_rx_sum, rate_tx_sum, rate_n`.
Packed like NI P6-11 as a string with empty fields for 0 (e.g.
`"490123,2,3600,3600,,1,,,,,,,,,,,60,-3300,-58,-52,,60,..."`). Daily buckets are created
closed hours (no second counting). Score history is **not** saved, but
calculated from hourly buckets on demand.

### 2.5 Periods (Order Section 3)

| window | Source |
|---|---|
| 1 hour | Piping + Transitions (Live) |
| 24 hours | Hour buckets + current hour + transitions |
| 7d | Hour Buckets |
| 30d | Daily Buckets |

Per window: observation duration (`Σ observed_s`), **coverage** = observed / window length
(since first seen), availability = `online_s / observed_s` (at `observed_s = 0`: `unknown`,
never 100%), aborts per class, reconnects/24 h, medium and longest stable connection
(Sessions, censored at the edge of the window → “≥”), RSSI medium/min/max, roams/24 h, conspicuous
Events (links to NI events via `mac`), measurement gaps as a list of intervals (from
transitions) or share (from buckets), `ip_visible` share separately.

---

## 3. Score (Assignment Section 4)

Each sub-area k: partial value `s_k ∈ [0,100]`, coverage `c_k ∈ [0,1]`, weight `w_k`
(Standard, can be set in the CS store):

| k | Weight | Key figure x (each 24 observed online hours) | Partial value | Cover |
|---|---|---|---|---|
| D Aborts | 30 | `1,0·error + 0,75·unknown + 0,5·inactivity + 0,25·leave` (`infra` 0) | `100·e^(−x/4)` | `observed_s` share |
| R Reconnects | 15 | Reconnects (NI event `wifi.reconnect`, 1.3 only) | `100·e^(−x/3)` | Site router log coverage (without log `unknown`) |
| U connection duration | 15 | Median stable session h | `100·min(1, ln(1+x)/ln(1+6))` | ≥ 1 session ≥ 1 h observed or ongoing |
| S Signal | 20 | RSSI mean m, share weak q | `100·clamp((m+85)/25)·(1−0,5·q)` | ≥ 10 RSSI values ​​|
| A Auth Error | 10 | Failed attempts (W3: attempts, not lines) | `100·e^(−x/2)` | Log Coverage |
| M Roaming conspicuous | 5 | Ping-Pong flaps (≥ 2 changes A↔B in 600 s) | `100·e^(−x/3)` | like R |
| W Recurring | 5 | active patterns n (Section 6) | `100 − 35·min(n,3)` (≥ 0) | ≥ 3 days data |

- `score = Σ w_k·c_k·s_k / Σ w_k·c_k` over areas with `c_k ≥ 0,3`;
  `coverage = Σ w_k·c_k / Σ w_k`; at `coverage < 0,5` → **`unknown`** (sample NI c6).
- **Normal roaming costs nothing** (only flaps in M). Guarantee (test): a flap lowers the score
  less than a `error` abort in the same window.
- Classes (standard, adjustable `[90, 75, 50, 25]`): 90-100 very stable, 75-89 stable,
  50-74 abnormal, 25-49 unstable, 0-24 critical, otherwise `unknown`.
- Window: Entity score over 24 h, additional 7-d score as an attribute. **[CS Decision]**
- Option per client `sleepy` (scheduled sleeping IoT device): `inactivity` counts 0 (F4).
- Trend in the table: 24-h score minus score from the previous 24 h (≥ ±10 points = arrow).

## 4. Persistence and memory budget (Assignment Section 9)

### 4.1 Own store key [suggestion]

`Store(hass, 1, "openwrt_router.client_history", minor_version=1)`, own file (see name
1.3; confirmed by the master: own key, cap 3 MB, saving at most every 300 s). Reasons:
1. The NI store is capped at 1.5 MB and is already full in the load tests (P6-11: 1 499 794 B);
   Client history would displace NI events.
2. Different rhythm: Buckets close every hour; NI writes every 300 s.
3. Fault isolation: A broken CS store does not delete incidents (own `.bak` pattern).
4. Own storage (30-90 days) and own size cap.
No duplication: CS does not store NetEvents, only aggregates and references (`incident_id`).

Contents: `{schema, settings, clients: {mac: {meta, live, transitions, hours[], days[]}}, saved_at}`.

### 4.2 Invoice (150 clients, 30 days, worst case: all always online, 1 AP each)

| part | Invoice | Size |
|---|---|---|
| Hour Buckets | 150 × 168 × ~45 B (packed, zeros empty) | ≈ 1.13 MB |
| Daily Buckets | 150 × 30 × ~60 B | ≈ 0.27 MB |
| Transitions | 150 × ≤ 64 × ~28 B (typical ~10) | ≤ 0.27 MB (typ. 0.04 MB) |
| Meta + Live | 150 × ~200 B | ≈ 0.03 MB |
| **Total** | | **≈ 1.5 MB worst case, ≈ 1.0 MB typical** (cell phones are not online 24/7) |

Roaming clients generate more lines (one per AP). Measurement with `prepare_save_json` is part of B8.

**[Adjustment] Measurement B8** (2026-11-17, Developer PC, Python 3.13, `tests/test_client_scale.py`
and measurement script; Clients 1 AP each, hourly polls over 30 days, all always online):

| Measurement | 150 clients | 1000 clients |
|---|---|---|
| Store size (format like HA `Store`) | **2.53 MB** (estimate above 1.5 MB; bucket strings are longer than ~45 B because session bins and rates are also stored) | 16.87 MB raw → shortened to 7.75 MB at 8 MB limit |
| `_data_to_save` | ≈ 22 ms | ≈ 94–107 ms; first save with shortening 528 ms |
| `on_poll` (Ingest of a poll) | – | < 20 ms (test budget), best run 9.1 ms |
| Table (first call per hour / after) | 262 / 107 ms (before B8: 1097 / 726 ms) | 1432 / 354 ms |
| AP comparison 30 d / 24 h | 114 / 100 ms (before B8: 739 ms at 30 d) | 838 / 652 ms |
| Detail | ≤ 9 ms | – |

Cause of B8 acceleration: `observed_days` only reads the first field of the packed buckets,
`span()` takes the day bucket instead of 24 hour buckets for entire UTC days, and series read only
open hours unpacked (`open_only`). Budgets as tests: Table 150 clients < 1000 / 400 ms,
AP comparison 30 d < 400 ms, poll 1000 clients < 20 ms, 150 × 30 d < 3 MB without truncation.

- **Hard limit** (suggestion): 3MB, adjustable 1-8MB. Shorten in this order:
  Transitions offline clients → hour buckets older than 48 h from clients with `private_mac` →
  Hour buckets older than 48 h of all → entire clients after `last_seen` (oldest first).
  Daily buckets of active clients last. Warning in the log when truncation occurs.
- **Client limit:** `max_clients` 1000. Guest clients (total online < 1 h, gone for 7 d) and
  private MACs that do not return after 7 d are dropped when cleaning.
  **[Adjustment] not built:** The acquisition ends after 1 d `unknown` or 7 d `offline`
  (`GAP_TRACK_S`, `OFFLINE_TRACK_S`); Clients are only removed after `retention_days`
  Inaction, when shortening (step 4, oldest first) or when `max_clients` is reached.
  Open in TODO.md.
- **Write:** only when changed (`dirty`), `async_delay_save` 300 s with `_save_pending`
  (NI pattern). Buckets are grabbed immediately when closed → `_data_to_save` just builds
  Lists from finished strings (no JSON structure in the event loop over ms). Last unload: immediately
  write and wait (NI pattern). No writing if nothing has changed (test).
- **Cleanup:** hourly when closing the hour (storage, guests, size).
- **Recovery:** Pattern `async_load` with `.bak` at unreadable store, start empty,
  `load_failed` in the diagnosis. Schema errors per client only drop that client.
- **Clock jump:** `on_clock_shift(delta)` shifts live times and transitions (NI clock model);
  Bucket indexes remain (wall clock hours).
- **RAM:** Rohrring 150 × 120 tuples ≈ 2 MB Python objects; Buckets of the current hour ≈ 0.1 MB.

## 5. Detection of recurring patterns (Assignment Section 5)

| Pattern | Condition (default, adjustable) | Marking |
|---|---|---|
| **Time Pattern** | from daily histogram (aborts `error`/`unknown`/`inactivity` per hour, HA time zone): in hour h on ≥ 4 of ≥ 7 days with coverage ≥ 0.8 in h, ≥ 50% of the covered days, rate in h ≥ 3× mean of the remaining hours | patterns observed; Cause Hypothesis (≤ 0.6) |
| **Signal degradation** | Window A = oldest 7 d, B = youngest 7 d (if < 14 d: 3 d against 3 d); per window ≥ 100 RSSI values, coverage ≥ 0.5, ≥ 70% on the same AP and band in both; Δ mean ≤ −6 dB | otherwise “not comparable” with reason; Hypothesis |
| **AP specific** | each (client, AP) ≥ 24 online hours; `error` aborts/24 h worst AP ≥ 3× and ≥ 0.5 absolutely above the best | observed (guesses), cause hypothesis |
| **Simultaneous terminations on AP** | Abort in the window of an NI root (P5-4) → class `infra` with `incident_id` | Cause takes over `cause_status` of the root; **no own alarm** |

## 6. AP comparison historical (assignment section 6)

Each AP (router + band; filter SSID) and window 24 h / 7 d / 30 d, everything from the buckets:
Clients (various), client hours, medium stability (score weighted by client hours),
Aborts/100 Client-h (without `infra`), Reconnects/100 Client-h, Auth errors/100 Client-h,
Roams on/off/100 client-h, common aborts (`infra` events and affected clients),
RSSI mean (weighted by values), weak share, development (value per window).
Fairness: only rates per client hour; Value only from 10 client hours, otherwise “too little data”;
for < 5 events, note “low database”. No ranking based on absolute numbers.

## 7. Diagnostic recommendations (Order Section 10)

Rules table in `client_analysis.py`, texts about translation keys with measured values as
Parameters. Each recommendation carries `basis` (the numbers), `kind` = `observation`, `hypothesis`
(with confidence ≤ 0.6) or `confirmed` (only if an NI root with `cause_status=confirmed`
the terminations explained, e.g. B. AP restart). Examples:
- ≥ 10 aborts/24 h and weak ≥ 30% → “Check coverage” (hypothesis).
- ≥ 8 roams between two APs in 30 min → “Check channel planning/roaming thresholds” (hypothesis).
- ≥ 3 clients of an AP with increased reconnects in the same period without NI root →
  “Infrastructure problem more likely” (hypothesis).
- Time pattern → “Check device schedule/power saving or scheduled job” (hypothesis).
- AP-specific → “unstable on AP X, stable on AP Y: check AP X/channel” (hypothesis).

## 8. Entity Strategy (Assignment Section 8)

- **No entities without selection.** Settings `entity_macs` (maximum 25, F2), selected in the panel
  (Admin POST). Guest clients/private MACs never get entities automatically.
- Depending on the selected MAC 5 sensors on the fleet anchor (P6-9), device via
  `connections={(CONNECTION_NETWORK_MAC, mac)}` (same device as the tracker):
  `stability_score` (0–100/`unknown`, measurement, on), `connection_quality` (enum of classes, on),
  `reconnects_24h` (off), `connection_uptime` (seconds, `duration`, off),
  `last_disconnect` (`timestamp`, off). **[CS decision: two on, three out]**
- `unique_id`: `openwrt_router_client_<mac12>_<key>`; Test against `_LEGACY_DYNAMIC_PATTERNS`
  (`__init__.py:187-193`): no `_rate`, `_ap_`, `_port_`, `_radio_`, `_iface_`.
- Deselection removes the entities from the registry. Attributes (7-d score, coverage) in
  `_unrecorded_attributes`. Updates via dispatcher `openwrt_router_client_stability_updated`,
  throttled at most once per poll round; no network calls.

## 9. API Routes and Panel (Order Section 7)

Same access check as the NI-P7 routes (Auth, Admin except "all users" option, 410 after
Unload; POST admin only):

| Method | path | Content | Boundaries |
|---|---|---|---|
| GET | `/api/openwrt_topology/intelligence/clients` | Table: Name, MAC, IP, AP, SSID, Band, State, Score, Class, Availability 24h/7d, Reconnects 24h, Last Problem, Trend, Coverage; Filter `router`, `ap`, `ssid`, `class`, `vlan` (only if reliable), sorting, search | `limit` ≤ 500, cursor |
| GET | `.../clients/{mac}?window=1h\|24h\|7d\|30d` | Detail + Series: Timeline (online/offline/gap segments), RSSI (poll or bucket min/mean/max), aborts/reconnects, AP changes, score history, incidents (NI incident IDs), patterns, recommendations | Series ≤ 720 points |
| GET | `.../clients/aps?window=` | AP Comparison | – |
| GET/POST | `.../clients/settings` | Storage, Classes, Weights, `entity_macs`, `sleepy`, Size | POST Admin, voluptuous exam |

**[Customization]** Table filter built: `router`, `band`, `ssid`, `class`, `state`, search `q`;
an AP is selected via `router` + `band` (no separate parameter `ap`), **none
`vlan` filter** (mapping not reliable, 1.2). He takes weights and classes
Settings-POST, but the panel does not offer them for changing.

Panel: new “Stability” tab in the NI diagnostics area (P7 framework). Table sortable, worst
first; Detail with choice of period; SVG charts without new library (pattern `SpeedChart.tsx`).
Timeline: measurement gaps hatched, offline red, online green; Incidents as markers with links.
Retrieved only when opening/period change and no more than every 60 s in the open tab. No mock data
in the productive path (`mockData.ts` only Dev-`App.tsx`). Mobile layout: Table → Cards.

## 10. Construction phases and commits (phase B; order phases 3–10)

General: every commit with `ruff check`/`ruff format --check` (`uvx ruff@0.17.3`) and
`py -3.13 -m pytest` completely green; Commits according to convention `feat(clients): …`.

| Construction phase | Order phase | Files | Done when |
|---|---|---|---|
| **B1** Model and status history (pure) | 3 | new `client_history.py`, new `tests/test_client_history.py` | Automat (2.3) with tests: stable client, reconnects, normal roaming, roaming flapping, AP failure → gap, poll gap, stale table, restart continuation; Buckets/packing/loading round; no HA import |
| **B2** Engine, Hook, Store | 3 + 8 | new `client_engine.py`, `net_engine.py` (hook only, ≈ 40 lines), `__init__.py` (setup/unload), `const.py`, `diagnostics.py`, new `tests/test_client_engine.py` | Hook error isolated; 0 new views (view count test); Load/Save Store/`.bak`; nothing written without changes; unload flush; Diagnostics without MACs |
| **B3** Score and long-term analysis | 4 | new `client_analysis.py`, new `tests/test_client_analysis.py` | Formula (3) with tests: Coverage → `unknown`, Roam < Abort, `sleepy`, classes configurable; Time pattern, signal trend (comparable/not comparable) |
| **B4** AP comparison, correlation, recommendations | 5 | `client_analysis.py`, `client_engine.py`, tests in `test_client_analysis.py`/`test_client_engine.py` | Normalization tested per client hour (large vs. small AP); `infra` marking via NI root, no own incidents/bus events; Recommendation types separated |
| **B5** API routes | 6 (backend) | `topology_panel.py` (Register routes), new `client_views.py` (View classes), new `tests/test_client_routes.py` | 401/403/410 like P7; filters, limits, windows; Settings-POST validated |
| **B6** Dashboard | 6 | `frontend/topology/src/components/StabilityView.tsx` (new), `ClientStabilityDetail.tsx` (new), `StabilityCharts.tsx` (new), `Sidebar.tsx`, `api.ts`, `types.ts`, `topology.css`, `frontend/dist/*` | `--frontend` build green; Bundle growth ≤ 40 kB; Visual inspection desktop/mobile phone (screenshot to master; mobile phone inspection open to user) |
| **B7** Entities | 7 | new `client_entities.py`, `sensor.py` (setup call), `strings.json`, `translations/en.json`, `translations/de.json`, new `tests/test_client_entities.py` | 0 entities without selection; 5 per selection, default on/off like 8; Deselected removed; Sample test `unique_id`; Translation key test |
| **B7a** Detachment v1.36 count | 7 | `coordinator.py` (`AssociationTracker` stop feeding, `_client_stability_snapshot` reads `cs.counts_24h`), `client_stability.py` (Deprecation notice), `fleet.py` (`client_counts` from CS), `client_engine.py`, `tests/test_client_stability.py` (expectations of 30 s definition), new `tests/test_client_counts_migration.py` | unique_ids and attribute names unchanged (test); `unstable_clients` unknown without log; Ping-Pong and 60s recurrence don't count; count survives restart; `enabled=false` runs count; CHANGELOG “Changed” text prepared |
| **B8** Persistence Hardening and Performance | 8 + 9 | `client_engine.py`, `client_history.py`, new `tests/test_client_scale.py` | Measurement `prepare_save_json` 150 and 1000 clients × 30 d added to the plan; Short order, retention, guests, impersonation, clock jump, HA restart tested; Ingest 1000 clients < 20 ms (test with budget); all existing tests green |
| **B9** Documentation | 10 | `README.md`, `CHANGELOG.md`, `TODO.md`, new `docs/client-stability.md`, this plan | Formula, weights, limits (1.2), return path, memory; Final report with test results |

**[Adjustment] Status of construction phases (2026-11-17):**

| Construction phase | Stand | Commit(s) |
|---|---|---|
| B1 | finished | `012f592`, `3760f89` (shorten, `missing_acks` as `error`) |
| B2 | finished | `17ab403` (Hook), `58b7d03` (Engine, Store) |
| B3 | finished | `5bc32f8`, `c5faa89` |
| B4 | finished | `0e5ef4b`, connection in `58b7d03` |
| B5 | finished | `7167df5` |
| B6 | finished except for the visual inspection desktop/mobile (no browser in the construction session; open in TODO.md). Instead of `Sidebar.tsx`, a “Stability” sub-tab in `DiagnoseView.tsx`; Bundle +28.9 kB | `0735657` |
| B7 | complete; Sensors without their own device on the fleet anchor | `e0aa5ba` |
| B7a | **open**, waiting for F10/F11 | – |
| B8 | finished except for guest cleanup (4.2) | `5eee05b`, `4414a6f` (no MAC in debug log) |
| B9 | finished | Documentation/release commit 1.42.0 |

Tests according to order 12, assignment: stable client, reconnects, roaming, flapping, measurement gaps,
HA restart → B1/B2; weak signal, score → B3; AP failure multiple clients, AP comparison → B4;
Aggregation, retention, impersonation, high client count → B1/B8.

Return path: CS can be switched off via Setting `enabled` (standard on, F8); Remove the file
`.storage/openwrt_router.client_history` clears history; Revert commits B1-B9 leaves NI
untouched (Hook is ineffective without an observer).

## 11. Dependencies on NI (P5-Fix, P7, P8)

| No | Dependency | concerns | Type |
|---|---|---|---|
| D1 | `net_engine.py` stable after P5 fix (ingest order, clock, `stored_events`) | B2 | File from NI-1 → B2 only after Rebase |
| D2 | P7 access check as a reusable helper function in `topology_panel.py` | B5 | File from NI-1 |
| D3 | P7 Diagnostic Tab, `api.ts`/`types.ts`/`Sidebar.tsx` Scaffold, Built `dist` | B6 | NI-1 files; `dist` creates merge conflicts → B6 to P7 and rebuild |
| D4 | NI Settings `exclusions` and Settings POST Pattern (P7) | B2, B5 | reading |
| D5 | Fleet Anchor (P6-9), `sensor.py` Setup | B7 | `sensor.py` is P6, not P7; anyway after P7 because of rebase |
| D6 | P8 changes `README.md`, `CHANGELOG.md`, `TODO.md`, `coordinator.py` (`_record_events`) | B9 | B9 only after P8 |
| D8 | `coordinator.py` is changed to NI P8 (`_record_events`) | B7a | B7a only after P8 |
| D7 | NI Incident Interface (Window of Roots, `cause_status`) | B4 | reading about a small accessor method in `net_engine.py` (part of the hook in B2) |

B1 and B3 (pure modules, new files) do not touch any NI file and could **before** release
can be built if the master wants it (F9).

## 12. Allocation of requirements (assignment sections 2-12)

| Section | Requirement | phase | Remark |
|---|---|---|---|
| 1 | No duplicate data storage (v1.36 counting, NI reconnects) | B7a | a reconnect source (1.3) |
| 2 | Online/Offline, Last Connection/Disconnection, Duration | B1, B2 | Duration only observed (no `connected_time`) |
| 2 | Disconnects/Reconnects, Reason Codes | B1, B2 | plaintext reasons; numerical codes partly **not possible** (1.2) |
| 2 | Auth, Assoc, Handshake, DHCP errors | B2 | from NI events/rows |
| 2 | AP, SSID, Band, RSSI, TX/RX, Roaming | B1, B2 | Guess display only (F7) |
| 2 | Tolerance Snapshot/Roaming/AP Failure/Tables/Polls | B1 | Automaton 2.3 |
| 2 | WiFi vs. IP accessibility | B1, B3 | `ip_visible` separated; End-to-end **not possible** without ping (1.2) |
| 2 | Cable clients | – | **not possible with OpenWrt data** (1.2) |
| 3 | Window 1 h/24 h/7 d/30 d with all key figures, gaps, coverage | B1, B3 | 2.5 |
| 4 | Score, weights, classes, unknown, roaming fair | B3 | 3 |
| 5 | Time pattern, signal trend, AP specific | B3, B4 | 5 |
| 5 | Simultaneous aborts via Correlation Engine | B4 | `infra`, no double alarms |
| 6 | AP comparison standardized | B4 | 6 |
| 7 | Dashboard, Detail, Time Series, Table, Filter | B5, B6 | VLAN filter only if reliable |
| 8 | Entities, can be activated specifically, no guest entities | B7 | 8 |
| 9 | Persistence, retention, compaction, async, cleanup | B2, B8 | 4 |
| 10 | Recommendations, hypothesis vs. confirmed | B4 | 7 |
| 11 | Performance, no SSH, no router change | B2, B8 | 0 new views (test) |
| 12 | Tests | B1–B8 | 10 |

## 13. Open questions (each with recommendation)

| No | Question | Recommendation |
|---|---|---|
| F1 | Own store key or NI store? | **Own key** `openwrt_router.client_history`, cap 3 MB (4.1) |
| F2 | How many clients can entities have? | **25**, 5 sensors each, 2 on / 3 off |
| F3 | Hide cable clients completely or list them as “no data”? | **Hide** in the stability table, note in the | tab
| F4 | `inactivity` aborts: weight 0.5 and switch `sleepy` per client? | **Yes** |
| F5 | Hook in `net_engine.py` instead of your own coordinator listener? | **Hook** (no double evaluation, one clock, one location logic) |
| F6 | Storage: Hours 7 d fixed, days standard 30 d, max 90 d? | **Yes** |
| F7 | TX/RX rates in the score? | **No**, display only until a live read test (`get_clients` vs `iwinfo assoclist` on an AP) occupies the unit; requires user approval |
| F8 | Overall switch `enabled` for CS? | **Yes**, standard on (return path without revert) |
| F9 | Build B1 and B3 (purely new files) before release? | **Yes**, saves time, no conflict with NI-1 |
| F10 | Delete `AssociationTracker` immediately after B7a or keep a release as unused? | **Delete immediately** including tests (purely internal, no public interface) |
| F11 | Accept behavior change of the reconnect number (300 s → 30 s, ping-pong)? | **Yes**, a source; in CHANGELOG as “Changed” |

Master's answers (2026-11-16): F1–F9 yes; F1 with cap 3 MB and save at most all
300s; F7 Live exam allowed (read only) → done in 1.4. F10, F11 and the decision in
1.3 are open.

As of 2026-11-17: F10, F11 and 1.3 still open → B7a not built; the v1.36 count is ongoing
unchanged next to the new one (named under “Changed” in CHANGELOG 1.42.0).

## 14. Adjustments during construction (Phase B)

Small decisions from the construction session, which can be overruled by the master:

| No | Plan | Built | reason |
|---|---|---|---|
| A1 | `infra` at NI roots `router_unreachable`, `system_reboot`, `wifi_radio_change`, `wifi_mass_disconnect` | all root types of the NI (`ROOT_TIERS`) except `wan_down`, including `lan_unreachable`, `lan_uplink_down` and `lan_port_flap`; Event roots (restart, channel change, port flap, mass disconnect) only count up to 300 s after their last time. **Correction after Review PR #50:** Port roots (`lan_uplink_down`, `lan_port_flap`) in `routers` name the owner of the port, not the routers behind it; They therefore mark **only the routers of their linked child incidents** (NI only links aborts behind the port). The exception “owner's own uplink port” does not need its own code: NI counts the owner when its own uplink port flaps as `behind` (`net_rules._RootView.of`) and links its crashes as children. A WAN port flap on the gateway never marks the gateway (like `wan_down`) | WAN failure does not disconnect wireless clients; Port flap explains aborts since 1.41.0, but only behind the port |
| A2 | Child incident of a root | an abort in a child incident reports the root (`incident_id` of the root) | one reprimand per cause |
| A3 | Classes `error` | additionally `missing_acks` (Reason 34) as `error` | Radio interruption, since 1.41.0 as the reason in the log |
| A4 | Poll interval of rule `roam_grace`/offline | observed interval per router, at most 2× the reported | adaptive poll (120/300 s) without false terminations |
| A5 | SSID in Store | SSID only in memory (empty after reboot until first poll) | smaller store |
| A6 | Filters `ap`, `vlan` | `router` + `band`, no `vlan` | 9 |
| A7 | Assignment (device or network) | over the last 24 hours | matches the score window |
| A8 | Patterns in the table | Table calculates pattern, result cached per hour | Pattern/Score column without second retrieval; Costs for 1000 clients see 4.2 (TODO) |
| A9 | Entities on the tracker device | Sensors without device on the fleet anchor | The integration does not create any client devices and does not attach anything to devices from other entries
| A10 | Storage bill 1.5 MB | measured 2.53 MB (150 × 30 d), limit 3 MB fits | 4.2 |
| A11 | Window from hourly or daily buckets | `span()`: whole UTC days from day buckets, margins from hours | Runtime (4.2) |
| A12 | Guest Cleanup | not built | 4.2, TODO |
| A13 | Panel location “Sidebar.tsx” | Stability sub-tab in `DiagnoseView.tsx`, AP comparison defaults to 7 d | NI diagnosis is the place of all analysis |
| A14 | Weights/classes adjustable in the panel | only via `POST clients/settings` | small tab; Default values ​​are sufficient for the beta |
| A15 | B7a | open; decided (Master, 2026-11-17): both counts remain for the time being, replacement in a later PR | F10/F11 |
| A16 | Channel change as root | **known limit:** `wifi_radio_change` marks the entire router, not just the radio, for 300 s. The radio is in `scope_key` (`<router>:radio:<phy>`), but the history lists `infra` for each router (`PollInput.infra`, `c.infra`, in about six places); an assignment per radio would be a major conversion (TODO.md) | Review PR #50 (L2) |
| A17 | Entities at `enabled: false` | empty `entity_states`, the sensors become unavailable instead of keeping the last value | Review PR #50 (L3) |
| A18 | Incidents per poll read | `machine.peek()` (read only, no copies) instead of `machine.incidents()`; also `incident_refs` | Review PR #50 (L1): Copies cost 21 ms with 500 incidents per poll |

## Test protocol

- 2026-11-16 CS-1: NI plan, `net_events.py`, `net_rules.py` (WLAN state), `net_engine.py`
  (Ingest, Store, Lifecycle), `api.py` (`get_clients`, ARP), `coordinator.py` (First-Seen),
  `log_parser.py` (counting types), `const.py`, `device_tracker.py`, panel structure read.
  Not checked: Live data (no router query in phase A), `ap_interfaces` field `network`,
  HA store write runtime at 1.5 MB.
- 2026-11-16 CS-1 (Addendum after Master Note): `client_stability.py` (v1.36) and all
  Caller analyzed (1.3), reconnect definitions compared, store key/module name/
  Translation key checked for collisions, live rate check on gateway and an AP
  (only `ubus call … get_clients`, `iwinfo assoclist`; nothing changed). Return route: not applicable
  (read only).
- 2026-11-17 Build session (B6–B9): only code and tests in the worktree, no connection to router,
  HA, Host or VM. Tested: full test suite on HA 2026.2.3 (Python 3.13) and HA 2026.11.2
  (Python 3.14), `ruff@0.17.3` check/format, frontend build (`npm ci --legacy-peer-deps`,
  `npm run build`). Not checked: visual check in the browser (desktop/mobile), behavior on
  real hardware. Way back: `enabled: false`, delete store file, install 1.41.0
  (`docs/client-stability.md`).
