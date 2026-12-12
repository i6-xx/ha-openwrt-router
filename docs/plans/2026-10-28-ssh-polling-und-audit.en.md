[English](2026-10-28-ssh-polling-und-audit.en.md) · [Deutsch](2026-10-28-ssh-polling-und-audit.md)

# Plan: Disable SSH logins in the poll (N2) and audit according to v1.38.2

<!-- Ablage: docs/plans/2026-10-28-ssh-polling-und-audit.md · wird im Branch fix/ssh-polling mit dem
     ersten PR committet. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens;
     Router werden mit ihren SSH-Profilnamen (openwrt = Gateway, ap2, ap4 = Dumb-APs) genannt. -->

## Status

- **Status:** 2026-10-28 · **Phase:** 1.39.0 released and installed, hardware checks mostly completed
- **Branch/PR:** **merged:** #37 (`5372d12`, v1.38.3), #38 A1 (`abf9e86`, v1.38.4), #39 A2 (`225ab22`, v1.38.5), #40 A11 (`85d93b4`, v1.38.6) on 2026-10-27, #41 A16 (`fadcca6`, v1.38.7), #42 A17 (`50bf5ae`, v1.38.8) and #43 A4 (`917cbb4`, v1.38.9) on 2026-10-28, Collective release #45 (`df78515`, v1.39.0) with A5 (includes PR #44), A13, A14, A3, A12, A6, A7, A9, A10, A8 on 2026-10-28
- **Completed:** B3 (evaluation of rpcd measurement ACL v6, see test report), audit (a)–(c), release and E1, E3–E6 (2026-10-27), P1–P6 implemented (1.38.3, review without open findings, PR #37), A1 implemented (1.38.4, PR #38), A2 implemented (1.38.5, PR #39), A11 implemented (1.38.6, PR #40), A16 implemented (1.38.7, PR #41, installed, AK6 fulfilled on the gateway), reviews A1, A2, A11 and A16 including fixes completed, AK1–AK7 fulfilled, A17 implemented and merged (1.38.8, PR #42, review findings resolved, hardware proof provided), A4 implemented and merged (1.38.9, PR #43, review findings fixed, hardware proof provided), A3, A5-A10, A12-A14 implemented on `release/1.39.0` (reviews A3, A5, A12, A13 and batch A6/A7/A9/A10 incl. fixes completed), 1.39.0 merged, published and installed via HACS, Hardware tests A3, A5, A6, A7, A8, A9, A10, A12, A14 · **Open:** Panel as non-admin (A13), follow-up points in `TODO.md`
- **Blocker:** –
- **Next step:** open exams from `TODO.md` (“After installing 1.39.0”) – Panel as non-admin in the browser

## Problem and target behavior

Since v1.38.2, Home Assistant logs in to each poll multiple times using a password via SSH
Router on, even though ubus works and ACL v7 is active. Measured on 2026-10-27 (reading,
`logread`): Gateway `openwrt` 6 logins per minute (7 every 10 minutes if LLDP is added),
`ap2` and `ap4` 5 each per minute, all from the same source (the HA host). The dropbear lines
fill the router's log buffer (APs: 150 of 622 lines) and displace the router log
the sensor reads “Router Log”. Secondary finding: the sensors “Storage space *” and “Temporary
Memory *” is set to 0.0 on all routers because the SSH path uses a command that
BusyBox doesn't know.

After that: As long as ubus is working, a normal poll does not open an SSH connection. WAN counter,
Storage space, tmpfs and bridge FDB come via ubus (all allowed with today's ACL v7, none
ACL change). As today, data that is only available via SSH (LLDP) is sent at most every 600 s
fetched. If ubus fails, SSH remains the fallback, but then with one connection per poll
the poll is closed. The memory sensors show the real values.

**Non-targets:** ~~ACL v8 (no new ACL paths required)~~ (repealed by E7, see A16), host key check for SSH (product decision,
see E2, own package later), changes to the panel, new entities.

## Acceptance criteria

- [x] AK1 A full coordinator poll against a `OpenWrtAPI` with mocked ubus (all calls
      successful, even with empty but valid answers for FDB and ARP) calls `asyncssh.connect`
      not once.
- [x] AK2 `get_wan_status` delivers `rx_bytes`/`tx_bytes` from `network.device status` (device =
      `l3_device` of the WAN interface); this fails with MethodNotFound, from `file read
      /sys/class/net/<dev>/statistics/*` (`data` field read correctly). SSH only if both ubus ways
      are not allowed.
- [x] AK3 `get_disk_space`/`get_tmpfs_stats` deliver the values from `system info` (`root`/`tmp`, KiB)
      without additional call; Sensors show e.g. B. on the gateway overlay ≈ 3.3 MB total instead of 0.0.
      If the fields are missing (old OpenWrt), the SSH route runs with `df -Pk` (BusyBox compatible), at most
      every 600 s, in between from the cache.
- [x] AK4 `get_bridge_fdb` reads `brforward` via `file read` with `base64: true`; an empty one, but
      valid ubus response does not trigger SSH attempt; SSH only if ubus access is blocked
      or fails (ACL, method, timeout, broken response). ARP analogue.
- [x] AK5 Within a poll, all SSH commands use the same asyncssh connection
      (`connect` once per poll); at the end of the poll and when unloading it is closed; one
      A connection closed on the server side will be re-established once with the next command.
- [x] AK6 hardware after installation (reading): per router ≤ 1 dropbear login per 10 minutes (LLDP
      at the gateway), none in the normal poll; the router log shows dnsmasq/hostapd lines again instead
      dropbear; rpcd `VmRSS` for ≥ 1 h without an increase (comparison: B3 values ​​below).
      *Complies with 2026-10-28:* APs with 1.38.3 (0 per poll, memory flat over 65 min), gateway with
      1.38.7/ACL v8 (0 per poll, only the LLDP query every 10 min; log below).
- [x] AK7 `checks.py --ruff-ci` green, CI green, independent review without open P0/P1.

## Findings in the code (verified 2026-10-27 on v1.38.2 and on hardware, reading)

- `api.py:1596-1606` – `_call("file","read", …)` delivers `{"data": "…"}`; the code checks
  `isinstance(rx_result, str)` → always `None` → `api.py:1611-1616` gets the counters via SSH
  (`cat /sys/class/net/<if>/statistics/…`) in **each poll**. The two ubus calls are running
  anyway (two unsuccessful calls per poll). Hardware: `network.device status {"name": "wan"}`
  returns `statistics.rx_bytes/tx_bytes` (gateway, `l3_device` = `wan`, devtype `dsa`); ACL v6
  **and** v7 allow `network.device status` and `/sys/class/net/*` read (`git show
  v1.37.4:scripts/ha-openwrt-router.json`).
- `api.py:3454` and `api.py:3533` – disk/tmpfs call `_call_file_read_shell` (`api.py:3612-3652`)
  which takes direct SSH **without trying ubus**. Command `df -B 1048576`: BusyBox 1.37
  All three routers answer `df: unrecognized option: B` (rc 1) → empty stdout →
  `_default_disk_space()`/`_default_tmpfs()` → Sensors 0.0. Two useless SSH logins each
  Poll. Hardware: `ubus call system info` supplies `root` and `tmp` with `total/free/used/avail` in
  KiB (Gateway `root.total` 3328, `tmp.total` 119784 = `df -k /tmp`); `get_router_status`
  (`api.py:1337`) calls `system info` every poll anyway.
- `api.py:4016-4035` – brforward via `file read` **without** `base64: true`; the answer is empty
  (Hardware: 43 bytes without, 1872 bytes with `base64`), `_parse_brforward` returns `{}` →
  `api.py:4038-4071` SSH fallback with **two** logins (port map, brforward). rpcd offers
  `read` with `base64` (`ubus -v list file`). The ACL pattern `/sys/class/net/*` covers
  `/sys/class/net/br-lan/brforward` from: rpcd `session.c` checks with `fnmatch(…, FNM_NOESCAPE)`
  without `FNM_PATHNAME`, `*` therefore fits over `/` (source read, status master).
- `api.py:2418-2443` – `_asyncssh_exec_once` opens a new connection **per command**
  (`asyncssh.connect`, `known_hosts=None`) and then closes it. There is no reuse.
  `async_close` (`api.py:949`) does not know an SSH connection.
- `api.py:3866-3952` – LLDP: Cache 600 s (`LLDP_REFRESH_INTERVAL`), then an SSH command
  (`lldpcli`), only if lldpd is running (Gateway: yes). This is the “7 instead of 6” every 10 minutes and remains.
- `api.py:4096-4100` – ARP: `file read /proc/net/arp` works (hardware: 4139 bytes, i.e. on
  4 KiB limit cut off by rpcd, entries still remain → no SSH). Additional finding for
  Part 2: large ARP tables are truncated.
- Total per poll today: WAN 1 + Disk 1 + tmpfs 1 + FDB 2 = 5 (APs, measured 4.9/min). Gateway 6:
  the sixth registration is not yet assigned in the code (**assumption**, see candidates
  test protocol). AK1 (0 connections per poll against the mocked ubus) and the hardware measurement
  AK6 cover this case regardless.
- `coordinator.py:702-744` – Disk, tmpfs, FDB and ARP are fetched **every poll** (no own
  interval); `coordinator.py:1038` sets 300 s in SSH fallback.

## Components and data flow

```mermaid
flowchart LR
  R1["Router: network.device status {name: l3_device}"] --> A1["api.py: get_wan_status"] --> C1["coordinator: wan_status, wan_traffic"] --> E1["WAN-Download/-Upload"]
  R2["Router: system info (root/tmp)"] --> A2["api.py: get_router_status merkt root/tmp"] --> A3["get_disk_space / get_tmpfs_stats"] --> C2["coordinator: disk_space, tmpfs"] --> E2["Speicherplatz *, Temporärer Speicher *"]
  R3["Router: file read brforward base64"] --> A4["api.py: get_bridge_fdb"] --> C3["coordinator: port_fdb_map"] --> E3["Topologie: Port-Zuordnung"]
  S["asyncssh: eine Verbindung je Poll"] -. nur Fallback / LLDP .-> A1 & A3 & A4
```

Affected files: `api.py`, `coordinator.py` (sharing SSH connection at poll end),
`const.py` (interval constant), `tests/test_api.py`, `tests/test_api_port_parsers.py`,
`tests/test_ssh_transport.py`, `tests/test_coordinator.py`, new test `tests/test_poll_no_ssh.py`,
`CHANGELOG.md`, `manifest.json`.

Poll costs (per router, 60 s): ubus calls **decrease** by one (WAN: 1 `network.device status`
instead of 2 `file read`), disk/tmpfs cost 0 instead of 2 SSH, FDB remains at `list` + n×`port_no` + 1
`read` (already like this today, only the last read is empty), answer ~1.9 KB instead of empty. SSH: 0 instead
5-6 per poll. ACL change: **no** (v7 remains; v6 is also sufficient).

## Alternatives

| option | Advantages | Disadvantages |
|---|---|---|
| A (recommendation) use ubus sources that already allow ACL v6/v7; SSH only fallback with one connection per poll | no rpcd restart, fewer ubus calls than today, memory sensors are being repaired | `system info` only returns `/` and `/tmp` (no further mounts; the mount list was previously empty anyway) |
| B ACL v8 with `file exec` for `df`/`lldpcli` | everything via ubus, including LLDP | rpcd reboot on each router, `file exec` had memory leaks (PR #21), Product Decision |
| C only extend intervals (Disk/tmpfs/FDB every 10 min via SSH) | smallest intervention | does not fix the 0.0 values, password logins continue, log continues to be noisy |

**Recommendation:** A. It does not need ACL change, reduces router load and achieves the goal
“no SSH login in normal poll” complete; LLDP remains the only, rare SSH path.

## Risks and Compatibility

- HA-Floor 2026.2.0: no new HA APIs. asyncssh ≥ 2.22 (manifest) has `is_closed()`.
- OpenWrt: `system info` with `root`/`tmp` from 21.02 (procd); older routers use the SSH route
  `df -Pk` (POSIX format, works on BusyBox and GNU). `network.device status` with `name`
  has been around since netifd July 19th. `file read` with `base64` since rpcd 2016. If something is missing, it takes effect
  previous fallback.
- Semantics WAN counter: currently `/sys/class/net/<logischer Name>`, future `l3_device`
  (with PPPoE `pppoe-wan` instead of the physical port → payload without PPPoE overhead). Small
  Shift of download/upload values, mention in CHANGELOG. The interface name in
  `wan_status` remains the logical name, so `_compute_wan_traffic` retains its base.
- Memory sensors jump from 0.0 to real values ​​(long-term statistics), mention in CHANGELOG.
- SSH fallback router (ubus blocked): instead of n connections per poll, one; dropbear thinks she is
  Duration of the poll (seconds). No behavior beyond the poll.
- Multiple routers: unchanged, each API instance has its own connection.
- `unique_id`/Registry: no change. No config entry migration.

## Work packages (Part 1, N2)

| ID | role | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| P1 | OpenWrt | WAN counter from `network.device status {name: l3_device}`; Fallback `file read` with `data` field; SSH only if both ubus paths are blocked | `api.py`, `tests/test_api.py` | – | S | Tests: Counter from device status; from file read; empty/broken response → `None` without SSH; MethodNotFound both ways → SSH (previously red) |
| P2 | OpenWrt | `get_router_status` remembers `root`/`tmp`; Disk/tmpfs from it without calling; SSH way `df -Pk` with BusyBox parser and 600s cache (`SSH_SLOW_REFRESH_INTERVAL`) | `api.py`, `const.py`, `tests/test_api.py` | – | S | Tests: Values ​​from `system info` (KiB→MB, percent); without fields SSH `df -Pk` exactly once every 600 s; `df -B` no longer appears anywhere |
| P3 | OpenWrt | brforward with `base64: true`; SSH only with the exception of the ubus route, not with an empty FDB; ARP as well | `api.py`, `tests/test_api_port_parsers.py` | – | S | Tests: Parameter `base64` set; empty valid answer → `{}` without SSH; AuthError → SSH |
| P4 | OpenWrt | reuse asyncssh connection per API instance (`_ssh_conn`, lock, rebuild on closed connection), `async_release_ssh()` and close in `async_close()`; Password continues only as `connect` argument | `api.py`, `tests/test_ssh_transport.py` | – | M | Tests: two commands → one `connect`; closed connection → a new establishment; `release`/`close` close; existing transport contracts (key retry, timeout, binary data, detached) green |
| P5 | HA | Coordinator releases the SSH connection at the end of each poll (`finally`), including `UpdateFailed`; AK1 test: complete poll without `asyncssh.connect` | `coordinator.py`, `tests/test_coordinator.py`, `tests/test_poll_no_ssh.py` | P1–P4 | S | AK1 test before red (today 5-6 compounds), then green; Release hook also in error path |
| P6 | Documentary/Release | CHANGELOG 1.38.3 (Fixed: SSH logins, storage sensors 0.0, FDB via ubus; Changed: WAN counters from `l3_device`), manifest, plan status | `CHANGELOG.md`, `manifest.json`, this plan | P1-P5 | S | Review without P0/P1, then approval for merge and release by the user |

**PR cut:** a PR `fix/ssh-polling` = P1–P6 → Release 1.38.3 (after release). The
Audit packages (part 2) get their own branches/PRs, stacked on `origin/main` after the merge.

## Part 2: Audit after v1.38.2

Three independent, read-only agents checked in parallel (2026-10-27 evening, as of
`7d77f0f`): (a) N1, N3-N5, Config-Flow/Reauth/Device-Tracker, (b) N6-N11, `lte`/`modem`-WAN,
Poll path, recorder load, sensor values, (c) topology across multiple routers, panel/API view,
Diagnostics, blocking calls, HA deprecations. PRs #33-#36 have `config_flow.py` and
`device_tracker.py` not touched; **None of the findings N1, N3–N11 are resolved.**
Rows apply to `7d77f0f`.

### Findings (a) and (b)

**P1**

- **N1 reauth loop for incorrect password** – verified (code + throwaway script).
  `api.py:1136-1144` catches the login error in `test_connection()` (“Continue anyway”),
  `api.py:1287-1296` turns the denied `system/board` into default values; `config_flow.py:474-489`
  considers the access data to be valid, `__init__.py:274-276` throws during reload
  `ConfigEntryAuthFailed` → new Reauth. The initial setup with an incorrect password will be the same
  accepted (`config_flow.py:220-222` unreachable). `config_flow.py:650-660` closes the
  temporary API not (rpcd session per attempt, TTL 600 s).
  Additionally **NEW-A1 (P2)**: `login()` turns every `OpenWrtResponseError` into `OpenWrtAuthError`
  (`api.py:1019-1028`), i.e. reauth dialog with HTTP 500, missing rpcd, broken JSON.
  **NEW-A3/A4 (P3)**: `OpenWrtRpcdSetupError` is never thrown (`api.py:307`, handler
  `config_flow.py:544, 582` dead); the `get_router_info` fallback only works unauthenticated.
- **N3 hostapd interface list permanently cached, even empty** – verified (code + script).
  `api.py:2060-2062`, `api.py:2128-2129` (“Cache the result (even if empty)”); only reset in
  `async_close()`. WLAN activated later (guest switch) does not provide clients, AP sensors
  (`api.py:1757`) and channel plan remain incomplete until reload.

**P2**

- **N4 Tracker availability depends on claim owner** – verified. `device_tracker.py:134`
  inherits `CoordinatorEntity.available` (= owner's `last_update_success`), `_find_client`
  (`173-195`) but searches on all routers. A failed owner poll (AP restart)
  also makes clients `unavailable` that are currently hanging on another AP; `person` → `unknown`.
- **N5 no restore from entity registry** - verified. `device_tracker.py:87-117`
  creates entities only from `coordinator.data.clients`; HA writes for registered, not
  created entities `unavailable`/`restored: true`. After HA restart, clients are absent
  `unavailable` instead of `not_home` (see finding 13 of the old plan). Prototype: `fritz`, `asuswrt`.
  **NEW-A5 (P3)**: `name` falls back to the MAC when absent (`device_tracker.py:197-205`).
- **N6 update function ineffective** – verified. `coordinator.py:281-285` initialized
  `updates_available` only; `button.py:248-251` discards the result of `get_available_updates()`;
  `api.py:4228-4232` reads `/tmp/opkg_list`, which writes nothing; `api.py:4318-4333` just calls
  `opkg` (no `apk`, OpenWrt 25.x) and still reports “initiated”. → Decision **E3**.
- **N7 Diagnostics unredacted** – verified. Only keys with substrings are redacted
  `password|token|ubus_rpc_session|secret|key|auth` (`const.py:217-224`, `diagnostics.py:138-148`)
  and `dhcp_leases`/`arp_table`/LLDP IDs (`diagnostics.py:60-84`). Unedited: `config.host`,
  `config.username`, `router_info.hostname/mac`, `wan_status.ipv4`, `clients[]` (MAC, IP,
  Hostname, SSID, Signal…), `wifi_radios[].bssid/ssid`, `ap_interfaces[]`/`sta_interfaces[]`
  (BSSID/MAC), `network_interfaces[].ipv4_addr`, `ddns_status[].domain/ip`, sticky/weak/
  Unstable lists. → Decision **E4**.
- **WAN names `lte`/`modem`/`umts`** – verified. `const.py:114` only knows `wan`, `wan6`,
  `pppoe-wan`, `wwan`; Otherwise, `api.py:1560-1570` takes “first interface up” (usually `lan`).
  Consequences: LTE gateway is considered “without WAN” (PR #36), dumb APs report `wan_connected = True`
  (`api.py:1630`) and query DDNS in every poll (`coordinator.py:645-652`). → Decision **E5**.
  Note for P1: Default route is not suitable as a criterion, dumb APs have them via `lan`.

**P3**

- **N8** Interface byte/rate sensors always 0: `network.interface dump` has no `statistics`
  (`api.py:3684-3685`), the test fixture (`tests/conftest.py:132,140`) invents the key.
  Source: `network.device status` (a call that `get_port_stats` is already making today).
- **N9** Recorder: volatile attributes per poll – `switch.py:194-202` (`clients[]`, `dhcp_expires`
  as remaining time), `sensor.py:146-177` (`uptime_*`, `clients[].signal`), `sensor.py:1325-1333`
  and `binary_sensor.py:65-75` (`last_seen` per poll), `device_tracker.py:258-271`.
  `_unrecorded_attributes` only in `topology_entities.py:83`. Remedy: Class attribute per entity.
- **N10** Poll offset: `__init__.py:323-326` counts its own entry → all entries
  get the same offset `((N-1)·60)//N`; Poll 2 can be a switch refresh, which then
  waits until 45 s (`coordinator.py:546-551`, `switch.py:215`).
- **N11** 300s fallback interval: `coordinator.py:1021-1038` sets it once (latch), the
  Throttling `1050-1064` overwrites it with 120/60 s; After the ACL is repaired, 300 seconds remain
  to reload. Remedy: Derive interval per poll from `uses_ssh_fallback` and `_throttled`.
- **NEW-B3** Event “WAN Connected” reads `ipv4_address`/`address`, delivers `get_wan_status`
  `ipv4` (`coordinator.py:1629-1631`) → Detail always empty.
- **NEW-B5** Coordinator-catch-all only catches five exception types (`coordinator.py:995-998`);
  others (OSError, IndexError ...) bypass `_record_failure` → failure counter/fleet repairs silent.
  Assumption (no trigger proven), fix small.
- **NEW-B6** rate sensors deliver 0.0 instead of `unknown` for stale cache (`coordinator.py:719-721`,
  `889-903`); today covered by N8.
- **NEW-B7** `disk_free`/`tmpfs_free` without `state_class` (`sensor.py:373-378, 410-415`),
  Radio sensor “dBm” without `SIGNAL_STRENGTH`; `CPU_HISTORY_MAX_POINTS` assumes 30 s.
- **NEW-A2** Auth backoff only takes effect after `_ensure_fresh_token()` (`api.py:4573` vs. `4581-4588`):
  one login attempt per poll despite backoff.
- **ARP at 4 KiB limit** (own findings, hardware): `file read /proc/net/arp` delivers 4139 bytes;
  rpcd reads files of no size with a 4 KiB read. Large tables lose entries
  (`luci-rpc getHostHints` is allowed in ACL v7 and would be the full source).

**Suggestions (not planned, only with decision):** Uptime sensor as `TIMESTAMP`
(boot time) instead of a string accurate to the second (`sensor.py:143, 1244-1275`; stable state,
no recorder line per poll, but changes the display). `device_tracker.py:293-308`
overwrites `ScannerEntity.device_info`, which is in the core `@final` (works, prone to breakage).

### Findings (c) Topology, Panel, Diagnostics, Deprecations

Method: Code reading plus two throwaway scripts against `topology_mesh` with synthetic data
(not real addresses); `tsc --noEmit` in frontend: 0 errors. Blocking calls in
Event loop: none found. HA deprecations: no open (the `async_get_device` relapses
are behind `getattr`). Panel refcount and frontend timer clean.

**P1**

- **C1 LLDP chain is destroyed by DHCP heuristics and switch inference** - verified (script).
  `topology_mesh.py:567-569` locks heuristic edges only for the same router pair (`:479-480`),
  not for routers that already have an LLDP uplink from another router;
  `topology_mesh.py:906-911, 951-958` also regroups LLDP-`router_uplink` edges
  `gateway_port`. Chain GW → AP2 → AP4 with gateway DHCP lease for AP4 and FDB of both APs
  `lan3`: additionally `lan_uplink GW→AP4 (dhcp_ip)`, then `switch:GW:lan3` replaces both
  Uplinks, the LLDP edge GW→AP2 disappears, AP4 hangs in the panel on the switch (`api.ts:685`: last
  edge wins). This is the “known structural candidate” from the skill, now occupied.

**P2**

- **C2 gateway role attached to `wan.connected`** - verified (script). `topology_mesh.py:74-76`
  turns a WAN-failed gateway into an “AP”; `:547-551, :768` will then not find a gateway →
  0 edges, no WAN/Ping/DDNS enrichment (`:1377-1399`); Frontend takes `routerNodes[0]`
  (`api.ts:586`). Exactly during a fault the panel shows an incorrect topology.
- **C3 Outdated data from an offline router wins during client dedupe** – verified (script).
  `topology_mesh.py:1221` only writes `last_update_success` to `node_status`; `:849-870`
  does not know liveness → Client with old, better signal is assigned to the offline AP.
- **C4 Diagnostics** – coincides with N7 (additionally `features.ssids`, `dhcp_pools`,
  `entry_title`); no P0, no passwords/tokens/keys in the export.
- **C5 snapshot endpoint and panel for all HA users, unredacted** - verified.
  `topology_panel.py:72` `requires_auth = True` without `requires_admin`, `:160` `require_admin=False`.
  The snapshot includes leases, ARP, FDB per port, WAN IP, DDNS, `web_url`s, everything
  Diagnostics deliberately removed, including for kiosk/family accounts. → Decision **E6**.
- **C6 topology sensors rebuild the snapshot for each attribute access and write it as
  Attribute** – verified. `topology_entities.py:112-117` (docstring “cached per call” is
  wrong, 4 builds per poll and router), `:168-178` sets `topology_snapshot` plus `interfaces`,
  `clients`, `generated_at` in the attributes; `generated_at` changes per poll → always
  State write and websocket push (~80 KB per router and poll for 60 clients). CPU not critical
  (2.7 ms for 4 routers), `_unrecorded_attributes` only protects the recorder.

**P3**

- **C7** Hostname collision (three routers “OpenWrt”) breaks LLDP matching
  (`topology_mesh.py:228, 253-256`: `chassis_name` before MAC) → only `subnet_fallback`.
- **C8** build errors are masked as empty topology with HTTP 200 (`topology_panel.py:91-94`);
  Frontend shows “No routers online” and `useAlerts.ts:29` reports “WAN offline” (critical).
- **C9** `request.app["hass"]` (`topology_panel.py:76`) is only available in HA 2026.2
  Compatibility alias → `KEY_HASS` from `homeassistant.helpers.http`.
- **C10** Panel setup after `async_forward_entry_setups` (`__init__.py:367-375`): an error there
  leaves the entry with platforms loaded in SETUP_ERROR. Assumption, fix small (try/except).
- **C11** Frontend after 401: `main.tsx:65-73` sets `_sessionExpired` for every `hass` setter
  back → request loop; `:95` does not recognize 401 in `callApi` fallback; transient error
  (`:113`) replaces the last good view. Acceptance (not reproduced in the browser).
- **C12** LLDP: second observation of the same pair overwrites the first (`topology_mesh.py:363`,
  LAG/Redundancy), `next(iter(set))` (`:431`) non-deterministic, only the first gateway becomes
  enriched (`:1399`).
- **C13** Dead code: `components/MobileView.tsx` not imported, `config={"apiBase": …}`
  (`topology_panel.py:161`) is not read, `_PANEL_VERSION` (`:42`) must be maintained manually.
- **C14** = NEW-B3 (WAN event without IP).

### Work packages (part 2)

Each package has its own branch of `origin/main` (A4 stacked on `fix/ssh-polling` because
same function), every merge with version a release. P1/P2 first with failed test.

| ID | Prior | Content | Files | decision | effort |
|---|---|---|---|---|---|
| A1 | P1 | N1 + NEW-A1/A3/A4: Allow login errors through, `get_router_info` only with MethodNotFound on defaults, `login()` does not throw ResponseError as AuthError, `_validate_input` with `async_close()`, patch flow tests `_raw_call` instead `_validate_input` | `api.py`, `config_flow.py`, `__init__.py`, `tests/test_api.py`, `tests/test_config_flow.py`, `tests/test_init.py` | – | M |
| A2 | P1 | N3: do not cache empty hostapd list; Re-discovery if a `ifname` is missing from `radios` or all `BOARD_REFRESH_CYCLES`; Reset to `set_wifi_state`/`reload_wifi` | `api.py`, `tests/test_api.py` | – | S |
| A3 | P2 | N4 + N5 + NEU-A5: `available` over all loaded coordinator; Create tracker from registry (MAC from `unique_id`, also legacy form); keep last hostname. **Risk trigger** (Claim Register) → Review mandatory | `device_tracker.py`, `tests/test_device_tracker.py` | – | M |
| A4 | P2 | WAN discovery: Names (`lte`, `modem`, `umts`, `3g`, `4g`, `5g`, `wwan*`) and `proto` (`pppoe`, `qmi`, `mbim`, `ncm`, `modemmanager`, `3g`), no more “first up interface”, `wan_found` signal for `router_has_wan` | `api.py`, `const.py`, `sensor.py`, Tests | E5 | S |
| A5 | P2 | N7: Editing according to HA convention (`async_redact_data`, exact keys), client lists on counter | `diagnostics.py`, `const.py`, `tests/test_diagnostics.py` | E4 | S |
| A6 | P2 | N6: Check button fills `updates_available` (opkg and apk), install each E3 | `button.py`, `coordinator.py`, `api.py`, Tests | E3 | M |
| A7 | P3 | N10 + N11 + NEU-B5: Offset index, derive interval per poll, catch-all → `UpdateFailed` | `__init__.py`, `coordinator.py`, Tests | – | S |
| A8 | P3 | N9: `_unrecorded_attributes` per entity class | `switch.py`, `sensor.py`, `binary_sensor.py`, `device_tracker.py`, Tests | – | S |
| A9 | P3 | N8 + NEU-B3/B6/B7: Interface statistics from `network.device status`, Stale → `unknown`, `state_class`, event key `ipv4` | `api.py`, `coordinator.py`, `sensor.py`, `tests/conftest.py` | – | S |
| A10 | P3 | NEW-A2 backoff order; ARP addition via `luci-rpc getHostHints` | `api.py`, tests | – | S |
| A11 | P1 | C1: LLDP uplinks lock heuristic edges for the destination router (not just the pair); Switch inference omits APs that are targeted by a `router_uplink` from a non-gateway. **Risk Trigger** (Edge Priority) → Review Mandatory | `topology_mesh.py`, `tests/test_topology_lldp.py`, `tests/test_topology_mesh.py` | – | M |
| A12 | P2 | C2 + C3 + C7 + C12: Gateway role = WAN configured (`proto`) or DHCP server active, `wan_connected` status only; Clients/edges offline router as `stale` and subordinate in Dedupe; Only index hostnames if they are unique across the fleet, `chassis_id` before `chassis_name`; LLDP double observation as a conflict. **Risk Trigger** | `topology_mesh.py`, `topology_diagnostic.py`, Tests | – | M |
| A13 | P2 | C5 + C8 + C9 + C10 + C11 (+C13): Panel/snapshot only for admins (E6 each, with option), build error as 500 with `meta.error` instead of empty topology, no “WAN offline” alarm with 0 routers, `KEY_HASS`, panel setup secured, 401 loop in the frontend; Rebuild Bundle (`--frontend`) | `topology_panel.py`, `__init__.py`, `frontend/topology/src/*`, `frontend/dist/*`, Tests | E6 | M |
| A14 | P2 | C6: Build and cache snapshot once per coordinator update, take `generated_at` and raw lists from the entity attributes (raw data only via the API) | `topology_entities.py`, tests | – | S |
| A16 | P1 | E7: ACL v8 with symlink paths resolved (rpcd ≥ 2026 `realpath` check); Tests with `fnmatch` against real target paths and negative list; `scripts/ha-openwrt-router.json` regenerated. **Risk trigger ACL** → Review mandatory | `acl_provisioning.py`, `scripts/ha-openwrt-router.json`, `tests/test_acl_provisioning.py` | E7 | S |
| A17 | P1 | Hotfix (finding AK6 after 1.38.7): Port assignment empty since 1.38.3 because the port number card from `file list /sys/class/net` only took `directory` entries, which are called the link targets (`../../devices/…/net/lan1`) in rpcd; now simple names regardless of type, card cached for 600 s (`BRIDGE_PORT_MAP_REFRESH_INTERVAL`), rebuild with unknown port number and after ACL reset, noted unknowns without permanent rebuild. Fewer ubus calls per poll. Review mandatory (poll path) | `api.py`, `const.py`, `tests/test_bridge_port_map.py` | – | S |

Order after N2 release: A1 → A2 → A11 → A4 → A5 → A13 → A3 → A12 → A14 → A6 → A7-A10
(small, only if risk-free). A4 is stacked on `fix/ssh-polling`, all others on `origin/main`.

## Validation plan

- **Local:** `python ~/.claude/skills/project/scripts/checks.py --repo ../ha-openwrt-router-ssh-polling --ruff-ci`
  (ruff 0.17.3 only on `custom_components/`; never format `tests/` with ruff); new tests per AC
  (see packages), red before the fix.
- **CI:** tests (Py 3.13/3.14), hateproof, hacs after PR creation.
- **Hardware (reading, only when 1.38.3 is running in HA, installation/restart only after user OK):**
  `logread | grep -c 'Password auth succeeded'` and logins per minute on `openwrt`, `ap2`,
  `ap4` (target: 0 per poll, ≤ 1 per 10 min at the gateway); Sensors “Storage Space”/“Temporary
  Memory” against `ubus call system info`; Topology port mapping unchanged; rpcd
  `VmRSS`/`VmHWM` every 5 min for ≥ 1 h (reading via SSH from `/proc/$(pidof rpcd)/status`, as in
  B3; `scripts/_dev_rss_sample.sh` only measures the HA process), comparison with B3.
- **Review:** independent (fresh agent with diff and AK1-AK5), no open P0/P1.

## Decisions

- 2026-10-27 - **Plan released** (Part 1 immediately, Part 2 in the order A1 → A2 → A11 → A4
  → A5 → A13 → A3 → A12 → A14 → A6 → A7–A10) – User.
- 2026-10-27 - **E1:** Option A without ACL change - no rpcd restart, less load, target
  fully achieved – users.
- 2026-10-27 - **E3 decided:** Fix "Check updates" (opkg and apk), "Updates
  install” no longer create – user.
- 2026-10-27 - **E4 and E6 decided:** Edit diagnostics according to HA convention; panel and
  Snapshot only for admins with option “for all users” (default off) – Users.
- 2026-10-27 - **E5 decided:** WAN discovery via extended names and `proto`, none
  “first up interface” more – users.
- 2026-10-28 - **Remaining packages as collective release 1.39.0:** A5, A13, A3, A12, A14, A6, A7–A10
  `release/1.39.0`, a PR against `main`, a merge and a release at the end after release;
  HA installation, reboot and hardware checks collected after last package - user.
- 2026-10-27 - **E7 decided:** ACL v8 adds the resolved symlink paths (`/proc/*/net/arp`,
  `/proc/*/net/nf_conntrack`, `/sys/devices/*/net/*`, `/tmp/run/ddns`), read only, no exec; rpcd off
  2026 additionally checks file ACLs against `realpath()`; At the next HA start, the integration deploys v8
  and rpcd restarts once per router – user. Also released: Merges #38 → #39 → #40 despite
  of the remaining gateway login (comes with v8).
- 2026-10-27 - **E2 (open, product decision):** SSH host key check (`known_hosts=None`).
  Suggestion: Trust-on-first-use – save the fingerprint in the config entry for the first SSH contact,
  In case of deviation, repair issue instead of silent connection. Needs config entry data and a
  Reauth-like confirmation → own package (A15, after A1), not in 1.38.3. suggestion applies,
  as long as there is no objection.
- 2026-10-27 - **E3 (open, query):** Update function (N6). Suggestion: “Check updates”
  repair (opkg and apk, result in `updates_available`), the “Install updates” button
  no longer create it - OpenWrt itself advises against blanket `opkg upgrade` (flash/dependencies),
  Integration should not trigger this blindly. Existing registry entry remains until the
  User deletes it (no registry intervention).
- 2026-10-27 - **E4 (open, query):** Diagnostics (N7/C4). Suggestion: HA convention
  `async_redact_data` with exact key quantity (`host`, `username`, `mac`, `bssid`, `ip`,
  `ipv4`, `ipv4_addr`, `hostname`, `ssid`, `domain`, `web_url`, `address`), client lists on counter
  and signal aggregates; the previous substring pass remains as a second pass.
- 2026-10-27 - **E5 (open, query):** WAN discovery. Suggestion: Name list around `lte`, `modem`,
  Expand `umts`, `3g`, `4g`, `5g`, `wwan*`, additionally `proto` in `pppoe`, `qmi`, `mbim`, `ncm`,
  `modemmanager`, `3g`; no more “first up interface” (dumb APs then report “no WAN”)
  `wan_connected` False, no more DDNS queries on APs). Default route unsuitable (APs have them
  via `lan`).
- 2026-10-27 - **E6 (open, query):** Panel and snapshot endpoint (C5). Suggestion: only for
  Administrators (`requires_admin`, `require_admin=True`), plus an option “Panel for everyone
  Users” in the configure dialog (default off) for households that need it.

## Test protocol

- 2026-10-27 v1.38.2 (before, reading): `openwrt` 6 registrations/min (18:28–18:34 constant 6, once 7),
  Clusters within 1–2 s per poll, one source; `ap2` 84 registrations 18:11–18:29 (4.9/min);
  `ap4` 150 registrations 17:58 - 18:29 (4.9/min), one source. `df -B 1048576` → rc 1 on all three.
  rpcd `VmRSS`: `openwrt` 2492 kB (HWM 2992), `ap2` 2968 kB, `ap4` 2984 kB. Sixth registration on
  Gateway: ARP excluded (ubus response not empty), candidates still open; is cleared with AK6.
- 2026-10-27 **B3** rpcd storage with ACL v6 (CSV 08:42-17:07, 316 valid rows, 5 min grid):
  all three rpcd restarted at 1:55 p.m. (ACL-v6-Deploy), then measured 3.2 hours:
  `openwrt` 2376→2440 kB (max 3020, trend −64 kB/h, second half −17 kB/h, 4–18 sessions),
  `ap2` 2884→3028 kB (trend +13 kB/h, second half −0.3 kB/h), `ap4` 2796→2944 kB (trend +18 kB/h,
  second half +1.5 kB/h). **Result: no leak with ACL v6.** Before (old rpcd processes from
  10-10 or 07:44): flat, exception `ap4` 08:42-09:02 from 3316 to 7132 kB, then restart 09:07
  (Process from 10-10, cause not clarified; then unremarkable). The ACL v7 measurement follows later
  Installing 1.38.3 (AK6).
- 2026-10-27 `fix/ssh-polling@dcd6476` - local: ruff 0.17.3 check/format clean, 1325 tests green
  (28 new, 22 of them red before the fix: WAN counters, disk/tmpfs, FDB/ARP, connection reuse,
  Coordinator hook, AK1 poll without `asyncssh.connect`) · CI: not yet run (no PR) ·
  Hardware: not tested – Gap: AK6 only after installation (see validation plan for commands)
  · Review: independent, see next entry.
- 2026-10-27 Review `dcd6476` (independent, fresh agent with diff and AK1-AK5): no P0/P1.
  P2-1: Release of the shared connection under a running command (switch/button/ACL deploy
  parallel to the end of the poll) the command would have been aborted and counted as rc 0 → fixed
  (In-flight counter, deferred release, channel without exit status = error). P2-2: at
  PPPoE/LTE reconnect is missing `l3_device`, the physical port would have under the same interface key
  generates a phantom peak → no counters as long as the interface is not active. P3: Transport error
  no longer cached in the 600 s cache, key auth gate adjusted, AK4 wording, CHANGELOG date and
  -Formulations, docstring references, test cosmetics, five additional transport tests and AK1 too
  with empty FDB/ARP tables. Then locally 1335 tests green (38 new), ruff 0.17.3 clean;
  `70a924a` pushed, PR #37 open (CI running).
- 2026-10-27 A1 `fix/auth-errors@93ea7f2` (stacked at #37) - local: ruff 0.17.3 clean, 1346 tests
  green (11 new/changed previously red: `test_connection` with ubus status 6 and HTTP 500,
  `get_router_info` only with MethodNotFound Defaults, flow end-to-end with real API, `_validate_input`
  closes, setup with ResponseError → NotReady, reauth routing for `OpenWrtRpcdSetupError`; two
  Old tests changed to the new behavior) · CI: PR #38 · Hardware: not checked – Gap:
  Reauth with wrong password in the real HA (dialog remains open, correct password loads the
  entry), `ubus call session list` without an additional session after an exam · Review:
  independent, running.
- 2026-10-27 A2 `fix/hostapd-iface-cache@c05418c` (stacked on #38) - local: ruff 0.17.3 clean,
  1353 tests green (7 new, 4 previously red: empty list redetermined after expiration, new radio interface
  triggers new investigation, `set_wifi_state`/`reload_wifi` discard the cache) · CI: PR #39 ·
  Hardware: not tested - Gap: Guest WiFi off/on via switch, clients and AP sensor of the
  Guest interfaces appear without reloading · Review: independent, see below.
- 2026-10-27 Review A1 (independent): no P0. P1: Re-login after ACL deploy caught `OpenWrtResponseError`
  not (setup error instead of repeat) → fixed; P2: `reauth_confirm`/`reauth_cannot_connect`
  showed “unknown” → “no connection” or rpcd help if the response error was wrong; P3: `system/board` note
  only once per instance (`a48eee7`, 4 new tests previously red, 1350 green). Open (P3):
  `OpenWrtRpcdSetupError` is not thrown anywhere (dead branch), if necessary remove or use in A10.
- 2026-10-27 Review A2 (independent) – **open, not yet fixed:** P1 the trigger “new
  Radio interface" never accesses the ubus paths because `_parse_wireless_status` hard `Master` and
  `_parse_iwinfo_info` returns iwinfo vocabulary, but the filter expects `ap`; Remedy: known
  Exclude non-AP modes (`sta`, `client`, `mesh`, `mesh point`, `adhoc`, `monitor`), in
  `_parse_wireless_status` `config.mode` adopt, and on *new* ifnames since the last
  Trigger determination (`_hostapd_radio_ifnames_seen`), otherwise probing per poll. P2: SSH WiFi path sets
  `RADIO_KEY_IFNAME` to the section name without `RADIO_KEY_IFNAME_IS_SECTION`; “empty re-investigation
  “keep list” also works if the result is legitimately empty (all SSIDs off) → only keep if there is an error.
  P3: Tests for `uci/apply` and SSH path of invalidation, `reset_acl_blocked()` is intended to cache
  discard. New finding (pre-existing): `_hostapd_acl_blocked` is dead because `_call` is at
  ACL lock “rpcd ACL blocks …” is thrown and the code checks for “access denied” (`api.py` ~2291).
- 2026-10-27 A11 `fix/topology-lldp-chain@124a552` (stacked on #39, PR #40) - local: ruff 0.17.3
  clean, 1358 tests green (5 new, 4 previously red) · CI: PR #40 · Hardware: not tested – gap:
  Panel shows the real cabling, snapshot has exactly one LLDP uplink edge for each chained AP
  Review: **not started yet** (risk trigger edge priority, mandatory before merge).
- 2026-10-27 Stack added: `fix/auth-errors@a48eee7` → `fix/hostapd-iface-cache` (`0d01014`,
  Conflict in `tests/test_api.py` keep both sides; a remaining separator `=======` in
  `bd956ac` removed, then 1357 green) → `fix/topology-lldp-chain` (`679a1df`, 1362 green).
- 2026-10-27 CI PR #37 red (`test (3.13)/(3.14)`): the expired df cache test set the
  timestamp to 0.0; On a freshly started runner, `time.monotonic()` is under 600 s
  Entry was considered fresh → test relative to `monotonic()` (`cc5b378`), merged through the stack.
  Additionally, the pre-existing WAN rate test with 1% tolerance (real wall clock as a divisor, once
  locally 799 instead of 800), also on `fix/ssh-polling` and merged through the stack.
- 2026-10-27 A2 review fixes `fix/hostapd-iface-cache@04f34fb`: P1 mode vocabulary (non-AP modes
  exclude, pass `config.mode` from netifd, trigger on newly reported ifnames), P2
  Section flag in SSH WiFi path and “keep list” only on failed rediscovery, P3
  Tests for `uci/apply` and SSH path, `reset_acl_blocked` discards cache; 8 new tests, 3
  converted existing ones to parser real radio forms; locally 1365 green; according to `fix/topology-lldp-chain`
  merged. Open (pre-existing, A10): `_hostapd_acl_blocked` does not recognize the ACL lock
  (“access denied” vs. “rpcd ACL blocks”).
- 2026-10-27 Review A11 (independent): no P0. P1: without gateway LLDP decided the ID sorting
  about the edge direction and therefore which AP lost its gateway edge → WAN port exactly
  one side as a directional indication, suppression only if the direction is occupied. P2: port with
  LLDP and heuristic AP → no phantom switch; second route without `gateway_port`; `chained_aps`
  against all gateways. P3: Docstrings, test cosmetics, CHANGELOG restrictions. 5 new tests
  (previously red), locally green in 1375; PR #40 updated. Not changed (pre-existing): double
  observation of the same pair (LAG) collapses onto an edge.
- 2026-10-27 PR #37 merged (`5372d12`) after user release, CI green (tests 3.13/3.14, hateproof,
  hacs); Release workflow successful, **v1.38.3** released (20:05, release text from the
  CHANGELOG); HACS refreshed via `update_information`; PR #38 moved to `main` (mergeable).
- 2026-10-27 **AK6 (Part 1)** after installing 1.38.3 and HA restart 9:07 p.m.: all three entries loaded,
  HA-Log only the root warning per router; tmpfs sensors 117.0 MB total / 0.4-0.6 MB occupied on all
  routers, disk space utilization 20.8% (`ap4`) and 21.5% (`ap2`); “Storage space total/used/free”
  remain 0.0 because the sensors calculate in GB and the overlay is 3.5 MB (P3 → A9: unit MB).
  dropbear registrations: `ap2` and `ap4` 1 each at 9:09 p.m. (LLDP initial check), then **0 per poll**
  (previously 5/min); `openwrt` **1 per poll** (previously 6/min). Debug log (two polls, then back to
  WARNING): FDB and ARP on the gateway via SSH because rpcd `file read` on `/proc/net/arp` and `brforward`
  for the HA session (“rpcd ACL blocks … cached this session”). Reading confirmed: with the
  HA session are `/proc/net/arp`, `brforward`, `statistics/rx_bytes`, `nf_conntrack`, `brport/port_no`
  denied, `/proc/cpuinfo`, `nf_conntrack_count`, `/etc/openwrt_release` allowed; the session ACL
  contains the paths. Cause: Gateway rpcd 2026.10.04 checks against `realpath()` (rpcd `file.c`), the APs
  with rpcd 2025.12.03 not. → E7/A16 (ACL v8). rpcd RSS measurement has been running since 9:08 p.m. (evaluation to follow).
- 2026-10-27 Merges after release (each after green CI, triggered by empty commit after
  Relocation to `main`): #38 `abf9e86` → v1.38.4 (20:51 UTC), #39 `225ab22` → v1.38.5 (20:54 UTC),
  #40 `85d93b4` → v1.38.6 (20:56 UTC); Release workflow successful in each case, HACS refreshed.
  Moved PR #41 (ACL v8) to `main`.
- 2026-10-27 Review A16/PR #41 (independent): no P0/P1; AK-A16.1–3 verified (all ubus file paths
  including `realpath` target covered, no new write/exec, redeploy via Dict comparison). P2: CHANGELOG
  named "both" for three things and left out WAN counter fallback, port numbers and DDNS status →
  corrected. P3: `import fnmatch` up, negative list supplemented with the `phy80211` symlink target and
  `/tmp/dhcp.leases` removed (pre-existing, intentionally not granted file, luci-rpc fallback),
  Migration test v7 file → Redeploy with rpcd restart, version specified (2026.10.04
  confirmed), non-target “ACL v8” removed from plan. Open (P3, pre-existing): `list` on
  `/var/run/ddns` is not used anywhere.
- 2026-10-27 **AK6 (Part 2) rpcd storage with 1.38.3 / ACL v7**, 14 samples 21:08 - 22:13 (every 5 min,
  reading from `/proc/<pid>/status`), no rpcd restart: `openwrt` 2484→2496 kB (max 2968 kB during
  the HA restart with up to 17 sessions, then 4), HWM 2992 unchanged, second half +22 kB/h;
  `ap2` 2968→2988 kB (second half +9 kB/h); `ap4` 3000→3032 kB (second half +22 kB/h).
  **No leak**, values ​​as for B3. AK6 fulfilled for the APs (0 SSH logins per poll); Gateway open
  until ACL v8 (PR #41) is installed.
- 2026-10-28 PR #41 merged (`fadcca6`, 00:36 UTC) after user release, CI green (hacs, hassproof,
  test 3.13/3.14, review without open P0/P1); Release workflow successful, **v1.38.7** released
  (00:37 UTC); HACS updated with `update_information` (HA was running with 1.38.6 at the time).
- 2026-10-28 **1.38.7 installed** (HACS 01:51, HA restart 01:52 after release): all three rpcd around
  01:52:47 rebooted, ACL file on all routers with the v8 patterns; three entries loaded, HA log
  only the root warning per router. Checked reading with an rpcd session on the gateway (rpcd 2026.10.04):
  `/proc/net/arp`, `brforward` (base64), `nf_conntrack`, `wan/statistics/rx_bytes`, `lan1/brport/port_no`
  provide data; `/etc/shadow` and `/proc/1/environ` remain denied.
- 2026-10-28 **AK6 (Part 3, Gateway) fulfilled** with 1.38.7/ACL v8, window 01:53-02:14 (21 polls, read per
  `logread`): `openwrt` 2 password logins (02:03:30, 02:13:30), `ap2` 2 (02:03:45, 02:13:55), `ap4` 2
  (02:03:45, 02:13:55) - exclusively the LLDP poll every 10 minutes, **0 per poll** on all three
  Routers (Gateway previously 1 per poll, with 1.38.2 6 per minute). The other dropbear lines are the
  Pubkey registrations of this exam. Router log again dominated by dnsmasq/hostapd (`openwrt` 458 of
  530 lines, dropbear 15). rpcd 21 min after reboot: `openwrt` 2448 kB (HWM 2448), `ap2` 3012 kB,
  `ap4` 3056 kB (HWM 3084), 5 sessions each.
- 2026-10-28 **Finding A17** (hardware, reading): Diagnosis `port_mapping` on all routers `device_count` 0,
  Gateway 29 unassigned devices despite 74 leases and 39 ARP entries. Debug log (API 2 min on
  DEBUG, then back): “Bridge FDB via file/read: 0 entries” on all three routers, ARP 38/14/15
  Entries, no SSH. Raw `brforward` of the gateway (1424 bytes, 89 records) results with the parser
  the integration 63 entries (lan1 17, lan2 35, lan3 11). `file list /sys/class/net` reports each
  Interface as `symlink` (name) and as `directory` (link target `../../devices/…/net/lan1`).
  rpcd 2025.12.03 and 2026.10.04; the code only took `directory` → map with link targets → filter
  rejected everything. Visible since 1.38.3 because previously the FDB always came via SSH.
- 2026-10-28 A17 `fix/fdb-port-map@4b2c506` (PR #42) - local: ruff 0.17.3 clean, 1404 tests green
  (10 new in `tests/test_bridge_port_map.py`, 8 before the fix red) · CI: PR · Hardware: Cause and
  Parser filled with real data, the fix itself has not yet run in HA - gap: after installation
  from 1.38.8 Diagnosis `port_mapping` with `device_count` > 0 on the LAN ports of the gateway and
  Debug line “Bridge FDB via file/read: N entries” with N > 0 · Review: independent, see below.
- 2026-10-28 Note: The Worktree `../ha-openwrt-router-wan-detection` (Branch `fix/wan-detection`,
  unpushed) contains an accounting commit that is replaced by `core.autocrlf=false` at `commit -a`
  changed line endings of 171 files; it is not used (deletion only with release of the
  user), A4 starts on a fresh branch of `main`. The accounting is in this PR.
- 2026-10-28 Review A17/PR #42 (independent, fresh agent with diff and AK1–AK5): no P0/P1,
  AK1/AK2/AK4/AK5 confirmed. P2 F1: remembered unknown port numbers were forced the next time
  Reconstruction overwritten → from two unknowns from different polls, a reconfiguration is required again
  Poll (AK3 injured); P2 F3: a rebuild without a dissolved member (timeouts) displaced the good one
  Map and hidden the port mapping for up to 600 s. P3 F2: Interval rebuild plus forced
  rebuilding in the same poll; Q5: `reset_acl_blocked()` went during an ongoing rebuild
  lost; F6: double record filter in two functions; F4: an overly long line in the
  Test file (not fixed, `tests/` is not formatted via ruff according to the rule, CI only checks
  `custom_components/`). Fixed in `2e71871`: Unknowns accumulate and are only resolved by
  Numbers cleaned, maximum one rebuild attempt per poll, one failed rebuild
  keeps the map and timestamp and doesn't notice anything, generation counter for the reset, a common one
  Record walker for parser and number list; 7 tests previously red (6 new, 1 adjusted), local
  1411 green, ruff clean. Hardware proof after installing 1.38.8: see below.
- 2026-10-28 PR #42 merged (`50bf5ae`, 02:37 UTC) after user release, CI green to `0960c9a`
  (hacs, hateproof, test 3.13/3.14); Release workflow successful, **v1.38.8** released (02:38 UTC);
  HACS refreshed via `update_information`; local `main` to `50bf5ae`.
- 2026-10-28 **1.38.8 installed** (HACS 03:39, HA restart 03:40 after release, back 03:41): none
  rpcd restart (PIDs unchanged, ACL was already v8), exactly one SSH login per router at startup
  (LLDP initial query), HA log only the root warning per router, loaded manifest 1.38.8.
  **Hardware proof A17 provided:** Diagnosis `port_mapping` on the gateway lan1 17, lan2 35, lan3 11
  Devices, confidence `high`, sources `fdb`+`dhcp`+`arp`, 4 instead of 29 not assigned - identical to
  the parser run on the raw data; `ap4` lan2 2 devices (`medium`, `fdb`+`arp`). rpcd RSS `openwrt`
  2492 kB, `ap2` 3020 kB, `ap4` 3072 kB. Validation gap closed.
- 2026-10-28 A4 launches on `fix/wan-detect` (Worktree `../ha-openwrt-router-wan-detect`, from
  `main@50bf5ae`); `fix/wan-detection` remains unused until the user authorizes deletion.
- 2026-10-28 A4 `fix/wan-detect@371060e` (PR #43, 1.38.9) - local: ruff 0.17.3 clean, 1470 tests green
  (59 new ones in `tests/test_wan_detection.py`; not importable before fix because `is_wan_interface`
  missing; the core cases Dumb AP dump → `wan_found` False without counter query, `lte`/`qmi` gateway
  found, hits only via protocol, `_detect_router_role` with cellular protocols are new
  behavior). Implementation according to E5: `is_wan_interface(name, proto)` with names `wan*`, `wwan*`, `lte*`,
  `modem*`, `umts*`, `pppoe-wan`, `3g`, `4g`, `5g` and protocols `pppoe`, `pppoa`, `qmi`, `mbim`,
  `ncm`, `modemmanager`, `3g`, `wwan` (`pppoa`/`wwan` beyond E5, because also only uplink);
  first hit in dump order, no relapse; `wan_found` in status (missing with empty dump
  and SSH fallback = unknown); `router_has_wan` follows the flag; Topology role accepts the
  Uplink protocols (risk trigger multi-router logic → review). · CI: PR #43 · Hardware: not
  checked - gap: after installing 1.38.9 diagnosis of the APs (`wan_found` False, `wan_connected`
  False, `ddns_status` empty), gateway unchanged, roles gateway + 2 APs; no LTE gateway in
  Testnet · Review: independent, see below.
- 2026-10-28 Review A4/PR #43 (independent, fresh agent with diff and AK1–AK5): no P0/P1,
  AK1–AK5 confirmed. P2 F1: netifd lists the interfaces alphabetically, a pure “first hit”
  would have taken `lte`/`modem`/`umts` before `wan` for dual WAN (mwan3 failover as WAN; the static
  `modem` alias from the OpenWrt wiki is always up and would have hidden the PPPoE failure). P3 F2:
  inactive before active interface (travel router `wan` without cable, `wwan` up) – pre-existing; Q3:
  WAN name with `proto none` counted as WAN (Dumb AP with stock `wan`); Q4: Role deprecated IPv6-only
  and tunnel uplinks (`dhcpv6`, `dslite`, `map`, `6in4`, `6rd`, `6to4`) - pre-existing; Q5:
  Uplinks with other names without uplink protocol (`tethering`, `sta`, `repeater`) will not
  recognized (E5 design, option in the options flow conceivable as a later package); F6: `proto` was missing in two
  status paths; Q7: CHANGELOG suppressed the old prefix matching; F8: `sensor.py` imports the
  pure classification from `api.py`; F9: Test gaps (lte before wan, SSH minimal status, `proto none`).
  Fixed in `ab4bb6c`: `wan_interface_tier()` with ranking (cellular name without uplink protocol
  just without other hits; otherwise active before inactive, then name before protocol, then dump order),
  `proto none` never WAN, `_GATEWAY_PROTOS` with IPv6/Tunnel protocols, `proto` in both paths,
  CHANGELOG recast, README paragraph on detection and boundaries (F5); 16 tests before red (F9
  included), locally 1492 green, ruff clean. F8 not implemented: the import of a pure
  The function does not violate the rule “entities without a network”, it is only worth having a separate module for this purpose
  not. Open: Hardware evidence after installing 1.38.9.
- 2026-10-28 PR #43 merged (`917cbb4`, 03:13 UTC) after user release, CI green to `6a2c1d6`
  (hacs, hateproof, test 3.13/3.14); Release workflow successful, **v1.38.9** released (03:14 UTC);
  HACS refreshed via `update_information`; local `main` to `917cbb4`.
- 2026-10-28 **1.38.9 installed** (HACS 04:13, HA restart 04:14 after release, back 04:16): none
  rpcd restart (PIDs unchanged), exactly one SSH login per router at startup (LLDP), HA log only that
  Root warning, loaded manifest 1.38.9. **Hardware proof A4 provided:** Diagnosis `wan_status` of
  both APs `{connected: false, interface: "", proto: "", wan_found: false}`, `wan_connected` False,
  `ddns_status` empty (previously `interface: guest`, `connected: true` with guest traffic as WAN counter);
  Gateway unchanged `interface: wan`, `proto: static`, `wan_found: true`, counter present. The
  Gateway snapshot sensor shows `wan_connected: true`, `wan_proto: static`. DDNS continued to be queried on the gateway: `ddns_status` with 5 services, status `ok` (only from the second poll, the first skips ping and DDNS). Side finding: README mentions `sensor.{name}_ddns_*`, such sensors do not exist (DDNS only in the Panel Inspector) → documentation package.
  Topology roles: not checked directly on the panel (snapshot endpoint only accessible with HA login); out
  The same diagnostic data results in `_detect_router_role` Gateway (connected, static, WAN-IP ≠ Host-IP)
  and twice AP (connected False) – Gap: View panel once. No LTE gateway in the test network.
- 2026-10-28 A5 starts on `fix/diagnostics-redaction` (Worktree `../ha-openwrt-router-diag-redact`,
  from `main@917cbb4`).
- 2026-10-28 **A5 implemented** (1.38.10): `diagnostics._redact` calls `async_redact_data` first
  `DIAGNOSTICS_TO_REDACT` (exact keys: `address`, `bssid`, `chassis_id`, `domain`, `host`,
  `hostname`, `ip`, `ipv4`, `ipv4_addr`, `ipv4_address`, `mac`, `management_ip`, `ssid`, `ssids`,
  `username`, `web_url`), then the previous substring filter for secrets. `clients` will
  to number, number per `connection_type` and signal min/max/average; `client_stability.sticky/weak/
  unstable` zu `"<n clients redacted>"`. Tests: a fixture full of personal data, one test for each value,
  that it no longer appears in the JSON export (also in lowercase); 26 tests before red. The
  old test that committed `hostname` as readable now follows E4. Local 1521 green, ruff 0.17.3
  clean. Hardware: not necessary for proof (pure conversion of the coordinator data); after
  Download the real diagnostics once and search for MAC/IP patterns.
- 2026-10-28 **A5 review** (fresh agent, diff and criteria only): no P0. **P1 fixed:** The
  Entry title defaults to Router Hostname or Host (`config_flow.py:327`) and is in
  `entry_title` and `dfs.last_event.router` (`coordinator.py:1549`). Now is `entry_title`
  redacted and `router` in the key quantity; the fixture uses the hostname as the title. **P2
  fixed:** LLDP `chassis_name` redacted, `port_id` only if it is a MAC (new
  `mac_utils.is_mac`); Fixture expanded to include STA-MAC/SSID, DFS and LLDP. **P3 fixed:** Bool signal
  does not count (`type() is int`), non-dicts in `clients` are ignored. **Not implemented:**
  Stability lists as text “<n clients redacted>” instead of number (same style as `dhcp_leases`);
  WAN Address Class (Private/CGNAT/Public) to replace the redacted WAN IP - new feature,
  own suggestion. The new fixture values ​​were added after the fix, not previously seen in red.
  Local 1536 green, ruff 0.17.3 clean.
- 2026-10-28 **collective release 1.39.0** on `release/1.39.0` (PR #45, draft). One branch per package
  of `release/1.39.0` in its own worktree, implemented by specialist agents, tests per package
  red after the fix, then merge into the release branch; `checks.py --ruff-ci` green after each merge.
  - **A13** (`515c283`): Panel and Snapshot API for admins only, “all users” option over all
    loaded entries OR-linked, without update listener (deprecated since HA 2026.6).
    applied to the options flow; 500 with `meta.error`; `KEY_HASS`; Panel setup secured; Front end
    without 401 loop, token refresh, one retry; Bundle newly built (`npm ci --legacy-peer-deps`, the
    Lockfile conflict already exists). Review: no P0; P1 (Entity attributes show the same
    Data) via A14 and honest documentation solved, P2/P3 fixed. Gap: C11 never checked in the browser.
  - **A14** (`1d7ad86`): Snapshot once per update (`TopologySnapshotCache`), raw lists and
    `generated_at` removed from attributes; Panel/Mesh do not read entity attributes (checked).
  - **A3** (`42fc014`): Availability across all routers, restore from registry (MAC
    and legacy form, disabled ones excluded), last hostname. Review: P1 (failed router
    kept clients permanently “home”) fixed via `coordinator.stale_for_presence` (3 polls or 300 s).
  - **A12** (`ab19efd`, `b76eecd`, `d5d0109`): three rounds of reviews. The DHCP heuristic for the
    Gateway role was not secure with OpenWrt standards (dumb AP with rest-`wan` and not
    LAN DHCP switched off; netifd `up` is not a carrier). Final: connected ubus WAN →
    gateway and role memory; without this, the remembered gateway remains; then SSH fallback with
    `connected` (semantics of `/root/ha-wan-status.sh` unknown, script not in repo) only as
    lowest level; Cold start in failure: a router, manual protocol before `dhcp`, then smallest ID.
    Plus `stale`, Dedupe, unique hostnames, `chassis_id` before name, `lldp_duplicates`.
  - **A6** (`2ab570a`, `11c5d22`): apk/opkg via SSH only at the push of a button (ACL only allows `file exec`
    for `/etc/init.d/rpcd`, unchanged), result in the coordinator, install button no longer created
    (E3, registry entry remains), second check rejected during an ongoing one.
  - **A7/A9/A10** (`6970d6e`, `af14e22`, `fa0c0b2`, Fixes `bba3ecf`, `5226d8a`): Review found **P0**
    in A7 (offset entries never polled again after the first poll because `_unsub_refresh` still has the
    timer expired; recreated via script: 0 polls in 6 s) → fixed, test with real
    Timer, reset 5 polls in 6 s. P2 in A10 (blocked polls counted towards Reauth) →
    `OpenWrtAuthBackoffError`. A9 without additional ubus call per poll (tested).
  - **A8** (`a7047fc`): `_unrecorded_attributes` per class (HA 2026.2 does not combine them
    parent classes).
  - Status after all merges: local ruff 0.17.3 clean, pytest green (see PR #45 for number). Hardware:
    nothing checked - collected checklist in `TODO.md`.
- **2026-10-28 - Merge, release and installation 1.39.0.** PR #45 after green CI on release of the
  User merged (`df78515`), auto-release v1.39.0 released (tests, hate-proof, HACS green).
  Installed via HACS, restarted HA: Manifest 1.39.0 loaded, all three entries `loaded`,
  In the log for each router there is only the known root warning (once), no rpcd restart (no ACL change).
- **2026-10-28 – Hardware Checks 1.39.0 (reading).**
  - **A5:** Diagnostics of Gateway and `ap2` loaded and searched via HA API: 0 MAC patterns,
    0 IP pattern; `ssid`, `ssids`, `bssid`, `hostname`, `chassis_name`, `username` redacted; DDNS only
    with service name. Fulfilled.
  - **A7:** Runtime sensors continue to update themselves every 60 s with an offset (`ap2` :35,
    `ap4` :57, Gateway :10 s of the minute) over several polls. P0 no longer visible on hardware.
  - **A9:** `network.device status {}` provides `statistics` for `br-lan` and `wan` on all three
    routers. Rate sensors are not enabled in HA - HA side unchecked.
  - **A10:** `/proc/net/arp` on gateway 82 lines / 6.7 KB (above rpcd's 4 KiB read limit),
    `getHostHints` responds with ~10.6 KB; on the APs ~1.7 KB ARP.
  - **A12:** Snapshot API (`/api/openwrt_topology/snapshot`, 200): 3 routers, roles 1× `gateway`,
    2× `ap`, 2 edges `router_uplink`, 53 clients, no `stale` routers, no LLDP duplicates.
  - **A14:** Topology sensor only with counters (`node_count`, `edge_count`, `interface_count`,
    `client_count`), no raw lists.
  - **A3:** 121 Trackers: 52 `home`, 69 `not_home`, 0 `unavailable`, 0 `restored`. So are also
    the two restored trackers from finding 13 are no longer `unavailable`.
  - **A6:** all three routers use `apk`. Click on the “Check for updates” button after the user has given their OK
    Gateway and `ap4` pressed (`apk update` writes packet lists to `/tmp`): Gateway after ~2.3 s
    `current`, 0 packages, `index_refreshed: true`; `ap4` after ~2.6 s `available`, 70 packets (56
    System, 14 LuCI extensions, among others `rpcd` and `ubus`). Cross-checked via SSH: Gateway has it
    new stands already installed (`rpcd` 2026.10.04, `luci-base` 26.288), `ap4` the old ones. None
    Log entries. Error message not checked without SSH (all routers have SSH).
  - **Open:** A13 Panel as non-admin (browser with non-admin account), A8 Recorder via a
    day. The registry entries “Install updates” are as expected at `unavailable` (E3). Secondary finding: Gateway runtime when checked was 1 hour 56 minutes, restart was before installation.
- **2026-10-28 - Rechecks A8, A9.** A9: `wan` rate sensors on the gateway in the registry
  activated (user request), after reload RX ~11.5 kB/s, TX ~18.7 kB/s – not 0.
  A8: Recorder runs on MariaDB with many other integrations, a size comparison over one
  Day would not be very meaningful. Instead read history of update status sensor from `ap4`:
  the state under 1.38.x contained `system_packages`/`addon_packages`, the states under 1.39.0
  only counters and `package_manager` – `packages`, `system_packages`, `last_check` are missing.
  A13 (Panel as non-admin) remains with the user: I don't create any accounts and don't log in
  with password.
