[English](traffic-analytics.en.md) · [Deutsch](traffic-analytics.md)

# Traffic Analytics

<!-- Nutzerdoku ab 1.49.0. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens;
     Beispiele nutzen 192.0.2.x / 198.51.100.x (RFC 5737), MACs 02:00:5e:… und example.org.
     Aussagen sind am Code gelesen (traffic_*.py, topology_panel.py, api.py, config_flow.py,
     translations/de.json, Frontend unter enterprise/traffic/) und mit den Tests geprüft, nicht
     an Geräten ausgeführt. Messwerte stammen aus tests/test_traffic_performance.py und
     tests/test_traffic_history.py auf der Entwicklungs-VM (Python 3.13, Mocks), Stand
     2026-11-21. Plan: docs/plans/2026-11-20-traffic-analytics.md, Bauplan:
     docs/plans/2026-11-20-traffic-analytics-bauplan.md. -->

## Content

1. [What it does and what it does not do]()#1-was-es-tut-und-was-nicht)
2. [on for each router](#2-power-on-per-router)
3. [What is measured](#3-what-is-measured)
4. [The tab "Traffic Analytics"](#4-the-tab-traffic-analytics)
5. [Sensors](#5-sensors)
6. [History, profiles and storage requirements](#6-history-profiles-and-storage-requirements)
7. [Performance](#7-performance)
8. [External collector](#8-external-collector)
9. [Routes and Rights](#9-routes-and-rights)
10. [Privacy](#10-data-protection)
11. [Required Router Rights](#11-required-router-rights)
12. [Recognized limits and what is not tested](#12-known-limits-and-what-is-not-tested)

---

## 1. What it does and what it does not

Traffic Analytics shows how much traffic is transmitted via WAN, ports, interfaces, VLANs and
Router WLAN clients are running, highlighting abnormalities and estimating the utilization of the
Uplinks. The numbers come from the counters that allow the integration at each query anyway.
Reading. With analysis on, **no additional router calls** are added,
Unless you turn on one of the three additional queries (section 2).

What it does *******:

It does not read package content, DNS requests, and web addresses. There are no
  Deep Packet Inspection.
- It does not call a collector and does not start anything on the router. An external collector
  can send Flows *** (section 8); Home Assistant won’t pick up anything.
- It shows the Internet consumption of a single client **not** safely. The counter of one
  WLAN clients at the access point also include traffic on their own network.
Summary Values of a Collector ()`client_aggregate`, `interface_aggregate`)
  are rejected in this version (section 8.6).
- There is no separate connection list from conntrack. Flows are only available if
  Collector delivers them.

Turned off (default), there is no listener, no memory, and no entity. The
Integration is then as before 1.49.0.

## 2. Power on per router

**Settings → Devices & Services → OpenWrt Router → Configure** at the respective
Router:

| Option | Standard | Effect |
|---|---|---|
Traffic analysis ()`traffic_enabled`) | off | Measures the traffic of this router and puts its sensors on. |
| WLAN client counter from iwinfo ()`traffic_station_detail`) | from | Reading `iwinfo assoclist` per access point interface, not more than every 5 minutes. This adds to client counters that are missing from the normal query. |
| Interface counter from sysfs ()`traffic_sysfs_fallback`) | from | Reading `/sys/class/net/*/statistics` Not more than every 5 minutes, only for interfaces without counters in the normal query. |
Check flow offloading ()`traffic_offload_probe`) | from | Read the firewall setting for flow offloading every 6 hours (`uci get`), because outsourced traffic bypasses some meters. |
Depth of the course ()`traffic_history_profile`) | `compact` | `compact` or `standard` (Section 6). |

Switching on does not require a restart. The sensors appear after the next query.
Turn off removes the traffic entities of this router. The stored history remains
obtained. If the last router is turned off, the fleet sensors also disappear and
the client sensors.

The collector and client sensors apply to the entire fleet. An administrator shall:
enter it in the tab under **Settings** (section 4).

## 3. What is measured

| Measuring range | Source | Note |
|---|---|---|
| WAN | Counter of the gateway's WAN interface | Download = RX on the WAN, Upload = TX on the WAN |
| Port / Interface | Netdev counter from the normal query, optionally sysfs | RX/TX from the router's point of view |
| Station (WLAN) | Station counter at the access point, optionally iwinfo | converted from the client's point of view |
| Client | Sum of a client's station counters across all APs | no Internet usage (Section 1) |
| VLAN | Counters of the VLAN interfaces | only VLANs with their own interface |
| Flow | only from an external collector | Section 8 |

Each measuring point has a **cover**: `full`, `partial`, `estimated`, `unavailable`
or `unknown`, with reason (e.g. B. `hw_offload_unknown`, `hw_offload_on`, only
station counter. As long as the offload state is unknown, WAN, bridge and
VLAN counters on `partial`. Unknown remains
Unknown: Without measurement, at a meter jump or at unknown link speed
shows the integration “unknown” and never 0. Gaps are not estimated.

## 4. The tab “Traffic Analytics”

The tab is in the topology panel. He has these sections:

- **Overview**: Rate on the WAN, peaks, coverage and condition per router.
- **Currency**: time series per measuring point for 1 h, 24 h, 7 d, 30 d and 90 d (90 d only with the
  Profile `standard`).
- **Top Talkers**: Clients and ports with the most traffic in the selected window.
- **Clients & VLANs**: Clients with pseudonym only ()`cli_…`), and the VLANs.
- **Anomalies**: Anomalies with document (sequence of the measured values).
- **Capacity**: Utilization of uplinks where the link speed is known.
- **Flows** (administrators only): the last flows delivered by the collector, with
  Pseudonyms instead of addresses.
- **Settings** (administrators only):
  Router: which routers have turned on the analysis and with which profile. Only
    For viewing, it is changed in the integration options.
  External Collector: on/off and the Collector user. Selection is only
    Active users without admin rights that were not created by the system. Size
    appear with display name, never with user ID.
  - Client sensors: up to 20 clients, selected by pseudonym.

  Only what has changed is stored. “Saved.” will only appear when Home
  Assistant has accepted the change. A rejected change gives the reason and
  keep the draft. Saving is only possible if the analysis on at least one router
  running.

Other users will only see the tab if an entry is the topology panel for all users.
releases. Then you will see the sections without “flows” and “settings”.

## 5. Sensors

Per router with analysis on, on the existing device of the router:

| Sensor | When | Unit |
|---|---|---|
| WAN download rate | Gateway (router with WAN measurement) | Data rate |
| WAN upload rate | Gateway | Data rate |
| Total WAN traffic | Gateway | Bytes, `total_increasing` |
| WAN peak bandwidth (24 h) | Gateway | Data Rate |
| Uplink load | only at known link speed | % |
| Uplink reception error | Diagnosis, deactivated by default | Number |
| Uplink transmission error | Diagnosis, deactivated by default | Number |

For the whole fleet, without equipment:

- Active traffic abnormalities (all routers)
Traffic measurement coverage (all routers), as % of full coverage measurement points

Optionally per selected client (maximum 20): “Wifi traffic on AP, download ...” and
“... Upload ...”, named with the pseudonym.

For N routers, this is a maximum of 2 + 7·N + 40 entities. There is never an entity ever flowing,
VLAN, port or short-lived client.

“WAN traffic total” counts the valid increases since the start of the module. After one
Home Assistant Restart Begins a New Counting Cycle That Statistics of Home
Assistant as counter reset.

## 6. History, profiles and storage requirements

It applies the deepest profile among the routers with on analysis, for the whole
Fleet.

| | `compact` (Standard) `standard` |
|---|---|---|
| Infrastructure, 5-minute values | 6 h | 1 d |
| Infrastructure, hourly | 14 d | 14 d |
| Infrastructure, daily | 31 d | 90 d |
| Clients, 5 minute values | 6 h (only in memory) | 6 h |
| Clients, hourly | 2 d (only in memory) | 2 d |
| Clients, daily | – | 30 d |
| Client history on the disk | no | yes |

It is stored in two files under `.storage/`:
`openwrt_router.traffic_fine` (written at most every 30 minutes) and
`openwrt_router.traffic_coarse` (5 minutes after each completed hourly value). Each of the following:
File is limited to 2 MiB, with fixed sub-budgets. What does not fit falls as the oldest
out, and the cover says that.

**Measurement** (simulation over 30 days, test fleet with 102 infrastructure measurement points and
150 clients:

| | `compact` | `standard` |
|---|---|---|
| `traffic_fine` at full stop time | approx. 0.28 MB | approx. 1.26 MB (infrastructure 0.93 + clients 0.33) |
| `traffic_coarse` at full stop time | approx. 1.37 MB | approx. 2.02 MB (1.59 + 0.43) |
| Measurement points on the plate | 102 | 252 |

**Estimated, not measured** (extrapolated from write intervals): write load
`compact` Approximately 0,28 MB × 48 + 1,37 MB × 24 ≈ 46 MB per day, `standard` Approximately 108 MB per day.
On an SD card is `compact` Therefore, the better choice.

Memory: Used for the reference fleet (6 routers, 102 measuring points, 150 clients)
the module after 7 hours of queries approx. 5.9 MiB (single measurement with tracemalloc, no
CI test. The test for 2 routers measures +1007 KiB in the first 5 hours and afterwards only
+424 KiB, because the 5-minute values have reached their fixed maximum number.

## 7. Performance

All values are derived from `tests/test_traffic_performance.py` on the development VM, with
Mocks instead of routers. The limits in the test are intentionally wide so that a slow
CI calculator does not fail.

| Measurement | Measured | Limit in the test |
|---|---|---|
| Router calls per query: analysis from / on / not installed | 20, same order | on = off = without |
| Time per query: without / off / on | approx. 7 / 7 / 8–20 ms | multi-time by "on" < 1 s per query |
| Round about the fleet (6 routers, 102 measuring points, 150 clients) | Median approx. 10 ms, maximum 30–80 ms | Median < 2 s |
| Peak sensor over 71 hour values | 0.16 ms | < 250 ms |
| Flow memory with 2000 flows: add one | 6.3 μs | < 10 ms |
| Flow memory with 2000 flows: 200 queries | 2–3 ms | < 2 s |
| Collector call with 500 flows (164 KiB from 256 KiB) | approx. 10 ms | < 5 s |
| Reading route, slowest ()`capacity`) | ≤ 8,4 ms | < 2 s |
| Reading route, largest answer ()`clients`150 clients | 186 KB | < 1 MiB |
| Memory, 2 routers over 10 h | +1007 KiB, then +424 KiB | < 4 MiB, second half < 1.5 × first + 64 KiB |

## 8. External collector

A collector is a separate program in the network that stores connection data (e.g. B. from Conntrack
or NetFlow) collects and sends as flows to Home Assistant ***. Integration brings
No collector.

### 8.1 Setting up

1. Create your own user in Home Assistant **without admin rights**,
   e.g. B. Traffic collector. An administrator can never write as a collector.
2. As this user log in and create a **long-lasting access token** in the profile.
   The token belongs only in the configuration of the collector. Home Assistant only saves
   the user ID, never the token.
3. In the tab Traffic Analytics under **Settings → External Collector** the
   Turn on collector input, select the user and save.
4. The collector on `https://<ihr-home-assistant>/api/openwrt_topology/traffic/collector/ingest`
   Let it show with the head `Authorization: Bearer <token>`.

### 8.2 HTTPS only

Using simple HTTP, the route is rejected with `403 insecure_transport` Because the token otherwise
I would travel in plain language. The main question is whether Home Assistant sees the request as HTTPS.

**Behind a reverse proxy** (e.g. B. NGINX, Caddy, Traefik, the TLS terminates and Home
Assistant over HTTP, the proxy must `X-Forwarded-Proto: https` put in, **and**
Home Assistant must trust him:

```yaml
http:
  use_x_forwarded_for: true
  trusted_proxies:
    - 192.0.2.5   # Adresse des Proxys
```

Only then does Home Assistant take over the scheme `X-Forwarded-Proto`. Without these
Setting sees the route HTTP and rejects it even though the collector is speaking HTTPS.

### 8.3 Scheme `traffic.collector.v1`

```json
{
  "schema": "traffic.collector.v1",
  "collector": "edge-1",
  "sent_at": 1795000000,
  "records": [
    {
      "kind": "flow",
      "window": {"start": 1794999940, "end": 1795000000},
      "direction": "orig",
      "proto": "tcp",
      "src": "192.0.2.10",
      "dst": "198.51.100.5",
      "src_port": 50000,
      "dst_port": 443,
      "client_mac": "02:00:5e:00:00:01",
      "bytes": 1200,
      "packets": 10,
      "observation": "observed"
    }
  ]
}
```

Manufacture from materials of any heading:

- `schema` must be accurate `traffic.collector.v1` be.
- `collector` is a name with a maximum of 32 characters, without a control character.
- `sent_at` Unix time is in seconds.
- `records` is a list.
- Other keys are not allowed.

Fields of a flow:

| Field | Obligation | Values |
|---|---|---|
| `kind` | Yes | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `flow` |
| `window` | Yes | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `{start, end}` in Unix seconds, not more than 1 hour long |
| `direction` | Yes | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `orig`, `reply`, `in`, `out` |
| `proto` | Yes | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `tcp`, `udp`, `icmp`, `other` |
| `router_id` | no | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `rtr_` + 32 Hex characters (Router ID of the Enterprise core) |
| `src`, `dst` | no | IPv4 or IPv6 address |
| `src_port`, `dst_port` | no | 0–65535 | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | |
| `client_mac` | no | MAC address; immediately becomes a pseudonym `cli_…` |
| `vlan_id` | no | VLAN number |
| `bytes`, `packets` | no | integers ≥ 0 |
| `observation` | no | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | `observed`, `aggregated`, `estimated_category` |

### 8.4 Limits

- Contents maximum 256 KiB (other than 413).
- A maximum of 500 flows per call.
- JSON depth maximum 4 characters, strings maximum 64 characters.
- At most one call every 10 seconds (otherwise 429 with `Retry-After`).
- Periods at most 300 s in the future and at most 24 h old.
Flows remain in memory for 1 hour by default, up to a maximum of 500 per source and
  2000 in total. They are not written on the record.
- A maximum of 256 flow sources (origin per router) simultaneously. A silent source will
  forget after the storage time; a new source over the border displaces the
  Longest silent with their flows (counters) `dropped_feeds`).

**All or nothing:** An invalid flow rejects the entire call. Applies to a call
not fully into the flow memory, it is rejected as a whole (503) `store_full`).
Nothing is partly adopted.

### 8.5 Answers and error codes

Adopted (200):

```json
{"v": 1, "schema": "traffic.collector.v1", "accepted": 1, "rejected": []}
```

Rejected data (400 / 503 / 429):

```json
{"v": 1, "schema": "traffic.collector.v1", "code": "records_rejected",
 "accepted": 0, "rejected": [{"index": 0, "reason": "timestamp_too_old"}],
 "rejected_total": 1}
```

Access refused: `{"message": "…", "code": "…", "details": {…}}`.

| Status | Code | Meaning |
|---|---|---|
| 401 | – | no or invalid token (checks Home Assistant itself) |
| 403 | `authorization_denied` | Collector from, Wrong User, Admin or Deactivated User |
| 403 | `insecure_transport` | no HTTPS (section 8.2) |
| 409 | `disabled` | no router is the analysis on |
| 410 / 503 | `integration_not_loaded` / `not_running` | Unload integration or not ready yet |
| 413 | `body_too_large` | more than 256 KiB |
| 429 | `rate_limited` Faster than a call in 10 s
| 400 | `not_json`, `not_an_object`, `unknown_key`, `too_deep`, `string_too_long` | Structure of the envelope |
| 400 | `schema_missing`, `schema_unsupported` | scheme is missing or is another |
| 400 | `invalid_collector_name`, `invalid_sent_at`, `records_missing`, `too_many_records` | Fields of the envelope |
| 400 | `records_rejected` | at least one flow invalid, reasons for each `index` |
| 503 | `store_full` | Flow memory full, send again later |

Reasons for each flow: `unknown_field`, `not_a_flow_record`, `invalid_field`,
`timestamp_in_future`, `timestamp_too_old`, `window_too_long`, `module_key_missing`
(the enterprise core does not yet have a key for pseudonyms), `kind_not_supported` and
`unknown_router`: The `router_id` Does not belong to a charged router with on
Analysis. Flows without `router_id` Remaining allowed.

**Repeated call:** If an already accepted call is sent again (e.g. B. after
a timeout), confirms the module with the first answer and takes over the flows
Not again (counter) `duplicate_calls`). It is recognized by users, `sent_at` and
Content of the flows; the last 512 accepted calls are noted, after which a
Repeat as a new call. Also, the repetition must be the limit of a call each
10 seconds (otherwise 429).

Rejected accesses (Collector, wrong user, HTTP) the module additionally reports
as a safety-relevant core event `traffic_analytics.collector_rejected`, not more than
10 per hour **per reason and user** (the user only as a salted pseudonym in the
Memory, never in the event. A user who repeatedly calls the route can
so as not to displace the reports of other failed attempts. At most 64 such budgets
apply simultaneously; this is only counted, not reported.

### 8.6 What is not

- `client_aggregate` and `interface_aggregate` They are part of the scheme, but they are
  `kind_not_supported` rejected. You would need your own collector time series next to the
  own measurement, which does not exist in this version.
Home Assistant does not ask for a collector. There is no pull and no webhook.
  Outside.
- The collector cannot change any settings and cannot read anything.

## 9. Routes and rights

Base: `/api/openwrt_topology/traffic`. All routes need a registered
Users and never talk to a router.

| Route | Who | Who | Who | Who | Who | Who | Who | Who | Who | Who | Who | Who | Who | Who |
|---|---|
| `GET overview`, `points`, `series`, `talkers`, `clients`, `vlans`, `capacity`, `anomalies`, `recommendations`, `evidence/{evr_…}` | Administrators; others only with shared panel |
| `GET flows`, `GET settings`, `POST settings`, `GET collector/users` | only administrators |
| `POST collector/ingest` | only the registered collector user (no admin), only HTTPS |

`GET collector/users` Names users only with display name and reference `usr_…`. The
Reference is hanging on a random key that is new every time Home Assistant is launched.
is created. No route gives out a user ID.

If the analysis is off, the reader noses answer with `200` and `status: off`, without running
or read memory. `POST settings` Then answer the question. `409 disabled`.

## 10. Data protection

- Clients appear only as pseudonym ()`cli_…`), also for administrators. router,
  Measurement points and users as well ()`rtr_…`, `tpt_…`, `usr_…`). MAC addresses, hostnames,
  SSIDs and AP interface names are in no name, no unique ID, no
  Attribute and no answer.
Flows of a collector contain IP addresses. They just stay in memory.
  (Standard 1 hour, maximum 2000 flows) and never come on the record. The route
  `flows` is only for administrators and gives addresses and clients only as a pseudonym
  (`ipa_…`, `cli_…`) out.
- The log contains only error types, no addresses, user IDs or tokens (checked in
  `tests/test_traffic_quality.py`). At DEBUG level, Home Assistant writes at a
  internal errors in addition to the Stacktrace.
- The diagnostic data of the integration contain only counters.

## 11. Required Router Rights

For the basic measurement, no new rights are needed. The three additional requests are used
Rights already granted by the automatic ACL device to the integration:

- `iwinfo assoclist` For `traffic_station_detail`
- Reading under `/sys/class/net/` For `traffic_sysfs_fallback`
- `uci get firewall` For `traffic_offload_probe`

With 1.49.0 no new ACL entries are added. If a router lacks a right, such as
because the ACL was created by hand, the analysis reports this additional query as not
Available with reason `permission_denied`. The basic measurement continues.

## 12. Known limits and what is not tested

- **Not tested on devices.** All statements and figures come from tests with mocks. Still
  is not measured on real routers whether WAN and bridge counters are offloaded on hardware
  Missing traffic, whether DSA port counters count hardware-switched traffic and how
  the station counters of hostapd behave when logged in again. Until then, it will be
  The cover is carefully covered `partial`.
- **Not checked in the browser.** The tab is checked with render tests, but not in a
  Real browser and not on a 360 px wide screen.
- Client counters on the AP are not Internet consumption.
- Without known link speed, there is no load, only rates.
- Anomalies appear as core events and in the tab. Network Intelligence
  There are no incidents of their own.
- The Security Center has been taking traffic notices since 1.49.1 as an entry in its timeline
  (within) `evidence_ref`) on, not more than 20 per hour. A hint will never be there alone
  Incident and does not count for the confidence level of a device because the same MAC in both
  Modules have different pseudonyms. The security center source shows “ready” as long as
  the security center is turned on and connected to the core, otherwise the reason.
- Radio measuring points carry the interface name internally. Since 1.49.1 WiFi RF has been
  its read interface supplies the station measuring points to each radio (router ID + UCI radio name);
  the correlation indicates radio airtime, repetitions and the associated point IDs. The
  Interface name leaves neither of the two modules.
- Summary collector values are rejected (section 8.6).
