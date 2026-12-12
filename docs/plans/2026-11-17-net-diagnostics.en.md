[English](2026-11-17-net-diagnostics.en.md) · [Deutsch](2026-11-17-net-diagnostics.md)

# Plan: Enterprise Active Network Diagnostics — Phase A (Inventory)

<!-- Ablage: docs/plans/2026-11-17-net-diagnostics.md · Branch claude/net-diagnostics-f989ed
     (Stand main @ 0dc20cd, v1.42.0). Keine IPs, MACs, Hostnamen echter Geräte, Passwörter
     oder Tokens. Rollen statt Namen (Gateway, AP, HA). -->

Marking as in the plans from 2026-11-16: **verified** (with `datei:zeile`, as of
`0dc20cd`, paths relative to `custom_components/openwrt_router/`), **assumption** (with test path),
**Proposal** (plan decision, approval by the master), **DECIDED:** (small decision
this meeting, can be overruled by the master), **not occupied** (open, see section 8).

## Status

- **As of:** 2026-11-17 · **Phase:** A (only inventory and measuring routes, no code).
- **Branch:** `claude/net-diagnostics-f989ed` · Base `main@0dc20cd` (1.42.0).
- **Limitations of this session:** only wrote this document. No contact with router, HA,
  Host, VM or printer, no pings/DNS/HTTP to the network, no installation, no commit.
  Exception: public documentation via WebFetch (HA Contributor Blog, Section 9).
- **External findings** (router as measuring point) come from the research note
  Sister session (Section 5) and are included with source URLs.
- **Live findings 2026-11-18:** The user has the read-only tests from 5.7 (a)
  released; She ran the master session via SSH on four routers (no ping,
  no nslookup, no traceroute, no ACL probe). This session only has that
  Result files evaluated without contact with devices. Results in **5.8**, Follow in
  **5.9**. Devices only as role: **gateway** (Cudy WR3000 v1, OpenWrt 25.12.1), **ap2**
  (Cudy WR3000 v1, 25.12.1), **ap5** (AVM FRITZ!Repeater 3000, 25.12.6), **ap6** (AVM
  FRITZ!WLAN Repeater 1750E, 12/25/2).
- **Rule for all of the following (order):** heavy or frequent measurements not on the
  routers. Router-side active tests are **OFF by default** and are stuck on one
  Capability test.

---

## 0. Short conclusion

1. **Accessibility of the router administration is already well covered** (poll success,
   `consecutive_failures`, `FleetOutageTracker`, Incidents `router_unreachable` /
   `lan_unreachable`). Building new would be a duplicate.
2. **There is already an active HA measurement that is incorrectly labeled:** each coordinator
   opens a TCP connection from **HA** to `8.8.8.8:53` (`coordinator.py:769-805`) for each poll,
   Result `ping_ms`. The frontend shows it as “Ping (8.8.8.8)” of the **Gateway**
   (`frontend/topology/src/components/DetailPanel.tsx:100`, `InternetNode.tsx:11-19`). It measures
   but HA's Internet path, not the router's, and runs up to six times per minute
   (once per router) with identical results.
3. **Lots of data is read and thrown away:** `network.interface dump` delivers each
   Interface `route` (with `nexthop`), `dns-server`, `ipv6-address`; `get_wan_status`
   (`api.py:1948-2076`) only keeps the first IPv4, `default_route` (bool) and counters. The Dump
   is also fetched **twice per poll** (`api.py:1948` ff. and `api.py:4230-4297`).
   Gateway change, DNS server of the WAN and IPv6 status are therefore **without a new one
   Router call** can be evaluated. Field names `route`, `nexthop`, `dns-server`, `dns-search`,
   `ipv6-address`, `ipv6-prefix` **occupied on 2026-11-18 on gateway, ap2, ap5, ap6** (only
   Keys counted, contents not checked, 5.8).
4. **There is no ubus object for ping, forward DNS and traceroute on the router**; just
   `file exec` or SSH (Section 5; on 2026-11-18 on all four tested routers
   confirmed: no such object in `ubus list`). Today the project ACL allows `file exec`
   only for `/etc/init.d/rpcd` (`acl_provisioning.py:135`). Any router-side active test
   with **own** argument pattern needs an ACL extension (= router change, release
   necessary) and is therefore a phase C substance. Attention (5.8, 5.9): the login `root` is received on all
   four routers **all** ACL groups, including those from LuCI.
5. **Correlation trap:** `lan_unreachable` takes over **every** incident and event in its own
   Window as child (`net_rules.py:5186-5187`, `5287-5288`), `wan_down` takes over **all**
   DNS events of all routers (`net_rules.py:5312-5318`). Need new diagnostic incidents
   own, explicit link rules, otherwise they will be swallowed silently or swallow themselves.

---

## 1. Inventory

### 1.1 `OpenWrtAPI` (`api.py:1105`)

| Topic | Location | Findings (**verified**) |
|---|---|---|
| Transportation | `api.py:1113-1310` (`__init__`), URL `api.py:1166` | `aiohttp.ClientTimeout(total=timeout, connect=5)`, `DEFAULT_TIMEOUT=10` (`const.py:36`). Default `root`, Port 443, `https-insecure` (`const.py:11-13`) |
| session | `api.py:1397-1483` (`login`) | old session is destroyed; Lifespan 300 s, refresh margin 60 s (`const.py:42-43`) |
| call core | `api.py:5170-5256` (`_call`), `5324-5435` (`_raw_call`) | Auth backoff, ACL blocked cache (`_acl_cache_key` `api.py:5271`: `file` per path/command, `uci` per config), re-login at code 6. **No time measurement per call** |
| Capability sample | `api.py:1563-1625` (`check_capabilities`) | checks system info, network dump, file read/list, luci-rpc dhcp, iwinfo, uci get, hostapd, network.wireless, LLDP. **Only used in the config flow**, not at runtime |
| Router Status | `api.py:1732-1828` | `system info`: uptime, load, cpu_load, memory, localtime; SSH fallback `/root/ha-system-metrics.sh` |
| WAN | `api.py:1948-2076` (`get_wan_status`) | `network.interface dump`; Selection via `wan_interface_tier`. Returns `connected`, `interface`, `ipv4` (first address only), `uptime`, `proto`, `wan_found`, `rx/tx_bytes`, `default_route` (bool from route `0.0.0.0/0`, `api.py:2068-2075`). **Not** extracted: `nexthop`, `dns-server`, IPv6. SSH fallback `api.py:3399` only connected + counter |
| Interfaces | `api.py:4230-4297` | second `network.interface dump` per poll; keeps interface/logical_name/status/firstIPv4/Prefix; SSH fallback `ip -o addr show; ip link show` |
| Devices/Ports/VLAN | `api.py:4211` (`network.device status`), `api.py:4392` (`get_port_vlan_map`, `uci get network` per poll) | bridge-vlan/switch_vlan; **Route tables and firewall are not read** |
| DHCP | `api.py:3825` (`get_dhcp_leases`: file `/tmp/dhcp.leases`, fallback `luci-rpc getDHCPLeases` `api.py:3868`), `api.py:3944` (`get_dhcp_config`: `uci get dhcp`) | IPv4 leases only; no odhcpd-`dhcp` object, no `dnsmasq metrics` (grep: no hits) |
| Other | `api.py:4843` (conntrack count), `api.py:4987` (`service list` + `rc list` 6 h), `api.py:5731` (`get_ddns_status`: `/etc/config/ddns`, `/var/run/ddns/<s>.ip/.err/.update`), `api.py:5855` (`async_subscribe`, SSE) | DDNS-`ip` = public IP reported via DDNS (only source of a public IP today) |
| SSH | `api.py:3016-3040`, `3075`, `3065`, `3166`, `3205` | one asyncssh connection per instance, port 22, **`known_hosts=None`** (no host key check), release after each poll (`coordinator.py:668-680`). F5 aggregator framework casts `NotImplementedError` (`api.py:3244-3308`) |
| Write calls | `api.py:5140-5160` (`control_service` → `rc init`), wireless up/down, `network reload`, `system reboot`, `uci set/commit` | — |
| `_safe_subprocess_exec` | `api.py:228` | no callers in production |

### 1.2 `OpenWrtCoordinator` (`coordinator.py`)

- **Intervals (verified):** 60 s standard (`const.py:61`), 120 s throttled (`const.py:63`),
  300s on SSH fallback (`const.py:66`); Graduation `_handle_refresh_interval`
  (`coordinator.py:607`). Throttle when CPU > 100%, back below 80%
  (`coordinator.py:1244-1270`, `_interval_for_state` `1274`).
- **Cycles:** Board every 10 polls (`const.py:71`), LLDP 600 s (`const.py:416`), SSH slow 600 s
  (`const.py:423`), `rc list` 6 h (`const.py:443`), topology snapshot every 10 polls
  (`const.py:475`), Log every poll starting from poll 2 (`const.py:519`), DHCP Config 10 / Retry 60
  (`const.py:537/540`), usteer 2 / Retry 30 (`const.py:549-550`).
- **Order `_async_poll` (`coordinator.py:682-1272`):** Board → WAN → WLAN → Leases →
  Clients → AP/STA → wan_traffic → **HA TCP probe 8.8.8.8:53 (`769-787`)** → DDNS only
  `wan_connected` (`789-801`) → first_seen → router status → disk/tmpfs → device status →
  Interfaces → Ports → VLAN card → FDB → ARP → Trunk card → LLDP → Log → DHCP Config/Pools
  (skipped if dnsmasq stopped, `coordinator.py:978`) → usteer → CPU history →
  Topology → Rates → conntrack → Services.
- **Error:** `UpdateFailed` (`coordinator.py:1125-1199`), `_record_failure`
  (`coordinator.py:1386-1401`) reports to the (`const.py:186`) after 3 failures
  Outage tracker. SSH fallback notice `coordinator.py:1213`.
- **`coordinator.data` = `OpenWrtCoordinatorData` (`coordinator.py:298-430`):** router_info,
  uptime, cpu*, memory, memory_pressure, wan_status, wan_connected, wifi_radios, clients,
  client_count, dhcp_leases, disk_space, tmpfs, network_interfaces, port_stats,
  active_connections, updates_available, services, localtime(_at), service_instances,
  wan_status_at, service_actions, wifi_actions, ap/sta_interfaces, features, wan_traffic,
  **ping_ms, ping_checked**, ddns_status, events, cpu_history, port_vlan_map, port_fdb_map,
  arp_table, topology_snapshots, trunk_port_map, lldp_neighbors/status, log_status/stats,
  new_log_events/batch, dfs, dhcp_pools, dhcp_static_macs, client_stability, usteer_connected,
  vlans_stale, error_type, consecutive_failures, last_seen. `as_dict` (`coordinator.py:432-475`)
  for diagnostics.

### 1.3 `runtime_data` (`__init__.py`)

- `OpenWrtRuntimeData` (`__init__.py:78-90`) = `api` + `coordinator`; Alias
  `OpenWrtConfigEntry` (`__init__.py:94`).
- Setup (`__init__.py:243-480`): login → `ensure_acl` → `reset_acl_blocked` → Scale offset →
  First Refresh → runtime_data → Outage Tracker → NI Engine + Listener (`395-420`) + Client
  Stability → Channel plan → Platforms (sensor, switch, device_tracker, button, binary_sensor) →
  panel.
- Unload (`__init__.py:483-563`): Withdraw fleet, platforms, panel, then NI and
  CS unload only at `unload_ok`, most recently `api.async_close`. `async_remove_entry` (`566`).
- **Router identity today = `entry_id`.** There is no stable router ID on `main`
  (Section 6).

### 1.4 NI Engine, Rules, Incidents, Root Cause

**Expiry (verified):**

1. Singleton in `hass.data` (`net_engine.py:193`, `322-336`). Ingest per poll:
   `async_ingest_coordinator` (`net_engine.py:731`) → `ingest` (`756-877`): detectors,
   Machine, **Poll Observer** (`PollFacts` `267-305`, `PollObserver` `308-318`,
   `add_poll_observer` `881`). The observer hook is the extension point without a second one
   Coordinator listener (this is how Client Stability uses it).
2. Detectors (`net_rules.py`): `detect_infrastructure` (`1959-1998`: Reboot, CPU, RAM, Clock,
   conntrack, services, LLDP, ports, WAN, DHCP); `detect_wan` (`2801-2896`) upgrades **only
   a gateway** (connected and `default_route` not False) and generated
   `wan.failover`, `wan.status`→`wan_down`, `wan.down`, `wan.up`/`wan.reconnect`→
   `wan_unstable`, `_wan_ip` (`2956`) → `wan.ip_changed` (**IPv4 only**; IPv6-only WAN will
   skipped, `net_rules.py:2793`); `detect_dhcp` (`2988`) pool utilization only.
   DHCP conflicts from `DHCPDECLINE` log lines only, no ARP conflict detector.
3. Failure evidence: `_outage_evidence` (`net_engine.py:987-1093`) makes the tracker
   `router_unreachable` / `lan_unreachable`; Auth errors don't count.
   `lan_unreachable` = all loaded routers (at least 2) gone → problem is with HA/LAN
   (`fleet.py:1-23`).
4. `AlarmMachine` (`net_rules.py:678`, documentation `679-722`): **one incident per (type, scope_key)**;
   Types without rules in `DEFAULT_SETTINGS` (`net_rules.py:130-232`) → Evidence is ignored;
   `ignored` = mute; `acknowledged` only reports `resolved`.
5. `_run_machine` (`net_engine.py:968`): update → `_build_topology` (`1122`) → `correlate`
   (`net_rules.py:834-931`) → `_refresh`. Filter/Exceptions/Maintenance `_filter_evidence`
   (`net_engine.py:1465`), `set_maintenance` (`1381`).

**How to apologize and link roots (verified):**

- Root types and rank `ROOT_TIERS` (`net_rules.py:4727-4738`): `lan_unreachable` 1;
  `router_unreachable`, `system_reboot` 2; `wan_down` 3; `wifi_radio_change` 4;
  `lan_uplink_down` 5; `lan_port_flap` 6; `wifi_mass_disconnect` 7; everything else child (8).
  Time slot `_ROOT_WINDOWS` (`4754-4763`).
- `correlate` links candidates in the window with the best root (`_RootView.rank`:
  `lan_unreachable` first, then confirmed, then higher rank, then deeper in the topology).
  `_link` (`5402`) sets `parent_id` and inherited cause; Hypothesis caps confidence at 0.6.
  `_release_children` (`933`): Release `CHILD_RELEASE_AFTER` 3600 s after root window.
- `_incident_link` (`net_rules.py:5164-5214`):
  - `lan_unreachable` → **every** incident in the window, confirmed (`5186-5187`).
  - `router_unreachable`/`system_reboot` → `_router_link` (`5258`): Router incidents
    or the router behind it, which are also gone; at the gateway `wifi_no_ip` /
    `dhcp_after_connect` as a hypothesis.
  - `wan_down` → only `_WAN_CHILDREN` = `wan_unstable`, `wan_ip_changed` (`4769`) of the same
    Router (`5190-5192`).
  - `wifi_radio_change` → only `wifi_mass_disconnect`; `lan_uplink_down` → router behind it;
    `lan_port_flap` → `_PORT_FLAP_CHILDREN`; `wifi_mass_disconnect` → Client incidents as
    Hypothesis.
- `_event_link` (`net_rules.py:5283-5320`): `lan_unreachable` → **all** events;
  Router roots → Events of the affected routers in `_ROUTER_EVENT_CATEGORIES`, roams away from
  Router, LAN events on the facing port; `wan_down` → **all DNS events of each router**
  plus WAN events (except `wan.down`) of the router (`5312-5318`).
- Suppression: `suppressed_child` (`5482-5507`) — Child is mute as long as the root is open
  is and in the after window; After that it only counts with your own evidence. `counted_incidents`
  (`5660`) uses the same rule for Score and Entities, `counts_for_router` (`5675`).
- Announcement `_announce` (`net_engine.py:1817-1883`): `EVENT_INCIDENT` only for active,
  unsuppressed incidents ≥ `notify_min_severity`, not all in maintenance, according to Settle
  max(90 s, longest interval + 30 s), not while a router is late (1.25×–4×
  Interval), hold max. 900 s (`const.py:596-605`). Publication `_publish`
  (`net_engine.py:1941-2009`, Score `router_score`, `area_inputs` `net_rules.py:2398`),
  Dispatcher `SIGNAL_NET_INTEL`.
- DNS today: `LOG_EVENT_META` (`net_rules.py:1749-1775`) — `dns.query_limit`,
  `dns.no_servers` as hypothesis “dns_resolution” with confidence 0.5, **events only, none
  Incident rule**. Score range `dhcp_dns` covers the prefix `dns_` (`5440-5447`).
  Parser: `log_parser.py:94-96` (query_limit, no_servers, send_failed); odhcpd error only
  counted (`log_parser.py:126-127`); Head `log_parser.py:1-20`: netifd/procd/odhcpd/
  dnsmasq line shapes not seen live, “no match = no data, never healthy”.

### 1.5 Client Stability as a persistence model (`client_engine.py`, `client_history.py`)

**verified** — template for a later diagnostic store:

- Key in `hass.data` `_DATA_KEY` / `_FLUSH_KEY` (`client_engine.py:101-102`); hangs
  as NI observer (`attach`, `643`), **does not make router calls** (documentation `1-17`).
- `async_load` (`529`) with `.bak` when damaged; `schedule_save` (`583`) sets dirty and accurate
  a `async_delay_save` (300 s, `const.py:624-630`).
- Size limit: `_data_to_save` (`596`) measures with `prepare_save_json` (`_store_size` `913`),
  Default 3 MB, adjustable 1-8. `_trim` (`619`) in stages: transitions offline clients →
  private closed hours > 48 h → all closed hours → discard oldest.
- Compaction: closed hourly buckets are folded into daily buckets;
  `HOURS_KEEP` 168, storage 30 (max. 90) days, transitions 24 h / max. 64, raw ring 1 h /
  120 (not saved), `MAX_CLIENTS` 1000 (`client_history.py:130-161`; `prune` `928`,
  `trim_*` `957-995`, `to_dict`/`from_dict` `1576`).
- Flush when unloading: `async_unload_client_stability` (`client_engine.py:472`) once after
  the last router, only if dirty, with claim future (same pattern as NI
  `net_engine.py:384-406`, `717`, `725`).
- Infra roots: `infra_roots` (`226`), `INFRA_ROOT_TYPES` = `ROOT_TIERS` without `wan_down`
  (`107`), window 300 s.

### 1.6 Topology uplinks

- `build_topology` (`net_rules.py:4903-5016`): LLDP edges (observed) via BFS from gateways,
  then ARP+FDB (derived, next parent router), then noted edges until 24 h.
  `Topology` (`4853`) with `chain`/`behind`/`observed_path`. Gateways from `_wan_gateways`.
- Mesh for the panel: `topology_mesh.py`; `ping_ms` is only attached to gateway nodes
  (`topology_mesh.py:1821-1840`, comment there incorrectly says that only gateways have it
  Value — every coordinator measures it).
- Relevant for diagnosis: The chain AP → (Switch) → Gateway → WAN is from `Topology.chain`
  derivable; This allows a measurement “AP reaches gateway” to be assigned to an edge.

### 1.7 Sensors and Binary Sensors

- `sensor.py:131-484` (descriptions): uptime, wan_status, client_count, cpu_load, memory*,
  wan_ip, wan_rx/tx, firmware, update_status, disk/tmpfs, active_connections, log_status,
  dfs_events_24h, unstable_clients. Classes: Interface `765`, InterfaceRate `841`, Radio `918`,
  APInterface `985`, Port `1147`, RouterStatus `1347`, ChannelPlan `1420`, DhcpPool `1485`.
- `binary_sensor.py`: connectivity (`65`), wan_connectivity (`84`), sticky_clients (`157`).
- `net_entities.py`: per router NetHealth, IncidentsActive, WifiReconnects, WifiAuthErrors,
  WanStability, IncidentCritical, MaintenanceModeSwitch; Fleet Health, Incidents,
  IncidentCritical. Plus `topology_entities.py`, `client_entities.py`.
- **No entity for `ping_ms`.** No latency, DNS or reachability sensors except
  connectivity/wan_connectivity.

### 1.8 `diagnostics.py` (editorial)

- `_redact` (`diagnostics.py:192-205`): only `async_redact_data` with exact keys
  `DIAGNOSTICS_TO_REDACT` (`const.py:265-284`: address, bssid, chassis_id, domain, host,
  hostname, ip, ipv4, ipv4_addr, ipv4_address, mac, management_ip, router, ssid, ssids,
  username, web_url), then substring hit `DIAGNOSTICS_REDACT_KEYS` (`const.py:254-261`:
  password, token, ubus_rpc_session, secret, key, auth).
- Client lists → count values (`_client_summary` `166`), LLDP fields individually blacked out (`79-91`),
  Client stability lists → “<n clients redacted>” (`103-108`), NI counters only
  (`_intelligence_summary` `142`).
- **Consequence for diagnosis:** new fields such as `nexthop`, `dns_servers`, `ipv6`, `target`,
  `public_ip` would **not** be redacted (no exact key, no substring).
  New fields must be in `DIAGNOSTICS_TO_REDACT` (**suggestion**).

### 1.9 HTTP/WS routes and access

- `topology_panel.py`: panel `openwrt-topology`, static path `/openwrt_router_topology`.
  Snapshot `/api/openwrt_topology/snapshot` (`132-178`): `requires_auth`, Admin, except
  `topology_panel_all_users`, otherwise 403; 410 after last unload.
- `_IntelView` (`topology_panel.py:202-292`): Write Admin only (403), Read Admin or
  Panel open (403), 410 disabled, 503 Engine not loaded, error text only exception type.
  Routes `/api/openwrt_topology/intelligence/` summary (`299`), events (`312`), incidents
  (`330`), incidents/{id} (`348`), settings (`387`). `client_views.py:780-849`: clients,
  clients/aps, clients/settings, clients/{mac}. Registration once per HA session
  (`topology_panel.py:575-584`, `_api_views()`).
- **No WebSocket commands** in the integration (grep `websocket`: no hits). None
  Services (`hass.services.async_register`: no hits).
- **Suggestion:** Subclass diagnostic routes as `_IntelView`
  `/api/openwrt_topology/intelligence/diagnostics/...` with the same tests; a
  “Try now” POST (active measurement on request) **admin only** and with rate limit.

### 1.10 Frontend and mount point

- `frontend/topology/src/components/Sidebar.tsx:16`: `SidebarTab` = topology, devices,
  clients, traffic, alerts, **diagnosis**, compare, wiring, settings; Entries `38-50`
  (German label, “diagnosis” only when NI is running, `showDiagnose`).
- `DiagnoseView.tsx` (835 lines, header `1-10`): NI tab with overview, incidents, timeline,
  WiFi, client stability, infrastructure, detail, settings; just reads
  `/api/openwrt_topology/intelligence/*`, updated with the snapshot (30 s), **none
  own timer**.
- API client `api.ts` (`fetchTopologyData` `1043`, Intel Fetch `1112`, `IntelApi` `1167`;
  `ping_ms` `77`, `684-687`).
- **Mount Point — DECIDED (Master, 2026-11-17):** There is none on `main`
  “Enterprise” menu. “Network Diagnostics” will be a **sub-tab of the new
  “Enterprise” menu container** that the enterprise core session creates (Section 6),
  **not** a sub-tab of `DiagnoseView`. German tab name: **“Network Diagnostics”**.
  This replaces the previous DECIDED point (“Network Check” in `DiagnoseView`). Until the
  Container is on `main`, Network Diagnostics has no UI mount point (backend only).

---

## 2. Per diagnostic area: (a) today · (b) HA measures itself · (c) router as a measuring point

General to (b): HA measures **from HA's network position**. One result shows the way
HA → destination, not the route router → destination. HA core brings `aiodns` (**verified** locally:
`homeassistant` 2026.2.3 requires `aiodns==4.0.0`, 2026.11.2 `aiodns==4.0.4`), so are
DNS queries to a selected server possible without new requirements. ICMP from HA:
**not proven** (Reason: affects HA, not the routers; the live exam ran on 2026-11-18
only on routers. Unprivileged ICMP sockets depend on the HA installation type;
`icmplib` is not a core dependency). TCP Connect is possible everywhere.

Regarding (c): Details, ACLs and sources in Section 5, live findings in 5.8. Everything in (c) is
OFF by default. **Follow-up from 5.8:** The routers are not the same — ap6 has neither
dnsmasq nor odhcpd nor usteer are running, ap5/ap6 have no `curl`, the `dnsmasq
metrics` keys depend on dnsmasq version. (c) is therefore always on **per device**
tied to a capability.

### 2.1 Reachability chain

| limb | (a) today | (b) HA measures itself - substantiated / not substantiated | (c) Router as measuring point |
|---|---|---|---|
| Router management (ubus) | Poll success, `consecutive_failures`, `last_seen`, `error_type` (`coordinator.py:298-430`); Tracker + `router_unreachable`/`lan_unreachable` (`net_engine.py:987-1093`); binary `connectivity` (`binary_sensor.py:65`) | Duration per ubus call (missing: `_raw_call` does not measure, `api.py:5324-5435`). Proven: rpcd/uhttpd responds and how quickly. Not documented: packet loss, cause (CPU vs. network) | omitted (the router does not measure itself) |
| Router interface (LAN/WAN up) | `network.interface dump` per poll (`api.py:1948`, `4230`), `network.device status` (`api.py:4211`), port counter | — (HA only sees interfaces via the router) | same data; no more needed |
| Gateway (next hop of the WAN) | only `default_route` bool (`api.py:2068-2075`); `nexthop` present in the dump, but discarded (field **occupied on 2026-11-18 on gateway, ap2, ap5, ap6**; exactly one route with `nexthop` on the APs, two on the gateway — content not checked) | HA usually cannot reach the upstream gateway of the gateway (different network, NAT). Occupies nothing over the WAN route | Ping of the next hop from the **gateway**: needs `file exec` (section 5). Occupied: L3 to the provider router |
| Internal destinations (AP → Gateway, Gateway → AP) | Topology edges LLDP/ARP+FDB (`net_rules.py:4903-5016`), port status | TCP-Connect HA → Router management port already implicit in the poll. Occupied: HA ↔ router. Not occupied: AP ↔ Gateway direct | Ping from AP to gateway: needs exec. Occupied: Backhaul route |
| External IP | HA-TCP sample 8.8.8.8:53 per coordinator (`coordinator.py:769-787`) → `ping_ms` | A central probe is sufficient (not per router). Proven: HA has internet. Does not prove: Gateway has Internet (HA can, for example, go via a different route; assumption: usually the same route) | Ping from gateway to reference targets: exec. Occupied: Internet from the perspective of the gateway |
| DNS | only log line events (Section 2.2) | `aiodns` to router resolver. Busy: dnsmasq of the router responds HA. **Only where dnsmasq is running** (2026-11-18: gateway, ap2, ap5; not ap6) | `nslookup` on the router: exec (binary present on all four) |
| HTTP | — | HTTP-GET HA → Reference URL via `async_get_clientsession`. Occupied: HA internet including TLS. Does not occupy: router view | `wget`/`uclient-fetch` (present on all four; `curl` only gateway, ap2) on the router: exec; **not** suggested (load, abuse area) |

### 2.2 DNS

| part | (a) today | (b) HA measures itself | (c) Router as measuring point |
|---|---|---|---|
| Resolver service running | `service list` (dnsmasq in `DEFAULT_SERVICES`, `const.py:561`; detector services in `detect_infrastructure`) | — | even. **2026-11-18:** dnsmasq as service and ubus object on gateway, ap2, ap5; package installed on ap6, but neither service nor ubus object (ap6 runs as a relay with `relayd`) → “dnsmasq is missing” is the normal state on ap6, no error |
| Resolver responds | Log lines `dns.query_limit`/`no_servers`/`send_failed` (`log_parser.py:94-96`), only events, hypothesis 0.5 (`net_rules.py:1749-1775`), no incident rule | A query via `aiodns` directly to the LAN resolver of each router, 1×/5–15 min. Occupied: dnsmasq answers HA, reachable upstream (for non-cache names). Not documented: what clients see on the AP when they use a different resolver | `nslookup <name> 127.0.0.1` (exec). Occupied: local resolver from router perspective |
| Upstream server | `dns-server` present in the dump, discarded (key **occupied on 2026-11-18** on all four; whether filled: not occupied, only keys counted) | Query HA → Upstream direct: only occupies HA path | — |
| Statistics | — | — | `dnsmasq metrics` (ubus, without exec): redirects, unanswered, cache. ACL is missing from the project; Key **assigned on 2026-11-18 on gateway, ap2, ap5** (list in 5.8; key set depends on dnsmasq version); not available on ap6 |
| Reverse DNS | — | — | `network.rrdns lookup`: PTR only, any server → SSRF relevant, **do not use**. **2026-11-18:** Object present on all four routers (`rpcd-mod-rrdns` installed everywhere) |

### 2.3 DHCP

| part | (a) today | (b) HA measures itself | (c) Router as measuring point |
|---|---|---|---|
| service | `service list` dnsmasq/odhcpd (`net_rules.py:192`), pools skipped when dnsmasq stopped (`coordinator.py:978`) | — | equal |
| Leases | `get_dhcp_leases` (`api.py:3825`, file, fallback luci-rpc `3868`) | — | odhcpd `dhcp ipv6leases` (ubus, without exec; ACL missing). **`ipv4leases` refuted on 2026-11-18 on gateway, ap2, ap5:** `odhcpd-ipv6only` is installed, the object `dhcp` only has `ipv6leases`, `ipv6ra` and the **write call** `add_lease`; IPv4 leases remain with dnsmasq (file/luci-rpc as today). On ap6 no `dhcp` object |
| Pool utilization | `dhcp_health.pool_usage`, `detect_dhcp` (`net_rules.py:2988`), Thresholds 90/85 (`net_rules.py:130-232`), `DhcpPool` Sensor (`sensor.py:1485`) | — | — |
| Conflicts | only `DHCPDECLINE` log lines | HA does not see duplicates (no L2 access to all segments). Double IP with two MACs in `arp_table`/Leases via the fleet is **already in the data today**, but not evaluated | `arp-scan` needs exec + package; **not** suggested |
| DHCPv6/RA | not read; `parse_dhcp_config` IPv4 only (`dhcp_health.py`) | — | odhcpd `dhcp ipv6ra` (ubus, without exec, ACL missing; method **used on 2026-11-18 on gateway, ap2, ap5**, not ap6); `luci-rpc getDUIDHints` also available. `uci get dhcp` (`api.py:3944`) probably already provides ra/dhcpv6 options today (**not proven** — reason: the live test only filtered `uci show dhcp` for log options) |
| Answer sample | — | DHCP discover from HA: needs raw socket, disrupts leases → **not** suggested | `dnsmasq metrics` DHCP counter (`dhcp_discover`, `dhcp_offer`, `dhcp_request`, `dhcp_ack`, `dhcp_nak`, `dhcp_decline`, `noanswer` …, 5.8). Only makes sense on the DHCP server: on ap2/ap5 all DHCP counters are 0 (dnsmasq there only as a resolver) |

### 2.4 VLAN & Routing

| part | (a) today | (b) HA measures itself | (c) Router as measuring point |
|---|---|---|---|
| VLAN occupancy | `get_port_vlan_map` (`api.py:4392`), `trunk_port_map`, `vlans_stale` | — | equal |
| Interfaces/Subnets | first IPv4 + prefix per interface (`api.py:4230-4297`) | Accessibility HA → Router IP per subnet: only occupies routing from HA | — |
| Routing table | not read; Routes per interface in the dump (discarded) | — | `network.interface dump` `route` per interface (without exec, already allowed). Complete table (`ip route`) only via exec/SSH |
| Firewall/Zones | not read | — | `uci get firewall` (existing `uci get` right; content is configuration, belongs more to Configuration Manager, Section 6) |
| Inter-VLAN reachability | — | only from HAs VLAN | Ping from source interface (`ping -I`): exec, phase C |

### 2.5 WAN quality

| part | (a) today | (b) HA measures itself | (c) Router as measuring point |
|---|---|---|---|
| Reconnects | `wan.up`/`wan.reconnect` → `wan_unstable` 3 each 3600 s (`net_rules.py:2801-2896`, thresholds `130-232`), `WanStability` entity | — | — |
| Down | `wan_down` (Root, Rank 3) | — | — |
| Gateway change | **missing**; `nexthop` discarded in dump | — | Evaluation `route[].nexthop` from existing dump (no new call). There are `wan` and `wan6` on the gateway, no `wan` interface on the APs; their default route is attached to a LAN interface (one route each with `target`/`nexthop`, 2026-11-18) → on APs, `nexthop` shows the **LAN gateway**, not the WAN route |
| Public IP change | `wan.ip_changed` from WAN-IPv4 (`_wan_ip` `net_rules.py:2956`); for CGNAT/Kascade this is the private WAN IP; DDNS-`ip` (`api.py:5731`) as second source, not evaluated | HTTP “what is my IP” service from HA: external dependency, data protection → **not** suggested; DDNS file is sufficient where available | — |
| IPv4/IPv6 | IPv4 only; IPv6-only WAN skipped (`net_rules.py:2793`) | IPv6 accessibility HA → external: only occupies HA | `ipv6-address`/`ipv6-prefix`/`ipv6-prefix-assignment`/`delegation` in the dump (key **occupied on 2026-11-18** on all four; contents not checked), `wan6` interface and ubus object `odhcp6c.wan` only on gateway |
| Failover | `wan.failover` | — | mwan3 status: not investigated |

### 2.6 Latency and loss

| part | (a) today | (b) HA measures itself | (c) Router as measuring point |
|---|---|---|---|
| HA → Router | implicit poll duration, not saved | ubus duration per poll (time stamp at `_raw_call`) **without a new call**; TCP Connect on management port 1×/min. Occupied: Response time including rpcd load. Does not prove: pure network latency | — |
| HA → external | `ping_ms` (TCP 8.8.8.8:53, single value, no loss) | a central sample with 3 trials → loss + median | — |
| Router → Gateway/external | — | — | `ping -c 3 -W 1` (exec), standard OFF, max. 1×/5 min, only gateway or selected APs |
| path | — | — | `traceroute` needs root/raw socket; only on request, never periodically |

---

## 3. Matrix per measuring point

Columns: **today** = present on `main`; **new ubus** = new read-only ubus call or
new ACL law necessary; **exec** = router-side `file exec`/SSH required; **Default**.
“Dump” = existing `network.interface dump`, only new evaluation.
**[2026-11-18]** = changed according to the live findings (5.8); Justification in 5.9.

### 3.1 Measuring point HA

| Test type | today | new ubus | exec | Default |
|---|---|---|---|---|
| Router management accessible (Poll) | yes | no | no | on (exists) |
| ubus response time per router | no | no | no | on (time measurement only) |
| TCP-Connect management port | no | no | no | from (duplicate for poll; only on request) |
| HA → external (TCP) | yes, per coordinator | no | no | on, **central 1×**, not per router |
| HA → external (HTTP 204) | no | no | no | from |
| DNS to Router Resolver (`aiodns`) | no | no | no | off, selectable per router; Interval ≥ 5 min. **[2026-11-18]** only available for routers with running dnsmasq (gateway, ap2, ap5; not ap6) |
| DNS to external resolver | no | no | no | from |
| ICMP HA → Router | no | no | no | off (not proven whether ICMP from HA is possible; on the HA side, not part of the router test) |

### 3.2 Gateway router measurement point

| Test type | today | new ubus | exec | Default |
|---|---|---|---|---|
| WAN up/down, reconnects | yes | no | no | on (exists) |
| WAN-IPv4 change | yes | no | no | on (exists) |
| Gateway (nexthop) change | no | no (dump) | no | to |
| WAN DNS server change | no | no (dump) | no | to |
| IPv6 WAN Status/Prefix | no | no (dump) | no | to |
| Public IP from DDNS | partially (display only) | no | no | where DDNS exists |
| DHCP pool utilization | yes | no | no | on (exists) |
| DHCP conflict from ARP/Leases | no (DECLINE only) | no | no | on (evaluation of existing data) |
| DHCPv6/RA configuration | no | no (`uci get dhcp` exists) | no | to |
| odhcpd Leases v6, RA **[2026-11-18]** | no | yes (`dhcp` `ipv6leases`/`ipv6ra`; **no** `ipv4leases` at `odhcpd-ipv6only`; `add_lease` is a write call and is not released) | no | off, Capability |
| dnsmasq counter **[2026-11-18]** | no | yes (`dnsmasq metrics`; key set per dnsmasq version, gateway 2.93) | no | off, Capability |
| Ping Nexthop / Reference Target **[2026-11-18]** | no | yes (ACL `file` exec with argument pattern) — **ineffective as a limit** as long as the login via `read '*'` also receives LuCI groups and one of them releases the bare path (5.9 K1) | yes | off, capability, ≥ 5 min |
| nslookup local | no | yes (ACL; same restriction) | yes | off, Capability |
| traceroute | no | yes (ACL; same restriction) | yes | off, only on request |

### 3.3 AP router measurement point

| Test type | today | new ubus | exec | Default |
|---|---|---|---|---|
| Uplink/Port Status, LLDP | yes | no | no | on (exists) |
| Interface/default route | yes (bool) | no | no | on (exists) |
| LAN gateway of the AP (nexthop of the default route) **[2026-11-18]** | no | no (dump; one route for each AP with `nexthop`) | no | to |
| Ping AP → Gateway | no | yes (ACL; restriction as 3.2) | yes | off, capability, ≥ 5 min; **[2026-11-18]** on ap6 (≈ 55 MB RAM, ≈ 12 MB available) additional memory threshold |
| nslookup AP → Gateway Resolver | no | yes (ACL) | yes | off, Capability |
| dnsmasq counter on AP **[2026-11-18]** | no | yes (`dnsmasq metrics`) | no | out of; only ap2/ap5 (ap6 without dnsmasq); DHCP counter there 0, only DNS part meaningful |
| odhcpd on AP **[2026-11-18]** | no | — | no | out of; odhcpd (`odhcpd-ipv6only`, object `dhcp`) is running on ap2/ap5, whether it serves RA/DHCPv6 there: not used (content not read); not available on ap6 |
| DNS server configuration AP | no | no (dump) | no | to |

---

## 4. Gaps and duplicates to avoid

**Duplicates (do not rebuild):**

1. Router reachability: Poll, Tracker, `router_unreachable`, `lan_unreachable`,
   `connectivity` sensor. An additional “router ping” from HA brings the same thing with more load.
2. WAN down/reconnect/IP change: `detect_wan` + `wan_down`/`wan_unstable`/`wan_ip_changed`.
3. DHCP pool utilization: `detect_dhcp` + `DhcpPool` sensor.
4. HA Internet sample: already exists (`coordinator.py:769-787`) — twice per router.
   **DECISED (Master, 2026-11-17, corrected):** only **after merging Enterprise
   Centralize Core in `main`** (a measurement for the fleet; builds existing methods in
   `coordinator.py` um), honestly label it as “HA → Internet” in the backend field and panel; that
   existing field `ping_ms` (`const.py:463` `KEY_PING_MS`, `coordinator.py:378`, panel
   `topology_mesh.py:1834`) must not disappear, an entity ID must not change
   (today there is no entity for it, 1.7); any change in meaning or name comes into the
   CHANGELOG. Until then unchanged.
5. Second `network.interface dump` per poll (`api.py:1948` ff. and `api.py:4230-4297`):
   **DECISED (Master, 2026-11-17, corrected):** fold, but only **after
   Merge Enterprise Core into `main`** as a separate, clearly defined commit with test
   Dump per poll, all existing fields unchanged” (builds existing methods in `api.py`
   around); not now because multiple sessions change `api.py`.
6. Capability check: `check_capabilities` (`api.py:1563-1625`) exists, but only runs in
   Config flow; `_acl_blocked` remembers denied calls at runtime. A new one
   Capability recognition should build on this or wait for enterprise core recognition
   (Section 6), do not build a third.
7. Persistence: Adopt store pattern from NI/CS (delay save 300 s, size cap with
   `prepare_save_json`, flush at last unload), no own write timer.

**Gaps (really new):**

- Gateway (nexthop) change, WAN DNS server change, IPv6 WAN — data available.
- DNS functionality check (today only log lines without incident rule).
- DHCP conflict from existing ARP/Lease data; DHCPv6/RA.
- Latency/loss time series with loss instead of single value.
- Router-side measurements (only with ACL extension, phase C).

**Correlation rules for new incident types** — **DECIDED (Master, 2026-11-17):**
Diagnostics first provides events and score input; own incident types only for
**Gateway change** and **DNS server change**, each with explicit link rules and tests,
that they do not swallow anything foreign and are not swallowed. The existing one
Correlation behavior (Section 4.1) is **not** changed. Notes on the code for this:

- Without an entry in `DEFAULT_SETTINGS`, the machine ignores new types (`net_rules.py:679-722`).
- With entry, every new incident becomes a child in the `lan_unreachable` window
  (`net_rules.py:5186-5187`) — existing behavior, remains (4.1, V1).
- `wan_down` only takes `_WAN_CHILDREN` (`net_rules.py:4769`,
  `5190-5193`). A new type only becomes a child of `wan_down` if it has a new one of its own
  Link rule that explicitly says; existing rules remain unchanged.
- Router roots access `scope_key` via `_concerns` (`net_rules.py:5143-5150`).
  Router prefix. Diagnostic incidents with scope “HA” (e.g. “HA → Internet”) need one
  own scope without a router prefix, otherwise they will become children in the event of a router failure.
- Results of HA measurements must **never** generate router incidents that are caused by HA
  lies (same idea as `lan_unreachable`).

### 4.1 What the existing correlation could obscure today

Just facts from the code (as of `0dc20cd`, reread for this section). **None
Suggested change** — the behavior remains (DECISED, Master). Common mechanics:

- **Link:** `correlate` (`net_rules.py:834-931`) only checks incidents without `parent_id`,
  whose episode start (`_link_time` = `reopened_at` or `first_seen`, `5070-5072`) in the
  Span of a root lies. Range `_root_span` (`5047-5053`): `first_seen − vorher` to
  end `+ nachher`; End = `resolved_at` (or now) for level roots
  (`_LEVEL_ROOTS` `4764-4766`: `lan_unreachable`, `router_unreachable`, `wan_down`,
  `lan_uplink_down`), otherwise `last_seen`. Window `_ROOT_WINDOWS` (`4754-4763`). With several
  Roots gains `lan_unreachable`, then confirmed, then more specific (documentation `846-848`).
- **Silent duration of a child incident** (`suppressed_child`, `5482-5507`): silent as long as the
  root is open; after its dissolution until `resolved_at + nachher`. After that, all that matters is
  if it has **own evidence after this point in time** (`inc.last_seen > window_end`,
  `5506-5507`); otherwise it remains silent until it self-dissolves or until released:
  `_release_children` (`933-944`) deletes `parent_id` of a **still open** child if the
  Root is resolved longer than `nachher + CHILD_RELEASE_AFTER` (3600 s, `4815`).
  (`_root_expired` `5075-5079`). Root with `router_removed`: silent until this release
  (`5504-5505`). **Highest silent duration without own new evidence: root duration + after +
  3600 s.**
- **Bus and Score:** `_announce` (`net_engine.py:1817-1883`) skips mute children
  (`1865`); a child that is resolved **while** silent will not fire `opened`
  `resolved` (documentation `1828-1831`). If it becomes a candidate again, the settlement period only begins then
  (Comment `1868`, test `1869-1874`, at least 90 s, `const.py:596-605`). Score and entities count over
  `counted_incidents` (`net_rules.py:5660`) with the same rule.
- **Events:** linked events only get `parent_id` (`correlate` `908-930`);
  `EventRing.set_parents` (`net_events.py:614-629`) only sets it if no one is there yet,
  and there is **no** release for events (no counterpart to `_release_children` in
  `net_events.py`/`net_engine.py`, grep `parent_id=None`: no hits). The score area
  depends on incident types (`_AREA_PREFIX` `5440-5447`), not on events. Whether the timeline in
  Panel hides linked events or only groups them: **not used** (frontend not
  checked).

| # | case | Code | Condition | How long concealed |
|---|---|---|---|---|
| V1 | Any independent incident in a `lan_unreachable` window (e.g. real `wan_down`, CPU, router port flap that started in the 120 s before) becomes confirmed child | `net_rules.py:5186-5187`; Rank `ROOT_TIERS` `4727-4738` (each type has rank > 1) | Tracker: all loaded routers (at least 2) gone at the same time (`fleet.py:228`); Episode start in `[first_seen − 120 s, resolved_at]` (`_ROOT_WINDOWS` `4755`, after 0) | as long as `lan_unreachable` open; can then be counted again immediately **if** new evidence comes after `resolved_at`; otherwise until self-dissolution or `resolved_at + 3600 s`. If it dissolves beforehand: never on the bus |
| V2 | Every event (every category, every router) in this window becomes a child of `lan_unreachable` | `net_rules.py:5287-5288` | like V1, timestamp of the event in the range | permanently (`parent_id` remains, no release for events) |
| V3 | Real DNS error on the resolver of an **AP** during a short, independent `wan_down` on the gateway: the AP's DNS events become children of `wan_down` | `_event_link` `net_rules.py:5312-5318` (`Category.DNS` without router condition) | `wan_down` only on the gateway (`detect_wan` `2801-2896`); Event timestamp in `[first_seen − 60 s, resolved_at + 120 s]` (`4758`) | permanently linked (events). There is no DNS **incident** today (no type with prefix `dns_` in `DEFAULT_SETTINGS` `130-232`; `dns_resolution` is just a cause hypothesis, `1749-1775`), so no bus event in both cases; the assignment | is hidden
| V4 | Real change of WAN IP or real WAN instability of the same router around a short `wan_down` becomes child | `net_rules.py:5190-5192`, `_WAN_CHILDREN` `4769` | same router (`scope_key`), episode start in `[first_seen − 60 s, resolved_at + 120 s]` | mechanics above; afterwards 120 s |
| V5 | Real own problem of a router (CPU, RAM, service, port) shortly after a reboot is confirmed child of `system_reboot` | `_router_link` `net_rules.py:5263-5268`, `_concerns` `5143-5150` | Incident affects the router (`scope_key` = router or `Router:` prefix, or client on it); Episode start from `first_seen` to `last_seen + 180 s` (event root, `4757`); before `first_seen` only `wifi_*` and client incidents | Mechanics above, after 180 s. When a `system_reboot` root is resolved: **not documented** (not read) |
| V6 | Same with `router_unreachable`, plus incidents from routers behind it that are also gone (observed path → confirmed, otherwise hypothesis) | `net_rules.py:5263-5277`, `_behind_down` | Level root, span `[first_seen − 120 s, resolved_at + 180 s]` (`4756`) | Mechanics above, after 180 s |
| V7 | At gateway failure: real `wifi_no_ip` / `wifi_dhcp_after_connect` on **any** APs become children (hypothesis) | `net_rules.py:5278-5279`, `_GATEWAY_CHILDREN` `4768` | Root `router_unreachable`/`system_reboot` of a gateway (`topology.gateways`) | mechanics above; Confidence capped at 0.6 (`1585-1586`) |
| V8 | Router events from WLAN/LAN of the affected routers and routers behind them become children of a router root; DHCP events on the gateway only as a hypothesis | `net_rules.py:5289-5310` | event in the span; own LAN events from before the failure excluded (`5290-5295`) | permanent (events) |
| V9 | Incidents of the router behind a failed uplink | `net_rules.py:5201-5207` | `lan_uplink_down`, router in `view.behind`; confirmed only with observed origin and path | Mechanics above, after 60 s (`4760`) |
| V10 | Client incidents on a router during `wifi_mass_disconnect` (hypothesis) | `net_rules.py:5210-5212` | Client scope, router in `child.routers`; Span ± 30 s (`4762`) | Mechanics above, after 30 s |
| V11 | A short real problem that begins and ends entirely within a root span | `net_engine.py:1828-1831`, `1865` | every child from V1, V4–V7, V9, V10 | never on the HA bus; only in the incident history with `parent_id` |

**Not documented** for this section (the live exam 2026-11-18 only affected routers and
doesn't change anything): how often these cases occur in the real fleet (reason: it needs it
Incident history from HA, HA not read); whether the panel hides linked events
(Reason: Frontend not checked); when `system_reboot` will be dissolved and
`_port_flap_link` (`net_rules.py:5209`) / `_behind_down` in detail (reason: code not yet
read, pure reading work in the repo).

---

## 5. Router as a measuring point - external findings (to be filled; status: research incorporated)

> Source: Sister session research note `net-diagnostics-openwrt-messwege.md`
> (2026-11-17, public sources only, **nothing tested on real routers**). Content as
> Data taken over; The router commands listed there were **not** executed.
> Open live exams only with user approval via the master.

### 5.1 Measuring paths

- **No ubus object for ping, forward DNS or traceroute.** netifd does not provide one
  Sample Method (https://raw.githubusercontent.com/openwrt/netifd/master/ubus.c); rpcd plugin
  `luci` has none. `luci-rpc` has **occupied on 2026-11-18 on gateway, ap2, ap5, ap6** exactly
  six methods: `getNetworkDevices`, `getWirelessDevices`, `getHostHints`,
  `getDUIDHints`, `getBoardJSON`, `getDHCPLeases` (parameter `family`) — none of them
  measures. In `ubus list` there is no measurement object on any of the four routers. Only way:
  `file exec` or SSH.
- **LuCI Network → Diagnostics** uses `fs.exec_direct` = ubus `file exec`
  ping `-4 -c 5 -W 1 <addr>` / `-6 -c 5 <addr>`, traceroute `-4 -q 1 -w 1 -n -m 20 <addr>`,
  `nslookup <addr>`
  (https://raw.githubusercontent.com/openwrt/luci/master/modules/luci-mod-network/htdocs/luci-static/resources/view/network/diagnostics.js).
  ACL group `luci-mod-network-diagnostics` exposes the **bare** path
  (`/bin/ping`, `/usr/bin/ping`, `/bin/traceroute`, `/usr/bin/traceroute`, `/usr/bin/nslookup`
  each `exec`; ping6/traceroute6/arp-scan `exec`+`list`)
  (https://raw.githubusercontent.com/openwrt/luci/master/modules/luci-mod-network/root/usr/share/rpcd/acl.d/luci-mod-network.json).
- **Reverse DNS** `network.rrdns lookup` (package `rpcd-mod-rrdns`; parameters addrs, server,
  port, limit, timeout): only PTR, any server → SSRF relevant. **Do not use**
  (https://raw.githubusercontent.com/openwrt/luci/master/libs/rpcd-mod-rrdns/src/rrdns.c).
  **Occupied on 2026-11-18 on gateway, ap2, ap5, ap6:** Object `network.rrdns` with exactly
  `lookup` (`addrs`, `timeout`, `server`, `port`, `limit`) available, package
  `rpcd-mod-rrdns` installed everywhere. So the area already exists on everyone today
  routers; Whether the HA session is allowed to call it depends on the content of `luci-mod-status.json`
  (not read) → Point for the Security Center.

### 5.2 rpcd `file exec` and ACL patterns

Source: https://raw.githubusercontent.com/openwrt/rpcd/master/file.c (+ session.c,
include/rpcd/exec.h, main.c).

- Parameters `command`, `params` (strings only, max. 254), `env` (with session rejected).
- **Two-stage ACL check:** first the path alone (scope `file`, function `exec`); he fits,
  Arguments are **not** checked. Only otherwise will `"<pfad> <arg1> …"` (max. 1024 characters)
  checked by `fnmatch(FNM_NOESCAPE)`.
- **Sequence for the planned ACL (suggestion, not demonstrated live):** full command line patterns,
  **never** use the bare binary path, e.g. E.g. `"/bin/ping -c 3 -W 1 *": ["exec"]`. A `*` at the end
  allows further flags to pass through → the destination cannot be freely selected on the server side; HA just throws up
  Destinations from a fixed list (Nexthop from dump, gateway LAN IP, configured
  Reference targets), pattern if possible without `*` at flag positions.
- Output max. 256 KiB per stdout/stderr (overflow = error). Timeout default 120 s,
  `rpcd -t` 1–600 s, then SIGKILL. **Partially occupied on 2026-11-18 on gateway, ap2,
  ap5, ap6:** `/etc/config/rpcd` contains `option timeout 30`. Whether the init script has this value
  as `-t` and whether it determines the exec timeout: **not assigned** (reason:
  Init script and rpcd command line were not read; L3/L4 were not in
  test script). Planning until then: an exec call must remain well under 30 s.
- **Comparison with the repo (self-checked, verified):** `acl_provisioning.py:101` gives up
  ubus level `"file": ["read", "stat", "list", "exec"]` free — true. `acl_provisioning.py:123`
  `"service": ["list", "get_data"]` — true. `acl_provisioning.py:135`
  `"/etc/init.d/rpcd": ["exec"]` — true, but under **`write.file`**
  (`acl_provisioning.py:131-136`), not under `read.file`. Ping etc. would need new entries
  and thus `ACL_VERSION` 9 + Redeploy via `ensure_acl` (`acl_provisioning.py:148`).
  rpcd reboot (`_deploy_acl` `244`, `301-305`). This is a **router change** and that
  Product decision against wide `file exec` (ACL v8, rpcd reboots and memory leaks,
  `docs/plans/2026-10-28-ssh-polling-und-audit.md:123`) must be reweighed.
- **Assumption “naked exec path already allowed today” — as of 2026-11-18:** The project
  By default logs in as `root` (`const.py:12`).
  - **Occupied on 2026-11-18 on gateway, ap2, ap5, ap6:** The rpcd login has `root`
    `list read '*'` and `list write '*'`, so **every** installed ACL group gets.
    On all four is `luci-mod-network.json` in `/usr/share/rpcd/acl.d/` (everywhere
    same size), among other things `luci-base.json`, `luci-mod-status.json`,
    `luci-mod-system.json` and the project ACL `ha-openwrt-router.json` (same everywhere
    size). The tools `/bin/ping`, `/bin/ping6`, `/usr/bin/nslookup`,
    `/bin/traceroute`, `/bin/traceroute6` lie exactly under the paths on all four
    the LuCI diagnosis group releases naked according to upstream (5.1).
  - **Not documented:** whether the installed `luci-mod-network.json` group
    `luci-mod-network-diagnostics` with bare path contains (reason: the test has this
    Directory only listed, files not read - L12 was only in the test script
    `ls`); which user is actually configured in the HA entries (reason: HA
    was not read).
  - **Consequence (derived):** If the upstream file is delivered unchanged, has a
    HA session registered as `root` **already today** `exec` on the bare paths, without
    argument testing; an argument pattern in the project ACL then does not restrict anything. The
    Capability testing must therefore never conclude from “exec allows” that a project pattern
    takes effect (5.9 K1).

### 5.3 Required packages and binaries

- OpenWrt busybox standard: PING, PING6, NSLOOKUP, TRACEROUTE, TRACEROUTE6, FANCY_PING,
  NSLOOKUP_BIG = y
  (https://raw.githubusercontent.com/openwrt/openwrt/master/package/utils/busybox/Config-defaults.in).
  **Occupied on 2026-11-18 on gateway, ap2, ap5, ap6:** Package `busybox` 1.37.0 installed;
  `ping`, `ping6`, `nslookup`, `traceroute`, `traceroute6`, `wget`, `uclient-fetch`, `iw`,
  `iwinfo` available; `arping` is missing everywhere; `curl` only on gateway and ap2. **Not
  documented:** whether `ping`/`nslookup`/`traceroute` are busybox applets and whether `nslookup` are the
  large variant (reason: only `command -v`, no `ls -l`; the call `busybox` without
  Arguments were provided by “applet not found” instead of the applet list).
- busybox ping: summary sent/received, loss in whole percent,
  `round-trip min/avg/max` only with ≥ 1 answer. busybox nslookup (large): differs
  NXDOMAIN, SERVFAIL, “No answer”, timeout; Response time only with `-debug`; Standard 2 reps,
  5s; `-timeout=`, `-retry=`, `-type=`. traceroute needs root.
- `bind-dig`, `mtr`, `iputils-ping`, `drill` not in the standard scope → not required.
  DECIDED: do not suggest additional packages - only busybox tools, because package installation is one
  Router change is and OpenWrt 25.12 uses `apk` instead of `opkg` (two ways to maintain).

### 5.4 Reading ubus data without exec (candidates)

| Object/Method | Content | Project ACL Today (`acl_provisioning.py:100-129`) |
|---|---|---|
| `network.interface dump` / `.<if> status` | `route` (with `target`, `nexthop`, `source`, `mask`, `metric`), `dns-server`, `dns-search`, `dns_metric`, `ipv4-address`, `ipv6-address`, `ipv6-prefix`, `ipv6-prefix-assignment`, `delegation`, `neighbors`, `inactive`, `data` — key **occupied on 2026-11-18 on all four** (only frequency counted). Derived from the frequency: The address, route and DNS keys occur **twice** per interface (once at the top, once in `inactive`) → a parser must read the top level, not `inactive` | **allowed** (`105-107`) |
| `network.device status` | Devices, Carriers, Statistics | **allowed** (`104`) |
| odhcpd `dhcp` (https://raw.githubusercontent.com/openwrt/odhcpd/master/src/ubus.c) | **Live 2026-11-18 (gateway, ap2, ap5, package `odhcpd-ipv6only`):** `ipv6leases`, `ipv6ra`, `add_lease` (**writing**). `ipv4leases` **refuted** (method missing, call returns nothing). ap6: no object | **missing**; only release `ipv6leases`/`ipv6ra`, never `add_lease` |
| `dnsmasq metrics` | **Live 2026-11-18:** Key in 5.8; 26 keys with dnsmasq 2.91 (ap2), 30 with 2.93 (gateway, ap5); ap6 without object. In addition, wherever dnsmasq runs, there is an object `dnsmasq.dns` (methods not listed) | **missing** |
| `service list` | ongoing services | **allowed** (`123`). **2026-11-18:** dnsmasq and odhcpd do not appear on gateway, ap2, ap5, on ap6. Whether the `running` identifier is correct for each instance: **not proven** (reason: only service names were output) |
| `uci get dhcp` | Pools, ra/dhcpv6 options | ubus `uci get` **allowed** (`121`); Read permission for `root` occupied via `read '*'` (5.2). The code already uses it (`api.py:3944`). Whether ra/dhcpv6 options are included: not used (only filtered by log options) |

### 5.5 Load on the router

- No published figures (target platform according to research MT7981; corrected in
  next point). Research estimate: Ping with
  3-5 packages and nslookup negligible; `file exec` a fork/exec, a few ms;
  SSH setup is the most expensive (key exchange, probably a few hundred ms). **Must be measured
  ** As of 2026-11-18: **not documented (active test, own approval required)** — the
  Live testing deliberately has neither ping nor nslookup nor a time measurement of the SSH setup
  executed (L14–L16 open).
- **Occupied on 2026-11-18:** The fleet is not just MT7981. gateway and ap2 are Cudy
  WR3000 v1, ap5 is an AVM FRITZ!Repeater 3000, ap6 is an AVM FRITZ!WLAN Repeater 1750E
  with around 55 MB of RAM, of which around 12 MB was available at the time of testing. Everyone is for ap6
  additional process (even a short fork/exec) more relevant than the others; one
  Memory threshold as a prerequisite for active tests is mandatory there (5.9).
- **Budget suggestion:** per router a maximum of 1 active test per 5 min, max. 3 packets, `-W 1`,
  only via ubus (no SSH for periodic tests), not with throttled coordinator
  (CPU > 100%, `coordinator.py:1244-1270`) and not in SSH fallback.

### 5.6 Reference targets

- mwan3 example `track_ip`: 1.0.0.1, 1.1.1.1, 208.67.222.222, 208.67.220.220 (+ IPv6)
  (https://raw.githubusercontent.com/openwrt/packages/master/net/mwan3/files/etc/config/mwan3);
  public resolvers Google, Quad9, Cloudflare; HTTP-204: `connectivitycheck.gstatic.com/generate_204`;
  NetworkManager check interval default 300 s. Terms of use: no limitation
  found, but no permission either - **not proven** (reason: research question about
  Third-party services, cannot be clarified by checking the router; the live exam has 2026-11-18
  contributed nothing).
- DECIDED: Reference targets are settings with an empty standard list except the next hop from the
  Dump - no permanently installed third-party destinations without the user's consent (data protection, ToS
  unclear). The existing 8.8.8.8 sample is exempt; is their future
  decided (Section 4 Point 4, Section 9 F2).

### 5.7 Open live exams (only with user approval via the master)

Taken from research and described for each command; in this session **none of that
executed**. wildcards in angle brackets; real addresses and names do not belong
this document. All commands run in an SSH session on **a** router; the
SSH login itself creates a login entry in the system log (dropbear), nothing else.

**As of 2026-11-18:** The user has released the read-only exams; the master has
Executed them via SSH on gateway, ap2, ap5 and ap6 (own check script, no ping, no
nslookup, no traceroute, no ACL probe). This session only has the results files
read, didn't touch any router. Coverage per point:

| # | As of 2026-11-18 |
|---|---|
| L1 | **not executed** — only `command -v` per tool (path occupied), no `ls -l`; Applet question open |
| L2 | **executed** (`apk list -I`, filtered) on all four |
| L3 | **not executed** (not in the check script) |
| L4 | **not executed** (not in the check script) |
| L5 | **executed** on all four |
| L6 | **executed** for `luci-rpc`, `network.rrdns`, `dnsmasq`, `dhcp` (additionally `iwinfo`, `usteer`); `dnsmasq.dns` not listed |
| L7 | **executed** (one call each); Whether reading resets counters: **not confirmed** (reason: only one call per router, no before/after) |
| L8 | **partial:** `ipv4leases` called (empty output, method missing); `ipv6leases`/`ipv6ra` only as a signature (L6), not called |
| L9 | **executed**, only key frequency counted, no values ​​|
| L10 | **partial:** `service list` without filter, only service name output, no `running` identifier |
| L11 | **partial:** `uci show dhcp` only filtered by log options |
| L12 | **partially:** Directory `acl.d` listed (names, sizes), contents not read |
| L13 | **executed**, password masked |
| L14-L16 | **not carried out** — active tests, own release required |
| W1 | **not executed** — changes the ACL, own release required |

Results: 5.8; Conclusions: 5.9.

#### 5.7 (a) Read-only commands — do not change configuration

| # | command | What he reads | Changes to the router |
|---|---|---|---|
| L1 | `ls -l /bin/ping /bin/ping6 /usr/bin/nslookup /usr/bin/traceroute /bin/busybox` | File attributes and symlink targets (whether the tools are busybox applets) | no; only reads directory entries |
| L2 | `apk info -e <paketname>` (OpenWrt 25.12) or `opkg list-installed` (older versions) | whether a package is installed (e.g. `rpcd-mod-rrdns`, `odhcpd`, `dnsmasq` variant) | no; only reads the packages database, does not install anything |
| L3 | `ps w \| grep '[r]pcd'` | Command line of the running rpcd (whether `-t <timeout>` is set) | no; reads the process list |
| L4 | `cat /etc/init.d/rpcd` | whether the init script sets `-t` | no; reads a file |
| L5 | `ubus list` | Names of all ubus objects (are there `dnsmasq`, `dhcp`, `network.rrdns`, `luci-rpc`?) | no; does not call any method |
| L6 | `ubus -v list network.rrdns`, `ubus -v list dnsmasq`, `ubus -v list dhcp`, `ubus -v list luci-rpc` | Methods and parameters of these objects | no; only lists signatures, does not call any method |
| L7 | `ubus call dnsmasq metrics` | DNS/DHCP counters from dnsmasq (keynames) | no configuration change; Whether reading resets counters: **not used** (see status table above for reason) |
| L8 | `ubus call dhcp ipv4leases`, `ubus call dhcp ipv6leases`, `ubus call dhcp ipv6ra` | odhcpd leases v4/v6 and RA status | no; Read calls from odhcpd. Output contains MACs/IPs/hostnames → do not copy to documents |
| L9 | `ubus call network.interface dump` | Interfaces incl. `route`/`nexthop`, `dns-server`, IPv6 fields | no; the same call that the integration makes every minute anyway. Output contains addresses → only note field names |
| L10 | `ubus call service list '{"name":"dnsmasq"}'` (also `odhcpd`) | whether procd reports the service as running | no; Reading call |
| L11 | `uci show dhcp` | DHCP configuration including ra/dhcpv6 options | no; reads the configuration, no `uci set`/`commit` |
| L12 | `cat /usr/share/rpcd/acl.d/*.json` | all installed rpcd ACL groups (is there `luci-mod-network-diagnostics` with naked `/bin/ping`?) | no; reads files |
| L13 | `cat /etc/config/rpcd` | which ACL groups the login `root` gets | no; reads a file. **Contains password references/hashes** → Do not copy output, only note `read`/`write` lines |
| L14 | `time ping -c 3 -W 1 <Gateway-LAN-Adresse>` (on an AP) | Response time, loss and runtime/CPU cost of a ping | **no configuration change**; starts a process (≈ 3 s) and sends **3 ICMP echo packets to an internal destination** (the gateway on the LAN) |
| L15 | `time nslookup <Testname> 127.0.0.1` | Local resolver response type and runtime | **no configuration change**; starts a process and sends DNS requests to the **own local resolver** (127.0.0.1; Busybox asks A and AAAA depending on the variant, up to 2 repetitions in the event of a timeout). If the name is not in the cache, dnsmasq forwards the request to the **external upstream resolver** (few DNS packets outwards) |
| L16 | `time ssh <router-alias> true` (from Windows computer) | Duration of SSH setup | **no configuration change**; an SSH connection, briefly starts a shell on the router, login entry in the system log |

#### 5.7 (b) Only item that changes the router's rpcd ACL — own release

| # | step | Change | Way back |
|---|---|---|---|
| W1 | Test exec-ACL with argument pattern: create an **additional** test ACL file under `/usr/share/rpcd/acl.d/` with exactly one entry like `"/bin/ping -c 3 -W 1 *": ["exec"]`, restart rpcd (`/etc/init.d/rpcd restart`), then check a permitted and an unauthorized call via ubus `file exec` | **changes the router's ACL**; the rpcd restart ends **all** rpcd sessions (HA logs in again, LuCI users are logged out); the allowed test call sends 3 ICMP packets like L14 | Delete test file, restart rpcd again; the project ACL `ha-openwrt-router.json` remains unaffected. Back up L12 beforehand (backup of the ACL files), enter the command and return to the change log |

W1 is **not** covered by a release for (a). Whether W1 is even necessary depends on
L12/L13 from (Assumption 5.2: with naked `/bin/ping` from a LuCI group is a
argument pattern ineffective). **As of 2026-11-18:** L13 occupies `root` with `read '*'`; L12
is without file content, so it remains unclear whether W1 can show anything new at all (5.9 K1).

### 5.8 Live findings 2026-11-18 (read only, four routers)

Source: Master result files, read only. No addresses, MACs, hostnames, SSIDs,
Lease contents or meter readings taken over; Devices only as a roll with model and version.

**Devices**

| Device | Model | OpenWrt | rpcd | dnsmasq (package) | Role according to dump/services |
|---|---|---|---|---|---|
| gateway | Cudy WR3000 v1 | 25.12.1 | 2026.10.04 | 2.93 | `wan`, `wan6`, `wg0`, `odhcp6c.wan`; dnsmasq + odhcpd run as object |
| ap2 | Cudy WR3000 v1 | 25.12.1 | 2025.12.03 | 2.91 | Default route in the LAN; dnsmasq + odhcpd as object |
| ap5 | AVM FRITZ!Repeater 3000 | 12/25/6 | 2026.10.04 | 2.93 | Default route in the LAN; dnsmasq + odhcpd as object |
| ap6 | AVM FRITZ!WLAN Repeater 1750E | 25.12.2 | 2025.12.03 | 2.91 (installed, no object, not in `service list`) | Relay (`relayd` to `service list`); no `dnsmasq`, `dhcp`, `usteer`; approx. 55 MB RAM |

**Packages and tools (all four unless otherwise stated)**

| point | Finding |
|---|---|
| `busybox` | 1.37.0 everywhere |
| `rpcd-mod-file` (supplies `file exec`) | installed everywhere, same version as rpcd |
| `rpcd-mod-luci` | 20240305 everywhere |
| `rpcd-mod-rrdns` | 20170710 everywhere, object `network.rrdns` everywhere |
| `rpcd-mod-rpcsys` | gateway, ap5, ap6; **not** on ap2 (no significance for diagnosis, just deviation) |
| `odhcpd-ipv6only` | gateway, ap2, ap5 (ap6: object missing; package status not visible in filter) |
| `usteer` | gateway, ap2, ap5; not ap6 |
| `wpad` | gateway, ap2, ap5 `wpad-mesh-openssl`; ap6 `wpad-mbedtls` |
| `ping`, `ping6`, `nslookup`, `traceroute`, `traceroute6`, `wget`, `uclient-fetch`, `iw`, `iwinfo` | present everywhere, paths like in the LuCI-ACL (5.2) |
| `curl` | only gateway, ap2 |
| `arping` | nowhere |

**ubus signatures**

| Object | Methods | Where |
|---|---|---|
| `luci-rpc` | `getNetworkDevices`, `getWirelessDevices`, `getHostHints`, `getDUIDHints`, `getBoardJSON`, `getDHCPLeases` | all four |
| `network.rrdns` | `lookup` (`addrs`, `timeout`, `server`, `port`, `limit`) | all four |
| `dnsmasq` | only `metrics` | gateway, ap2, ap5 |
| `dnsmasq.dns` | not listed | gateway, ap2, ap5 |
| `dhcp` (odhcpd) | `ipv6leases`, `ipv6ra`, `add_lease` (`ip`, `mac`, `duid`, `hostid`, `leasetime`, `name`) — **no** `ipv4leases` | gateway, ap2, ap5 |
| Measuring object (Ping/DNS/Traceroute) | none | all four |

**`dnsmasq metrics` — Key (values not adopted)**

- dnsmasq 2.91 (ap2), 26 keys: `dns_cache_inserted`, `dns_cache_live_freed`,
  `dns_queries_forwarded`, `dns_auth_answered`, `dns_local_answered`, `dns_stale_answered`,
  `dns_unanswered`, `dnssec_max_crypto_use`, `dnssec_max_sig_fail`, `dnssec_max_work`,
  `bootp`, `pxe`, `dhcp_ack`, `dhcp_decline`, `dhcp_discover`, `dhcp_inform`, `dhcp_nak`,
  `dhcp_offer`, `dhcp_release`, `dhcp_request`, `noanswer`, `leases_allocated_4`,
  `leases_pruned_4`, `leases_allocated_6`, `leases_pruned_6`, `tcp_connections`.
- dnsmasq 2.93 (gateway, ap5), 30 keys: additionally `dhcp_leasequery`,
  `dhcp_lease_unassigned`, `dhcp_lease_actve` (spelled as delivered),
  `dhcp_lease_unknown`.
- On ap2 and ap5 all DHCP counters are at 0 (dnsmasq does not issue leases there);
  which counters increase there was not observed over time.

**rpcd configuration and ACL files**

- `/etc/config/rpcd` on all four: `option timeout 30`; Login `root` with
  `list read '*'` / `list write '*'`. There is also one on the gateway
  Package's own login with its own group (irrelevant for diagnosis).
- `/usr/share/rpcd/acl.d/` on all four: `ha-openwrt-router.json`, `luci-base.json`,
  `luci-mod-network.json`, `luci-mod-status.json`, `luci-mod-status-index.json`,
  `luci-mod-system.json`, `luci-app-firewall.json`, `luci-app-package-manager.json`,
  `unauthenticated.json`; Depending on the device, there are also files for usteer, DDNS, WireGuard and
  Attended Sysupgrade. Content not read.

**`network.interface dump` — Shape**

- Keys on all four: `route` with `target`, `mask`, `nexthop`, `source`, `metric`;
  `dns-server`, `dns-search`, `dns_metric`, `ipv4-address`, `ipv6-address`, `ipv6-prefix`,
  `ipv6-prefix-assignment`, `delegation`, `neighbors`, `l3_device`, `inactive`, `data`.
- `nexthop` (like `target`, `source`) occurs twice on the gateway and once on each AP
  (just counted). Derived: an AP has exactly one route with Nexthop; since `wan`/`wan6` there
  are missing, it is on the LAN interface. Over which interfaces the two routes of the
  gateway running: not used (reason: only frequencies, no assignment output).
- The address, route and DNS keys appear 14 times each on 7 interfaces on the gateway
  (once at the top and once in `inactive`); The same ratio applies to the APs.
- All counts are key frequencies, not values; whether `dns-server` is filled,
  does not emerge from this.

### 5.9 Conclusions for the design (derived, suggestion — not decided by the master)

- **K1 — Argument patterns are probably ineffective.** `root` gets every ACL group
  (occupied); `luci-mod-network.json` is everywhere (occupied); Upstream there is the
  bare tool paths free (5.1, not read on the devices). Consequence: The project ACL
  cannot make a `root` session tighter. An argument pattern only works for one
  own, non-`root` login without LuCI groups. Before any ACL work (W1), first use L12
  Repeat file contents. For F3 this means: the boundary must be in HA (fixed
  Target list, fixed arguments, `diag_targets.py`), not in the router.
- **K2 — Capability per device instead of per fleet.** The four routers differ in
  Objects, packages, versions and RAM. The capability detection (enterprise core) needs
  at least these flags per router:
  - `has_dnsmasq_ubus` (object `dnsmasq` in `ubus list`) — missing on ap6.
  - `dnsmasq_metric_keys` — key set as a list, not as a version; the four
    Treat 2.93 keys optionally.
  - `has_odhcpd_ubus` and `odhcpd_v4 = false` — never call `ipv4leases`; v4 leases
    continue to use `luci-rpc getDHCPLeases`.
  - `is_relay` (service `relayd`, no `dnsmasq`/`dhcp`) — DNS and DHCP checks on the
    Device off.
  - `tools` (path per tool) — do not assume `curl`; HTTP checks only with `wget`
    or `uclient-fetch`; `arping` does not exist.
  - `mem_available` as a prerequisite — active testing on devices with little free memory
    (ap6) suspend; The threshold itself is not yet occupied (reason: section 8 point 17).
  - Detection via existing paths: `ubus list` or method-not-found and
    `_acl_blocked`, no version comparison.
- **K3 — exec runtime.** `option timeout 30` is set everywhere; up to L3/L4, how
  rpcd uses the value, schedules every exec call with well under 30 s (ping 3 packets `-W 1`
  fits).
- **K4 — `dhcp add_lease` never release.** The method writes; a future one
  Project ACL names `ipv6leases` and `ipv6ra` individually, no `dhcp: ["*"]`.
- **K5 — rrdns is existing area.** `network.rrdns lookup` with free `server`/`port`
  exists on all fours; for `root` it is probably already accessible (K1). Belongs in
  Security Center, diagnostics still doesn't use it (DECIDED 9).
- **K6 — Nexthop interpretation.** On APs, the nexthop of the default route is the LAN gateway, not
  the provider. The chain “AP → Nexthop” measures the LAN path to the gateway; “Gateway →
  Nexthop" is the WAN path. The Matrix 3.3 is adapted accordingly.
- **K7 — Parser to the top level.** Because of `inactive`, address, route and
  DNS key twice for each interface; Dump evaluation only reads the top level.
  Test fixtures for this with invented values (documentation addresses) and filled with
  `inactive`, so that incorrect access is noticed.
- **K8 — Range of documents.** Only these four routers are occupied with 25.12.x. For
  The statements do not automatically apply to other devices in the fleet and older versions; the
  Capability testing must therefore not permanently assume a device type.

---

## 6. Dependencies that are not yet on `main` (just noted)

None of this exists in `0dc20cd`; **none** of that is designed here.

- **enterprise-core session:** stable router ID (today `entry_id`), registry,
  Capability detection, event/audit schema, release workflow (approval). Diagnosis needs
  of which: router ID as key in the diagnostic store, capability flags for “exec allowed /
  Busybox tool present / odhcpd-ubus present”, audit entry for each active
  Measurement on a router, approval for the ACL extension.
  **As of the master (2026-11-17, not checked by myself, nothing fetched or merged):** The
  Contract is published on branch `origin/claude/enterprise-core-49ade2` — commit
  `2827c22` (Plan + Contract `docs/dev/configuration-api-v1.md`) and Commit `5c9d248` (Types:
  `core_models.py`, `core_errors.py`, `core_masking.py`). So far only types and documentation;
  Registry, guard and event bus as running code will follow. The two conversions
  Section 9 F1/F2 are waiting for the merge of this branch in `main`. Also the new one
  “Enterprise” menu container in the panel, in which “Network Diagnostics” comes as a sub-tab
  (DECISED, 1.10).
- **Configuration Manager** (UCI snapshots, drift): Firewall/Routing/DHCP configuration
  belongs there; Diagnostics only reads runtime status. The ACL extension for exec would be a
  Drift case.
- **Security Center:** Evaluation of `known_hosts=None` (`api.py:3016-3040`), exec-ACL,
  rrdns SSRF.
- **Note:** During this session (approx. 9:23 p.m.) there are two **unversioned** versions in the worktree.
  Files were created that did not come from this session:
  `custom_components/openwrt_router/diag_targets.py` (header: target allowlist, validation,
  SSRF protection, pure standard library) and `tests/test_diag_targets.py`. Not checked,
  not touched. There should be a target validation (5.2, “fixed list targets only”)
  build instead of building a second one.

---

## 7. Test commands

**verified** from `.github/workflows/tests.yaml`, `pytest.ini`, `tests/conftest.py`:

- CI: Matrix Python 3.13 / 3.14; `pip install homeassistant pytest pytest-asyncio aiohttp
  ruff==0.17.3 asyncssh`; `ruff check custom_components/`; `ruff format --check
  custom_components/`; `pytest tests/ -v --tb=short`. `ha-compat.yaml`: Python 3.14 with
  latest HA, same packages.
- `pytest.ini`: `testpaths = tests`, `pythonpath = .`, `asyncio_mode = auto`. `conftest.py`
  creates `custom_components` as a namespace package (`tests/conftest.py:18-34`). None
  `requirements*.txt`, no `pyproject.toml`. `hacs.json`: `homeassistant` 2026.2.0.

**Present on this computer (read only, nothing installed):**

| Environment | path | Content | Status |
|---|---|---|---|
| Py 3.13 + HA 2026.2.3 | System Python `py -3.13` | homeassistant 2026.2.3, pytest 9.1.1, pytest-asyncio 1.4.0, asyncssh 2.24.0, aiohttp 3.14.1, **ruff 0.15.20** (not 0.17.3) | available |
| Py 3.14 + HA 2026.11.2 | venv `venv-ha-latest` in scratchpad from a previous session (`%LOCALAPPDATA%\Temp\claude\98f2ff91946e58cf\…\scratchpad\venv-ha-latest`); second copy `ha-venv314` | Python 3.14.6, homeassistant 2026.11.2, pytest 9.2.0, pytest-asyncio 1.5.0, asyncssh 2.24.1 | exists but **volatile** (temp folder) |
| uv | `uv 0.11.31` | managed CPython 3.14.6; uv cache contains `homeassistant-2026.11.2` and `ruff-0.17.3` | available |

Commands (from Worktree root):

```bash
# Py 3.13 + HA 2026.2.3
py -3.13 -m pytest tests/ -q --tb=short
# Py 3.14 + HA 2026.11.2 (vorhandenes venv, Pfad ggf. anpassen)
"$LOCALAPPDATA/Temp/claude/98f2ff91946e58cf/11103d04-683b-4ad8-bc34-f53115fb0edb/scratchpad/venv-ha-latest/Scripts/python.exe" -m pytest tests/ -q --tb=short
# ruff wie CI (0.17.3 liegt im uv-Cache; uvx lädt nach, falls der Cache fehlt)
uvx ruff@0.17.3 check custom_components/
uvx ruff@0.17.3 format --check custom_components/
```

- **not executed** in this session (only document changed; also opens a
  unpatched coordinator poll from poll 2 a TCP connection to 8.8.8.8:53,
  `coordinator.py:775-779`; `tests/conftest.py` does not patch `open_connection` globally, only
  individual test files do it: `test_coordinator.py`, `test_net_engine.py`,
  `test_client_engine.py`, `test_poll_no_ssh.py`, `test_wan_detection.py`). Whether the suite without
  Network is running completely offline: **not used** (Reason: needs a test run without
  Network access on this computer; does not affect the routers and was not part of the
  Live exam 2026-11-18).
- **Proposal for phase B:** autouse fixture in `conftest.py`, the `asyncio.open_connection`
  and patches every diagnostic measurement so that tests never go online.

---

## 8. Not documented

Status after the live exam from 2026-11-18 (read only; gateway, ap2, ap5, ap6; see
5.7 Stand table and 5.8). Every point has a verdict.

1. Field names and form of `route[].nexthop`, `dns-server`, `ipv6-address`/`ipv6-prefix` in
   `network.interface dump`. — **Occupied on 2026-11-18 on gateway, ap2, ap5, ap6**
   (Key and Frequency, 5.8). Values ​​and nesting not read in detail;
   the fixtures remain synthetic (`tests/test_net_infra_review.py:248-256`) and have to be replaced
   `inactive` can be expanded (5.9 K7).
2. Whether ICMP from HA (unprivileged) is possible in the target installation. — **Not documented**
   (Reason: affects HA, not the routers; HA was not touched).
3. Whether the router images contain busybox ping/nslookup/traceroute as standard. —
   **Recorded on 2026-11-18 on gateway, ap2, ap5, ap6** for existence and path (busybox
   1.37.0). **Not proven** whether they are applets and whether `nslookup` is the large version
   (Reason: no `ls -l`, `busybox` without arguments did not output a list; L1).
4. rpcd login configuration for root and whether `luci-mod-network`-ACL already has bare exec rights
   gives. — **Occupied on 2026-11-18 on gateway, ap2, ap5, ap6:** `root` has `read '*'` /
   `write '*'`, `luci-mod-network.json` is installed. **Not used:** Contents of the file
   (Reason: L12 only as a directory list) and which user is configured in HA (Reason:
   HA didn't read).
5. Whether the rpcd init script sets `-t` (exec timeout). — **Partial:** `option timeout 30`
   **occupied on 2026-11-18 on all four**; whether this becomes `-t`: **not proven** (reason:
   L3/L4 not executed).
6. `dnsmasq metrics` and odhcpd-`dhcp`. — **Occupied on 2026-11-18:** `metrics` on gateway,
   ap2, ap5 with 26 (2.91) or 30 (2.93) keys; no object on ap6. odhcpd-`dhcp`
   gateway, ap2, ap5 available. **Refuted on 2026-11-18 on gateway, ap2, ap5:** the
   Assuming odhcpd delivers `ipv4leases` — package is `odhcpd-ipv6only`, methods are only
   `ipv6leases`, `ipv6ra` and the writing `add_lease`. First dnsmasq version with
   `metrics`: **not documented** (reason: only seen 2.91 and 2.93). Required ACL: Project ACL
   It doesn't have it (5.4), `root` probably still gets it via `read '*'` (not proven,
   ACL contents unread).
7. Whether `service list` reliably reports dnsmasq/odhcpd as running. — **Partial:**
   Service name **occupied on 2026-11-18** (gateway, ap2, ap5 yes; ap6 no, but `relayd`).
   `running` license plate: **not used** (reason: only names issued, L10 partially).
8. Differences 23.05 / 24.10 / 25.12 for LuCI-Diagnostics-ACL and `file exec`. —
   **Not documented** (Reason: all four routers run on 25.12.x; older versions not included
   the exam). Occupied within 25.12: two rpcd stands (2025.12.03, 2026.10.04), both
   with `rpcd-mod-file`.
9. Costs (CPU, time) of ping/nslookup via `file exec` and SSH setup. — **Not documented
   (active test, own approval required)**; L14–L16 not executed. Corrected: the
   Fleet is not just MT7981 (5.5).
10. Terms of Use of Public Reference Targets. — **Not documented** (Reason:
    Research question, cannot be clarified by checking the router).
11. Whether HA uses the same Internet path as the gateway (for interpreting `ping_ms`). —
    **Not used** (Reason: concerns HA host and its routing; not read).
12. Whether the test suite remains completely offline without network access (Section 7). — **Don’t
    occupied** (Reason: needs an offline test run on this computer; not part of the
    router check).
13. Whether netifd/odhcpd/dnsmasq log lines look live as expected in the parser
    (`log_parser.py:1-20`, A6 from the NI plan). — **Not documented** (Reason: the exam has
    only read dropbear and uhttpd/rpcd log lines, none from netifd, odhcpd or dnsmasq).
14. Interfaces of the enterprise core session (Router ID, Capability, Audit, Approval) —
    **not used** (Reason: not on `main`, branch not fetched; according to master only so far
    Types and documentation, 6).
15. **New 2026-11-18:** whether `dnsmasq.dns` has methods with diagnostic value - **not proven**
    (Reason: Object only seen in `ubus list`, signature not listed).
16. **New 2026-11-18:** whether odhcpd on ap2/ap5 actually serves RA/DHCPv6 and how
    `ipv6leases`/`ipv6ra` answer — **not documented** (Reason: only signatures, not
    called).
17. **New 2026-11-18:** Memory threshold for active tests on ap6 — **not used**
    (Reason: only one measuring point of free memory, no history).

---

## 9. Decisions, questions, documentation review

**DECIDED (this session):**

- ~~DECIDED: Working title “Network Check” as a sub-tab of `DiagnoseView`~~ — **replaced**
  by DECIDED (Master) F5 below.
- DECIDED: Phase B only uses data without router changes (dump evaluation, HA side
  measurements, ubus time measurement); anything with exec is phase C — the ACL extension is one
  Router change with approval requirement.
- DECIDED: no additional packages, only busybox tools (5.3).
- DECIDED: no permanently installed new external targets (5.6).
- DECIDED: `network.rrdns` is not used — PTR to any server is SSRF area
  without diagnostic benefit.

**Questions for the Master — decided:**

- F1 — Second `network.interface dump` per poll. **DECISED (Master, 2026-11-17,
  corrected):** merge, but only **after merging Enterprise Core into `main`**
  (not in level 3; it converts existing methods into `api.py`), as its own, of course
  Delimited commit with a test that proves: one dump per poll and all existing ones
  Fields unchanged. Not now because multiple sessions change `api.py`.
- F2 — 8.8.8.8 sample. **DECISED (Master, 2026-11-17, corrected):** only **after
  Centralize merge of Enterprise Core in `main`** (not in stage 3; it builds existing
  Methods in `coordinator.py`), honestly label a measurement for the fleet as “HA → Internet” in the backend field and panel.
  The existing sensor/data field `ping_ms` must not disappear, its entity ID must
  not change; Any change in meaning or name goes into the CHANGELOG. Until then
  unchanged. (Stock: `ping_ms` is now a data field, `const.py:463`,
  `coordinator.py:378`, `topology_mesh.py:1834`; There is no entity for this, 1.7.)
- F3 — exec-ACL for router-side tests. **DECISED (Master, 2026-11-17): NOT
  decided.** Depends on the live exams in 5.7, which only the user can release. Until
  The route on the router side is only built as an interface with a capability check,
  off by default, tested against mocks.
- F4 — Incidents or Events. **DECISED (Master, 2026-11-17):** first events and
  score input; own incident types only for gateway changes and DNS server changes
  explicit link rules and tests that they do not swallow anything foreign and are not swallowed
  become.
- F5 — Existing correlation (`lan_unreachable` takes every incident in the window,
  `wan_down` takes over all DNS events of every router). **DECISED (Master, 2026-11-17):**
  **don't** change. What it can cover up: Section 4.1.
- F6 — UI. **DECIDED (Master, 2026-11-17):** “Network Diagnostics” will become a sub-tab of the
  new “Enterprise” menu container that the enterprise core session creates **not**
  Sub-tab of the existing “Diagnostics” view. German tab name: “Network Diagnostics”.
  Replaces the previous DECIDED item “Network Check”.
- F7 — Origin of `diag_targets.py` / `tests/test_diag_targets.py` in the worktree
  (Section 6): open, lies with the master.

**Documentation checked:** https://developers.home-assistant.io/blog/ (redirects to
https://contributors.home-assistant.io/blog/), list until 2026-11-17: no deprecation
`DataUpdateCoordinator`, `Store`, `HomeAssistantView`, `panel_custom` or Diagnostics in the
overview; relevant for later: “Repair issues can belong to a config entry, and be refreshed”
(2026-10-28) for diagnostic information as repairs; “Deprecated device info constants”
(2026-11-10, Core 2026.12) affects new entities. Full texts not read.

## Changelog

- 2026-11-17 Phase A: only this file created. No connection to router, HA, host, VM or
  printer; no measurement on the network; nothing installed; no commit. Way back: delete file.
- 2026-11-17 Phase A, Addendum after Master Decisions: Section 9 F1–F6 as
  DECIDED (Master) entered (UI mount point adjusted in 1.10 and section 4,
  former DECIDED point “Network check” replaced); new section 4.1 “What the existing
  Correlation could obscure today” (code reread: `net_rules.py` 834-944,
  4727-4769, 5047-5079, 5143-5150, 5164-5320, 5482-5524; `net_engine.py:1817-1883`;
  `net_events.py:614-629`); Section 5.7 in (a) read-only commands and (b) the one
  ACL change separated. Only this file changed; no connection to router, HA, host, VM
  or printer; no commit (does the master). Return route: `git checkout` of the previous status
  this file.
- 2026-11-17 Correction of master: F1 (merge dump) and F2 (8.8.8.8 sample
  centralize) only after merging Enterprise Core in `main`, not in stage 3
  (Section 4 Points 4/5 and Section 9 adapted); Section 6 about the published
  enterprise core contract added (branch and commits according to master, not fetched). Only these
  File changed, no commit.
- 2026-11-18 Live findings incorporated: The user only released reading exams,
  the master ran them via SSH on gateway, ap2, ap5, ap6 (no ping, nslookup,
  traceroute, no ACL probe). This session only read the result files and this
  document changed; no connection to router, HA, host, VM or printer; no private ones
  Data (addresses, MACs, hostnames, SSIDs, lease contents, meter readings) are taken over.
  Changed: Status, Summary, Section 2 (2.1-2.5), Matrix 3.1-3.3 (mark
  “[2026-11-18]”), 5.1–5.5, 5.7 (status table for each test point), new 5.8 (findings) and 5.9
  (Conclusions K1–K8, suggestion), Section 8 with judgment per point and three new open ones
  Points, reasons for 4.1, 5.6 and 7. Refuted: odhcpd does not provide `ipv4leases`;
  the fleet is not just MT7981. No commit. Return path: `git checkout` of this file
  the status before this entry.
