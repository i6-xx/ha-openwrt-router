[English](README.md) · [Deutsch](README.de.md)

> **Bilingual fork:** this fork adds English/German language switching. It has no separate release. Use the [fork installation instructions](INSTALL.en.md#installing-this-bilingual-fork) to install this version. Upstream release badges describe the original project.

<p align="center">
  <img src="docs/images/readme-banner.en.svg" alt="OpenWrt Router – Your network. Your Home Assistant." width="100%">
</p>

<p align="center">
  <strong>Your OpenWrt network at a glance – directly in Home Assistant.</strong><br>
  A community integration for routers, access points and connected devices.
</p>

<p align="center">
  <a href="https://github.com/magicx78/ha-openwrt-router/releases/latest"><img src="https://img.shields.io/github/v/release/magicx78/ha-openwrt-router?label=RELEASE&amp;color=aaff00&amp;labelColor=060412" alt="Upstream release"></a>
  <a href="https://github.com/magicx78/ha-openwrt-router"><img src="https://img.shields.io/badge/HACS-CUSTOM-aaff00?labelColor=060412" alt="HACS Custom Repository"></a>
  <a href="https://github.com/magicx78/ha-openwrt-router/actions/workflows/tests.yaml"><img src="https://img.shields.io/github/actions/workflow/status/magicx78/ha-openwrt-router/tests.yaml?branch=main&amp;label=TESTS&amp;labelColor=060412&amp;color=00ffaa" alt="Tests"></a>
  <a href="https://github.com/magicx78/ha-openwrt-router/issues"><img src="https://img.shields.io/badge/COMMUNITY-WELCOME-ff0088?labelColor=060412" alt="Community welcome"></a>
</p>

<p align="center">
  <a href="#01--at-a-glance">Overview</a> ·
  <a href="#03--installation">Installation</a> ·
  <a href="#04--project-status">Project status</a> ·
  <a href="#05--get-involved">Participate</a> ·
  <a href="https://github.com/i6-xx/ha-openwrt-router/blob/main/INSTALL.en.md">Documentation</a>
</p>

---

> [!IMPORTANT]
> **We are still learning - and would be happy to get help!** We are beginners and are developing this project with a lot of curiosity, experimentation and support from AI: **Vibe Coding**. The project continues to actively grow. Bugs, improvement ideas, code reviews and friendly tips are expressly welcome.

## `01 /` At a glance

**OpenWrt Router** connects your OpenWrt devices to Home Assistant via the local **ubus/rpcd interface**. This means you can see important information about your network in one place and operate selected functions directly from Home Assistant.

| | What awaits you |
| :--- | :--- |
| 🕸️ **Network Topology** | An interactive map for gateway, access points, connections and clients. |
| 📊 **Monitoring** | Sensors for system health, network traffic, WiFi and other router data. |
| 📡 **WiFi & Devices** | Connected clients and device status at a glance; Control WiFi functions. |
| 🩺 **Network Diagnostics** | Events, incidents and health scores help with troubleshooting. |
| 🗂️ **Configuration** | Optional backups, version comparison and change detection. |
| 🛡️ **Security Center** | Optional observational network security advisories. |
| 🔎 **Network Diagnostics** | Optional check of the router, gateway, WAN, Internet and DNS chain (panel: “Network diagnostics”). |
| 📈 **Traffic Analytics** | Optional traffic analysis for each router: WAN, ports, VLANs, WLAN clients (only as a pseudonym), history and abnormalities. |
| 🔌 **Managed Switch** | Optionally a switch via SNMP v2c, read only: ports, link, rates, space in the topology (from 1.54.0). |
| 👑 **Master Router** | Optionally, selected routers also switch on a WiFi network (e.g. the guest WiFi) when you switch it on the master (from 1.55.0). |
| 🔍 **Automatic detection** | New OpenWrt devices on the LAN appear under Discovered; you just enter the access data (from 1.56.0). |

The data available depends, among other things, on the router, its permissions and the setup.

## `02 /` A network. More overview.

### 🕸️ Topology panel

The network view shows routers and access points, their connections and clients. Search, filters and detailed views help you take a closer look at individual devices. Views for status, VLANs and data traffic are supported, among other things.

Since 1.59.0, gateway and all access points have the same **router card**: status, LAN/WAN/uptime, CPU and RAM with history, VLANs, one tile per real socket (WLAN, tunnel and internal interfaces no longer count since 1.59.1) and a drawn back with sockets and LEDs (empty sockets remain dark). Each router has exactly one uplink, measured before derived; a connection without an assigned direction is listed as “direction unknown” in the cabling. **Cables run from socket to socket** and can be tapped. **Routers can be moved** (mouse, fingers, arrow keys); Only the respective browser remembers the arrangement. Animations can be switched off in the status bar. The Switch card remains as it is.

The panel has the IoT OWL design (dark, acid green, Syncopate, Barlow, JetBrains Mono); The integration itself supplies the fonts; the panel does not load anything from the Internet. Before/After pictures: [`docs/images/owl-brand/`](docs/images/owl-brand/). Still open: a symbol or text next to the status colors for colorblind users.

**Good to know:** The Panel and its snapshot API are only accessible to administrators by default. Access can be expanded in the integration options; normal Home Assistant entities follow the usual Home Assistant access rules.

### 🩺 Network Intelligence & Client Stability

The diagnosis evaluates existing data and shows events, incidents and possible causes. A health score summarizes the condition, provided there is enough current data. There is also a stability view for WLAN clients.

➡️ [Network Intelligence](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/network-intelligence.en.md) · [Client Stability](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/client-stability.en.md)

### 🗂️ Configuration Manager

Back up router configurations, compare versions and detect changes: The Configuration Manager is optional for each router and switched off by default. **Restore is currently manual.**

➡️ [To Configuration Manager](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/configuration-manager.en.md)

### 🛡️ Security Center

The optional Security Center collects and evaluates security information. It is disabled by default and works observationally.

➡️ [To Security Center](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/security-center.en.md)

### 🔎 Network Diagnostics (network diagnostics, from 1.47.0)

Checks the chain Router → Gateway → WAN → Internet → DNS and names each link “healthy”, “impaired”, “failed” or “unknown”; missing data is never considered healthy. The module is turned off by default; then there is no measurement and no writes. It does not make any additional router calls per poll and does not require any new router rights. Measurements are only carried out from Home Assistant (TCP, DNS, HTTP) against targets that an administrator sets up; There are no tests on the router yet.

➡️ [For network diagnostics](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/network-diagnostics.en.md)

### 📈 Traffic Analytics (from 1.49.0)

Shows traffic across WAN, ports, interfaces, VLANs and WLAN clients, with history, top talkers, abnormalities and uplink utilization (Traffic Analytics panel tab). The numbers come from the counters that the integration queries anyway; there is no packet analysis and no DNS or web addresses.

- **Turn on per router** in the integration options (`traffic_enabled`, off by default). When turned off, there is no memory and no entity. Three additional queries (iwinfo, sysfs, flow offloading) have their own switches; None of them need new router rights.
- **Sensors**: WAN download, WAN upload, WAN traffic total and peak (24 h) on the gateway, uplink utilization and errors per router, two fleet sensors, optionally up to 20 client sensors “WLAN traffic on the AP”.
- **History**: Profile `compact` (default) or `standard`, both with hourly values ​​for 14 days. Measured: a total of approx. 1.7 MB (`compact`) or 3.3 MB (`standard`) on the disk for a test fleet with 6 routers.
- **External Collector** (optional): sends flows over HTTPS with its own user without admin rights and long-lived token. Home Assistant does not call collector. Collated collector values ​​are deprecated in this release.
- **Data protection**: Clients, routers and users only appear as pseudonyms, even for administrators. No MAC, no hostname and no IP in entities, log or diagnostics.
- **Interaction** (from 1.49.1): Bottleneck findings indicate radio airtime and repetitions from WiFi RF; the Security Center enters traffic information into its timeline (never just one incident).
- **Limits**: Client counters on the AP are not internet consumption. Not yet tested on real routers and not in the browser.

➡️ [To Traffic Analytics](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/traffic-analytics.en.md)

### 🕰️ Time travel (Network Time Machine, from 1.50.0, own history from 1.51.0, status and comparison from 1.52.0)

Puts the events of the existing modules on a timeline (Time Travel panel tab): Audit log, configuration versions, Network Intelligence events and incidents, and the Security Center timeline, most recent first and ordered by days. Since 1.51.0, a **own history** has been added that survives HA restarts.

- **Turn on** with a switch for all routers in the integration options (“Network Time Machine for all routers”, `time_machine_enabled`, off by default).
- **Own History** (1.51.0): Router and fleet outages with duration, HA and observation gaps, channel/DFS changes, missing radio modules, uplink and role changes, configuration changes and references to audit entries, for 14 days. Outages that began before the time window are listed at the top of the “In progress since before the time window” block.
- **Client History** (1.51.0) behind its own switch (`time_machine_clients`, off by default): sessions per client with router, band and switching in the Client Sessions view, for administrators only. Clients only as a pseudonym. **Turning off** the switch or Time Machine **deletes all client histories immediately**; the course of the infrastructure remains.
- **State at time** (1.52.0, "State" view): reachable for each router, role, uplink and radio at a selected time, as well as ongoing outages, open incidents, hourly values ​​of traffic and radio utilization, for administrators configuration versions and connected clients. What is inferred is called “derived,” what is uncertain is “unknown” with a reason. Only known for times after the update to 1.52.0.
- **Comparison** (1.52.0): two points in time side by side, only what changed, events, incidents and (admins) configuration changes in between.
- **Export** (1.52.0, administrators only): the time slot markers as a JSON file, without names and without client histories, each export in the audit log.
- **Jumps**: “Open in tab… →” leads to Security Center (Incident), Configuration (Router), WiFi Intelligence, Network Diagnostics or Traffic Analytics if the user has the tab.
- **No additional router call**: everything comes from the data that the integration retrieves anyway. No entities.
- **Filter**: Time window (1 hour to 14 days or your own window of state and comparison), source, severity, router, type and (admins) client; “Load Older” scrolls back.
- **Rights**: Administrators see everything; other users only with a shared panel and without audit log, configuration, references and client histories.
- **Privacy**: no MAC, no IP, no hostname stored. Hostnames only shows the view for administrators as long as the client stability knows the client.
- **Limits**: not retroactive; No data is recorded while Time Machine is off; Configuration changes only as a number. no WAN state at the time; the export does not contain any client histories. Not yet tested on real routers and not in a real instance; The views up to 1.51.0 were viewed headless in Firefox, status and comparison not yet.

➡️ [To Time Machine](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/time-machine.en.md)

### 🩹 Self-Healing (from 1.53.0, just watch)

Evaluates the root incidents of Network Intelligence and shows which repair would fit. **Self-healing does not change anything on a router**: no own router call, no repair, no release, nothing happens by itself. Since 1.59.2, a path for a dnsmasq restart approved by the administrator has been prepared in the code, but blocked by a release lock: the writing routes reject every call, and no router can be set to "release". It will only be opened after acceptance testing on real hardware. Since 1.59.3 the path has been completed (admin steps, preliminary check no more than every 30 s per router), but the lock `WRITE_PATH_RELEASED` remains closed; The tab then only shows the message that Self-Healing is being observed. Since 1.59.4, self-healing fills the receipts for a dnsmasq restart from the existing poll data and suggests it for release on an access point without its own DHCP pool; it remains blocked on the gateway with pool. Nothing is executed in 1.59.4 either. Since 1.59.0, the route `plans` in the block `preflight` shows the real precheck blocking reasons, and the memory uses format 1.3.

- **Turn on** with a switch for all routers in the integration options (“Self-Healing for all routers”, `self_healing_enabled`, on by default); every router is in “watch” mode.
- **Self-Healing panel tab** under Enterprise, read-only: Overview, router and mode (with blocks), records with history, explanation and “What would block”, display settings. No button that changes anything; If a value is missing, it says “unknown”.
- **Entities, read only**: seven for the entire fleet (mode, active, waiting, successful and failed repairs, last result, “Auto-Heal active”) and one diagnostic sensor “Self-Healing mode” per router. Turning it off removes it.
- **Event** `openwrt_router_remediation_event` for each new suggestion, plus entries in the audit log.
- **Existing buttons and switches** (restart, services, WLAN) work as before; Every pressure is recorded in the audit log, even with self-healing switched off.
- **Data protection**: only identifiers and reason codes are stored, no MAC, no IP, no hostname; Only administrators see the entries.
- **Limits**: not yet tested on real routers and not in a real instance. Repairs with approval are built but blocked until hardware acceptance.

➡️ [To Self-Healing](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/self-healing.en.md)

### 🔌 Managed Switch (from 1.54.0, SNMP v2c, read only)

Includes a managed switch that responds to SNMP v2c (developed on the TP-Link TL-SG3424). The integration only reads it, **it never changes anything on the switch** and nothing changes on the routers.

- **Setup:** turn on SNMP with a reading community on the switch. Then add **OpenWrt Router**, select “Managed Switch” and enter address, UDP port (usually 161) and community. The dialogue shows what he found; the community is saved like a password and blacked out in the diagnosis.
- **Switch options:** Query interval (default 30 s), “Automatically assign ports” (default on), “Change connection” and **“Port occupancy”**: for each router, the switch port on which it is plugged in and the gateway port on which the switch is attached.
- **Port assignment automatically (from 1.57.0, TL-SG3424 only):** The integration reads the private MAC table of the switch in small chunks only (one round every 5 minutes, pages of a maximum of 32 lines, one page per update). From this it recognizes the uplink port (the gateway's MACs are located there), routers that are only behind another port ("measured"), and known WLAN devices per port (only as a list on the port, they are not moved in the image; other MACs only as a number). **The manual port assignment always has priority:** if the measurement agrees with it, the line is called “measured, confirmed entry”; if it deviates, the entry remains and an objection is displayed. No MAC address from the table ends up in entities or in the diagnosis (only numbers there).
- **What is displayed:** a device with “Available”, “Uptime” and “Ports with Link”; per port “Link”, receive and send rate (other port values ​​such as speed, errors and dropped packets are off by default). In the topology panel a card with front panel and port LEDs; each line to the switch says whether it is measured, plotted, derived or assumed, contradictions are marked. Since 1.59.3, the gateway port is derived even if the switch itself never speaks to the gateway: If there are at least two devices behind the switch on the gateway on a port, this is the port to the switch (dashed line “derived”); without proof, the card states the reason. An unknown value is “unknown”, never 0.
- **Warnings (from 1.55.0):** Binary sensor “Broadcast storm” and the event `openwrt_router_switch_storm_event` (start/end, fixed thresholds 1000 broadcasts/s or 5000 multicasts/s or 20 times the usual value, at least 60 s long); For the TL-SG3424 there is also “loop detected”, “loop protection” and repair instructions if no loop protection is switched on or the switch reports a loop. This is also read-only: the integration does not activate any protection or block any ports.
- **Limits:** read only and SNMP v2c only (no v3). The TL-SG3424 knows **no LLDP** and provides **no MAC table** via the standard MIBs; the automatic port assignment uses its private table and is only available for this model. For other switches, the **port assignment is entered manually in the options**. The automatic port assignment is only checked on the simulated switch, not yet on the real switch in a real Home Assistant instance.

➡️ [To Managed Switch](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/managed-switch.en.md)

### 👑 Master router (from 1.55.0)

A router becomes the **master**: If you switch a selected WiFi network (e.g. the guest WiFi) on or off, the other selected routers also switch on the same network. You continue to use the usual WLAN switch on the master; no new entity is created.

- **Turn on** in the router options: “Master for other routers” (`follow_master_enabled`, off by default). A second step asks the **following routers** and the **networks** (guest networks preselected) whether routers that were offline will be **followed** and whether the followers should **aligned** now.
- **Which network:** recognized by the SSID, exactly where the master has the band, otherwise on all bands of the follower. Only access point networks are switched. A network that any router uses as an **uplink** cannot be selected so that no router locks itself out. Home Assistant remembers every uplink seen as long as the router entry exists, even if the router is not currently loaded.
- **How ​​to switch:** one after the other with a pause of about 5 s, via the same path as a click on the follower switch (with lock during ongoing repair and audit entry). Even a change directly to the master (for example in LuCI) is passed on the next time it is called up.
- **If something doesn't work:** The attribute `follow` on the master's WLAN switch shows the status for each follower (`in_sync`, `differs`, `not_present`, `offline`, `not_switchable`, `refused_busy`, `failed`). If a follower is offline, blocked or failed, a repair message appears that disappears on its own. A follower who was offline will be followed when he returns (changes up to 24 hours old). If you switch a follower by hand, it stays like this (`differs`), without any notice.
- **Rules:** Each router follows at most one master, one master never follows another (no chains); multiple masters in a fleet are possible.
- **Without this feature:** An HA **switch group** (helper “group” → “switch”) from the guest WLAN switches of all routers also switches them all together. However, you have to maintain it yourself with new routers; it does not pass on changes directly to the router, does not track routers that were offline, and does not show which router failed.
- **Limits:** not yet tested on real routers and not in a real Home Assistant instance. Each switching restarts the follower's network and its clients briefly lose the connection.

### 🔍 Automatic detection (from 1.56.0)

If an OpenWrt device appears in the LAN that does not yet have an entry, Home Assistant shows the card “Discovered: OpenWrt Router” under **Settings → Devices & Services**. One click opens a step with a fixed address; Port and protocol are pre-filled, **You enter the user and password yourself**. This is followed by the usual checklist. Routers that have already been set up and the managed switch do not generate a map.

- **How ​​devices are found:**
  1. **Home Assistant itself** (manifest): a hostname starting with `openwrt` (DHCP packet, ARP plus reverse DNS, or a WiFi client of our routers), or dropbear's zeroconf announcement `_ssh._tcp` if the device is running `umdns`.
  2. **Your own routers**: After each retrieval, the integration looks in the DHCP leases and LLDP neighbors of the routers for devices with host name `openwrt…` or the LLDP description “OpenWrt”. This also finds renamed, cable-connected routers with a fixed IP, as long as they are running `lldpd`. Can be switched off for each router in the options: “Suggest additional OpenWrt devices in the LAN” (`discovery_suggest`, on by default).
- **Check before card:** Each candidate receives an anonymous request to `/ubus` no more than once per Home Assistant run (first HTTPS/443, then HTTP/80, 5 s). It does not contain a password and does not create a session on the router. Only if the device responds like OpenWrt does the map appear.
- **No network scan:** no ping or port sweep, no own mDNS service. A device without one of the signals above will never be queried.
- **Ignore** on the card applies permanently to this device (MAC).
- **For the detection to work:** Leave the factory hostname `OpenWrt`, install `lldpd` (recommended for the topology anyway) or install `umdns`.
- **Limits:** If a configured router moves to a new IP, it appears as a new map; the old entry remains and keeps trying. Not yet tested with a real, unconfigured OpenWrt device.

### Read-only LLM connector (MCP, English section)

Lets a language model answer questions about your network ("Which router has the most clients?", "Where is the device with IP 192.0.2.40?") through **seven read-only tools**: `network_overview`, `router_detail`, `find_device`, `list_clients`, `radio_plan`, `incidents` and `self_healing_status`. The tools only read what the integration already has; **they never contact a router and never change anything**.

- **Requirements:** Home Assistant 2026.11 or newer (older versions do not show the option) and an administrator user; a dedicated administrator just for the language model is recommended.
- **Switching it on:** in the integration options of any router, "Read-only LLM access for all routers" (`llm_connector_enabled`, off by default). One switch for the whole fleet, applied at once without a restart.
- **Connecting:** add Home Assistant's "Model Context Protocol Server" integration, then connect the client (e.g. Claude Desktop or Claude Code) to `https://<your-ha>/api/mcp/openwrt_router` only, signing in with OAuth. Do not use the general `/api/mcp` endpoint.
- **If a client already uses `/api/mcp`:** by default the Model Context Protocol Server exposes all AI tools there, so after switching the connector on these tools sit next to Assist tools that switch devices. In its options either switch off "Expose all AI tools" and choose only the tool sets that belong there, without OpenWrt Router, or switch on "Read-only". A repair issue says so while it is not fixed. Do not combine Assist and OpenWrt Router in a conversation agent either.
- **Privacy:** every answer goes to the provider of the language model, and it is personal data. Host names (often "iPhone-of-…") and IPv4 addresses are sent in plain text; MAC addresses never, only as a pseudonymous `device_ref`. That pseudonym stays the same, so the provider can build a long-term profile of a device. A local language model is the strongest protection.
- **Protection:** administrators only (no system users), checked by Home Assistant and again by every tool; at most 30 calls per minute and user (`rate_limited`); answers at most 6 KB (`output_too_large` if even a cut answer does not fit); a final check for anything shaped like a MAC address (`output_rejected`); errors as fixed codes only; usage counted per hour in the audit log.
- **Residual risk:** host names, SSIDs and device names come from the network and may contain text that tries to steer the model. They are cut to 64 characters and placed under `untrusted`, and the model is told they are data, not instructions, but this cannot be ruled out completely. **Do not combine this API with tools that can change things in the same client.**
- **Limits:** data is as old as the last poll; not yet tested in a real Home Assistant instance or with a real MCP client.

➡️ [LLM connector (German)](https://github.com/i6-xx/ha-openwrt-router/blob/main/docs/llm-connector.en.md)

## `03 /` Installation

**Requirements**

- Home Assistant **2026.2.0 or newer**
- OpenWrt **19.07 or newer**; tested on 25.12.1 according to the project documentation
- `rpcd` and `rpcd-mod-rpcsys` on the router and appropriate permissions
- Optional `lldpd` and SSH for more accurate detection of connections between routers
- Optionally a managed switch with SNMP v2c enabled (reading community)

### About HACS

[![Open repository in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=magicx78&repository=ha-openwrt-router&category=integration)

1. Open the button or add `https://github.com/magicx78/ha-openwrt-router` as an integration in HACS under **Custom Repositories**.
2. Search for **OpenWrt Router** and install the integration.
3. Restart Home Assistant.
4. Add **OpenWrt Router** under **Settings → Devices & Services** and follow the setup dialog.

Manual installation is also possible. Router preparation, permissions and other details can be found in the [Installation Guide](https://github.com/i6-xx/ha-openwrt-router/blob/main/INSTALL.en.md).

## `04 /` Project status

> [!NOTE]
> **Actively in development.** Many functions from our TODO list have already been implemented. At the same time, there are open points, further ideas and tests on real hardware that we are working on.

**Already implemented:** Topology Panel, Network Intelligence, Client Stability as well as the first versions of Configuration Manager, Security Center, Network Diagnostics, Traffic Analytics and Time Travel (Phases A to F).

**Some of the things we're working on include:** further hardware and front-end testing, security and reliability improvements, and additional features. An automatic restore and encryption of local configuration archives are still pending.

➡️ [Current TODO list](https://github.com/i6-xx/ha-openwrt-router/blob/main/TODO.en.md) · [Changelog](https://github.com/i6-xx/ha-openwrt-router/blob/main/CHANGELOG.en.md) · [Releases](https://github.com/magicx78/ha-openwrt-router/releases)

## `05 /` Get involved

**Are you familiar with Home Assistant, OpenWrt, Python or front-end development – or would you like to learn with us?** We look forward to any kind of support.

- 🐛 **Found a bug?** [Create an issue](https://github.com/magicx78/ha-openwrt-router/issues/new) and describe what happened.
- 💡 **An idea or improvement?** Share in an [Issue](https://github.com/magicx78/ha-openwrt-router/issues).
- 🔧 **Want to contribute code or documentation?** A [Pull Request](https://github.com/magicx78/ha-openwrt-router/pulls) is welcome.
- 🧪 **Are you testing on other hardware?** Your experiences will help us make the project better.

We are not professionals and do not claim that everything is perfect. We learn with every contribution and look forward to a respectful exchange. 💚

## `06 /` Left

| | |
| :--- | :--- |
| 📖 **Setup** | [INSTALL.md](https://github.com/i6-xx/ha-openwrt-router/blob/main/INSTALL.en.md) |
| 🔍 **Technical Reference** | [Detailed Function and Entity Overview](docs/REFERENZ.en.md) |
| 🗺️ **Open Tasks** | [TODO.md](https://github.com/i6-xx/ha-openwrt-router/blob/main/TODO.en.md) |
| 📝 **What has changed** | [CHANGELOG.md](https://github.com/i6-xx/ha-openwrt-router/blob/main/CHANGELOG.en.md) |
| 🐛 **Errors & Ideas** | [GitHub Issues](https://github.com/magicx78/ha-openwrt-router/issues) |
| 📦 **Versions** | [GitHub Releases](https://github.com/magicx78/ha-openwrt-router/releases) |
| ⚖️ **License** | [License File](https://github.com/magicx78/ha-openwrt-router/blob/main/LICENSE) |

---

<p align="center"><strong>OPEN SOURCE · VIBE CODING · COMMUNITY</strong><br>Mit Neugier entwickelt. Gemeinsam besser gemacht. 💚</p>

English and German outage notifications are available as [English](blueprints/automation/openwrt_router_outage_notify.en.yaml) and [German](blueprints/automation/openwrt_router_outage_notify.yaml) blueprints.
