[English](network-diagnostics.en.md) · [Deutsch](network-diagnostics.md)

# Network Diagnostics

<!-- Nutzer- und Entwicklerdoku ab 1.47.0. Keine IPs, MACs, Hostnamen echter Geräte,
     Passwörter oder Tokens; Beispiele nutzen 192.0.2.x (RFC 5737) und example.org. Aussagen
     sind am Code gelesen (diag_runtime.py, diag_scheduler.py, diag_targets.py, diag_model.py,
     diag_chain.py, diag_causes.py, diag_stats.py, diag_baseline.py, diag_score.py,
     diag_store.py, diag_views.py, diag_entities.py, diag_context.py, diag_core.py, der Block
     "Network Diagnostics" am Ende von api.py, net_rules.py, net_engine.py, diagnostics.py,
     const.py, Frontend unter enterprise/diagnostics/), nicht an Geräten ausgeführt. Der Plan
     mit der Messmatrix und den Live-Befunden vom 2026-11-18 steht in
     docs/plans/2026-11-17-net-diagnostics.md. Aufbau und Zusagen des Cores:
     docs/enterprise-core.md. -->

## Content

1. [What it does and doesn't do](#1-what-it-does-and-doesnt-do)
2. [Power On](#2-turn-on)
3. [Settings](#3-settings)
4. [Chain and States](#4-chain-and-states)
5. [Measuring matrix per measuring point](#5-measuring-matrix-per-measuring-point)
6. [Value, Baselines and Statistics](#6-value-baselines-and-statistics)
7. [Storage and Quotas](#7-storage-and-quotas)
8. [Additional Load](#8-additional-load)
9. [Required router rights and packages](#9-required-router-rights-and-packages)
10. [Routes](#10-routes)
11. [Entities](#11-entities)
12. [Incident Types and Linking Rules](#12-incident-types-and-association-rules)
13. [Context of a Finding](#13-context-of-a-finding)
14. [Data protection and diagnostic download](#14-data-protection-and-diagnostic-download)
15. [Limits](#15-boundaries)

## 1. What it does and doesn't do

The network diagnostics checks the chain **Router → Gateway → WAN → Internet → DNS** and says ever
Limb whether it is healthy, impaired, failed or unknown. She uses it for this

- Data that the integration reads with each poll anyway (WAN status and the facts from the
  already existing `network.interface dump`: default route, next hop, DNS server, active
  interfaces), and
- Measurements **from Home Assistant** (TCP, DNS, HTTP) against targets that an administrator
  has set up.

It is based on the Enterprise Core (from 1.44.0) and uses the configuration, if available
Manager and the security center as context.

Expressly **not**:

- **no tests on the router** (no ping, no `nslookup`, no `traceroute` on one
  Router) in this version ([Section 9](#9-required-router-rights-and-packages));
- **no change** to a router, no lock, no configuration;
- **no external target is preset:** without set up targets nothing external will happen
  measured;
- **no additional router call per poll**;
- **no proof of health from missing data:** a link without measurement is `unknown`,
  never `healthy`, and a value without data is `None`, never 0 or 100.

A measurement from Home Assistant occupies the path **Home Assistant → destination**, not the route router
→ Target. Therefore it is not included in the chain of a router (see
[Section 5](#5-measuring-matrix-per-measuring-point)).

## 2. Turn on

**OFF by default.** There is no options dialog and no service for this:

1. Open panel, **Enterprise → Network Diagnostics**.
2. Switch on the module. **Only a Home Assistant administrator** is allowed to do this; the change is ongoing
   via the guard of the core and is audited.

When switched off: no observer, no measurement, no socket, no writes, none
Entities (existing ones are removed from the entity registry), not router calls. The
Module then only reads its memory (`.storage/openwrt_router.net_diagnostics`). The
Read routes respond with `{"state": "off", …}`.

The state `ready` or `not_ready` is switched on with reasons (for example
`module_key_missing`, `core_unavailable`, `events_not_registered`, `engine_unavailable`,
`scheduler_not_running`). A router without data is `unknown` with reason (`no_data_yet`,
`stale`, `poll_failed`, `interface_dump_missing`, `router_id_unknown`). `poll_failed` reads this
Module live on the coordinator (last poll failed), not from a new poll. Is a
Router `unknown`, provide overview and detail for him **no chain and no findings** (`null`,
the surface shows all the links unknown), never the last healthy state.

The HA measuring point is outdated after `max(3600 s, 3 × interval_s)`: after that are the status, chain, findings
and the number of active findings for him is unknown (reason `stale`). One lap without any measurements
sets his finding to unknown; Even a manual run does not return any old findings.

When switched on, but without targets and without regular measurements, the module only evaluates the polls
and sends **no package**. Active measurement is only carried out after an explicit action
Administrators: a manual run or the regular measurement switched on with confirmed
Aim.

## 3. Settings

Read and modified via route `settings` (administrators only). In the panel sets
Administrator switch, regular measurement, interval and “name server is internal” on; the
The panel only displays the remaining fields.

| Setting | Value | Default | Effect |
|---|---|---|---|
| `enabled` | Switch | from | Total switch. |
| `periodic` | Switch | from | Regular rounds against the confirmed targets. It won't run without a confirmed destination. |
| `interval_s` | 60 to 86400 | 300 | Seconds between two regular rounds. |
| `targets` | List, maximum 16 | empty | Measurement targets: `id`, `kind` (`tcp` / `dns` / `http`; `icmp` is skipped on the HA side), `scope` (`internal` / `external`), `host`, `port`, `confirmed`, optional `stage`. |
| `internal_networks` | List of networks, maximum 32 | empty | Networks in which internal targets may lie. |
| `local_domains` | List, maximum 32 | empty | Names that are considered internal. |
| `dns_query_name` | Name | not set | Name that DNS measurements query (A). Without a name, a DNS destination is skipped (`no_query_name`), no packet is sent. |
| `http_path` | path | `/generate_204` | Path of the HTTP retrieval (“no content”). |
| `ha_resolver_internal` | Switch | from | Declares Home Assistant's name server internal. Otherwise it is not allowed to resolve any internal name. |

Rules for Goals (`diag_targets.py`):

- A target is **always addressed via ID**. A free address does not accept a measurement.
- An **external** destination must be globally routable and **verified**; an **internal** must be in
  located in a configured internal network. Loopback is never allowed; Link-Local and
  Metadata addresses only if a network is configured specifically for this purpose.
- A hostname is first resolved, then the registry checks **every** resolved address again
  (Protection against DNS rebinding). Internal names never go to someone who is considered external
  Name server. If `ha_resolver_internal` is off, an internal hostname target is in status
  unusable (reason `internal_name`).
- If resolving a confirmed hostname target fails (no or invalid address), counts
  this as a **failed observation of the DNA link** at the HA measuring point (without a follow-up sample, never
  the Internet link). A single failed name next to answered makes the link only
  impaired; if they all fail, it's a DNS problem.
- The **regular** round only takes confirmed targets. A **manual** run takes the
  specified target IDs (without specifying all non-ICMP targets); a rejected target is included
  Reason reported, without package.
- The HTTP retrieval does not send any credentials, cookies or body, just reads them
  Status line and does not follow any redirect (3xx is a failed result).

Example of a target (schema only, `192.0.2.53` represents a name server in its own
network):

```json
{"id": "lan-dns", "kind": "dns", "scope": "internal", "host": "192.0.2.53", "port": 53,
 "confirmed": true}
```

## 4. Chain and states

One of the states for each link and address family (IPv4, IPv6):

| Condition | Meaning |
|---|---|
| `healthy` | measured directly and OK |
| `degraded` | compromised (e.g. a single failing target, ICMP with no response) |
| `failed` | failed; only a hard, non-ICMP error can cause a link to fail |
| `unknown` | no useful measurement; lowers the cover |
| `not_applicable` | does not apply (e.g. an address family that has not been set up, an AP without a WAN) |

Rules (`diag_chain.py`):

- “No error detected” only occurs if **every applicable link has been measured directly**;
  otherwise the result is “partially measured” with the list of unknown members.
- The Internet link only fails if at least **two different** reference destinations are in
  fail hard in the same round. If one of several fails, the limb is healthy for a reason
  `single_external_service`; a single configured target does it at most
  `degraded`.
- Below a failed link, errors are masked (consequential errors); measures a deeper
  lying limb is immediately healthy, there is a contradiction in the result.
- Indirect evidence (measurement of another point) limits a link to `degraded`, confirm
  never a cause and never count as coverage.

Classification of a finding: `no_fault_detected`, `insufficient_data`, `partially_measured`,
`router_offline`, `management_unreachable`, `lan_problem`, `gateway_problem`,
`routing_problem`, `wan_problem`, `dns_problem`, `single_external_service_unreachable`,
`ipv4_only_disturbance`, `ipv6_only_disturbance`, `possible_firewall_restriction`,
`icmp_unanswered`, `gateway_changed`, `dns_server_changed` (`Classification` in
`diag_model.py`).

Cause classes (`diag_causes.py`): `confirmed` needs a **direct** measurement at the location of the
cause; the same abnormality on several routers results in at most `probable`; `possible`
and `unknown` are weaker. Common causes (`central_internet_access`, `segment_path`,
`common_gateway`, `common_resolver`) only link routers that technically depend on it, and
only findings from the same member and address family; if dependency data is missing, there is
no link. A link never hides or changes a finding. Any finding without common
Cause gets its own local cause.

A router that runs for less than 300 s is considered to have just been rebooted: its findings are
`settling` and is only reported after this time (`DIAG_SETTLE_SECONDS`).

## 5. Measuring matrix per measuring point

“Direct” means: measured at the measuring point itself or fact from the poll of this router.
“Indirect” means: measured at a different point, but mentioned for this link. Stand is that
Built version 1.47.0, not the plan.

### Home Assistant measuring point (one chain for the entire Home Assistant)

| limb | Direct | Indirect | Not at all |
|---|---|---|---|
| Routers | – | – | not part of the HA chain |
| Gateway | only if a target is explicitly assigned to the link `gateway` (field `stage`) | – | otherwise unknown |
| WAN | – | – | unknown |
| Internet | TCP and HTTP measurement against confirmed targets (default mapping) | – | without goals unknown |
| DNS | DNS measurement against established name servers with `dns_query_name` | – | without destination or name unknown |

### Measuring point router (one chain per router, only from the poll)

| limb | Direct | Indirect | Not at all |
|---|---|---|---|
| Routers | Poll arrived (administrative team available); interfaces active; failed LAN interfaces (maximum 16, name and VLAN tag only) | – | – |
| Gateway | – | – | unknown; the next hop is only read for change detection, not addressed |
| WAN | WAN connected (IPv4) and default route present (IPv4, IPv6); one row `wan_up` | per router – | IPv6 WAN health: none in poll (unknown); Router without WAN: `not_applicable` |
| Internet | – | – | unknown (no router test) |
| DNS | – | – | unknown (no router test); the DNS servers are only read for change detection |

Consequences of this:

- A measurement from Home Assistant is **not** included in a router's chain: the runtime
  does not give any measurement a router as a subject (`subject` does not appear in `diag_runtime.py`
  before). This is why the chain of a router without router measurement is at most “partial”.
  “measured” as long as the gateway, Internet and DNS are unknown.
- The binary sensor “gateway accessible” for each router remains unknown in this version (reason
  `not_measured`).
- Router tests (Ping, `nslookup`, `traceroute`) would be the measurement on the router; they don't exist
  ([Section 9](#9-required-router-rights-and-packages)).

## 6. Value, Baselines and Statistics

### Statistics (`diag_stats.py`)

Hourly and daily buckets per row (measuring point, target ID, type, address family). A sample result
is `answered`, `lost` or `gap` (no measurement: restart, maintenance, measuring path itself
expired). A **response is not a loss**: REFUSED, SERVFAIL or an HTTP status except
204 count as answered (with response time); the error remains in the evaluation of the limb.
Loss is just a lack of response. `Verlust % = lost / (answered + lost) × 100`; Gaps never count in the denominator,
they just lower the **cover** `(answered + lost) / erwartet`. Without measurement, all are numbers
`None`.

- Mean: arithmetic mean of the response times.
- Jitter: Mean of the magnitudes of the differences between successive answers (at least two
  Answer, otherwise `None`).
- Outlier: Answer via `max(Median × 3, Median + 10 ms)`, judged from 5 answers;
  counted, not removed.
- Window: 1h, 24h, 7d and 30d; Storage 7 days for hourly, 30 days for
  Daily buckets.

### Power quality value (`diag_score.py`)

For each component, measured values are mapped linearly between reference points on 0 to 100 points
(limited outside). The value is the weighted average of the components **with data**,
rounded to 0.1; without data it is `None`.

| Component | Weight | Input | Points (Input → Points) |
|---|---|---|---|
| `wan_availability` | 25 | WAN connected, % | 90 → 0, 95 → 40, 99 → 80, 99.9 → 100 |
| `packet_loss` | 20 | Loss, % | 0 → 100, 1 → 80, 2.5 → 50, 5 → 20, 10 → 0 |
| `latency` | 15 | mean response time, ms | 20 → 100, 50 → 80, 100 → 50, 200 → 20, 400 → 0 |
| `jitter` | 10 | Jitter, ms | 5 → 100, 15 → 70, 30 → 40, 60 → 0 |
| `dns` | 15 | Error, % and response time, ms (the worse one) | Error 0 → 100, 1 → 80, 5 → 40, 10 → 0; Time 30 → 100, 100 → 80, 300 → 40, 1000 → 0 |
| `gateway_reachability` | 10 | Gateway responds, % | 90 → 0, 95 → 40, 99 → 80, 99.9 → 100 |
| `router_stability` | 5 | unplanned restarts | 0 → 100, 1 → 70, 3 → 30, 5 → 0 |

Rules:

- A component without data is `unknown`: it is missing on average and contributes 0 to the coverage;
  it is **never** considered perfect.
- Measured but without answer (`no_answer`) is not unknown: 0 points with its coverage.
  A dead path is never better than a bad one.
- **Coverage** = `Σ(Gewicht × Abdeckung der Komponente) / Σ Gewicht` over the applicable
  Components. `not_applicable` (for example WAN on an AP) leaves value and coverage
  untouched.
- **Low significance** (`low_confidence`) if the coverage is below 0.5, the
  Observation is shorter than 1 hour or there is no value. The value is still shown.
- **Cover caps the value** (since 1.49.3, according to the Security Center model): under
  a coverage of 0.25 there is **no** value (`None`, “unknown”); above that at most
  `50 + 50 × Abdeckung`, 99 maximum under full coverage, 100 only under full coverage.
  Previously an access point got no WAN measurement and no samples, based only on
  “0 restarts” (coverage around 7%), the value 100. Such routers now count as not
  assessed and are not included in the fleet value.
- **Total network:** weighted average of the measured routers (weight 1), but a maximum of 25
  Points above the worst member that is not lowly meaningful: a bad one
  Router doesn't hide behind good ones. An unmeasured member lowers the cover,
  not the value.

All points and weights are **educated assumptions**, not aligned with real data.

### Baselines (`diag_baseline.py`)

Each (series, metric) a moving average and a moving deviation (RFC 6298:
`alpha` = 1/8, `beta` = 1/4) with hysteresis. Phases:

- `learning`: until 12 values have been seen; no judgment, every value is learned.
- `normal`: a value above the entry threshold is an outlier (counted, not learned);
  3 outliers in a row switch to `degraded`. Only values below this are learned
  Exit threshold.
- `degraded`: the baseline is frozen (the fault is never learned); 4 values ​​in a row
  below the exit threshold switch back to `normal`.

Thresholds: `Eintritt = Mittel + max(rel × Mittel, abs, k × Abweichung)` with `k` = 4; `Austritt`
correspondingly with `k` = 1.

| Metric | Admission rel | Entry abs | exit rel | Exit abs | Drift rel | Drift abs |
|---|---|---|---|---|---|---|
| Latency (ms) | 1.0 | 20 | 0.5 | 10 | 0.25 | 5 |
| Loss (%) | 1.0 | 5 | 0.5 | 2 | 0.5 | 1 |
| Jitter (ms) | 1.0 | 10 | 0.5 | 5 | 0.5 | 3 |

Long-term drift is assessed on UTC daily buckets: 3 days in a row above the drift threshold of the
frozen reference, each day with at least 12 measured samples. A reboot of Home
Assistant or a router resets the counters and keeps the baseline. Loss is considered
Loss of the last 3 rounds fed.

The runtime feeds the latency and loss baseline. The jitter baseline is as a building block
exists, but is not yet fed by the runtime.

All thresholds are **educated assumptions**, not tuned to real data.

## 7. Storage and quotas

`.storage/openwrt_router.net_diagnostics`, delayed writing after 60 s, immediate writing
when unloading the last entry. Damaged buckets, rows, baselines and sections will be
discarded and counted; an unreadable memory remains as `.bak`, the module starts empty.

| border | Value | constant |
|---|---|---|
| Router measurement points | 64 | `DIAG_MAX_POINTS` |
| Rows of the HA measuring point | 32 | `DIAG_MAX_SERIES_HA` |
| Rows per router measuring point | 8 | `DIAG_MAX_SERIES_PER_ROUTER` |
| Hourly buckets per row | 169 (7 × 24 + 1) | `DIAG_MAX_HOUR_BUCKETS` |
| Daily buckets per row | 31 | `DIAG_MAX_DAY_BUCKETS` |
| Reboot Gaps | 64 | `DIAG_MAX_GAP_RECORDS` |
| Measurement goals | 16 (the registry allows up to 64) | `DIAG_MAX_TARGETS` |

Each quota applies separately: a full measurement point only denies **new** rows of that point, its
existing rows and all other measuring points continue to run; another router over 64 will
rejected, acquaintances are never pushed out. **Every discard is counted** (`points_refused`,
`series_refused`, `samples_out_of_order`, `hours_dropped`, `days_dropped`, `gaps_dropped`, …)
and shown in status. A sample that is older than the newest in its series is discarded and
counted. A restart is a **gap**, never a loss; also a WAN failure, as long as that
Router still starting after a restart is a gap.

A row without buckets after retention is deleted and frees its quota space
(`series_expired`). If a target is removed from the settings, its HA ranks,
Baselines and lap windows deleted (`series_removed`).

## 8. Additional load

All numbers are approximations with no packet loss and no repetition. They are written like this in the code
(`DIAG_PACKETS_PER_PROBE`) and in the status under `load`.

| Measurement | Packages per measurement | Connections |
|---|---|---|
| TCP connection | 7 (3 handshake, 4 breakdown) | 1 |
| DNS query | 2 (question, answer) | 0 (UDP) |
| HTTP fetch | 11 | 1 |
| ICMP | 0 (skipped on HA side) | 0 |
| Resolving a hostname (for hostname targets only) | about 2 to 4 (Home Assistant resolver) | 0 |

Time limits per measurement: TCP 3 s, DNS 2 s, HTTP 5 s, resolve 3 s. One round measures
**sequentially** (never two packages at the same time); their time limit is 154 s
(`16 × (3 + 5 + 1) + 10`: per target dissolve, the longest measurement and 1 s for closing).
If it does expire, the goals that have already been measured remain intact, the rest is unmeasured
(`rounds_partial`).

**Formula** (regular measurement, Home Assistant only):

```
Runden je Tag   = 86400 / interval_s
Pakete je Runde = Σ über die bestätigten Ziele (Pakete der Art; Hostname-Ziele + 2 bis 4)
Pakete je Tag   = Runden je Tag × Pakete je Runde
Aufrufe je Runde = Anzahl der bestätigten Ziele (eine Messung je Ziel)
```

| Condition | Measurements of HA | Calls on the router per poll | Packets on the router per day |
|---|---|---|---|
| Module **off** | 0 | 0 | 0 |
| Module on, **no targets** (or regularly off) | 0 (only manual runs after administrator action) | 0 | 0 |
| Module on, regular, **N confirmed targets**, default interval 300 s | 288 rounds × N measurements per day | 0 | 0 |

**Calculation example** (standard interval 300 s): three IP destinations, one each for TCP, DNS and HTTP.

- Rounds per day: 86400 / 300 = **288**.
- Packages per round: 7 + 2 + 11 = **20**; Connections per round: 2 (TCP and HTTP).
- Packages per day: 288 × 20 = **5760**; Connections per day: 288 × 2 = **576**;
  DNS queries per day: **288**; Measurements per day: 288 × 3 = **864**.
- If all three targets were host names, 6 to 12 packets would be added for resolving per round:
  26 to 32 per round, i.e. 7488 to 9216 per day.

**Upper limit** (calculated): 16 HTTP destinations with the smallest interval of 60 s
16 × 11 = 176 packages per round and 1440 rounds, i.e. 253,440 packages per day. Time limits can
Rounds extend, the number is therefore an upper limit, not an expected value.

**Per router:** The measurements go from Home Assistant to the targets, not to the routers, and
do not depend on the number of routers. Points a confirmed internal destination to a router,
this traffic hits him.

**Manual runs:** maximum of **10 runs in 600 s** for HA side (`RateLimit`), equal to that
Guard's limit; That's a maximum of 1,440 runs per day. A run over the limit
is rejected with 429 and `Retry-After`. The planner allows a maximum of 2 runs at the same time and
never two runs of the same key; the runtime of the module only has the HA key.

**Passive:** Evaluating a poll (chain, change detection, statistics) is purely calculation
the poll data. It doesn't call the router; a test counts the router calls.

**Not part of this load:** The coordinator continues to open one per poll and router
TCP connection from Home Assistant to `8.8.8.8:53` (`ping_ms`, time limit 3 s; the first poll
skips it). With the standard poll of 60 s, that's up to 1440 connections per router per day.
This measurement is unchanged; their cleanup will follow in a separate PR.

## 9. Required router rights and packages

**For this version: no new ones.** The network diagnostics reads what the integration is doing anyway
Router reads (`network.interface dump` is already part of the poll) and does not write anything to one
routers. The rpcd ACL is not changed by switching on. There are **no additional ones
OpenWrt packages** required.

Router side tests are **not included**. Only available are:

- one capability check for each router in the core (data from the dump; `exec_permitted` is always
  wrong), and
- the interface and a critical action registered in the guard
  (`net_diagnostics.enable_router_probes`) for a later version.

There is no exporter: the status reports `router_probes: not_available` with reason
`no_executor`. A router test would need `file exec` on `ping`, `nslookup` or `traceroute`;
no level of optional ACL allows this today. According to the live findings from 2026-11-18
Such programs are present on the four routers tested, but `dnsmasq` does not run on all of them
(a relay AP does not have one); this is recorded in the plan and relevant for later versions.

## 10. Routes

Base `/api/openwrt_topology/diagnostics`. Everyone asks for registration and responds
`Cache-Control: no-store`. No route calls a router; only `run` sends packets from Home
Assistant off.

| Route | Method | Who | Purpose |
|---|---|---|---|
| `/overview` | GET | read | Value, coverage, active findings, chain per router and for Home Assistant, last run |
| `/history` | GET | read | the four windows (1 h, 24 h, 7 d, 30 d) per row |
| `/details` | GET | read; Detail administrator only | a finding with context. Query `router_id` (without: HA measuring point) |
| `/settings` | GET | **Administrator** | Settings (destination without host) |
| `/settings` | POST | **Administrator** | change settings; Here the module is switched on |
| `/run` | POST | **Administrator** | manual diagnosis. Body `{"target_ids": ["…"]}`, only established target IDs, never a host |

Order of checks (`diag_views.py`): User and Administrator (403), then Panel Access
(Non-administrators only with the panel open for everyone, otherwise 403), then loaded integration
(410), then running module (503), then module only switched on when `run` (409 `disabled`),
**only then Query and Body**. The body is limited to 8 KiB and depth 3, known only
key. Non-administrators always see the short, masked version; Detail about the
Short version only for administrators after the “sensitive read” check of the core.

Error mapping: 400 invalid, 403 not allowed (`authorization_denied`), 404 unknown target
or unknown router, 409 `disabled` / `busy` / `conflict` / `not_available`, 410 integration
unloaded, 413 Body too big, 422 Target rejected (`refused`, with reason), 429 Rate limit with
`Retry-After`, 500 otherwise, 503 Module or core not running. Error answers only carry a fixed one
Message, a code and at most field name and reason, never input, exception text, address, host
or domain.

## 11. Entities

A fixed, limited set: at most **6 + N** entities for N routers, never one per destination. It
it gives **only when the module is switched on**; Turning it off removes it from the entity registry,
Turning it on puts it on immediately. The values come from the module (no router calls) and are
updated via signal. Without data, the value is `None`.

| Sensor (English name) | Value |
|---|---|
| Network quality score (all routers) | power quality value; Attributes: coverage, low significance, router numbers |
| Network monitoring coverage (all routers) | Coverage in percent |
| Active network diagnostics findings | Number of active findings, by classification |
| Home Assistant internet latency | Last round response time, ms |
| Home Assistant internet loss (24 h) | Loss in the last 24 hours, % |
| DNS response time | DNS response time, ms |

Unique IDs of the fleet sensors: `openwrt_router_fleet_diag_…`. In addition, each router that **already has one
Device has**, a binary sensor “Gateway reachable” (`<entry_id>_diag_gateway_reachable`), first
if the core ID of the router is known. It is on or off only from a **direct**
Measurement of the gateway link; It doesn't exist in this version, it is unknown (reason
`not_measured`).

## 12. Incident types and association rules

Two new network intelligence incident types, fed from the change findings of a poll
(Comparison with the previous poll of the same router; while a router has just rebooted,
nothing is compared):

| Type | Meaning | Heavy |
|---|---|---|
| `wan_gateway_changed` | the next hop (gateway) of a router has changed | info, without cooldown |
| `dns_server_changed` | the set of DNS servers of the router has changed | info, without cooldown |

Linking rules (`net_rules.py`):

- Both are **never root**; they take over and do not suppress anything.
- They are taken only by one cause **the same router**: `wan_down` of this router
  (a new WAN lease brings new hop and new resolvers), `router_unreachable` or
  `system_reboot` of this router (only if the change occurs after the outage began; a
  Changes from before are not a subsequent error).
- `lan_unreachable` takes over **every** incident and event in its window as before
  (unchanged existing behavior).
- A root of **another** router never takes over (not even a router behind it).
  uplink, port, radio or mass logout incident), and `wan_down` of another router
  not with their events.
- The **existing correlation** (thresholds in `DEFAULT_SETTINGS`, root ranks, all others
  Links) remains unchanged; the types have fixed rules and cannot be adjusted.

The events over the core only carry codes, counters, router IDs and pseudonyms; it arise
no core incidents.

## 13. Context of a finding

(`diag_context.py`) Two read-only sources: Configuration changes to the Configuration
Manager (Drift, Critical Change, Backup) and Security Center incidents.

- Only changes from **the same router** in the window of 1800 s (30 min) before the finding count;
  a drift detected up to 1800 s later may have happened before and is at most
  `possible`. A maximum of 16 links per finding; the drift note memory holds 16 each
  Router (the oldest falls first, counted as `config_notes_dropped` under `limits` in
  Status). After a discard, the configuration context of this router is `partial` (Reason
  `config_notes_dropped`), not complete. The overview of the Security Center will be at most
  read every 60 s per router.
- A context is at most `probable` and never stronger than the finding itself; he lifts it
  Cause class never on. Only areas that can technically explain the class count (a
  missing default path is a routing issue, not a VLAN or firewall change).
- A firewall change next to a blocked ICMP or TCP destination when otherwise working
  Network gives the guess `possible_firewall_restriction` (`possible`).
- If a source is missing, is off or not ready, `context_unavailable` is there for a reason.
  never “no change.” A source that listens only after the window begins yields `partial`.

## 14. Data protection and diagnostic download

- Outputs, logs and events carry codes, numbers, router IDs, destination IDs and pseudonyms,
  never address, host, domain, reply body or user ID. Logs about DEBUG carry from one
  Exception only the type.
- Pseudonyms in events are created using the core module key. **Without module key**
  no findings event is sent (counted as `events_not_ready`); the condition is
  `not_ready` with `module_key_missing`. The key is requested again at most every 300 s.
- The diagnostic download contains the block `network_diagnostics` (conditions, reasons, router and
  target IDs, counters; without the row details). It runs through the masking of the core and
  an own redaction of the keys `address`, `dns_servers`, `gateway`, `host`, `hosts`,
  `internal_networks`, `ipv4_gateway`, `ipv6_gateway`, `local_domains`, `next_hop`,
  `dns_query_name`, `http_path`. Also `wan_status.diag_facts` with the new address fields of the
  Polls are blacked out like this. The shared list `DIAGNOSTICS_TO_REDACT` remains unchanged.

## 15. Boundaries

- **No router tests** (Ping, `nslookup`, `traceroute` on the router): only interface and
  Skill test, no exporter, no ACL right.
- **No external destination preset.** Internet and DNS are not set up
  unknown, the value is then also empty in these components.
- **The gateway link of a router is unknown**, as is the binary sensor “Gateway reachable”.
- **The route `details` does not yet have a view in the panel.**
- **Targets and area lists are only readable in the panel**; they are changed via the route
  `settings`.
- **Weights, point tables and baseline thresholds are educated guesses**, not real ones
  Data coordinated. The jitter baseline is not yet fed.
- **The existing TCP measurement of the coordinator for `8.8.8.8:53`** remains unchanged and
  separated.
- **Not tested against real devices:** neither against routers nor against targets nor in one
  real home assistant instance; the tests run without devices and without a network. They are open
  Live exams off schedule.
- **There is no ICMP from Home Assistant** (an ICMP target is skipped).
- **The counter `probe_packets`** counts the approximation per type, even for a skipped one
  DNS measurement without query names; it is a magnitude, not a measurement.
