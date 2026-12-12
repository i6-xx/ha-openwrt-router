[English](2026-11-21-network-time-machine.en.md) · [Deutsch](2026-11-21-network-time-machine.md)

# Network Time Machine (Phase 6): Plan for release

Status: 2026-11-26 · Base: v1.49.3 (`main` = `ea8781f`) · released by the user on 2026-11-21 (decisions in section 15)

**Implementation status:** all phases built. Phase A in 1.50.0, Phases B and C in 1.51.0, Phases D to F in
1.52.0 (PR #71, not yet merged). What was built and what limits remain is unclear
`docs/time-machine.md` and in CHANGELOG; this document is the released plan from then and
will no longer be updated.

<!-- Ablage: docs/plans/2026-11-21-network-time-machine.entwurf-zur-freigabe.md · ungetrackt, bis der
     Nutzer freigibt. Keine Adressen, Hostnamen, SSIDs oder MACs echter Geräte in diesem Dokument. -->

Marking: **proven** (in the code with `datei:zeile`), **assumption** (plausible, not proven; test route
is there), **not found** (searched, not in the code), **suggestion** (plan decision, needs
release). Paths without a directory mean `custom_components/openwrt_router/`. The only requirement of the
`docs/plans/2026-11-20-traffic-analytics.md:648` says: “historical network states,
“Configuration changes, client connections and incident histories on a common timeline”.

---

## 1. Short version

The Time Machine answers a question that today can only be done with six open tabs and mental arithmetic:
**“What was going on in the network when, and what preceded it?”** It records outages, configuration changes,
Client connections, WLAN and traffic abnormalities and diagnostic findings from all routers in one
Timeline and can show what the network roughly looked like at a selected point in time.

It measures almost nothing new. The existing modules already know most of this; what is missing is one
common time base, a common identifier for routers and clients and a memory for the
Things lost today after a reboot or after 24 hours (failures, channel changes,
uplink changes, client sessions).

It is deliberately **not**: a replacement for Home Assistant history, a packet or flow archive,
a configuration backup (that remains the Configuration Manager), a root cause analysis with new ones
Rules (that remains network intelligence) or a monitoring tool for people.

## 2. Use cases

| No. | Question from user | What the Time Machine shows |
|---|---|---|
| U1 | “What changed between 8 p.m. yesterday and today?” | Comparison of two points in time: router accessible/not, uplinks, channels, configuration versions in between (link to diff), opened and closed incidents, number of clients per AP |
| U2 | “When was client X connected to where and what happened before?” | History of a client: Sessions per AP with start/end/roaming, reasons for termination, incidents and changes to the respective AP |
| U3 | “What did the network look like when the outage started?” | Status at the time: which routers are accessible, which uplink, WAN status, open incidents, last configuration version, hourly values ​​of traffic/channel utilization |
| U4 | “What configuration change preceded the failure?” | Timeline filtered to a router, ±2 h around the incident: drift, version and fingerprint marks before the incident, with distance in minutes (note, not a causal claim) |
| U5 | “Since when has the repeater been so unstable?” | History of a router over 14 days: failures, restarts, channel changes, DFS, diagnostic findings, daily values ​​|
| U6 | “Did nightly backup or restart of Home Assistant trigger something?” | Marks for HA start/stop and observation gaps so that a gap is never read as a failure |

## 3. Inventory analysis

### 3.1 Overview per source

| Source | What | Storage / Boundary | Time format | Identifiers | Reading interface | Gap for a shared timeline |
|---|---|---|---|---|---|---|
| **Enterprise Core, Audit Log** | All core events (`router.*`, `configuration.*`, `security.*`, `core.*`) and module events from WiFi RF, Diagnostics, Security Center, Traffic, Configuration Manager | Ring “general” 1000, “security” 500 entries, 90 days each, store `openwrt_router.audit` (`core_audit.py:1-7`, `core_models.py:225-233`); Repetitions within 24 hours only counted (`core_models.py:224`) | `datetime` with time zone (`core_models.py:4240`) | `router_id` `rtr_…`, `client_ref` `cli_…` (`core_models.py:4172-4182`), `correlation_id`, `incident_ref`, `radio_id` | yes: `AuditLog.events(router_id, types, since, until, correlation_id, ring, limit)` (`core_audit.py:703-730`); for modules `api.events(...)` **without `until`**, standard limit 50, maximum value 500 (`config_api.py:2969-2981`, `core_models.py:234-235`); Subscription `subscribe` | Ring “general” has **no quota per module**: if it is full, the oldest entry of any type (`core_audit.py:545-554`) is dropped. A noisy module can crowd out configuration events. Observation: Docstring says "newest first", `AuditLog.events` sorts in ascending order (`config_api.py:2978`, `core_audit.py:727`) |
| **Core HA bus event** | `openwrt_router_core_event`, Payload masked (`core_models.py:116-118`) | in the HA recorder (assumption: HA standard 10 days) | ISO | as above, user pseudonymized | via HA logbook (`logbook.py:111`) | Duplicate of the audit log, not necessary for Time Machine |
| **Configuration Manager** | Versions (backups) with reason (manual, daily, drift, before restore, incident...) (`core_models.py:1003-1015`), drift events, diffs | GFS 7 daily / 4 weekly / 6 monthly (`core_models.py:2661-2675`), 50 MiB per router, 250 MiB total (`version_store.py:16-17`); a maximum of 4 drift versions per router and tag (`const.py:757`); **Default off** (`const.py:729`, `core_models.py:183`) | `datetime` (`core_models.py:2262`) | `router_id`, `backup_id` `bkp_…` | yes: `async_list_backups(router_id, since, limit)` (`config_api.py:1279-1291`), `async_compare(a, b)` only for admins, writes audit (`config_api.py:1357-1387`); route `…/config/routers/{id}/diff` admin-only (`config_views.py:7`, `:1183-1214`); Secrets as markers `secret` (`config_views.py:402-417`) | Between two versions, the time of the change is only accurate to “between versions A and B”; Drift detection (fingerprint from poll data, no router call, `config_snapshot.py:816-828`) runs at most every hour (`config_const.py:702`). When the module is switched off, there are no configuration marks at all
| **Security Center** | Timeline (alerts, firewall, Wi-Fi login errors, traffic alerts), own incidents, trusted devices | Timeline maximum 2000 entries, 14 days; Traffic notes maximum 500; 100 incidents; Store 512 KiB (`const.py:788-806`); **Default off** (`security_center.py:471`) | Epoch Seconds (`security_center.py:587`) | `router_id`, `client_ref` with **own module key** | yes: `overview(actor, since, until, router_id, client, category, severity, limit)` (`security_center.py:3197-3260`); MAC for admins only (`security_views.py:8-14`) | 14 days is shorter than the other sources; `client_ref` is not comparable to the pseudonyms of other modules (see 3.2) |
| **Network Diagnostics** | Measurement series (HA and per router), baselines, restart gaps; Findings and causes as audit events `net_diagnostics.finding` / `.cause` / `.gateway_changed` / `.dns_server_changed` (`diag_core.py:185-191`, `diag_runtime.py:1440-1470`) | Hourly values ​​7 days, daily values ​​30 days, 64 gap entries (`diag_store.py:21-30`, `const.py:866-872`); **Default off** (`diag_runtime.py:320`) | Epoch | `router_id`, pseudonyms with their own module key (`diag_core.py:914`) | Route `…/diagnostics/history` and `/details` (`diag_views.py:380-395`); Findings only via the audit log | Findings are in the divided ring “general” (risk of displacement at the top) |
| **WiFi RF** | Hourly and daily values ​​per radio (load, noise, clients, ...), roaming rating, recommendations; Events `wifi_rf.*` in the audit log (`rf_events.py:61-71`) | Hourly values ​​8 days, daily values ​​31 days, maximum 32 radios, 2 MB (`const.py:942-947`); Daily limit local, hours UTC (`rf_store.py:14-17`); **Default off** (`const.py:909-911`) | Epoch / `datetime` | `router_id` + UCI radio name; no MAC in the store (`rf_store.py:9-10`) | yes: `radio_utilization`, `client_retry_rates` only **relative to now** (`rf_center.py:32`, CHANGELOG 1.49.1); Route `…/wifi/timeline` with fixed windows (`rf_views.py:203-230`) | No reading of “hourly value at time T” via the interface |
| **Traffic Analytics** | 5-min, hourly, daily values ​​per measuring point; anomaly candidates; Documents `evr_…` | Profile “compact” (standard): infrastructure 5 min 6 h, hour 14 days, day 31 days; Clients 6 h / 2 days / not saved; “standard”: up to 90 days (`traffic_history.py:156-172`, `traffic_const.py:610`); 100 candidates, 100 receipts (`traffic_const.py:393`, `:586`) | UTC buckets | `router_id`, netdev name, `client_ref` (own module key), no MAC (`traffic_history.py:31-35`) | yes: `TrafficReadApi.points/latest/window/router_window/congestion/evidence` (`traffic_correlate.py:2060-2172`), window only named and relative to now (`traffic_const.py:593-600`) | No window with a fixed start and end |
| **Network Intelligence** | Events from router log, hostapd, poll, fleet, usteer, LLDP, topology (`net_events.py:65-76`), incidents with cause and document chain, counter buckets | 30 days, 3000 events, 500 incidents (`net_events.py:27-30`, `net_rules.py:130-133`), Store 1.5 MB (`const.py:609-615`); no on/off switch found | Epoch, with clock jump detection (`net_engine.py:62`, `:314`) | **`entry_id`** instead of `router_id` (`net_engine.py:1688-1690`); `subject.mac` **in plain text** (`net_engine.py:1645-1653`) | yes: `net_query.py` (events maximum 500, incidents 200 per query, `net_query.py:51-58`), routes `…/intelligence/events|incidents` (`topology_panel.py:318-367`) | Router identifier other than the core; Plain text MAC in store |
| **Client Stability** | State machine per MAC, time per (MAC, hour, AP), transitions `start/end/move/gap/resume/blip` (`client_history.py:101-108`) | Transitions only **24 h, maximum 64 per MAC** (`client_history.py:137-138`); Hourly buckets 7 days, daily buckets 30 (up to 90) days, 1000 clients (`client_history.py:146-148`); Store 3MB (`const.py:647-653`); Default to (`client_engine.py:202`) | Epoch | **Plain text MAC** as key, `entry_id` | Routes `…/intelligence/clients[/{mac}]`, shows MAC/IP/Hostname to each panel user (`client_views.py:1-11`) | After 24 hours, who was connected where and when is only available as an hourly total per AP, not as a session
| **Coordinator** | Small event list (WAN, CPU), topology snapshots, CPU history | **only in memory**: 30 events, 20 snapshots every 10 polls (around 100 min), CPU 1 h (`coordinator.py:663-669`, `const.py:493-499`) | Epoch | `entry_id`, Snapshot with plaintext MAC/Hostname/IP (`coordinator.py:1192-1212`) | in `coordinator.data` | Away after every reboot |
| **Outage Tracker** (`fleet.py`) | Start/end of router and LAN failures | only in memory; HA event `openwrt_router_outage_event` (`fleet.py:357-366`, `const.py:213`); Network Intelligence adopts it as an event (`net_engine.py:30-34`) | ISO | `entry_id`, router title | `add_listener`, `snapshot` (`fleet.py:13-16`) | Own history only via Network Intelligence (30 days) and Recorder |
| **DFS / Channel change** | Channel or width change per radio, with DFS receipt from the log (`const.py:552-556`) | only last event and 64 log lines in memory (`coordinator.py:699-700`); HA event `openwrt_router_dfs_event` (`coordinator.py:1968-1976`) | ISO | `entry_id`, phy | no (only `coordinator.data`, `coordinator.py:1121`) | History only in the recorder |
| **Log Ingest WLAN/DHCP** | HA events `openwrt_router_wifi_event` / `_dhcp_event` per log line | maximum 10 per retrieval, 1 per type and MAC in 300 s (`const.py:546-549`) | ISO ms | **Plain text MAC and hostname** in payload (`coordinator.py:1746-1761`) | no (recorder/logbook, `logbook.py:90-93`) | Belongs in the recorder, not twice in the Time Machine |
| **Topology / Mesh** | Current Mesh, Edges, Uplinks (`topology_mesh.py`) | only current status; Network Intelligence remembers edges in memory for up to one day (`net_engine.py:34`) | — | MAC, `entry_id` | Route `…/snapshot` (`topology_panel.py:141`) | **No topology history** about reboots |
| **Channel plan** | Same/overlapping channel conflicts (`channel_plan.py:1-15`) | only current, Repairs entry | — | `entry_id`, phy | no | no history |
| **Home Assistant itself** | States of all entities of the integration, including per client one `device_tracker` with attributes `connected_ap`, `ssid`, `ip_address`, `connected_since` (`device_tracker.py:403-431`); all HA events mentioned above | Recorder (assumption: HA standard `purge_keep_days` 10; not checked in the instance) | — | `entity_id`, plain text | HA history and logbook | See 3.3 |

### 3.2 Cross-sectional gaps

1. **Use two router identifiers.** Core, WiFi RF, Traffic, Security Center and Diagnostics
   `router_id` (`rtr_…`); Network Intelligence, Client Stability, Coordinator and the HA events
   use the `entry_id`. The picture is there: `RouterRegistry.router_id_for_entry`
   (`router_registry.py:1759-1761`). For remote routers, the core entry remains “orphaned”
   received (`enterprise_core.py:19-20`).
2. **No common client pseudonym.** Each module pseudonymizes with its own
   Module key (`core_models.py:610-620`, `config_api.py:1130-1168`); WiFi RF, traffic and
   Security Centers generate all `cli_<16 hex>` (`rf_privacy.py:117-123`,
   `traffic_collect.py:108-114`, `security_model.py:532-534`) — **same format, different
   Values for the same client**. A naive comparison using `client_ref` would be wrong. Plain text MACs
   only have Network Intelligence, Client Stability, Coordinator and the Recorder.
3. **No “state at time T”.** All read interfaces provide event lists or windows
   relative to now. States (which uplink, which channel, which clients where) are nowhere
   retained across a reboot.
4. **Three time formats.** `datetime` with time zone (Core), Epoch seconds (Network Intelligence,
   Client Stability, Security Center, Diagnostics), UTC buckets or local days (Traffic, WiFi RF).
   Conversion is easy; the clock jump treatment (`on_clock_shift`, e.g. `net_engine.py:314`)
   is only available in some modules.
5. **Various retention.** 24 h (client transitions), 14 days (Security Center,
   Traffic hours), 30 days (Network Intelligence), 90 days (Audit). A 30 day timeline
   would be dense at the beginning and patchy at the back; that has to be visible.
6. **No cross-module “forget client”.** Found: exclusion of a MAC in network
   Intelligence triggering in Client Stability `forget` (`client_engine.py:697-698`). A delete
   of a client in Security Center, Traffic or Recorder on a command: not found.
7. **No jump addresses in the panel.** The subject tabs do not read URL parameters for a specific one
   Object (`main.tsx:295-302` only `nomock` and developer parameters). For “from the timeline to the
   “Skip tab” is missing.

### 3.3 What Time Machine should NOT duplicate

- **Entity states** (sensors, `device_tracker`, switches): are in the recorder. The Time Machine
  links to the HA history instead of copying values.
- **HA events** WLAN/DHCP/DFS/Failure/Incident/Core: are in the recorder and in the logbook. The Time
  Machine does **not** generate new HA events (suggestion, question Q6).
- **Contents of the specialist modules** (measurement series, documents, diffs, document chains): remain there; the Time Machine
  only stores references and a short code.

## 4. Core decision architecture

| | (a) Pure reading layer | (b) Limited timeline index with references | (c) Own state memory with network snapshots |
|---|---|---|---|
| Principle | Read, merge, sort | all sources on every query Own small store with **brands** (time, type, router, client pseudonym, reference to the source); only stores what would otherwise be lost or repressed; Content remains in the sources | Every N minutes a complete network status (routers, uplinks, channels, clients per AP, WAN, meters) |
| Can | Timeline of what the sources are picking up today | All of (a); plus failures, channel/uplink changes, HA gaps, client **sessions** beyond 24 hours; “Condition at the time” through back calculation from brands plus daily checkpoint | “State at the time” directly and precisely on the grid |
| Can't | Client sessions older than 24 hours, failures/channel changes after restart, “state at time”; repressed audit entries are gone | Conditions between two brands that no source reports (e.g. signal strength of a client at 2:07 p.m.) | What happens between two snapshots; without additional markers no order of events |
| Storage | 0 | estimated 1–2.5 MB for 14 days (assumption: seven routers, around 60 clients, 10 session segments per client per day; calculation in 5.6) | estimated 10-40 MB at 5 min and 14 days (4032 snapshots × 3-10 KB) — too large for HA stores (JSON, indented) |
| Router load | none | none | none as long as only `coordinator.data` is read |
| Risk | Query time increases with all sources (Network Intelligence 3000 + Audit 1500 + Security 2000 entries); Errors in a source must remain visible | Double truth when brands copy content (antidote: only references and codes); Pseudonym illustration | Large store, long writing times in the event loop (see Traffic 1.49.3), a lot of personal information in one place |
| effort | S-M | M-L | L |

**Recommendation (suggestion): (b), built in the order (a) → (b).** Phase A provides the pure one
Reading layer (variant a) and is useful in itself; From phase B onwards, the limited index is added
only records what the sources do not record. I reject variant (c): the storage requirements are appropriate
not to HA stores, and a 5 minute snapshot of all clients is a motion profile that
Package not needed. The “state at the time” is provided by (b) from marks plus a small one
Checkpoint per day and per HA start (5.4).

## 5. Data model of the recommended variant (b)

### 5.1 A brand

| field | Type | Meaning |
|---|---|---|
| `id` | `tmm_<16 hex>` | own identifier |
| `ts` | float, epoch seconds UTC | Time; for intervals the beginning |
| `end` | float or None | end of an interval (failure, session, gap); None = still open |
| `kind` | Code from 5.2 | Type |
| `router_id` | `rtr_…` or `-` | always core identifier; `entry_id` is converted when entering |
| `client` | `tmc_<16 hex>` or None | Pseudonym with the key of the module `time_machine` (own prefix so that it is never confused with `cli_` of other modules) |
| `severity` | info/warning/critical | |
| `source` | Module name | `core`, `config_manager`, `net_intel`, `client_stability`, `security_center`, `net_diagnostics`, `wifi_rf`, `traffic_analytics`, `time_machine` |
| `ref` | String or None | Reference to source: `evt_…`, `bkp_…`, Incident ID, `evr_…`, NI Event ID |
| `code` | String ≤ 64, pattern like `EVENT_CLASSIFICATION_PATTERN` (`core_models.py:4171`) | machine-readable short description, e.g. E.g. `uplink_changed`, `channel 36→100` as parameter |
| `params` | Mapping, maximum 8 keys, only numbers and codes | e.g. E.g. old/new channel, AP router, termination reason |
| `quality` | `observed` / `derived` / `gap` | measured, derived, or observation gap |

No free text, no MAC, IP, hostnames or SSIDs in the store. Texts are only created in the panel
`code` and `params`.

### 5.2 species

| Group | Species | Origin | Does the TM save itself? |
|---|---|---|---|
| Infrastructure | `router_down` / `router_up` (interval), `lan_down`, `ha_gap` (HA off), `observation_gap` (router did not provide data) | Outage Tracker Listener (`fleet.py:13-16`), HA Start/Stop | yes |
| Funk | `channel_changed`, `dfs_event`, `radio_down/up` | Comparison `coordinator.data` of two polls; DFS field `coordinator.py:1121` | yes |
| Topology | `uplink_changed`, `router_role_changed` | Comparison of the uplink per router between polls | yes |
| Configuration | `config_fingerprint_changed` (also off in Configuration Manager; pure function `config_snapshot.py:816`, no router call), `config_version` (reference `bkp_…`), `config_drift` (reference `evt_…`) | own comparison; `async_list_backups`; Audit | fingerprint yes; Versions and Drift for reference only |
| Disturbance | `incident_opened/resolved` (NI), `security_incident`, `diag_finding`, `traffic_anomaly`, `rf_event` | Sources | only reference mark, so that it is not lost with the audit ring (Question F7) |
| Clients | `client_session` (interval per AP), `client_roam`, `client_disconnect` (with basic class `error/inactivity/leave/infra/unknown`, `client_history.py:74-79`) | Transitions from Client Stability or NI Events | yes, as session sections |
| Own | `tm_started`, `tm_disabled`, `tm_store_recovered`, `tm_forgot_client`, `tm_exported` | TM | yes |

### 5.3 Identifiers

- Router: always `router_id`. Orphaned routers retain their tokens until expiration.
- Clients: `tmc_` + HMAC(key of module `time_machine`, MAC) via
  `pseudonymise_identifier` logic (`core_masking.py:1529-1548`). The Time Machine gets that
  Key only after registering its event prefix `time_machine.`
  (`config_api.py:1153-1157`).
- Link to the pseudonyms of other modules: **never via the values**. In phase E they get
  Modules have a small read function “Pseudonym for this MAC” (only in the process, never via HTTP). Den
  The Time Machine does not get the key of a third-party module (which would be technically possible because
  `async_get_module_key` only checks “registered”, `config_api.py:1153`; Suggestion: the one in phase A
  Forbid it via test or limit it to your own module name — question for the reviewer, not for them
  user).
- Display for admins: the panel resolves `tmc_` via a **memory table** that is made up of the current
  known clients (`coordinator.data`, DHCP). Whether this table for disappeared
  Clients is stored is question F2.

### 5.4 Time base and “state at time T”

- Store and interfaces in Epoch seconds UTC; the panel shows local time.
- Clock jump: The Time Machine adopts the pattern `on_clock_shift` (`net_engine.py:314`): on
  Jump over 300 s creates a mark `clock_shift`, marks are not rewritten.
- **Checkpoint**: once per local day at 00:00 and at every HA start a compact state: per router
  reachable/role/uplink/channels per radio/WAN, last known `bkp_…`, open incidents (only
  IDs), number of clients per AP. No client list.
- State at time T = last checkpoint before T + all brands up to T. Clients per AP at
  Time T come from the session intervals that cover T.
- The Time Machine reads values (traffic, channel utilization) at time T from the hourly buckets
  Specialist modules. There is no window with a fixed start and end (3.1). Suggestion: per module
  an additional reading function `window_at(start, end)` (small change in `traffic_correlate.py`
  and `rf_center.py`, phase D).

### 5.5 Retention and hard caps (proposal, question F1)

| border | Value | Behavior in case of overflow |
|---|---|---|
| Storage | 14 days (selectable 7 / 14 / 30) | older is removed during cleanup (every 300 s) |
| Total brands | 15,000 | oldest entry **of the same quota** differs, counted |
| Quote Clients | 10,000 | Client brands never displace infrastructure or configuration (Lessons from Security Center 1.49.3) |
| Quote infrastructure + radio + topology | 3,000 | own quota |
| Quote configuration + error (references) | 2,000 | own quota |
| Brands per client and day | 200 | others become a collective stamp `client_flapping` with counter |
| Checkpoints | 31 + 16 HA starts | eldest gives way |
| Store file | 2.5MB | Writing cuts in **one** pass (lessons from Traffic 1.49.3); If the first write process is too large, the saved status is retained |
| Answer to a query | a maximum of 500 brands, a maximum period of 31 days | `truncated: true` in the result |

Each limit gets a test that crosses it and checks counting.

### 5.6 Memory estimation (assumption)

Seven routers, around 60 clients, per client an average of 10 session segments per day (roaming, sleep
of cell phones): 600 client brands per day, 8,400 in 14 days. Infrastructure and radio estimated at 50 am
day. With column-by-column coding like in the traffic store (`traffic_history.py:31-38`) around 60-100 bytes
per brand: 0.6-1 MB, with control points under 1.5 MB. Test route: counter for one week in phase C
observe in the diagnostic data.

### 5.7 Broken store, restart gaps, shutdown

- Store `openwrt_router.time_machine`, version 1 with migration function from day 1 (sample
  `core_store`). Unreadable: copy to `.bak`, start blank, mark `tm_store_recovered`, counter in
  the diagnostic data. A broken mark is skipped and counted, never the entire file.
- HA restart: saves `saved_at`; at startup a brand `ha_gap` is created from `saved_at`
  until now. Open sessions and cancellations are recorded at the start of the gap **as “end unknown”**
  closed, never counted as demolition.
- Router does not provide data (poll error below failure threshold): `observation_gap`, none
  `router_down`.
- Switch off: no listener, no writing, no route with data (response “off”). Existing
  Data remains until it expires unless the user deletes it (“Delete history” button, admin-only,
  subject to audit).

## 6. Data protection and rights

The timeline links when a device was where, over days. This is a movement profile of people
in the household and more delicate than any individual module. Suggestions:

1. **Standard off**, one switch per integration; Client histories also have their own switch,
   also out (Question F3). Without a client switch there is only infrastructure, configuration and
   Disturbances.
2. **Only admins see client brands.** Non-admins (only if the panel is open to everyone,
   `topology_panel.py:118-120`) see infrastructure, configuration and fault marks without
   client reference; Client brands are omitted for them, not just masked (Question F4).
3. **Store without plain text**: only `tmc_` pseudonyms (5.3). Real names only appear in the answer
   an admin.
4. **Configuration Diffs**: Time Machine only shows range, risk and number of changes and
   links to the Configuration Manager diff, which is admin-only and secrets as markers
   shows (`config_views.py:402-417`). No secrets in the Time Machine (Question F5).
5. **Forgot client**: Service `openwrt_router.time_machine_forget_client` (admin, input MAC):
   deletes all trademarks of the pseudonym, writes `time_machine.client_forgotten` into the audit (without MAC)
   and, where available, calls the forgetting of the other modules (Client Stability `forget`,
   `client_history.py:943`). This does not exist today for security centers, traffic and recorders
   (3.2 point 6); As a result, the service honestly reports this as “not deleted in: ...”.
6. **Export**: admin-only, JSON of a period, clients only as `tmc_`, audit entry in
   Safety ring (`time_machine.exported`, subject to audit). No CSV with real names.
7. **Integration diagnostic data**: only counters and limits, no markers.
8. **No new client-related HA events** (they end up in plain text in the recorder, like today
   already `openwrt_router_wifi_event`, `coordinator.py:1746-1761`).

## 7. Router load

Goal: **zero additional router calls, no new router rights**, in all phases.

- All brands arise from `coordinator.data`, from listeners in the process (failure trackers,
  Core subscription `subscribe`, Network Intelligence, Client Stability) and from the module stores.
- `config_fingerprint_changed` uses the pure function `fingerprint_from_coordinator`
  (`config_snapshot.py:816-828`, “no extra router call”).
- Time Machine **never** calls `async_compare` with `ConfigRef.live` (that would read the router,
  `config_api.py:1377-1381`), but only version against version, and only after clicking on the
  Admins.
- Acceptance per phase: Test that displays the complete router call list of a poll with Time Machine and
  compares with that of **v1.49.3** (sample `tests/test_api_iwinfo_device.py:192`).

## 8. Surface

An Enterprise sub-tab **“Time Travel”** (`registerEnterpriseTab`, `frontend/topology/src/enterprise/registry.ts`),
only visible when the backend reports Time Machine.

| View | Content | 360px |
|---|---|---|
| **Timeline** | List newest first, grouped by hour; Filter period (speed dial 1 h / 24 h / 7 d / free), router, type, severity, source, client (admin); Density bar at the top (marks per hour, gaps shaded in gray) | Filter in a hinged block; each token a card with a time, a symbol, a sentence; Density bar horizontally scrollable only within its frame |
| **Condition at time** | Select time (date/time, ±15 min buttons); Router table (accessible, role, uplink, channels, WAN, clients), open incidents, last configuration version per router, hourly traffic/load values; Note “derived from checkpoint of… and N marks” | Router table becomes maps (container query like Configuration Manager) |
| **Comparison** | Two points in time; only differences: routers, uplinks, channels, configuration versions in between (link “View Diff” in the Configuration Manager), incidents opened/closed, clients per AP ±N | among each other instead of next to each other |
| **Router History** | Trace per router: failures, restarts, channel, configuration, findings; Daily values ​​| Traces among each other |
| **History Client** (admin) | Session bars for each AP, roaming, terminations with reasons, and incidents for the respective AP Bars become list of sessions |

Shortcuts: Any brand with `ref` gets “Open in <Fach-Tab>”. There is one missing in the specialist tabs
jump address (3.2 point 7); Phase F builds it minimally (tab + object ID as URL parameter). From the
Topology off: a link “History of this router” in the router detail. A topology view “how to
Time T" is **not** part of this package (non-target, can be used later on the checkpoints
put on). Honesty in the interface: areas without data (module off, before storage,
HA off) are shown as a gap, never as “nothing happened”.

## 9. Phase plan

| phase | Target | Affected files (new/changed) | Acceptance criterion | effort | Then operational |
|---|---|---|---|---|---|
| **A** Reading Layer | Shared timeline from existing sources, without its own store | new `tm_sources.py` (adapter per source, conversion `entry_id`→`router_id`, time format), `tm_query.py`, `tm_views.py` (route `/api/openwrt_router/enterprise/timemachine/timeline`), panel `enterprise/timemachine/`; changed `__init__.py` (marked block), `const.py` (options), `config_flow.py` (switch), `topology_panel.py` (panel version) | Timeline shows audit, versions, NI events and incidents, security timeline with filters; Failure of a source appears as “source not readable”; off = no route data, no listener; Call stack = 1.49.3 | M | Time Travel Tab with Timeline (View 1) |
| **B** Own index | Outage, HA Gap, Channel/DFS, Uplink, Fingerprint, Fault and Configuration Reference Marks; Checkpoints | new `tm_store.py`, `tm_marks.py`, `tm_engine.py` (Listener, `@callback`); `tm_sources.py` also reads the index | Limits from 5.5 with tests; Restart produces `ha_gap`; defective store → `.bak`; an audit entry that falls out of the ring remains visible as a reference mark | M-L | Timeline across reboots; History Router (View 4) |
| **C** Client Sessions | Sessions per client and AP beyond 24 hours; Rights and Forgetting | `tm_clients.py` (from Client Stability Transitions and NI Events), Service in `services.yaml`, `strings.json`, Translations | Default off; Non-admin does not see client brand (test per route); Forget deletes all trademarks of the pseudonym and names modules that have not been deleted; no plain text in the store (test reads the file) | L | History Client (View 5) |
| **D** Condition and comparison | “State at time T” and comparison of two points in time | `tm_state.py`; small read function `window_at` in `traffic_correlate.py` and `rf_center.py` | Reconstruction against recorded test runs (known state at known times) is correct; derived values ​​marked as “derived” | M-L | Views 2 and 3 |
| **E** Cross-module clients, export | Assign client brands of the modules (Security, Traffic, RF) to the same client; Export | one “Pseudonym for MAC” function per module (only in the process); `tm_export.py` | No comparison via `cli_` values ​​(test with two modules, same MAC, different values); Export subject to audit, without real name | M | Client history related to security/traffic; Export |
| **F** Jumps and Finishing | Jump addresses in the subject tabs, link from the topology; Documentary, CHANGELOG | Panel `main.tsx`, compartment tab entries; README, CHANGELOG, `docs/dev/` | Browser check 360/768/1280 px, light/dark; independent check before the merge | M | Total package |

Recommended delivery: A as a separate release (useful early, no storage, no risk), B+C as
second, D–F third (Question F8).

## 10. Quality rules for this package

Derived from CHANGELOG 1.47.1, 1.49.2, 1.49.3:

1. **Default off, and "off stays off".** Off = no listener, no store write, none
   Background task, routes respond “off”. Test counts listeners and writes when “off”.
2. **Call list against the previous release status.** A test compares the complete
   Router call stack of a poll with Time Machine on and off with that of v1.49.3 — not just “on”
   against “off” (bug 1.48.0, CHANGELOG 1.49.2), against a router model that is the real one
   Replicating rejections.
3. **Safety net for unique_ids.** Time Machine does not create **entities** in A-F (suggestion).
   Nevertheless, a test is running that compares the unique_ids of all existing platforms against a list
   v1.49.3 checks (pattern `tests/test_wifi_switch_ids_v1492.py:252`).
4. **Dispatcher and listener receiver only `@callback` or coroutine**, never lambda; Test by the
   real dispatcher like `tests/test_diag_dispatcher_thread.py` (bug 1.47.1).
5. **Hard caps with test** for every limit in 5.5, including “never displaces another
   Quote” (Security Center 1.49.3 bug) and “Single-pass truncation” (Traffic 1.49.3).
6. **Independent verification before each merge**, not after: a session that does not contain the code
   wrote, checks diff, tests and this plan; Findings are corrected before the merge.
7. **After each release, check the entity registry** in the real instance: no new ones, none
   disappeared entries, no `_2` duplicates.
8. **Browser testing at 360 / 768 / 1280 px**, light and dark HA theme, before release; none
   side scrolling of the page, subtabs 40 px high.
9. **Never reuse panel version**; every newly built bundle gets a new one
   `_PANEL_VERSION` (`topology_panel.py:73`).
10. **No plaintext identities in own store**, test reads the saved file.
11. **A missing or broken source is visible**, never "no events".

## 11. Risks

| No. | Risk | Countermeasure |
|---|---|---|
| R1 | Movement profile of household members | Default off, own client switch, admin-only, pseudonyms in the store, forget service, short retention (6) |
| R2 | Incorrect linking using `cli_` values ​​of different modules that look the same | own prefix `tmc_`; Linking only via the reading function of the modules (Phase E); test |
| R3 | Timeline suggests cause (“Change at 2:02 p.m., failure at 2:05 p.m.”) | Texts say “before,” never “because of”; Causes remain reserved for Network Intelligence |
| R4 | Gaps are read as “nothing happened” | Gap marks, density bar with gray areas, note for each source “off / not loaded / only until …” |
| R5 | Querying across all sources blocks the event loop | Maximum values ​​per source and query (500), maximum period 31 days, measurement in performance test (sample `tests/test_traffic_performance.py`) |
| R6 | Store grows with many clients or flutter | Odds, collective stamp `client_flapping`, byte limit (5.5) |
| R7 | Changes to external modules (Phase D, E) break their behavior | only additive reading functions, whose tests remain green; no change to storage formats of the modules |
| R8 | Audit ring “general” suppresses events before the TM has them as a trademark | TM subscribes to `subscribe` and creates reference marks immediately (Phase B); Quota per module in the audit is **not** part of this package (Question F7) |
| R9 | Two sessions change simultaneously `__init__.py`, `const.py`, Panel | Phases one after the other, one branch per phase, marked blocks as in the traffic package |

## 12. Open questions for the user

| No. | Question | Possibilities | Recommendation |
|---|---|---|---|
| F1 | How long should Time Machine stop? | 7 days / **14 days** / 30 days | 14 days (matches Security Center and traffic hours; 30 days doubles storage) |
| F2 | Should admins see client histories with hostnames? | only pseudonym / **hostname as long as the client is known** / hostname always (assignment is saved) | Hostname as long as the client is currently known; disappeared clients only as a pseudonym |
| F3 | Should client histories even be recorded? | **yes, own switch, standard off** / yes, on with Time Machine / no, never | own switch, standard off |
| F4 | What do non-admins see when the panel is open to everyone? | **Infrastructure and disruptions without clients** / nothing (tab only for admins) / everything pseudonymized | Infrastructure and disruptions without clients |
| F5 | Are configuration changes allowed to appear in the timeline with values? | **only range and count, link to diff** / values ​​without secrets inline / not at all | only area and number; the diff remains in the Configuration Manager (admin-only, secrets masked) |
| F6 | Should Time Machine also generate HA logbook events? | **no** / only infrastructure brands / all brands | no; the recorder already has the events of the modules |
| F7 | Should the “general” audit ring receive a quota per module in the same package? | yes, in phase B / **own small fix in advance** / no | own little fix before phase B; the problem exists regardless of Time Machine |
| F8 | Which variant from section 4? | (a) read only layer / **(b) index with references** / (c) snapshots | (b), built as A → B |
| F9 | In which releases should it be delivered? | **A alone, then B+C, then D–F** / all in one release / A+B, then C–F | A alone, then B+C, then D–F |
| F10 | Should “Forget Client” also be deleted in Security Center and Traffic? | **yes, as a separate follow-up package** / yes, in phase C / no | own follow-up package; Phase C reports undeleted modules honestly |

## 13. Non-goals and boundaries

- **No new measurements, no new router calls, no new router rights.**
- **No new root cause analysis.** Causes, evidence chains and incidents remain in Network Intelligence
  and network diagnostics; the Time Machine links.
- **No configuration backup and restore** from timeline; that remains the one
  Configuration Manager with its release.
- **No copy of measurement series.** Traffic and RF values ​​are read from their stores.
- **Not a replacement for HA history**; Entity states remain in the recorder, not new entities.
- **No topology view “at time T”** in this package (possible later on checkpoints).
- **No flow or package archives**, no Tier B collector extension.
- **No notifications** from Time Machine.

## 14. What could not be clarified

- Actual size of existing stores and number of clients in the real instance (no access
  on Home Assistant this session); the memory estimate 5.6 is an assumption.
- `purge_keep_days` of the recorder in the instance (assumption: HA standard 10 days).
- Whether `subject.mac` is set for all client-related NI events (only seen for log lines,
  `net_engine.py:1645-1653`).
- Whether the different order of `api.events` (Docstring “newest first”, return in ascending order)
  Callers already served incorrectly today; belongs in an exam, not in this package.
- Whether Network Intelligence can be switched off (no switch found).

---

## 15. User decisions (2026-11-21)

The plan has been released. Decisive in the conversation:

| No. | decision |
|---|---|
| F1 | Storage **14 days**. |
| F2 | Admins see the **hostname as long as the client is currently known**; Only the pseudonym is saved. |
| F3 | Client histories: **own switch, default off**. |
| F9 | Delivered in **three releases**: A alone, then B+C, then D–F. An independent check before every merge. |

Adopted without objection according to recommendation: F4 (non-admins: infrastructure and disruptions without
clients), F5 (configuration changes only with range and number, link to diff), F6 (none
additional logbook events), F7 (quota per module in the audit ring as a small fix in advance),
F8 (variant b, built as A → B), F10 (“forget client” across all modules as a separate follow-up package).
