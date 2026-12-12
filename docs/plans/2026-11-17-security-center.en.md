[English](2026-11-17-security-center.en.md) · [Deutsch](2026-11-17-security-center.md)

# Plan: Security Center (Enterprise Security Intelligence, Phase 2) - Phase A

<!-- Ablage: docs/plans/2026-11-17-security-center.md · Branch claude/security-center-6fdcdd
     (Basis main @ 0dc20cd, Version 1.42.0). Keine IPs, MACs, Hostnamen echter Geräte,
     Passwörter oder Tokens. Rollen statt Namen. Beispielwerte nur aus RFC-5737/RFC-3849-
     Bereichen und lokal verwalteten Platzhalter-MACs. -->

Labeling as in the NI and CS plans:

- **verified**: read by yourself, with `datei:zeile` (as of `0dc20cd`) or with source URL;
- **Assumption**: with test path;
- **Estimate**: Cost information without measurement;
- **not proven**: literally so, if neither repo, fixtures nor official sources show it;
- **proved on 2026-11-18 on <Gerät>** / **refuted on 2026-11-18 on <Gerät>: <was stattdessen gilt>**: from the reading live test (Q-LIVE, router part, section 2.4);
- **measured**: quantity or counter from the same live test (a measurement, not an average);
- **Proposal**: Plan decision, approval by the master;
- **DECIDED** / **QUESTION**: Section 9.

Terms so that nothing is confused:

- **Group a/b/c** (small): Origin of a data source (Section 2.1).
- **Receive path A/B** (large): how outsourced logs arrive. A is the syslog receiver in HA, B is the separate collector (Section 4).

## Status

- **As of:** 2026-11-17 · **Phase:** A (stock analysis and capability matrix). There is **nothing built**.
- **Addendum 2026-11-18:** The router part of Q-LIVE is executed (read only, from another session after user approval) on gateway (Cudy WR3000, 25.12.1), ap2 (WR3000, 25.12.1), ap5 (FRITZ!Repeater 3000, 25.12.6) and ap6 (FRITZ!WLAN Repeater 1750E, 12/25/2). Results and device differences: Section 2.4. The HA-OS part (`docker inspect`) is **not** executed.
- **Branch:** `claude/security-center-6fdcdd` · Base `main@0dc20cd` (1.42.0).
- **Rules of this phase:**
  - no contact with routers, HA, host, VM or printers;
  - no router calls;
  - only read repo, fixtures and public sources.
- **User guard rails:**
  - The Security Center **only observes**.
  - No detection without data source.
  - Minimum router load. The target is the Cudy WR3000 (MT7981, 256 MB RAM, little flash); one device is a FRITZ!Repeater 3000 with OpenWrt.
  - **No second client database**, **no second incident engine**.
- **User decision (fix 2):**
  - Both reception paths are built and can be selected in the settings.
  - Default is **“off”**.
  - There is always exactly one path active.

---

## 1. Inventory analysis

### 1.1 API calls per poll

**Verified** in `coordinator.py:682-1211` (`_async_poll`). The order is that of the code.

Clock: `SCAN_INTERVAL_SECONDS = 60` (`const.py:61`). 120 s applies to CPU load (`const.py:63`), 300 s applies to SSH fallback (`SSH_FALLBACK_INTERVAL_SECONDS`, `const.py:66`).

| # | Call (api.py) | ubus / Source | rhythm |
|---|---|---|---|
| 1 | `get_router_info` (`api.py:1681`) | `system board` et al. | Poll 1, then all 10 polls (`BOARD_REFRESH_CYCLES = 10`, `const.py:71`) |
| 2 | `get_wan_status` (`:1948`) | `network.interface.wan status` | every poll |
| 3 | `get_wifi_status` (`:2168`) | `network.wireless status` / iwinfo / UCI | every poll |
| 4 | `get_dhcp_leases` (`:3825`) | `luci-rpc getDHCPLeases` | every poll |
| 5 | `get_connected_clients` (`:2553`) | `hostapd.<if> get_clients` (per AP interface) | every poll |
| 6 | `get_ap_interface_details` (`:2270`) | iwinfo/hostapd | every poll |
| 7 | `get_sta_interface_details` (`:2440`) | iwinfo | every poll |
| 8 | TCP ping 8.8.8.8:53 **from HA** | no router call | from poll 2 |
| 9 | `get_ddns_status` (`:5731`) | `uci get ddns`, file read `/var/run/ddns` | when WAN connected |
| 10 | `get_router_status` (`:1732`) | `system info` (uptime, memory, load, local time) | every poll |
| 11 | `get_disk_space` (`:4104`) | – | every poll |
| 12 | `get_tmpfs_stats` (`:4134`) | – | every poll |
| 13 | `get_device_status` (`:4211`) | `network.device status {}` | every poll |
| 14 | `get_network_interfaces` (`:4230`) | `network.interface dump` | every poll |
| 15 | `get_port_stats` (`:4307`) | Error counter per port | every poll |
| 16 | `get_port_vlan_map` (`:4392`) | `uci get network` (bridge-vlan, switch_vlan) | every poll |
| 17 | `get_bridge_fdb` (`:4651`) | file read `/sys/class/net/br-lan/brforward` (base64) | every poll |
| 18 | `get_arp_table` (`:4745`) | file read `/proc/net/arp`, if truncated `luci-rpc getHostHints` | every poll |
| 19 | `get_trunk_port_map` (`:4814`) | – | every poll |
| 20 | `get_lldp_neighbors` (`:4474`) | ubus sample `lldpd`, otherwise SSH `lldpcli`, cached | cached (according to `tests/test_poll_no_ssh.py:14-15` every 600 s, only with lldpd) |
| 21 | `_ingest_log` → `get_log_entries` (`coordinator.py:1407`, `api.py:1912`) | `log read {"lines":N,"stream":false}` | every poll from poll 2 (`LOG_READ_INTERVAL_CYCLES = 1`), N = 250 (100–700 adaptive, approx. 165 B/line; `const.py:514-522`) |
| 22 | `_fetch_dhcp_config` → `get_dhcp_config` (`api.py:3944`) | `uci get dhcp` | Poll 2, then all 10 polls (`DHCP_CONFIG_REFRESH_CYCLES`, `const.py:537`) |
| 23 | `_fetch_usteer` → `get_usteer_clients` (`api.py:1936`) | `usteer get_clients` (approx. 40 KB) | all 2 polls from poll 3 (`const.py:549`) |
| 24 | `get_active_connections` (`api.py:4843`) | file read `/proc/sys/net/netfilter/nf_conntrack_count` | every poll |
| 25 | `get_services(DEFAULT_SERVICES)` (`api.py:4987`) | `service list`; Services `dnsmasq, dropbear, firewall, network, uhttpd, wpad` (`const.py:561`) | every poll |

More views:

- Package updates (`check_package_updates`, `api.py:4894`, SSH apk/opkg) run **only at the push of a button**.
- Fallback in `get_active_connections`: If `nf_conntrack_count` is not readable, the method reads the entire `/proc/net/nf_conntrack` and counts the rows.
- According to comment `api.py:1889-1891`, rpcd `file read` only reads 4 KiB from proc files with size 0. **Consequence:** The full Conntrack table is not readable via ubus.
- `api.py:4651` (comment `get_bridge_fdb`): file/exec is deliberately not used because rpcd loses memory for each exec call if the output is large. This affects any idea of ​​reading `nft` or `conntrack` via ubus-exec.

### 1.2 `coordinator.data`

**Verified**: `OpenWrtCoordinatorData` (`coordinator.py:298-430`). `as_dict` from `:432` omits `client_stability.clients`.

| Area | Key |
|---|---|
| System | `router_info`, `uptime`, `cpu_load`, `cpu_load_5`, `cpu_load_15`, `cpu_cores`, `load_average`, `memory`, `memory_pressure`, `disk_space`, `tmpfs`, `localtime`, `localtime_at`, `cpu_history` |
| WAN | `wan_status`, `wan_connected`, `wan_status_at`, `wan_traffic`, `ping_ms`, `ping_checked`, `ddns_status` |
| WiFi | `wifi_radios`, `clients`, `client_count`, `ap_interfaces`, `sta_interfaces`, `dfs`, `usteer_connected` |
| DHCP / Identity | `dhcp_leases`, `dhcp_pools`, `dhcp_static_macs`, `arp_table` |
| LAN / Topology | `network_interfaces`, `port_stats`, `port_vlan_map`, `port_fdb_map`, `trunk_port_map`, `lldp_neighbors`, `lldp_status`, `topology_snapshots`, `vlans_stale` |
| Services | `services`, `service_instances`, `service_actions`, `wifi_actions`, `updates_available`, `features` |
| Conntrack | `active_connections` (number only) |
| Log | `log_status`, `log_stats`, `new_log_events` (parsed `LogEvent`s), `new_log_batch` (cursor facts) - `coordinator.py:411-412`, set in `_process_log` `:1439-1452` |
| Other | `events`, `client_stability`, `error_type`, `consecutive_failures`, `last_seen` |

Important for the Security Center: The **raw lines** of the log are **not** retained.

- `_process_log` (`coordinator.py:1439-1452`) only passes parsed events and cursor facts.
- `parse_entry` drops unknown processes, including `dropbear` (`tests/test_log_parser.py:105`, `tests/test_net_infra.py:255`).

### 1.3 RuntimeData

**Verified**:

- `OpenWrtRuntimeData` (`__init__.py:78-90`) has the fields `api: OpenWrtAPI` and `coordinator: OpenWrtCoordinator`.
- Type alias `type OpenWrtConfigEntry = ConfigEntry[OpenWrtRuntimeData]` (`__init__.py:94`).
- NI and CS engines are **not** in `runtime_data`. There are singletons per HA instance: `async_get_engine` (`net_engine.py:322`) and `async_get_client_engine` (`client_engine.py:453`).
- Setup: `__init__.py:395-420`. The listener `engine.async_ingest_coordinator` is the only engine input.
- Unload: `__init__.py:483-553`, in this order:
  1. surrender fleet;
  2. Unload platforms;
  3. Remove panel;
  4. NI discharged;
  5. CS unloaded.

### 1.4 NI: Event types with fields

**Verified**: `net_events.py:200` (`NetEvent`), `:341` (`Incident`). Enums are in `:46-111`.

**`NetEvent` fields:** `id` (`f"{entry_id}:{seq}"`, `net_engine.py:1619`), `ts`, `router`, `category`, `kind`, `origin`, `source`, `subject` (e.g. `mac`, `iface`, `ip`, `name`, `pool`), `signal`, `count`, `severity`, `cause`, `cause_status`, `confidence`, `msg_key`, `params`, `maintenance`, `src_ts`, `clock_skew`, `parent_id`.

Enums:

| Enum | Values ​​|
|---|---|
| `Category` | `wifi, dhcp, system, lan, wan, dns, mesh` |
| `Origin` | `observed, inferred` |
| `Source` | `log, hostapd, poll, procd, netifd, fleet, usteer, lldp, topology` |
| `CauseStatus` | `confirmed, hypothesis` |
| `IncidentStatus` | `active, resolved, acknowledged, ignored` |
| `Scope` | `client, radio, port, router, segment, fleet` |

**Event Types (`category.kind`)** collected from `net_rules.py`. There are also the log types below.

| Category | Species |
|---|---|
| `wifi.` | `assoc_rejected, auth_wave, backhaul_auth_failed, band_change, dhcp_after_connect, handshake_failed, mass_disconnect, no_ip, psk_mismatch, reconnect, roam, sae_failed, weak_clients` |
| `system.` | `clock_skew, conntrack, cpu_load, lan_reachable, lan_unreachable, log_gap` (`net_engine.py:198`), `memory_pressure, oom_kill, reboot, router_reachable, router_unreachable, service_crash_loop, service_restart, service_stopped` |
| `lan.` | `lldp_change, port_down, port_errors, port_flap, port_load, port_speed, port_up, uplink` |
| `wan.` | `down, failover, ip_changed, reconnect, status, up` |
| `dhcp.` | `decline, pool_usage` |
| `dns.` | `no_servers, query_limit, send_failed` |
| `dfs.` | `cac_failed, new_channel, radar_detected` |

**Log types** (`log_parser.py`, `LogEvent`, key `category.kind`):

- **`LogEvent` fields:** `category, kind, log_id, time_ms, mac, interface, ip, message (≤ 200 Zeichen), frequency, channel, process, name, reason, reason_category, reason_code`.
- **wifi:** `connected, disconnected, psk_mismatch, inactivity_timeout, handshake_failed, deauth, disassoc, handshake_completed, usteer_connected, usteer_disconnected, ap_disabled, assoc_rejected, sae_failed, backhaul_auth_failed`.
- **dhcp:** `ack, nak, decline, no_address, odhcpd_error`.
- **link:** `up, down`. **iface:** `up, down, link_lost`. **system:** `service_crash_loop, oom_kill`. **dns:** `query_limit, no_servers, send_failed`.
- **dfs:** `radar_detected, cac_start, cac_completed, cac_failed, nop_finished, new_channel, pre_cac_expired, channel_change`.
- **Reasons (`reason`):** `inactivity, local_request, prune, other, timeout, invalid_mic, failed, psk, max_sta, blocked, missing_acks`.
- **Evaluated processes:** hostapd, dnsmasq*, netifd, procd, odhcpd, usteer, wpa_supplicant, kernel (source 0, link and OOM only). **Not evaluated:** dropbear, uhttpd, rpcd, firewall kernel lines.
- **Counted only:** `COUNT_ONLY_KINDS` (`log_parser.py:114-136`), `ENGINE_ONLY_KINDS` (`:140-146`).
- According to the docstring, the formats of kernel, netifd, procd, odhcpd and the dnsmasq resolver were not seen live. Additionally: *“hostapd at the default log level writes no reason= codes”*.

**Bus event** `openwrt_router_incident_event` (`docs/network-intelligence.md`, `net_engine.py:1885-1890`) with the fields `state, incident_id, type, severity, confidence, cause, cause_status, scope, routers, entry_ids, device_id, mac, reason, cause_level`.

### 1.5 Incident Engine

**Verified**: `net_rules.py`, `net_engine.py`, `net_events.py`.

**Creation:**

1. Process of a poll in `NetIntelligence.ingest` (`net_engine.py:756-877`):
   1. Log Ingest;
   2. Evidence;
   3. Infrastructure Findings (e.g. `detect_reboot` `net_rules.py:2024`, `detect_conntrack` `:2209`, `detect_dhcp` `:2988`);
   4. WiFi Findings;
   5. `_run_machine` (`:968`);
   6. Pruning and saving;
   7. Notify observer (`_notify`, error isolated).
2. Findings become `Evidence` via `finding_evidence` (`net_rules.py:3035`) (fields `net_rules.py:419-474`: `type, scope_key, scope, kind, event_id, value, count, router, affected, severity, confidence, origin, cause, cause_status, maintenance, hold, since`).
3. `_run_machine` filters over `_filter_evidence` (exclusions, maintenance; `net_engine.py:1465`) and calls `AlarmMachine.update(now, evidence)` (`net_rules.py:989`). This is followed by `correlate` and `_refresh`.

**Key and Dedup:**

- An incident is clearly over `(type, scope_key)` (`AlarmMachine`, from `net_rules.py:678`).
- Window entries are deduplicated per `event_id`.
- Rules reads `_rule(type_)` (`:1204`) only from `settings["thresholds"]`, in `window`, `level` or `event` mode. **Types without rules are ignored.**

**Existing incident types** (`DEFAULT_SETTINGS["thresholds"]`, `net_rules.py:141-228`):

- **WLAN:** `wifi_reconnect_storm, wifi_auth_failures, wifi_auth_wave, wifi_mass_disconnect, wifi_no_ip, wifi_dhcp_after_connect, wifi_band_flapping, wifi_roam_flapping, wifi_weak_clients, wifi_channel_busy` (inactive), `wifi_radio_change`.
- **System:** `system_cpu_high, system_ram_high, system_reboot, router_unreachable, lan_unreachable, system_service_restart, system_clock_skew, system_conntrack_jump`.
- **LAN:** ​​`lan_port_flap, lan_port_speed_drop, lan_port_errors, lan_port_load, lan_uplink_down, lan_lldp_change`.
- **WAN:** ​​`wan_down, wan_unstable, wan_ip_changed`.
- **DHCP:** `dhcp_pool_full, dhcp_conflict`.

**Persistence:**

- Store `openwrt_router.intelligence` (`INTEL_STORE_KEY`, `const.py:586-618`), memory delay 300 s, cap 1.5 MB, `.bak` in case of damage.
- Limits: `MAX_INCIDENTS = 500`, `MAX_EVENTS = 3000`, `RETENTION_DAYS = 30`, `STORE_EVIDENCE = 5` (`net_events.py:27-34`).
- `prune_incidents` (`:523`) never discards active or acknowledged incidents.
- `merge_settings` (`net_rules.py:250`) discards unknown keys.

**How to dock a new rule** without changing or suppressing existing incidents (Analysis, **Suggestion** in 6.3):

1. **Threshold entry required.** Without an entry in `DEFAULT_SETTINGS["thresholds"]`, `_rule` ignores the type and `merge_settings` discards saved overlays. A new type therefore needs an entry or a registration function that completes it before the settings are loaded.
2. **Evidence required.** An observer (`add_poll_observer`, `net_engine.py:881`; protocol `PollObserver` `:308`) is running **after** `_run_machine`. An observer alone cannot provide evidence of the same machine step. What is required is a small hook in front of `_run_machine` (e.g. `add_evidence_source`).
3. **Dedup separates the types.** New types have their own keys `(type, scope_key)` and do not change existing incidents.
4. **No roots.** `ROOT_TIERS` (`net_rules.py:4727`) only names `lan_unreachable, router_unreachable, system_reboot, wan_down, wifi_radio_change, lan_uplink_down, lan_port_flap, wifi_mass_disconnect`. A `sec_*` type never becomes root and therefore cannot suppress anything that exists.
5. **Side effects that need a hook:**
   - `_incident_link` (`:5164`): Every child is linked under `lan_unreachable`. `_router_link` (`:5258`) links everything that concerns the router. `sec_*` incidents would become silent children during outages or restarts. This is wrong for security information, such as login errors immediately after a restart.
   - `incident_area` (`:5453`) returns `None` for the prefix `sec_`. **Good:** no influence on the health score.
   - `counted_incidents` (`:5660`) and `counts_for_router` (`:5675`) count **all** active types. So new guys would `incidents_active` and `incident_critical` and the liquor values. **This is a change to existing** and must be excluded.
   - `_announce` (`net_engine.py:1817`) fires for each type `notify_min_severity`. Existing automations `openwrt_router_incident_event` They would get new security events.
   - Memory: The 500 cap and the 1.5 MB are shared. Removed `sec_*`Incidents could displace older solved NI incidents earlier.

### 1.6 Client Stability (CS)

**Verified**: `client_history.py`, `client_engine.py`, `const.py:624-638`.

**Data model:**

- **`ClientObs`** (`client_history.py:473`): `mac, band, rssi, rate_rx_kbit, rate_tx_kbit, ip_visible, hostname, ip`.
- **`ClientEvent`** (`:487`): `mac, kind, ts, router, reason, peer, count, infra, incident_id`. Species `connect, disconnect, reconnect, roam, band_change, auth_fail, assoc_fail, dhcp_fail` (`:81-89`).
- **`PollInput`** (`:509`): `router, now, interval, fresh, clients, events, down_routers, infra, loc`.
- **`ClientLive`** (`:565`): `mac, private_mac, state, since, ap, band, rssi, session_start, session_start_known, first_seen, last_seen, last_disconnect, hostname, hostname_changed, ip, ip_changed`.
  Conditions: `online, grace, offline, unknown`.
  Disconnect classes: `error, inactivity, leave, unknown, infra`.
  - Transitions: `start, end, move, gap, resume, blip`.
- **`Bucket`** (`:311`, per hour and per day: `observed_s, online_s, gap_s, sessions, associations, longest_stable_s, dc_error, dc_inactivity, dc_leave, dc_unknown, dc_infra, reconnects, roams_in, roams_out, roam_flaps, band_changes, auth_fail, assoc_fail, dhcp_fail, rssi_n, rssi_sum, rssi_min, rssi_max, weak_s, ip_visible_n, rate_rx_sum, rate_tx_sum, rate_n, online_2g_s, online_5g_s, online_6g_s, session_s_sum`10 session duration classes `sess_lt5m … sess_ge24h`.
- **Internal** (`_Client`, `:697`): Hostname and IP with time of last change (`host/host_t`, `ip/ip_t`). **Usable for the Security Center** with new device, IP change and hostname change.
- `is_private_mac` (`:648`) detects random MACs.

**Borders** (`client_history.py:135-147`): `RAW_RING_S = 3600` / `RAW_RING_MAX = 120`, `TRANSITIONS_KEEP_S = 86400` / `TRANSITIONS_MAX = 64`, `HOURS_KEEP = 168`, `RETENTION_DAYS` 30 (max.) 90), `MAX_CLIENTS_DEFAULT = 1000`, `GAP_TRACK_S` 1 day, `OFFLINE_TRACK_S` 7 days.

**Store:**

- Key `openwrt_router.client_history` (`CLIENT_STORE_KEY`). Standard 3 MB (1–8 MB adjustable), `.bak` in case of damage.
- `_data_to_save` Abbreviated to `max_store_mb`.
- format per client with short keys, e.g. B. `m{p,fs,ls,la,hn,ht,ip,it}`, `l{…}`, `aps`, `h`, `ho`, `d`, `dm`, `tr` (`client_history.py:1757-1806`, `to_dict` `:1576`).

Flush and unload:

- `ClientStability` (`client_engine.py:493`) used `schedule_save` and `async_flush`.
- `async_unload_client_stability` (`:472`) Flushes only if something has changed, and only after the last router.
- `on_poll` (`:661`) returns immediately when CS is off.

**Entities only for selected clients:**

- Recruitment `entity_macs`, not more than `CLIENT_ENTITY_MAX = 25` (`const.py:624-638`).
- The sensors are attached to the fleet anchor ()`client_entities.py:8`, `:87`).

**Docking:** CS is a `PollObserver` The NI engine and gets `PollFacts` (`net_engine.py:268-305`): `router, now, interval, fresh_clients, context, wifi_lines, log_ok, findings, stored_events, auth_attempts, loc, lease_macs, arp_macs, down_routers, auth_failed, exclude, log_coverage`. There is no second coordinator listener.

### 1.7 Panel routes, Auth and Admin

**Verified**: `topology_panel.py`, `client_views.py`.

| Route | class/row | Methods | exam |
|---|---|---|---|
| `/api/openwrt_topology/snapshot` | `OpenWrtMeshSnapshotView` `topology_panel.py:141-145` | GET | `requires_auth = True`, Admin or Panel open to all (`_panel_open_to_all` `:118`) |
| `/api/openwrt_topology/intelligence/summary` | `:299` | GET | `_IntelView._check` |
| `…/events` | `:312` | GET | ditto |
| `…/incidents` | `:330` | GET | ditto |
| `…/incidents/{incident_id}` | `:348` | GET, POST (`:360`, `write=True`) | ditto, write only admin |
| `…/settings` | `:387` | GET (`:422`), POST (`:432`, `write=True`) | ditto |
| `…/clients`, `…/clients/aps`, `…/clients/{mac}` | `client_views.py:780, 796, 848` | GET | ditto |
| `…/clients/settings` | `client_views.py:812` | GET, POST (`:824-826`, `write=True`) | ditto |

`_IntelView._check` (`topology_panel.py:202-230`):

- Writing without admin gives 403.
- Reading without admin if the panel is not open to everyone gives 403.
- After the last unload (`_PANEL_VIEW_DISABLED_KEY`) there are 410.
- According to the docstring there is 503 as long as the engine is not running.

### 1.8 Fleet Sensor Pattern

**Verified**:

- `NetIntelligence.claim_fleet(platform, entry_id, create)` (`net_engine.py:2071-2089`): The first router becomes anchor.
- `withdraw_fleet` (`:2097-2113`): When unloading, it chooses the smallest remaining entry ID.
- `async_withdraw_fleet` (`net_entities.py:73-99`) moves the registry entries. This also applies to CS sensors with `CLIENT_UID_PREFIX`.
- Unique IDs: `openwrt_router_fleet_*` (`FLEET_UID_PREFIX`, `const.py:615`), without device.
- `f"{entry_id}_{suffix}"` (`net_entities.py:8-16`) applies per router.
- The entities only read the engine view and update via `SIGNAL_NET_INTEL`.

### 1.9 Diagnostic editorial team

**Verified**: `diagnostics.py:36-139`, `:192-235`; `const.py:252-286`.

- **First pass:** `async_redact_data` over exact keys `DIAGNOSTICS_TO_REDACT`: `address, bssid, chassis_id, domain, host, hostname, ip, ipv4, ipv4_addr, ipv4_address, mac, management_ip, router, ssid, ssids, username, web_url`.
- **Second pass:** any key whose name contains `password, token, ubus_rpc_session, secret, key, auth`.
- **Additionally replaced by number or summary:**
  - `dhcp_leases` and `arp_table` are replaced with a number;
  - `lldp_neighbors` replaces name, chassis ID, management IP and a MAC port ID;
  - `clients` becomes number and signal aggregates;
  - the CS lists `sticky`, `weak`, `unstable` are replaced by a number;
  - the NI and CS summaries do not contain identities.
- **Consequence for the Security Center:**
  - Own diagnostics only as a counter.
  - A collector token must have a key with `token` in its name.
  - Sender IPs and raw lines are never allowed in the diagnostics.

### 1.10 The exact rpcd ACL

**Verified**:

- `acl_provisioning.py`: `ACL_VERSION = 8`, file `/usr/share/rpcd/acl.d/ha-openwrt-router.json`, content `RPCD_ACL_CONTENT` (`:61-145`).
- `ensure_acl` compares the content and re-imports via ubus `file write` (or SSH). Afterwards it restarts rpcd. Call in `__init__.py:315`.

**read.file:**

| path | Law |
|---|---|
| `/etc/openwrt_release`, `/etc/config/ddns` | read |
| `/var/run/ddns` and `/tmp/run/ddns` | list |
| `/var/run/ddns/*` and `/tmp/run/ddns/*` | read |
| `/sys/class/net` | list |
| `/sys/class/net/*`, `/sys/devices/*/net/*` | read |
| `/proc/cpuinfo`, `/proc/net/arp`, `/proc/net/nf_conntrack`, `/proc/*/net/arp`, `/proc/*/net/nf_conntrack`, `/proc/sys/net/netfilter/nf_conntrack_count` | read |
| `/tmp/opkg_list`, the ACL file itself | read |

**read.ubus:**

| Object | Methods |
|---|---|
| `file` | `read, stat, list, exec` |
| `hostapd.*` | `get_clients, get_status` |
| `network.wireless` | `status, up, down` |
| `network.device` | `status` |
| `network.interface` | `dump` |
| `network.interface.*`, `network.interface.wan` | `status, statistics` |
| `luci-rpc` | `getDHCPLeases, getHostHints, getWirelessDevices` |
| `iwinfo` | `info, assoclist, devices, scan, freqlist` |
| `system` | `board, info` |
| `uci` | `get` |
| `rc` | `list` |
| `service` | `list, get_data` |
| `log` | `read` |
| `usteer` | `get_clients` |

**write:** file `/etc/init.d/rpcd` (exec); ubus `network.wireless` (`up, down`), `network` (`reload`).

**What the ACL does not contain:**

- No `uci` section per config.
  - **Assumption**, based on the docstring `api.py:3947-3949`: `uci get dhcp` is allowed for root login via the LuCI ACLs (`read '*'`). The same applies to `uci get firewall`, **not proven**.
- No `:subscribe` right. Also missing are `dnsmasq`, `nf_conntrack_max`, `/proc/net/snmp` and every nft object.
- `iwinfo scan` is **already allowed**.

### 1.11 Existing log tests and fixtures

**Verified:**

| File | Content |
|---|---|
| `tests/test_log_parser.py:3-4` | According to the docstring *“exact format seen on OpenWrt 25.12.1 routers (hostapd, dnsmasq-dhcp, usteer, dropbear)”*. Entry form `{"msg","id","priority":30,"source":1,"time"}` (`:46-47`). Lines hostapd/dnsmasq-dhcp `:59-75`, ignored lines including `dropbear[2565]: Password auth succeeded for 'root' from 192.0.2.5:64008` (`:105`) |
| `tests/test_net_infra.py:250-264` | Unknown lines (no result): kernel `[ 1.0] random: …` (source 0), `crond`, `dropbear[3000]: Child connection from 192.0.2.10:50000`, netifd, procd, odhcpd, `dnsmasq[2345]: using nameserver 192.0.2.1#53`, usteer. The dropbear line `Child connection from <ip>:<port>` is **occupied on 2026-11-18 on gateway, ap2, ap5 and ap6** (Section 2.4); For the remaining lines it does not say whether they were seen live: **not documented** |
| `tests/test_net_wifi.py:254` | `dropbear[2565]: Pubkey auth succeeded for 'root' with key from 192.0.2.5:64008`. **Refuted on 2026-11-18 on gateway, ap2, ap5 and ap6**: the real line states key type and fingerprint, `… for '<user>' with ssh-ed25519 key SHA256:<fp> from <ip>:<port>` |
| `tests/test_poll_no_ssh.py:1-16` | A healthy poll doesn't open an SSH connection because dropbear lines filled the router log. LLDP is the only SSH reader (every 600 s) |
| `tests/test_net_rt_log.py`, `test_net_rt_scenarios.py` | RT Scenarios (`docs/realtime-rca.md:124-139`); not read in detail |
| `scripts/mock_router.py` | Contains **no** `log`, dnsmasq, conntrack or firewall (grep without hits) |

There are **no** fixtures for the following formats:

- logd-remote-syslog;
- fw4/nft log lines;
- dnsmasq query lines (`log-queries`);
- dropbear failed attempts;
- uhttpd/rpcd login error.

### 1.12 What is missing for the Security Center

1. A hook for evidence before `_run_machine`. These include:
   - the exclusion of the `sec_*` types from counters, bus events and root links;
   - a dedicated cap in shared storage (1.5).
2. Access **raw lines** of existing `log read` for dropbear (1.2). Today the parser discards them.
3. No parser for dropbear, uhttpd/rpcd, firewall kernel lines and dnsmasq queries.
4. No reception of outsourced logs: neither listener nor collector client, no common log source, no dedup via paths.
5. No retrieval for the following data:
   - Firewall configuration (`uci get firewall`);
   - `nf_conntrack_max`;
   - dnsmasq metrics;
   - `/proc/net/snmp`;
   - IPv6 neighbors;
   - nft counter.
6. No router ID, no registry, no capability discovery and no event/audit schema on this branch (Section 6.1).
7. No panel tab, no routes and no entities for the Security Center.
8. No fixtures for the formats from 1.11.

---

## 2. Skill Matrix

### 2.1 Groups

- **Group a**: The data is already in the integration (`coordinator.data`, NI, CS). **0 new router calls.** At most, a parser or an evaluation is missing.
- **Group b**: A new, economical retrieval via ubus or file read, or on demand via SSH. **No** change to the router configuration, possibly an ACL extension (QUESTION Q-ACL).
- **Group c**: Needs a router configuration change (logging on, remote syslog, packet) or is too expensive on the WR3000. The data is **only used externally** and is **off by default**.

Other abbreviations:

- **Way**: Which reception path the source can use. **A** = Syslog receiver in HA, **B** = Collector, **P** = existing poll (no logging path necessary).
- **Stock**: Available on standard OpenWrt without additional package and without config changes.
- **(S)**: Estimate.
- **measured**: Value from the live exam 2026-11-18 (2.4); The range extends across the four devices tested.

### 2.2 Matrix (one row per source)

| # | Source | Already in the data? (where) | Otherwise necessary retrieval | ACL necessary / covered today? | Cost WR3000 | Stock? | Group | way | Outsourcing | receipt |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | nftables/fw4 ruleset (running) | no | `nft -j list ruleset` via SSH, only on request | no rpcd ACL (SSH); ubus-exec avoided (rpcd leak) | measured (text form `nft list ruleset`): 15,109 B on gateway, 3,084–3,100 B on the three APs; JSON form `-j` not measured; short CPU burst (S); SSH generates dropbear log lines | yes (fw4) | b | P | – | Leak comment `api.py:4651`; Size of the text form **occupied on 2026-11-18 on gateway, ap2, ap5, ap6** (2.4) |
| 2 | nftables counters | no | same retrieval as #1, counters per rule/zone | like #1 | like #1 | yes: `counter` is on by default for zones and rules; no `counter` option overwritten (occupied on 2026-11-18 on all four devices) | b | P | – | fw4 `fw4.uc` (parse_zone/parse_rule `counter: ["bool","1"]`), `zone-verdict.uc`, `rule.uc` |
| 3 | Conntrack statistics aggregated (number/max, `conntrack -S`) | Number yes: `active_connections` (`api.py:4843`), NI `system.conntrack` (`net_rules.py:2209`, relative to median, **without** max) | file read `/proc/sys/net/netfilter/nf_conntrack_max` (rare); `conntrack -S` not provided (package/exec) | Max: **not** in ACL v8 → Extension | measured: file content 5-6 B (max 7,168 to 32,768, different per device, 2.4) | Max file yes (kernel, readable as root, occupied on 2026-11-18 on all four devices); `conntrack` package: **refuted on 2026-11-18 on gateway, ap2, ap5, ap6: not installed on any**, `conntrack -S` is therefore omitted | b | P | – | Doc string `net_rules.py:2219` “nf_conntrack_max is not readable, F3” |
| 4 | Full conntrack table | no | not readable via ubus (4 KiB limit, `api.py:1889-1891`); via SSH too expensive | – | high: table with thousands of rows (S); measured there were 39-517 entries at Max 7 168-32 768 | yes (kernel) | c | B | only outsourced: flow export (NetFlow/IPFIX, package) to the collector; **not recommended** on the WR3000 | `softflowd` installed on none of the four devices (occupied on 2026-11-18); Costs and availability in the package feed **not documented** |
| 5 | Firewall logs (fw4 `option log`) | no | Router Config: `log` and `log_limit` to Zone or Rule | none (comes as kernel log line) | one line per logged packet; without `log_limit` flood risk for the logd ring (S) | **off by default**; No `log` or `log_limit` option set on any device (assigned on 2026-11-18 on gateway, ap2, ap5, ap6). “Off” follows from this with the fw4 standard `log=0`; Line format not seen | c | A, B | Kernel → logd → remote syslog (sections 2.3 and 4.10) | Standard config without `log`: firewall4 `root/etc/config/firewall`; Prefix: `zone-verdict.uc`, `ruleset.uc`, `rule.uc` |
| 6 | Kernel logs | yes: `log read` returns kernel lines (source 0), parser only uses link and OOM (`log_parser.py`) | – | `log read` (v6+) covered | 0 | yes | a | P (also A/B) | – | `tests/test_net_infra.py:253` |
| 7 | Interface counter | yes: `network_interfaces`, `port_stats`, `wan_traffic` (`api.py:4230`, `:4307`) | – | covered | 0 | yes | a | P | – | `coordinator.py:298-430` |
| 8 | Network Connection Statistics (`/proc/net/snmp`, TCP/UDP Counter) | no | file read `/proc/net/snmp`, every 5 min | **not** in ACL v8 | measured: 1,279–1,506 B, i.e. below the 4 KiB limit (occupied on 2026-11-18 on all four devices) | yes (kernel) | b | P | – | Size occupied (2.4); Content and reading about rpcd `file read` not seen live: **not documented** |
| 9 | dnsmasq service and metrics | Service status yes: `services` (`DEFAULT_SERVICES`, `const.py:561`) | `ubus call dnsmasq metrics` (without parameters) | **not** in ACL v8 | measured: 577-705 B (indented ubus CLI output; more compact via rpcd) | Object `dnsmasq` with single method `metrics` **occupied on 2026-11-18 on gateway, ap2, ap5**; there is also `dnsmasq.dns`. **Refuted on 2026-11-18 on ap6 (1750E): no dnsmasq object**, dnsmasq is installed but not running (no service, `relayd` device). Fields: 26 counters with dnsmasq 2.91 (ap2), 30 with 2.93 (gateway, ap5; additionally `dhcp_leasequery`, `dhcp_lease_unassigned`, `dhcp_lease_actve` (typo from dnsmasq), `dhcp_lease_unknown`) | b | P | – | OpenWrt `dnsmasq.init`: `config_get_bool ubus "$cfg" "ubus" 1` → `--enable-ubus=$instance_name`; Live Exam (2.4) |
| 10 | DHCP Leases | yes: `dhcp_leases` (`api.py:3825`), DHCP log lines `dhcp.*` | – | covered | 0 | yes | a | P | – | `tests/test_log_parser.py:71-75` |
| 11 | DNS error statistics | yes, restricted: dnsmasq log lines `dns.query_limit/no_servers/send_failed` | – | covered | 0 | yes (format not seen live according to parser docstring) | a | P (also A/B) | – | `log_parser.py` (Species), Docstring |
| 12 | DNS Query Logs (`logqueries`) | no | Router Config: `dhcp.@dnsmasq[0].logqueries=1` | none | **high**: one log line per query; Replaces NI rows in the logd ring (Section 4.10). Size: dnsmasq on gateway measured around 1.34 million queries (`dns_local_answered` + `dns_queries_forwarded`) with a system runtime of 13.5 days, i.e. on average at least around 1 query/s and with `logqueries` at least as many log lines (the runtime of dnsmasq itself is not measured) | **off by default**; `logqueries` not set on any device (assigned on 2026-11-18 on gateway, ap2, ap5, ap6) | c | A, B | dnsmasq → logd → remote syslog; Better alternative AdGuard/Unbound on your own host (Section 5) | `dhcp.conf` without `logqueries`; `dnsmasq.init`: `append_bool "$cfg" logqueries "--log-queries=extra"`; Line format **not used** (switch off, no lines available) |
| 13 | odhcpd | yes: Logart `dhcp.odhcpd_error` | – | covered | 0 | yes | a | P (also A/B) | – | `log_parser.py`; Format **not used** (Docstring) |
| 14 | IPv6 neighbors | no (ARP only IPv4) | `luci-rpc getHostHints` (already allowed; today only with ARP truncation), all 10 polls | covered | approx. 100 B per device (S); measured: 30-145 entries with `ip6addrs` per router (gateway 145, ap2 68, ap5 46, ap6 30), `ip -6 neigh` 30-82 lines; Total response size not measured | yes (LuCI-rpc) | b | P | – | Field `ip6addrs` in `getHostHints` **occupied on 2026-11-18 on all four devices**; The count does not show whether the lists are filled: **not occupied** |
| 15 | hostapd `get_clients` | yes: `clients` (`api.py:2553`) | – | covered | 0 | yes | a | P | – | `docs/plans/2026-11-16-client-stability.md` 1.1 |
| 16 | ubus WLAN event stream (subscribe) | no | `ubus subscribe hostapd.*` via SSE (`api.async_subscribe` `api.py:5855`, `ubus_stream.py`) | `:subscribe` is missing from ACL v8 | uhttpd crashed on two APs | yes, but unstable | c | – | none (push current, no log); **not recommended** | `docs/realtime-rca.md:15-17`; `STREAM_FORBIDDEN_OBJECTS = {"hostapd-auth"}` (`const.py:645-673`) |
| 17 | Association and authentication errors | yes: `wifi.psk_mismatch, handshake_failed, assoc_rejected, sae_failed, backhaul_auth_failed`; CS `auth_fail`, `assoc_fail` | – | covered | 0 | yes | a | P (also A/B) | – | `tests/test_log_parser.py:61-70` |
| 18 | Deauthentication events | yes: `wifi.deauth`, `wifi.disassoc`, `inactivity_timeout` | – | covered | 0 | yes; Reason codes not present at standard log level | a | P (also A/B) | – | parser docstring; `tests/test_log_parser.py:63` |
| 19 | Repeated connection attempts | yes: `wifi.connected` lines (counted only), CS `associations`, `reconnects` per hour | – | covered | 0 | yes | a | P | – | `client_history.py:311` |
| 20 | WiFi Scan (`iwinfo scan`) for Rogue AP Indicators | no | `iwinfo scan` per radio, **manual only** | already in ACL v8 | Funk briefly leaves the channel; Effect on clients **not proven** | yes | b | P | – | ACL `acl_provisioning.py:61-145`; Duration and effect **not proven** |
| 21 | logread (router log) | yes: `log read` every poll, 100-700 lines | – | covered (v6+) | available: approx. 40–115 KB per poll and router (S, 165 B/line) | yes | a | P (A/B possible as a replacement, 4.8) | Remote syslog possible (2.3) | `const.py:514-522`, `docs/realtime-rca.md` |
| 22 | procd and service events | yes: `services`, `service_instances`; Logart `system.service_crash_loop`, NI `system.service_restart/stopped` | – | covered | 0 | yes | a | P | – | `net_rules.py:186-193` |
| 23 | Unexpected router reboots (uptime jump) | yes: `uptime`, `localtime_at`; NI `detect_reboot` → `system_reboot` | – | covered | 0 | yes | a | P | – | `net_rules.py:2024-2075` |
| 24 | Failed Admin Logins (dropbear; uhttpd/rpcd `session.login`) | dropbear: Raw lines in existing `log read` (success lines occupied live), discarded by the parser today; uhttpd/rpcd: no | no new call; Parser and raw line hook (Q-HOOK) | covered | 0 | dropbear logs by default: success lines `Password auth succeeded …` and `Pubkey auth succeeded … with <typ> key SHA256:<fp> from …` (`authpriv.notice`) as well as `Child connection from …` and `Exit (<user>) from <…>: …` (`authpriv.info`) **occupied on 2026-11-18 on gateway, ap2, ap5, ap6**; Format of the missing line **not used** (no failed attempt in the last 5 dropbear lines tested per device). uhttpd/rpcd: no line in the log ring on any device (occupied on 2026-11-18); whether a failed attempt writes a line: **not documented** | a | P (also A/B) | – | `tests/test_log_parser.py:3-4`, `:105`; `tests/test_net_infra.py:255`; Live Exam (2.4) |
| 25 | VLAN, bridge and zone configuration (UCI network/firewall) | network yes: `port_vlan_map` (`uci get network`, every poll, `api.py:4392`); firewall no | `uci get firewall` every 30 min; later configuration manager drift events | UCI without its own ACL section; `firewall` via LuCI-ACL **not used** | 2-8KB (S) | yes | b | P | – | `api.py:3947-3949` (Analogy `dhcp`) |
| 26 | Client VLAN Mapping | yes, indirectly: SSID/Interface → network (`ap_interfaces`, UCI wireless), wired via FDB and `port_vlan_map` | – | covered | 0 | yes | a | P | – | CS-Plan 1.4 (“VLAN per client only indirectly via SSID”) |
| 27 | ARP table | yes: `arp_table` (`api.py:4745`) | – | covered | 0 | yes | a | P | – | `net_rules.py:2991-2994` (ARP conflict logic limits) |
| 28 | Bridge FDB | yes: `port_fdb_map` (`api.py:4651`) | – | covered | 0 | yes | a | P | – | `api.py:4651` |
| 29 | CS history (identity, times) | yes: `ClientHistory` (`client_history.py:741`) | – | – | 0 (HA side) | – | a | P | – | 1.6 |
| 30 | NI Incidents and Events | yes: `AlarmMachine`, `EventRing` | – | – | 0 (HA side) | – | a | P | – | 1.4, 1.5 |

**Check “each source exactly one line and one group”:** There are 30 lines with 30 different sources. Each has exactly one group value.

| Group | Number | lines |
|---|---|---|
| a | 18 | #6, #7, #10, #11, #13, #15, #17, #18, #19, #21, #22, #23, #24, #26, #27, #28, #29, #30 |
| b | 8 | #1, #2, #3, #8, #9, #14, #20, #25 |
| c | 4 | #4, #5, #12, #16 (#16 not recommended) |

18 + 8 + 4 = 30.

### 2.3 Outsourcing in detail (group c and too expensive for the WR3000)

| Source | How the data comes from the router | One-time router setting | Router costs | Reception | receipt |
|---|---|---|---|---|---|
| Router log general (base for #5, #12, #24) | logd → `logread -f -r <log_ip> <log_port>`, as its own procd instance | `system.@system[0].log_ip`, `log_port` (default 514), `log_proto` (default udp) | an additional `logread` process (few 100 KB RAM, S); **no flash writes** as long as `log_file` remains empty; Network approx. Lograte × 150 B (S) | Path A or B (exactly one destination per router, 4.5) | OpenWrt `package/system/ubox/files/log.init`. Current state **occupied on 2026-11-18 on gateway, ap2, ap5, ap6**: `log_ip` not set anywhere, but `log_proto='udp'` and `log_size='64'` explicitly set; only `logd -S 64` is running, no `logread -r` instance; Init script `/etc/init.d/log` available |
| Firewall Logs (#5) | nft-`log` rule → kernel log → logd → remote syslog | `firewall.<zone>.log=1` and `log_limit` (e.g. 10/minute) | one line per logged packet; limited with `log_limit`; RAM in logd ring | A or B | fw4 `zone-verdict.uc`, `rule.uc`, `fw4.uc` |
| DNS query logs (#12) | dnsmasq `--log-queries=extra` → syslog → logd → remote syslog | `dhcp.@dnsmasq[0].logqueries=1`, optional `logfacility` | one line per query; CPU low (S); **Ring displacement** (4.10) | A or B | `dnsmasq.init` |
| Full Conntrack Table (#4) | Flow export (softflowd or similar) to the collector | Install and configure package | Package, RAM and CPU per flow (S); **not recommended** | only B | `softflowd` installed on no device (occupied on 2026-11-18); Package availability in the feed and costs **not documented** |
| ubus event stream (#16) | no log path | ACL `:subscribe` | uhttpd crash observed | – | `docs/realtime-rca.md:15-17` |

### 2.4 Live reading test and device differences (2026-11-18)

The 17 router commands from 9.2 (Q-LIVE) only ran read on four devices. The outputs are **outside the repo** and contain real identifiers; There are only statements, quantities and counters here. Each size is a single measurement at the time of testing.

**What the outputs prove and what only follows from the configuration:**

- Evidenced by lines seen: the dropbear format of success, connection and end lines (local `logread` form, addresses masked before propagation). All source addresses seen were IPv4.
- Proven by the configuration (option missing or set): remote syslog off (`log_ip` missing), firewall logging off (no `log` option), DNS query log off (no `logqueries`). It only follows that there are no such lines. **This does not affect your line format**, including the header of the logd remote line.
- Not executed: the HA-OS part (`docker inspect`). Port 5514 on HA OS remains **unused** (4.6).

**Device differences** (all four OpenWrt 25.12.x with `apk`):

| Feature | gateway | ap2 | ap5 | ap6 |
|---|---|---|---|---|
| Device, OpenWrt | Cudy WR3000 v1, 12/25/1 | Cudy WR3000 v1, 12/25/1 | AVM FRITZ!Repeater 3000, 12/25/6 | AVM FRITZ!WLAN Repeater 1750E, 25.12.2 |
| Target, Architecture | mediatek/filogic, aarch64 | mediatek/filogic, aarch64 | ipq40xx, arm_cortex-a7 | ath79, mips_24kc |
| Total RAM (measured) | 234 MiB | 234 MiB | 240 MiB | **55 MiB** |
| dnsmasq | 2.93, running; `dnsmasq metrics` with 30 counters | 2.91, running; 26 counters | 2.93, running; 30 counters | 2.91 installed, **not running** (no service, no ubus object); Device uses `relayd` |
| ubus `dhcp` (odhcpd) / `usteer` | yes / yes | yes / yes | yes / yes | **no / no** |
| ubus `rpc-sys` | yes | **no** | yes | yes |
| WAN interfaces (`ubus list`) | `wan`, `wan6`, `wg0` | none | none | none |
| `nf_conntrack_max` / Entries (measured) | 32 768 / 517 | 15 360 / 51 | 31 744 / 46 | **7 168** / 39 |
| `/proc/net/snmp` (measured) | 1 506 B | 1 378 B | 1 351 B | 1 279 B |
| `ip -6 neigh` lines / `getHostHints` with `ip6addrs` (measured) | 82 / 145 | 81 / 68 | 44 / 46 | 30/30 |
| `nft list ruleset` Text (measured) | 15 109 B | 3 100 B | 3 096 B | 3 084 B |
| `curl` | yes | yes | **no** | **no** |
| wpad | mesh-openssl | mesh-openssl | mesh-openssl | mbedtls |
| rpcd stand | 2026.10.04 | 2025.12.03 | 2026.10.04 | 2025.12.03 |

**Same on all four:** `log_size='64'`, `log_proto='udp'`, no `log_ip`; no firewall `log`/`log_limit`/`counter` option; no `logqueries`/`logfacility`/`logdhcp`; none of the packages `conntrack`, `softflowd`, `banip`, `crowdsec`, `adguard*`, `unbound*` installed; ACL file `ha-openwrt-router.json` same size (2 605 B); `dns-server` appears in every entry of `network.interface dump`; no failed attempt in the last 5 dropbear lines; no uhttpd/rpcd line in log ring.

**Consequences for the Matrix:**

- #9 (dnsmasq metrics) and the DNS detections are only available on devices with dnsmasq running; on ap6 the capability reports "unavailable", not "0 queries". The call must tolerate 26 and 30 counters.
- The limit values ​​for Conntrack load need the proportion of the device-specific max (7,168 to 32,768), not a fixed value.
- `nft list ruleset` is around five times larger on the gateway than on the APs; The costs of retrieval #1/#2 lie primarily with the gateway.

---

## 3. Detections

**Status values:**

- **available**: The source is group a.
- **available with new retrieval**: The source is group b.
- **not available (optional, off by default)**: The source is group c.

**Word choice:** The result is a *hint* or a *hypothesis*. “Confirmed” (`cause_status: confirmed`) only exists with measured evidence. Syslog data via UDP can be falsified and alone is never enough to be “confirmed”.

**No Duplicates:** Where NI already has an incident, the Security Center references it (Inventory column) and **does not** create its own `sec_*` type.

### 3.1 Device Security

| Detection | Sources (#) | Group | Status | Stock/Note |
|---|---|---|---|---|
| New or unknown devices | 10, 15, 27, 29 | a | available | `ClientLive.first_seen`. Private MACs (`is_private_mac`) lower the level because they rotate. “Unknown” just means “never seen” without a list of known devices |
| IP/MAC mapping change | 10, 27, 29 | a | available | `ClientLive.ip_changed`, `_Client.ip_t` |
| Frequent DHCP address changes | 10, 29 | a | available | IP change per time window from CS; DHCPACK lines only counted |
| IP Conflict Indicator | 10, 27 | a | available | **Stock** NI `dhcp_conflict` (DHCPDECLINE, `decline_cause` `net_rules.py:3019`). Intentionally no ARP detector (`net_rules.py:2991-2994`). No `sec_*` type |
| MAC Spoofing Indicator | 15, 27, 28, 29 | a | available | Same MAC at the same time on two routers or ports outside of roaming, or a hostname change with the same MAC. Always *hypothesis*, because roaming and repeaters produce similar patterns |
| Device in different VLAN | 26, 25 | a | available | Only indirectly via SSID/Interface or FDB. Wired VLAN assignment per client **not used** |
| Unusual connection times | 29 | a | available | hourly buckets (168 h); needs at least 7 days of data |
| Change in communication pattern: volume | 15, 29 | a | available | rx/tx per client from `get_clients`, WLAN only |
| Change in communication pattern: destinations and ports | 4 | c | not available (optional, off by default) | Needs flow data; not on the WR3000 |

### 3.2 Firewall

| Detection | Sources (#) | Group | Status | Stock/Note |
|---|---|---|---|---|
| Many blocked connections: total per zone or rule | 2 | b | available with new release | Counter difference, on request only (SSH). Per client only with #5 |
| Many blocked connections: per source | 5 | c | not available (optional, off by default) | |
| Access to unauthorized services | 5 | c | not available (optional, off by default) | Destination port from the log line; Fields **not occupied** (firewall logging off on all four devices, so no lines; 2.4) |
| Lots of outgoing connections/connection rates | 3 | a | available (router-wide only) | **Stock** NI `system_conntrack_jump`. Per client: #4 (c) |
| Many destination ports | 4, 5 | c | not available (optional, off by default) | |
| Inter-VLAN attempts | 5, 25 | c | not available (optional, off by default) | Needs logging on the zones with REJECT/DROP |
| Conntrack Overload (Percent of Max) | 3 | b | available with new release | Relative jump already in **stock** (`system_conntrack_jump`). The only thing that is new is the proportion of the Max |
| Firewall Counter Changes | 2 | b | available with new release | On request |
| Access to management interfaces: SSH | 24 | a | available | dropbear missing line **not used** (none in the live exam). Success, connection and end lines occupied on 2026-11-18 on gateway, ap2, ap5, ap6 (2.4). Filter out the integration's own logins (LLDP-SSH every 600 s, `tests/test_poll_no_ssh.py:14-15`) via the HA address |
| Access to management interfaces: LuCI/rpcd or from the WAN | 5, 24 | c | not available (optional, off by default) | No uhttpd/rpcd line in log ring (occupied on 2026-11-18 on all four devices); Whether failed attempts are logged: **not proven** |

### 3.3 DNS

| Detection | Sources (#) | Group | Status | Stock/Note |
|---|---|---|---|---|
| DNS query rates (router-wide) | 9 | b | available with new release | `metrics` provides running totals `dns_local_answered`, `dns_queries_forwarded`, `dns_auth_answered`, `dns_stale_answered`, `dns_unanswered` (occupied on 2026-11-18 on gateway, ap2, ap5); Rate only as the difference between two retrievals, a dnsmasq restart resets it. No NXDOMAIN counter, nothing per client. On ap6 (1750E) no dnsmasq: not available |
| DNS query rates per client | 12 | c | not available (optional, off by default) | |
| NXDOMAIN cluster | 12 | c | not available (optional, off by default) | |
| Many different domains | 12 | c | not available (optional, off by default) | |
| DNS server change | 11, 25 | a | available | dnsmasq lines “using nameserver” (format as placeholder only in `tests/test_net_infra.py:259`); Key `dns-server` in existing `network.interface dump` **occupied on 2026-11-18 on gateway (14 entries), ap2, ap5, ap6 (10 each)**, content not viewed; DHCP option 6 from `uci get dhcp` |
| DNS bypass | 4, 5 | c | not available (optional, off by default) | Port 53/853 to foreign destinations; DoH is fundamentally undetectable |
| DNS Tunneling Indicator | 12 | c | not available (optional, off by default) | length and entropy of names; only hypothesis |

### 3.4 VLAN

| Detection | Sources (#) | Group | Status | Note |
|---|---|---|---|---|
| Port or tagging change | 25 (network part) | a | available | `port_vlan_map` per poll |
| Zone change | 25 (firewall part) | b | available with new release | Later Drift Events (Section 6.1) |
| Management VLAN change | 25 (network part) | a | available | Interface of the entry address |

### 3.5 WiFi

| Detection | Sources (#) | Group | Status | Stock/Note |
|---|---|---|---|---|
| Repeated Wi-Fi Authentication Failed | 17 | a | available | **Stock** `wifi_auth_failures`, `wifi_auth_wave` (recommendation `rec_attack`) |
| Frequent association attempts | 19 | a | available | CS `associations` per hour |
| Deauth cluster | 18 | a | available (as an indicator) | **Stock** `wifi_mass_disconnect`. Fake deauth frames third parties do not see the AP log (without monitor mode **not used**) |
| WPA handshake error | 17 | a | available | `wifi.handshake_failed`, part of `wifi_auth_failures` |
| Attempts across multiple APs | 17, 30 | a | available | Same MAC with failed attempts on ≥ 2 routers in the window; new `sec_*` type (fleet scope) |
| Rogue AP Indicator | 20 | b | available with new release | Own SSID with foreign BSSID; only manually |

### 3.6 device

| Detection | Sources (#) | Group | Status | Stock/Note |
|---|---|---|---|---|
| Unexpected router reboot | 23 | a | available | **Stock** `system_reboot`. “Unexpected” is a hypothesis: without maintenance mode and without update action |
| Failed Admin Logins | 24 | a | available | Dropbear only. Missing line format **not used** (success lines used on 2026-11-18, 2.4); LuCI/rpcd: no line seen in the log ring, failed attempts **not documented** |

**New `sec_*` types** (suggestion, only where no stock fits):

- `sec_new_device`
- `sec_ip_mac_change`
- `sec_dhcp_churn`
- `sec_mac_spoof_hint`
- `sec_vlan_mismatch`
- `sec_unusual_time`
- `sec_traffic_shift`
- `sec_fw_blocked`
- `sec_conntrack_full`
- `sec_fw_counter_change`
- `sec_admin_login_failed`
- `sec_config_change` (VLAN, Zone, Management)
- `sec_wifi_multi_ap_auth`
- `sec_rogue_ap_hint`
- `sec_assoc_burst`

These types are added later when their source is activated (group c):

- `sec_fw_denied_service`
- `sec_port_scan_hint`
- `sec_inter_vlan`
- `sec_dns_rate`
- `sec_nxdomain_cluster`
- `sec_dns_many_domains`
- `sec_dns_bypass_hint`
- `sec_dns_tunnel_hint`

---

## 4. Reception location and methods of reception

### 4.1 User decision

Both ways are built and can be selected in the security settings:

- `log_path: "off" | "syslog" | "collector"`;
- Standard `"off"`.

There is always exactly one path active. The following applies to `"off"`:

- Only data from groups a and b are used.
- Group c detections report “not available”.

### 4.2 Common interface “Log source” (proposal)

```python
class LogSource(Protocol):
    """One delivery path of off-router log lines (A or B)."""
    name: str                                  # "syslog" | "collector"
    async def async_start(self) -> None: ...
    async def async_stop(self) -> None: ...
    def drain(self, max_records: int) -> list[SecLogRecord]: ...   # never blocks
    def stats(self) -> SourceStats: ...       # counters only, no identities
```

**Normalized format `SecLogRecord`, version 1:**

| field | Content |
|---|---|
| `v` | Schema version (1), later aligned with the Enterprise Core event schema |
| `router` | `entry_id` (later router ID of the registry) |
| `ts` | UTC seconds, from router time plus zone offset (4.4) |
| `recv` | Reception time in HA or in the Collector |
| `path` | `syslog` or `collector` |
| `pri` | syslog PRI (Facility, Severity) |
| `proc` | Process (`hostapd`, `dnsmasq`, `dropbear`, `kernel`, …) |
| `pid` | PID or `None` |
| `msg` | Message text without header, shortened to 512 characters |
| `kind` | normalized type (e.g. `fw.drop`, `auth.ssh_failed`, `dns.query`) or `None` |
| `fields` | parsed fields, e.g. E.g. `{"zone": "wan", "dir": "in", "dpt": 22}` |
| `key` | Dedup key (4.3) |

**The analysis does not know the path:**

- Detectors only get `SecLogRecord`s.
- The parsers (`security_logfmt.py`) are pure functions without HA import.
- The Collector uses a copy of it (Section 4.7, Way B).

### 4.3 Dedup and high water mark

- **Key:** `key = sha1(router | ts_sekunde | proc | msg)[:16]` plus running index for identical rows in the same second. Syslog only has second resolution, and repeated identical missing lines should not merge.
- **Per router** there is a set of keys from the last 10 minutes (maximum 20,000, only in RAM) and a **high water mark** `hwm[router]`: the largest processed `ts`. The brand is saved in the security store.
- **Path change:** The new path only accepts records with `ts > hwm - 2 s`. In the limit area, the key quantity decides. This means that no duplicate events occur when switching. When changing to `off` the mark remains stationary.
- **Collector:** additionally one continuous `seq` per collector. The integration stores `after_seq`. `seq` and `hwm` secure each other, for example after a collector restart with a new `seq` base.
- **Existing `log read`:** If a receive path supplies records for a router, the security detectors for the **log-based** `sec_*` types only use this path. The raw line hook from the poll (Q-HOOK) then only serves as a gap filler. The same line never counts twice because `log read` returns `time` in ms (UTC), and the second goes into the same key.

### 4.4 Time and Zones

- logd uses the **local router time without year** for remote rows (`localtime_r` + `asctime_r`, `strncat(buf, c + 4, 16)`; ubox `log/logread.c`).
- The year comes from the reception time.
- `coordinator.data.localtime` and `localtime_at` (`get_router_status`, `api.py:1732`) provide the zone offset.
- Without an offset, the record with `ts = recv` is accepted and marked as “estimated time”.

### 4.5 One destination per router

`log.init` reads **a** `log_ip`, `log_port` and `log_proto` and starts **a** `logread -r` instance. Whether multiple goals are possible is **not proven**. Today there is no target set on any of the tested routers and no `logread -r` instance is active (occupied on 2026-11-18 on gateway, ap2, ap5, ap6); So there is no existing goal that would displace path A or B.

**Consequence:** Switching between A and B means switching to `log_ip` on every router. This is a router change and requires approval (Q-SYSLOG).

**Alternative without router change when switching:** The routers always send to the collector, and the collector forwards to HA. This is **not** intended because path A then depends on the collector.

### 4.6 Receive path A: Syslog receiver in HA

| point | Suggestion |
|---|---|
| Module | `security_syslog.py` (incoming, not outgoing call; therefore not in `api.py`) |
| Transportation | UDP over `loop.create_datagram_endpoint`; TCP optionally via `asyncio.start_server` with line ending `\n` or NUL (`log_trailer_null`) |
| Port | **5514/udp** as default (unprivileged). 514 is privileged. Router setting `log_port=5514`; `log_port` is not set on any router today, `log_proto='udp'` is (occupied on 2026-11-18, 2.4) |
| Sender | Only source IPs from the router registry: today the hosts of the config entries plus their interface addresses from `network_interfaces`. Everything else is discarded and counted. **Assumption**, check live: The router is broadcasting from the LAN address that HA knows |
| Line length | cap 2048 bytes; longer is cut off and counted. logd buffer `LOG_LINE_SIZE + 128`; Value of `LOG_LINE_SIZE` **not documented** |
| Rate | Token bucket per sender 200 lines/s, global 1000 lines/s |
| Buffer | `deque(maxlen=5000)` Records. A full buffer discards the newest line and counts `dropped_buffer` |
| Overload | **Discard and count, never block.** `datagram_received` only does cap checking and `append` (O(1)). Parsing is done in batches every 5 s, with a maximum of 2000 lines per pass |
| Counter | `received`, `dropped_sender`, `dropped_rate`, `dropped_buffer`, `truncated`, `unparsed`, per router `last_seen` (diagnosis without IPs) |
| Raw lines | are **not** stored, only aggregates and abridged evidence (`STORE_EVIDENCE` pattern) |
| HA OS | Whether the core container on HA OS receives incoming UDP/TCP packets on 5514 without additional steps (host network, no host firewall) is **not proven**. `contributors.home-assistant.io/os/operating-system/networking/` just says "Home Assistant OS uses NetworkManager for the host network." Live exam: Q-LIVE (HA part), on 2026-11-18 **not carried out**. For HA in Docker without `network_mode: host`, port mapping is necessary |
| Security | The listener is accessible throughout the LAN and UDP sources are spoofable. That's why allowlist, caps and "never confirmed from syslog alone" apply. Default off |

### 4.7 Receive path B: separate collector

**Location and packaging:**

- The collector is located in `contrib/security-collector/`: `collector.py`, `logfmt.py` (copy of the parser), `README.md`, `tests/`.
- It needs Python ≥ 3.11 and **only the standard library** (`asyncio`, `http.server` or `asyncio`-HTTP, `ssl`, `sqlite3` optional).
- It is **not** part of the HA package because HACS only loads `custom_components/openwrt_router/`.
- Own pytest tests run in CI as an additional job.

**Interface Collector ↔ Integration (Version 1):**

| point | Determination |
|---|---|
| Transportation | HTTPS with self-signed certificate and fingerprint pin in HA (Q-TLS), alternatively HTTP only in the LAN |
| Auth | `Authorization: Bearer <token>`, token ≥ 32 bytes random, in the security store under a key with `token` in the name (diagnosis editorial team 1.9) |
| Versioning | Path `/v1/…` and field `"api": 1` in each response. The integration rejects an unknown major version; additional fields are allowed |
| `GET /v1/health` | `{"api":1,"version":"…","senders":{"<router-ref>":{"last_seen":…,"received":…}},"dropped":{…}}` |
| `GET /v1/records?after=<seq>&limit=500` | `{"api":1,"next":<seq>,"records":[SecLogRecord…],"dropped":{…}}`, only records with `kind != None` (condensed: no unrecognized lines) |
| `GET /v1/summary?since=<ts>` | Counter per router, `kind` and hour (for panel diagrams without individual records) |
| Router Mapping | The collector knows the sender IPs (Allowlist in its configuration). The integration maps IP → `entry_id` via the registry. The collector only sends the IP as a `sender` field, the diagnostics never show it
| Retrieval | The integration asks every 60 s (linked to the poll clock, no separate timer per router), once per HA instance |
| Location in code | Client class `SecurityCollectorClient` in the marked block at the end of `api.py` (all outgoing HTTP calls in `api.py`), with `async_get_clientsession(hass)` |
| Limits in Collector | same as 4.6 (line length, rate, allowlist), ring 50 000 records in RAM, 24 h |

The collector is **never** installed or started in this task. The setup on Proxmox is under Q-PROXMOX.

### 4.8 Option: Syslog instead of NI's `log read`

Question: Can an active reception path replace or relieve the `log read` per poll? The goal would be to not have two log readings next to each other.

**Pros:**

- Saves 100-700 lines per poll and router, approx. 40-115 KB (S).
- The lines arrive immediately instead of one poll later.
- Firewall and DNS lines run on the same stream.

**Cons:**

- UDP silently loses lines.
- If HA or the collector fails, the lines are gone. `log read` can catch up with her from the ring; `LogCursor` detects gaps (`system.log_gap`).
- Remote lines do not have logd-`id`. NI recognizes new rows via the logd-`id` (`LogCursor`, `log_parser.py:696-726`).
- `log_coverage` and NI score coverage are attached to `log_ok` (`PollFacts`).
- A replacement intervenes in NI and Coordinator.

**Recommendation:** Do not replace in R1. The Security Center does not read a second log: it uses raw lines from the existing `log read` (Q-HOOK) or the selected reception path. Later, as a separate question Q-NI-LOG: If the reception path is healthy, NI only reads every 5th poll as a gap filler.

### 4.9 Testability without changing the router

New fixtures under `tests/fixtures/security/` (suggestion). Every file has the origin of the format in its head.

| Fixture | Format | Origin |
|---|---|---|
| `logd_remote_udp.txt` | `<PRI>Mmm dd hh:mm:ss HOST [PREFIX: ][kernel: ]MSG`, without line ending (one datagram per line) | **sourced from upstream source**: ubox `log/logread.c` (`log_notify`, branch `LOG_NET`); Not seen live because remote syslog is off on all tested routers (2.4). Space-padded tag (`Nov  7`) follows from `asctime` format: **Assumption** (C standard), tests cover both forms. PRI 85 of the dropbear line matches `authpriv.notice` (assigned on 2026-11-18) |
| `logd_remote_tcp.bin` | the same line with `\n` or NUL at the end (`log_trailer_null`) | **sourced from upstream source**: `logread.c`, `log.init` (`-0`); not seen live |
| Message part hostapd / dnsmasq-dhcp | like `tests/test_log_parser.py:59-75` | **occupied** (seen live according to docstring `:3-4`) |
| `dropbear_ok.txt` | `Password auth succeeded for '<user>' from <ip>:<port>`; `Pubkey auth succeeded for '<user>' with <typ> key SHA256:<fp> from <ip>:<port>` | **occupied on 2026-11-18 on gateway, ap2, ap5, ap6**. The earlier repo form `… with key from …` is refuted; Fixture converted to the real structure (values ​​invented), `FORMAT_CONFIRMED["dropbear_pubkey_ok"] = True` |
| `dropbear_session.txt` (new) | `Child connection from <ip>:<port>`, login line, `Exit (<user>) from <<ip>:<port>>: Disconnect received` | **occupied on 2026-11-18 on gateway, ap2, ap5, ap6**; the parser leaves join and end lines without `kind` |
| `fw4_kernel.txt` | `kernel: [<sek>] <verdict> <zone> <in\|out>: …` or `<policy> <zone> forward: …` or free rule prefix | Prefix **used** (fw4 `zone-verdict.uc`, `ruleset.uc`, `rule.uc`). `[<sek>]` according to repo fixture `tests/test_net_infra.py:253` (origin **not proven**). Fields after (`IN= OUT= SRC= DST= PROTO= SPT= DPT=`): **not occupied**; Firewall logging is off on all routers tested, there was no line for comparison |
| `dnsmasq_query.txt` | Rows of `--log-queries=extra` | Switch **occupied** (`dnsmasq.init`); on all tested routers (occupied on 2026-11-18); Line form **not used** (upstream source not accessible, no line live) |
| `dropbear_fail.txt` | Failed attempt | **not proven** (no failed attempt in the checked lines); the IPv6 form of the address also **not used** (all seen addresses IPv4) |

Placeholder formats are replaced by structures seen live as soon as such lines exist (for fw4 and dnsmasq only after Q-FWLOG or Q-DNSLOG). Until then: The parser recognizes it, but the recognition reports “format unconfirmed”.

**Tests without router:**

- Way A: Bytes directly in `datagram_received`, plus cap, allowlist and overload tests.
- Way B: `aiohttp` test server in HA tests; own socket tests in the collector.
- Dedup: switching in mid-stream.

**Any detection reports “unavailable”** as long as its source does not provide anything. This applies when the route is switched off and if there are no records from a router that previously delivered for more than 15 minutes. The condition appears in the panel and in the diagnosis.

### 4.10 Switch-on commands with return path (all QUESTION, nothing executed)

The following applies to all commands:

- **Back up beforehand:** `uci export <config> > /tmp/<config>.vor-security`. That's in the RAM; Copy to HA before reboot.
- **Every change in the changelog.**
- `<ziel>` is the HA or Collector address.

**Remote Syslog (Q-SYSLOG):**

```sh
uci export system > /tmp/system.vor-security
uci set system.@system[0].log_ip='<ziel>'
uci set system.@system[0].log_port='5514'
uci set system.@system[0].log_proto='udp'   # ist auf allen geprüften Routern schon 'udp'
uci commit system
/etc/init.d/log restart        # /etc/init.d/log: belegt am 2026-11-18 auf gateway, ap2, ap5, ap6
# Rückweg:
uci delete system.@system[0].log_ip
uci delete system.@system[0].log_port
# log_proto NICHT löschen, wenn es vorher gesetzt war (heute überall 'udp'):
# Wert aus /tmp/system.vor-security übernehmen.
uci commit system
/etc/init.d/log restart
```

**Correction 2026-11-18:** The earlier return path deleted `log_proto`. On all four tested routers, `log_proto='udp'` was already set before any security changes (documented on 2026-11-18). The return path therefore restores the saved value instead of deleting the option.

**Firewall logging (Q-FWLOG, gateway only, find zone by name):**

```sh
uci export firewall > /tmp/firewall.vor-security
uci show firewall | grep "\.name='wan'"        # Index <n> der wan-Zone ermitteln
uci set firewall.@zone[<n>].log='1'
uci set firewall.@zone[<n>].log_limit='10/minute'
uci commit firewall
/etc/init.d/firewall reload
# Rückweg:
uci delete firewall.@zone[<n>].log
uci delete firewall.@zone[<n>].log_limit
uci commit firewall
/etc/init.d/firewall reload
```

**dnsmasq query log (Q-DNSLOG; the restart interrupts DNS and DHCP briefly, therefore in the maintenance window):**

```sh
uci export dhcp > /tmp/dhcp.vor-security
uci set dhcp.@dnsmasq[0].logqueries='1'
uci commit dhcp
/etc/init.d/dnsmasq restart
# Rückweg:
uci delete dhcp.@dnsmasq[0].logqueries
uci commit dhcp
/etc/init.d/dnsmasq restart
```

**Risk:** Each query will create a row in the logd ring. The ring is small by default: `log.init` sets 64 when `log_size` and `log_buffer_size` are 0. On the four routers tested, `log_size='64'` is explicitly set and `logd` runs with `-S 64` (assigned on 2026-11-18); the unit is **not occupied**. Measured magnitude: on gateway at least around 1 DNS query/s on average (#12), so at least as many lines. The lines displace hostapd lines before NI reads them via `log read`. This reduces NI's WiFi coverage. A possible remedy is a larger ring (`system.@system[0].log_size`, RAM), effect **not proven**. It is better to have your own DNS resolver with a statistics interface on a separate host (Section 5).

**Collector on Proxmox (Q-PROXMOX, placeholder `<ctid>`, none of this executed):**

```sh
# Vorher auf dem Host: vzdump bzw. Konfig sichern; nur mit Freigabe des Nutzers.
pct create <ctid> local:vztmpl/<debian-template> --hostname sec-collector \
  --memory 256 --cores 1 --net0 name=eth0,bridge=vmbr0,ip=dhcp --unprivileged 1
pct start <ctid>
pct exec <ctid> -- apt-get install -y python3
# contrib/security-collector nach /opt/sec-collector kopieren, Token und Allowlist setzen,
# systemd-Unit sec-collector.service aktivieren, Ports 5514/udp und 5515/tcp freigeben.
# Rückweg:
pct exec <ctid> -- systemctl disable --now sec-collector
pct stop <ctid>
pct destroy <ctid>
```

---

## 5. Extension points (only checked, not built)

| Extension | On the WR3000? | Where to run | docking point |
|---|---|---|---|
| Suricata | no: RAM and CPU are not sufficient for IDS at line speed (S); Package availability **not confirmed** | own Linux/Proxmox host with mirror port | EVE-JSON → Collector (B) → `SecLogRecord` (`kind = ids.alert`) |
| Zeek | no (S) | Proxmox with mirror port | Zeek JSON Logs → Collector → Records/Summary |
| NetFlow/IPFIX | Exporter possibly on the router (package, RAM per flow, **not used**); `softflowd` not installed on any router today (occupied on 2026-11-18) | Exporter Router, Collector Proxmox | Flow summary → Collector `/v1/summary` (fills #4: destination ports, connection rates per client) |
| banIP | possible with small lists (S, RAM for sets **not used**); not installed on any router today (occupied on 2026-11-18) | Routers | banIP log lines via syslog (A/B); later a status call (group b), if ubus interface is available (**not used**) |
| CrowdSec | agent no (S); Firewall bouncer on the router **not used**; no `crowdsec*` package installed (occupied on 2026-11-18) | Agent on Proxmox, reading syslog from Collector | CrowdSec Alerts → Collector → Records |
| AdGuard Home | scarce (RAM, S); not recommended; on ap6 (1750E) practically impossible (S; measured 55 MiB RAM total, 12 MiB available); not installed anywhere today (occupied on 2026-11-18) | Proxmox or own host | Querylog/Statistics API → Collector Summary (fills the DNS detections without `logqueries` and without ring displacement) |
| Unbound | possible, but query log back in the ring (S); not installed anywhere today (occupied on 2026-11-18) | better Proxmox | `unbound-control stats` → Collector Summary |
| External Syslog Collector | – | Proxmox | is receiving path B |
| Local AI Analysis | no | Proxmox, local only, no data in the cloud | reads `/v1/summary` or the security routes of the integration; doesn't write anything back |

---

## 6. Dependencies and architecture

### 6.1 What we need from Enterprise Core and the Configuration Manager

| building block | For what | On this branch |
|---|---|---|
| Router ID | stable `router` in `SecLogRecord` instead of `entry_id` | **not available** |
| Router Registry | Sender allowlist (A/B), IP → Router | **unavailable**; Replacement: Config-Entry-Hosts plus `network_interfaces` |
| Capability Detection | what group b/c sources a router can (ACL, packets, remote syslog on) | **unavailable**; today only `check_capabilities` (`api.py:1563`) for the Config Flow |
| Event and Audit Scheme | common format; `SecLogRecord.v` is aligned with this | **not available** |
| Drift events | later source for VLAN, zone and firewall changes (replaces own `uci get firewall` fetch) | **not available** |

The branches `claude/enterprise-core-49ade2` and `claude/config-manager-d9fdac` exist locally. Your content was **not read**. `docs/dev/` (Configuration API) is missing on this branch.

### 6.2 Module outline

**New files** (no conversions of existing modules):

```
custom_components/openwrt_router/
  security_center.py    # SecurityCenter: PollObserver am NI-Engine, Settings, Store, Detektor-Lauf
  security_rules.py     # reine Detektoren (ohne HA-Import) → Evidence für sec_*-Typen
  security_logsrc.py    # LogSource-Protokoll, SecLogRecord, Dedup, Hochwassermarke
  security_logfmt.py    # reine Parser: logd-Remote, fw4, dnsmasq, dropbear
  security_syslog.py    # Empfangsweg A (UDP/TCP-Listener, Kappen, Puffer)
  security_views.py     # Routen /api/openwrt_topology/security/*, Prüfung wie _IntelView._check
  security_entities.py  # Flotten-Sensoren am Anker (claim_fleet), keine Entities je Client
contrib/security-collector/   # Empfangsweg B, nur Standardbibliothek, eigene Tests
tests/fixtures/security/      # Formate aus 4.9
```

**Additions** only at the end of the file in a marked block (`# --- Security Center (Phase 2) ---`):

- `api.py`:
  - `get_firewall_config` (`uci get firewall`)
  - `get_conntrack_max`
  - `get_dnsmasq_metrics`
  - `get_net_snmp`
  - `get_ipv6_neighbors` (`getHostHints`)
  - `get_wifi_scan` (`iwinfo scan`)
  - `get_nft_counters` (SSH, on request)
  - `SecurityCollectorClient`
- `const.py`:
  - `SEC_STORE_KEY = f"{DOMAIN}.security"`
  - Caps and ports
  - Prefix `SEC_TYPE_PREFIX = "sec_"`
  - Unique ID prefix `f"{DOMAIN}_fleet_security_"`
- `__init__.py`: Setup and unload of the Security Center after CS, unload before NI.

**Store:**

- `openwrt_router.security`, cap 512 KB.
- Contents: Settings, `hwm` per router, `after_seq`, hourly aggregates 48 h, collector token (redacted).
- **No** Client List: Identities come from CS.

### 6.3 Necessary hooks in existing modules (exception, Q-HOOK)

| position | Hook | Scope (S) |
|---|---|---|
| `net_engine.py` before `_run_machine` (`:968`) | `add_evidence_source(fn)`. The source returns `list[Evidence]` for `sec_*`; Errors are isolated as in `_notify` | approx. 25 lines |
| `net_rules.py` | Register thresholds of `sec_*` types (or in `DEFAULT_SETTINGS` at the end of a block) | approx. 15 lines |
| `net_rules.py` | Exclude `sec_`: from `counted_incidents`/`counts_for_router` (`:5660`, `:5675`) and from the root link (`_incident_link`/`_router_link`) | approx. 15 lines |
| `net_engine.py` | `sec_` in `_announce` (`:1817`): own event `openwrt_router_security_event` instead of `openwrt_router_incident_event` | approx. 15 lines |
| `net_events.py` / `prune_incidents` | own cap 100 for `sec_*` | approx. 10 lines |
| `coordinator.py` `_process_log` (`:1439`) | provide new raw lines capped (maximum 700, only `msg`, `time`, `source`) as `data.new_log_raw`. No second `log read` | approx. 5 lines |
| `acl_provisioning.py` | ACL v9 for group b (Q-ACL) | approx. 15 lines |

Existing incidents remain unchanged: different keys, no root, no counter and score influence, own event.

---

## 7. Planned additional load (group b)

Economical standard: **everything off** as long as the Security Center is off. When it is turned on, the values ​​below apply. There is no additional continuous poll clock: everything depends on the existing poll with cycle counter, like `DHCP_CONFIG_REFRESH_CYCLES`.

Costs: **measured** = size from the live exam 2026-11-18 (2.4), range across gateway, ap2, ap5, ap6; **(S)** = further estimated.

| Retrieval | Interval | data limit | Default | Costs per call |
|---|---|---|---|---|
| `uci get firewall` | every 30 polls (30 min) and at Start | 64 KB answer cap | **not applicable** (9.3, Q-UCI-FW) | 2-8 KB, one rpcd call (S) |
| file read `nf_conntrack_max` | every 60 polls (1 h) | 64 B | to | 5-6 B File content (measured) |
| `dnsmasq metrics` | all 5 polls | 4KB | on, only where dnsmasq is running (not on ap6) | 577-705 B as indented ubus CLI output, 26 or 30 counts (measured); via rpcd more compact |
| file read `/proc/net/snmp` | all 5 polls | 4 KiB (rpcd limit) | from | 1 279–1 506 B (measured), fits in the border |
| `luci-rpc getHostHints` (IPv6) | all 10 polls | 256KB | from | 30-145 entries with `ip6addrs` (measured); with approx. 100 B per entry (S) around 3-15 KB |
| `iwinfo scan` | **manual only** (panel button, admin) | 200BSS | from | Channel change, effect **not proven** |
| `nft -j list ruleset` (SSH) | **manual only** | 512KB | from | Text form 15 109 B on gateway, 3 084–3 100 B on the APs (measured); JSON shape larger (S, not measured); CPU Burst (S); dropbear log lines (three lines per SSH login: connection, login, end, busy) |
| Conntrack table dump | **never** | – | – | – (measured 39–517 entries) |

**Total with standard switched on** (S): Without `uci get firewall` (9.3) there are around 1 + 12 = 13 additional calls per hour and router, on ap6 without dnsmasq only 1. Today there are around 20-25 calls per poll, so around 1200-1500 per hour. The additional load is therefore less than 1%. The data volume of the two standard retrievals is measured at less than 1 KB per retrieval.

---

## 8. Scope and sequence

Estimation of rows without frontend:

| part | Code (S) | Tests (S) |
|---|---|---|
| Common Interface, Records, Dedup, Store, Settings | 450 | 400 |
| Detectors group a and docking hooks | 700 | 700 |
| Receive path A (Listener) | 350 | 350 |
| Receive path B (collector in repo and client in `api.py`) | 500 + 150 | 400 |
| Group b (calls, ACL v9) | 300 | 300 |
| Security panel tab (TS) | 600 | – |

Both ways together significantly increase the package.

**Suggestion (Q-ORDER):**

- **R1:** Interface, path A, group a detectors, hooks.
- **R2:** Path B (Collector); the interface is then ready.
- **R3:** Group b with ACL v9.

None of this goes away quietly.

---

## 9. DECIDED and QUESTION

### 9.1 DECIDED (small, can be overtuned by the master)

- **D-PREFIX:** new incident types with prefix `sec_`. `incident_area` gives `None` (`net_rules.py:5453`), so no influence on the health score.
- **D-REUSE:** Where NI already has an incident, the Security Center refers to it and does not create a new one. Affected are `system_reboot`, `wifi_auth_failures`, `wifi_auth_wave`, `wifi_mass_disconnect`, `dhcp_conflict`, `system_conntrack_jump`.
- **D-OBSERVER:** The Security Center is a `PollObserver` on the NI engine like CS. There is no second coordinator listener and no second `log read`.
- **D-NODB:** no own client database. Identity, times and change come from CS; the store only holds aggregates and incident references.
- **D-OFF:** Everything is off by default (`log_path: "off"`). Any detection reports “unavailable” as long as its source does not provide anything.
- **D-PORT:** Default port 5514/udp (TCP optional), Collector API on 5515/tcp.
- **D-MODULES:** The listener is in `security_syslog.py` because it works in-depth. The collector client is in the marked block in `api.py` because all outgoing calls belong there.
- **D-RECORD:** `SecLogRecord` v1 with Dedup key and high water mark per router; exactly one path active.
- **D-TRUST:** Syslog data alone never results in “confirmed”.
- **D-COLLECTOR:** `contrib/security-collector/`, standard library only, own tests, not in HA package.
- **D-NOLOAD:** no Conntrack dumps, no periodic WLAN scan, no SSH query in the poll.
- **D-ENTITIES:** no entities per client. There are two sensors on the fleet anchor: active safety alerts and log path status.
- **D-WORDING:** “hint” and “hypothesis”; “confirmed” only with measured evidence.
- **D-SCHEMA:** The record format has a version and will later be aligned with the Enterprise Core event schema.

### 9.2 QUESTION

- **Q-HOOK:** Allow small marked hooks in `net_engine.py`, `net_rules.py`, `net_events.py`, `coordinator.py` (6.3, approx. 85 lines)? Without it, the Security Center cannot enter incidents into one engine.
- **Q-EVENT:** `sec_*` with its own bus event and its own counters, or count in the existing ones?
- **Q-CAP:** own cap 100 for `sec_*` in the shared store?
- **Q-SYSLOG:** Enable remote syslog on the routers? Commands and return path are in 4.10.
- **Q-FWLOG:** Firewall logging (gateway, wan zone, `log_limit`)?
- **Q-DNSLOG:** dnsmasq query log? Risk: ring displacement.
- **Q-STREAM:** ubus event stream (subscribe)? uhttpd crash is known.
- **Q-FLOW:** full conntrack table or flow export?
- **Q-ACL:** ACL v9 for group b: `nf_conntrack_max`, `/proc/net/snmp`, dnsmasq `metrics`. An ACL deploy writes a file to the router and restarts rpcd.
- **Q-UCI-FW:** `uci get firewall` retrieve regularly (every 30 min)?
- **Q-NFT:** nft counter via SSH on request?
- **Q-SCAN:** ​​`iwinfo scan` only manually?
- **Q-TLS:** Transport to Collector?
- **Q-PROXMOX:** Set up Collector-LXC on Proxmox? Commands and return path are in 4.10.
- **Q-ORDER:** Order of releases?
- **Q-NI-LOG:** `log read` reduce the NI when the receive path is active?
- **Q-LIVE:** Live read checks for everything “not occupied” by the master after release, read only.
  - **As of 2026-11-18:** Router part running on gateway, ap2, ap5, ap6 (results in 2.4); HA-OS part open.
  - **Router**, one each of the roles gateway, AP, repeater:
    1. `uci show system | grep -E 'log_|hostname'`
    2. `ls /etc/init.d/ | grep -E '^log$'`
    3. `ps w | grep -E 'logd|logread' | grep -v grep`
    4. `uci show firewall | grep -E '\.(log|log_limit|counter)='`
    5. `uci show dhcp | grep -E 'logqueries|logfacility|logdhcp'`
    6. `ubus list | grep -E '^dnsmasq|^hostapd'`
    7. `ubus -v list | grep -A20 '^.dnsmasq'` (method list only)
    8. `ubus call dnsmasq metrics` (object name from step 6; read only)
    9. `cat /proc/sys/net/netfilter/nf_conntrack_max`
    10. `cat /proc/net/snmp | wc -c`
    11. `ip -6 neigh | wc -l`
    12. `ubus call luci-rpc getHostHints | grep -c ip6addrs`
    13. `nft list ruleset | wc -c`
    14. `logread | grep dropbear | tail -n 5`, masked before distribution; Format of failed attempts, only if available
    15. `logread -e 'uhttpd|rpcd' | tail -n 5`
    16. `apk list -I 2>/dev/null | grep -E 'conntrack|softflowd|banip|crowdsec|adguard|unbound'`
    17. `ubus call network.interface dump | grep -c dns-server`
  - **HA OS**, host read access, read only: `docker inspect homeassistant --format '{{.HostConfig.NetworkMode}}'`. This shows whether Core is running on the host network.

---

### 9.3 Decisions of the Master (2026-11-17)

These decisions replace the recommendations in 9.2 and divergent statements in sections 6 to 8.

| Question | decision |
|---|---|
| Q ORDER | R1 (interface, path A, detectors group a, hooks), then R2 (path B, collector), then R3 (group b with ACL). In R1 the selection of the log path is already visible; Path B is listed there as “not yet available”, not hidden |
| Q HOOK | Allowed, but only in level 4 (after merging Enterprise Core), purely additive and marked. Tests must prove that without an active security center, every existing incident, every counter and every sensor value remains unchanged. Check beforehand whether the Enterprise Core event bus eliminates some of the hooks |
| Q EVENT | `sec_*` with its own event via the `CoreEvent` schema and its own counters; do not count in the existing counters |
| Q-CAP | Own cap 100 for `sec_*` |
| Q STREAM | No. No ubus event stream as long as uhttpd crash is known |
| Q-FLOW | No. No full conntrack table, no flow export; only extension point |
| Q-UCI-FW | No. No own regular `uci get firewall`; Firewall configuration and changes come from Configuration Manager snapshots and drift events. The retrieval is therefore no longer necessary in 6.2 and 7 |
| Q-NFT, Q-SCAN | Only manually at the request of an admin via Enterprise Core's Guard, not in R1; later option |
| Q-TLS | Collector API with mandatory tokens; TLS supported and recommended, can be switched off in pure LAN operation with a clear message. By default, the collector does not listen on all interfaces |
| Q-NI-LOG | For now, no. The `log read` from Network Intelligence remains unchanged, even with the receiving path active (possible savings see 4.8) |
| Q-ACL | The rights for group b go to the tiered ACL of Enterprise Core (can be activated individually for each capability), no separate ACL v9 here. When deploying, the user decides whether they go to the router

**Still open to the user** (changes to his devices are presented in a bundle; none of them are carried out beforehand): Q-SYSLOG, Q-FWLOG, Q-DNSLOG, Q-PROXMOX, Q-LIVE (only the HA-OS part; the router part is done on 2026-11-18, 2.4).

---

## 10. Read and not read

**Read:**

- `coordinator.py` (`_async_poll`, `OpenWrtCoordinatorData`, `_ingest_log`, `_process_log`)
- `const.py`
- `api.py` (the methods mentioned in 1.1, `check_capabilities`, `get_dhcp_config`, comments `:1889-1891`, `:4651`)
- `acl_provisioning.py`
- `log_parser.py`
- `net_events.py`
- `net_rules.py` (`DEFAULT_SETTINGS`, `AlarmMachine` core locations, `detect_reboot`, `detect_conntrack`, `detect_dhcp`, `decline_cause`, `finding_evidence`, `ROOT_TIERS`, link, area and counting functions)
- `net_engine.py` (`PollFacts`, `PollObserver`, `ingest`, `_run_machine`, `_announce`, `claim_fleet`/`withdraw_fleet`)
- `net_entities.py:1-130`
- `client_history.py` (Model, Limits, Store)
- `client_engine.py` (Structure, Settings, Unload)
- `topology_panel.py` (Routes, `_IntelView._check`)
- `client_views.py` (routes)
- `topology_ports.py:245-284`
- `diagnostics.py`
- `__init__.py` (RuntimeData, Setup, Unload)
- `ubus_stream.py:1-70`
- Tests: `tests/test_log_parser.py:1-140`, `tests/test_net_infra.py:235-275`, `tests/test_poll_no_ssh.py:1-20`; Grep about `tests/` and `scripts/mock_router.py`
- Documentation: `docs/network-intelligence.md`, `docs/realtime-rca.md`, `docs/plans/2026-11-16-client-stability.md`

**Not read** (statements on this are deliberately missing):

- `fleet.py`, `dhcp_health.py`, `mac_utils.py`, `oui.py`, `issues.py`, `extended_sensors.py`, `device_tracker.py`, `client_entities.py` (head only)
- Remainder of `ubus_stream.py`
- `tests/test_net_rt_log.py`, `test_net_rt_scenarios.py`, `test_net_wifi.py` (Grep only)
- Frontend
- Branches `claude/enterprise-core-49ade2` and `claude/config-manager-d9fdac`

### Sources outside the repo

Checked:

- OpenWrt `package/system/ubox/files/log.init` (raw.githubusercontent.com, openwrt/openwrt, branch main)
- ubox `log/logread.c` (openwrt/ubox, branch master)
- firewall4 `templates/ruleset.uc`, `templates/zone-verdict.uc`, `templates/rule.uc`, `root/etc/config/firewall`, `ucode/fw4.uc` (openwrt/firewall4, branch master)
- OpenWrt `package/network/services/dnsmasq/files/dhcp.conf` and `dnsmasq.init` (branch main)

**Status master/main, not checked against the 12/25 day.**

Live read check 2026-11-18 (router part of Q-LIVE): Outputs per device as a text file outside the repo, not checked in because they contain real identifiers. The sections IDENT to INTERFACE DUMP SHAPE were read; the WiFi sections of the same files are not part of this plan and have not been evaluated.

Unavailable:

- `openwrt.org` (Bot Protection): Pages `system_configuration`, `log.essentials`
- dnsmasq-upstream-git (`cache.c`, `ubus.c`; login lock)

HA:

- `contributors.home-assistant.io/os/operating-system/` and `/networking/`: no statement about the host network or ports of the core container.
- Developer blog, 25 latest posts (index now at `contributors.home-assistant.io/blog/`). Relevant for later construction:
  - “DeviceInfo is now a dataclass” (2026-10-13): only keyword construction; `via_device` → `via_device_id`.
  - “Deprecated device info constants” (2026-11-10).
  - “Config entry functions now return None” (2026-10-23): Custom integrations are allowed to continue to deliver `bool`.
  - “Repair issues can belong to a config entry, and be refreshed” (2026-10-28): for notes such as “remote syslog not active”.
  - No contribution to list sockets, store, coordinator or HTTP views.
