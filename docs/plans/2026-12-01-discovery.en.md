[English](2026-12-01-discovery.en.md) · [Deutsch](2026-12-01-discovery.md)

# Plan: Automatic discovery of OpenWrt routers (Discovery)

## Status

- **As of:** 2026-12-02 · **Phase:** Implementation finished, merged with PR #106 and #107, delivered in 1.56.0
- **Branch/PR:** `feature/discovery` (PR 1 = P1+P2, magicx78/ha-openwrt-router#106), `feature/discovery-scout` (PR 2 = P3+P5, builds on PR 1) · Base: v1.55.0 (`origin/main` @ 49c0ef4)
- **Completed:** P0 (reading, results below), P1, P2, P3, P5 · **Open:** Negative test AK8 after the release · **Not applicable:** P4 (decision F2 a)
- **Basic decision of the user (2026-12-01):** “1&2”, i.e. Home Assistant’s own recognition
  use (matcher in the manifest) **and** additionally match the LAN clients that use our
  Already know the router. There is no dedicated scanner.
- **Decisions F1–F5 (2026-12-01):** all recommendations accepted: F1 a, F2 a, F3 a, F4 a, F5 a, unique_id variant A.
- **Blocker:** none.
- **Open by user:** View the DHCP browser in HA (Settings → System → Network → Network discovery).
- **Release:** 1.56.0 (release PR from master).

## Desire and target behavior

Literal wish: “next future automatic detection in ha when an openwrt router is recognized in the nice”.
Addition: “ha has network detection… a comparison with unrecognized devices, or implement the same thing yourself”.

Target behavior: If an OpenWrt device appears in the LAN that does not yet have a config entry, shows
Home Assistant under *Settings → Devices & Services* the card “Discovered: OpenWrt Router (<Name>)”.
One click opens a confirmation step with the address pre-filled. port, protocol,
The user enters the username and password themselves. The familiar checklist then continues.
Create routers that have already been set up (all six for the user: one gateway and five APs).
**not** a card. A device that is not OpenWrt also does not produce one.

**Non-targets**
- No own network scanner (no ping sweep, no port scan, no own mDNS or SSDP stack).
- No automatic setup without confirmation. Access data is never set automatically or guessed.
- No detection of the managed switch (SNMP). It is still created by hand, see delimitation.
- No change to the unique_id schema of existing entries, no registry interventions.
- No new ubus calls in the poll path, no ACL change.

## Acceptance criteria

- [ ] AK1: An OpenWrt device with hostname `openwrt*` that receives HA via DHCP packet, ARP+PTR or via a
      Device Tracker with `source_type: router` sees, creates exactly **one** map. Multiple reports
      of the same MAC do not generate a second one (`already_in_progress`).
- [ ] AK2: A device whose IP is the `host` of an existing router **or** switch entry or
      an interface IP or MAC of a loaded router aborts silently (`already_configured`).
- [ ] AK3: A hit whose `/ubus` does not respond as JSON-RPC aborts silently (`not_openwrt_router`).
      No access data is sent and no rpcd session is created.
- [ ] AK4: The confirmation step requires port, protocol, user and password. The mistakes
      (`invalid_auth`, `cannot_connect`, `timeout`) appear on the same step. If successful follows
      the existing checklist, and the new entry receives the unique_id `<host>_<port>` as today.
- [ ] AK5: “Ignore” on the card works permanently for this MAC, even after a HA restart.
- [ ] AK6: Your own comparison (P3) only creates maps from data that is polled anyway, and
      sends a maximum of one HTTP request per HA runtime per new candidate. It can be switched off.
- [ ] AK7: hateproof, HACS and the tests (3.13/3.14) are green. `tests/test_unique_ids_snapshot_v1494.py`
      and `tests/test_wifi_switch_ids_v1492.py` remain green.
- [ ] AK8: For the real HA instance with six routers and a switch set up, appears after
      a reboot and 60 minutes (one ARP+PTR cycle) **no** card.

## Findings in the code (verified)

- `manifest.json` (origin/main, v1.55.0, before this feature): no `dhcp`, `zeroconf` or `ssdp`. `config_flow: true`, `integration_type: hub`, `quality_scale: silver`.
- `config_flow.py` (`OpenWrtConfigFlow`, in 1.55.0 from line 1374; the lines of the plan from 1.54.0 are moved): `OpenWrtConfigFlow`, `VERSION = 2`, `MINOR_VERSION = 2`. Process `user` (router/switch selection) → `router` → `checklist`. There is no discovery step.
- `async_step_router`: unique_id = `_compute_unique_id()` → `f"{host}_{port}"`, then `_abort_if_unique_id_configured(updates={host, port})`. The docstring deliberately explains why the MAC does not serve as an identity: `system board` usually does not provide a `mac`, and identical devices (Cudy) report the same placeholder MAC.
- `const.py` (`switch_unique_id`): The switch unique_id is `snmp_<host>_<port>` and does not conflict with the router scheme.
- All router entities hang on device `identifiers={(DOMAIN, entry.entry_id)}`, excluding `connections` (e.g. `sensor.py:739`, `device_tracker.py:459–474`). Changing the unique_id would not move any devices, but it is not necessary.
- `device_tracker.py:233, 373–375`: `OpenWrtClientTrackerEntity` is a `ScannerEntity` with `SourceType.ROUTER` and delivers `ip_address`, `mac_address` and `hostname`. **Only WLAN clients** (hostapd) are tracked.
- Already polled and usable for P3, without a new call:
  - `coordinator.py:868` DHCP leases (`api.get_dhcp_leases`, MAC → IP/Hostname),
  - `coordinator.py:1066` ARP table (`api.get_arp_table`, `/proc/net/arp`, also static IPs),
  - `coordinator.py:1086` LLDP neighbors (`api.get_lldp_neighbors`, optional, via SSH `lldpcli`).
  The LLDP parser (`api._parse_lldpcli_json`) only keeps `chassis_name`, `mgmt_ip`, `port_*` and `capabilities` before this feature. The **Chassis Description** (“OpenWrt…”) is discarded.
- `topology_mesh.py:821–846` and `topology_ports.py:94` (`collect_own_macs`) already collect the MACs and IPs of their own routers (board MAC, interface IPv4, BSSIDs, STA-MACs). They can be reused for duplicate detection.
- `tests/test_config_flow.py:140–215`: The flow tests run with `MagicMock`-hass, without `pytest-homeassistant-custom-component`. CI installs `homeassistant` via pip (`.github/workflows/tests.yaml:27`).
- HA lower limit `hacs.json`: 2026.2.0. `homeassistant.helpers.service_info.dhcp`/`.zeroconf` are present there.

## Evidence from Home Assistant (documentation and core code, status `dev` on 2026-12-01)

**Manifest** ([contributors.home-assistant.io/core/integrations/manifest](https://contributors.home-assistant.io/core/integrations/manifest/), formerly developers.home-assistant.io/docs/creating_integration_manifest):
- `dhcp`: `hostname` lowercase, `macaddress` = OUI prefix uppercase **with wildcard**, matching via fnmatch. `registered_devices: true` hits devices that the integration has already registered with MAC-`connection`. The note “Prefer `zeroconf` or `ssdp` when your device supports them.”
- `zeroconf`: set filters for generic types so that not every server in the network is hit. `name`/`properties` written in lower case, wildcards are allowed.
- hassfest checks exactly this scheme (`script/hassfest/manifest.py`: `dhcp` → `macaddress` verify_uppercase+verify_wildcard, `hostname` verify_lowercase, `registered_devices` bool).
- Custom integrations are read: `homeassistant/loader.py` `async_get_dhcp`/`async_get_zeroconf`/`async_get_ssdp` append the matchers from `async_get_custom_components()`.

**Config Flow** ([…/core/integrations/config-flow](https://contributors.home-assistant.io/core/integrations/config-flow/)):
- Discovery steps are named after the source (`async_step_dhcp`, `_zeroconf`, `_ssdp`, `_integration_discovery`). Literally: “A discovery step must never create an entry by itself.”
- `async_set_unique_id()` prevents duplicate flows. `_abort_if_unique_id_configured(updates=…)` updates connection data and reloads the entry. An entry in the *setup_retry* state is reloaded during discovery anyway.
- A good unique_id is stable and cannot be changed by the user. Serial number or MAC are good, IP, name or hostname are not. The user can **ignore** a device via the unique_id.
- `title_placeholders` give the map its name. `_set_confirm_only()` only when confirming, not here because access data is needed.
- hateproof (`script/hassfest/config_flow.py:28–46`) requires a unique_id as soon as `async_step_dhcp`, `_zeroconf` etc. occur.

**Network Discovery** ([…/core/integrations/network-discovery](https://contributors.home-assistant.io/core/integrations/network-discovery/)): HA shares its discovery data “so your integration does not need to run its own scanner”. Having your own mDNS instance is expressly undesirable (“never start your own”).

**Where the DHCP Discovery gets its data from** (`homeassistant/components/dhcp/__init__.py`, read) - this is the "Network Discovery → DHCP Browser" from the photo:

| Watchers | Source | Does OpenWrt router meet fixed IP? |
|---|---|---|
| `DHCPWatcher` (aiodhcpwatcher) | recorded DHCP requests | **No.** Routers with fixed IP do not transmit. |
| `NetworkWatcher` (aiodiscover, `SCAN_INTERVAL = 60 min`) | PTR lookup in own subnet, then ARP/neighbor table of HA host | **Yes, but only with a PTR entry.** aiodiscover only reports IPs that have a hostname **and** are in the ARP table (`aiodiscover/discovery.py:300–309`). |
| `DeviceTrackerWatcher` | States of all `device_tracker` with `source_type: router`, state `home`, attributes ip/mac/host_name | Yes, if the device is managed as a client on *a* router. |
| `DeviceTrackerRegisteredWatcher` | Signal `CONNECTED_DEVICE_REGISTERED` sending `ScannerEntity.async_prepare_to_add_to_hass` (`device_tracker/entity.py:54–70, 655–668`) | ditto. |
| `RediscoveryWatcher` | removed Config Entry → re-report previous MAC | – |

Each hit runs through `async_process_client()` (`dhcp/__init__.py:181–295`): link local and loopback are discarded, then matching the hostname matchers, the OUI matchers and `registered_devices`, then `discovery_flow.async_create_flow(…, discovery_key=DiscoveryKey(domain="dhcp", key=<mac>))`.

**Conclusion of path 1:**
- Our own `device_tracker` feed HA **automatically**. An OpenWrt device that is connected to one of our routers as a WLAN client (repeater, mesh/STA backhaul) is discovered with host name `openwrt*`, without any code of its own. Wired APs with a fixed IP do not fall into this (the tracker only recognizes WLAN clients).
- HA only finds wired routers with a fixed IP via ARP+PTR. This requires a reverse DNS entry, usually dnsmasq on the gateway, and a hostname that the matcher matches.
- The hostname is the bottleneck. The matcher can only safely cover `openwrt*` (factory setting). It does not affect renamed routers (e.g. “flur-ap”). That's what way 2 and optionally Zeroconf are for.
- `registered_devices` **doesn't** help here. It only affects devices that we have already registered with MAC-`connection`, i.e. those that have already been set up. We do not set `connections`, and retrofitting would merge devices from other integrations with the same MAC (risk).

## Evidence from OpenWrt

- **mDNS (`umdns`)**: The OpenWrt site [openwrt.org/docs/guide-developer/mdns](https://openwrt.org/docs/guide-developer/mdns) was blocked by bot protection. The content is evidenced from the search summary and the forum. On a device with umdns, by default `_ssh._tcp.local` appears on port 22 with TXT `daemon=dropbear` (via `procd_add_mdns` from dropbear). Further services are only available via `procd_add_mdns` or `/etc/umdns/*.json`. A `_http._tcp` for uhttpd/LuCI is **not** assigned. umdns is not part of the standard image. **Assumption** to check in P0.
- **SSDP**: Only `miniupnpd` (UPnP-IGD, optional package, almost only on the gateway) responds. The IGD already claims the core integration `upnp`. The fact that the `SERVER` header contains “OpenWrt” is **assumption** and not proven. SSDP is not suitable for APs.
- **Hostname**: Factory setting `OpenWrt` (`uci get system.@system[0].hostname`). DHCP client and dnsmasq provide it in lowercase.
- **ubus over HTTP**: uhttpd-mod-ubus answers `POST /ubus` with JSON-RPC 2.0. A call with the anonymous session `000…0` returns “Access denied” or `{"access": false}`, creates **no** session and does not require a password. The exact answer form is **assumption** and is proven in P1 against `scripts/mock_router.py` and reading against a real router.

## Results P0 (2026-12-02, read only, all six routers one after the other)

| Question | Result | Episode |
|---|---|---|
| Is it running around? | **On no router** (no `ubus` object, no packet; OpenWrt 25.12.x) | The Zeroconf matcher (P2) does not work for this user. It remains there for other HACS users. umdns is not installed. |
| What does umdns announce? | omitted (no umdns) | Assumption `_ssh._tcp` + `daemon=dropbear` remains unused, see gaps |
| Hostname per router | **All renamed**, none starting with `openwrt` | The DHCP matcher does not hit your own routers. This supports AK8 (no card). It encounters new devices with the factory host name `OpenWrt`. |
| PTR for static APs | **No PTR** for the AP addresses in the gateway's dnsmasq | ARP+PTR (`NetworkWatcher`) does not report the APs. Way 2 is necessary for wired APs with fixed IP. |
| lldpd present? | **Runs on all six.** Chassis Description: `OpenWrt <Version> @ <Hostname>`. An AP sees another AP as an LLDP neighbor with management IP and this description. | Signal (b) from path 2 is occupied. |
| Anonymous sample | `session access` with session `000…0` → `{"jsonrpc":"2.0","result":[0,{"access-group":{"unauthenticated":["read"]},…}]}`. A call denied by the ACL (`system board`) → `{"jsonrpc":"2.0","error":{"code":-32002,"message":"Access denied"}}`. No login, no session. | Assumption proven from “Receipts from OpenWrt”. `async_probe_ubus` recognizes both forms. Reading counter test from this machine: an AP responds via HTTPS/443, an unoccupied address does not result in a card. |
| What does HA see? | **Open:** the user looks at themselves in the DHCP browser | – |

## Evaluation of the paths

| way | Like | Hit rate at OpenWrt | False alarms | Load/Privacy | Review |
|---|---|---|---|---|---|
| **1a DHCP matcher `hostname: openwrt*`** | Manifest, HA provides the data | good with factory hostname. Static routers only with PTR, WLAN clients via our trackers | low (the name is specific). Sample filters the rest | no burden of your own | **implement (P1)** |
| 1b DHCP matcher MAC-OUI | e.g. B. Cudy, GL.iNet, AVM | hits hardware, not firmware | **high**: Factory firmware from the same manufacturer. AVM-OUI meets every real FRITZ!Box (core integration `fritz`) | every message = sample | **do not implement** (F3) |
| 1c `registered_devices` | Manifesto | only already registered devices | – | – | **not necessary**. At most for IP changes, for that you would need MAC-`connections` (risk) |
| **1d Zeroconf `_ssh._tcp.local.` + `daemon=dropbear`** | Manifesto | only with umdns installed. Then regardless of the hostname | low (dropbear-mDNS is practically typical for OpenWrt). Sample filters | none | **implement (P2)**, primarily benefits other HACS users |
| 1e SSDP | Manifesto | only gateway with miniupnpd | Overlap with `upnp` | – | **do not implement** |
| **2 Own synchronization of known LAN clients** | Leases, ARP and LLDP of all loaded routers → Candidates → `discovery_flow.async_create_flow(source=integration_discovery)` | also finds **wired, renamed** OpenWrt devices with fixed IP (ARP), securely via LLDP description “OpenWrt” | low as long as only candidates with signals are rehearsed | no new ubus calls. Maximum of 1 HTTP sample per new candidate per HA runtime | **implement (P3)** |
| 3 Own scanner | Ping/Port Sweep | high | – | Load, Security Alarms (IDS), Data Protection, Against the HA Guideline | **not applicable** (user decision) |

Why a separate scanner (3) is ruled out: The HA documentation requires using shared discovery instead of your own scanners or mDNS stacks. A sweep across the entire subnet puts a strain on the network and devices, acts like an attack (IDS, security center of your own integration!) and captures third-party devices. Way 2 works without it because the routers already know their neighbors.

Where the line lies between path 2 and a scanner: **Not** every ARP client is sampled. Only those who carry a passive signal are tested:
(a) Hostname from Lease, PTR or Tracker matches `openwrt*`,
(b) the LLDP chassis description contains “OpenWrt”,
(c) an optional narrow manufacturer OUI list only if F3 is so decided.

## Components and data flow

```mermaid
flowchart LR
  subgraph HA["Home Assistant (Core)"]
    D1["DHCP-Pakete"] --> M["dhcp-Matcher hostname openwrt*"]
    D2["ARP+PTR alle 60 min"] --> M
    D3["device_tracker source_type router<br/>(auch unsere WLAN-Clients)"] --> M
    Z["zeroconf _ssh._tcp daemon=dropbear"]
  end
  subgraph INT["openwrt_router"]
    C["Coordinatoren aller Router<br/>leases / arp_table / lldp_neighbors"] --> K["discovery_candidates.py<br/>(reine Logik)"]
    K -->|neuer Kandidat| IF["discovery_flow.async_create_flow<br/>source=integration_discovery"]
    M --> F["config_flow: async_step_dhcp"]
    Z --> FZ["async_step_zeroconf"]
    IF --> FI["async_step_integration_discovery"]
    F & FZ & FI --> G["_async_discovered(ip, mac, name)"]
    G -->|bekannt: Host/IP/MAC eines Eintrags| A1["abort already_configured"]
    G --> P["api.py: async_probe_ubus(session, ip)<br/>anonym, ohne Login"]
    P -->|kein JSON-RPC| A2["abort not_openwrt_router"]
    P -->|ok| DC["discovery_confirm:<br/>Port, Protokoll, Benutzer, Passwort"]
    DC --> R["bestehende Validierung → checklist → Eintrag &lt;host&gt;_&lt;port&gt;"]
  end
```

Affected files:
- `manifest.json` (dhcp, zeroconf)
- `config_flow.py` (three discovery steps, one common helper, `discovery_confirm`)
- `api.py` (a sample function. Iron rule: HTTP only here)
- new `discovery_candidates.py` (pure logic, P3)
- `api.py`-LLDP parser (take chassis description, P3)
- `__init__.py` (wire listener, P3)
- `const.py`, `strings.json`, `translations/en.json`, `translations/de.json`
- Tests, README, CHANGELOG

Poll cost: **no** additional ubus/SSH calls. Sample: one HTTP POST per new candidate, time limit 5 s, private IPv4 addresses only, without credentials.

ACL change: **no**.

## Process in the Config Flow (suggestion)

1. **`async_step_dhcp(DhcpServiceInfo)` / `async_step_zeroconf(ZeroconfServiceInfo)` / `async_step_integration_discovery(dict)`** normalize to `(ip, mac | None, name)`.
   - Zeroconf does not provide MAC. The MAC is looked up from the ARP tables of the loaded routers (no network call), otherwise it remains `None`.
2. **Common Helper `_async_discovered()`**:
   1. IP must be private and cannot be link-local or loopback (like `_validate_host`).
   2. **Duplicate check without schema change:** Abort `already_configured` if
      - the IP of `host` is any entry of this domain (router **or switch**, any port),
      - the IP is an interface IPv4 of a loaded router,
      - the MAC is in the own MACs of a loaded router (board MAC, BSSIDs, STA MACs, `collect_own_macs`), or the MAC is attached to an entry as `discovery_keys` (HA saves it for entries created via discovery).
      - If the appropriate entry is set to *setup_retry*, it will be reloaded (HA guideline: “device is obviously online again”).
   3. `await self.async_set_unique_id(format_mac(mac))`, without MAC `f"discovered_{ip}"` (prefix does not conflict with either `<host>_<port>` or `snmp_…`). Then `self._abort_if_unique_id_configured()`. This captures ignored entries and HA aborts parallel flows with `already_in_progress`.
   4. **Sample** (see F1): `api.async_probe_ubus()` → no JSON-RPC → `abort not_openwrt_router`. Timeout → `abort cannot_connect`. Both quiet, no map.
   5. `self.context["title_placeholders"] = {"name": <Hostname oder IP>}` → card “OpenWrt Router (<Name>)”.
3. **`async_step_discovery_confirm`**: Form with port, protocol, user, password. The host is fixed, the description names it. HTTPS detected during the probe sets the port and protocol. The input goes through the same validation as `async_step_router` (pull logic into a common helper, behavior of `router` unchanged). Success → `async_step_checklist` → Entry with unique_id `<host>_<port>`.
4. **Access data** is always entered by the user. Discovery never sends passwords, including default passwords.

### unique_id: is there a need for a more stable ID?

| option | Description | Review |
|---|---|---|
| **A (Recommendation)** | Entry unique_id remains `<host>_<port>`. The discovery **flow** uses the MAC as unique_id (ignore, parallel flows), the helper detects the duplicates via host, IP and MAC from runtime data | no migration, no risk triggers, existing entries unaffected. Gap: Entry with hostname instead of IP **and** not currently loaded → possibly an unnecessary card (rarely, “Ignore” helps) |
| B | Additionally save the LAN-MAC (`network.device status` → `br-lan` `macaddr`, already in the poll) as `mac` in `entry.data`, minor version 2→3 | Duplicates can be recognized even for entries that have not been loaded, the basis for IP changes. Costs: Config entry migration (risk trigger), downgrade ignores the field harmlessly |
| C | change unique_id to MAC | **rejected**: `system board` usually does not provide a MAC, identical devices report the same (docstring of `_compute_unique_id`), migration risk, previous break 1.48.0 |

**Assumption** to check in P1: The coordinator holds `network.device status` (with the `br-lan`-MAC) in its data or can derive it without a new call.

### IP change

Fixed IPs make it rare for users. With option A: A router that moves appears as a new card because its MAC no longer matches any **loaded** entries. The old entry then runs in *setup_retry*. Variants see **F2**.

## Differentiation from managed switches

- The switch (TP-Link, SNMP v2c, `snmp_<host>_<port>`) is **not** discovered. HA does not have SNMP discovery, and an SNMP probe to third-party devices would be equivalent to a scanner.
- The matchers are not allowed to hit him. `openwrt*` does not hit any TP-Link switch and there is no TP-Link OUI.
- The duplicate check also excludes **switch hosts**. Way 2 excludes the bridge MAC of the switch entry (`_bridge_mac` in `config_flow.py`, stored as `bridge_mac` in the switch entry).
- Step `user` (router/switch selection) remains unchanged. Discovery jumps directly into the router path.

## Risks and Compatibility

- **False positives:** Pre-filtered by hostname/LLDP, the sample decides (F1). Residual risk: another device is called `openwrt*`. The sample catches that.
- **Many cards:** maximum one flow per MAC (`already_in_progress`), “Ignore” works per MAC. Method 2 remembers which candidates have already been reported for each HA term. Many real OpenWrt devices (e.g. mesh with 10 APs) have 10 cards, which is intentional. Path 2 can be switched off (F4).
- **Test on external devices:** only candidates with signal, only private IPs, without access data, 5 s time limit. It does not appear to be an attack; the integration's security center does not evaluate its own HTTP requests. Debug logs mask the MAC (`core_masking`).
- **Data protection:** Hostname and MAC of a candidate end up in the flow context (only visible to admins), not in the diagnostics and not in INFO logs.
- **Router load:** no new ubus calls. The sample on a real OpenWrt device costs an anonymous rpcd call and does not create a session.
- **HA lower limit 2026.2.0:** `DhcpServiceInfo`/`ZeroconfServiceInfo` from `homeassistant.helpers.service_info.*`, `discovery_flow.async_create_flow` and `DiscoveryKey` are present.
- **Interventions in the registry:** none. No `connections` because they would merge devices from other integrations with the same MAC.
- **Quality Scale:** `discovery` and `discovery-update-info` are gold rules. P1–P3 fulfill `discovery`, `discovery-update-info` only with F2 = B/C. The classification remains `silver` until the user decides otherwise.
- **Return path:** Remove manifest matcher and steps, revert version. With option A, no saved state remains except ignored entries (harmless, can be deleted in HA).

## Work packages

| ID | role | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| P0 | Master (reading) | Clarify situation without changing devices (commands below) | – | – | S | Answers to umdns, hostnames, PTR, lldpd and DHCP browser entered in the plan |
| P1 | HA | DHCP discovery: `async_probe_ubus` in `api.py`, `async_step_dhcp`, helper `_async_discovered`, `discovery_confirm`, pull validation from `router` into a helper, manifest `"dhcp": [{"hostname": "openwrt*"}]`, strings (flow_title, step, abort `not_openwrt_router`, `already_in_progress`) in strings/en/de | `api.py`, `config_flow.py`, `manifest.json`, `const.py`, `strings.json`, `translations/*.json`, `tests/test_config_flow_discovery.py`, `tests/test_api.py` | P0 (non-blocking) | M | AK1–AK5, AK7. hate-proof green. Existing flow tests remain green |
| P2 | HA | Zeroconf: Manifest `{"type": "_ssh._tcp.local.", "properties": {"daemon": "dropbear"}}`, `async_step_zeroconf`, MAC from ARP data | `manifest.json`, `config_flow.py`, Tests | P1 | S | Tests for zeroconf hits, duplicate, missing MAC green |
| P3 | HA + OpenWrt | Own comparison: LLDP parser keeps the chassis description, new `discovery_candidates.py` (pure: data of all routers + known routers/switch → candidates), listener in `__init__.py` after each poll, `async_step_integration_discovery`, `DiscoveryKey` per MAC, memory per runtime, option switch (F4) | `api.py` (Parser), `discovery_candidates.py`, `__init__.py`, `config_flow.py`, `const.py`, Strings, Tests | P1 | M | AK6. Candidate tests with `tests/full_router_kit.py`, own router and switch never candidate. Snapshot tests green |
| P4 | HA | **not applicable (F2 a).** Was: optional, depending on F2: IP change (Option B: MAC in `entry.data`, minor migration, host update or repair note) | `config_flow.py`, `__init__.py`, Tests | P1, F2 | M | Migration test old→new, downgrade harmless |
| P5 | Documentary | README (Discovery section, how umdns/hostname help), CHANGELOG (Unreleased section), TODO, plan according to `docs/plans/` | Documentary | P1-P3 | S | Part of PR 2. Version and release is made by the master (1.56.0) |

PRs: **PR 1 = P1+P2** (Path 1 complete), **PR 2 = P3+P5** (Path 2 and documentation). P4 is omitted. The master makes release 1.56.0 after the merge.

### P0 – reading clarification (no change to devices)

Router accesses one after the other, read only, via the SSH profiles of the six routers:

| Question | Command (reading) | expectation |
|---|---|---|
| Is it running around? | `ubus list umdns` · OpenWrt 25.x: `apk info -e umdns` · older: `opkg list-installed umdns` | Object/package exists yes/no |
| What does umdns announce? | `ubus call umdns browse` | `_ssh._tcp` with `daemon=dropbear`? |
| Hostname per router | `uci -q get system.@system[0].hostname` | `OpenWrt` or renamed |
| PTR for static APs | on the gateway: `nslookup <AP-Adresse> 127.0.0.1` | Name available yes/no (requirement for ARP+PTR) |
| lldpd present? | `pgrep lldpd` or `lldpcli show chassis -f json` | Description contains “OpenWrt”? |
| What does HA see? | **User** looks in HA: Settings → System → Network → Network Discovery → **DHCP Browser** | Are the routers there with host names? (no device access required) |

## Test strategy and validation

- **Unit (local, `scripts/checks.py`)**, pattern like `tests/test_config_flow.py:140–215` (MagicMock-hate, real `_abort_if_unique_id_configured`):
  - DHCP hits new → form `discovery_confirm` with `title_placeholders`
  - IP = host of a router entry (port 80 **and** 443) → `already_configured`
  - IP = Host of a **Switch** entry → `already_configured`
  - MAC/IP of a loaded router (interface IP, BSSID, STA-MAC) → `already_configured`
  - Entry in *setup_retry* → Reload triggered
  - ignored MAC → abort
  - second flow of the same MAC → `already_in_progress`
  - Sample: JSON-RPC error response = OpenWrt, HTML/404/no JSON → `not_openwrt_router`, timeout → `cannot_connect`. No login call, no password in the request.
  - Confirm: wrong password → error on same step. Success → `checklist` → unique_id `<host>_<port>`.
  - Zeroconf without MAC → unique_id `discovered_<ip>`, with MAC from ARP → MAC
  - `discovery_candidates`: Lease with `openwrt*`, ARP-only + LLDP “OpenWrt”, own router, switch bridge MAC, public IP, repetition in the same run → only one flow
- **Manifest test:** `manifest.json` contains exactly the expected matchers (protection against too broad matchers, no OUI without decision).
- **Regressions:** `tests/test_unique_ids_snapshot_v1494.py`, `tests/test_wifi_switch_ids_v1492.py`, `tests/test_config_flow*.py` unchanged green.
- **CI:** tests (3.13/3.14), **hateproof** (checks manifest schema and that discovery steps set a unique_id), HACS.
- **Real hardware/HA (reading):** Negative test AK8 on the real instance after the deployment has been released (HA backup beforehand, according to the release process). The logs of `homeassistant.components.dhcp` on Debug show “Matched … openwrt_router” along with the reason for the abort.
  - **Gap:** There is no positive test without an OpenWrt device that has not been set up (F5).
- **Review:** independent, mandatory (new HTTP requests to external devices, diagnostic and log content).

## Decisions

- 2026-12-01 – Way 1 (HA discovery via manifest) + Way 2 (own comparison of known LAN clients), no own scanner – user (“1&2”)
- 2026-12-01 – No OUI matcher, no SSDP – too many false positives or only gateway with miniupnpd – scheduler (suggestion, see F3)
- 2026-12-01 - Entry unique_id remains `<host>_<port>`, the discovery flow uses the MAC - no migration, existing entries untouched - Scheduler (suggestion)
- 2026-12-01 - Sample code is in `api.py`, candidate logic as a pure module `discovery_candidates.py` - Architecture rules - Planner
- 2026-12-01 - F1 a (anonymous sample), F2 a (nothing automatic when changing IP, P4 omitted), F3 a (host name `openwrt*`, LLDP "OpenWrt", Zeroconf/dropbear), F4 a (option switch, default on), F5 a (only unit tests + negative test), unique_id variant A - user (all recommendations accepted)
- 2026-12-02 - The duplicate detection is in the pure module `discovery_model.py` (used by PR 1 and PR 2), the candidate search in `discovery_candidates.py`, the runtime (memory, flow start) in `discovery_scout.py` - implementation, pattern like `follow_model`/`follow_engine`
- 2026-12-02 - The sample tries HTTPS/443 first (without certificate checking, no secrets are sent), then HTTP/80, without following redirects. The result sets the port and protocol in the confirmation step - implementation
- 2026-12-02 - The option switch (F4) applies per router entry: Only routers with the switch switched on deliver candidates from their leases, ARP and LLDP implementation

## Open questions for the user

**F1 – Verification request (sample) before displaying the map?**
- a) Yes: an anonymous `POST /ubus` (without password, without session) to the candidate. A card only appears if there is an OpenWrt response. **← Recommendation**, it almost completely eliminates false alarms.
- b) No: the card appears solely on the signal and is only checked during setup. Zero requests to third-party devices, but more false alarms.
- c) Sample only for path 2, not for HA hits.

**Q2 – What to do if a known router appears with a new IP?**
- a) Nothing automatic: a new card appears, the old entry remains (in P1 anyway). **← Recommendation for now** (fixed IPs, no migration risk)
- b) Repair note “Router found at new address – take over?”, save the MAC in `entry.data` (P4, minor migration)
- c) Apply automatically (HA standard, gold rule), only if the old host is not reachable (P4, migration)

**Q3 – What signals are enough for a candidate?**
- a) Hostname `openwrt*` + LLDP description “OpenWrt” (+ Zeroconf/dropbear if umdns is running). **← Recommendation**
- b) as a, plus a short manufacturer OUI list of typical OpenWrt hardware, each with a sample. Finds renamed routers without LLDP, but brings more requests and false positives with factory firmware.
- c) hostname only

**F4 – Should your own adjustment (way 2) be able to be switched off?**
- a) Yes, radio button “Suggest additional OpenWrt devices in the LAN”, default **on**. **← Recommendation**
- b) Yes, standard off
- c) No switch (HA only offers “Ignore” per device)

**Q5 – How to really check the positive case?** All six routers are set up.
- a) Only unit tests + negative test on the real instance, name the gap. **← Recommendation**
- b) Temporarily add an OpenWrt x86 test system (VM) with host name `OpenWrt` to the LAN. Needs approval according to the VM rules.
- c) For an AP, install umdns as a test (package installation, release required), for the Zeroconf route.

**Addition (assumption to be clarified in P0, no decision necessary):** It is unknown whether umdns is running on the routers. The Zeroconf matcher is still installed (for other HACS users). umdns is only installed on your own routers with explicit approval.

## Deviations and gaps in implementation

- **AK6:** “A maximum of one HTTP request per candidate” means in implementation: one check per candidate and HA run, with up to two attempts (HTTPS/443, then HTTP/80). One of them is enough if the first one answers.
- **Way 2 uses leases and LLDP, not the ARP table as a signal.** ARP is only used to look up the MAC of an LLDP neighbor without a MAC chassis ID. An ARP entry without a hostname or LLDP signal is never checked (otherwise it would be a scanner).
- **Option switch per router:** Only routers with `discovery_suggest` on (standard) provide candidates. All over means: Path 2 is over.
- **Gap:** A setup router that is not currently loaded and whose LLDP management IP is not its `host` could generate a redundant map (then "Ignore"). The same applies to entries whose `host` is a name instead of an IP.
- **Gap:** Zeroconf only proven via unit test (no umdns in the user's network), no positive test on real hardware (F5 a).

## Test protocol

- 2026-12-02 Implementation on `origin/main` @ 49c0ef4 (v1.55.0). P0 reading on all six routers (umdns, hostname, PTR, lldpd, anonymous sample). Checked plan line details against 1.55.0 and changed to function names where they had moved.
- 2026-12-01 Planning on `origin/main` @ 810654e (Worktree `docs/master-router-plan`, read only). Sources read: HA-Core `dev` (dhcp, device_tracker/entity, loader, hassfest manifest/config_flow, config_entries), aiodiscover 3.3.2, HA developer documentation (manifest, config-flow, network-discovery). The OpenWrt mDNS documentation was blocked by bot protection, proven via search and forum.
