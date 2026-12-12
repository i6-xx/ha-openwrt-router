[English](2026-11-20-traffic-analytics-bauplan.en.md) · [Deutsch](2026-11-20-traffic-analytics-bauplan.md)

# Traffic Analytics blueprint (Phase 5, Phases B-L) and implementation (1.49.0)

<!-- Stand Phase A, 2026-11-20, Basis main v1.46.0. Nur Plan, kein Code.
     Auftrag: docs/plans/2026-11-20-traffic-analytics.md.
     Datenquellen: docs/dev/traffic-capability-matrix.md (Q1–Q14).
     Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens. -->

## Status

- **Status:** 2026-11-21 · **Phase:** A-L built (inventory, model, collection, history, anomalies, capacity, flows, collector, routes, panel tab with settings, sensors, performance and quality tests), version 1.49.0 in the branch, not yet released
- **Branch/PR:** `claude/traffic-analytics-d7ae50` · no PR yet (the master opens)
- **Completed:** all phases from the blueprint; Switch per router in the integration options, profiles `compact` (standard) and `standard` with hourly values ​​for 14 days; Collector input `traffic.collector.v1` (flows only, all or nothing, HTTPS only, own non-admin user); Settings form in tab with route `GET collector/users` (user only as `usr_…`); User documentation `docs/traffic-analytics.md`. Proof only through automatic tests without devices (backend suite on Python 3.13 and 3.14, frontend logic and rendering tests, performance tests with measured numbers in the user documentation §7)
- **Deviations:** the switch is in the options dialog, `config_flow.py` has been changed for this (blueprint §1.5 and §12.9 did not provide for this); Collector aggregates (`client_aggregate`, `interface_aggregate`) are rejected with `kind_not_supported`; Abnormalities are considered core events, not NI incidents (W1 missing); Security Center does not evaluate the information (W2 is missing)
- **Not done:** nothing checked on the real router or in a real home assistant instance (blueprint §12 risks 1, 2 and 11 open); Tab not viewed in browser, even at 360 px width; Wishes W1–W8 for other modules; conntrack replacement path in `api.get_active_connections` without upper limit (risk 3, question F2) unchanged
- **Blockers:** none
- **Next step:** Check and open PR for 1.49.0 (master); then reading check on the device (only with approval) and view of the tab at 360 px; Clarify wishes W1–W8 with the modules

## 1. Principles

1. **Standard off.** Without switching on by an admin:
   - no store, no entity, no event and no router call;
   - only one listener per coordinator, who returns immediately.
2. **Network only in `api.py`.**
   - Entities only read the state of the engine (dispatcher signal).
   - `coordinator.py` only gets one data block, but does not know any traffic types.
3. **No parallel structures.** There is no second registry, no second client DB and
   no second incident or anomaly engine. Traffic calculates rates, totals, baselines and
   Candidates. Incidents remain with Network Intelligence (§10).
4. **Unknown remains unknown.**
   - `None` or `unavailable` with reason, never `0`, never “ok”.
   - Measuring ranges (§4 of the order) are never added together.
   - A WLAN station value is never called “Internet consumption”.
5. **No foreign module files.** `config_*`, `security_*`, `core_*`, `net_*`, `diag_*`,
   `client_*`, `config_flow.py`, `enterprise/config/*` and `enterprise/security/*` remain
   unchanged. What is missing is stated in §10 as “Request for Module X”.
6. **Router protection.**
   - No unlimited conntrack dump, no packet capture, no exec, no new SSH.
   - Additional calls can be switched per router and are limited (§6.2).

## 2. Module cut

### 2.1 Python (`custom_components/openwrt_router/`)

| File | Responsibility (one sentence) | phase |
|---|---|---|
| `traffic_const.py` | Module-internal constants (boundaries, grids, windows, reason codes) so that `const.py` only carries store keys, signals and unique ID prefixes. | B |
| `traffic_model.py` | Frozen data classes and StrEnums for measurement point, sample, rate, bucket, flow record and anomaly candidate (§3). | B |
| `traffic_counters.py` | Pure functions for counter deltas with reset, overflow, restart, gap and plausibility checks (§3.3), without HA dependency. | B |
| `traffic_collect.py` | Makes samples from a `coordinator.data` snapshot and plans the switchable additional calls via `api.py` with limits and backpressure. | B |
| `traffic_accounting.py` | Assigns samples to measurement ranges, sets perspective (RX/TX), coverage and data quality and prevents double counting. | C |
| `traffic_clients.py` | Assigns WLAN station counters to clients via the existing client engine (`client_ref`) and handles roaming and re-association. | D |
| `traffic_vlan.py` | Maps VLAN traffic only from measured VLAN netdevs and separates it from the configured membership (`port_vlan_map`). | D |
| `traffic_talkers.py` | Ranking list per window and area with “partial” marking and without multiple counting across APs. | E |
| `traffic_flows.py` | Normalizes flow records from the collector (and later limited snapshots), keeps them only in RAM and limits their number. | E |
| `traffic_anomaly.py` | Robust baselines (median/MAD per weekday and hour), candidates with suppression rules and event budget. | F |
| `traffic_capacity.py` | Utilization vs link speed, average, peak, P95 and cautious trends with minimum data base. | G |
| `traffic_correlate.py` | Reads events from NI, Security, Diagnostics and WiFi RF and associates them with traffic measurements, with status per source. | H |
| `traffic_history.py` | Buckets, compaction (raw → 5 min → 1 h → 1 d), retention, quotas and queries with point limit. | I |
| `traffic_store.py` | Loading and saving via `core_store.create_store`/`async_load_store` (two stores, §5), size cap per part. | I |
| `traffic_engine.py` | Lifecycle: Setup, Release, Coordinator Listener, Queue, Core Registration (Event Prefix, Capability Detector, Module Key), Diagnostics Summary. | B, L |
| `traffic_views.py` | HTTP routes under `/api/openwrt_topology/traffic` following the pattern of `security_views.py` (§7). | J |
| `traffic_entities.py` | Fleet and router sensors from §17, optionally limited client sensors, removal from the registry when switched off. | K |
| `traffic_collector.py` | Versioned input schema for external collectors, checking, limits and auth matching (§8). | K |

### 2.2 Frontend (`frontend/topology/src/enterprise/traffic/`)

| File | Content | phase |
|---|---|---|
| `register.ts` | `registerEnterpriseTab({id:"traffic", order:30, …})` and `bindTrafficHass`/`installTrafficMock` like `security/register.ts` | J |
| `api.ts`, `types.ts` | Fetch wrapper (HA token, no cache) and types 1:1 to §7 | J |
| `TrafficTab.tsx` | Frame with subpages and status “off / loading / error / not available” | J |
| `Overview.tsx`, `Timeline.tsx`, `TopTalkers.tsx`, `FlowExplorer.tsx`, `Capacity.tsx`, `Coverage.tsx`, `Recommendations.tsx`, `Settings.tsx` | Views from §15 of the order; each shows coverage and source | J |
| `mock.ts` | Test data only behind `import.meta.env.DEV` (like `main.tsx` L290-306), never in the productive bundle | J |
| `traffic.test.mjs` | `node --test` Contract checks (schema, “not available” instead of 0, pseudonyms) | J, L |

### 2.3 Tests (`tests/test_traffic_*.py`) — the 33 areas from §21

| Test file | Areas |
|---|---|
| `test_traffic_counters.py` | 1 interface RX/TX, 2 data rates, 3 counter reset, 4 overflow, 5 router restart, 6 interface restart, 7 measurement gaps, 8 time stamp |
| `test_traffic_accounting.py` | 9 NAT, 10 HW offloading, 11 double counting |
| `test_traffic_clients.py` | 12 client mapping, 13 roaming, 25 high client count |
| `test_traffic_vlan.py` | 14 VLAN |
| `test_traffic_talkers.py` | 15 Top Talkers |
| `test_traffic_flows.py` | 16 missing flow data, 17 conntrack snapshot |
| `test_traffic_anomaly.py` | 18 anomaly, 19 normal peaks, 20 baselines |
| `test_traffic_capacity.py` | 21 capacity, 22 P95 |
| `test_traffic_history.py` | 23 Aggregation, 24 Retention |
| `test_traffic_engine.py` | 26 high event load, 27 back pressure |
| `test_traffic_views.py` | 28 Dashboard Contracts, 32 Privacy/Access |
| `test_traffic_entities.py` | 29 HA entities |
| `test_traffic_correlation.py` | 30 Security Correlation, 31 Diagnostic Correlation |
| `test_traffic_collector.py` | Collector schema, auth, size (adds 16, 32) |
| `test_traffic_regression.py` | 33 Regressions |

Building blocks for area 33:
- Off: 0 additional ubus POSTs; the pattern is `test_active_center_adds_no_router_calls`
  in `test_security_center.py`.
- Existing `unique_id`s remain unchanged.
- `coordinator.data.as_dict()` remains unchanged.
- The existing sensors `wan_rx`, `wan_tx` and interface rate behave like
  so far.

Help:
- `tests/conftest.py`: `mock_coordinator_data` L355 and `network_stub` (autouse, blocks
  real network) L720.
- `core_testkit.py`: `FakeEntry`, `FakeCoordinator`, `make_hass`, `user_actor`.
- All tests run without a router.

## 3. Data model

### 3.1 Measuring point

```
MeasurementPoint (frozen):
  router_id: str | None   # rtr_<32 hex> aus dem Core; None nur für Collector-weite Punkte
  scope: Scope            # INTERFACE | PORT | STATION | CLIENT | VLAN | FLOW | WAN
  device: str | None      # netdev-Name (br-lan, lan2, WAN-l3_device)
  vlan_id: int | None     # 1..4094, nur wenn gemessen (VLAN-netdev)
  radio_id: str | None    # Funk-Identität (siehe Entscheidung E7)
  client_ref: str | None  # cli_<16 hex>, nie MAC/IP/Hostname
  point_id -> "tpt_" + sha256(kanonische Felder)[:16]
```

- Field names are `router_id`, `radio_id` and `client_ref`, **never `*_key`**. Reason:
  The core masks fields on `_key` as identifiers.
- `point_id` is deterministic and does not need a key. The entries are already there
  Pseudonyms or not secret.
- Another `device` results in a new measuring point. This applies to another, for example
  WAN-`l3_device`.

### 3.2 Enums

| Enum | Values ​​|
|---|---|
| `Scope` | `interface`, `port`, `station`, `client`, `vlan`, `flow`, `wan` |
| `Coverage` | `full`, `partial`, `estimated`, `unavailable`, `unknown` |
| `Quality` (per delta) | `ok`, `first_sample`, `gap`, `time_not_advancing`, `router_restart`, `counter_reset`, `wrap_32`, `implausible`, `stale_source`, `source_missing` |
| `Perspective` | `router` (netdev), `station` (AP view of client), `flow_orig` |
| `Source` | `netdev` (Q1), `sysfs` (Q2), `hostapd` (Q7), `iwinfo` (Q8), `conntrack_count` (Q6a), `collector` (Q12), `derived` |
| `CoverageReason` | `station_counters_only`, `roaming_gap`, `hw_offload_unknown`, `hw_offload_on`, `no_wired_client_source`, `needs_flow_source`, `source_disabled`, `module_missing` |

### 3.3 Records

| Type | fields |
|---|---|
| `Sample` | `point`, `mono_s` (from the poll), `wall_s`, `rx_bytes`, `tx_bytes`, `rx_packets`, `tx_packets`, `rx_errors`, `tx_errors`, `rx_dropped`, `tx_dropped` (all `int \| None`), `link_mbps`, `duplex`, `source`, `router_uptime_s` |
| `Rate` | `point`, `interval_s`, `rx_bps`, `tx_bps`, `rx_delta`, `tx_delta`, error and drop deltas, `quality`, `coverage`, `coverage_reason` |
| `Bucket` | `start` (aligned), `resolution_s`, `rx_bytes`, `tx_bytes`, `rx_peak_bps`, `tx_peak_bps`, `covered_s`, `samples`, `quality_mask`; optional `hist_rx`/`hist_tx` (12 log classes, priority points only, §5) |
| `FlowRecord` | `router_id`, `client_ref`, `vlan_id`, `proto`, `src`, `dst`, `src_port`, `dst_port`, `start`, `end`, `bytes`, `packets`, `direction`, `kind` (`observed`/`aggregated`/`estimated_category`/`unknown`), `source`, `nat_seen` |
| `AnomalyCandidate` | `candidate_id`, `point_id`, `router_id`, `client_ref`, `kind`, `observed`, `baseline_median`, `baseline_mad`, `threshold`, `window_s`, `confidence`, `coverage`, `started`, `last_seen`, `state` (`open`/`ended`), `suppressed_reason`, `incident_ref` (if NI has one) |

**Calculation rules:**
- The coverage of a bucket is `covered_s / resolution_s`.
- If it is less than 0.5, the bucket is called “sketchy” and does not count in P95 or
  Baselines.
- Buzz about windows always mentions the cover.

### 3.4 Counter processing (`traffic_counters.delta`)

The exams run in this order. The first one to grab it decides.

1. **Valid counter:** `int ≥ 0`, no `bool`; otherwise `None` and `source_missing`.
   - Bytes = 0 from the default of `get_port_stats` (`api.py` L4377) are not available here,
     because Traffic reads the raw values from the Coordinator block (§11).
2. **Time:** `dt = mono_s − prev.mono_s`, measured in the poll, not the listener.
   - `dt ≤ 0` → `time_not_advancing`.
   - `dt < 5 s` → skip, old base remains (like `_WAN_RATE_MIN_INTERVAL_S`,
     `coordinator.py` L149).
3. **Gap:** `dt > 900 s` (like `_WAN_RATE_MAX_INTERVAL_S`, L150) or a
   `vlans_stale` poll → `gap`.
   - There is a new base and no rate.
   - The bytes in the gap are not allocated to any bucket.
4. **Router reboot:** It is considered detected when
   - `router_uptime_s` is known (> 0) and smaller than before, or
   - `router_uptime_s < dt`.
   Then `router_restart` applies to **all** points on the router.
   - `uptime = 0` means unknown (`coordinator.py` L326), not restart.
5. **Decline without restart:**
   - 32-bit capable source (`hostapd`, assumption in matrix Q7) and `prev < 2³²`:
     - Candidate `wrap_32`: `delta = cur + 2³² − prev`.
     - It is only accepted if the rate is below the plausibility limit (6.).
     - Otherwise `counter_reset`.
   - 64-bit sources: always `counter_reset`. This also applies to restarting one
     Interfaces.
6. **Plausibility limit per direction:**
   - Basic value: `link_mbps × 125 000 × 1,05`.
   - Half duplex: limit for RX + TX together.
   - Without link speed, starting values apply per area: WAN and interface 10 Gbit/s,
     Station 2.4 Gbit/s. These are starting values, not calibrated.
   - Above → `implausible`, no rate, new base.
7. **Assignment change:** another `device` (WAN change) or another router or
   Radio of the same station → new measuring point or new base, no comparison.
8. **After an HA reboot** (monotonic time is lost):
   - The last counter reading per point is `wall_s` and `router_uptime_s`
     saved.
   - A delta about the restart only applies if
     - `|Δuptime − Δwall| ≤ 10 s` (sample `rf_utilization.UPTIME_MISMATCH` in
       WiFi-RF branch), and
     - `Δwall ≤ 900 s`.
   - Otherwise `gap`.

### 3.5 Accounting rules (Phase C)

- Allowed sums only exist **within** a range and without overlap:
  - WAN over all gateways;
  - Ports of a router only if none of them uplink from another router counted
    is.
- **Never** be summed up:
  - station + port;
  - Interface + VLAN;
  - Client + WAN;
  - `br-lan` + ports.
- **Double sighting:** A client appearing on two APs in the same poll only counts
  on the AP that `client_engine` reports as current. The other entry gets
  `quality=stale_source`.
- **HW offload:**
  - As long as `traffic.offload_state` is unknown, WAN and `br-lan` carry
    `coverage=partial` with reason `hw_offload_unknown`.
  - If HW offload is known to be active, the reason is `hw_offload_on`.
- **NAT:**
  - WAN counters show traffic on the connection.
  - An assignment to clients is only possible from flow sources, otherwise `unavailable`.

## 4. Client and VLAN Mapping (Phase D)

**Identity:**
- `traffic_clients` reads `client_engine.async_get_client_engine(hass).history.live(mac)`.
  This provides AP, band and status (`client_history.ClientLive`) and is read only.
- `client_ref = pseudonymise_identifier("client", mac, module_key)` with the traffic module key.
- A new IP doesn't change anything because the key is the MAC.
- A new (randomized) MAC results in a new client. Nothing will happen
  merged.

**Limits:**
- Only WLAN clients get bytes.
- Cable clients appear with "Port last seen" from `port_fdb_map`, but without
  Bytes, as `coverage=unavailable`.

**Roaming:**
- Each association `(client_ref, router_id, radio_id)` has its own base.
- The client bucket is the sum of valid deltas of all its associations in the bucket.
  This is not double counting because each association only provides its own deltas.
- The loss when switching is counted as `roaming_gap` and marks the coverage as
  `partial`.

**VLAN:**
- A VLAN value only arises from a measured VLAN netdev (Q1).
- The configured membership (`port_vlan_map`) is only displayed.
- Inter-VLAN traffic is only possible with one flow source, otherwise `unavailable`.

## 5. Storage (Phase I)

**Stores** (via `core_store.create_store(hass, version, key, private=True, atomic_writes=True)`
and `async_load_store`; `.bak` and `.corrupt.` are handled by the core):

| Store | Content | Upper limit | Write |
|---|---|---|---|
| `openwrt_router.traffic_fine` | 5-min buckets, last count per point | 2.0MB | every 30 min (delay) and when stopping |
| `openwrt_router.traffic_coarse` | 1h and 1d buckets, histograms, settings, candidate history | 2.0MB | after every hour change (+300 s delay) and when stopping |

**Grid and Storage:**

| stage | Resolution | Infrastructure (Interface/Port/VLAN/WAN) | Client/Station | Location |
|---|---|---|---|---|
| Raw | per poll (60/120/300 s) | 2 hours | 1 hour | RAM only |
| fine | 5 min | 24 hours | 6 h | `traffic_fine` |
| hour | 1 hour | 7d | 48 hours | `traffic_coarse` |
| day | 1d | 90 d (§14 optional) | 30d | `traffic_coarse` |

**Rates** (no source displaces another):

| Quote | border | when exceeding |
|---|---|---|
| Infrastructure points | 32 per router, 160 total | new point rejected, `dropped_points_infra += 1` |
| Client Points | 200 | A point that is inactive for > 24 hours may be replaced. An active never. Otherwise rejected, `dropped_points_client += 1`. |
| Flow Records (RAM) | 2000 total, 500 per router, TTL 1 h | oldest record **from the same source** falls, `dropped_flows += 1` |
| Anomaly Candidates | 50 open, 200 history | oldest finished falls; never open |
| Store part infrastructure / client / rest | 1.3 / 0.6 / 0.1 MB per store | oldest buckets **of this part** fall, `store_trimmed_<teil> += 1` |
| Queue Coordinator → Engine | 1 snapshot per router | newer replaces old unprocessed, `dropped_snapshots += 1` |
| Events to the Core | 30 per hour total, 1 per point and type per 6 hours | `dropped_events_budget += 1` |

All counters are in `/overview` (§7) and in the HA diagnostic data.

**Size estimate** for 6 routers, ~100 infrastructure points (≈ 17 per router) and
~150 clients:

- **Bucket:** compact as JSON array, ≈ 45 B.
- **Fine:**
  - Infrastructure: 100 × 288 × 45 B ≈ 1.3 MB.
  - Clients: 150 × 72 × 45 B ≈ 0.5 MB.
  - Total ≈ 1.8 MB.
- **Coarse:**
  - Infrastructure: 100 × (168 + 90) × 45 B ≈ 1.2 MB.
  - Clients: 150 × (48 + 30) × 45 B ≈ 0.5 MB.
  - Histograms for ≤ 24 priority points (WAN, uplinks, VLAN-netdevs), 90 d: ≈ 0.15 MB.
  - Total ≈ 1.85 MB.
- **Disk:** ≈ 3.7 MB, with `.bak` copies ≈ 7.4 MB.
- **Write load:** fine 48 × 1.8 MB ≈ 86 MB/day, coarse 24 × 1.85 MB ≈ 44 MB/day, together
  ≈ 130 MB/day.
- **RAM:**
  - Column-wise `array('q')` instead of lists of Python ints.
  - Raw: (100 × 120 + 150 × 60) × 10 values ​​× 8 B ≈ 1.7 MB.
  - Buckets: ≈ 3.5 MB.
  - Total ≈ 5-6 MB in HA. Nothing happens on the router.

For comparison: client history 3 MB (`client_history`), security store 512 KB
(`const.SEC_STORE_MAX_BYTES` L772).

**Restart:**
- Once loaded, each row begins with a marked gap up to the first valid one
  Delta (§3.4 point 8).
- Nothing is interpolated.

**Queries:**
- Maximum of 500 points per row; this is the limit `MAX_POINTS` like
  `rf_aggregate.MAX_POINTS` in the WiFi RF branch.
- The window determines the resolution: 1 h → raw/5 min, 24 h → 5 min, 7 d → 1 h,
  30/90 d → 1 d.

**P95:**
- For ≤ 24 h exactly from the 5 min rates.
- For 7, 30 and 90 days from the daily histograms, as “estimated (class width)”
  marked.

## 6. Acquisition (Phase B)

### 6.1 Level A standard — `coordinator.data` only, 0 additional router calls

**Procedure:**
- `traffic_engine` attaches itself to each coordinator with `coordinator.async_add_listener`.
  This is a standard HA path and is not a change to `net_*`.
- The listener copies the fields synchronously and puts them in the queue
  (1 snapshot per router). Processing runs in a task.

**Inputs** (sources see matrix §3):

| field | Input |
|---|---|
| `device_counters` (new, §11) | raw netdev counters of all devices (Q1) |
| `counters_sampled_mono` (new) | monotonic time of Q1 retrieval |
| `wan_status` | WAN device and up state |
| `wan_traffic` | only for display in the comparison, not as a source |
| `port_stats` | Link speed and duplex |
| `clients` | Station Bytes |
| `uptime` | Restart detection |
| `active_connections` + `active_connections_source` (new) | conntrack count, only if the source is the count file |
| `port_vlan_map`, `port_fdb_map` | Configuration and mapping |
| `vlans_stale` | gap |

### 6.2 Level A switchable - additional calls (all standard off, per router, only in `api.py`)

| Option (Traffic Settings, each `router_id`) | Call | border | Law |
|---|---|---|---|
| `traffic_station_detail` | ubus `iwinfo assoclist {"device": <ap-if>}` | every 300 s; ≤ 4 AP interfaces per router; ≤ 256 stations per answer; timeout 10 s; omitted as long as the WiFi RF module delivers the same numbers | v8 (`iwinfo assoclist`) |
| `traffic_sysfs_fallback` | ubus `file read /sys/class/net/<dev>/statistics/<zähler>` | only for devices that Q1 does not supply; ≤ 4 devices × 8 files per router; every 300 s; `<dev>` only from the Q1/Interface list, pattern `^[A-Za-z0-9._@-]{1,15}$`, no `/` and no `..` | v8 (`/sys/class/net/*`, `/sys/devices/*/net/*`) |
| `traffic_offload_probe` | ubus `uci get {"config":"firewall","type":"defaults"}` → only `flow_offloading`, `flow_offloading_hw` | 1× per setup and every 6 h; Answer ≤ 16 KB, otherwise discarded | Assumption: readable via the root login; otherwise optional level with `("uci","firewall","")`, which is already in `OPTIONAL_TIER_ALLOWLIST` (`acl_provisioning.py` L723-731, above `CONFIG_BACKUP_UCI_CONFIGS` L516) |

**Common Boundaries:**
- Maximum of 1 traffic call at the same time per router.
- Total maximum of 2 at the same time (semaphores).
- No call while
  - the coordinator poll of this router is running,
  - the router is throttled (CPU, `coordinator._interval_for_state` L1274), or
  - the router is on SSH fallback.
- After 3 errors in a row, the call pauses for 1 hour. The reason is the capability
  `traffic.*`.

**Not offered** (Matrix):
- `/proc/net/dev`: Glob problem, and Q1 is enough.
- nft counter and rtnetlink: Exec.
- conntrack snapshot: unlimited.
- `hostapd get_status` (Airtime): This belongs to WiFi RF.

## 7. Routes (Phase J)

Base `/api/openwrt_topology/traffic`. All routes have `requires_auth = True` and
`Cache-Control: no-store`. They run over a base class `_TrafficView._respond`
`security_views._SecurityView._respond` (L360-405).

**Order in `_respond`:**
1. User missing → 403 `authorization_denied`.
2. Writing and no admin → 403.
3. No admin and panel not open to everyone (`topology_panel._panel_open_to_all`) → 403.
4. Integration unloaded (`_PANEL_VIEW_DISABLED_KEY`) → 410.
5. **Only now** the function switch: Traffic off → 409 `disabled`; not loaded → 503
   `not_running`.
6. **Only now** Read Body:
   - Size over the limit → 413.
   - JSON depth > 3 (Settings) → 400 `nested_json`.
   - Unknown key → 400.
7. Error in handler:
   - `AuthorizationError` → 403 `authorization_denied` with solid body.
   - Otherwise 500 `internal`; Only the type is logged.

| path | Method | Who | Body border | Answer (rough) |
|---|---|---|---|---|
| `/overview` | GET | Admin; Non-admin with open panel | – | `{v:1, enabled, generated_at, coverage:{points_full, points_partial, points_unavailable, reasons{}}, wan:[{router_id, down_bps, up_bps, quality, coverage}], talkers_top5:[…], anomalies_open, vlans:[…], flow_sources:[{source, state, reason}], correlation_sources:[{module, state}], drops:{…}}` |
| `/points?router_id&scope` | GET | as above | – | `{v:1, points:[{point_id, router_id, scope, device, vlan_id, radio_id, client_ref, label, coverage, source, last_seen}]}`; ≤ 500 |
| `/series?point_id&window` | GET | as above | – | `{v:1, point_id, window_s, resolution_s, perspective, points:[{ts, rx_bytes, tx_bytes, rx_peak_bps, tx_peak_bps, coverage}], gaps:[…]}`; ≤ 500 points |
| `/talkers?window&scope&direction&limit` | GET | as above | – | `{v:1, window_s, scope, partial:bool, partial_reasons:[…], rows:[{point_id, client_ref, router_id, rx_bytes, tx_bytes, current_bps, share_pct\|null, last_active}]}`; `limit ≤ 50`; `share_pct` only if the sum is fully covered |
| `/capacity?router_id` | GET | as above | – | `{v:1, rows:[{point_id, link_mbps, duplex, avg_pct, peak_pct, p95_pct, p95_estimated, trend:{slope_pct_per_week\|null, basis_days, estimate:true}}]}` |
| `/anomalies?state&limit` | GET | as above | – | `{v:1, rows:[AnomalyCandidate ohne Rohwerte]}`; `limit ≤ 100` |
| `/flows?router_id&client_ref&proto&limit` | GET | **admin only** | – | `{v:1, source_state, rows:[FlowRecord]}`; `limit ≤ 200`; without source 409 `flow_source_unavailable` |
| `/evidence/{evidence_ref}` | GET | like `/overview` | – | Bucket section pointed to by an incident or note (`evr_<16 hex>`, ±1 h) |
| `/settings` | GET, POST | **admin only** | 4096 B, depth 3 | `{v:1, enabled, routers:{<router_id>:{station_detail, sysfs_fallback, offload_probe}}, history_profile, client_sensors:[client_ref], collector:{enabled, user_id_pseudonym, schema}}` |
| `/collector/ingest` | POST | only the shared Collector user (§8) | 256 KiB | `{v:1, accepted, rejected:[{index, reason}]}` |

**Data protection in the answers:**
- **Non-Admins:**
  - You only see `client_ref` and `router_id`, no MAC, IP or hostnames.
  - `label` is then a pseudonym.
  - No flows.
- **Admins:**
  - You will see hostnames and IPs from the client engine only if the request is made over HTTPS
    came (`request.secure`).
  - Otherwise they get pseudonyms plus `identifiers_hidden: "insecure_transport"`. This
    follows pattern `config_views.REASON_INSECURE_TRANSPORT` L562.
- **Collector input:** It is always rejected over plain text HTTP (403
  `insecure_transport`).
- **Path parameters:**
  - Fixed regex for `point_id`, `router_id`, `client_ref` and `evidence_ref`.
  - Window from a fixed list.
  - Paths are never built from inputs. This is protection against path traversal.

## 8. Collector interface level B (input only, nothing is installed)

**Direction:**
- The collector pushes data to HA (`POST /collector/ingest`).
- HA does not call a collector. So every outgoing network call remains in `api.py`, and
  there is no new one.

**Auth:**
- What is required is an HA user, which an admin can set up as a collector in the traffic settings
  enters. Only its `user_id` is saved.
- This user is **not** an admin and uses a long-lived token.
- `requires_auth` checks the token, the route checks `user.id == collector_user_id`.
- Another user gets 403. Even an admin cannot write as a collector.
- Plaintext HTTP is rejected.
- Failed attempts are reported as a core event with `security_relevant=True` (event budget
  §5).

**Limits:**
- Body ≤ 256 KiB.
- ≤ 500 records per call.
- ≤ 1 call per 10 s, above 429 with `Retry-After`.
- JSON depth ≤ 4.
- Strings ≤ 64 characters.
- Unknown fields → Record rejected (not the entire call).

**Schematic `traffic.collector.v1`:**
```
{ "schema": "traffic.collector.v1",          # Pflicht; Major-Abweichung -> 400
  "collector": "<name ≤ 32>",                 # frei, nur Anzeige
  "sent_at": <unix s>,
  "records": [
    { "kind": "flow" | "client_aggregate" | "interface_aggregate",
      "router_id": "rtr_…" | null,            # aus HA bekannt, sonst null
      "window": {"start": <unix s>, "end": <unix s>},   # end-start ≤ 3600
      "direction": "orig" | "reply" | "in" | "out",
      "proto": "tcp" | "udp" | "icmp" | "other",
      "src": "<ip>", "dst": "<ip>", "src_port": int|null, "dst_port": int|null,
      "client_mac": "<mac>" | null,          # wird sofort zu client_ref, nie gespeichert
      "vlan_id": int|null,
      "bytes": int|null, "packets": int|null,
      "observation": "observed" | "aggregated" | "estimated_category" }
  ] }
```

**Time Rules:**
- Timestamp more than 300 s in the future → Record rejected.
- Older than 24 hours → rejected.

**Storage:**
- Flows only remain in RAM (Quote §5).
- Only anonymized aggregates are persisted: each `client_ref`, protocol and
  Destination port class, without IP.
- `client_aggregate` and `interface_aggregate` become buckets with `source=collector`.
  They appear next to the native values ​​and are never added to them.

## 9. Sensors (§17, Phase K)

Fleet sensors use the prefix `const.FLEET_UID_PREFIX` (L619), such as
`security_entities.py`. Router sensors are attached to the existing router device. All
Sensors have `has_entity_name` and `translation_key`. Its value is `None`
(unavailable) as long as traffic is off or the data is missing.

| Sensor | level | device_class | state_class | Unit |
|---|---|---|---|---|
| WAN Download Rate | Gateway router | `DATA_RATE` | `MEASUREMENT` | `bit/s` (Display `Mbit/s` via `suggested_unit_of_measurement`) |
| WAN Upload Rate | Gateway router | `DATA_RATE` | `MEASUREMENT` | `bit/s` |
| WAN Traffic Total | Gateway router | `DATA_SIZE` | `TOTAL_INCREASING` | `B` (display `GiB`); Sum of valid deltas RX+TX, survives router reboots, gaps not estimated |
| Peak Bandwidth (24 h) | Gateway router | `DATA_RATE` | `MEASUREMENT` | `bit/s`; highest 5 min download rate, upload as attribute |
| Active Traffic Anomalies | Fleet | – | `MEASUREMENT` | – (number) |
| Monitoring Coverage | Fleet | – | `MEASUREMENT` | `%` (proportion of points with `full`; `None` without points) |
| Interface Utilization | per router, only uplink (WAN or LAN uplink according to topology) with known link speed | – | `MEASUREMENT` | `%` |
| Interface RX Errors | per router, uplink | – | `TOTAL_INCREASING` | - (Number); `entity_category=diagnostic`, disabled by default |
| Interface TX Errors | per router, uplink | – | `TOTAL_INCREASING` | - (Number); as above |
| Client WLAN download/upload rate (optional) | per selected client | `DATA_RATE` | `MEASUREMENT` | `bit/s`; Name “WLAN traffic on the AP”, never “Internet” |

**No uncontrolled entity creation:**
- A maximum of 6 traffic sensors per router, plus 2 fleet sensors.
- There are no entities for flows, VLANs, ports and ephemeral clients; there are
  only in the panel.
- **Client Sensors:**
  - Only for clients that an admin explicitly selects in `/settings` (≤ 20).
  - `unique_id` from `client_ref`.
  - Deselecting removes them from the registry.
- **Turn off:** All traffic entities will be removed from the entity registry
  (Sample `security_entities._remove_from_registry` L275).
- The existing sensors `wan_rx`/`wan_tx` (`sensor.py` L261-280) and the
  Interface sensors (L554-655) remain unchanged.

## 10. Connection to existing engines without changing their files

**Core (available today):**
- `register_event_prefix("traffic_analytics.", module="traffic_analytics")`. That is
  allowed because `core_audit._add_prefix` L372-393 only core, reserved and foreign
  Rejects prefixes.
- `register_capability_detector("traffic_analytics", detect, prefix="traffic.")`
  (`router_registry` L1594-1609) with these capabilities:
  - `traffic.netdev_counters`;
  - `traffic.station_counters`;
  - `traffic.station_detail`;
  - `traffic.offload_state`;
  - `traffic.flow_collector`.
- `async_get_module_key("traffic_analytics", "identity")` for `client_ref` and
  `evidence_ref`.
- **Events:**
  - `traffic_analytics.anomaly_started`;
  - `traffic_analytics.anomaly_ended`;
  - `traffic_analytics.coverage_changed`;
  - `traffic_analytics.indicator`;
  - `traffic_analytics.collector_rejected`.
- **Event fields:** `router_id`, `client_ref`, `radio_id`, `confidence`,
  `classification` and, if known, `incident_ref` (core fields B8,
  `core_models.EVENT_REF_FIELDS`).
- With `dedup_key` per point and type.

**Network Intelligence:**
- Just reading. Traffic listens to the bus event `openwrt_router_incident_event` and shows
  NI findings on ports and conntrack alongside the rates.
- `lan_port_load`, `lan_port_errors` and `system_conntrack_jump` **not** yet
  once recognized.
- Traffic candidates remain candidates (panel + core event), without an incident lifecycle
  and without health score.

**Security Center:**
- Traffic sends `traffic_analytics.indicator` with `evidence_ref`. The indicators from §13
  are:
  - unusual amount of data;
  - Connection rate with flow source only;
  - new goals only with Collector.
- Today the center does not process these events.

**Network Diagnostics / WiFi RF:**
- Only via core events (`subscribe`), as soon as the modules are on main.
- Until then the correlation status is `module_missing` (Matrix §6).

**Requests for other modules** (none of which builds traffic itself):

| No. | To | wish | Why |
|---|---|---|---|
| W1 | `net_engine` | public interface `submit_candidate(module, router_id, kind, severity, evidence_ref, dedup_key)`, which accepts candidates in NI findings/incidents with their cooldown, dedup and health score | §10 “expand existing Anomaly Engine” is not possible today; `add_poll_observer` (L881) is read only |
| W2 | `security_center` | Assume `traffic_analytics.indicator` (Schema v1) as indicator source of group b and save `evidence_ref` at Note | §13; today nft/conntrack indicators are there as “not built” |
| W3 | Core (`core_masking`/`config_api`) | shared client pseudonym across modules (`async_get_client_ref(mac)` with Core's own purpose) | `client_ref` hangs on module key (`security_model.client_ref` L515); The same MAC results in different `cli_…` in traffic and security, they cannot be linked |
| W4 | Core (`core_models`) | Reserve `traffic_analytics` in `MODULE_EVENT_PREFIXES` and `traffic.` in `MODULE_CAPABILITY_NAMESPACES` (incl. contract test `test_core_followup_b7_contract.py` and table §3.1 of the API documentation) | today another module can occupy `traffic.` |
| W5 | Core (`core_audit`) | Quota per module also in the general audit ring | `_append` (L545-554) is FIFO across all modules; Traffic events could displace third-party entries; Until then, the event budget from §5 | applies
| W6 | WiFi RF | reading API per station (`AssocCounters`) and per radio (Airtime) as well as the binding definition of `radio_id` | no duplicate `iwinfo assoclist` calls; unified radio identity |
| W7 | Network Diagnostics | Events or reading API with latency/loss per `router_id` and target | §12 correlation |
| W8 | `client_engine` | Entries for wired clients (from ARP/FDB) | today there is only WLAN, MAC-based |

## 11. Marked blocks in existing files

Each block is between `# --- Traffic Analytics (Phase 5) ---` and
`# --- Ende Traffic Analytics ---` and follows the Security Center wrapper pattern.
Errors in the block are logged (only the type) and never cause setup and poll to fail.

| File | Location | Content |
|---|---|---|
| `const.py` | after the Security Center Block Part 2 (end of file, after L825) | `TRAFFIC_FINE_STORE_KEY`, `TRAFFIC_COARSE_STORE_KEY`, Versions, Store Caps, `DATA_TRAFFIC_ANALYTICS`, `DATA_TRAFFIC_VIEWS_BOUND`, `SIGNAL_TRAFFIC_ANALYTICS`, `UID_FLEET_TRAFFIC_ANOMALIES`, `UID_FLEET_TRAFFIC_COVERAGE` |
| `coordinator.py` | Fields in `OpenWrtCoordinatorData` to `vlans_stale` (L426); Filling directly after the `device_status` retrieval in `_async_poll` (L860-864) | `device_counters`: Copy of Q1 per device (bytes, packets, errors, drops, `speed`, `up`, `carrier`), ≤ 64 devices, missing values ​​remain `None`; `counters_sampled_mono = time.monotonic()`; `active_connections_source`. **Not** in `as_dict` (L432), so the diagnostic data remains the same |
| `api.py` | (a) in `get_active_connections` (L4843-4888); (b) new methods before `async_ssh_run_pinned` (end of file) | (a) only one attribute `last_conntrack_count_source` (`count_file` / `table_scan` / `None`), behavior unchanged; (b) `async_traffic_station_detail`, `async_traffic_sysfs_counters`, `async_traffic_offload_state` with the limits from §6.2 |
| `__init__.py` | End of file after Security Center wrapper (L797-849) | Wrapper around `async_setup_entry`/`async_unload_entry`: Get engine, log in and out of coordinator listener, bind routes once (`DATA_TRAFFIC_VIEWS_BOUND`), release on last entry |
| `sensor.py` | End of file after `_sec_wraps` block (L1553-1586) | Wrapper calling `traffic_entities.async_setup_traffic_sensors` |
| `diagnostics.py` | End of file after Security Center wrapper (L369-405) | Block `traffic_analytics`: on/off, scores per area, quota and drop counters, store sizes, capability states; no IDs except `router_id`, no MAC/IP |
| `strings.json`, `translations/en.json`, `translations/de.json` | `entity.sensor` | `translation_key`s of the sensors from §9 |
| `frontend/topology/src/main.tsx` | alongside the register imports (L18-19), Bind (L64-66), Dev-Mock (L290-306) | Import `enterprise/traffic/register`, `bindTrafficHass`, `installTrafficMock` |
| `frontend/topology/package.json` | Script `test` | `src/enterprise/traffic/traffic.test.mjs` add |

## 12. Risks and open points

1. **HW Offload (MT7981-PPE):** WAN and `br-lan` meters can offload traffic
   miss. The scope is not measured on the device. Until the measurement stands
   `coverage=partial`.
2. **DSA port counter:** Whether hardware-switched traffic is counted is an open question.
   Port totals should therefore be marked carefully.
3. **Unlimited conntrack fallback** in `api.get_active_connections`
   (L4867-4885). It remains unchanged in this plan, but is a RAM risk on the
   Router (see question F2).
4. **Unknown becomes 0:**
   - `active_connections` (`coordinator.py` L1097, `api.py` L4888);
   - Port Bytes (`api.py` L4377-4380);
   - SSH interface fallback (L805-806).
   Traffic gets around this via the blocks in §11. The existing sensors remain as they are
   are.
5. **Write load** ≈ 130 MB/day and ≈ 7 MB on disk including `.bak`. This
   Profile `compact` (infrastructure only, 5 min for 6 h) roughly halves both.
6. **Simultaneous calls:** Additional calls (§6.2) run in the same ubus session as
   the poll. It is not clear whether `api.py` serializes parallel calls per session properly
   checked. That's why Traffic never calls while a poll is running.
7. **Foreign modules not on main:** Network diagnostics and WiFi RF are only as branches
   before. Their public interfaces have not been checked; your `radio_id` is not
   fixed (W6).
8. **Lack of Correlation:** Without W3, a traffic client cannot be connected to a
   Link security notice to the same device; All that remains is the router and time slot.
9. **No options dialog:** `config_flow.py` must not be changed. All settings
   are therefore located in the traffic store and in the panel, as in the Security Center.
10. **Topology Overlay (§16):** The topology components outside of `enterprise/`
    were not read in phase A. The location and extent of the block are open.
11. **hostapd semantics:** Direction, bit width and re-association behavior are
    Assumptions (Matrix Q7) and to be checked on the device before phase D, only with approval.
12. **Store size** is larger than client history (3MB). If that's too much,
    The smallest adjustment screws are the client finer level and the 90-day part.

## 13. Decisions (made by yourself, small)

- **E1:** Settings are in the traffic store and are accessed via `/settings` (admin only)
  served, not in the options dialog. Reason: `config_flow.py` is taboo, and security
  Center does the same.
- **E2:** Traffic attaches as `coordinator.async_add_listener`, not as
  NI-`PollObserver`. Reason: no dependency on `net_*` and no intervention there.
- **E3:** Raw values do not come from a new field `device_counters` in the coordinator
  from `port_stats`. Reason: The unknown there is already 0, and the existing sensors
  shouldn't change.
- **E4:** The monotonic time is measured in the poll (`counters_sampled_mono`), not in the
  Listener. Reason: The poll duration fluctuates (SSH fallback) and the listener is just running
  at the end of the poll.
- **E5:** `point_id` = `tpt_` + sha256 of canonical fields, without key. Reason:
  The entries are already pseudonyms. The ID must and may be stable over restarts
  does not depend on the module key.
- **E6:** 32-bit overflow is only checked as a candidate for station counters. At
  netdev counters, a decrease is always considered a reset. Reason: 64 bit practically doesn't work
  over, an incorrectly assumed overflow creates giant spikes.
- **E7:** `radio_id` is the AP netdev name with `radio_id_source="ifname"` until W6.
  Reason: There is no definition on main.
- **E8:** Flows only remain in RAM, only anonymized aggregates are saved.
  Reason: §8 and §20 (data economy).
- **E9:** Collector data comes via push, only over HTTPS, from exactly one shared
  Non-admin users. Reason: no new outgoing call outside of `api.py`,
  no secret in plain language.
- **E10:** Traffic does not detect port load, port errors and conntrack jumps itself.
  Reason: NI already has these rules (`net_rules.py`); no second engine.
- **E11:** There is no dedicated “WAN Traffic Total” sensor from raw meters. It is counted
  the sum of valid deltas. Reason: `wan_rx`/`wan_tx` is already available as a raw meter; the
  The new value should continue to run across router restarts.
- **E12:** Storage occurs in two stores (fine and coarse) instead of one. Reason:
  The coarse data is only written hourly, so the writing load is halved.

## 14. Questions for the user

- **Q1:** Should admins see hostnames and IPs via plain text HTTP? Options: no,
  then only pseudonyms / yes. Recommendation: no.
- **F2:** Should the unlimited conntrack fallback (`api.py` L4867-4885) be in its own
  Be fixed or removed? Options: own fix before phase B / leave it like that.
  Recommendation: own fix before phase B.
- **Q3:** Is a store limit of 4 MB (≈ 130 MB write load per day) OK?
  Options: Standard 4 MB / Profile `compact` as standard. Recommendation: `compact` as
  Standard, `standard` selectable.
- **Q4:** Who implements wishes W1–W5 for Core, NI and Security? Options: before phase F
  or H as your own orders/traffic without them. Recommendation: own orders
  before phase F.
- **F5:** Are the device tests from Matrix §7 allowed to run before phase B (read only, with
  Release per router)? Options: yes, before phase B / only before phase D. Recommendation: yes, before
  Phase B

### 14.1 Provisional determination of the sub-session (until the master decides otherwise)

- **F1:** no. Via plain text HTTP there are only pseudonyms, including for admins.
- **F2:** no intervention in this module. Traffic only uses the conntrack number if it
  comes from the counting file. The fallback fix is ​​reported to the master as a follow-up order.
- **F3:** Profile `compact` is standard, `standard` is selectable.
- **F4:** Traffic is built without W1–W8. Each connection reports without its counterpart
  “not available”. The wishes go to the master.
- **F5:** no device check by this session. The assumptions remain in the code and documentation
  marked as “not checked on the device”.
