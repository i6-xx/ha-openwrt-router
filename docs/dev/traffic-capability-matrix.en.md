[English](traffic-capability-matrix.en.md) · [Deutsch](traffic-capability-matrix.md)

# Traffic Analytics — Data Source Capability Matrix (Phase A)

<!-- Entwicklerdoku, Stand Phase A (2026-11-20), Basis main v1.46.0.
     Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens.
     Auftrag: docs/plans/2026-11-20-traffic-analytics.md (§3, §4, §8).
     Bauplan: docs/plans/2026-11-20-traffic-analytics-bauplan.md. -->

## 0. Reading aid

- **Code receipts** mention file and function or line read in phase A
  (Paths relative to `custom_components/openwrt_router/`).
- **“Assumption, not tested on the device”** is written wherever a statement does not come from the
  Code follows (kernel, driver or rpcd behavior). There was no device in phase A
  requested.
- **Router fleet:** six OpenWrt routers, four of which are Cudy WR3000 (MT7981, aarch64), in
  Following `router-a` … `router-f`. One router has a WAN (gateway), the others have APs
  LAN uplink. **OpenWrt 25.12** uses `apk` instead of `opkg`; Package checks are carried out via the
  Core Capability `pkg.apk` (`core_models.CORE_CAPABILITY_NAMESPACES`), never over
  `/tmp/opkg_list`.
- **Levels:**
  - **A-Standard:** from data that the poll is already fetching today (`coordinator.data`),
    0 additional router calls.
  - **A-switchable:** an additional, limited call in `api.py`, individually for each router
    can be switched on, standard off.
  - **B-Collector:** only via an external collector, the integration does not install anything.
  - **not planned:** no way without installation, exec right or unlimited load.
- **Router with ~15 MB free RAM:** Costs are orders of magnitude.
  Response sizes are an **assumption, not tested on the device**.

## 1. §3 fields and short keys

| Abbreviation | §3 field | Abbreviation | §3 field |
|---|---|---|---|
| RID | Router ID (`router_id`, `rtr_…`, from core) | B | RX/TX bytes |
| IF | Interface ID (netdev name) | P | RX/TX packages |
| PORT | Port ID (DSA/Ethernet port) | D | RX/TX Drops |
| VLAN | VLAN ID | E | RX/TX errors |
| CLI | Client ID (`client_ref`, `cli_<16 hex>`) | LS | Link Speed/Duplex |
| TS | Timestamp (HA-side, monotonic) | SRC | Data source |
| INT | Measuring interval | DQ | Data quality |

TS, INT, SRC and DQ always set the integration itself, never the router. No router delivers
a reliable timestamp for each meter. That's why these four fields are missing in the
Column “supplies”.

## 2. Matrix

Columns: **provides** = §3 fields; **today** = fetched today (yes/no + code); **newer
call** = additional router call; **Right** = new rpcd right (only documented,
nothing is distributed); **Range** = measuring range from §4; **Level**.

| # | Source | delivers | today | new call | Law | Area | stage |
|---|---|---|---|---|---|---|---|
| Q1 | ubus `network.device status` (netifd) | IF, PORT, VLAN (VLAN-netdev), B, P, D, E, LS | **yes**, 1× per poll for all devices (`api.get_device_status` L4211; call in `coordinator._async_poll` L861) and named for WAN (`api._read_wan_counters` L2078) | none | none (v8: `network.device status`, `acl_provisioning.py` L123) | Interface, Port, VLAN (Device), WAN | **A standard** |
| Q2 | `/sys/class/net/<dev>/statistics/*` via ubus `file read` | IF, B, P, D, E (1 counter per file) | **partial**: only WAN fallback rx/tx_bytes (`api._read_wan_counters` L2078-2166, 2nd way) | optional: fallback if Q1 is missing | none (v8: `/sys/class/net/*` and `/sys/devices/*/net/*` read, `acl_provisioning.py` L99-102) | Interface, WAN | **A-switchable** (fallback only) |
| Q3 | `/proc/net/dev` via ubus `file read` | IF, B, P, D, E (all devices in one file) | **no** (no hit in `api.py`) | `file read /proc/net/dev` | `/proc/net/dev` read; on rpcd ≥ 2026 additionally `/proc/<pid>/net/dev` (see details) | Interface | **not planned** (Q1 delivers the same) |
| Q4 | rtnetlink (`RTM_GETLINK`, `rtnl_link_stats64`) | IF, B, P, D, E, LS | **indirect**: netifd reads them for Q1 | directly only via SSH/Exec (`ip -s link`) | Exec right, not allowed for optional levels | interface, port | **not planned** (covered over Q1) |
| Q5 | nftables counters (`counter` in fw4 rules, named counters) | B, P per rule/counter; no IF/CLI without its own rules | **no** | `nft -j list counters` only via Exec/SSH | `file exec` to `/usr/sbin/nft`; optional stages only allow `read` (`acl_provisioning.py` L720-741) | Flow (rule-related), WAN | **B-Collector / not planned** |
| Q6a | conntrack number `/proc/sys/net/netfilter/nf_conntrack_count` | one number per router | **yes** (`api.get_active_connections` L4843; `coordinator` L1093-1097) | none | none (v8 L111) | Flow (count only, router-wide) | **A standard** |
| Q6b | conntrack snapshot `/proc/net/nf_conntrack` | source/destination address, ports, protocol, state; B/P only with `nf_conntrack_acct=1` | **yes, but unlimited** as counting fallback (`api.py` L4867-4885: read entire table, count rows) | limited snapshot is not possible with `file read` | v8 has Read(L107, L110); a limit would need Exec | Flow | **B Collector**; native **not planned** |
| Q7 | ubus `hostapd.<ap> get_clients` | CLI (via MAC → `client_ref`), B, P, Rate, Airtime, Signal | **yes**, per AP interface per poll (`api.get_connected_clients` L2553); only `rx_bytes`/`tx_bytes`/`rx_rate`/`tx_rate` (L2772-2777) | none | none (v8 L121) | WiFi station | **A standard** |
| Q8 | ubus `iwinfo assoclist {device}` | CLI, B, P, Retries, Failed, `connected_time`, `inactive` | **only fallback without bytes** (`api.get_connected_clients` L2789) | `iwinfo assoclist` per AP interface | none (v8 L132-138: `assoclist`) | WiFi station | **A-switchable**; better obtained from the WiFi RF module |
| Q9 | Bridge/Switch/DSA port counter (via Q1) + Bridge FDB | PORT, B, P, D, E, LS, Carrier; FDB: MAC → Port (no bytes) | **yes**: `api.get_port_stats` L4307-4390 (from Q1), `api.get_bridge_fdb` L4651, `api.get_port_vlan_map` L4392 | none | none | Port; FDB only for assignment | **A standard** |
| Q10 | NetFlow v9 / IPFIX | Flow fields §8 complete, B, P, start/end | **no** | none (the router exports itself, e.g. `softflowd`) | none; Package installation is the responsibility of the user | Flow | **B Collector** |
| Q11 | eBPF (e.g. tc/XDP counter) | depending on the program IF/CLI/Flow, B, P | **no** | none native | not via rpcd | Flow, Client | **B-Collector**, otherwise not planned |
| Q12 | external collector (ntopng, pmacct, own service) | normalized flow and client aggregates, B, P, start/end | **no**; just scaffolding for a router aggregator (`api._call_aggregator` L3245-3345 throws `NotImplementedError`, scheme `_v` vs `const.AGGREGATOR_SCHEMA_VERSION` L583) | **none** towards router; Entrance in HA (Push, see building plan §8) | none | Flow, Client, VLAN, WAN | **B Collector** |
| Q13 | ubus `network.interface dump` | WAN identity (`l3_device`), up/down, default route; no counters | **yes** (`api.get_wan_status` L1948-2076) | none | none | WAN (Mapping) | **A standard** |
| Q14 | ubus `hostapd.<ap> get_status` | Channel Airtime `airtime.utilization` (0-255) | **no** in the poll | `hostapd get_status` per AP interface | none (v8 L121) | WiFi (radio), no traffic area | **A-switchable**, technically belongs to WiFi RF |

### 2.1 Coverage, blind spots and costs per source

**Q1 `network.device status`**
- **Coverage:** every netdev that the kernel knows about: `br-lan`, VLAN devices (`br-lan.N`,
  `lanX.N`), DSA ports, WLAN interfaces and WAN `l3_device`.
- **What's lost today:**
  - The result in `coordinator._async_poll` is just a local variable `device_status`
    (L860-864). Only the Ethernet/DSA ports end up in `coordinator.data`
    (`get_port_stats`) and rx/tx bytes per logical interface
    (`get_network_interfaces` L4230).
  - Packets, drops and errors from `br-lan`, VLAN and WLAN devices are fetched and
    discarded again.
- **NAT:**
  - On the WAN device, the kernel counts according to NAT. This is the traffic at the connection, without
    Assignment to clients.
  - For PPPoE, `l3_device` is the PPP device. The PPPoE overhead is missing, the count is
    still correct for IP traffic. **Assumption, not tested on the device.**
- **HW/SW offload:**
  - With `flow_offloading_hw` (MT7981-PPE), packages of established flows run on the kernel
    over. The WAN and `br-lan` netdev counters **cannot** include them.
  - With pure software offload they run through the flowtable path, and the
    netdev counters keep counting them.
  - **Assumption, not tested on the device.**
  - The code doesn't read an offload setting today (no hit for "offload" in
    `*.py`).
- **Bridge:**
  - Frames that the bridge forwards between two ports appear on the
    `br-lan` device not, only on the ports.
  - With DSA, the switch can switch port-to-port traffic in hardware. Whether the counters
    DSA user ports then come from the hardware MIB (including switched traffic) or
    Just counting the CPU path depends on the driver.
  - **Assumption, not tested on the device.**
- **Roaming:** not affected.
- **32-bit overflow:**
  - On aarch64 the kernel counters are 64 bits. Whether netifd outputs it as u64 is one
    **Assumption, not tested on the device**.
  - The code does not check bit width. `_as_counter` (`coordinator.py` L154) only discards
    negative values.
- **Cost:**
  - Already paid today: 1 view per poll.
  - The response contains all devices, estimated 20-60 KB JSON. **Acceptance.**
  - There is no additional load when traffic uses the existing response.

**Q2 `/sys/class/net/<dev>/statistics/*`**
- **Coverage:** like Q1, but a separate `file read` per meter.
- **Costs:** For 20 devices × 8 counters that would be 160 calls per poll. Therefore only as
  Fallback for individual devices if Q1 does not deliver a device.
- **Fallback chain today:** Q1 named, then Q2, then SSH `cat` if both via ACL
  be refused (`api._read_wan_counters` L2078-2166).

**Q3 `/proc/net/dev`**
- **Provides:** the same counters as Q1 in one file.
- **Legal:**
  - `/proc/net/` is a valid prefix for optional levels
    (`acl_provisioning.OPTIONAL_TIER_FILE_READ_PREFIXES` L738-742).
  - rpcd ≥ 2026 checks the resolved path `/proc/<pid>/net/dev`. The v8 ACL needs
    Globs (`/proc/*/net/arp`, L109-110) are already available today.
  - Optional levels prohibit glob characters (`_PATTERN_CHARS` L745).
  - This would probably mean `/proc/net/dev` as an optional right on new rpcd
    unusable. **Assumption derived from the comment in L108, not on the device
    checked.**
- **Result:** not planned, Q1 is enough.

**Q4 rtnetlink**
- No ubus access. netifd is the rtnetlink consumer; Q1 is the view of it.
- Direct access would require Exec or SSH. This is not allowed and not necessary.

**Q5 nftables**
- **Coverage:** Counters only exist where rules carry `counter`. fw4 sets this on its own
  Rules. **Assumption.** A client assignment would need its own rules for each client; that would be one
  writing firewall change and does not belong in this phase according to §20.
- **Offload:** Offloaded flows do not pass through the forward chain after the first packet
  more. The counters are then too low. **Acceptance.**
- **Legal:** Exec required, excluded for optional levels. → not planned natively.

**Q6a conntrack number**
- One number per router. Offloaded flows remain in the table and are counted.
  **Acceptance.**
- **Problem today:** `api.get_active_connections` returns `0` if both ways
  fail (L4888). `coordinator` L1097 sets `0` in case of an exception. becomes unknown
  so reported as 0. Traffic may therefore only use this value if it comes from the
  The first path comes from and needs a note for this (construction plan §9, block `api.py`).
- **Cost:** tiny.

**Q6b conntrack snapshot**
- **Today:**
  - The fallback in `api.get_active_connections` (L4867-4885) reads the **whole**
    `/proc/net/nf_conntrack` and counts lines.
  - With a few thousand entries of ~300 bytes each, several hundred KB are created
    rpcd process, several MB when the table is full. With ~15 MB of free RAM that's a
    Risk. **Size assumption.**
- **Limit:** `file read` has no offset or row parameter, a limit is
  not possible like that. **Assumption about rpcd, not tested on the device.**
- **Contents:**
  - Addresses before NAT (`orig`) and after NAT (`reply`).
  - Bytes and packets only with `net.netfilter.nf_conntrack_acct=1`; that's under OpenWrt
    by default. **Acceptance.**
  - Just the current state, no history. Short flows between two queries are missing
    completely.
- **Result:**
  - Native **not planned**.
  - The existing fallback is not expanded but reported as a risk
    (Construction plan §12).

**Q7 hostapd `get_clients`**
- **Coverage:** only WLAN stations on APs of this integration. Wired clients are missing.
- **What's lost today:**
  - `packets`, `airtime` and `signal` per station are discarded.
  - According to synthetic fixtures of the WiFi-RF branch, hostapd delivers `bytes{rx,tx}`,
    `packets{rx,tx}`, `airtime{rx,tx}` and `rate{rx,tx}`.
  - `bytes.rx or rx_bytes` turns a genuine `0` into a `None` (L2772-2775).
- **Fallbacks without bytes:**
  - `iwinfo assoclist` (L2789) and SSH (`api._get_clients_via_ssh` L3447).
  - Traffic must make it “unavailable”, not 0.
- **Roaming:**
  - The counters belong to the association. When changing the AP or a new connection
    start at 0.
  - What was transferred between the last query and the change is missing. That is
    a blind spot.
- **Local Traffic:** Station → AP → other station on the same AP appears twice, as
  RX at A and as TX at B.
- **No internet consumption:**
  - The counters also include local traffic (printers, NAS, streaming on LAN).
  - The MPDU length including the 802.11 header is counted. **Acceptance.**
- **Offload (WED):** Station counters come from the driver or firmware and should
  contain offloaded traffic. **Assumption, not tested on the device.**
- **32 bits:**
  - nl80211 knows 32 and 64 bit fields; a driver that only delivers 32 bits is running
    4 GiB over. **Acceptance.**
  - An overflow can only be prevented from a new connection via a plausibility check
    distinguish (construction plan §3.3).
- **Costs:** already paid today.

**Q8 `iwinfo assoclist`**
- **Added value compared to Q7:** `connected_time` (hostapd does not provide connection duration, in
  Code always 0), `tx.retries`, `tx.failed` and `inactive`.
- **Costs:** one call per AP interface, i.e. with 6 routers × 2-3 interfaces 12-18
  Calls per interval.
- Technically this belongs to the WiFi RF module. The branch `origin/claude/wifi-rf-48d270`
  already contains `rf_clients.assoc_counters_from_assoclist`. Traffic should be this
  Obtain numbers there instead of making the call a second time (see §4).

**Q9 Ports**
- **Problem today:**
  - `get_port_stats` fills missing rx/tx bytes and packets with `0`
    (`int(stats.get("rx_bytes", 0))`, `api.py` L4377-4380). Unknown becomes 0.
  - The error counters (`_PORT_ERROR_COUNTERS` L666) are correct `None` if they are missing.
- **Filter:** `br-*`, `lo*`, names with `.` or `@` are dropped (L4307-4390). VLAN devices
  is only available via Q1, not via `port_stats`.
- **Link Speed:** `_parse_port_speed` (L600) delivers `speed_mbps` and `duplex`.
  This is the only source for the plausibility limit and for utilization in percent.
- **Wi-Fi interfaces:** They don't have reliable link speed, so there are
  no utilization there in percent.
- **Bridge-FDB:** `get_bridge_fdb` (L4651) and `coordinator.data.port_fdb_map` (L391) say,
  on which port a MAC was last seen. This is allocation, not traffic.

**Q10 / Q11 / Q12**
- Not installed on the router. The framework `_call_aggregator` means one
  Router-side aggregator, not an external collector.
- The input interface is the subject of the construction plan (§8).

**Q14 `hostapd get_status`**
- Provides channel airtime, not traffic.
- Serves only for correlation in §12 and belongs to the WiFi RF module.

## 3. What level A can already be found in `coordinator.data` today

| Field (`OpenWrtCoordinatorData`) | Content | line | deficiency |
|---|---|---|---|
| `wan_status` | `interface`, `l3_device`, `rx_bytes`, `tx_bytes` (only if WAN up), `default_route` | L335; filled `api.get_wan_status` L1948 | SSH fallback without `interface`/`uptime` (`api._get_wan_status_ssh` L3399) |
| `wan_traffic` | `downstream_bps`, `upstream_bps`, `interval_s`, `sampled_at` | L377; `_compute_wan_traffic` L1290-1338 | no sensor; only used in `topology_mesh.py` L1821-1846 |
| `network_interfaces` | per logical interface `rx_bytes`/`tx_bytes` (from Q1 via `l3_device`), `rx_rate`/`tx_rate` in B/s | L343; Rate L1052-1091 | Rate with wall clock `datetime.now(UTC)` (L1058) instead of monotonic time; SSH fallback sets bytes to 0 (`api._parse_ip_addr_output` L805-806) |
| `port_stats` | per port up, carrier, `speed_mbps`, `duplex`, bytes, packets, errors/drops | L344; `api.get_port_stats` L4307 | Bytes/packets missing → 0 (L4377-4380) |
| `clients` | per WLAN station MAC, radio, `rx_bytes`/`tx_bytes`, `rx_rate`/`tx_rate` | L338; `api.get_connected_clients` L2553 | `0` → `None`; Fallbacks without bytes |
| `active_connections` | conntrack number | L345 | Error → 0 (L1097, `api.py` L4888) |
| `uptime` | Router uptime in s | L326 | Default `0` says “unknown”, not “rebooted” |
| `port_vlan_map`, `port_fdb_map`, `arp_table` | configured VLANs per port, MAC → port, IP → MAC | L389-393 | Configuration, no measured VLAN traffic |
| `vlans_stale` | Interface fetch failed, cache old | L426 | Traffic must view such polls as a gap |
| `ping_ms` | TCP connection time from **HA host** | L378 | measures the HA path, not the router; only a weak hint |

The WAN rate is already built correctly:
- It uses monotonic time: `wan_sampled_at = time.monotonic()` (L715).
- It rejects intervals under 5 s and over 900 s (L149-150).
- A negative delta results in `{}`.
- An interface change starts a new base (L1316-1326).

Traffic adopts these rules for all measurement points instead of calculating a second WAN rate.

## 4. RX/TX semantics per measuring point

Basic rule: **RX/TX are always from the perspective of the device that counts.** Download and upload
are derived terms and only exist where the illustration is clear.

| Measuring point (area) | RX means | TX means | Download/Upload |
|---|---|---|---|
| WAN-`l3_device` (WAN) | received from connection | sent to connection | Download = RX, Upload = TX (also `_compute_wan_traffic`, `downstream_bps` from `rx`, L1334) |
| `br-lan` / VLAN bridge device (Interface/VLAN) | from the LAN to the router itself (routed or local) | from the router to the LAN | from client perspective: Upload ≈ RX, Download ≈ TX; **without** bridge traffic port-to-port |
| DSA/Ethernet port (Port) | from the cable into the router | from the router into the cable | only if the topology knows the role (uplink or downlink); otherwise only RX/TX |
| WLAN-netdev (interface) | of WLAN clients | to WLAN clients | from the client perspective like `br-lan` |
| hostapd station (WLAN station) | received from client (client upload) | sent to the client (client download) | Client Download = **TX**, Client Upload = **RX** (rotated versus WAN); **Assumption about hostapd semantics, not checked on the device** |
| conntrack entry (flow) | Direction `orig` (initiator) | Direction `reply` | flow direction = initiator; with NAT is `orig` before NAT, `reply` after NAT |
| Collector Flow (Flow) | according to schema field `direction` relative to the observation point | – | just out of the loop, never guessed |

Consequences for the model:
- A value always carries `rx_bytes`/`tx_bytes` **and** the perspective (`perspective`:
  `router` or `station`).
- `download`/`upload` are only calculated for WAN and station, for ports only
  well-known role.
- A client value from Q7 is called “WLAN traffic on the AP” in the UI, **never** “Internet consumption”.

## 5. Coverage model (which would mean “complete”)

| Question | can be answered with level A? | Marking |
|---|---|---|
| How much went over the WAN? | yes (Q1/Q13), as long as no HW offload is active | `coverage=full`, with HW offload `partial` (reason `hw_offload_unknown`, as long as the offload setting is not read) |
| How much went through port X? | yes (Q9) | `full`, but with bytes = 0 from the default (L4377) `unknown` |
| How much did WiFi client Y transfer? | partially (Q7) | `partial` (Reason: `station_counters_only`, roaming gaps) |
| How much did wired client Z transfer? | **no** | `unavailable` (Reason: `no_wired_client_source`) |
| How much internet did client Y use? | **no** | `unavailable` (Reason: `needs_flow_source`) |
| How much went into VLAN N? | only if a VLAN netdev exists (Q1) | `full` for the VLAN device; from client totals **never** |
| Which destinations/ports? | no (Q6b/Q10/Q12 required) | `unavailable` up to level B |

## 6. What Network Diagnostics / WiFi RF could provide and how traffic reports “unavailable” without them

**Present on main: Network Intelligence (`net_engine.py`, `net_rules.py`).**
- **Rules that already recognize things close to traffic:**
  - `lan_port_load` (≥ 90% over 5 polls), `lan_port_errors` (≥ 0.1%, at least 1000
    packets, interval 300 s) and `lan_port_speed_drop` (`net_rules.py` L196-205,
    `_port_load` L2754, `_port_errors` L2705).
  - `system_conntrack_jump` (3× median, ≥ 5000; `detect_conntrack` L2209).
- **Interfaces:**
  - `PollObserver` (`net_engine.add_poll_observer` L881) only provides read poll facts.
  - There is **no** public interface through which another module can report findings or
    incidents.
  - Incidents go out as bus event `openwrt_router_incident_event`.
- **For traffic:** port load and port errors **don't** detect twice. Traffic shows that
  NI findings for a port (reading via the bus event) and only calculates rates,
  Totals, percentiles and baselines.

**Not on main: Active Network Diagnostics** (branch `origin/claude/net-diagnostics-f989ed`,
Head 63824f6, read only)
- **Contents:**
  - `diag_stats`: `Sample`, `Bucket`, `LatencySummary` with latency, loss and jitter.
  - `diag_baseline`: phases `learning`/`normal`/`degraded` and metrics `latency_ms`,
    `loss_pct`, `jitter_ms`.
  - `diag_core`: Events `net_diagnostics.finding`, `net_diagnostics.cause`,
    `net_diagnostics.gateway_changed` and capability prefix `diag.`.
- **For §12:** Latency and loss at gateway and destinations.
- **Assumption:** Whether the module offers a reading Python API for time series has not been determined
  checked. Only core events via `ConfigurationApi.subscribe` can be safely used.

**Not on main: WiFi RF** (branch `origin/claude/wifi-rf-48d270`, head 4f96c40, read only)
- **Contents:**
  - `rf_utilization.UtilizationResult` with `busy_pct`, `rx_pct`, `tx_pct` and `reason`.
  - `rf_clients` with `retry_rate`, `failure_rate` and `AssocCounters` (bytes, packets,
    Retries, Failed from `iwinfo assoclist`).
  - `rf_models.CapabilityState` and `metric_missing`. There is already an unknown there
    own condition.
- **For §12:** Airtime and Retries in addition to the data rate.

**Rule without these modules:**
- **Correlation status:** Each correlation block has its own status:
  `available`, `module_missing`, `module_disabled`, `no_data` or `stale`.
- **Overall Rating:**
  - If a source is missing, the result is called “unknown” with the sentence “Latency/loss:
    “not available (network diagnostics module not installed)”.
  - **Never** “no bottleneck” and never a green state.
- **High Load Alone:** Resulting in a high WAN load without any latency or data loss
  at most “high utilization” (observation), **never** “bottleneck” (§12 last sentence).
- **Support:** `ping_ms` (HA host) may run as "Note, measures the HA path",
  but does not replace a diagnosis.

## 7. Open tests on the device (only with approval, not in phase A)

1. Is `network.device status` for all devices u64? How big is the answer on one
   Cudy WR3000?
2. Do the DSA user ports of the MT7981 count hardware-switched traffic?
3. Are `flow_offloading`/`flow_offloading_hw` set? How much are the WAN counters changing?
   with active HW offload?
4. Does hostapd deliver `bytes` as 64 bit? The counters remain on during a re-association
   get the same AP?
5. Is `nf_conntrack_acct` set and how big is `/proc/net/nf_conntrack` under load?
6. Is `/proc/net/dev` readable on rpcd ≥ 2026 without glob?
