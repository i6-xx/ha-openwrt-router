[English](security-center.en.md) · [Deutsch](security-center.md)

# Security Center

<!-- Nutzerdoku ab 1.46.0. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens;
     Beispiele nutzen 192.0.2.x (RFC 5737), MACs 02:00:00:… und example.org. Aussagen sind am
     Code gelesen (security_center.py, security_syslog.py, security_views.py,
     security_entities.py, security_rules.py, security_trust.py, security_logfmt.py,
     security_logsrc.py, const.py, Frontend unter enterprise/security/), nicht an Geräten
     ausgeführt. Router-Zahlen und Logformate stammen aus der lesenden Prüfung vom 2026-11-18,
     die im Plan docs/plans/2026-11-17-security-center.md festgehalten ist. Aufbau und Zusagen
     des Cores: docs/enterprise-core.md; Konfigurationsstände für die Drift-Erkennung:
     docs/configuration-manager.md. -->

## Content

1. [What it does and doesn't do](#1-what-it-does-and-doesnt-do)
2. [Power On](#2-turn-on)
3. [Detections](#3-detections)
4. [Data Source Capability Matrix](#4-data-source-capability-matrix)
5. [Log Reception](#5-log-reception)
6. [Switch on remote logging on the router (the user does it themselves)](#6-switch-on-remote-logging-on-the-router-the-user-does-it-themselves)
7. [Routes and Rights](#7-routes-and-rights)
8. [Fleet Sensors](#8-fleet-sensors)
9. [Privacy Policy](#9-data-protection)
10. [Additional load](#10-additional-load)
11. [Required Router Rights (ACL)](#11-required-router-rights-acl)
12. [Known Limitations](#12-known-limitations)
13. [Extensions (documented only, not built)](#13-extensions-only-documented-not-built)

## 1. What it does and doesn't do

The Security Center evaluates data that this integration largely comes from yours anyway
OpenWrt routers reads (WLAN events, device list, configuration changes), and makes
from this **notes**. Optionally, it evaluates syslog lines that your router sends to Home Assistant
send. It is based on the Enterprise Core (from 1.44.0), the network intelligence
Client stability and, for configuration changes, the Configuration Manager (from 1.45.0).

**It just observes.** Explicitly not:

- **no blocks** of devices or addresses,
- **no quarantine** and no enforcement (the “quarantined” state is never set),
- **no scans** (no WLAN scan, no port scan, no active query of devices),
- **no firewall change** and no change to a router at all,
- **no additional router call per poll** ([Section 10](#10-additional-load)),
- nothing to external services.

A result is a **hint** or an **indicator**, never evidence of an attack. Notes
don't name a cause. “Confirmed” is just a status that you set yourself. The
Evaluation never sets it because log lines and counters prove nothing. The Security Center
does not replace a firewall or an intrusion detection system.

**No duplicates:** An open network intelligence incident already covers a finding
(for example, repeated WLAN login errors), the center does not create its own notice and
only links one entry in the timeline. Network intelligence incidents will never occur
changed or suppressed; Your counters and health score remain the same whether the center is on
is or not.

## 2. Turn on

**OFF by default.** There is no options dialog and no service for this:

1. Open panel, **Enterprise → Security Center**.
2. Switch on the center in the **Settings** area. Only one person is allowed to do that
   Home Assistant Administrator**; the change is recorded in the core audit log.

When switched off: no observer, no listener, **no socket**, no writes,
no events, no sensors. The center then only reads its own memory
(`.storage/openwrt_router.security_center`). The panel shows “The Security Center is
turned off” and explains what it does.

| Setting | Selection | Default | Effect |
|---|---|---|---|
| `enabled` | Switch | from | Total switch. Works immediately, without reloading. |
| `log_path` | `off` / `syslog` / `collector` | `off` | Where outsourced router logs come from. At most one path is active ([Section 5](#5-log-reception)). `collector` is **not yet available**. |
| `syslog_port` | 1024 to 65535 | 5514 | Syslog receiver UDP port. |
| `thresholds` | one threshold value per detection | empty (recognition defaults) | Individual detection thresholds (maximum 32 entries, only known detection IDs). |
| `subnet_zones` | Assignment subnet → zone name | empty | Helps `fw_inter_vlan` to recognize the target segment of a connection when the interface map does not know it ([Section 3](#3-detections)). |
| `dns_resolvers` | List of IP addresses (maximum 16) | empty | Other known DNS resolvers/forwarders (1.58.0), in addition to those automatically detected: any address that a router distributes via DHCP as a DNS server (`dhcp_option` 6). `dns_nxdomain_cluster` and `dns_many_domains` do not apply to them ([Section 3](#3-detections)). Only via the API (`POST /settings`), the panel has no field for this. |

## 3. Detections

Each detection has an availability, which the panel shows under **Detections**:

- **available**: the data source provides.
- **restricted**: it delivers, but with a stated restriction (for example a
  Router with no data source, a target segment that cannot be assigned, or `rate_limited`:
  the syslog receiver dropped lines because of its rates or full buffer,
  [Section 5](#5-log-reception)).
- **not available** with reason (for example `collector_not_available`, `sender_not_allowed`,
  `no_data_yet`, `stale`). **Never** “no findings” as long as a source is missing: missing data is
  no all-clear. `stale` means: no line for more than 15 minutes.
- **Format unconfirmed**: The parser only knows the line format from source code and
  Description, it has not been seen on a real device ([Section 12](#12-known-limitations)).
  The panel thus marks the DNS detections. The fw4 format has been on real lines since 1.46.2
  confirmed; the firewall detections no longer carry the brand.

### WLAN (source: router log and network intelligence events, without retrieval)

| Detection | What she reports | Note |
|---|---|---|
| `wifi_auth_repeat` | repeated WiFi login failure of a device | Corresponds to Network Intelligence Incident `wifi_auth_failures`; only linked in the case of an open NI incident. |
| `wifi_auth_many_clients` | Registration failure of many devices at one access point | Counterpart: `wifi_auth_wave`. |
| `wifi_assoc_burst` | a noticeable number of connection attempts | |
| `wifi_deauth_cluster` | frequent unsubscribes | Indicator; Counterpart: `wifi_mass_disconnect`. Fake logout frames by third parties do not see the log of an access point. |
| `wifi_multi_ap_auth` | Device fails to log in to multiple access points | Needs at least two routers with data. |

### Firewall (Source: Firewall log via syslog; format confirmed since 1.46.2)

| Detection | What she reports | Prerequisite and limit |
|---|---|---|
| `fw_blocked` | unusually high number of blocked connections (against a learned baseline) | The router must log reject/reject ([Section 6](#6-switch-on-remote-logging-on-the-router-the-user-does-it-themselves)). |
| `fw_port_scan_hint` | Reference to a port query | Just an indicator. |
| `fw_mgmt_access` | repeatedly blocked access from observed zones (`guest`, `iot`) to management ports | Checks destination ports (22, 23, 80, 443, 8080, 8443); Administrative addresses are not provided by the center. |
| `fw_inter_vlan` | repeatedly blocked connections between network segments | fw4 lines don't name the destination zone, just the outgoing interface (`OUT=`). The target zone is determined in this order (see below). If it cannot be determined, the line is “not assignable”; The detection then reports the restriction `dest_zone_unknown` instead of guessing. |

**Target zone of `fw_inter_vlan` (1.46.2).** First stage to know something wins:

1. **Configured Mapping** Interface → Zone. Intended for configuration from the
   Configuration Manager; **today without a supplier**: its public interface gives you
   Module does not have read access to the content of saved versions. The step is built, remains
   but empty.
2. **Learned from the lines:** In the chains `in` and `forward` the prefix calls
   (`reject <zone> forward:`) the zone of the interface `IN=`. The center remembers each router
   Interface → Zone. Only lines from approved senders arrive. A learned assignment
   never overwrites level 1. If an interface is seen in two zones within 7 days,
   it is considered **ambiguous** (unknown, no majority decision) until the other zone
   Hasn't been seen for 7 days. Limits: 64 interfaces per router (new ones will be added later
   rejected, old ones not replaced), 4 zones per interface, 64 routers. Only in memory:
   After restarting Home Assistant, it learns again, until then the restriction remains.
   A router restart keeps them, a forgotten router loses them.
3. **`subnet_zones`** from Settings (longest prefix). A destination address outside of all
   Entries only count as external if they are public; a private one (RFC 1918, 100.64/10,
   Link-Local, Loopback, ULA) remains unknown, so that there are no attempts in an incomplete list
   unregistered segment is hidden.

Lines of the chain `in` (target is the router itself, `OUT=` empty) are not inter-VLAN lines and
also do not count as “unassignable”. A `forward` line with blank or unknown
`OUT=` goes to level 3 and cannot be assigned otherwise. There is no same source and target zone
Findings. Since UDP senders are spoofable, a spoofed first line can create a spoofed zone
to learn; a later real line makes the interface ambiguous.

### Configuration (Source: Configuration Manager drift events)

| Detection | What she reports | Requirement |
|---|---|---|
| `vlan_segmentation_drift` | a configuration change in the VLAN, firewall or interface | areas Configuration Manager backup and drift check are on for the router. The ranges come from comparing two saved versions, without router contact. **Without backups of the Configuration Manager, there is no drift detection.** A finding shortly after a configuration change is only linked in time, without an explanation of the cause. |

### DNS (Source: DNS query log via syslog; **format unconfirmed**)

| Detection | What she reports |
|---|---|
| `dns_rate` | unusually high number of DNS requests (against a learned baseline) |
| `dns_nxdomain_cluster` | frequent requests to non-existent names |
| `dns_many_domains` | strikingly many different names |
| `dns_tunnel_hint` | Reference to unusual names (length, structure); just an indicator, not evidence of tunneling |

**Networks with their own resolver (1.58.0).** DHCP distributes its own resolver (AdGuard Home,
Pi-hole), the gateway's dnsmasq log primarily sees this resolver, the router itself and
rarely a device with a fixed DNS. The rules take this into account:

- **Router itself:** Requests from `127.0.0.0/8` and `::1` do not count for
  `dns_nxdomain_cluster` and `dns_many_domains` (for example the PTR queries that
  `luci-rpc getHostHints` triggers). `dns_rate` and `dns_tunnel_hint` rate the router
  further: a tunnel from the router itself remains visible.
- **Known resolvers** (DHCP option 6 of all routers plus setting `dns_resolvers`): for them
  `dns_nxdomain_cluster` and `dns_many_domains` do not apply because one resolver for many
  Devices asks. `dns_rate` (own baseline) and `dns_tunnel_hint` remain.
- **Background of a LAN** counts neither for `dns_nxdomain_cluster` nor for
  `dns_many_domains`: `wpad.*`, reverse private range queries (`*.in-addr.arpa` for
  RFC 1918, CGNAT, Link-Local, Loopback; `*.ip6.arpa` for ULA, Link-Local, `::1`) and names in
  the local domains of the router (`lan`, `local`, `home.arpa` and `domain`
  `dhcp.@dnsmasq[…]`).
- **`dns_many_domains`** counts various registrable domains (eTLD+1), not full names.
- **`dns_tunnel_hint`** counts **different** prominent names per client and registrable
  Domain (default: 10 in 5 minutes; a label from 50 characters or from 24 characters with
  at least 4.0 bits of entropy). Repeated queries of the same name count once. One
  attached local search domain is removed beforehand (`x.ui.nabu.casa.lan` is
  `x.ui.nabu.casa`). A **second limit per client across all domains** catches a tunnel that
  is spread over several domains: various eye-catching names in total from
  Triple the threshold per domain (default 30 in 5 minutes; follows a modified one
  threshold). If the same client already has one hit per domain, there is no second one
  Note. The rule rejects empty windows in every evaluation, so they do not occupy any
  Storage spaces. Domains whose services intentionally use random labels will not be rated
  use: `nabu.casa`, `a2z.com`, `amazonaws.com` (fixed in the code). There is no tunnel across them
  possible because the requests only reach the operator's name servers.
- **eTLD+1 as a rule of thumb:** the last two labels, without public suffix list. names under
  multi-part endings (`example.co.uk`) thus collapse to `co.uk`. That does
  `dns_many_domains` quieter (such pages count as a domain), the count per domain of
  `dns_tunnel_hint` but **louder**: conspicuous names of various pages under `co.uk`
  count together as if they were one domain.
- **Client in Note:** DNS hints name their client by IP (1.58.0). Administrators
  You see it in the field `client`, everyone else only sees the mask in `client_ref`.

### Devices (trust ledger, source: clients from the poll and client stability)

The Center does not maintain a second client database; it only remembers trust status, name,
Times, last IP and last hostname as well as indicators.

- **New Device:** a MAC that has never been seen before. That just means “not seen yet”.
  A device with a random (private) MAC gets a lower level because such MACs
  rotate.
- **Incomplete data** results in “unknown”, never “known”.
- **IP change:** only one accumulation (requirement: at least 4 changes in one hour) is one
  indicator; a new address after a DHCP renewal is normal. A
  **Hostname change** with the same MAC is also an indicator.
- A device only becomes **noticeable** when there are at least two *different* types of indicators
  come together within an hour (for example, login errors at multiple access points
  and an IP cluster). An unknown MAC alone is never noticeable.
- **Indicators from findings** only come from WLAN detections (`wifi_auth_repeat`,
  `wifi_multi_ap_auth`, `wifi_assoc_burst`) because they are the only ones who name a device via MAC.
  **Firewall and DNS findings do not mark a device:** their log lines mention an IP address,
  and the center does not assign IP addresses to a MAC.
- **Confirm** (administrator) makes a device “known” and clears its current ones
  indicators; new ones count again. You can also only set a display name
  Admin.

**Not built** (is in the plan, but not linked in the code): Indicators for
MAC spoofing and traffic changes, abnormal connection time detection, detection
failed admin logins (SSH/LuCI), detections from counters from nft, conntrack,
dnsmasq or `/proc/net/snmp`, rogue AP indicator. A router restart is only used to
reset the time slots of **this router**; There is no separate reference to this
(Incident `system_reboot` is reported by network intelligence).

## 4. Data Source Capability Matrix

Groups: **a** = data is already in the integration (0 new router calls), **b** = on
new, economical retrieval, **c** = needs a change to the router or a logging path.
The status of this table is the built version 1.46.0, not the plan.

| Source | Group | As of 1.46.0 | Requirement |
|---|---|---|---|
| Wi-Fi Events (`log read`, Network Intelligence Events) | a | used | Network intelligence on |
| Connected WiFi clients (hostapd) | a | used (device list, trust book) | – |
| Client history (times, IP, hostname) | a | used | client stability; otherwise only the clients of the poll |
| Router Uptime | a | used (resets windows of this router) | – |
| Network Intelligence Incidents | a | only link, reading | – |
| Configuration change (Drift, Core) | b | used | Configuration Manager: Backup and drift check on |
| Firewall log (`fw4` with `log`) | c | used via syslog (path A) | router logging and syslog; Format confirmed (1.46.2: `reject`, chains `forward`/`in`, IPv4) |
| DNS Query Log (dnsmasq `logqueries`) | c | used via syslog (path A) | router logging and syslog; Format unconfirmed |
| Admin logins (dropbear) | a | **no detection**; the parser knows the successful lines (seen live), the missing line is unconfirmed | – |
| DHCP Leases, ARP Table, Bridge FDB | a | not read directly (IP and hostname come via the poll’s clients) | – |
| Conntrack maximum, nft counters, `/proc/net/snmp`, dnsmasq metrics, IPv6 neighbors, wifi scan, `uci get firewall` | b | **not built** | later, with tiered core ACL ([Section 11](#11-required-router-rights-acl)) |
| Full conntrack table, ubus event stream | – | deliberately not intended (not readable via ubus or unstable on routers) | – |
| Flow export, IDS, DNS resolver with statistics | c | documented only as an extension ([Section 13](#13-extensions-only-documented-not-built)) | – |

## 5. Log reception

Two paths are provided; At most **one** is active in the settings, the default is
`off` (then only the detections without log path data, all firewall and DNS detections use
report “not available”).

### Way A: Syslog receiver in Home Assistant (built)

A local UDP listener, one line per datagram. It doesn't send anything and doesn't call a router.

| point | Determination |
|---|---|
| When he binds | **only** if the center is on **and** `log_path` = `syslog`. Otherwise there is no socket. |
| Address and Port | `0.0.0.0` (all IPv4 addresses), UDP port 5514 (adjustable 1024 to 65535). No IPv6. |
| Sender list | Only senders whose address is the management address of a router from the router registry (IP literals, **no DNS resolution**). If an address is assigned to two routers, it does not apply to either one. Everything else is discarded and counted. The router mapping comes from the list, never from the HOST field of the line. |
| Line length | maximum 2048 bytes; longer is cut off and counted. |
| Rates | Token bucket per sender (50 lines/s, peak 500) and total (200 lines/s, peak 2000); more is discarded and counted. If a router loses lines at a rate or full buffer, its firewall and DNS detections are considered **restricted** 5 minutes after the last dropped line (`rate_limited`); the security value receives the same restriction and the coverage decreases as long as the other sources of the factor provide (rule in [Section 8](#8-fleet-sensors)). |
| Buffer | maximum 4000 lines; a full buffer discards the newest ones and counts. From 500 buffered lines onwards, the data is evaluated before the next poll. |
| time | The time of a line is its **reception time**; the router's time zone offset is not learned. A line with a time far in the future gets the receive time and doesn't move anything. |
| Duplicate lines | A common deduper filters resent rows; Brands are retained when the log path is changed. |
| Raw lines | Raw lines are **never** saved and never logged above DEBUG; only counters and abbreviated documents. |
| Bind error | (port busy, no permission) makes the source “unavailable” with reason; the setup continues. A new attempt follows from the poll at most every 5 minutes. |
| Change of path | A change from `syslog` away or to `off` closes the socket. |

**Limit: UDP senders can be spoofed on the LAN.** The sender list filters noise and
Misconfigurations, it **does not authenticate a router**. That's why syslog data alone is enough
never considered “confirmed”.

On Home Assistant OS it is **not checked** whether the core container supports UDP on port 5514 without
Additional steps achieved. If Home Assistant runs in Docker without a host network, port mapping is required
necessary (assumption, not checked). The port is not a replacement for network segmentation: The receiver
can be reached across the entire LAN.

### Way B: Collector (not yet available)

A separate service outside of Home Assistant that collects logs and integrates
provides compressed data sets, is intended as a second way, but **not built**.
If you select `log_path` = `collector`, firewall and DNS detections report “not available”
with the reason `collector_not_available`.

## 6. Switch on remote logging on the router (the user does it themselves)

> **The integration does not change anything on the router.** You can execute the following commands yourself via SSH
> out, at your own decision. Backup beforehand, keep every change in your
> Changelog and only run it if you know the way back. The
> Commands come from the plan and have not been executed in this documentation.

`<ziel>` is the address of Home Assistant (example `192.0.2.10`). The router must
Send lines from **the management address** where the integration knows it; otherwise
the recipient rejects it as a “foreign sender” (assumption: the router sends from the
LAN address that Home Assistant knows).

Applies to all commands: The backup (`uci export …`) is in the router's RAM; copy them
before a router restart after Home Assistant. OpenWrt knows **one** log destination for each router
(`log_ip`); It has not been checked whether more than one is possible.

**Remote Syslog** (required for firewall and DNS detections):

```sh
uci export system > /tmp/system.vor-security
uci set system.@system[0].log_ip='192.0.2.10'
uci set system.@system[0].log_port='5514'
uci set system.@system[0].log_proto='udp'
uci commit system
/etc/init.d/log restart
# Rückweg:
uci delete system.@system[0].log_ip
uci delete system.@system[0].log_port
# log_proto NICHT löschen, wenn es vorher gesetzt war: den Wert aus
# /tmp/system.vor-security wiederherstellen.
uci commit system
/etc/init.d/log restart
```

An additional `logread` process then runs on the router (of the order of a few hundred KB
RAM, estimated, not measured). As long as `log_file` remains empty, no flash writes occur.

**Firewall logging** (one zone only, with rate limiting; search for the zone by its name):

```sh
uci export firewall > /tmp/firewall.vor-security
uci show firewall | grep "\.name='wan'"        # Index <n> der Zone ermitteln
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

**DNS query log** (dnsmasq; the restart interrupts DNS and DHCP briefly, therefore in one
Maintenance window):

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

**DNS Query Log Risk:** Each query becomes a line in the router's small log ring
(Standard 64, unit not tested). On a gateway with many clients, these are displaced
Lines Wi-Fi lines before network intelligence reads them and lowers their
Wi-Fi coverage. A larger ring (`system.@system[0].log_size`) costs RAM; the effect is
not checked. It is better to have your own DNS resolver with statistics on a separate host
([Section 13](#13-extensions-only-documented-not-built)).

## 7. Routes and rights

All routes are under `/api/openwrt_topology/security`, require registration and
reply with `Cache-Control: no-store`. No route calls a router.

| Route | Method | Who | Purpose |
|---|---|---|---|
| `/overview` | GET | read | Score, Coverage, Notes, Timeline, Devices. Query: `since`, `until`, `router_id`, `client`, `category`, `severity`, `limit` |
| `/incidents/{id}` | GET | read | a note (`sec_…`) with its timeline entries |
| `/incidents/{id}/status` | POST | **Administrator** | Set status: `open`, `resolved`, `confirmed` |
| `/detections` | GET | read | Availability per detection, status per router and source, log path |
| `/settings` | GET | read | Settings (subnet assignment and DNS resolvers for non-administrators only as a number; administrators also see `dns_resolvers_detected`, the resolvers recognized via DHCP) |
| `/settings` | POST | **Administrator** | change settings; Here the center is switched on |
| `/devices/confirm` | POST | **Administrator** | Confirm device as known. Body: `{"mac": "…", "name": "…"}` (`name` optional) |
| `/devices/name` | POST | **Administrator** | Set display name or delete with `null`. Body: `{"mac": "…", "name": "…" \| null}` |

The MAC is in the device routes **in the body, never in the path**, so that it is not in proxy or
access logs lands; a query string on these routes results in 400.

- **Read:** Administrators; other logged in users only as long as the topology panel
  is open to all users (otherwise 403). Non-administrators see pseudonyms instead of MAC,
  IP and hostname.
- **Write:** administrators only (403 before reading the body); the center asks additionally
  the guard of the core, every action is audited.
- **More answers:** 410 after unloading the integration, 503 as long as no center is running,
  409 `disabled` for write actions as long as the center is off (except that
  Switch on yourself), 409 `not_ready` when confirming or naming a device as long as the
  Core module key is missing ([Section 9](#9-data-protection)). Leans the guard of the core
  an action (for example an expired or already used release), the responds
  Route with 403 `authorization_denied` without further information from the core.
- **Inputs** are strictly checked: only known keys, types and ranges, at most
  4 KiB JSON, JSON nested too deeply results in 400. Error responses only carry a fixed one
  Message, a code and at most a field name and reason.

The panel shows the **Enterprise → Security Center** tab to every logged in user; that
Backend decides what it sees. Only administrators have write buttons. Routers appear
in the tab as a shortened ID, not with a name. Confirm device and set a notification status
ask the panel once (“Really…?”) before sending a request. Is the center
not ready (`module_key_missing`), the tab shows “Not ready” instead of a value.

## 8. Fleet sensors

Seven sensors for the entire fleet (without device, unique ID `openwrt_router_fleet_security_…`),
one per HA instance. It is available **only when the center is switched on**; Turning it off removes it
from the entity registry, switching it on creates it immediately. The values come from the center (none
Router calls) and are updated via signal.

| Sensor (English name) | Value |
|---|---|
| Security score (all routers) | Security value 0 to 100, with factors and coverage in the panel |
| Active security hints (all routers) | open and confirmed own information |
| Critical security hints (all routers) | of which critical |
| Unconfirmed devices (all routers) | Devices that are not confirmed (new, unknown, suspicious) |
| Firewall log entries, last hour (all routers) | blocked firewall log lines for the last hour |
| Wi-Fi authentication failures, last hour (all routers) | Wi-Fi login error for the last hour |
| Security detection coverage (all routers) | Proportion of expected **data sources** that deliver, in percent (not the proportion of detections) |

If no source provides data, the value is `None` (unknown), **never 0**: no data means not
“nothing happened”. Without a source, the security value also remains unknown and is never considered
shown “healthy”. This also applies to the two reference counters: they are without a usable source
active and critical notes `None`, not 0. The two hour counters are only in memory
and start from zero after restarting Home Assistant.

**This is how the coverage is created (from 1.46.2):**

- It is the proportion of the seven expected data sources (network intelligence incidents,
  WiFi events, WiFi clients, device history, configuration deviations, firewall log,
  DNS log) that deliver fleet-wide, rounded down to a whole percent. One source counts
  Source, not ever detection.
- **Fleet sources:** Firewall log and DNS log only write the gateway; Supply access points
  she never. These two sources are therefore considered available as soon as **a** router actually exists
  lines from this source (merely entered or silent is not enough). panel and
  Overview honestly say “of N of M routers” (`coverage.fleet` and the fields
  `routers_delivering`, `routers`, `rate_limited` in `log_path.status`); Coverage list and
  Log path view use the same rule and show the same numbers. If a delivering person loses
  Router lines to the rate limit, the source remains available but carries the reason
  `rate_limited` and is considered **restricted**.
- All other sources are only considered available if **every** loaded router provides them
  (worst condition counts).
- **Restrictions** (for example `dest_zone_unknown`, `rate_limited`) lower the coverage
  half the weight of the affected factor, but monotonic: no factor is deducted,
  as long as one of its expected sources is not usable fleet-wide (this gap already exists
  counted as a missing source), and all deductions together remain less than half
  Source share (`LIMITATION_SHARE_CAP`, with seven sources a maximum of 7.14 points). One is coming
  Source added, even with a restriction, the coverage and cap of the security value decrease
  therefore never.
- The cap of the security value follows the coverage: under 100% coverage at most
  `50 + Abdeckung / 2` (rounded, maximum 99).

**Not ready:** As long as the core does not provide a module key, the center will not draw any
References to ([Section 9](#9-data-protection)). Then **all seven sensors are unknown**
(`None`), also security value and coverage, and the overview reports `ready: false` with the
Reason `module_key_missing`, never “no findings”.

Security value and coverage only counts **loaded** routers. Is a router unloaded or
removed, it immediately falls out of value and coverage; his clues and baselines remain
saved. Only when the core forgets the router (`router.forgotten`) does the center delete it
also its data. If the core forgot a router before the center was running, that's the same
Center compares its memory with the router registry when it starts; the registry is not loaded
or unknown, nothing will be deleted.

## 9. Data protection

- **Pseudonyms instead of plain text:** Only administrators see MAC, IP and hostname in plain text;
  all other pseudonyms (`cli_…`) or the mask. The key for the pseudonyms comes from
  Core.
- **Masking on the server** for responses, events, logs and diagnostics.
- **Encrypted IDs:** Notice IDs (`sec_…`), Event IDs, Dedup Marks and
  Correlation IDs that are stored, sent or output are HMAC values with the
  Core module key. With a list of possible MACs you can do so without the key
  don't count back. **Without a module key, the center will not record clues** and
  does not write timeline entries to devices; the rejected findings are counted
  (`findings_not_ready` in the diagnosis), device confirmation and name are displayed with 409
  `not_ready` rejected. The trust book continues to see the devices but does not take any
  Indicators from findings are displayed, and outstanding information is not dealt with automatically. Becomes a
  If the device is noticeable during this time based on our own observations (IP and hostname change), it gets it
  his note in the first poll with a key, if it is still noticeable (noted only in the
  Memory, maximum 256 devices). Load older saves with unencrypted IDs without
  Error.
- **No plaintext DNS names:** There is no plaintext name attached to a DNS hint and there are
  no setting for it. An older save with the previous key
  `keep_dns_names` loads without errors; the key is discarded. The Settings route rejects it
  as an unknown key with 400.
- **No HA user IDs** in center storage; the core keeps them in its audit memory
  and puts his own pseudonym on the bus.
- **No raw lines:** Syslog lines are never saved unfiltered and never above
  DEBUG logged; Evidence is abridged and masked.
- **Diagnostics:** The `security_center` block contains only counters, states and reasons, no MAC,
  Address, hostname, user ID or key.
- **Memory:** `.storage/openwrt_router.security_center`, maximum 512 KB; settings,
  Trust book, baselines, masked clues, timeline (maximum 2000 entries and 14
  days), Dedup brands. A DNS hint and its timeline entries hold the client IP
  (`client_ip`, like the trust book the last IP of a device); it is only output to
  Administrators (1.58.0). It stays as long as the timeline: Has been a clue since the 14th
  Not seen for days, the poll's cleanup round deletes its `client_ip`; sees that
  Center it again and the current IP will be there again. Damaged sections start blank, leaving unreadable memory as
  `.bak`. Nothing goes to external services.

## 10. Additional load

- **Router:** **no additional router call per poll.** The center hangs on as an observer
  existing network intelligence poll; a test counts the ubus POSTs with and without center.
  The planned new calls of group b (see [Section 4](#4-data-source-capability-matrix))
  are **not built**; Therefore, no figures apply to this status.
- **Disabled:** 0 router calls, no socket, no writes.
- **Home Assistant:** The syslog receiver has fixed upper limits (line length, rates, buffers,
  [Section 5](#5-log-reception)); too many lines are discarded and counted, never blocked.
  The memory is limited to 512 KB, the timeline to 2000 entries, own notes to 100
  (two quotas of 50 each, of which a maximum of 40 are WLAN notices, see below). Traffic notes
  (`traffic_indicator`) have their own cap of 500 in the timeline and are at
  full timeline first place; a security entry is never displaced by them (1.49.3).
  For a new clue, all boundaries are calculated first; completed clues will only
  deleted if the new note remains (1.49.3).
- **Two fixed quotas instead of displacement:** The 100 places are divided into two classes
  never push each other away. **Maximum of 50** notices come from the syslog receiver (firewall
  and DNA; the senders can be spoofed via UDP on the LAN), **maximum 50** from all others
  Sources (WLAN, configuration changes, trust book; WLAN findings can be communicated via radio
  trigger fictitious addresses). The class follows from the detector's data source, never from
  the content of a line. If a quota is full, the oldest **completed** clue is given first
  same class place; open and confirmed are never removed for new ones, and confirmed
  count in their class. If there is no more completed one, only the **new** notice is displayed
  this class is not saved and counted (`limits.incidents_log_quota_dropped` or
  `limits.incidents_other_quota_dropped`, with the same name in the diagnosis), with a maximum of one
  Timeline entry per class and hour. The other class remains untouched. The origin
  is on the note (`from_logs`) and remains intact after a restart.
- **Reserve for configuration and devices (1.46.2):** Of the 50 seats are in the “other” class
  **10 for non-WiFi sources only** (configuration change, trust book); Wi-Fi notices
  So occupy **at most 40**. A WLAN flood does not block any drift or device notification.
  Non-Wi-Fi clues are allowed to use all 50 spaces. Nothing is suppressed: it is the WLAN component
  full, make way for completed WLAN notices (oldest first, only if that's enough); otherwise will
  only the new WLAN notice is not saved and counted (`limits.incidents_wifi_quota_dropped`,
  same name in diagnosis; Wi-Fi Notice Quota Reached Timeline no more than once per time
  hour). The assignment follows from the data source of the detector (`from_wifi` on note; older
  Stands: by category). Older stands with more than 40 WiFi notices fully load, it
  nothing is deleted. The panel shows the proportion below the storage limits
  (“Including WLAN information”).
- **Older saves** with more than 50 clues of a class load completely; deleted
  nothing happens, the inventory heals as soon as clues are dealt with. Until then she can
  The total limit of 100 must be reached: then one completed clue makes room (first from the
  overcrowded class), otherwise the new note will not be saved and as
  `limits.incidents_cap_dropped` counted (timeline: “upper limit reached”, at most once per time).
  hour). Only a stand with **more than 100** clues will be shortened when loading: completed
  first, then open, confirmed last, each first from an overcrowded class and the
  oldest first.
- **Memory limit 512 KB:** If it is exceeded during writing, the center shortens this
  Order the timeline, then completed clues, then the baselines, then the oldest
  unconfirmed devices. Open and confirmed tips are never deleted; That's enough
  not, the status is still written and a warning is logged (`store_trimmed`).
- **Confirmed clues** collect new findings silently. A new finding comes later than that
  Deadline for automatic completion (24 hours) after the last one, the timeline gets one
  Entry “Re-observed”, **maximum one per clue and 24 hours** (measured by the
  Center time, not the time from the log line; the time is stated on the note and
  remains intact after a restart). If the severity increases, there is always an entry.
- **Without a module key** the center does not handle any information automatically: it then sees nothing,
  and peace would not be proof. **After the return of the key** (1.46.2) the 24 quiet ones count
  Hours only from the first poll with a key (or from the last result, if later
  lies). The point in time is only in memory; a start where the key is there immediately,
  is not considered a return.
- **Events via Core:** maximum of 20 new or reopened events
  Hints 10 min each; more will not be sent but will be counted
  (`limits.events_throttled`). The note itself is still saved.
- **Router with remote logging:** This is your change ([Section 6](#6-switch-on-remote-logging-on-the-router-the-user-does-it-themselves)):
  one additional `logread` process and per line of network traffic; the magnitude is not
  measured.

## 11. Required router rights (ACL)

**For the built stand: no new ones.** The center only uses what the integration reads anyway,
and doesn't write anything to a router; the rpcd ACL remains unchanged and is replaced by the
Power on not rewritten. The sources of group b, which can be added later
(for example Conntrack-Maximum, dnsmasq metrics, `/proc/net/snmp`), need additional
Read rights. They should be offered via the **tiered core ACL**, i.e. only after
explicit individual approval from an administrator, as with Configuration Manager.

## 12. Known limitations

- **Syslog receiver:** binds to `0.0.0.0` (IPv4 only), and only when the center is on and the
  Log path `syslog` is selected. It can be reached across the entire LAN.
- **Sender list:** comes from the router registry. **Routers that use a hostname instead
  an IP are not included in the list** (there is no DNS lookup); theirs
  Firewall and DNS sources report `sender_not_allowed`.
- **Log time = reception time.** The router's time zone offset is not learned.
- **UDP senders are spoofable;** the list does not authenticate a router.
- **Log formats unconfirmed on real devices:** the dnsmasq query line, the head of the
  logd remote line and the dropbear missing line. The dropbear success stories were seen live,
  Connection and end lines (local form) and since 1.46.2 the fw4 lines (`reject` in the
  Chains `forward` and `in`, IPv4, UDP and ICMP). For fw4 **not used**: the chain `out`, which
  Verdicts `drop` and `accept`, TCP flags and the field order in IPv6; the parser reads them
  according to the same rules. The DNS detections run with wildcard formats and are in the panel
  marked as “format unconfirmed”. Until confirmation there is no absence of information
  Proof.
- **Target zone of `fw_inter_vlan`:** The assignment from the router configuration is not
  connected (no read access for modules); learning is done from the lines, only in memory. After
  After restarting Home Assistant, `dest_zone_unknown` remains until the chain lines again
  `in` or `forward` came from the target segment.
- **Port 5514 on Home Assistant OS is unchecked** ([Section 5](#5-log-reception)).
- **No drift detection without backups of the Configuration Manager** (`vlan_segmentation_drift`
  then reports “not available”).
- **Hour counter only in memory** (sensors “last hour”): after restarting Home
  Assistant they start from scratch.
- **No test against real routers or a real Home Assistant instance.** Tests are ongoing
  without devices; the panel has not been tested in a real Home Assistant.
- **Topology marker not built:** affected routers or devices are listed in the
  Topology view not marked.
- **Routers appear in the tab as a shortened ID,** not with a name.
- **Collector (Path B) not available** ([Section 5](#5-log-reception)).
- **No quarantine, no ban, no enforcement:** even on a suspicious device
  the center doesn't change anything on the network.
- **One destination per router:** Sending to Home Assistant displaces an existing remote log destination
  of the router (`log_ip`).
- **Client filter of the overview in the query:** The filter `client` from `/overview` (button
  “Show events” of a device in the panel) is in the query string as MAC and can be used in this way
  Proxy or access logs land. The write routes of the devices carry the MAC in the body.
- **Without core module key** (Core not started or installation key not
  legible) the center is “not ready”: findings from this time are only counted, not as
  Note saved and lost. They also don't put an indicator in the trust book,
  so that the same finding after the key arrives indicates the change of state and its indication
  triggers. Sensors are then unknown. If the core is bound, the poll asks every **5 minutes**
  again for the key (no router call); The log receives **one** warning each
  “not ready” state, with no MAC, IP or hostname. There is no connection to the core at startup
  (no configuration API or registration of events failed), the poll tries them in
  same interval of **5 minutes** again (1.46.2) as long as a core is running; no router call,
  an error never disturbs the poll, and the log receives **one** warning for each “not
  bound”. If Core is not running at all, the center will try the next time you set up an entry.
  an action or as soon as a core is running.
- **Firewall and DNS findings do not mark a device** in the trust book (no lookup
  IP → MAC).
- **Renamed fleet sensor entity IDs** are retained if the router entry,
  where it hangs, changes or is deleted (checked with the real entity registry from
  Home Assistant in the test, not in a real instance).

## 13. Extensions (only documented, not built)

These extensions are **not part of 1.46.0**; they show where they could dock later.
On the tested routers (Cudy WR3000, a FRITZ!Repeater 3000 and a FRITZ!WLAN Repeater
1750E with only 55 MiB RAM) none of the packages are installed.

| Extension | Location | docking point |
|---|---|---|
| Suricata (IDS) | own Linux/Proxmox host with mirror port, not on the router | EVE-JSON via a collector as record type `ids.alert` |
| Zeek | own host with mirror port | Zeek JSON logs via a collector |
| NetFlow/IPFIX | Exporter possibly on the router, collector on a host | Compressed flow data for target ports and connection rates per device |
| banIP | Router, small lists only | banIP log lines via syslog; later a status call |
| CrowdSec | Agent on a host, reading syslog | Alarms via a collector |
| AdGuard Home | own host (scarce on the router, practically impossible on the 1750E) | Query log/statistics, replaces DNS query logs without displacement in the router ring |
| Unbound | better on a host | `unbound-control stats` |
| Local AI Analysis | own host, only local, no data in the cloud | reads the security routes; doesn't write anything back |

Whether the packages are available in the OpenWrt feed and what they cost has not been checked.
