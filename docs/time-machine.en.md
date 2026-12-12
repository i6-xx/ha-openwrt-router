[English](time-machine.en.md) · [Deutsch](time-machine.md)

# Network Time Machine (Phase A from 1.50.0; Phases B and C from 1.51.0: own history and client sessions; Phases D to F in the backend: status, comparison, export, jump targets)

<!-- Entwicklerdoku zu Phase A (1.50.0) und den Phasen B/C (1.51.0,
     Branch feature/time-machine-b; Abschnitte 15–19, additiv in den Abschnitten davor). Phasen B/C sind am Code von
     tm_marks.py, tm_store.py, tm_engine.py, tm_clients.py gelesen und mit
     tests/test_tm_index_v1510.py, test_tm_clients_v1510.py, test_tm_query_v1510.py geprüft
     (Mocks, FakeDisks, ein Test schreibt eine echte Datei mit HAs Store); nicht auf Routern,
     nicht in einer HA-Instanz; der Tab von 1.51.0 nur mit node-Tests, nicht im Browser. Keine IPs, MACs,
     Hostnamen echter Geräte, Passwörter oder Tokens; Router-Kennungen im Beispiel sind
     Platzhalter. Aussagen sind am Code gelesen (tm_sources.py, tm_query.py, tm_views.py,
     config_flow.py, diagnostics.py, frontend/topology/src/enterprise/timemachine/) und mit den
     Tests tests/test_tm_*.py und timemachine/*.test.mjs geprüft, nicht an Geräten oder in einer
     HA-Instanz ausgeführt; den Tab hat nur die Prüfung vor dem Merge headless im Browser
     angesehen (Abschnitt 14). Messwerte aus
     tests/test_tm_views.py::test_response_time_with_filled_sources auf der Entwicklungs-VM
     (Python 3.13, Mocks), Stand 2026-11-21. Plan: docs/plans/2026-11-21-network-time-machine.md. -->

## Content

1. [What Phase A does and doesn't do](#1-what-phase-a-does-and-doesnt-do)
2. [Power On](#2-turn-on)
3. [Sources](#3-sources)
4. [Route and Query](#4-route-and-query)
5. [Answer Format](#5-response-format)
6. [Species, Groups, Severities, Conditions](#6-species-groups-severities-conditions)
7. [Rights](#7-rechte)
8. [Scroll](#8-blättern)
9. [Error](#9-fehler)
10. [Privacy Policy](#10-datenschutz)
11. [Diagnostic data](#11-diagnosedaten)
12. [Performance](#12-leistung)
13. [Known limits and what is not tested](#13-bekannte-grenzen-und-was-nicht-geprüft-ist)
14. [Time Travel Tab](#14-tab-zeitreise)
15. [Phase B: own course](#15-phase-b-own-course)
16. [Phase C: Client Sessions](#16-phase-c-client-sessions)
17. [Double Between Sources](#17-double-between-sources)
18. [Promotions](#18-actions)
19. [Panel for B/C (1.51.0)](#19-panel-for-bc-1510)
20. [Phase D: State at time](#20-phase-d-state-at-time)
21. [Phase D: Comparison of two points in time](#21-phase-d-vergleich-zweier-zeitpunkte)
22. [Phase E: Clients via Modules, Export](#22-phase-e-clients-über-module-export)
23. [Phase F: Jump Targets](#23-phase-f-sprungziele)
24. [Memory 1.2, Performance, Limits (D to F)](#24-speicher-12-leistung-grenzen-d-bis-f)

---

## 1. What Phase A does and doesn't do

The Time Machine puts the events of the existing modules on **a timeline**: Audit Log
of Enterprise Core, configuration versions, events and incidents of Network Intelligence
and the Security Center timeline. Phase A is a pure **reading layer**: With everyone
request, it reads the sources via their public reading functions, converts them into marks,
filters, sorts and returns a page.

Phase A has

- **no own memory** (no store, no file, just counters in memory),
- **no additional router calls** and no new router rights,
- **no listener, no timer, no background task**, no HA events,
- **no entities**; the panel shows the timeline in the Enterprise tab “Time Travel” (section 14),
- **no client brands**: Events affecting a single client are omitted
  and only counted (`omitted_client_marks`, only for administrators; for other users 0).

Failures, channel changes and uplink changes that the Time Machine itself from `coordinator.data`
recognizes, provides Phase B with its own storage, and provides Phase C with client sessions
a **dedicated switch** (Sections 15-19). The statements above continue to apply to the five
Phase A sources; if Time Machine is off, the entire section remains unchanged (no store,
no listener, no task, no router call, no entity; test
`test_off_by_default_nothing_is_created`).

## 2. Turn on

In the options of any router: **“Network Time Machine for all routers”**
(`time_machine_enabled`), default **off**. It's **a switch for the whole fleet**:

- When saving, the dialog writes the same value to the options of **all** router entries
  of integration; their other options remain unchanged. Nothing is reloaded.
- Time Machine is considered switched on as soon as **a** entry has `true`; the dialogue shows
  this fleet level as a default.
- Why in the entry options and not in a separate store like Diagnostics or Security
  Center: Phase A is not allowed to create its own storage; the entry options are the only one
  permanent location without a new store (like “panel for all users” and traffic).

When turned off, the route responds with `status: "off"` and reads **no** source.

Since phase B, switching on starts your own history immediately (without reloading), switching off
finishes it, writes it one last time and **deletes the client brands**
(Section 15.6). The second switch **“Client histories in Time Machine”**
(`time_machine_clients`, default **off**) works the same fleet-wide (Section 16.1).

## 3. Sources

| `id` | reads | Read limit per request (memory capacity) | Admin-only | Notes |
|---|---|---|---|---|
| `core_audit` | Audit log of both rings (`general`, `security`) via `ConfigurationApi.events(since, ring, limit)` | 1301 per ring (`AUDIT_READ_LIMIT` = larger ring + 1; since 1.59.1 generally 1200, security 500 core plus up to 800 module entries) | yes | `events` does not know `until`; each ring is read whole and tailored to the window by the adapter |
| `config_versions` | Configuration versions via `ConfigurationApi.async_list_backups(since, limit)` | 500 (unlimited) | yes | `off/module_off` if no router has configuration backup turned on; no `until` (Section 13) |
| `ni_events` | Events from Network Intelligence via `net_query.events_page` | 3001 (3000) | no | Event ID has the `entry_id` and is not output |
| `ni_incidents` | Network Intelligence Incidents via `net_query.incidents_page` | Number of incidents saved + 1, at least 501 (500 resolved; active and confirmed are never truncated, the memory can hold more) | no | up to three brands per incident: opened, reopened, resolved; `incidents_page` sorts by status and severity without a time filter, so the adapter reads all incidents and filters by time itself |
| `security_timeline` | Security Center timeline via `overview(actor=None, …)` (the masked view) | 2001 (2000) | no | `off/module_off` when Security Center is off |
| `tm_index` | own history (Phase B): failures, gaps, radio, topology, configuration fingerprint, own brands | whole (maximum 15000 brands) | no (groups as below) | `unreadable/not_running` when Time Machine is on but no router has loaded yet; never shortened |
| `tm_refs` | References to Audit Entries (Phase B, Section 15.3) | whole | yes | only appears if the audit entry itself is no longer read (Section 17) |
| `tm_clients` | Client Brands (Phase C) | whole | yes | `off/clients_off` as long as the client switch is off |

Except for the configuration versions, every read limit is above what the memory of the
Source sums up (bound to the actual number of incidents, test
`test_more_active_incidents_than_the_cap_are_read_whole`): A reading is complete, client entries or another ring they can
do not use up. If a reading does reach its limit, the source is shortened
(Section 8).

Each source has a **time budget of 2 s**: a `asyncio` deadline around its `await`s and a
Deadline that is checked in the adapter's loops. The synchronous reading functions of the
Source modules (`events`, `events_page`, `incidents_page`, `overview`) are not included
interrupted**; If a source exceeds the deadline, the adapter only notices this afterwards
its loop and reports `unreadable/timeout`. Rights, filters and the page size apply
Merge on, not the source. The sources are read one after the other, between them
the route releases the event loop.

**Time Grid:** `ts` of a mark is the time of the source, to the millisecond
**rounded**. The window check uses this value and `from`/`until` of the request will be on
the millisecond **rounded up**; So each brand is in exactly one side window.

Internal states of the source modules (`core.loaded`, `core.closed`, `core.registry`,
`engine.loaded`, `center.enabled`) only reads `tm_sources.py`; a contract test holds this
Name fixed.

## 4. Route and query

```
GET /api/openwrt_router/enterprise/timemachine/timeline
```

Only `GET`, registration required, no body. Each query key has at most once,values
96 characters maximum, unknown keys will be rejected.

| Parameters | Format | Default | Meaning |
|---|---|---|---|
| `from` | Epoch seconds (up to 6 decimal places; rounded up to the millisecond) | `until` − 24 h | Start of window, included |
| `until` | Epoch seconds | now (next full second) | End of window, **excluded** |
| `source` | Comma list of source IDs from Section 3 (since Phase B also `tm_index`, `tm_refs`, `tm_clients`) | all eight | each ID at most once |
| `router_id` | `rtr_` + 32 hex | – | only brands of this exact router (fleet brands not) |
| `kind` | a species from section 6 | – | only this type |
| `min_severity` | `info` / `warning` / `critical` | – | from this severity level |
| `limit` | 1 … 500 | 200 | Brands per page |
| `cursor` | `<ms>` or `<ms>:<id>` (`ms`: epoch milliseconds, `id`: `tmm_` + 16 hex) | – | since 1.51.0: where the page begins, from `next_cursor` of the previous page; only with the same `from`/`until`; must be in the window, otherwise `out_of_range` (Section 8) |
| `spans` | `0` / `1` | `0` | since 1.51.0: `1` returns the intervals that began before `from` and extend into the window in its own field `spanning` (Section 8) |

The window is half-open `[from, until)`, for a maximum of **14 days** and cannot be empty.

## 5. Response format

```json
{
  "v": 1,
  "status": "ok",
  "generated_at": 1795280722.78,
  "window": {"from": 1794999901.0, "until": 1795089901.0},
  "marks": [
    {
      "id": "tmm_147bf5963cd339c7",
      "ts": 1795003801.0,
      "source": "ni_incidents",
      "kind": "incident_opened",
      "group": "disruption",
      "severity": "critical",
      "router_id": "rtr_00000000000000000000000000000001",
      "router_name": "Router 1",
      "fleet": false,
      "title_key": "ni_incidents.wan_down",
      "text": null,
      "params": {"affected": 0, "occurrences": 3, "reopen_count": 2, "children": 0},
      "ref": {"module": "network_intelligence", "type": "incident", "id": "inc-1", "version_id": null},
      "derived": false
    },
    {
      "id": "tmm_d11287620d5851c9",
      "ts": 1795003801.0,
      "source": "ni_events",
      "kind": "wan_event",
      "group": "infrastructure",
      "severity": "critical",
      "router_id": "rtr_00000000000000000000000000000001",
      "router_name": "Router 1",
      "fleet": false,
      "title_key": "ni_events.wan.down",
      "text": null,
      "params": {},
      "ref": {"module": "network_intelligence", "type": "event", "id": null, "version_id": null},
      "derived": false
    }
  ],
  "sources": [
    {"id": "core_audit", "state": "ok", "reason": null, "count": 0, "oldest": null, "truncated": false, "cut": null},
    {"id": "config_versions", "state": "ok", "reason": null, "count": 0, "oldest": null, "truncated": false, "cut": null},
    {"id": "ni_events", "state": "ok", "reason": null, "count": 1, "oldest": 1795003801.0, "truncated": false, "cut": null},
    {"id": "ni_incidents", "state": "ok", "reason": null, "count": 1, "oldest": 1795003801.0, "truncated": false, "cut": null},
    {"id": "security_timeline", "state": "ok", "reason": null, "count": 0, "oldest": null, "truncated": false, "cut": null}
  ],
  "omitted_client_marks": 1,
  "truncated": true,
  "next_until": 1795003741.0,
  "next_cursor": "1795003741000",
  "spanning": [],
  "spanning_truncated": false
}
```

(shortened from a test answer; router ID and name replaced)

### 5.1 Top level

| field | Meaning |
|---|---|
| `v` | Version of the format, today `1` |
| `status` | `ok`; `partial` if at least one requested source is `unreadable`; `off` when Time Machine is off |
| `generated_at` | Time of response (epoch seconds) |
| `window` | the checked window; at `off` both `null` |
| `marks` | the brands on this page, newest first |
| `sources` | one entry for each source requested (order as in Section 3); at `off` empty |
| `omitted_client_marks` | Number of omitted client events from all sources in the window; for non-admins always 0 (the number indicated activity in sources and groups that they do not see) |
| `truncated` | `true` if there are older brands in the window that are not on this page |
| `next_until` | `until` on the next page or `null` (Section 8; for clients before 1.51.0) |
| `next_cursor` | since 1.51.0: `cursor` of the next page or `null`; send back with the same window (Section 8) |
| `spanning` | since 1.51.0: only filled with `spans=1`, otherwise `[]`: intervals that started before `from` and extend into the window (`spans_in: true`), newest start first, maximum 200, **not** counted towards `limit`, same rights and filters as `marks` |
| `spanning_truncated` | since 1.51.0: `true` if there are more than 200 such intervals (the rest are missing) |

### 5.2 Entry in `sources`

| field | Meaning |
|---|---|
| `id` | Source ID |
| `state` | `ok`, `empty`, `off`, `unreadable` |
| `reason` | solid reason for `off` / `unreadable`, otherwise `null` (Section 6.4) |
| `count` | Trademarks of this source **on this page** |
| `oldest` | Date of the oldest mark of this source **on this page**; `null` without brands |
| `truncated` | the reading of the source has reached its reading limit |
| `cut` | only for `truncated`: `next_page` (older window entries come with `next_until`) or `unreachable` (older window entries are unreadable, section 13); otherwise `null`. Since 1.50.0, additive |
| `duplicates` | since Phase B, additive: marks from this source that were omitted as duplicates of another source (Section 17), counted **before** the rights; just a counter, no points in time |

`state`, `count` and `oldest` apply **according to rights**: A non-admin will neither know that it is
There are marks that he is not allowed to see, nor when they are lying.

### 5.3 A brand

| field | Meaning |
|---|---|
| `id` | `tmm_` + 16 hex, stable for the same source event |
| `ts` | Time, epoch seconds UTC, rounded to the millisecond |
| `source` | Source ID |
| `kind`, `group` | Species and group (Section 6) |
| `severity` | `info`, `warning`, `critical` |
| `router_id` | `rtr_…` or `null` (fleet or without router) |
| `router_name` | Router display name from HA record; `null` if the title is an IP address, contains a MAC address, is empty or longer than 64 characters |
| `fleet` | `true` for whole fleet (or multiple routers) events |
| `title_key` | `<source>.<code>`; Key for the text in the later panel |
| `text` | only for `security_timeline`: the masked text of the Security Center, otherwise `null` |
| `params` | at most 8 numbers (e.g. `changes`, `critical_count`, `repeat_count`, `channel`, `occurrences`) |
| `ref` | Reference to the source: `module`, `type`, `id`, `version_id` (e.g. `bkp_…` for versions and drift) |
| `derived` | `true`, if the point in time is inferred and not observed (phase B/C, e.g. gap after messy end, failure before start); Phase A sources always `false` |
| `code` | since Phase B, on **every** brand: fixed code of the own brand (e.g. `timeout`, `dfs`, `restart`), for Phase A sources `null` |
| `end` | End of an interval (epoch seconds) or `null` (open or no interval type) |
| `end_state` | `open`, `closed`, `unknown` (end not observed, e.g. HA restart) or `null` for point marks |
| `client` | only `tm_clients`: pseudonym `tmc_` + 16 hex, otherwise `null` |
| `client_name` | only `tm_clients`, only admins: current hostname as long as client stability knows the client, otherwise `null`; never saved |
| `peers` | `{"before": {router_id, router_name} \| null, "after": …}` for `uplink_changed` (parent router before/after) and `client_roam` (from/to), otherwise `null` |
| `spans_in` | since 1.51.0: `true` at an interval mark of the own history that started **before** `from` and extends into the window (open or with `end` ≥ `from`); `ts` is then your start in front of the window. Otherwise `false` (also for all phase A sources) |

All seven fields are **additive**, `v` remains `1`. `title_key` is own brands
`<source>.<kind>` (e.g. `tm_index.router_down`), which references the audit entry
(`core_audit.<type>`).

## 6. Species, groups, severities, conditions

### 6.1 Species and groups

| Group | Species (created in phase A) | forgiven for later |
|---|---|---|
| `infrastructure` | `router_down`, `router_up`, `lan_down`, `lan_up`, `observation_gap`, `wan_event`, `port_event`, `system_event`; Phase B: `ha_gap` | – |
| `radio` | `channel_changed`, `dfs_event`, `rf_event`; Phase B: `radio_down`, `radio_up` | – |
| `topology` | `uplink_changed`; Phase B: `router_role_changed` | – |
| `configuration` | `config_version`, `config_drift`, `config_event`; Phase B: `config_fingerprint_changed` | – |
| `disruption` | `incident_opened`, `incident_resolved`, `security_incident`, `diag_finding`, `traffic_anomaly`, `net_event` | – |
| `security` | `security_event` | – |
| `administration` | `registry_event`, `core_event`, `audit_event` | – |
| `clients` | Phase C: `client_session`, `client_roam`, `client_disconnect`, `client_flapping` | – |
| `time_machine` | Phase B: `tm_started`, `tm_disabled`, `tm_store_recovered`, `tm_forgot_client`, `tm_cleared`, `clock_shift` | `tm_exported` |

Allocation of sources:

- `core_audit`: Drift types (`configuration.drift_*`, `configuration.change_critical`,
  `configuration.change_unknown`) → `config_drift`; otherwise after prefix `wifi_rf.` → `rf_event`,
  `net_diagnostics.` → `diag_finding`, `traffic_analytics.` → `traffic_anomaly`,
  `security_center.` → `security_incident`, `config_manager.` / `configuration.` →
  `config_event`, `router.` → `registry_event`, `security.` → `security_event`, `core.` →
  `core_event`, remainder → `audit_event`.
- `config_versions`: always `config_version` (severity `info` for `ok`, otherwise `warning`).
- `ni_events`: `system.router_unreachable/_reachable` → `router_down/_up`,
  `system.lan_unreachable/_reachable` → `lan_down/_up`, `system.log_gap` → `observation_gap`,
  `lan.uplink` → `uplink_changed`, `dfs.new_channel` → `channel_changed`; otherwise by prefix
  `system.` / `wan.` / `lan.` / `dfs.` / `wifi.` → `system_event` / `wan_event` /
  `port_event` / `dfs_event` / `rf_event`, remainder → `net_event`.
- `ni_incidents`: `incident_opened` (opened and reopened), `incident_resolved`.
- `security_timeline`: Incident entries → `security_incident`, `drift` → `config_drift`,
  `traffic_indicator` → `traffic_anomaly`, remainder → `security_event`.

### 6.2 Severity Levels

`info` < `warning` < `critical`. Unbekannte Werte der Quellen werden zu `info`.

### 6.3 Zustände einer Quelle

| `state` | Bedeutung |
|---|---|
| `ok` | gelesen, mindestens eine für diesen Benutzer sichtbare Marke im Fenster, **oder** die Lesung wurde gekürzt (`truncated`; eine gekürzte Quelle ist nie `empty`) |
| `empty` | vollständig gelesen, keine für diesen Benutzer sichtbare Marke im Fenster (auch wenn dort nur Client-Ereignisse oder Marken anderer Gruppen lagen) |
| `off` | ausgeschaltet oder für diesen Benutzer nicht sichtbar (kein Fehler) |
| `unreadable` | konnte nicht gelesen werden; die übrigen Quellen werden trotzdem geliefert, `status` ist `partial` |

### 6.4 Gründe (`reason`)

| `reason` | bei | Bedeutung |
|---|---|---|
| `admin_only` | `off` | Quelle nur für Administratoren |
| `module_off` | `off` | Quellmodul ausgeschaltet |
| `not_running` | `unreadable` | Quellmodul nicht eingerichtet |
| `not_loaded` | `unreadable` | eingerichtet, Speicher noch nicht gelesen |
| `timeout` | `unreadable` | Zeitbudget von 2 s überschritten (geprüft in den Schleifen des Adapters, Abschnitt 3) |
| `error` | `unreadable` | die Lesefunktion hat einen Fehler geworfen |
| `bad_format` | `unreadable` | Antwort in unerwarteter Form |
| `clients_off` | `off` | nur `tm_clients`: der Client-Schalter ist aus (seit Phase B, additiv) |

## 7. Rechte

| | Administrator | Nicht-Admin, Panel für alle Benutzer offen | Nicht-Admin, Panel nur für Admins | nicht angemeldet |
|---|---|---|---|---|
| Route | 200 | 200 | 403 | 401 |
| `core_audit`, `config_versions` | ja | `off` / `admin_only` | – | – |
| `ni_events`, `ni_incidents`, `security_timeline` | alle Gruppen | nur `infrastructure`, `radio`, `topology`, `disruption` | – | – |
| Konfigurationsmarken (Bereich, Zahl der Änderungen, `bkp_…`) | ja | nein | – | – |
| Client-Ereignisse der Phase-A-Quellen | nur gezählt | weggelassen, `omitted_client_marks` = 0 | – | – |
| `tm_index` | alle Gruppen | nur `infrastructure`, `radio`, `topology`, `disruption` (keine Konfigurations-Fingerabdrücke, keine eigenen Marken) | – | – |
| `tm_refs`, `tm_clients`, `client_name` | ja | `off` / `admin_only` | – | – |
| Route `…/timemachine/sessions` | 200 | **403** | 403 | 401 |

„Panel für alle Benutzer“ ist die bestehende Option `topology_panel_all_users`. Reihenfolge der
Prüfungen: Anmeldung (401) → Recht (403) → Integration geladen (410) → Body (400) → Abfrage
(400) → Schalter (`off`) → Lesen.

## 8. Blättern

Die Marken sind nach `ts` absteigend und bei gleichem `ts` nach `id` sortiert.

**Mit Cursor (seit 1.51.0, empfohlen).** Jede Antwort mit weiteren Marken nennt
`next_cursor`; die nächste Seite fragt mit `cursor=<next_cursor>` und **demselben** `from` und
`until`. Der Cursor ist eine Stelle in der Sortierung: `<ms>` heißt „alles älter als diese
Millisekunde“, `<ms>:<id>` „in dieser Millisekunde nach dieser `id`, dann älter“. Damit
kommt jede Marke genau einmal, auch wenn **eine Millisekunde mehr Marken als `limit`** hält
(etwa Hunderte Client-Sitzungen, die beim Einschalten zugleich beginnen): die Seite wird
dann in der Millisekunde geteilt und der Cursor trägt die `id`. `next_cursor: null` beendet
den Lauf.

**Ohne Cursor (Clients vor 1.51.0).** Hat eine Seite mehr Marken als `limit`, endet sie vor
dem ältesten Zeitstempel, damit Marken mit **demselben Zeitstempel nie auf zwei Seiten
verteilt** werden; `next_until` ist dann der älteste Zeitstempel der Seite. Die nächste Seite
fragt mit `until=<next_until>` und demselben `from`. Hält eine einzige Millisekunde mehr
Marken als `limit`, kann `next_until` sie nicht teilen: Die Seite zeigt `limit` davon und
`truncated: true`, der Rest dieser Millisekunde ist über `next_until` nicht erreichbar (nur
über `next_cursor`).

Wurde die Lesung einer Quelle gekürzt (`truncated`), ist sie nur oberhalb ihrer **Kante**
vollständig, des ältesten gelesenen Eintrags im Fenster (weggelassene Client-Einträge
eingeschlossen). Die Seite behält dann nur Marken nach der Millisekunde der Kante, und
`next_until` ist die Millisekunde danach (`next_cursor` entsprechend `<ms>` dieser
Millisekunde danach): Die nächste Seite liest die Millisekunde der Kante ganz. Beide stehen
auch dann, wenn die Seite **keine einzige Marke** enthält (etwa weil die gelesenen Einträge nur
Client-Ereignisse waren); die Quelle ist dann nicht `empty`, sondern `ok` mit
`cut: next_page`. Bei mehreren gekürzten Quellen gilt die jüngste Kante. Ist die Millisekunde
der Kante die letzte des Fensters, behält die Seite sie, und was davon nicht gelesen wurde,
fehlt (`truncated: true`).

Liegt `next_until` am oder vor `from`, ist es `null`.

**Intervalle, die ins Fenster reichen (`spans`, 1.51.0).** Eine Intervall-Marke von
`tm_index` oder `tm_clients`, die vor `from` begann und offen ist oder mit `end` ≥ `from`
endet, gehört zum Fenster (Überlappung), steht aber **nie** in `marks`:

- Nur mit `spans=1` kommt sie, im eigenen Feld `spanning` (mit `spans_in: true`), neuester
  Anfang zuerst, höchstens 200 (`spanning_truncated`), nicht auf `limit` angerechnet, mit
  denselben Rechten und Filtern (`router_id`, `kind`, `min_severity`) wie `marks`.
- Ohne `spans` (oder `spans=0`) ist `spanning` immer `[]`. Ein Client fragt `spans=1` auf der
  ersten Seite (und beim Aktualisieren) und blättert danach ohne `spans`: so kommt jede genau
  einmal, gleich auf der ersten Seite, egal wie viele Marken das Fenster hält.
- Ein Client vor 1.51.0 schickt kein `spans` und sieht sie nicht mehr (bis 1.51.0-Entwicklung
  standen sie auf der letzten Seite); `v` bleibt 1.

Tests: `tests/test_tm_overlap_v1510.py`,
`test_s4_an_old_open_outage_comes_with_spans_on_the_first_page`,
`test_s3_250_resumed_sessions_of_one_start_page_without_loss` (beide in
`tests/test_tm_review_v1510.py`).

## 9. Fehler

Fehler haben die Form `{"message", "code", "details": {"field", "reason"}}` und
`Cache-Control: no-store`. Eingaben werden nie zurückgegeben.

| Status | `code` | wann |
|---|---|---|
| 400 | `invalid_request` | unbekannter oder doppelter Schlüssel, zu langer Wert, falsches Format, leeres oder zu großes Fenster, Body vorhanden; `details` nennt Feld und Grund (`unknown_key`, `repeated`, `too_long`, `invalid`, `out_of_range`, `unknown`, `empty`, `too_large`) |
| 401 | – | nicht angemeldet (HA) |
| 403 | `authorization_denied` | kein Admin und Panel nicht für alle offen |
| 410 | `integration_not_loaded` | Integration entladen |
| 413 | `body_too_large` | ein Body über 4 KiB (ein `GET` hat keinen Body; Prüfung des gemeinsamen Body-Lesers) |
| 500 | `internal` | unerwarteter Fehler; im Log steht nur der Fehlertyp |

## 10. Datenschutz

- In Antworten, Logs und Diagnosedaten stehen **keine MAC-Adressen, IP-Adressen, Hostnamen,
  SSIDs oder WLAN-Netdev-Namen**. Router erscheinen als `router_id` und Anzeigename.
- Texte (`text`) kommen nur aus der maskierten Sicht des Security Center und laufen zusätzlich
  durch die Maskierung des Core.
- Die Time Machine holt sich **keinen** Modulschlüssel eines anderen Moduls und verknüpft keine
  `cli_`-Pseudonyme verschiedener Module. Seit Phase C holt sie nur ihren **eigenen**
  Schlüssel (`time_machine` / `pseudonym`), und nur bei eingeschaltetem Client-Schalter oder
  für die Aktion „Client vergessen“; ihr Pseudonym `tmc_…` ist mit keinem anderen Modul
  verknüpfbar.
- Der eigene Speicher (Abschnitt 15) und die Antworten enthalten Clients nur als Pseudonym;
  Hostnamen werden nie gespeichert (Abschnitt 16.3). Test `test_store_holds_pseudonyms_only`
  und `test_real_file_has_no_identifiers_and_the_measured_size` (echte Datei).
- Alle Antworten haben `Cache-Control: no-store`.

## 11. Diagnosedaten

Der Diagnose-Download jedes Routers enthält den Block `time_machine`:

- aus: `{"enabled": false}`; keine Quelle wird gelesen.
- an: `enabled`, `entry_enabled` (Option dieses Eintrags), `api_version`, `window_s` (86400),
  `limits` (Standard- und Höchstfenster, Standard- und Höchstlimit, Zeitbudget; die
  wirkungslose Grenze „Marken einer Quelle je Seite“ ist seit Phase B entfernt), `sources` (je Quelle `state`, `reason`, `count`, `truncated`,
  `omitted_client_marks` der letzten 24 h, gelesen wie ein Admin; die Marken selbst werden
  verworfen) und `counters` (Zahl der Anfragen, `unreadable` je Quelle, Dauer und Markenzahl
  der letzten Anfrage; nur im Arbeitsspeicher).
- Ein Fehler im Block lässt den Download nie scheitern: `{"loaded": false, "error": true}`.
- Seit Phase B zusätzlich: `clients_enabled` (Client-Schalter der Flotte),
  `entry_clients_enabled` (Option dieses Eintrags), in `limits` `retention_s` (1209600),
  `max_marks` (15000), `quotas` und `client_day_cap` (200; `source_mark_cap` entfällt), in
  `sources` auch die drei neuen Quellen, und `index`: die Zähler des eigenen Verlaufs (Marken
  je Kontingent, offene Intervalle, Zahl der Clients, verdrängte, gekürzte, gedeckelte,
  vergessene, gelöschte und kaputte Marken; Bytes der letzten Datei, Grenze, Abdeckung,
  Checkpoints, Schreibzähler; Zähler des Client-Rekorders). Nur Zahlen, keine IDs, keine
  Pseudonyme.

## 12. Leistung

Gemessen mit gefüllten Quellen (Audit 1000 Einträge – Messung vor 1.53.0, der allgemeine Ring fasst seitdem 1100, 36 Versionen, Security-Center-Zeitleiste
2000 Einträge, Network Intelligence 200 WAN-Wechsel und 150 Client-Ereignisse), Fenster
13 Tage, `limit=500`, jede Quelle ganz gelesen: **51–78 ms** über HTTP, davon **47–74 ms** Lesen
und Zusammenführen (drei Läufe); Antwort **209 KB** mit 498 Marken. Der Test verlangt
großzügig unter 2 s. Gemessen mit Mocks auf der Entwicklungs-VM (Python 3.13), nicht auf einer
HA-Instanz.

Mit vollem eigenem Verlauf (1.51.0, Review K6; 3000 Kanalwechsel, 2000 Verweise, 10000
Client-Sitzungen, sechs Router, Admin, alle drei eigenen Quellen ganz gelesen, je 7 Läufe,
Median): **48 ms** gesamt für eine Zeitleisten-Seite (`limit` 200 oder 500); die längste
Strecke ohne Rückgabe an die Ereignisschleife sank von **28 ms** auf **5 ms**, weil eine
Quelle des eigenen Verlaufs nach je 1000 Marken (`INDEX_YIELD_EVERY`) abgibt
(`test_k6_a_full_client_quota_yields_to_the_event_loop`). Einzelne Läufe erreichen 60 ms in
einem Stück (Speicherbereinigung oder das Sortieren aller Marken in `merge`). Sitzungen
(`limit` 500): Median **3–5 ms**. Nicht umgesetzt: nur die Seite in Wörterbücher wandeln. Das
Entfernen der Doppel, die Rechte, die Filter und der Zustand jeder Quelle (`ok`/`empty` nach
den Rechten) brauchen alle Marken des Fensters; eine vorzeitig abgeschnittene eigene Quelle
würde in jeder Antwort als gekürzt (`cut: next_page`) erscheinen und das Blättern ändern.

## 13. Bekannte Grenzen und was nicht geprüft ist

- Wenn die letzte Millisekunde eines Fensters mehr Einträge einer Quelle hält, als sie in
  einer Lesung liefert, fehlt der Rest (Abschnitt 8); mit den heutigen Lesegrenzen nur bei
  den Konfigurationsversionen denkbar. (Mehr Marken in einer Millisekunde als `limit` gehen
  seit 1.51.0 über `next_cursor` nicht mehr verloren.)
- **Konfigurationsversionen** werden höchstens 500 je Anfrage gelesen, und
  `async_list_backups` kennt kein `until`: Liegen mehr als 500 Versionen zwischen `from` und
  jetzt, sind die älteren im Fenster nicht erreichbar; die Quelle meldet dann
  `truncated: true` mit `cut: unreachable` und ist nie `empty`.
- `truncated` einer Quelle gilt vor den Rechten. Bei den Quellen, die Nicht-Admins sehen, liegt
  die Lesegrenze über der Kapazität des Speichers; das Feld ist für sie daher immer `false`.
- Was die Module nicht behalten, fehlt auch in der Time Machine: Der Ring `general` des
  Audit-Logs hat seit 1.50.0 feste Anteile (Core 400, je Modul 100), verdrängt aber weiterhin
  den ältesten Eintrag eines Besitzers über seinem Anteil (`general_evicted`). Ausfälle und
  Kanalwechsel vor einem HA-Neustart fehlt in Phase A; Phase B hält sie im eigenen Verlauf
  (ab dem Einschalten, nicht rückwirkend).
- Modulschlüssel des Enterprise Core werden nur nach Namen vergeben.
- Drift-Einträge des Audit-Logs tragen keinen Bereich; Bereich und Diff zeigt der
  Configuration Manager.
- Die synchronen Lesefunktionen der Quellmodule werden vom Zeitbudget nicht unterbrochen
  (Abschnitt 3).
- Grenzen der Phasen B/C: Abschnitt 15.7 und 16.6.
- Nicht auf echten Routern und nicht in einer laufenden HA-Instanz geprüft; alle Aussagen
  stammen aus Tests mit Mocks. Den Tab hat die Prüfung vor dem Merge headless in Firefox mit
  der Testantwort angesehen; die danach geänderten Stile (Abschnitt 14: gesperrte Chips,
  Karten ab 860 px, Quellspalte, mittige Chips) sind nur durch Tests geprüft. Den Tab von
  1.51.0 (Abschnitt 14.3) hat die Prüfung vor dem Merge headless in Firefox bei 360, 768 und
  1280 px angesehen; die daraus folgenden Korrekturen (Abschnitt 14.3, „Nach der
  Browser-Prüfung“) sind durch node-Tests geprüft.

## 14. Tab „Zeitreise“

Enterprise-Tab nach Traffic Analytics (`order` 60), Code in
`frontend/topology/src/enterprise/timemachine/`. Er liest nur die Route aus Abschnitt 4 und
fügt der Antwort nichts hinzu; Phase A verlinkt `ref` nicht, es gibt keinen Export und keinen
„Zustand zum Zeitpunkt“.

- **Kopf:** Überschrift, „Aktualisieren“, Einleitung und „Stand TT.MM.JJ, HH:MM“ aus
  `generated_at` in Ortszeit.
- **Filter** (umbrechend): Zeitfenster 1 Stunde / 24 Stunden (Standard) / 7 Tage / 14 Tage;
  Quellen (alle an; eine Quelle mit `off`/`admin_only` ist ausgegraut, „nur für
  Administratoren“, nicht wählbar und wird trotzdem angefragt, damit ihr Zustand sichtbar
  bleibt); Schwere Alle / ab Warnung / nur kritisch; Router („Alle Router“ und die Router der
  geladenen Marken). Diese vier lösen eine neue Anfrage mit `from` und `until` aus; Antworten
  zu alten Filtern werden verworfen. Die Art-Chips filtern nur die geladenen Marken
  („x von y Marken“).
- **Quellen:** je Quelle ein Pill in Worten („12 Marken“, „leer“, „aus · Grund“, „Quelle nicht
  lesbar · Grund“, Zusatz „gekürzt“ bzw. bei `cut: unreachable` „gekürzt, Älteres nicht
  abrufbar“), nie grün. Eine gekürzte Quelle ohne Marke auf der Seite zeigt „0 Marken ·
  gekürzt“, nie „leer“. Bei `partial` steht darüber „Mindestens eine
  Quelle war nicht lesbar; die Zeitleiste ist unvollständig.“
- **Hinweis** bei `omitted_client_marks` > 0 (the tab does not check the role itself; it exits
  refers to the server sending non-admins 0): “N client-related events are hidden.
  Client histories can be turned on in the options.” (the second sentence since 1.51.0 only,
  if `tm_clients` reports `clients_off`; The sentence “… in a later version” does not exist
  more).
- **Timeline:** newest first, by calendar day in local time (Today, Yesterday, “Weekday,
  DD.MM.YYYY"), per brand time (UTC-ISO in `title`), severity as a point and word (info never in
  warning color), type, title, key figures (only known keys), router (“all routers”)
  `fleet`) and source; “derived” at `derived`. Duplicate `id` will be removed. “Elderly
  load” asks with `until=next_until` (since 1.51.0 with `cursor=<next_cursor>`, section
  14.3); `truncated` without `next_until` shows “Other brands in
  Time slots have been shortened; Choose a narrower time window or filter.” A page without brands,
  but with `next_until` (the section only holds hidden client entries), shows “In
  This section only contains hidden entries. Older people invite to continue
  to go back.” and “Load older ones”, never “No brands in the selected time slot.”
- **States:** off (“Time travel is switched off.” with the path to the switch, without filter
  and list); loads (quiet hint, the old list remains); 401/403 “No authorization for the
  Time travel.”; 410 “The integration has been discharged.”; 5xx and network “The timeline could
  cannot be loaded.” with “Try again”; 400 "Invalid filter combination." with that
  field names, never with input; empty “No tokens in the selected time window.”
- **Retrieval:** only when the tab and page are visible, automatically at most every 60 s and
  only the first page; new brands come forward, loaded older pages remain, even if the
  Update responds while Load Older is in progress. The new first page is not enough
  up to the loaded list (more new brands than one page), the list starts over and one
  current older page is discarded; there is never a gap in the middle. Is that
  Time Machine off, only when opening and “Update”.
- **Narrow Width:** if the list is 860 px wide or less, each mark becomes a card
  (Container Query): Time, Severity, Type / Title / Key Figures / Router, Source. The source column
  The row view is 11em wide so that “Network Events” does not wrap. None
  side scrolling up to 360 px; Chips and buttons under 600 px 40 px high as in the others
  Tabs, chip text there in the middle.
- **Locked Chips:** dashed border, text in `--text-muted` (50% white in tab) without
  Opacity attenuation, “administrators only” addition in `--text-secondary`; on the
  Chip background `#0c1225` 5.29:1 or 6.17:1 (`tmLayout.test.mjs`).

### 14.1 Title and fallback

`tmTexts.ts` has a German title for every `title_key` that the backend can generate
(259 keys in 1.50.0, plus 32 for `tm_index.*` and `tm_clients.*` in 1.51.0, of which 12
Variants `<title_key>.<code>`, which the tab looks up first in its own sources).
`tests/test_tm_panel_texts_v1510.py` collects the types, codes and key figures
`tm_engine.py`, `tm_clients.py` and `tm_marks.py` and fails if a title or text
is missing or a variant calls a code that the backend never writes. `tests/test_tm_panel_texts_v1500.py` collects the keys from the
Source module constants and fails if one is missing. In case of incidents the tab sets
“Incident opened:” or “Incident resolved:” in front of it because `title_key` doesn’t carry that.

Fallback if a key is missing (such as a new type of a later version or a code
which the test does not collect): the server `text` (MAC and IP masked), otherwise “Code
<title_key>", otherwise "Code unknown". Not collected by test (NOT_COVERED in test):
Audit types from modules that do not yet exist or from a newer saved version;
NI types of a newer log parser or events of an older version; Incident Types
an older saved version (rule now removed); species added later
of the Security Center. They fall back on this rule.

### 14.2 Test data

`tmFixture.json` is a real answer of the route (admin, two pages, empty, `partial`,
Non-Admin, from, 400), written by `tests/test_tm_panel_fixture_v1500.py` with invented
values; the test rewrites them and compares (`TM_WRITE_FIXTURE=1` writes the file).
`tmFixtureClients.json` (1.51.0, `tests/test_tm_panel_fixture_v1510.py`) holds the answers
of phases B/C from **a** world with three routers: timeline (one open failure and one
open session from in front of the window, a change from router 1 to router 2, a failure with
end), first page with `limit`, non-admin, `clients_off`, and the sessions answers (`ok`,
two pages, one client, empty, `unavailable`, `clients_off`, `off`, 403, 400). The test checks
that no MAC, IP, model hostname and secret are included in a response.

### 14.3 New in tab in 1.51.0

- **Sources:** Chips and Pills “Own History” (`tm_index`), “References” (`tm_refs`),
  “Client Histories” (`tm_clients`); the last two blocked for non-admins. Pill at
  `clients_off` “Client histories: off · turn on in the options”; at `duplicates` > 0 the
  Addition “· n double” with the tooltip “n double hidden”. About the pills “sources”, after
  “Load older” “Sources (latest page)” (the pills count the first page).
- **Intervals:** second line “Duration 4 min 12 s” (`closed`), “since 2:03 p.m., still open”
  (`open`; another day with date), “end unknown” (`unknown`).
- **Block “Running since before time window”:** The first page (also any update and
  every new beginning) asks with `spans=1`; the block shows exactly the field `spanning` of this one
  Answer (`marks` never contains such intervals). First line date and time of start,
  second line the previous duration: “still open, so far 2 days 3 hours.” (`open`, calculated until
  now), “Duration…” (`closed`), “End unknown” (`unknown`). At `spanning_truncated` it says
  below it "More have been running since before the time window; choose a narrower time window or filter."
  The block stops when older pages are reloaded and is only replaced by a new one
  Page replaced; Changing the filter empties it. Block and list are in one
  Size container `.tm-timeline` (`tmlist`); the block is already under 920 px wide
  Maps (the list under 860 px) because its time column is 4.5em wider: last
  Row tipping point is its title column 284.75 px, that of the list 281 px. The counters (“n of m brands”) count it, too
  Source pills do not (they come from the server and count `marks`).
- **Browse with Cursor** (Timeline and Sessions): “Load Older” sends the same thing
  Windows and the same filters as the first page plus `cursor=<next_cursor>` (without
  `spans`) until `next_cursor` is `null`; `until=next_until` is no longer used. The
  Cursor belongs to the query it came with (`cursorQuery` in state). A rejected one
  Cursor (400, field `cursor`, reason `out_of_range` or `invalid`) appears as “The location
  There is no longer enough time to continue browsing. Please “Update”.” or
  “Invalid point to continue browsing...” without “Try again”; is also “load older”.
  then hidden (`cursorRefused`) until a new first page (Refresh or the
  60 s polling) the list starts over again, without the message “The list starts over” (the same cursor
  would be rejected again).
- **Connection after an update** (`reaches` to `tmLogic.ts`): A new first page
  is only placed in front of the loaded older pages if their end is the loaded list
  achieved. Your `next_cursor` must reach up to the `until` of the first page on which
  the list was built (exclusive, in ms): a cursor `<ms>` follows if
  `ms` ≤ this `until`, a cursor `<ms>:<id>` only if `ms` < `until` (sonst fehlen
  Marken derselben Millisekunde dazwischen). Kein `next_cursor` (die Seite ist vollständig)
  schließt immer an. Sonst beginnt die Liste neu (Hinweis unten), nie mit stiller Lücke.
  Beim Anschluss gelten Fenster und Cursor der älteren Seiten weiter; Marken, die vor dem
  neuen `from` liegen, fallen weg. Veraltete Antworten (älteres `seq`, andere Filter-Generation)
  werden verworfen.
- **Clients:** „Client <client_name>" with the name of the server, otherwise "Client ·a1ce4d" (the
  last six characters of the pseudonym); never a MAC. The `title` attribute of the short form
  bears the full pseudonym `tmc_…` and only that (for `time_machine_forget_client` with
  `client`). Change “from router 1 to router 2”
  from `peers`. Art chip “Clients”.
- **Restart:** the list starts over because an update will load the older pages
  not reached, it says "Many new entries: The list starts over. Older ones again if necessary
  load.” with “Hide” until the user closes it.
- **Client Sessions view** (admins only: `hass.user.is_admin`; non-admins see this
  Switch not, the route answers you 403): Switch "Timeline | Client Sessions"
  at the top of the tab, status in the tab (no URL change; both lists remain when switching
  received). Time slot chips, router selection and “client” (“All clients” and the clients
  of invited sessions). List descending by start, grouped by days; per line
  Start, “Duration ...” / “still connected” / “End unknown”, client, router, band (“2.4 GHz”,),
  ‘5 GHz’, ‘6 GHz’; column 8.5em, in the row without transition, ‘band unknown’ needs to be used
  102.9 px of 106.25 px; in cards again with a turn-over, "n" change at
  `params.roam` > 0. Long router names in the line maximum two lines
  (`-webkit-line-clamp: 2`Full name of the `title`), in cards all. Less than 700 px
  Container width maps. ‘Older loading’ means: `cursor`/`next_cursor`; `truncated` Without
  `next_cursor` shows the reduction indication.
  Conditions: `off` (box like the timeline), `clients_off` (“client histories”) are
  turned off.", the way into the options and "Save pseudonyms, no
  MAC addresses, IP addresses or hostnames. Completed sessions are completed after 14 days
  deleted. — “completed” because open intervals are not shortened, section
  15.7), `unavailable` (“Client sessions are not yet available”) and the reason:
  `not_running` “The record is not running right now.” `not_loaded` ‘The saved
  Course is still loaded., otherwise "reason unknown."; a test keeps the reasons for the route
  and `UNAVAILABLE_TEXT` the same,
  empty, 403 “No permission for client sessions (administrators only),”, 410, 5xx with
  “Try again,” 400 with the field name. “Record is running” / “Record paused...”
  Of `recording`.
- **Retrieve:** only the visible view loads and asks for, at most every 60 s, at
  `off`/`clients_off` of the sessions not automatically; outdated answers are
  Then the list of the people who are not the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones who are the ones.
  Timeline.
- **Not in the tab:** no buttons for "Forget client" or "Delete history", no "State"
  At the time, no export, no jumps to other tabs.
- **After the browser check** (before the merge of 1.51.0): The switch was in the
  Column Flex `.cfg` and inherited from `.tm-chips` `flex: 1 1 260px`So it was 260 px high.
  `.tm-chips.tm-views { flex: 0 0 auto; }` fixes that. Second check: The block before the
  The window was next to the container `tmlist` and kept its six-column grid at 360 px
  (title column 0 px); now in the common container (top). Focus frame only in the tab
  (`.tm …:focus-visible`, `#60a5fa`, 7,32:1 on `#0c1225`; before `--border-focus` 2,16:1);
  The other tabs remain unchanged.
- Tests: `tmSessions.test.mjs` (logic), `tmLogic.test.mjs` (cursor, connection),
  `tmRender.test.mjs` (Representation from) `tmFixtureClients.json`And a little cascade over
  the loaded style sheets that are effective for each element in a column flex
  `flex-basis` checks and for each rule in `@container <name>` that its elements have a
  have ancestors with this container name), `tmLayout.test.mjs` (grid, maps, band column, focus contrast,
  line limit).

## 15. Phase B: own course

Code: `tm_marks.py` (model, quotas, packed line; without HA), `tm_store.py` (HA store),
`tm_engine.py` (Signals, Lifecycle, Actions). It only runs while the Time Machine is on
and at least one router is loaded; **one** instance for the entire fleet.

### 15.1 Storage

Store `openwrt_router.time_machine`, version 1.1, via `core_store.create_store` (private
file, atomic write, migration function). Contents:

| Key | Content |
|---|---|
| `saved_at` | Time of writing |
| `stop` | why this writing stopped: `stop` (HA shuts down), `disabled` (power off), `unloaded` (last router unloaded) or `null` (running) |
| `routers` | Table of `router_id`s; the brands refer to it via index |
| `marks` | one line per mark, 13 fields separated with `\|`: number, time (ms), type, router, severity, code, end (ms), end state, client pseudonym (16 hex), numbers, reference (`audit/<id>`), peers, derived |
| `next_seq` | next brand number (stable `tmm_` IDs) |
| `coverage` | Periods in which the history ran (maximum 64); Basis for Section 17 |
| `checkpoints` | Daily (maximum 31) and start checkpoints (maximum 16): per router only `u`, fingerprint hash, parent router |
| `state` | per router last fingerprint hash (16 hex), radio (`5g0=36/80`), parent router, role for a change to be detected during a reboot |

The counters (section 11) are **not** in the file; they count from the start of the process.

Each field in a line is checked against a pattern when it is read; a broken line becomes
skipped and counted, never the whole file (`test_bad_rows_are_skipped_not_the_file`).
An unreadable, foreign or **newer** file remains as `.bak` (or HAs `.corrupt.<Zeit>`)
lie, the course starts empty
with the brand `tm_store_recovered` and the audit entry `time_machine.store_recovered`
(`test_broken_store_starts_empty_with_a_copy_and_a_mark`,
`test_newer_store_version_is_kept_as_bak`).

**Write:** never in the event path. A change represents **a** delayed write
300 s (`async_delay_save`, further changes depend on this,
`test_writes_are_delayed_and_bundled`); without change a sign of life every 900 s
(`test_heartbeat_write_every_15_minutes_without_changes`) so that `saved_at` after a crash
is only about 15 minutes (plus the 300 s delay) from the end. Immediately (without delay)
is written after “forget client”, “clear history”, client switch off and on
HA stop; when switching off and after the last router directly. Packing the lines is
cached: only a changed brand is repackaged.

### 15.2 Upper Limits

| border | Value | behavior |
|---|---|---|
| Storage | 14 days | a **closed** mark is no longer valid if its end (or point in time) is older; stay open (`test_retention_drops_closed_marks_after_14_days`) |
| Infrastructure quota | 3000 | Groups `infrastructure`, `radio`, `topology`, `time_machine` |
| Quota References | 2000 | Groups `configuration`, `disruption`, `security`, `administration` (also `config_fingerprint_changed`) |
| Quota Clients | 10000 | Group `clients` |
| total | 15000 | Sum; one contingent **never** displaces another, within a contingent the oldest **closed** mark falls first (counter `evicted_<kontingent>`; `test_quotas_never_evict_each_other_and_count`). Open intervals (current failure, ongoing session) only fall when there is nothing else in the quota, then the oldest first (counter `evicted_open`); their later end still books an honest brand (`router_up` without `duration_s`), the condition of the owners remains clean (1.51.0, Review S2; `test_s2_*` in `tests/test_tm_review_v1510.py`) |
| per client and UTC day | 200 new brands | above that counts a mark `client_flapping` (number `suppressed`, end = last suppressed time; `test_one_client_storm_is_folded_per_day`, via the real path `test_a_flapping_client_never_fills_the_store`) |
| File | 2,500,000 bytes | exact length per line; Above that, **in one pass**, it is cut to 5% below the limit, first oldest client, then referral, then infrastructure brands, in each group open intervals last; it stays above it, it is not written and the last good file remains (`save_over_size`; `test_size_limit_trims_clients_first_in_one_pass`) |

Measured: a full memory with 15000 marks (3000 channel changes with six numbers, 2000
references, 10000 sessions) is **1 626 305 bytes** in size (`test_a_full_store_stays_under_the_limit`,
FakeDisks with HA's own JSON serialization, indented as HA writes).

### 15.3 Signals

Everything comes from data that is already there: no additional router call
(`test_two_polls_make_the_same_router_calls_with_everything_on`: the call list of two polls
with Time Machine, client switches, client stability and network intelligence
everything).

| Type | Source | Rule |
|---|---|---|
| `router_down` / `router_up` | `FleetOutageTracker` (Listener) | Interval from the start of the failure of the tracker as soon as it reports the failure (code = error type, e.g. `timeout`); `router_up` with `duration_s`. An open observation gap of the same router is replaced |
| `lan_down` / `lan_up` | `FleetOutageTracker` | whole fleet not reachable: an interval ()`fleet`), `critical` |
| `observation_gap` | Coordinator-Listener | Poll failed, but (yet) no reported failure: open interval `poll_failed`And then it is rejected under 120 s.`test_observation_gaps_short_ones_are_dropped`); `unloaded`If all routers were discharged for more than 600 seconds
| `ha_gap` | Start | HA was out: from `saved_at` until take-off; `restart` (`info`) after a clean stop, `unclean` (`warning`, `derived`) after the crash |
| `channel_changed` | `ap_interfaces` the coordinator data | per radio module (`{band}{nr}`) Channel or width different than before; numbers `band`, `channel_from/to`, `width_from/to`, `dfs`; `warning` with code `dfs`, if `dfs.last_event` The data fits the new channel |
| `radio_down` / `radio_up` | same data | radio module no longer reported in two polls in succession; start = first missing poll |
| `config_fingerprint_changed` | `config_snapshot.fingerprint_from_coordinator` | Hash (16 hex) two polls the same and different from the previous one; only with previous value |
| `uplink_changed`, `router_role_changed` | Topology of Network Intelligence (read only) | Parent router or The role of gateway/node is two polls alike and different; noted (not seen) edges do not count; `peers` before/after.
| References ()`tm_refs`) | Audit log of the Enterprise Core (Subscription) | each published entry of the types `config_drift`, `config_event`, `rf_event`, `diag_finding`, `traffic_anomaly`, `security_incident`, which does not affect a client: reference with audit ID, code = audit type, numbers as in the audit adapter |
| `clock_shift` | clock | wall clock jumps between two tests (poll or measure) by more than 300 s compared to the monotonous clock (pitch)`shift_s`, backwards with `lead_s`), or at the start `saved_at` more than 300 s in the future; then **no** `ha_gap` (`test_clock_backwards_and_jumps_are_marked_not_gaps`) |
| `tm_started` / `tm_disabled` | Switches | `first_start`, `switched_on` (within) `off_s`), `switched_off` |

Suppressed (debouncing): fingerprint, uplink and roll need two equal polls;
`radio_down` two missing; a poll without radio modules is ignored for channel and radio.
Bar every 300 s: storage, checkpoint at local midnight, signs of life.

### 15.4 Robustness

| Case | Behavior | Test |
|---|---|---|
| HA restart | open intervals end at `saved_at` with `end_state: unknown`, `ha_gap` from `saved_at` until the start. `test_restart_closes_open_intervals_and_marks_the_ha_gap` |
| crash | as above, `ha_gap` `unclean`, `derived` | `test_crash_leaves_an_unclean_derived_gap` |
| Router reported after launch as failed | new `router_down` from take-off, `derived` (no overlapping double) | in the restart test |
| clock backwards | `clock_shift`No invented gap. `test_clock_backwards_and_jumps_are_marked_not_gaps` |
| Router removed / disabled | its open intervals end `unknown` | `test_removed_router_ends_its_intervals_as_unknown` |
| out and back on | `tm_disabled`Open intervals `unknown`, when switched on `tm_started switched_on` | `test_switched_off_and_on_again` |
| broken / newer file, broken line | Section 15.1 | named there |
| Listener, clock, HA stop listener | exist only as long as the Time Machine is running | `test_ha_stop_listener_and_tick_exist_only_while_on` |

### 15.5 Checkpoints

Daily at local midnight and a checkpoint at each start
`<ts>|day|<rtr>:u=1,fp=<16 hex>,p=<rtr>;…` (or, respectively, the rows) `|start|`: only codes and hashes
(`test_daily_checkpoint_carries_codes_only`). Phase B does not read them; they are for the
later “state at time” is provided.

### 15.6 Turn off

Time Machine: Open Intervals End `unknown`, trade mark `tm_disabled`***all client brands
deleted**, a last letter with `stop: disabled`All listeners off. The
Infrastructure marks remain in the file and are displayed on the next turn-on after the
Storage cut back.

What exactly is deleted (1.51.0, regardless of the “client history” button): any brand with
a client pseudonym (`client_session`, `client_roam`, `client_disconnect`,
`client_flapping`) as well as the daily counters and flutter counters of the clients in the memory. When:
Immediately when saving the Options dialog, without reloading. Then he writes,
`async_stop` the file immediately; does not run (such as no router loaded), reads
`async_purge_clients` file once and writes it only if client brands were in it.
It remains: failures, gaps, changes, references, `tm_forgot_client`/`tm_cleared` (excl. of cigarettes)
Client), checkpoints and coverage. The options dialogue says that (de/en). Tests:
`test_switching_off_deletes_the_clients_and_keeps_the_infrastructure`,
`test_switching_off_without_a_running_engine_deletes_the_clients`,
`test_nothing_is_trimmed_while_the_time_machine_is_off` in `tests/test_tm_overlap_v1510.py`.

**Old copies (1.51.0, Review K4, K-b).** Only for the four client deletions
(client switch off, Time Machine off — with running history or over)
`async_purge_clients` —, “Forget client”, “Delete history” deletes the Time Machine also
the copies: `<datei>.bak` and `<datei>.corrupt.*` their file (in the executor; counter)
`copies_removed`) so that no old copy keeps the deleted clients. Such a copy
is lost for restoration afterwards. Tests:
`test_k4_purge_deletes_the_old_copies_of_a_real_file` (real file on HAs Store),
`test_k4_every_client_delete_removes_the_copies`.

**Router removed (1.51.0, Review K4).** `async_remove_entry` there are `router_id` Depth
remote routers (from the Enterprise Core) `tm_engine.async_remove_router`: All brands
of this router (also as a peer of a roaming) and its `state` They will be deleted as in the
Network Intelligence. If no history runs, the file is read once and only written,
If something changes. The copies shall: `.bak`/`.corrupt.*` remain in the **********************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************
Router identifiers are not personal data, and the copy of an unreadable or newer file
(for example, after a downgrade) keeps the history of all other routers for a restore.
In such old copies, marks of a remote router can therefore remain. Tests:
`test_k4_removing_a_router_removes_its_marks`,
`test_kb_removing_a_router_keeps_the_copy_of_a_newer_file` (real file),
`test_k4_async_remove_entry_hands_the_router_to_the_time_machine`.

### 15.7 Limits (Phase B)

- intervals that precede `from` Starting and reaching into the window, just come with `spans=1` in
  Field `spanning` (Section 8), maximum 200; above this, the remainder is missing
  (`spanning_truncated: true`).
- Open intervals are not shortened after 14 days.
- **As long as the Time Machine is off, nothing will be shortened** (known limit, wanted): It
  There is no clock that reads the file. The infrastructure brands will remain until the Time Machine
  is switched on again (then immediately shortened to 14 days) or "Delete history" runs.
  Client brands will no longer exist (section 15.6).
Uplink and role only as long as Network Intelligence is running; without radio data in
  `ap_interfaces` no channel change; if all radio modules are off (empty poll), no
  `radio_down`.
- Not retroactive: What happened before being powered on is only in the Phase-A sources.
- After a crash, the beginning of the HA gap is only accurate to about 15-20 min ()`derived`;
  Signs of life every 15 min plus 300 s write delay.
- **HA ran, but no router was loaded** (all unreachable at launch, Review K10): The
  HA gap ends when the integration is set up in this HA run ()`async_setup`), the rest
  Until the start of the course, a `observation_gap` with code `unloaded`if at least:
  600 s (including an HA gap remains until the start). A LAN failure during this time
  is not detected: Without a loaded router, there is no failure detector. Will the
  Integration installed only after the HA start, the time before also counts as
  HA gap. Tests: `test_k10_*` in `tests/test_tm_review_v1510.py`.

## 16. Phase C: Client Sessions

Code: `tm_clients.py`. Watch the transitions of **client stability**
(`ClientStability.add_transition_listener`, new in `client_engine.py`; the bookings of the
Client Stability Stay Same, Test `test_client_stability_books_the_same_with_a_listener`);
No own call.

### 16.1 Switches

`time_machine_clients` in the options of each router, standard **off**, a switch for the
Whole fleet (such as) `time_machine_enabled` written to all entries, as soon as an entry
`true` has It only works as long as the Time Machine is on and the client stability is running.
Without it, **nothing** is stored client-related. **Turn off deletes all client brands**
from memory and file, immediately written ()`test_client_switch_off_deletes_the_client_history`);
If the Time Machine is already off, the dialog reads the file once and only writes it if
Client marks were in it ()`test_time_machine_off_deletes_clients_and_purge_when_already_off`).
Since 1.51.0, **Turning off the Time Machine** also deletes all client brands, even if
This switch remains on (section 15.6).

### 16.2 Brands

| Art | When | Fields |
|---|---|---|
| `client_session` | Client connected (START), after roaming (MOVE) or when attaching for an already connected client ()`resumed: 1`, `derived`) | interval; `band` (2.4/5/6), `roam`, `resumed`, `gaps`, `blips`; end `closed` if separation is observed, otherwise `unknown` |
| `client_roam` | Change of router | `peers` From/to, code `roam` |
| `client_disconnect` | Separation (END) | Code = Separation class of client stability, `timed` |
| `client_flapping` | over 200 brands of a client a day | `suppressed`, `cap` |

If a router is temporarily unavailable, it does not provide a client list; the client stability
Then, he will find a gap.`gaps` + 1) and **no separation**
(`test_unreachable_router_invents_no_disconnect`). HA restart in the middle of a session: the
Session ends at `saved_at` with `unknown`At the start, a new one begins with `resumed`
(`test_restart_mid_session_ends_unknown_and_resumes`). One `resumed`-Session begins since
1.51.0 at the beginning of the session, which the client stability knows if it is in the duration of the session
Then the scriptures are turned on, and then the scriptures are turned on.
(`test_s3_resumed_sessions_keep_the_start_client_stability_knows`). Before, all began
at the same time (Review S3). Roaming across routers:
`test_session_roam_and_disconnect_across_routers`.

### 16.3 Pseudonym and name

`client` is: `tmc_` + 16 hex, HMAC the MAC with the own module key of the Time Machine;
Only the 16 hex is stored. `client_name` The server reads from the
Client stability, only for admins and only as long as it knows the client; it is never stored.
For this, the process in memory holds pseudonym → MAC, limited (Review K9): each client
with open session plus the 512 last seen others ()`MACS_RECENT_MAX`); for older
is: `client_name` `null`Until they have a transition again
(`test_k9_the_mac_table_keeps_open_clients_and_a_bounded_rest`).

### 16.4 Route `GET /api/openwrt_router/enterprise/timemachine/sessions`

Only administrators (every other user 403, even with open panel), no body, strict
Query as in Section 4 (400 without echo, unknown key rejected).

| Parameters | Format | Standard | Meaning |
|---|---|---|---|
| `from`, `until` | as in section 4 | 24 h until now | window `[from, until)`, maximum 14 days |
| `client` | `tmc_` + 16 hex | – | only this client |
| `router_id` | `rtr_` + 32 hex | – | only sessions on this router |
| `limit` | 1 ... 500 | 200 | Sessions per page |
| `cursor` | as Section 4 | – | since 1.51.0: from `next_cursor`; may also be `from` (Sessions that began before) never after `until` |

A session belongs to the window if it is before `until` Began and open or at/after `from`
Then (the overlap) ended. Sort descends after start, with same start after `id`.
Sheets over `next_cursor` as in Section 8 (also shares a beginning that includes more sessions than
`limit` share, and reaches sessions that precede `from` began; `next_until` remains for
older clients (does not share sessions with the same beginning and ends on `from`).

```json
{
  "v": 1,
  "status": "ok",
  "reason": null,
  "generated_at": 1795290689.754,
  "window": {"from": 1799997480.0, "until": 1800001140.0},
  "recording": true,
  "sessions": [
    {
      "id": "tmm_85926e9581ae53c0",
      "client": "tmc_f3e24c9bafa1ce4d",
      "client_name": null,
      "router_id": "rtr_22222222222222222222222222222222",
      "router_name": "Router 2",
      "start": 1800000180.0,
      "end": 1800000240.0,
      "end_state": "closed",
      "band": 5,
      "params": {"band": 5, "roam": 1},
      "derived": false
    }
  ],
  "truncated": true,
  "next_until": 1800000180.0,
  "next_cursor": "1800000180000:tmm_85926e9581ae53c0"
}
```

(Test response with `limit=1`, identifiers invented

| `status` | Meaning | | Meaning | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | | |
|---|---|
| `ok` | read; `recording` says whether it is currently being recorded (client stability connected) |
| `off` Time Machine from; `window` `null` |
| `clients_off` | Client switches off; no sessions |
| `unavailable` | an, but not ready: `reason` `not_running` or `not_loaded` |

Tests: `test_sessions_route_rights_errors_and_paging`,
`test_s3_250_resumed_sessions_of_one_start_page_without_loss` (250 sessions with the same)
Start and 30 more, `limit` 200: 280 from 280 over `/sessions` and `/timeline`).

### 16.5 Timeline example (detail)

```json
{
  "id": "tmm_4df64109bab3f96a",
  "ts": 1800000180.0,
  "source": "tm_clients",
  "kind": "client_roam",
  "group": "clients",
  "severity": "info",
  "router_id": "rtr_22222222222222222222222222222222",
  "router_name": "Router 2",
  "fleet": false,
  "title_key": "tm_clients.client_roam",
  "text": null,
  "params": {},
  "ref": {"module": "time_machine", "type": "mark", "id": "m3", "version_id": null},
  "derived": false,
  "code": "roam",
  "end": null,
  "end_state": null,
  "client": "tmc_f3e24c9bafa1ce4d",
  "client_name": null,
  "peers": {
    "before": {"router_id": "rtr_11111111111111111111111111111111", "router_name": "Router 1"},
    "after": {"router_id": "rtr_22222222222222222222222222222222", "router_name": "Router 2"}
  }
}
```

Source entry: `{"id": "tm_clients", "state": "ok", "reason": null, "count": 4, "oldest":
1800000000.0, "truncated": false, "cut": null, "duplicates": 0}`.

`omitted_client_marks` retains its meaning: client records of the **Phase-A sources** that
be omitted. The marks shall consist of: `tm_clients` Don't count there.

### 16.6 Limits (Phase C)

- Sessions are only available as long as the client stability is running; if it is re-established, hangs
  The Time Machine reappears at the next beat (maximum 5 min).
- Without `cursor` (clients before 1.51.0): more sessions with **same beginning** than `limit`
  or more overlapping sessions than `limit`, whose commencement is preceded `from` lie, are over
  `next_until` Not reachable ()`truncated: true`); with `next_cursor` Every one of them comes.
- “Forget the client” for a client that has just been connected: The Time Machine signs it off
  its next transition back to (Review K5): a new session on the next connection
  or router change; if it is separated before, only the separation mark is created.
- "Forget client" deletes only during the time machine, not in client stability,
  Network Intelligence, Security Center, Traffic, WiFi RF or in the HA recorder (the answer)
  call them in `not_deleted_in`).
- The hostname comes solely from the client stability; it does not know the client anymore, is
  `client_name` `null`.

## 17. Double between sources

Removed from the right and per source in `duplicates` counted:

1. **Audit wins over `tm_refs`.** A reference with the same audit ID as a read
   Entry of `core_audit` falls away. Only when the audit ring has displaced the entry,
   the reference appears ()`test_the_audit_wins_over_its_reference_until_it_is_gone`).
2. **`tm_index` wins over the same NI event** (1.51.0, Review S1). An event of
   `ni_events` with the species `router_down`, `router_up`, `lan_down`, `lan_up` or
   `channel_changed` Only if it is removed `tm_index` (in the window or as an interval)
   a brand **of the same type and the same router** (fleet brands: both
   without a router) **in time proximity**, `NI_MATCH_S` = 180 s:
   - a "down" is in the interval of your own failure (from 180 s before its start to 180 s)
     After its end; open: without end. reason: both follow the same default detector;
     your own interval starts at the first fault, NI only reports after two more
     failed polls and the waiting time (longest poll interval + 30 s), i.e.
     Poll interval minutes later. 180 s is three normal polls (60 s) or one poll with
     reserve at 120 s (CPU load);
   - an "up" is located at most 180 s next to its own "up" or the end of its own
     Interval (both report the same) `report_up`);
   - a channel change is not more than 180 s next to its own channel change
     Routers (a poll interval up to 300 s in the SSH fallback is not covered: then stay
     Both, rather double than lost.
   In case of doubt, the NI event remains: other species (also) `uplink_changed` Of `lan.uplink`,
   a port event that your own history does not know, another router, no suitable
   own interval, an event without a router, an unreadable `tm_index`. Tests:
   `test_the_index_wins_over_the_same_ni_event_only`, `test_s1_*` in
   `tests/test_tm_review_v1510.py` (own history of the real failure detector).

   **Effort (Review M1).** The own brands are sorted once (art, router)
   (`tm_query._OwnSpans`); every NI event checks per `bisect` Only the neighbours: at “down”
   the prefix maximum of the upper limits of all intervals that begin early enough (intervals)
   a router may overlap, for example after a clock jump or a displaced
   open interval; the rule remains exactly the same, otherwise the next two values.
   Measured (a fluttering router, 3000 own brands, 3000 NI events, construction of the
   Test, three runs each: `drop_duplicates` 143–168 ms, longest block without output
   143–154 ms; afterwards 2–3 ms and 4–5 ms. Compared values: 4 501 500 linear, 6 000 now.
   Tests: `test_m1_the_fast_rule_decides_like_the_linear_one` (40 random data sets against
   the old linear rule that remains in the test, with borderline cases exactly at ±180 s, open
   Intervals, multiple routers and fleet brands, `test_m1_overlapping_and_open_intervals_of_one_router`,
   `test_m1_a_flapping_router_costs_log_n_comparisons_per_event` (Counts comparisons, no time).

   **Over side boundaries (Review K-a).** On a subsequent page (`cursor`) Reads the timeline
   `tm_index` for double test up to `NI_MATCH_S` beyond the cursor (field)
   `lookahead` The reading; continues to appear only up to the cursor. So remains a
   NI event not on page 2 if your own, slightly younger brand was on page 1.
   Affected were channel changes **and** “up” (both sides can be up to 180 s apart)
   a “down” does not, because its own interval begins before the NI event and
   is thus on the same or a later side (open and incoming intervals)
   They are read on every page. This is deliberately not true at the window limits: Is the
   own brand according to `until` or before `from`Doesn't it belong to this window, and that
   NI event is there the only entry of the event; each window is on its own
   complete (in two adjacent windows the same event can be once).
   Test: `test_ka_a_double_split_by_a_page_boundary_is_shown_once` (change of channel and “up”),
   All sides with `limit` 3 to one side.

   **Filters and rights (1.52.0, rest from 1.51.0).** A brand makes a NI event
   only double-checking if the user sees them under the rights and filters of the query
   (`min_severity`, `kind`, `router_id`, `client`). If a filter hides its own brand,
   Close `min_severity=critical` in the event of own failure with: `warning` and a critical
   NI event, the NI event remains: an event never disappears with both entries.
   Tests: `test_min_severity_never_drops_both_entries_of_one_event`,
   `test_the_double_rule_with_a_real_ni_event` (real NI about the real failure detector, both of them)
   NI events counted as double; `duplicates` 2).

Other sources are not compared.

## 18. Actions

Both are for administrators only ()`async_register_admin_service`), with answer; always
registered, with time machine error switched off `time_machine_off`.

| Action | Fields | Response | Effect |
|---|---|---|---|
| `openwrt_router.time_machine_forget_client` | `mac` and `client` (`tmc_` + 16 hex, since 1.51.0) are both optional in the scheme; exactly one must be set (an empty field counts as not set), otherwise the action will answer with the translated error `time_machine_mac_or_client`without repeating the input (Review K-c) | `{"deleted": n, "not_deleted_in": [...]}` | deletes all marks of this client, mark `tm_forgot_client` (without client), audit `time_machine.client_forgotten`, immediately written, old copies of the file deleted (section 15.6); a client just connected is recorded again from its next transition (section 16.6); error `time_machine_mac_or_client` (neither or both), `time_machine_invalid_mac`, `time_machine_invalid_client`, `time_machine_no_key` |
| `openwrt_router.time_machine_clear_history` | `clients_only` (Bool) `{"deleted": n}` Deletes the client marks or the entire own history (also checkpoints, coverage starts new), brand `tm_cleared`, audit `time_machine.history_cleared`, immediately written |

The Time Machine does not store the MAC; Home Assistant itself can use an action call with
Keep his data in the recorder or recorder. Whoever wants to avoid it, takes it.
Pseudonym ()`client`), the tab and `/sessions` (Review K2; the field texts say so).

Tests: `test_forget_action_and_client_stability_exclusion`, `test_clear_history_action`,
`test_k2_forget_takes_the_pseudonym_and_exactly_one_of_both`,
`test_kc_forget_over_the_real_action_answers_translated` (real service call over HAs)
Service Registry: neither, both, empty field, only `mac`, only `client`, invalid pseudonym.

## 19. Panel for B/C (1.51.0)

The panel has been redrawn to 1.51.0 (section 14.3), `_PANEL_VERSION` `20261121-timemachine5`).
It only reads the routes `timeline` and `sessions` And it adds nothing. Open to later
Version: Controls for the actions of Section 18. ‘State at time’;
Comparison, export and jumps over `ref` (Phases D to F, Sections 20 to 23) uses the
Panel since 1.52.0 (section 25).

## 20. Phase D: state at time

`GET /api/openwrt_router/enterprise/timemachine/state` (`tm_state.py`, `tm_views.py`). Only
Reading: no router call, no listener, no task, no saving. Everything comes from
own course (marks, sections) `seen`, cover, `lost`Memory 1.2, Section 24
and from reading functions of the modules (NI incidents, versions of the configuration manager),
Traffic `window_at`, WiFi RF `window_at`).

### 20.1 Question

| Key | Value | Standard |
|---|---|---|
| `at` Unix seconds (such as `from` the timeline), not in the future, rounded to ms | now |
| `router_id` | `rtr_` + 32 hex | all routers |
| `clients_limit` | 1 to 500, **only administrators** | 200 |
| `clients_cursor` | `next_cursor` of the previous answer, **only administrators** | – |

As with the timeline: unknown key, double key, value over 96 characters
→ 400 `invalid_request` with `field` and fixed `reason`Never with the input value. One
Non-admin who sends a client key gets 400 `admin_only` **Before** the value
is read (it does not know if a cursor would be valid). A cursor after `at` →
400 `out_of_range`.

### 20.2 Answer (example from `test_state_route_clients_for_admins_with_paging`, abbreviated

```json
{
 "v": 1, "status": "ok", "reason": null,
 "generated_at": 1800000360.0, "at": 1800000210.0,
 "known": true, "unknown_reason": null,
 "basis": {"retention_from": 1798790760.0, "recorded_from": 1800000000.0,
           "marks_applied": 0, "intervals": 0},
 "routers": [{
   "router_id": "rtr_1111…", "router_name": "Router 1", "entry": "enabled",
   "reachable": {"value": true, "derived": true, "reason": null},
   "role":   {"value": null, "derived": false, "reason": "not_observed"},
   "uplink": {"value": null, "derived": false, "reason": "not_observed"},
   "radios": {"state": "ok", "reason": null, "derived": true,
              "items": [{"key": "5g0", "band": "5g", "channel": 36, "width": 80,
                         "state": "up", "reason": null}]},
   "traffic":     {"state": "off", "reason": "not_running", "hour": 1800000000.0, "wan": []},
   "utilization": {"state": "off", "reason": "not_running", "hour": 1800000000.0, "radios": []}
 }],
 "routers_truncated": false,
 "intervals": [], "intervals_total": 0, "intervals_truncated": false,
 "incidents": {"state": "off", "reason": "not_running", "items": [], "total": 0, "truncated": false},
 "config":    {"state": "off", "reason": "module_off", "items": []},
 "clients": {"state": "ok", "reason": null,
   "items": [{"id": "tmm_ae471cb5ff939bb9", "client": "tmc_f3e24c9bafa1ce4d",
              "client_name": null, "router_id": "rtr_2222…", "router_name": "Router 2",
              "start": 1800000180.0, "end": null, "end_state": "open", "band": 5,
              "derived": false}],
   "per_router": [{"router_id": "rtr_1111…", "router_name": "Router 1", "clients": 1}],
   "total": 2, "truncated": false, "next_cursor": null}
}
```

Fields:

- `known` / `unknown_reason`whether the time is reconstructable at all (section 20.3),
  “Globally unknown.” In case of `known: false` All router values are unknown for the same reason.
- `basis`: from when can be read ()`retention_from` = now − 14 days, `recorded_from` =
  Start of oldest coverage), how many brands applied and how many intervals
  are affected.
- per router `reachable`, `role` (`gateway` / `ap` / …), `uplink` (`{"router_id"),
  "router_name"` des Elternrouters oder null = direkt am Gateway): jeweils `{"value",
  "derived," "reason."
- per router `entry` (1.52.2, additive): the configuration entry of the router **now**,
  `"enabled"`, `"disabled"` (`disabled_by` the entry is set; `ConfigEntryDisabler`
  Only knows `user`, so a user has turned it off; HA does not set it up) or null (no entry, only history). It is the state of affairs at
  Ask them, not the ones that `at`in both blocks of `/compare` is the same value
  (`tm_sources.ENTRY_*`, `RouterMap.disabled`, read in `build_router_map`). One
  deactivated entry retains its identifier in the router registry and therefore appears in
  the table; its values are unknown from the time of deactivation ()`not_observed`), the course
  Stay ahead of it. A panel up to 1.52.1 does not read the field and shows the answer as before
  (`tests/test_tm_compare_display_v1522.py`).
- `radios.items`: per radio `key` (Band + Number, **never** a Netdev or phy name), `band`,
  `channel`, `width` (MHz; zero = unknown), `state` (`up` / `down` / zero, `reason`.
  `radios.state`: `ok`, `partial` (individual radios unknown), or `unknown` (Reason in
  `reason`). `ok` means **complete**: Is a radio missing in the list because it is about a
  Restart or reload stayed away (the engine knows him, the new section saw him)
  never), is the block `partial` with `reason: "not_observed"` (Review E, additive: present)
  Condition and reason until the radio reappears
  (`test_e_radio_off_across_a_restart_is_not_ok`).
- `traffic.wan[]`Hour values of the hour which `at` contains ()`hour` = their start, each
  WAN point `state`, `reason`, `rx_bytes`, `tx_bytes`, `avg_*_bps`, `peak_*_bps`,
  `download`, `upload`, `time_coverage`, `coverage` (fields of traffic, no point or
  Netdev name.
- `utilization.radios[]`: channel utilization of the hour per band ()`band`, `state`, `mean`,
  `minimum`, `maximum`, `count`), without radio ID.
- `intervals[]`: own intervals (failure, observation gap, HA gap ...) which `at`
  in the format of a timeline mark (clause 5.3), not more than 100
  (`intervals_total`, `intervals_truncated`).
- `incidents.items[]`: NI incidents that are `at` were open ()`state: "open"`) or their
  State of operation `at` unknown ()`state: "unknown"`, `reason: "reopened_since"`: again
  When it was previously solved, it is lost. Fields `id`, `type`, `severity`,
  `router_id`, `router_name`, `fleet`, `since`, `ref`, `target`. Not more than 100. Incidents with
  Client reference never appears.
- `config.items[]` (administrators only): per router, the **latest kept** version that is available.
  `at` already existed ()`version_id`, `created_at`, `code`, `ref`, `target`). Retained
  Versions are thinned out; this is not necessarily the configuration that is `at` ran.
- `clients` (only administrators with client history on): sessions that `at`
  cover, newest first, `clients_limit` each side, and `next_cursor` →
  `clients_cursor`. `per_router` It counts all (not just the side). `client_name` Just as in
  1.51.0 (client stability, only here and in the timeline for administrators).

Conditions of a part ()`state`): `ok`, `partial`, `unknown`, `off` (module off, not charged),
Not current, no rights: `reason` `module_off`, `not_loaded`, `not_running`,
`admin_only`, `clients_off`), `unreadable` (The module failed to read). Each call
Another module (traffic) `window_at`, WiFi RF `window_at`, NI-Incidents, versions
individually caught: a mistake only makes this part `unreadable` (for `traffic` and
`utilization` per router, `reason: "unreadable"`, lists empty, only the error type is logged
(`test_h_failing_traffic_and_rf_reads_make_parts_unreadable`). `status` the
The answer shall be: `partial`if a part `unreadable` A disabled module makes the
Answer ********************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************** `partial`. Time Machine from: `status: "off"`All parts empty; store still
Not loaded: `status: "unavailable"`, `reason: "not_loaded"`.

Radio data (radio)`utilization`) is only available for hours that the WiFi RF history still holds: maximum
8 days; above the storage limit (since 1.52.3 8 MB) WiFi RF shortens the oldest hours. One
The Hour of Recall is not in the `window_at` as `state: "unknown"`, `mean`
zero; `buckets` 0, never as a value ()`test_window_at_reads_a_trimmed_hour_as_unknown`). What to
1.52.2 lost when shutting down over 2 MB is not recoverable.

### 20.3 Rules: Derived and unknown

A value has never come. The following shall apply:

- **derived** (*)`derived: true`): any reconstructed value. The basis for each router is the
  Section 1 `seen`where the router is `at` The base of the tracking (radio channels of the
  First polls with radio data, first solidified uplink/roll) plus each brand of the section
  up to `at` (channel change, radio off/on, uplink and role change). “Attainable” is always
  derived (in a tracked section without failure); "unreachable" carries the
  `derived` the failure mark (derived from HA view in the event of LAN failure or at the beginning before the
  the course of the course.
- **globally unknown** (*)`known: false`), in this order: before storage
  (`beyond_retention`), in double-occupied wall clock time after a rebound of the clock
  (`clock_shift`, Review A, below), in an HA restart gap (`ha_gap`), in an observation gap of the
  Entire fleet ()`observation_gap`), outside any cover of the course
  (`not_recorded`, also: before the first run of the Time Machine and before “Delete History”;
  The time that recorded 1.51.0 is **not** `not_recorded`, see Section 24, up to a
  lost mark ()`evicted`a brand of the same quota was placed before the expiry of storage
  Removed, shortened or deleted.
- ** Jump back** (Review A, fine rule since the second review): Jump the wall clock
  by more than 300 s ()`CLOCK_JUMP_S`) back, at a poll or tick (wall clock against monotone
  clock since last test) or via a restart (against `saved_at` the file,
  The engine writes the brand `clock_shift` (`code: "backwards"`, `params.shift_s` < 0,
  `params.lead_s` = Sekunden seit der Prüfung davor, beim Neustart 0). Der Sprung liegt in
  diesen `lead_s` vor `ts`; unbekannt (`clock_shift`) ist nur die Wanduhrzeit
  `[ts − lead_s − 1, ts − shift_s + 1]` (je eine Sekunde für das Runden), die doppelt belegt
  sein kann. Davor wurde die Zeit nur einmal gelebt und bleibt bekannt; es wird **nichts**
  verdrängt (`lost` steigt nicht). Dafür beendet die Engine beim Sprung jeden verfolgten
  Abschnitt und öffnet einen neuen erst, wenn die Wanduhr die alte Zeit überholt hat
  (`_follow_from`, beim Start aus den gespeicherten `clock_shift`-Marken gelesen, auch nach
  einem Neustart in der doppelten Zeit); keine Marke des ersten Durchlaufs gerät so in einen
  späteren Abschnitt. Ein gefestigtes Uplink und eine gefestigte Rolle gehen als Basis in den
  ersten neuen Abschnitt über. Eine Lücke aus fehlgeschlagenen Polls vor dem Sprung bleibt
  eine Lücke (sie wird nicht wie eine kurze Lücke verworfen); `gap_s` ist nie negativ. Eine
  Marke ohne `lead_s` (1.51.0) behält den Beginn `ts + shift_s`. Ein Sprung **vor**
  (`code: "forwards"`) belegt nichts doppelt und macht nichts unbekannt (Tests `test_a_*` in
  `tests/test_tm_review_v1520.py` und `tests/test_tm_review_k_v1520.py`).
- **Uhrsprung zurück, Dauer und Neustart (1.52.1)**, Tests
  `tests/test_tm_clock_jump_v1521.py`:
  - *Aufbewahrung:* Eine `clock_shift`-Marke (rückwärts) bleibt, solange ihre doppelte Zeit
    in den 14 Tagen liegt (`Mark.kept_until` = Ende der doppelten Zeit, `tm_marks.shift_until`;
    `prune` und der Verdrängungs-Wasserstand nutzen es). Vorher wurde sie 14 Tage nach `ts`
    gelöscht; ein Neustart danach vergaß `_follow_from`, und die später datierten Marken des
    ersten Durchlaufs kamen als bekannte Werte zurück.
  - *Sprung vor in der Wartezeit:* Die Linie seit dem letzten Rücksprung lebte nur bis zur
    Wanduhrzeit kurz vor dem Sprung vor (`now − shift`). Die doppelte Zeit dieser Marke endet
    dort (`params.wait_s`, Sekunden ab `ts`, `ceil`; `_jumped_ahead`), aber nie innerhalb
    eines Abschnitts der Linie davor, der vor diesem Punkt begann (`_clean_cut`: dann am Ende
    dieses Abschnitts). `tm_state` spielt in einem Abschnitt jede Marke nach seiner Basis nach
    der Zeit ab, also auch die, die die Linie zurück dort datierte (ein Kanal, den der Router
    nie hatte). Der Verlauf vor einem falschen Rücksprung (z. B. ein Start 400 Tage zurück, den
    NTP eine Minute später korrigiert) ist so sofort wieder bekannt; liegt der Sprung in der
    Aufbewahrung, bleibt zusätzlich der Rest des Abschnitts unbekannt, in den er fiel (ein
    Abschnitt bekommt nach einem Tag eine neue Basis, `REBASE_S`, nicht solange ein Funk
    fehlt oder aus ist). Liegt die Uhr danach noch vor der alten Wanduhrzeit,
    ist der Rest bis dahin wieder doppelt belegt: eine neue Rücksprung-Marke ab jetzt. Der
    Sprung zählt nicht als gewartete Zeit (`_waits` wird um ihn verschoben, ebenso bei einem
    weiteren Rücksprung).
  - *Beim Start schon vorbei:* Ist die Uhr beim Start hinter der alten Wanduhrzeit der
    letzten Rücksprung-Marke (NTP stellte sie bei ausgeschaltetem HA, oder HA war so lange
    aus), endet deren doppelte Zeit beim `saved_at` der Datei (der letzte Lauf schrieb nichts
    danach; `_past_at_start`; ebenso nie innerhalb eines Abschnitts, `_clean_cut`), und die
    HA-Lücke beginnt an der alten Wanduhrzeit statt am falschen `saved_at`.
  - *Nicht gekürzt* wird eine doppelte Zeit, in die eine aufgezeichnete Linie vor geschrieben
    haben kann (`_ahead_inside`: eine `clock_shift`-Marke `forwards` mit kleinerer `seq` und
    `ts` vor dem Ende der doppelten Zeit). Deren Werte sind vielleicht falsch datiert; sie
    bleiben unbekannt. **Ausnahme** beim Sprung vor im Betrieb (`_undoes`, nicht beim Start):
    Der Sprung vor um `shift` hebt den Rücksprung `B` auf, wenn `shift + B.shift_s` zwischen
    −300 und +300 s liegt (beide gegen die monotone Uhr gemessen); hat `B` `lead_s` 0 (beim
    Start geschrieben, die Zeit, die HA davor aus war, steckt nicht in `B.shift_s`), reicht
    `shift + B.shift_s` ≥ −300. Dann läuft die Uhr wieder auf der Linie vor `B` weiter, die
    Linie dazwischen war die falsche, und die doppelte Zeit wird wie oben gekürzt. Das ist der
    Fall eines Geräts ohne Uhrenbatterie, das nach einem harmlosen Sprung vor (zehn Minuten,
    oder das NTP eines früheren Starts weit zurück) wieder weit zurück startet (Tests
    `test_p1_*`). **Grenze, eine bewusste und dokumentierte Ausnahme von „wahr oder
    unbekannt“**, auf zwei Wegen: (1) Eine falsche Zeitquelle geht zweimal um dieselbe Spanne
    vor (`test_a_clock_set_ahead_again_by_the_same_amount_is_trusted`). (2) Nach einem
    Rücksprung, den ein Start fand (die Uhr wurde gestellt, während HA aus war; `lead_s` 0),
    zählt in der restlichen Wartezeit jeder größere Sprung vor, z. B. ein Host, der länger
    angehalten war als die restliche Wartezeit
    (`test_a_jump_back_found_at_a_start_trusts_any_larger_jump_ahead`). Dann gilt die neue
    Uhr als richtig, und die Werte, die die frühere Linie vor aufzeichnete, lesen sich als
    bekannt, zu einem Datum, das um den alten Vorlauf zu spät ist. Es sind echte Messungen mit
    falschem Datum; 1.52.0 zeigte dort „unbekannt“. Gelöscht wird nichts.
  - *Nichts wird gelöscht* (Entscheidung nach dem zweiten Review des PR). Ein früherer Stand
    löschte nach einem Tag Warten, was ein aufgezeichneter Sprung vor „erklärte“
    (`_explained_from`, nach einer Kopie `.bak`). Das Review fand drei Fälle, in denen das
    echten Verlauf löschte, und jede strengere Regel scheitert an demselben Punkt: Ein Sprung
    vor um X und später ein Sprung zurück um X sehen gleich aus, ob die Linie dazwischen vor
    stand (dann wäre Löschen richtig) oder die Linien davor und danach zurück standen (dann
    löscht es die Wahrheit), z. B. wenn die Time Machine zum ersten Mal mit einer Uhr weit
    zurück startet und NTP nur den Sprung vor hinterlässt. Darum löscht die Engine wegen eines
    Uhrsprungs nichts (kein `drop_after`, kein `async_backup`), und die Wartezeit geht immer
    bis zur alten Wanduhrzeit, ohne Obergrenze, außer ein Sprung vor kürzt sie (oben) oder
    „Verlauf löschen“ beendet sie. Schlimmster Fall: so lange ohne Aufzeichnung, wie die Uhr
    zurück stand. Ein Sprung vor, der die Uhr nicht bis zur alten Zeit bringt, verkürzt das
    Warten nur um seine Größe.
  - *Langes Warten:* `_waits` hält je Rücksprung-Marke die Wanduhrzeit des Sprungs (`0` für
    einen Sprung ohne Marke), verschoben um jeden späteren Uhrsprung (Uhrsprünge sind keine
    gewartete Zeit; über Neustarts zählt die Wanduhrzeit des Sprungs). Läuft eine Wartezeit
    `CLOCK_WAIT_LONG_S` (86 400 s; geprüft bei jedem Poll, Tick und Start, `_check_wait`),
    steigt der Zähler `clock_waits_long` und eine Info steht im Log (nur Zahlen), einmal je
    Wartezeit und Lauf. Sonst hat der Wert keine Wirkung.
  - *Uhr vor, dann zurück:* Was die Linie vor datierte, bleibt in der Datei und liegt in der
    doppelten Zeit des Rücksprungs; es liest sich `clock_shift` (unbekannt), solange die
    Marke bleibt, und fällt danach mit der Aufbewahrung weg. Die Zeit, die die Uhr vor stand,
    wird danach ohne Aufzeichnung noch einmal gelebt (`test_a_clock_ahead_then_corrected_*`,
    `test_gap2_*`).

    Einträge anderer Module (Audit-Protokoll, Konfigurations-Backups), die in der ersten
    Zeitlinie datiert sind, stehen weiter in der Liste der Zeitleiste; sie liegen in deren
    eigenem Speicher.
  - *Abschnitte und offene Intervalle am Sprung:* Bei jedem Sprung (vor oder zurück) endet
    jeder verfolgte Abschnitt bei der letzten Prüfung davor; bei einem Rücksprung im Betrieb
    enden offene Intervalle dort mit `unknown` (eine offene Lücke behält `gap_s`), und was
    noch läuft, wird ab jetzt neu erfasst. Sonst beanspruchte ein Abschnitt über einen
    Sprung vor die übersprungene Zeit, oder die neue Linie schloss das Intervall der alten
    bei einer früheren Wanduhrzeit (vom Orakel gefunden).
  - *Neustart:* `_jumps_from_index` liest `_follow_from` und die laufenden Wartezeiten aus den
    Marken (eine mit `wait_s` ist entschieden und wartet nicht mehr); stehen `lost`-Werte mehr
    als 300 s vor jetzt (die Marke selbst wurde verdrängt), wartet die Engine bis dahin
    (`_lost_ahead`; auch wenn danach eine andere Rücksprung-Marke gekürzt wird,
    `_follow_until`).
    `_unseen_jump`: Liegt das Neueste der Datei (Marken der Infrastruktur-Quote, Abschnitte)
    mehr als 300 s nach `saved_at`, sprang die Uhr vor dem Stopp zurück, ohne dass ein Poll
    oder Tick es sah; der Start schreibt dann `clock_shift` bei `saved_at` mit
    `lead_s` = 600 (`UNSEEN_LEAD_S`) und wartet wie sonst. Die doppelte Zeit endet am Neuesten
    jeder Quote (eine Client- oder Modul-Marke kann später datiert sein); Auslöser bleibt nur
    die Infrastruktur.
  - *Löschen:* „Verlauf löschen“ beendet jede Wartezeit, „Nur Client-Verläufe“ nicht.
  - *Ausfallbeginn:* Der Flotten-Tracker kann einen Beginn aus dem ersten Durchlauf
    behalten. Liegt er nach jetzt oder in der doppelten Zeit irgendeiner `clock_shift`-Marke
    (der ganzen, ohne `wait_s`), wird er nicht übernommen (`_outage_since`): Der Ausfall
    beginnt bei der offenen Lücke, die er übernimmt, sonst jetzt; dasselbe gilt für den
    Beginn eines LAN-Ausfalls.
  - *Speicher:* kein neuer Schlüssel, `wait_s` ist ein Marken-Parameter. 1.52.0 und 1.51.0
    laden eine 1.52.1-Datei ohne Verlust (ihr `_migrate` nimmt jede Unterversion von
    Version 1, `unpack` jeden gültigen Parameter); sie warten ohne `wait_s` wieder bis zur
    alten Wanduhrzeit, zeigen aber nichts Falsches: Was eine Linie vor datierte, liegt in der
    doppelten Zeit ohne `wait_s`.
- **LAN-Ausfall** (Review K): Die Marke `lan_down` beginnt, wenn der **letzte** Router
  ausfiel (spätester Beginn der eigenen Ausfälle), nicht beim ersten einzelnen Ausfall. Ein
  Router gilt erst ab seinem eigenen ersten fehlgeschlagenen Poll als „nicht erreichbar“;
  das gilt auch für eine zurückdatierte Marke einer 1.51.0-Datei (deren Beginn zählt für die
  anderen erst ab dem Zeitpunkt, an dem alle ausgefallen waren). Meldet sich ein Router,
  während der LAN-Ausfall läuft, gleicht der nächste Poll die Ausfälle ab
  (`test_k_*`).
- **je Router unbekannt**: eigene Beobachtungslücke (`observation_gap`); Router zu `at` nicht
  verfolgt oder vor seinem ersten Funk-/Topologie-Wert (`not_observed`); Funk und Topologie
  während eines Ausfalls (`router_down`, `lan_down`); eine Marke passt zu keinem oder zu
  mehreren Funks eines Bands (`ambiguous_radio`); eine Marke passt nicht zum Zustand, den
  sie ändert (`inconsistent`); Basis des Abschnitts vor der Aufbewahrung bzw. vor einer
  verlorenen Marke (`beyond_retention`, `evicted`); Uplink und Rolle in den 900 s
  (`TOPOLOGY_SETTLE_S`: zwei Polls des langsamsten Intervalls 300 s plus einer Reserve) vor
  dem **ersten Poll**, der den neuen Wert sah (Review B: `params.since` der Marken
  `uplink_changed` und `router_role_changed`, wenn er vor der Bestätigung liegt; dazwischen
  fehlgeschlagene Polls setzen die Entprellung nicht zurück), bis zur Marke, und vor dem Ende
  eines Abschnitts, auf den kein nahtloser folgt (`settling`: der Wechsel kann bis zu zwei
  Polls früher begonnen haben). Hält die Engine gerade einen unbestätigten Kandidaten, sind
  Uplink und Rolle des offenen Abschnitts ab 900 s vor dessen erstem Poll bis „jetzt“
  `settling` (`test_b_uplink_candidate_failed_polls_then_confirm`).
- **verdrängte Marken je Router** (Review J): Entfernt „Router entfernen“ Marken anderer
  Router, die ihn als Peer nennen (Uplink-Wechsel), ist nur **deren** Verlauf bis zu diesen
  Marken `evicted` (Speicher `lost_routers`), nicht die ganze Flotte. Client- und
  Flotten-Marken mit ihm als Peer heben `lost` der Quote für alle
  (`test_j_forget_router_raises_lost_for_the_peers_only`).
- **offenes Intervall verdrängt** (Review D): Wird ein offenes Intervall (etwa ein laufender
  Ausfall) verdrängt, gilt seine Quote bis zu seinem späteren Ende als verloren, bis dahin bis
  „jetzt“ (auch in der Datei: `lost` wird mit diesem Stand geschrieben)
  (`test_d_evicted_open_outage_stays_unknown_until_its_end`).
- **Breite nach „Funk an“**: unbekannt (null), denn die Marke trägt sie nicht.
- **Clients**: unbekannt vor dem Einschalten der Client-Verläufe bzw. außerhalb deren Abdeckung
  (`not_recorded`), bis zu einer verlorenen Client-Marke (`evicted`); `partial` mit `flapping`
  ab der ersten Marke `client_flapping` (Tagesgrenze 200 Marken je Client erreicht), solange
  der betroffene Client verbunden sein kann, ohne dass eine Session ihn zeigt: bis zu seiner
  nächsten aufgezeichneten Session nach der letzten gedeckelten Marke, auch über Mitternacht
  (Review G, `test_g_a_capped_client_keeps_the_list_partial_past_midnight`). Auch ein
  Trennen oder die `client_flapping`-Marke des nächsten Tags beenden das; war die letzte
  gedeckelte Marke ein Trennen (Parameter `gone`, im Panel „zuletzt getrennt“), endet
  `partial` mit dem Ende der Marke (zweites Review, `test_g_*` in
  `tests/test_tm_review_k_v1520.py`).
- **„Client vergessen“** senkt die Client-Zahlen der Vergangenheit (Zustand, Vergleich) um
  diesen Client, **ohne** die Zeitpunkte als unbekannt oder unvollständig zu markieren
  (gewollt; `test_j_forget_client_lowers_past_counts_without_a_mark`).
- **Verlauf löschen, Neuladen, Neustart** (Review C): Nach „Verlauf löschen“ (auch nur
  Clients), dem Neuladen eines Routers und dem Laden nach einem Neustart setzt die Engine
  laufende Ausfälle (`router_down`, `lan_down`), Beobachtungslücken und aus gebliebene Funks
  ab diesem Moment fort (abgeleitet). Eine Lücke, die über das Löschen läuft, zählt für die
  Lückenschwelle ab ihrem ersten fehlgeschlagenen Poll (Tests `test_c_*`). Ein aus
  gebliebener Funk bleibt auch nach „Verlauf löschen“ vermerkt (Review E, die Liste wird vor
  dem Löschen der Marken gelesen; `test_e_*`).
- **Zeitauflösung** ist der Poll: Ein Wert gilt ab dem Poll, der ihn sah („aus“ ab dem ersten
  Poll, der den Funk vermisste), bis zur nächsten Marke. Ein Ausfall gilt ab dem ersten
  fehlgeschlagenen Poll; ein fehlgeschlagener Poll kürzer als die Lückenschwelle der Engine
  hinterlässt keine Lücke, der Router gilt dort als erreichbar. Ausnahme nach einem Neustart
  (Review L): Bis zum ersten erfolgreichen Poll eines Routers bleibt eine Lücke stehen, auch
  eine kurze; erreichbar ist er erst ab diesem Poll
  (`test_l_after_a_restart_a_router_is_reachable_from_its_first_good_poll`).

Geprüft über die echten Schreibwege (`tests/test_tm_state_v1520.py`): Kanalwechsel genau auf
der Marke, kurz davor und danach, vor dem Start und hinter der Aufbewahrung; Funk aus und an;
Ausfall und Beobachtungslücke; Flottenausfall; Uplink- und Rollenwechsel mit
`settling`; Neustartlücke; neuer Funk teilt den Abschnitt; verdrängte Marken; „Verlauf
löschen“; echte 1.51.0-Datei. Dazu ein Zufalls-Orakel (6 Startwerte, je rund 6000 Abfragen:
ein Router-Leben mit Ausfällen, Lücken, Kanal-, Funk-, Uplink- und Rollenwechseln,
Neustarts und Verdrängung): jede Antwort ist der mitgeführte wahre Zustand **oder**
unbekannt, nie etwas Falsches
(`test_randomised_oracle_never_tells_something_wrong`). Seit dem Review zusätzlich das Orakel
des Reviewers (`tests/test_tm_oracle_review_v1520.py`): drei Router, 400 Poll-Runden, die
Wahrheit allein aus den Eingaben der Polls, Modi `base`, `evict` (Quote 25), `clear`,
`remove` und `jumpfwd`, je 12 feste Startwerte (darunter 4, 32 und 33); jede Abweichung, die
nicht „unbekannt“ sagt, ist ein Fehler. Seit dem zweiten Review auch dessen erweitertes
Orakel (`test_extended_oracle_is_the_truth_or_unknown`): Wanduhr mit Epochen für doppelt
belegte Zeit, Modi mit Uhrsprüngen zurück und vor, Neustarts an beliebiger Stelle (sauber
und unsauber), fehlschlagenden Kandidaten, Flottenausfällen, „Verlauf löschen“ (auch
während eines Ausfalls), Verdrängung (auch offener Intervalle) und aus gebliebenen Funks,
je mit und ohne Auswertung zwischendurch, 14 feste Startwerte. Ein Messtest
(`test_a_one_jump_back_leaves_the_time_before_it_known`) prüft, dass nach einem Sprung
zurück die Zeit davor bekannt bleibt (Anteil bekannter Antworten je beobachtetem
Router-Moment vor dem Sprungziel, 40 Startwerte: Erreichbarkeit 15 % → 71 %, Funk 24 % →
116 % (je Funk eine Antwort, daher über 100 %), Topologie 7 % → 33 %; das entspricht dem
Stand vor der groben Regel).

### 20.4 Rechte

Wie die Zeitleiste (Abschnitt 7): 401 ohne Anmeldung, 403 ohne Zugang zum Enterprise-Tab,
410 wenn die Integration entladen ist. Router-Tabelle, Intervalle der Gruppen für alle
(`NON_ADMIN_GROUPS`), NI-Incidents ohne Client-Bezug und die Stundenwerte von Traffic (WAN)
und WiFi RF (je Band) sehen alle Nutzer mit Zugang. Versionen nur Administratoren
(`config.reason: "admin_only"` für die anderen), Clients nur Administratoren bei
eingeschalteten Client-Verläufen. Ein Nicht-Admin bekommt für gesperrte Teile `state:
"off"` mit `admin_only` und leere Listen, keine Zähler.

## 21. Phase D: Vergleich zweier Zeitpunkte

`GET /api/openwrt_router/enterprise/timemachine/compare?t1=…&t2=…[&router_id=…]`. `t1` und
`t2` sind nötig, `t1 < t2` (sonst 400 `window`/`empty`), höchstens 14 Tage auseinander
(`window`/`too_large`), nicht in der Zukunft. Gleiche Rechte wie `/state`.

Antwort: `v`, `status`, `reason`, `generated_at`, `t1`, `t2`, `before` und `after` (zwei
Zustände wie `/state`, ohne Client-Einträge, nur mit `per_router` und `total`), `changes`.
Beispiel aus `test_compare_route_names_only_the_differences` (`changes`, gekürzt):

```json
{
 "routers": [{
   "router_id": "rtr_1111…", "router_name": "Router 1",
   "reachable": {"from": true, "to": true, "state": "same"},
   "role":   {"from": null, "to": null, "state": "unknown"},
   "uplink": {"from": null, "to": null, "state": "unknown"},
   "radios": [{"key": "5g0", "band": "5g",
               "from": {"channel": 36, "width": 80, "state": "up"},
               "to":   {"channel": 44, "width": 80, "state": "up"},
               "state": "changed", "reason": null}],
   "clients": {"from": 2, "to": 1, "delta": -1}
 }],
 "marks": {"count": 3, "by_group": {"clients": 2, "radio": 1}},
 "incidents": {"state": "off", "reason": "not_running", "opened": [], "resolved": [], "truncated": false},
 "config_versions": {"state": "off", "reason": "module_off", "items": [], "total": 0,
                     "truncated": false, "diffs": []}
}
```

- `changes.routers[]`: nur Router mit einem Unterschied. Je Wert `state` `same`, `changed`
  oder `unknown` (mindestens eine Seite unbekannt, **nie** als Änderung gezählt). Seit 1.52.2
  (additiv) tragen `reachable`, `role` und `uplink` zusätzlich `from_reason` und
  `to_reason`: den Grund der jeweiligen Seite (null, wenn diese Seite bekannt ist). `from` und
  `to` sind wie bisher null auf einer unbekannten Seite; ein bekanntes null (Uplink: „kein
  vorgeschalteter Router“) ist nur an `to_reason: null` bzw. `from_reason: null` zu erkennen.
  Die Werte selbst stehen vollständig in `before` und `after`; der `after`-Block ist genau die
  Antwort von `/state` für `t2` (`test_the_after_block_of_compare_is_the_state_at_the_same_moment`),
  und das Panel liest jede Zelle seit 1.52.2 von dort (Abschnitt 25.3). Ein deaktivierter
  Router (`entry: "disabled"`) steht hier wie jeder andere (unbekannte Werte: `unknown`); das
  Panel blendet ihn aus, wenn er zu beiden Zeitpunkten unbekannt ist. `radios`
  nur Funks, die nicht `same` sind: `changed` (Kanal, Zustand oder Breite anders),
  `unknown` (Funk nur auf einer Seite, eine Seite unbekannt oder eine Breite nach „Funk an“
  unbekannt). Ist der ganze Funk-Block einer Seite unbekannt, steht dort ein Eintrag mit
  `key: null`, `state: "unknown"` und dem Grund. `clients` nur für Administratoren und nur, wenn beide Client-Listen bekannt sind,
  sonst null.
- `marks`: eigene Marken (`tm_index`) mit **`t1 ≤ ts < t2`** je Gruppe, dasselbe halboffene
  Fenster wie die Zeitleiste mit `from=t1&until=t2` (Review F): ein Klick auf „in der
  Zeitleiste zeigen“ zeigt genau die gezählten Marken. `router_id` wirkt als Gleichheit wie
  dort. Client-Marken zählen nur für Administratoren bei eingeschalteten Client-Verläufen.
  Vorfälle und Versionen bleiben `t1 < ts ≤ t2`, passend zu den beiden Zuständen (was zu `t1`
  schon galt, ist kein Unterschied).
- `other_sources` (Review F, additiv): Einträge der **anderen** Quellen der Zeitleiste
  (Audit, NI-Ereignisse und -Incidents, Security Center, …) im selben Fenster, über denselben
  Lesepfad und mit denselben Rechten (jede Quelle über ihren Leser, die Doppel-Regel der
  Zeitleiste, deren Rechte und Filter; `tm_index` wird nur gelesen, wenn NI-Ereignisse im
  Fenster liegen, denn nur für sie braucht die Doppel-Regel die eigenen Marken). Gezählt wird
  nur: keine Zusammenführung, keine Sortierung, keine Seite.
  `{"state": "ok" | "unreadable", "reason": null | "unreadable", "count", "truncated",
  "unreadable": [Quellen-IDs]}`. `count` ist die genaue Zahl bis 500; darüber oder wenn eine
  Quelle gekürzt gelesen wurde, `truncated: true`. Gleich der Zahl der Einträge anderer
  Quellen, die die Zeitleiste für dasselbe Fenster listet
  (`test_f_other_sources_count_ni_events_without_their_doubles`, mit echten NI-Doppeln,
  als Administrator und als Nutzer). Eine
  Quelle, die nicht läuft oder nicht geladen ist, hat nichts im Fenster und ist nicht
  `unreadable`. Ein Vergleich ist erst „nichts geändert“, wenn `marks.count == 0`,
  `other_sources.state == "ok"`, `other_sources.count == 0` und nicht `truncated`
  (`test_f_compare_counts_like_the_timeline_and_names_other_sources`).
- `incidents.opened` / `resolved`: NI-Incidents, die dazwischen geöffnet bzw. gelöst wurden
  (je höchstens 100, `truncated`).
- `config_versions` (nur Administratoren): Versionen dazwischen (höchstens 100) und `diffs`
  je Router (`from_version_id` → `to_version_id`), die das Panel an den
  Configuration-Manager-Vergleich übergeben kann.

## 22. Phase E: Clients über Module, Export

### 22.1 Ein Client über Module

Security Center, Traffic und WiFi RF schreiben Audit-Einträge mit ihrem eigenen
Client-Pseudonym (`client_ref`, `cli_…`, je Modul ein anderer Schlüssel). Die Time Machine
vergleicht diese Werte **nie** untereinander. Jedes Modul hat eine prozessinterne Funktion
„Pseudonym für MAC“ (`client_ref_for_mac`, in `security_center.py`, `traffic_correlate.py`,
`rf_center.py`, rein lesend). Für einen Audit-Eintrag mit `client_ref` rechnet die Time
Machine (`tm_sources.ClientResolver`) für die MACs, die ihr eigener Client-Recorder kennt, das
Pseudonym **des schreibenden Moduls** aus. Passt genau eine MAC, trägt die Marke das
TM-Pseudonym `tmc_…`. Keine oder mehrere passende MACs, ein Fehler im Modul oder ein Modul
ohne Funktion: keine Zuordnung, die Marke ist eine Client-Marke ohne `client` und fällt aus
der Antwort (gezählt in `omitted_client_marks`). Nichts wird zwischengespeichert, „Client
vergessen“ wirkt sofort. Nur für Administratoren mit eingeschalteten Client-Verläufen; der
`client`-Filter der Zeitleiste findet dann die Einträge aller Module: neuer Schlüssel
`client=tmc_…` an `GET …/timemachine/timeline` (1.52.0, additiv, nur Administratoren; ein
Nicht-Admin bekommt 400 `admin_only`, bevor der Wert gelesen wird, ein ungültiger Wert 400
`client`/`invalid`). Eine Marke mit `client` sehen Nicht-Admins in keiner Gruppe.
Test: `test_two_modules_same_mac_different_pseudonyms_one_client` (gleiche MAC, zwei Module,
zwei verschiedene `cli_`-Werte → ein `tmc_`; das Pseudonym des einen Moduls unter dem Namen
des anderen → keine Zuordnung; kein `cli_` und keine MAC in der Antwort; nach „vergessen“
keine Zuordnung mehr).

### 22.2 Export

`GET /api/openwrt_router/enterprise/timemachine/export?from=…&until=…` (`tm_export.py`).
**Nur Administratoren** (sonst 403, ohne Anmeldung 401). Schlüssel wie die Zeitleiste ohne
`limit`, `spans` und `client` (`from`, `until`, `source`, `kind`, `router_id`,
`min_severity`, `cursor`); dieselben 400-Fehler.

- Antwort mit `Content-Disposition: attachment; filename="openwrt-router-time-machine.json"`
  und `Cache-Control: no-store`. Es wird nichts auf die Festplatte geschrieben; die Datei
  speichert der Browser.
- Inhalt: `v`, `kind` (`openwrt_router.time_machine.export`), `status`, `reason`,
  `generated_at`, `window`, `limit` (5000), `marks`, `spanning` (Intervalle, die ins Fenster
  hineinreichen), `sources` (wie die Zeitleiste plus `count` der exportierten Marken),
  `truncated`, `spanning_truncated`, `next_cursor`, `omitted_client_marks`. Jede Marke hat
  die Felder der Zeitleiste (Abschnitt 5.3).
- **Keine Namen und Adressen**: `router_name`, `client_name`, `text` und die Namen in `peers`
  sind immer null; die IDs bleiben. **Client-Marken fehlen ganz** (nur ihre Anzahl in
  `omitted_client_marks`): ein stabiles Pseudonym in einer Datei, die Home Assistant verlässt,
  würde die Bewegungen einer Person verknüpfen.
- **Harte Grenze** 5000 Marken je Antwort (`EXPORT_MAX_MARKS`). Mehr → `truncated: true` und
  `next_cursor`, als `cursor` mit demselben Fenster zurückschicken. Nichts fällt stillschweigend weg.
  Client-Marken werden schon in der Abfrage weggelassen (Review I): eine Seite füllt sich
  mit bis zu 5000 Marken ohne Client, statt dass Client-Marken die Seite verbrauchen.
  `omitted_client_marks` zählt die weggelassenen Client-Marken **des ganzen Fensters** (eigene
  und zugeordnete Audit-Einträge), auf jeder Seite gleich. Die Schleife über die Marken gibt
  alle 1000 Marken an die Ereignisschleife ab (`test_i_export_pages_fill_and_the_loop_yields`).
- **Audit**: Jeder Export schreibt vor der Antwort den Audit-Eintrag `time_machine.exported`
  (sicherheitsrelevant, Nutzer als Akteur, nur Zahlen: `marks`, `spanning`,
  `omitted_client_marks`, `truncated`, `window_s`). Lässt er sich nicht schreiben, gibt es
  keinen Export: 503 `refused`, `reason: "audit_unavailable"`.

Tests: `test_export_is_audited_nameless_and_for_admins_only`,
`test_export_limit_pages_with_the_cursor` (drei Seiten, keine Marke doppelt oder verloren).

## 23. Phase F: Sprungziele

Das Feld `ref` jeder Marke (Abschnitt 5.3) reicht zusammen mit `kind` aus. Es kommt **kein
neues Feld** an die Zeitleisten-Marken (die Panel-Fixtures bleiben gültig). Das Panel bildet
`ref.module`/`ref.type` so ab (Referenz im Backend: `tm_sources.JUMP_TARGETS`, `KIND_TABS`,
`KIND_NO_TAB`, `jump_target()`):

| `ref.module` | `ref.type` | Tab | Objekt |
|---|---|---|---|
| `core_audit` | `event` | nach `kind` (unten) | Audit-Eintrag `ref.id` |
| `core_audit` | `drift` | `config` | Audit-Eintrag `ref.id` |
| `config_manager` | `version` | `config` | Version `ref.version_id` |
| `security_center` | `incident` | `security` | Incident `ref.id` |
| `security_center` | `drift` | `security` | Drift `ref.id` |
| `security_center` | `timeline` | `security` | – (der Tab) |
| `time_machine` | `mark` | `timemachine` | – (der Tab) |
| `network_intelligence` | `event`, `incident` | **keiner** (NI lebt in den eigenen Ansichten des Panels) | – |

`core_audit`/`event` nach `kind`: `config_event`, `config_drift` → `config`;
`security_incident` → `security`; `rf_event` → `wifi`; `diag_finding` → `diagnostics`;
`traffic_anomaly` → `traffic`. Ausdrücklich **kein Tab**: `registry_event`,
`security_event` (Berechtigungen und Speicher des Kerns), `core_event`, `audit_event`. Die
Tab-IDs sind die des Panels (`config`, `security`, `diagnostics`, `traffic`, `wifi`,
`timemachine`). Eine unbekannte Kombination führt nirgends hin.

Die neuen Antworten `/state` und `/compare` tragen bei Incidents und Versionen zusätzlich
`target: {"tab", "object_type", "object_id", "version_id"}` oder null.

Test: `test_every_ref_the_backend_makes_has_a_target_or_explicitly_none` liest jedes
`ref_of(…)` im Paket (AST) und prüft, dass jede erzeugte Kombination in `JUMP_TARGETS` steht
und jede Audit-Art in `KIND_TABS` oder `KIND_NO_TAB`.

## 24. Speicher 1.2, Leistung, Grenzen (D bis F)

**Speicher 1.2** (`.storage/openwrt_router.time_machine`, `minor_version` 1 → 2, rein
additiv): `seen` (je Router höchstens 64 verfolgte Abschnitte mit Basis), `clients_cov`
(wann der Client-Recorder lief), `lost` (je Quote: bis wann Marken vor Ablauf fehlen). Eine
1.51.0-Datei lädt unverändert (die Marken bleiben, die drei Schlüssel fehlen). Die Zeit, die
1.51.0 aufzeichnete, ist danach **global bekannt** (ihre Abdeckung `coverage` bleibt), aber kein
Router war darin verfolgt (kein `seen`): Erreichbarkeit, Rolle, Uplink und Funk sind je Router
`not_observed`, außer was eine aufgezeichnete Marke selbst ergibt (ein laufender Ausfall: „nicht
erreichbar“), Clients `not_recorded`. `not_recorded` (global) ist nur die Zeit außerhalb jeder
Abdeckung. (Bis 1.52.1 stand hier, die Zeit davor sei `not_recorded`; der Test unten prüft das
Obige.) Beim nächsten Speichern wird sie als 1.2 geschrieben, und genau diese
drei Schlüssel kommen dazu (Test mit einer echten 1.51.0-Datei,
`test_a_real_1510_file_loads_unchanged_and_saves_as_12`). Seit dem
Review kommen hinzu, ebenfalls additiv: `lost_routers` (je Router: bis wann seine
Infrastruktur-Marken fehlen, Review J; nur geschrieben, wenn nicht leer) und in einem
`seen`-Abschnitt ein optionales achtes Feld (Zahl der Funks, die über einen Neustart aus
blieben, Review E; nur wenn > 0). Back to 1.51.0 (review confirmed): The file loads
without loss; the additional keys remain in the file until 1.51.0 itself
saves (then they fall away); after a new update, the time before is as above
globally known with unknown router values ()`not_observed`). When Time Machine is off: no reading, no
Write (unchanged).

The engine writes for this additionally (only when the Time Machine is switched on, without
Router call: Open/close section for each poll or Gap, new base after 24 h
(`REBASE_S`) or after a lost mark, if there is no radio missing and the topology
is established.

**Performance.** Conditions of both measurements: 15,000 marks (3000 channel changes, 2000)
Audit references, 10,000 client sessions, client history, calling the functions without HTTP,
VM 103 (Python 3.13), three runs each, "longest block" = longest distance without being delivered to the
Event loop.

| Query | 1 router, brands in 3 h ()`test_cost_of_state_compare_and_export_on_a_full_store`) | 64 routers, brands over 13 days, one section per router (export: `test_i_export_pages_fill_and_the_loop_yields[64]`; `/state`, `/compare` and “before”: unique with the test of the review, not in the suite
|---|---|---|
| `/state` | 8–9 ms (block 5–6 ms) | 6 ms (2 ms), at “now” 8–9 ms (5 ms) |
| `/compare` | 13–15 ms (first call), 12–13 ms (further); without `other_sources` 9–13 ms | 21–26 ms (first), 18–23 ms (further); window 13 days |
| `/export` before (status) `d39fd4c`) | 56–63 ms (7–9 ms) | 73–82 ms (18–24 ms), first page 1675 stamps, 4 pages |
| `/export` after | 22–26 ms (4 ms) | 27–29 ms (4 ms), a page with all 5000 brands without client |

`/compare` Lay `other_sources` first over the entire timeline (all brands also of the
own index in dictionaries, merge, sort, page of 500: 1 router 21–25 ms,
64 Router 29–48 ms. Since 1.52.0 it only counts (above). Gives an expensive cold first call
it does not (first call 1–5 ms over the next). Individual runs can be made by the
Memory cleanup of Python showing a longer block (as in the timeline, above);
The tests therefore count work, not time.

The tests check **counted work, no time** (a time limit holds on a shared work).
CI-Runner not; there the test for `/compare` once a block of 0.6 s: Python calls to the packet at a
Then, the quadrants and the full memory (at most 6 times, square would be about 16 times), which
most calls between two taxes on the event loop (maximum 100 000; today)
maximum 70 013, the search over the entire index in `MarkIndex.window`), the number of
Then, the full boot is filled with the boots and the boots are filled with the boots.
Run through the memory per response ()`Snapshot._take` Exactly once per brand, also at
Comparison. Each of these tests is ticked when one of the charges (snapshot,
Index reader, export) shuts down or a square step built in (once by hand)
tested. The marks are linearly run through once per query
(submission of all 2000 brands), after that per router and time only their own brands; nothing is
square in the number of marks. Hard limits: 64 routers, 100 intervals, 100 incidents,
100 versions, 500 clients per page, 5000 brands per export page.

** Known limits.**

- A return of the watch by more than 300 s makes the doubled span unknown and
  After that, do not pursue anything until the wall clock has overtaken the old time or a jump before the
  waiting time ended (for one hour return, i.e. about one hour without recording),
  `not_recorded`; Section 20.3.
- **Due to a clock jump, nothing will be deleted** (20.3). Stand the clock back and
  not presented (e.g. B. Start without RTC and without NTP, nothing will be tracked until the clock
  the old time reached: without upper limit, at worst as long as the clock back
  Then (until “Delete History”). A jump ahead in this time that the clock does not until the
  The old time brings, this only shortens by its size. The course before that is maintained;
  If the clock is presented, the time that the clock ran back remains unknown, and the rest
  Then, the day it was taken (usually up to a day). Did they last
  In the pre-stop section, the time until the stop remains unknown as in 1.52.0.
- **Radio permanently off** (second review, P2-2): As long as a radio is missing or off, gets
  a section no new base ()`REBASE_S`); if a corrected return falls into such a
  long period, the time until its end remains unknown, until the whole span of the
  Remove, for all storage ()`_clean_cut`). Open ()`TODO.md`).
- If the clock was set before the clock and was reset: As long as the clock was set before, nothing will be
  tracked (one minute 400 days ago: 400 days ago). What the line recorded before remains in the
  File and reads unknown ()`clock_shift`Until it is removed from storage. Ginger
  The watch is already on the start before (no jump seen before), the same applies. Consciously,
  documented exception of “true or unknown” (20.3), `_undoes`), in two ways: The clock
  is then re-introduced by exactly the same margin; or it has been deferred,
  while HA was out (the start found the rebound), and in the remaining waiting time comes
  Any major leap forward (e.g., B. a host that has been held longer than the rest of the
  waiting time. Then the new watch is considered correct, and the values of the earlier line read before
  known to a date that is too late around the old advance: real measurements with
  The date is incorrect, where 1.52.0 showed "unknown".
- Turns NTP the clock while HA is off, and presents a recorded jump in the
  twice the time (e.g., B. a jump by ten minutes two days before a start 400 days
  left behind), remains unknown all double the time, as long as it is in the storage:
  In the example, the entire process before the stop. At the start, it is not possible to see if the clock
  Line before the rebound (repeated)`_past_at_start` Used `_undoes` not. Deleted shall be:
  nothing. If NTP puts the clock in operation, the course is known.
- A jump whose mark is already older than 14 days (a line before that is more than
  14 days ran), does not protect twice the time from shortening (`_ahead_inside` See also
  not him.
- If the clock is more than 14 days ahead, delete the normal storage (it counts on the
  wall clock) on the next beat the real course before (so already before 1.52.1).
- Entries of other modules (audit protocol, configuration backups) that are placed in a line before
  dated, are further in the list of timeline.
- A 1.52.0 file in which the clock has already reached the time of the first run again,
  is not repaired.
- After an unclean stop, an uplink or role change may occur which the engine has before the
  last letter first saw and only after confirmed, missing in reconstruction
  (the mark is lost with the crash); the extended oracle finds this in individual
  Starting values outside the fixed ones. Open.
- Two radios on the same band: a channel change can be assigned to the wrong one if
  Both exchange the channel; the Oracle finds this at individual starting values with clock jump.
  Open.
- "Remove router" makes the history of routers unknown, whose brands it as a peer
  called; client and fleet brands to lift with it `lost` for everyone.
- “Forget the client” lowers previous client numbers without marking.
- A client above the daily limit makes the client list `partial`Until he has another
  Session; this can last the rest of the day and beyond.
- The versions are the latest *retained* (thinned out), not necessarily the `at`
  current configuration.
- No WAN state at the time (your own course does not hold it).
- The export does not contain client history.
Panel: Section 25.

## 25. Panel for D to F (1.52.0)

`_PANEL_VERSION` `20261126-timemachine9` (1.52.1: `20261127-timemachine10`, 1.52.2:
`20261127-timemachine11`). The panel reads the routes `timeline`, `sessions`,
`state`, `compare` and `export` And it adds nothing. Files under
`frontend/topology/src/enterprise/timemachine/`: `tmState.ts` (Determining the answers),
Reducer, text and values in words, lines of comparison, jump targets; without React,
`TimeMachineState.tsx` (Views of "State" and "Comparation" with their containers), `tmUi.tsx`
(common parts: frame, error box, brand, client shortcut, jump button, contexts)
for jump and client filters, `TimeMachineView.tsx` (timeline, sessions, switches),
Export, text tables in `tmTexts.ts`.

### 25.1 Switchover

“Timeline | State | Comparison | Client Sessions”; Client Sessions only for
Administrators ()`hass.user.is_admin`). A view is only hung on the first opening,
Charges only as long as it is visible and maintains its state when switching. At 360 px two
Rows with two chips each (rows)`flex: 1 1 calc(50% - 3px)`40 px high, at 768 and 1280 px one
Series (32 px). Test: `tmRender.test.mjs`, ‘the four-chip view switch ...’.

### 25.2 State of the state

Field `datetime-local` (local time, seconds, default now), “Now”, “−1 h”, “−24 h”,
Router selection. Opening the view immediately loads with the pre-occupied fields, an input
after 400 ms (ms)`loadDelay`, `TM_DEBOUNCE_MS`And then, when they are back, they will be on a hidden side.
is visible. Before the first answer is “State is loaded ...” or ‘Comparison’ means:
loaded ..."; the note "Select a time. " / "Select from" and "Until"" only if a
field is really empty ()`waitingBody`; 1.52.1, until then he was in the break before the first
Loading under pre-occupied fields. In the case of "Now" the view asks `at = jetzt − 1 s`
(no future due to a clock deviation), sets the field to exactly this time
(`stateLoadAt`; Heading and field always match, even after returning to the
View) and reloads at most every 60 s as long as the page is visible; under “Now” is
the value of the field itself does not give rise to loading. Answers to an older query
rejected.

**Empty field after a response (1.52.2, owner’s decision):** Until 1.52.1 remained
the old result if a field has been emptied afterwards: `load()` Returned without action
And the Reducers knew no empty space. Now the hint is immediately (“A time”)
Then choose. Choose "From" and "Tos" instead of the old result (`StateScreen` /
`CompareScreen` Test test `waitingBody` also in response, and after the input pause deleted
the action: `clear` Both Reducers ()`stateReducer`, `compareReducer`) the result and increases
`seq`Then, the answer is rejected, and the answer is rejected.
loading)’. A field with a skipped time is not empty: it continues to show its
own mistake, the action `clear` Then, the old one is removed (decided).
This PR: it no longer belongs to the field. Whether a shop empties or asks, they decide
Pure functions `stateLoadStep` and `compareLoadStep` (action) `clear` or `start` and which
Request); both containers send their action immediately and without condition (a test holds
the source code, the containers do not run in the tests without DOM. Loading when opening, 400 ms pause when typing and
Loading a hidden page as soon as it is visible, remain as in 1.52.1.

Local time at a time changeover ()`parseLocalInput`, Tests with Europe/Berlin: A time
The skipped hour is not a time, but a mistake in the field (“This time gives”)
it is not charged because of the time change; it is not loaded; one of the double hour applies
as their first occurrence, including ‘This time is twice due to the time changeover’;
The same applies to "From" and "Until" of the comparison.

- `known: false`Only one box, “For this time, no state is known.”
  Reason sentence ()`GLOBAL_REASON_TEXT`), no router cards.
- Router cards: Accessible, reel, uplink, radio. A value with `reason` is "unknown" with
  the reason ()`STATE_REASON_TEXT`), muted and without color; a value that the server despite
  Then the reason is rejected. ‘not reachable’ in warning colour and as a word, `derived`
  with the badge "derived" (tooltip). Uplink `null` It means “no upstream router”.
  Radio (radio)`radiosView`): a reason is given only once (the block "unknown" with reason, afterwards
  only “incomplete” if the reason is the same; `partial` with `not_observed` ‘name’ means:
  “Not all radio modules are known: one thing remained over a restart.”
  `unreadable` (traffic, radio usage, versions, incidents) means “could not read”
  Become.'' The reason `clock_shift` The phrase “The watch from Home Assistant is”
  This time occurs twice over the course of time. and the short text
  Jumped back, time double. Uplink and role change with parameters `since` Show
  “First seen HH:MM:SS”.
- **Deactivated router** (1.52.2,) `entry: "disabled"`, `disabledView`: Is to this
  When he was not known, only because nothing was observed (Attainable,
  Role, uplink and radio unknown, any reason `not_observed`), shows the card instead of the
  four lines “unknown · no value observed yet” a line “disabled · in Home”
  Assistant turned off, nothing known at this time. Are values known (he was)
  turned on at that time) or has an unknown value another reason (`evicted`,
  `observation_gap`, `clock_shift`, ...), the card stands as otherwise with these reasons, with the
  Badge "currently deactivated" on the name (Review 1.52.2: another reason is its own
  Fact. Without the field (answer until)
  1.52.1) is not a router deactivated.
- Marks with date in the time column ()`MarkRow` with `start`: ongoing failures and gaps,
  Block “Run since before the time window” `tm-mark--start`: Time column 9.5em instead
  5em, from 920 px width of the list (container) `tmlist`) Cards. A structural test in
  `tmRender.test.mjs` checks through the cascade each rendered mark with date (column and
  Cards from 920 px); with the old rule (on `.tm-spans` He is bound for the failures
  of the state red.
- sections: ongoing failures and gaps (brands as in the timeline), open incidents,
  Traffic and radio usage of the hour (WAN reasons without own text: "no measured values in")
  of this hour), for administrators configuration versions and connected clients (number
  per router, lines with client, router, band and "since", "Further load" with
  `clients_cursor` and the same `at`). Non-admins never ask for `clients_cursor`.
- Error in words, the 400 errors of `at` in the field.
- "Show in the timeline": timeline with its own window `at ± 30 min` (upper limit)
  At most now + 1 s.

### 25.3 Comparison

“From”/“To” (default: the last 24 hours), quick dial, router selection; no
Automatic reloading. Error of `t1`, `t2` and the window (empty, more than 14 days) on
Field. For each router, a table “Fit | Before | After” (`role="table"`less than 560 px
Width of the list of cards. `changed` with "changed", clients additionally "from 2 to 1 (−1)",
`same` behind ‘Showing the unchanged(s)’, `unknown` without color with ground. Is one side
`known: false`, a hint tape with their reason, and the cells dependent on it are
unknown.

**Each cell is the value of its side (1.52.2).** Built up to 1.52.1 `compareRows` the lines
Of `changes`If a page was unknown, the known page was also there as "unknown" (an
known uplink zero became "unknown"; a radio block with an unknown page was a
The line “radio unknown” in both columns) and both cells had the same reason (often the
The other side or none. Found after an update of 1.51.0: “Before” in the time of
1.51.0 (`not_observed`), “After” now; “State” showed the values for the same time.
Now take `compareRows` each cell from `before.routers` FIG. `after.routers` the reply;
with the same views as ‘State’ (`reachableView`, `roleView`, `uplinkView`,
`radiosView`/`radioView`), and every unknown cell has the reason **of its side
(`beforeReason`, `afterReason`). Radio: one line per radio of the pages whose list is known
(a funk that the complete list of a page does not have: “unknown” · at this time)
not seen; an incomplete list instead gives its own reason; only if
Both lists are unknown, one line of “funk” with the reason for each page. A list of: `partial`
with `not_observed` without entries has no reason of its own; its cell bears the sentence “Not”
all radio modules are known: ..., no unknown cell is there without reason. Unchanged radios are now also behind “Showing the Unchanged”. One line
with an unknown side `unknown` and never a change; whether both known sides
`same` or `changed` The server continues,`changes`, about a width according to “funk”
to’. Exception “Achievable”: The server only compares true/false, the cell also says
‘(LAN)’ (`cause: lan_down`); say both known cells different, is the line
`changed` and counts as a change. Without a block (a response without blocks or a router that is in
If there is a block missing, the path is `changes`; an unknown cell is called
`from_reason` FIG. `to_reason` of the server, without these fields the reason of their page such as
so far. `_radio_diff` There are no reasons for each side. The
Summary counts exactly the rows of the tables (‘No known change’; n characteristics)
are ..." = number of lines `unknown`).

**Deactivated router (1.52.2).** A router with `entry: "disabled"`from which to both
time is not known because nothing was observed ()`disabledView` `only` on both sides
Pages, see 25.2; `compareRouters`), is not among the differences, counts
not in ‘n characteristics ... unknown’ and not as ‘router without distinction’; this includes ‘1’
Router is disabled and not listed; at both times, it is none of
(several: “n routers are ...”). Is it known at one time (previously)?
switched on) or an unknown value has a different reason than `not_observed`, stands
its table as usual, with the badge "currently deactivated". If they were not without them
the sentences “Nothing has changed between these times” are listed in the router.
“The states...are the same;...” due, the summary instead says “About 1”
The deactivated router is not known; otherwise nothing has changed between these times.
(several: “via n deactivated routers...”; with events: “...; otherwise the
States were the same at both times, and there were events in between.
`disabledSummaryText`, texts in `tmTexts.ts`), never a sentence about routers, of which none
is known.

Including “Events in between” (number by type, “Show in timeline” with
the window, `t1`–`t2`, maximum 14 days), incidents, for administrators
Configuration changes (versions are counted; the backend does not provide a number of changed versions)
settings. `changes.other_sources` (Entries of other modules with `t1 ≤ ts < t2`)
is under ‘Events in between’ as ‘N entries from other modules for this purpose’ (`truncated`:
‘at least n’; `unreadable`It says, “Whether something happened in between is unknown.”
One source could not be read. and Not read: <Namen aus `SOURCE_TEXT`>. (several):
“Several sources could not be read.” Is the field missing or is it `off`, it is
also unknown (“The other modules were not read”). Summary: ‘Between’
Nothing has changed in these times, only if both sides are known, no
Unknown or modified feature, no brand, incident and version in between
is located and `other_sources` `ok` with `count` 0 and without `truncated` is; if it is unknown, stands
the sentence to the unknown; otherwise, "The states at both times" are
Then there were the same things, and in between there were events, and then there were the characteristics that changed.
known change; n characteristics are unknown at any time. `unavailable`
As in the state, call the reason in words.

### 25.4 Timeline: own window, client filter, export

- Fifth window state "Own window", displayed as "Window: TT.MM". HH:MM – HH:MM
  (over midnight with both data) with “x” back to 24 hours; no automatic
  Reloading.
- Client filter (administrators only): Select "client" from the clients of the loaded
  Trademarks, sending `client=tmc_…`; a click on a client shortcut sets the filter. For
  Non-admins, a set filter is never sent ()`askedFilters`).
- Export (administrators only): "Export", then confirmation in the tab
  (`role="alertdialog"`) with the sentence “The export contains the marks of the chosen
  Time window without names and without client history. It will be recorded in the audit protocol.
  The answer is loaded via the existing Fetch with Bearer header and as a blob
  stored (in German)`openwrt-router-time-machine.json`, other pages `…-2.json` etc.); no
  Tokens in a URL. Same window and same filter as the timeline, but without
  `spans` and `client` (The route rejects both). In case of `truncated` ‘Other page
  exporting with `cursor`. 503 `audit_unavailable`“Export not possible”: The
  Audit protocol is not available.; 403 and 5xx as usual.
- The confirmation is a modal dialogue ()`aria-modal`, `aria-describedby` to the sentence:
  Opening is the focus on “Cancel”, Escape breaks off, Tab and Shift+Tab remain
  its buttons, after closing the focus goes back to “Export” (while)
  Export `aria-disabled`, not `disabled`So that it remains focussed. Logic as
  Pure functions `dialogKey` and `dialogFocus`. Reading the focused button `activeIn`
  From the root of the dialogue ()`getRootNode()`), because the panel is located in a shadow DOM, where
  `document.activeElement` only the shadow host (previously Tab did not run there in the circle);
  Browser check. After export, it shall be stated that:
  `omitted_client_marks` > 0, “n client records are not included” (the number applies to the
  whole window and is the same on each side.
- Focus after one click (second browser check): The dialog has `tabIndex={-1}` (not in the
  Tab order); clicking or tapping on its text focuses the dialogue itself, its
  Keep keys with him (previously the focus fell on) `<body>`, Shift+Tab left the dialogue,
  Escape did not work. The focus is still `<body>` (Click on a place without a place)
  Focus outside of dialogue, listening `keydown` on the document, as long as the dialogue is open,
  and apply the same rule ()`focusLost`: nothing focused in the root of the dialogue and
  `document.activeElement` is: `<body>`); a real focus elsewhere leaves it alone.
- Export without brand (second browser check): Does the answer neither `marks` still `spanning`,
  the panel does not store a file and says why ()`exportEmptyText`, `exportStep`): ‘Nothing is
  export, no file was saved.“ and behind it per answer „The time travel is running
  Not at all. . . . “The stored history is still loaded; please again”
  try. ()`unavailable`, table `EXPORT_UNAVAILABLE_TEXT`“The Time Travel is”
  switched off ()`off`) or “In the selected time window there is no filters with the selected filters”
  exportable marks.’ (`ok`; in the case of `partial` “At least one source was not left behind.”
  For omitted client brands, “n client entries are never exported.” One
  later page without brand: “No more brands, no more file”
  The audit will note an empty `ok`Export continues (backend unchanged).
- Client abbreviations: `title` „<Name> · tmc_...", without name only the pseudonym. The client filter is
  below 600 px at least 24 px high and has the focus ring of the tab at any width.

### 25.5 Jumps

The button "In the tab" <Name> open →" is to brands (from) `ref` and `kind`, table
Section 23, copy in `tmTexts.ts`: `JUMP_REF_TAB`, `JUMP_KIND_TAB`, `JUMP_OBJECT`) and on
Incidents and versions of `/state` and `/compare` (from) `target`, checked: known tab,
identifiers according to their model. No button without destination, for time travel itself or for
a tab that the user does not have ()`isEnterpriseTabAvailable`). The jump goes over the
Registry (registry)`openEnterpriseTab`): `EnterpriseView` Change the tab and set the focus
Then the idols will read the idols from their first reading. `peekEnterpriseEntry` and deletes it.
Entry with `clearEnterpriseEntry`.

| Target tab | Effective |
|---|---|
| Security Center | selects the incident ()`object_type` `incident`); Drift and timeline only open the tab |
| Configuration | chooses the router of the version (not the version) |
| WiFi Intelligence, Network Diagnostics, Traffic Analytics | Open only the tab |
| Topology | no link: the topology knows the identifiers `rtr_…` not |

Without entry, start Security Center and configuration as before (test, even with a
Entry for another tab. Python test `test_tm_panel_texts_v1520.py`: each table of
Panels against `JUMP_TARGETS`, `KIND_TABS`, `KIND_NO_TAB` and `_OBJECT` in both directions,
Each tab has a registered panel tab with the same title, each reason and condition with text.

### 25.6 Long Names

In narrow columns, names without spaces change between letters. In lines
(Timeline, Block, Sessions, State Clients) are the router and client names
maximum of two lines, the full name in `title`; in cards all.

### 25.7 Test data and tests

`tmFixtureState.json` are real answers of the routes (admin and user), written by
`tests/test_tm_panel_fixture_v1520.py` (newly produce with) `TM_WRITE_FIXTURE=1`).
`tmFixtureCompare.json` (1.52.2) are answers from `tm_state.async_state` /
`async_compare` (the bodies of the routes) from a world with three routers after the update of
a 1.51.0 file, a restart and polls, Router 3 disabled, Router 2 behind Router 1,
then router 2 failed and deactivated; written by
`tests/test_tm_compare_display_v1522.py` (also included) `TM_WRITE_FIXTURE=1`). JS tests:
`tmState.test.mjs` (logic and client with simulated fetch), `tmRender.test.mjs`
(Representation of all states of both roles, jumps, foreign tabs, the two structural
style tests on all screens of new views, `tmLayout.test.mjs`.

The tab was checked before the merge headless in Firefox at 360, 768 and 1280 px (test server)
with replicated answers. The panel does not have its own bright design and remains in the
The light HA theme is dark. **Not checked:** in a real instance.
