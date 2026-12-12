[English](self-healing.en.md) · [Deutsch](self-healing.md)

# Self-Healing (Phase 7, Status C2: Write path built for a released dnsmasq restart, blocked by the delivery bar; only Observe is delivered)

> **Status C2 (C2-A to C2-I, plan `docs/plans/2026-12-06-self-healing-c2-schreibweg.md`):**
> The writing path for **an** admin-enabled dnsmasq restart is in the code
> complete:
>
> - `heal_executor.py` is the only caller of `api.restart_service_typed`.
> - The engine checks in advance, releases, executes, checks and writes the final state
> permanent.
> - `heal_views.py` has the writing admin routes.
> - The Self-Healing tab shows mode, pre-check, escalation and pending release.
>
> **It will not be delivered:** The delivery bar `heal_engine.WRITE_PATH_RELEASED:
> Final = False` (code constant, no option) blocks every writing route, everyone
> Engine entry, the gate before the router call and the executor itself. Self-healing changes
> Nothing on a router at this point.
>
> The overall overview of the writing process is given in **Section 18**: Process, states, routes,
> Rights, bars, hardware acceptance and limits. Sections 1–17 describe the building blocks
> packages B to L2. Where they still say “Plan (C2)”, Section 18 applies.
>
> Since C2-F, `heal_guard` writes button and switch presses as `self_healing_manual.action`
> under the own module `self_healing_manual` (K1-7). The rings hold 1200 or 500 + 800.
> The security veto only counts finds from severity `warning` (K1-6). Since C2-H stands
> `self_healing.` to `core_models.MODULE_EVENT_PREFIXES` (K1-4).
>
> Since C2-I, the engine fills the documents for Playbook A in the company itself: diagnostic chain, WAN
> and “more than just time” come from existing poll and module data, without new ones
> Router call. The DHCP pool lock no longer applies. The router message “dnsmasq
> switched on, but not running” is considered a confirmed cause (user’s decision).
> The human confirms the saved configuration with the mandatory check mark and “no dependents
> Router” and “no dependent clients” are derived. **On an access point without a pool
> This creates a proposal that can be released**
> (`requires_approval`); it remains blocked on the gateway with DHCP pool. It is only executable
> when the latch is open (18.9).

<!-- Entwicklerdoku zu Phase 7 „Enterprise Self-Healing & Automated Remediation“, Stand
     Release 1.53.0 (2026-11-30): alle Pakete von 1.53.0 sind auf main gemergt (B, C1, D, E,
     F, X, G, H, J, K2, K1, I, L1, Nacharbeit des Tabs; Tabelle in Abschnitt 15). Die Zeilen
     „Stand heute“ der einzelnen Abschnitte beschreiben, was das jeweilige Paket brachte; was
     nicht in 1.53.0 ist, steht dort als Plan (der Schreibweg C2: Abschnitt 18). Gebaut sind heal_model.py
     und heal_store.py (Paket B), die Kennung `rem_` in core_models.py, seit Paket C1
     heal_engine.py, heal_views.py, der Modulschalter `self_healing_enabled` und die
     Verdrahtung in __init__.py, config_flow.py und diagnostics.py, seit Paket D
     heal_catalog.py und heal_policy.py (reine Logik), seit Paket E heal_preflight.py
     (Vorabprüfungen und Sammler, nicht angebunden), seit Paket F heal_playbooks.py (reine
     Logik, noch nicht aufgerufen), seit Paket X (Branch feature/self-healing-x) entscheidet
     die Engine über heal_policy.gate (PolicyDecider), seit Paket G (Branch
     feature/self-healing-g) liest heal_config_link.py den Configuration Manager (nicht angebunden), seit Paket H
     heal_verify.py (Prüfung nach einer Reparatur mit Sammler, reine Logik, nicht angebunden),
     seit Paket K2 (Branch feature/self-healing-k2) laufen die vorhandenen Knöpfe und Schalter über
     heal_guard.py (Router-Sperre und Audit, Abschnitt 10.3),
     seit Paket K1 (Branch feature/self-healing-k1, 2026-11-28) gibt es heal_journal.py (Audit,
     Bus-Ereignis, Signal) und heal_entities.py (nur lesende Entitäten) und das Security-Veto
     als Fakt der Engine, seit Paket I (Branch feature/self-healing-i, 2026-11-30)
     heal_escalation.py (Schutzschalter, Flotten-Pause, Eskalation aus den Datensätzen; die
     Engine liest es nur).
     Release 1.59.0 (2026-12-06) bringt aus dem Plan docs/plans/2026-12-06-self-healing-c2-schreibweg.md
     die Pakete C2-A (api.restart_service_typed und async_session_access, noch ohne Aufrufer),
     C2-B (heal_store Minor 3 mit Abschnitt `extensions`, Downgrade-Verhalten im Docstring
     von heal_store) und C2-C (MemoryFactsProvider in heal_engine liest Vorabprüfungen,
     Configuration Manager und Playbooks aus dem Speicher; `plans` hat den Block `preflight`).
     Weiter nur Observe: kein Router-Aufruf, nichts wird ausgeführt. Die Abschnitte unten sind
     für C2 noch nicht im Einzelnen nachgezogen; maßgeblich ist der C2-Plan.
     Aussagen zu B, C1, D, E, F, X, G, H, K2 und K1 sind am Code gelesen und mit tests/test_heal_*_v1530.py geprüft
     (FakeDisks, ein Test schreibt eine echte Datei mit HAs Store; die C1-Tests mit dem echten
     Network-Intelligence-Motor der P6-Tests und dem echten api/Coordinator aus
     tests/full_router_kit.py); nicht auf Routern,
     nicht in einer laufenden HA-Instanz. Alles andere in dieser
     Datei ist **Plan** und als solcher markiert: Jeder Abschnitt hat eine Zeile
     „Stand heute“. Keine IPs, MACs, Hostnamen, Client-Namen, Passwörter oder Tokens;
     Router-Kennungen in Beispielen sind Platzhalter. -->

## Content

1. [What it's about and what's here today](#1-what-its-about-and-whats-here-today)
2. [Module structure](#2-module-structure)
3. [Data Model](#3-data-model)
4. [States and Transitions](#4-states-and-transitions)
5. [Storage, Reboot, Limits, Versions](#5-storage-reboot-limits-versions)
6. [The One Safety Chain](#6-the-one-safety-chain)
7. [Closed Catalog of Promotions](#7-closed-catalog-of-promotions)
8. [Playbooks A-G](#8-playbooks-a-g)
9. [Decision and Confidence](#9-entscheidung-und-konfidenz)
10. [Modes, Maintenance, Loop Protection](#10-modi-wartung-schleifenschutz)
11. [HTTP API, Entities, Events, Services](#11-http-api-entitäten-ereignisse-dienste)
12. [Time Machine, Audit, Security Center, AI Advisor](#12-time-machine-audit-security-center-ki-berater)
13. [Self-Healing Center Dashboard](#13-dashboard-self-healing-center)
14. [Threat Model](#14-threat-model)
15. [Work packages and releases](#15-work-packages-and-releases)
16. [Owner's decisions and outstanding questions](#16-owners-decisions-and-open-questions)
17. [Testing and what is not tested](#17-tests-and-what-is-not-tested)
18. [The C2 writing path at a glance](#18-the-c2-writing-path-at-a-glance)

---

## 1. What it's about and what's here today

Self-Healing is intended to **explain** disruptions that Network Intelligence recognizes as an incident
**suggest** suitable repairs, **check** them before each step and only at the very end –
and only within narrow limits – **execute**. The first rule: a failed repair should never be done
cause a greater outage than the fault itself.

**Honestly:**

- **There is no automatic rollback.** There is no confirmed commit in on the routers
  Use, there is no watchdog and no second access route. The rollback states
  are in the model so that the process is fully described; It doesn't make it reachable
  Production code, and the only mechanism type in the model is `none`
  (`RollbackMechanism.NONE`).
- **Restoring a configuration is just a test run.** The Configuration Manager
  can plan and verify a recovery (`async_prepare_restore`), but not
  execute; Self-healing doesn't change that.
- Self-Healing should therefore only carry out actions whose failure remains **limited**: one
  single service restart that does not change any configuration (Writing path C2, Section 18). Everything,
  Whatever changes configuration, interfaces or firmware or restarts the router remains
  a recommendation or is modeled and blocked.

**As of today (package C1, Observe only):** There is the data model with the state machine
(`heal_model.py`), the memory (`heal_store.py`), the identifier `rem_`
(`core_models.REMEDIATION_ID_PREFIX`) and since C1 the **Engine** (`heal_engine.py`, section
2.1) with **reading routes** (`heal_views.py`, section 11). After the update the module is on
(one switch for the entire fleet in the options, `self_healing_enabled`): The engine
starts with the first router entry, listens to the incident reports from Network
Intelligence and reports a root incident on exactly one router
Data record that runs until “PROPOSED” and stops there. There are
**no router call, no write path, no service, no entity, no bus event**
and no new unique_id (entities, event and unique_ids came with package K1, see below).
The file `openwrt_router.self_healing` is created with the first
Record (delayed) and at the latest when the engine stops.

**As of today (Package D):** There is also the closed catalog (`heal_catalog.py`,
Section 7) and the Policy (`heal_policy.py`, Sections 9 and 10): Risk by Context,
Confidence value, the five results, modes and allowlist, loop protection decisions. Both
are **pure logic** without HA import, without router call, without time source and without
Execution route. Package D also doesn't change anything for users.

**As of today (Package X):** The engine decides on the policy: `PolicyDecider`
(Section 2.1) builds a `DecisionInput` from the context of a data set and asks
`heal_policy.gate`; the data record carries the decision of the gate itself (value, rules,
risk). The engine shows the mode of the policy (Hold and Fleet Pause: Observe). Next
Nothing works as PROPOSED, nothing is executable, no router calls are made.

**As of today (Package E):** There are also the thirteen preliminary tests (`heal_preflight.py`,
Section 7.1) with a collector that only reads what is already in memory (no router call,
no poll), and the facts for `RiskContext`/`IncidentFacts`. Nothing calls them yet; her
later only show “what would block”. Today, no writing action passes the exams
(Rights not checked, everything except `service.restart` blocked in the catalog). Package E also changes
nothing for users.

**As of today (Package F):** Playbooks A-G are also available as versioned data with matcher
and Analysis (`heal_playbooks.py`, Section 8). A playbook organizes the cause of a
Root incident, fills `IncidentFacts` together with `cause_outside_router` and hits at most
a service restart (dnsmasq, odhcpd) to release; everything else is a recommendation.
Pure logic, no router call, not yet called by the engine; for users changes
nothing happens.

**As of today (Package G):** There is also a connection to the Configuration Manager
(`heal_config_link.py`, Section 7.2). It reads the version index of the core in memory and the
Comparison of two **saved** versions and provides the facts for Playbook F (documented
Change, areas, time, backup for the plan) and the backup facts of the preliminary checks.
No router call, no restore, no test run; the engine doesn't call it yet.

**As of today (Package H):** In addition, there is the inspection after a repair (`heal_verify.py`,
Section 7.3): It compares two snapshots (before the action, after the waiting time) and
classifies the result into one of the five classes of the model. The unknown never counts as
Success, any measured deterioration wins, and without executed writing that is
only good result “fixed itself”. A collector builds the snapshot only from that
Memory (no router call). Pure logic, not yet called by the engine; for users
nothing changes.

**As of today (Package K1):** Self-Healing is visible and understandable, further **only
Observe**. There are also seven reading fleet entities and one “self-healing mode” sensor each
Router (Section 11, `heal_entities.py`), the bus event `openwrt_router_remediation_event`
(Section 11) and one audit entry per state change about the audit of the core with the prefix
`self_healing.` (Section 12, `heal_journal.py`). Open detections of the Security Center are
a **Fact of the Engine** (Section 12): an open detection is called Not Safe, a Security Center,
that is off or not ready is called unknown and therefore blocks any writing. None
additional router call, no button, no switch, no service. With the module is created
none of these entities; existing ones are removed from the entity register when power is turned off.

**As of today (Package I):** There is also `heal_escalation.py` (Section 10.4). It will be **to
Runtime loaded**: the engine imports it (call chain `__init__` → `heal_engine` →
`heal_escalation`, which only imports `heal_catalog`, `heal_policy` and `heal_model`;
`heal_preflight` and `heal_verify` remain uncharged). It derives from the records and the
Loop protection, which is blocked by a circuit breaker, a cooldown or a fleet pause
**would**; The route `plans` mentions this as the reason for the blocking, the overview shows it to administrators.
Nothing is saved or executed; for users only the display changes.

## 2. Module structure

The plan is to have **one** instance for the entire fleet per HA installation, wired like security
Center and network diagnostics (at the end of `__init__.py` to `async_setup_entry` and
`async_unload_entry` laid; the first entry creates it, unloading the last gives it
free).

| File | Type | Task | As of today |
|---|---|---|---|
| `heal_model.py` | pure (without HA) | States containing a transition table, `RemediationAction`, restart rule, loop protection data, settings, maintenance window; `transition()` is the only way to change a state | **built** (Package B) |
| `heal_store.py` | async | Store `openwrt_router.self_healing`, Writing Before Acting, Boundaries | **built** (Package B) |
| `heal_catalog.py` | pure | closed list of typed actions, parameter check, rollback statement per action | **built** (package D) |
| `heal_policy.py` | Pure | Risk by Context, Confidence Value, the Five Results, Modes, Allowlist, Cooldown, Circuit Switch and Fleet Break as Decisions | ** Built** (Package D); since Package X calls the Engine `gate` and `effective_mode` Over `PolicyDecider` (Section 2.1); `record_outcome` Calling `heal_escalation.apply_outcome`It is stored with C2.
| `heal_escalation.py` | pure | Escalation: what counts an output, circuit breaker per key (open, half open, closed), cooldown, fleet break, what waits for an administrator – built from data sets and loop protection | **built** (packet I, section 10.4); loaded at runtime, the engine reads it for context, `plans` and overview, stores nothing.
| `heal_preflight.py` | pure + collector | thirteen preliminary checks from existing data, **no router call**; facts for `RiskContext`/`IncidentFacts` | **built** (Package E, Section 7.1); engine and routes are not yet called |
| `heal_playbooks.py` | pure | Playbooks A–G as versioned data, matcher (incident → one Playbook at most), analysis per Playbook, `cause_outside_router`, German texts | **built** (Package F, Section 8); the engine does not call it yet; since Package G, the F-Plan names all the changed areas and `restore_executable: false` and is re-examined in every change.
| `heal_config_link.py` | pure + collector | Version index and comparison of two saved versions → `ConfigFact` for Playbook F, backup facts and `service_config_unapplied` for the preliminary checks, `config_change_24h`; **no router call** | **built** (package G, Section 7.2); not connected to the engine |
| `heal_verify.py` | pure + collector | check after a repair: the five result classes from two snapshots, assignment to the action, waiting times on the security watch, binding; collector only from memory, **no router call** | **built** (package H, section 7.3); the engine does not call it yet (connection I/C2) |
| `heal_engine.py` | async | Expiration, Locking, Queue, Timer, Restart | **built** (C1 to PROPOSED, Section 2.1; Pre-check, Release, Execution, Re-check and Admin Steps since C2, Section 18) |
| `heal_views.py` | HTTP | Routes (Section 11) | **built**: reading routes (C1), writing admin routes (C2-E, C2-H; Section 18.3) |
| `heal_journal.py` | HA | Audit entry per state change, bus event, signal to the entities; no router call | **built** (package K1, sections 11 and 12) |
| `heal_entities.py` | HA | only read entities (sensors, binary sensor) from the engine's memory | **built** (Package K1, Section 11) |
| `heal_executor.py` | async | **the only module that writes to a router** | **built** (C2-D1; checks the latch itself since C2-H) |
| `api.py` (Supplement) | – | `restart_service_typed(name)` with fixed roster | **built** (C2-A) |
| `frontend/…/enterprise/selfhealing/` | TS | Self-Healing tab | Plan (J) |

Names (taken from draft): Module `self_healing`, files `heal_*.py`, store key
`openwrt_router.self_healing`, audit prefix `self_healing.`, routes under
`/api/openwrt_router/enterprise/selfhealing/v1/`. The store key is in
`heal_store.py` (not in `const.py`), like Time Machine; since C1 are in `const.py`
the option key `self_healing_enabled` (standard on) and the `hass.data` keys
Engine and the bound routes. Since package K1 there is audit prefix `self_healing.` and
Module name `self_healing` in the audit (`heal_journal.EVENT_PREFIX`, `MODULE`; package K2 uses the same
Module names with the narrower prefix `self_healing.manual.`); they are not in
`core_models.MODULE_EVENT_PREFIXES`, but are registered when binding to the core, as in
the Time Machine. `rem_` is the identifier of the records, not the audit prefix.

### 2.1 The Engine (Package C1)

**CV** like the Time Machine: `async_setup_self_healing` (at the end of
`async_setup_entry`, the entry is then in `SETUP_IN_PROGRESS`) is generated by the engine with the
first non-deactivated entry as long as the switch is on; the switch is activated after that
Waiting for the lock read again. `async_release_self_healing` (after
`async_unload_entry`) stops it with the last one. If unloading the base entry fails,
As with the Time Machine, the router remains in the engine (HA sets `FAILED_UNLOAD`, parts run
continue until restart); the engine only acts on entries in state `LOADED`. The
Option switch only accepts entries that are `LOADED` and runtime data with coordinator
have. Without real configuration directory (`hass.config.config_dir` no string,
for example a replica `hass`) no engine and no memory starts; that will happen once
Instance warned. Errors stay there, are only logged with their type, and a router entry
never fails because of self-healing. The options flow writes the switch to all entries
and switches the running engine directly (without reloading); If an entry says “off”, the module is
from (the stricter reading). Off means: no engine, no memory, no listener, none
Timer, not route.

**Start:** Load memory (the restart rule runs first, section 5), then the
Listener on `openwrt_router_incident_event` (a `@callback` method, not a lambda), the
Timer every **300 s**, binding to the core (router registry; if the core is missing, try it
every beat again) and a comparison with network intelligence. Every router added
compares again.

**The message is just a trigger** (Review PR #78). `openwrt_router_incident_event` can be in HA
everyone fire (one automation, another integration); via the REST and WebSocket API
Fired reports originate from `remote` and are only counted
(`skipped_remote_event`). The engine only takes the incident identifier from a local report;
She reads the condition, router, type and cause from the Network Intelligence incident itself.

**An Incident, Step by Step** (`handle_incident`):

1. Only reports with `state` `opened`, `reopened` or `resolved`, an incident identifier of
   Count 1 to 64 characters and, if present, `entry_ids` as a list of strings;
   everything else is counted (`skipped_bad_event`, without warning) and discarded.
2. Network Intelligence not loaded: nothing (`skipped_ni_unavailable`). Does it know the incident?
   not: nothing; `skipped_unknown_incident` and `incidents_seen` count an unknown one
   Identifier only **once** (noted in a limited list, 1000; Review PR #81), so
   Messages with fictitious identifiers do not drive a counter. The list is a window, not one
   Blocking: after 1000 more different unknown identifiers, the oldest one falls out and
   counts again next time. Anyone who sends a lot of made-up identifiers drives up the counters
   i.e. at most one per identifier and window, not per message (second review PR #81;
   deliberately without any code changes). Reports about someone you know
   Incidents continue to count per report in `incidents_seen`. Solved or ignored according to Network
   Intelligence: close the records (below). Confirmed (`acknowledged`): not a new one
   Data set, one remains open.
3. Module in memory off (`settings.enabled`): nothing (`skipped_module_disabled`).
4. A new record only if Network Intelligence reports the incident for its **current**
   Self-reported opening (`NetIntelligence.announced_reopen_count`, stored in NI):
   Root, after the calming period, from `notify_min_severity`, not only on routers in the
   Maintenance. Nothing else (`skipped_not_announced`).
5. Is he a quiet child (`net_rules.suppressed_child`): nothing (`skipped_child`).
6. Exactly **one** router: the routers of the incident in Network Intelligence excluding the fleet (the
   `entry_ids` of the message never count). None, several or just the fleet: nothing
   (`skipped_no_single_router`).
7. The entry must be in the engine, not disabled and `LOADED`, and the core must be to it
   provide an active router ID (`rtr_…`; an orphaned record does not count). Otherwise
   nothing (`skipped_router_not_loaded`, `skipped_router_disabled`, `skipped_no_router_id`).
8. One data set per opening: there is already one for the incident and number of reopenings
   Observe data set (in any state, even closed), none is created. This **won't**
   counted (packet X, b): otherwise every fake message with a known identifier would drive the
   Counter up. `deduplicated` only counts once the memory detects a duplicate, and
   then no more than once per opening (noted in a limited list, 1000).
   **Same opening** means: same identifier, same number of reopenings, same
   Incident type, same router and `first_seen` of the incident not later than the saved one
   (Package X, d; type and router since review of PR #81). Network Intelligence counts
   a reset of its memory from `inc-1`; an incident with the same identifier and
   later `first_seen`, of a different type or on a different router is a different one. Open
   Records from the older one close as `incident_gone`, the new one gets its own.
   Moved backwards (`first_seen` earlier, like `NetRules._shift` after a jump back the
   clock) it remains the same. There is no room for improvement: Network Intelligence
   just moves `first_seen` back, just a second later there is another incident. Missing
   a part on a page (records from C1 without time, router ID unknown, as long as the
   Core is missing), this part doesn't decide.
9. `RemediationAction.new` with action `observe.evaluate`, parameter `{"incident": "inc-N",
   "first_seen": …}` (`first_seen` to milliseconds, only if Network Intelligence has it),
   Incident identifier, type and number of reopenings, time = wall clock of the engine in
   this moment; then `SelfHealingStore.add()`. The memory detects duplicates (per incident,
   per action, per router component); a rejection due to limits is counted
   (`refused_capacity`), a value rejected by the model also (`refused_invalid`), never
   thrown.
10. If the router already has an open record from **another** incident, the new one waits
    Incident in the engine's memory (200 at most, the oldest ones fall out, `deferred`) and
    gets its data set as soon as the first one is closed (reason `incident_deferred`).
    The engine anticipates this at the holder of the router location and does not create a data record for it;
    a waiting incident will not be viewed again as long as the same record holds the space
    (noted per opening, maximum `SKIP_MEMO_MAX` = 1000, package X, c). 500 waiting
    Incidents on a router cost the clock so only lookups in the memory.
    Resolved, ignored or confirmed incidents do not get a record in any way
    if Network Intelligence still lists them as reported (Package X, a).
11. If Network Intelligence reports maintenance for the router, the data record is marked
    `in_maintenance`. Only a genuine `True` counts; an exception or another answer is called
    “Maintenance unknown” (Review PR #81), never “not in maintenance”.
12. DETECTED → ANALYZED with the cause, **as Network Intelligence reports it** (code, status,
    level, confidence, source families); without cause reason `no_cause_reported`, nothing will
    invented.
13. ANALYZED → PROPOSED with the decision interface proposal (below). Moving on
    the engine never.

If Network Intelligence shows the incident resolved or ignored, close its open
Observe records (DETECTED/ANALYZED/PROPOSED → CANCELLED, actor engine, time =
Engine wall clock, basic `incident_cleared` or `incident_ignored`); a message `resolved`
nothing closes alone. The safety clock (`store.now()`) reads the cycle every 300 s and cleans up
(`prune()`) and compares with the Network Intelligence incidents: disappeared →
`incident_gone`, solved → `incident_cleared`, ignored → `incident_ignored`, now silent
child → `incident_now_child`; a data set that is converted to DETECTED or ANALYZED after a restart
stood, continues running. If Network Intelligence is not loaded, nothing will be closed
(unknown is not solved). Records of other actions and states from PREFLIGHT onwards summarize the
Engine is never on (an interrupted execution remains “needs to be checked”).

**Catching up** (Review PR #78): Network Intelligence only reports an incident once per opening
(and remembers this via a reboot), the engine's waitlist only lives in memory. With that
If an open incident does not remain without a record after a restart, every comparison (start,
every added router, every clock) reported active roots on exactly one loaded
Router without record of its opening on: same path and same checks as above (Reason
`incident_reconciled`, counter `reconciled`), a maximum of `RECONCILE_MAX` (20) new records each
Run, skip is not counted, no router call, just memory. An entry that
is still in `SETUP_IN_PROGRESS` at the start, will be made up with the next cycle.

**Decision interface** (`heal_engine.py`): `HealDecider` is a protocol with
`propose(context: DecisionContext) -> Proposal`. `DecisionContext` (frozen) contains the
Data record, the router identifier, set and applicable mode, hold, fleet pause,
Module switch, maintenance (and whether it is known), whether the router is loaded, identity status
and role from the core, the cause, the source families, whether the incident now has a root
is, `evidence_sufficient`, the attempts and circuit breakers of this router, the time of
Security clock, the allowlist, the severity according to Network Intelligence, whether a repair is currently being carried out
is running, and `write_path_available` (in 1.53.0 always `False`). The context is **deep
Copy** (Review PR #81, P1): Record, Cause, Hold, Allowlist Entries and Trial and
Circuit breaker records are rebuilt from their JSON form (`to_dict`/`from_dict`).
`object.__setattr__` also changes what a decision maker or fact source gets
nothing about the memory, not even about hold and allowlist (second review PR #81: otherwise you could
end a hold or rewrite the saved allowlist to `service.restart` with risk 3).
Behind this, the engine checks in the step according to PROPOSED: have changed during the decision
Data set, any hold (`LoopState.holds`, also that of the fleet) or the settings
(Module switches, limits, modes, allow lists) still changed (`to_dict()` before and
afterwards), nothing is applied, all three become out of their form before the decision
restored and the case counted once (`decision_tampered`). The record comes in
in each case under its identifier: whether it was changed on the spot by another
object has been replaced or removed from memory (third review PR #81); the next bar
then decide again. If the comparison itself fails (e.g. a hold without a JSON form), this applies
that as a change. The remaining parts of the memory (locks,
duplicate identifiers, attempts, circuit breakers, maintenance windows). **Intentional:** this applies
for each write to memory during a decision, including one per se
lawful (such as a hold that only makes the situation more severe). A decision maker or one
Fact source never writes to memory; if she does, the decision is rejected,
the writing is withdrawn and the clock tries again. The route `plans` checks this
not after; it relies on the copies and does not save anything.
`Proposal` carries `Decision`, `Risk`, playbook, requirements, planned changes,
expected effect, `executable`, the catalog action (`action_type`) and an explanation as
pure JSON. The decision maker must be pure (no I/O, no router, no change to
memory); it runs in the event loop, also for the route `plans`.

**The policy in the engine (Package X).** The running engine (`async_setup_self_healing`)
uses `PolicyDecider`: it maps the context to a `heal_policy.DecisionInput` and
calls `heal_policy.gate` (never `decide` directly, never an own decision); the suggestion
arises from the decision of the gate (`to_model`, `risk.to_model`, `to_impact` at
writing actions) and is **never** executable. There are only planned changes to one
writing action with acting result (per component `kind`, name, action). Delivers that
Gate no decision (module off), `ObserveOnlyDecider` applies with the declaration of the gate.
An exception to the policy counts `decider_failed`, and `ObserveOnlyDecider` applies
(`insufficient_evidence`, score 0, reason `no_decision_policy`, risk unrated).
`HealEngine(hass)` without a decision maker continues to use `ObserveOnlyDecider` (tests, fallback).

A process: root incident → record DETECTED → ANALYZED (cause of Network
Intelligence) → `context_for` (Storage on the security clock, Core, Network Intelligence)
→ `PolicyDecider.propose` → Fact source → `DecisionInput` → `gate` → Decision of
Gates → `Proposal` → Checking the engine (type, bracket below, unchanged) → PROPOSED. The
Data set carries **only the decision about its own action**, `observe.evaluate` (Risk
0, no router call; the booking parameters `incident`/`first_seen` become `{}`, only if
they are exactly those of the data set): **Recommended**, read only, no planned change.

**Fact Source Candidate** (Review PR #81, P2b, Coordinator's Decision): names one
Source a candidate action (such as `service.restart`), it will also go through the gate
decided, but appears **only** in the declaration of `plans`, under `candidate`
`label: "candidate"` and `note: "not_the_record_decision"` (action, playbook, result,
Decision, gate, facts, planned changes, German texts). Parameters are just there
the way the catalog checked them (`candidate.policy.params`; blank if rejected), never
the raw parameters of the source (second review PR #81). result, risk,
Playbook and planned changes to the record never come from the candidate; changes to the model
nothing happens. If the candidate's evaluation fails, it says `error: candidate_failed`
(counted), the data record remains untouched. **Required for a later package:** should be one
In order for the candidate to be executed, it must become its own data record (own action,
own parameters, own components) so that the binding of a release covers the action that
would actually run, and not the Observe data set.

**What facts the engine fills** (only what it has in memory; its value always applies, too
`None`, never that of a factual source): Role (`gateway`, `access_point`, `unknown`, otherwise
unknown), identity confirmed (`identity_status == "confirmed"`), maintenance (mark or
network intelligence; unknown without network intelligence), circuit breaker open and earlier
Failed attempts in 24 hours (`prior_failed_attempts`) from the `LoopState` on the safety clock for
the candidate action keys, root or child, incident type, cause level, status and
-confidence, number of source families. Mode, Hold, Fleet Pause, Module Switch and Allowlist
go to the gate, `guards_green` is `None`. **Remain unknown** Availability, dependent
Routers, clients, management path, radio uplink, service facts, security detections,
`diag_enabled`, freshness, findings on target, cause outside, temporal proximity and
Configuration changes in 24 hours. A loaded router entry says nothing about the
Accessibility and is not read as `reachable`. Since the review of PR #81, the
Engine also:

- **Severity** from Network Intelligence incident (`info`, `warning`, `critical`; each
  other value, a missing or another incident with the same identifier: unknown).
- **Simultaneous repair** from memory: the router's repair lock is held
  (each holder) or another record of the router is in `EXECUTING`, `VERIFYING`,
  `ROLLBACK_PENDING` or `ROLLING_BACK`. The memory is the only one in this integration
  Way to a repair, so he answers the question truthfully; a source of facts can
  don't put them.
- `diag_enabled` sticks to the fact source: the network diagnostics switch is none
  Option of the router entry, but the state of the module `NetDiagnostics`
  (`hass.data`); a later package can read it there.

**Seam for E and F** (`HealFactsProvider`): a protocol with `facts(context) -> HealFacts`.
`HealFacts` (frozen, checked) names a candidate action with parameters (default: the
of the data set), a `RiskContext`, `IncidentFacts`, `config_change_24h` and the playbook.
Default is `UnknownFactsProvider` (all unknown). The source gets its own depth
Copy** of the context (whatever it changes does not reach the memory or the context that
reads the policy); an exception (`facts_failed`), a different type or an afterthought
changed value (`facts_invalid`, `HealFacts` is rechecked with `replace`) means “nothing
known”.
Packages E (Preliminaries) and F (Playbooks) use their own source:
`HealEngine.decider = PolicyDecider(provider)`.

**The bracket from C1 remains for everything that could write:** a trading recommendation without
confirmed cause and with fewer than two source families (only temporal proximity or one
single note) → `insufficient_evidence` with `why_not = insufficient_evidence_sources`
and score at most 0.59 (`decision_clamped`). The only exception is a step with risk 0,
who writes nothing: action in the catalog, `writes` incorrect, basic risk 0, suggested
Risk 0, no planned change (today `observe.evaluate`). `diag.refresh` (Risk 1) and
every unknown action is further bracketed.

Nothing is executable in 1.53.0: `plan_for` always reports `executable: false`, the blockers as
Codes (`no_write_path`, `mode_observe`, `router_held`, `fleet_paused`, `module_disabled`,
`in_maintenance`, `identity_not_confirmed`, `router_not_loaded`,
`insufficient_evidence_sources`, `nothing_executable`, `not_in_planning`) and since package X
the explanation of the policy: value lines, triggered rules, codes, risk, the response of the
Gates (permission, mode, reasons; `executable_now` always false), known and unknown
Facts and the German texts from `REASON_TEXT_DE`. Nothing is saved when reading.

**Mode:** Show engine, routes and diagnostics `HealEngine.effective_mode` =
`heal_policy.effective_mode` for risk 1: Module off, hold or fleet pause → Observe.
`SelfHealingStore.effective_mode` (release instead of auto-heal during pause) remains unchanged,
the engine no longer reads it.

**Performance:** event driven plus one cycle every 5 minutes; Only memory is read
(Incidents of Network Intelligence, Registry of the Core), written only about the delayed
Write memory. No coordinator listener, no refresh, no poll; the call list
Two polls with the engine running, one incident and one cycle is the same as without
(Test `test_zero_extra_router_calls`). **Known Cost** (Measurement of the second review of
PR #81, no change): with the policy, route `plans` is 3 to 4 times slower than
with `ObserveOnlyDecider`, around 1 ms per plan, linear in the number of open data records. The
Post-decision testing grows linearly with attitudes and holds (measurement of the third
Reviews: around 0.4 ms per decision with 10 routers, 3 ms with 100).

**DECIDED (C1):**

- A switch for the fleet, like the Time Machine; an entry with “off” switches off.
- Source is the incidents reported by Network Intelligence, not the raw list: children,
  This creates short disruptions, incidents under `notify_min_severity` and incidents in maintenance
  no record. The bus message is only the trigger; what is reported, says Network
  Intelligence itself (Review PR #78).
- A maximum of one open Observe data set per router (component twice the memory without
  Component = the router); more roots are waiting in the engine. The waiting list goes to one
  restart lost; Network Intelligence does not re-report open incidents after a restart
  (checked: `_announced` is saved). Catching up in the comparison gives you your data set.
- Fleet and multi-router incidents do not generate a record.
- Timings are the engine's wall clock when it trades; is only closed
  DETECTED, ANALYZED or PROPOSED.
- Diagnosis without identifiers: only counters, levels, reasons and remaining times.

## 3. Data model

One data set `RemediationAction` per repair attempt (`heal_model.py`). All parts are
immutable dataclasses (`frozen=True`); each change creates a new record.
`to_dict()`/`from_dict()` check each field; an invalid field throws `HealModelError`, and
the message only states the field name, never the value.

| field | Content |
|---|---|
| `action_id` | `rem_` + 32 hex |
| `router_id` | `rtr_` + 32 hex (the Enterprise Core router identifier) ​​|
| `state`, `history` | Condition and course (Section 4); fixed: only `transition()` changes it |
| `created_at`, `updated_at` | Wall clock in seconds, rounded to milliseconds; `updated_at` = Time of last transition |
| `action_type`, `params` | Catalog identifier (lowercase letters, periods) and parameters: maximum of 8 keys, only numbers, truth values, short words or lists thereof |
| `incident_id`, `incident_type`, `incident_reopen` | Network Intelligence Root Incident and How Many Times It Reopened |
| `components` | a maximum of 16 standardized components, e.g. E.g. `{"kind": "service", "name": "dnsmasq"}` |
| `cause` | `{code, status, level, confidence, source_families}` – adopted by Network Intelligence, never recalculated here |
| `playbook_id`, `playbook_version` | which playbook in which version |
| `decision` | Result (one of five), `score`, `factors[]` (`{factor, value, reason}`), `why`, `why_not` |
| `risk` | `{risk_class 0..3, reasons[]}` |
| `prerequisites`, `planned_changes`, `expected_impact` | lists; Impact `{clients_on_router, clients_on_component, dependants (Router-Kennungen), est_outage_s}` – Numbers, not client names |
| `preflight` | List `{check, outcome pass/fail/unknown, reason}` |
| `approval` | `{status, guard_approval_id (apr_…), binding_hash, requested_by, decided_by, expires_at}`; `requested_by`/`decided_by` are **actor types**, not users |
| `backup_ref` | `{version_id (bkp_…) oder null, reason}`; for a service restart `null` (plan, package G: the restart does not write any configuration, but loads the **saved** - a different saved configuration locks it, section 9.1) |
| `execution` | `{attempt_no, intent_written_at, call_started_at, call_finished_at, call_result ok/rejected/inconclusive}` |
| `verification` | `{result resolved/partial/not_resolved/unknown/new_fault, before{}, after{}, checks[]}`; `before`/`after` maximum 32 keys, lists maximum 32 entries |
| `rollback` | `{mechanism, statement, status}`; `mechanism` is always `none` |
| `audit_refs` | maximum 64 audit identifiers (`evt_…`) |
| `state_fingerprint` | sha256 of the state to which a share is bound |
| `idempotency_id` | `idm_` + hash of idempotence key; the key itself is **never** saved |
| `flags` | `interrupted`, `in_maintenance`, `acknowledged_by_admin`, `hold_released` |

Deviations from the draft (all in package B):

- **DECIDED: no `entry_id` in the data set.** `router_id` is authoritative; an HA entry identifier
  looks like key material for masking the core and does not belong in this file.
- **DECIDED: `cause.code` instead of `cause.key`**, `reason` instead of `reason_key`, `statement` instead
  `statement_key`. The core treats any field name with “key” as secret.
- **DECIDED: the history only saves actor types** (`engine`, `admin`, `recovery`). Which
  User acted is in the core audit log, not here.
- **DECIDED: Idempotence and double identifiers are hashes** (`idm_`, `dda_`, `ddi_`, `ddc_`),
  never the raw values. Locks have their own identifier `lck_` (Section 10).
- **DECIDED (Review PR #75): a risk without assessment counts as the highest** (`risk_class`
  is not specified 3). A data set that no one has rated yet is never considered
  “Read only” past a lock (Hold, Section 5.1).

Auxiliary functions: `action_dedupe_id(router_id, action_type, params)` (same input → same
`dda_` identifier), `incident_dedupe_id(incident_id)` (`ddi_`, fleet wide),
`component_dedupe_id(router_id, component)` (`ddc_`), `component_ref(component)`
(`kind:name` for the loop protection keys, if the name is too long `cmp_` + hash),
`idempotency_id(raw)` (`idm_`) and `binding_hash(action, catalog_version=…)` (sha256 above
Router, action, parameters, catalog and playbook version, incident with reopening number and
state fingerprint).

### 3.1 Field Rules (Review PR #75)

No security-related field can be changed outside of its transition. There are only three
Ways to change a data record: `transition(…, changes=…)` (with the state change),
`with_changes(**felder)` (without state change, memory: `update()`) and
`with_flags(in_maintenance=…, acknowledged_by_admin=…)` (Memory: `update_flags()`;
`hold_released` only sets `release_hold()`).

**Never changeable** (neither `with_changes` nor `transition`): `action_id`, `router_id`, `state`,
`history`, `created_at`, `updated_at` (these four sets only `transition` itself),
**`action_type`, `params`, `incident_id`, `components`, `idempotency_id`** (the inputs of the
Double test, point P1-2) and **`flags`**.

**DECIDED (P1-2): the double check entries are frozen after DETECTED**, instead
to re-book the duplicate tables with every change. Reason: the engine sets it
Record only when the playbook has chosen the action; freezing suits their process,
is simpler and stricter. If another action is to be carried out, a new data record is created (the
old one will be canceled).

| field | when changeable |
|---|---|
| `incident_type`, `incident_reopen`, `cause`, `playbook_id`, `playbook_version`, `decision`, `risk`, `prerequisites`, `planned_changes`, `expected_impact`, `backup_ref`, `state_fingerprint` | only in planning (DETECTED, ANALYZED, PROPOSED, PREFLIGHT): `with_changes` or a transition **from** one of these states |
| `preflight` | Planning (also `with_changes`) or a transition from APPROVED |
| `rollback` | Planning (also `with_changes`) or a transition from FAILED, ROLLBACK_PENDING, ROLLING_BACK |
| `approval` | only with a transition from planning or from WAITING_APPROVAL, plus APPROVED → CANCELLED; from WAITING_APPROVAL, `guard_approval_id` and `binding_hash` remain the same (the binding never changes) |
| `execution` | only with a transition from APPROVED, EXECUTING or VERIFYING; `intent_written_at` and `attempt_no` only when entering EXECUTING (the time is set by the model, the number of the memory) |
| `verification` | only with a transition from PREFLIGHT, APPROVED, EXECUTING, VERIFYING, ROLLING_BACK |
| `audit_refs` | at any time, but only append (the old entries remain at the front, in their order) |
| `flags.interrupted` | only the restart rule (transitions with `interrupts`) sets it; nothing deletes it |
| `flags.in_maintenance` | `with_flags`, in both directions |
| `flags.acknowledged_by_admin` | `with_flags`, only from `false` to `true` |
| `flags.hold_released` | only `SelfHealingStore.release_hold()` (Review 2, P2-2), only from `false` to `true`; `update_flags()` rejects it |

`RemediationAction.new()` does not accept `flags`, `approval`, `execution` and `verification`:
a new record starts with their default values. **`SelfHealingStore.add()` only takes
such records** (`is_new`: DETECTED with exactly one history entry, `updated_at` =
`created_at`, these four fields to standard; Review 2, P3). A with the constructor or
`from_dict` built record with other values ​​is rejected; just loading the file
brings such data sets.

**As of today:** built and tested. Since package C1, the engine creates data records (Observe, until
PROPOSED, Section 2.1).

## 4. States and transitions

17 states (values in lower case): `detected`, `analyzed`, `proposed`, `preflight`,
`waiting_approval`, `approved`, `executing`, `verifying`, `resolved`, `rejected`, `cancelled`,
`failed`, `rollback_pending`, `rolling_back`, `rolled_back`, `escalated`,
`manual_recovery_required`.

**Final states:** `resolved`, `rejected`, `cancelled`, `escalated`, `manual_recovery_required`,
`rolled_back`. There is no transition out of an end state (`TerminalStateError`).

Normal way: DETECTED → ANALYZED → PROPOSED → PREFLIGHT → (WAITING_APPROVAL →) APPROVED →
EXECUTING → VERIFYING → RESOLVED.

There is **a** table (`heal_model.TRANSITIONS`): 31 rows, 48 allowed pairs from transition
and actor. E = Engine, A = Administrator, R = Reboot recovery.

| From | After | Who | Condition / Effect |
|---|---|---|---|
| DETECTED | ANALYZED | E | |
| DETECTED | CANCELED | E, A | |
| ANALYZED | PROPOSED | E | “not possible” is also saved as a suggestion without an executable action |
| ANALYZED | CANCELED | E, A | |
| PROPOSED | PREFLIGHT | E, A | |
| PROPOSED | REJECTED | A | |
| PROPOSED | CANCELED | E, A | |
| PROPOSED | ESCALATED | A | |
| PREFLIGHT | WAITING_APPROVAL | E | |
| PREFLIGHT | APPROVED | E | (Auto-Heal; not in the writing path catalog) |
| PREFLIGHT | CANCELED | E, A, R | |
| WAITING_APPROVAL | APPROVED | A | |
| WAITING_APPROVAL | REJECTED | A | |
| WAITING_APPROVAL | CANCELED | E, A, R | |
| WAITING_APPROVAL | ESCALATED | A | |
| APPROVED | EXECUTING | E | **first time only** (`first_entry`), **permanently write before trading** (`durable`); sets `execution.intent_written_at` |
| APPROVED | CANCELED | E, A, R | |
| EXECUTING | VERIFYING | E, R | R sets `flags.interrupted` |
| EXECUTING | FAILED | E | |
| VERIFYING | VERIFYING | R | only if not yet interrupted; sets `flags.interrupted` |
| VERIFYING | RESOLVED | E | |
| VERIFYING | FAILED | E | only if **not** interrupted |
| VERIFYING | ESCALATED | E, A | |
| VERIFYING | MANUAL_RECOVERY_REQUIRED | E, R | |
| FAILED | ESCALATED | E, A, R | |
| FAILED | ROLLBACK_PENDING | E | only the first time and not interrupted; unattainable today (no mechanism) |
| ROLLBACK_PENDING | ROLLING_BACK | E | only the first time, write permanently before acting |
| ROLLBACK_PENDING | MANUAL_RECOVERY_REQUIRED | E, A, R | |
| ROLLING_BACK | ROLLED_BACK | E | |
| ROLLING_BACK | MANUAL_RECOVERY_REQUIRED | E | |
| ROLLING_BACK | VERIFYING | R | sets `flags.interrupted` |

`transition(action, to_state, *, actor, ts, reason, changes=None)` gives a **new**
record back and appends a history entry `{from_state, to_state, ts, actor, reason}`
- with exactly the given time, never one of your own invention. A time jump of the clock
backwards is recorded as it came, not “corrected”. Maximum of 24 entries (the
longest permitted path is 13). It is denied with a typed exception
(`IllegalTransitionError`, `ActorNotAllowedError`, `PreconditionFailedError`,
`TerminalStateError`, `BadTransitionInputError`); the old data record remains unchanged.

Decisions compared to the draft:

- **DECIDED: ROLLED_BACK remains final state**; the ROLLED_BACK → ESCALATED edge of the design
  omitted. If the incident is still open afterwards, a new data record is created.
- **DECIDED: an interrupted ROLLING_BACK becomes VERIFYING** (rollback status `unknown`),
  a rollback still pending after the reboot becomes MANUAL_RECOVERY_REQUIRED – a rollback
  will never start after a reboot.
- **DECIDED: an administrator is allowed to choose from PROPOSED, WAITING_APPROVAL, VERIFYING and FAILED
  escalate**; He is not allowed to cancel until APPROVED, but no longer after EXECUTING.
- **DECIDED: the self-loop VERIFYING → VERIFYING (R) exists exactly once**; a second
  Restarting doesn't change anything.

Properties that the tests check across all paths: No path leads to EXECUTING twice
(exhaustive search over 88 configurations, the review's breadth-first search with up to three
restarts, 200 random runs, in memory 40 random runs with restarts); the restoration
(R) never enters EXECUTING, ROLLING_BACK or APPROVED; only an administrator releases or
refuses. The 40 random runs favor the engine's path forward (75% of the steps), so
they really get to permanent writing: measured, at least 30 out of 40 runs lead
one action, 48 executions in total, none duplicated. The test requires at least 20
Runs and 40 executions. (Before the review, not a single execution was running there.)

**As of today:** built and tested. Since package C1, the engine resolves the DETECTED → transitions
ANALYZED → PROPOSED and the conclusion; C2 builds the transitions from PREFLIGHT onwards (Section 18.2).

## 5. Storage, reboot, limits, versions

Code: `heal_store.SelfHealingStore`. Store `openwrt_router.self_healing`, Version 1.3 (Minor 2
since package D: experimental data sets also carry `recent`, section 10.2; Minor 3 since C2-B,
Release 1.59.0: Section `extensions` with the part `verify` per data record and the
Displacement counter `evicted_terminal`; an older version loads the data sets without this
section and discards it the next time you write).
`core_store.create_store` (private file, atomic write, migration function from the first
day). Contents:

| Key | Content |
|---|---|
| `saved_at` | Time of writing |
| `write_seq` | every letter counts; This is how reading back recognizes your own writing
| `settings` | Module on/off, limits of loop protection, per router mode and allowlist |
| `actions` | the data sets (section 3) |
| `loop` | Loop Protection as Data (Section 10), Holds (5.1), Security Clock (5.2) |
| `maintenance` | Maintenance window for interfaces and services |

**Write.** A change in memory represents **a** delayed write
10 s (more depend on this). It is written immediately after loading if the
The restart rule changed something or skipped something broken.

**Write before acting** (`async_apply_durable`). The transitions that the table as
`durable` marked (after EXECUTING and after ROLLING_BACK), only go here; the normal way
`apply()` rejects it (`WriteAheadRequiredError`). Process:

1. Check transition (an illegal one throws, nothing is written).
2. No writing if the memory is not loaded (`not_loaded`) or is already closed
   (`closed`), HA shuts down (`stopping`; states stopping, final_write, stopped), the
   Router is locked (`router_held`, Section 5.1), another holder the router lock
   (`router_locked`) or the open data sets alone are too large (`over_size`).
3. Only when entering EXECUTING: the loop protection checks each key (router, action,
   Component) an open circuit breaker (`breaker_open`), a running cooldown time
   (`cooling_down`) and the experiments in 24 h (`max_attempts`). If it continues, it will
   Attempt booked **in the same letter**: time in `recent`, counter = attempts in the
   last 24 h (sliding window, section 10.2), cooldown = the longer of `cooldown_s`
   and the exponential backoff (`backoff_base_s` · 2^(n−1), at most `backoff_cap_s`), never
   shorter than one that is already running; the result of the new attempt is open (`last_result`
   `None`); `execution.attempt_no` = Trial number. Everything on the security watch
   (Section 5.2). This is a second line besides the engine decision (Package D/I).
4. The write number (`write_seq`) is assigned **before** waiting. The file with the new
   State is written **immediately** and **read back** (in the executor). Only if the
   read file contains this or a later write number with exactly this data record,
   the record in memory changes and the result is `ok`.
5. Otherwise the data record stays where it was (`write_failed` or `not_durable`), and the next one
   Writing is started immediately so that the true state appears on the disk again. The
   The caller is then **not** allowed to call the router.

**Concurrency (Review P1-1).** Only one permanent step runs at a time; `async_flush()`
and `async_close()` are waiting for him (same asyncio lock). As long as it is running, **every** contains
Payload being built - a delayed write or HA's last write at
Shutdown - already the new data set, the booked attempts and the router lock. None
Later writing can put the old state back on the disk after `ok`
was reported. If the step fails, the new state may appear briefly on the disk,
although `ok` didn't come; this is the safe direction (after a reboot “unknown”, never
repeated), and the immediately started writing returns the true state. After
`async_close()` no longer reports sustained step success (`closed`). Two tests represent the
Case of the review after (closing while the readback comes back), one of them with HAs
real store and executor.

**DECIDED: Read back instead of just `await async_save`.** The draft required a wait and see
`async_save`. That's not enough: HAs `Store.async_save` catches a typo
(`WriteError`) itself, writes it to the log and returns normally; during HA
shuts down, it doesn't write at all, but rather remembers the data for the last write.
A test with HA's real store on a temporary disk causes the write to fail and
shows that only reading back finds the error
(`test_the_real_store_catches_a_write_home_assistant_swallows`). Read on code from HA 2026.2.

While such a write is in progress, the data record is locked (`BusyError` for others
changes) and the router lock is already taken so that no one gets in the way.

**Restart rule** (`heal_model.restart_recovery`, applied when loading with the actor
`recovery` and the time of loading):

| Found at store | After that | Reason in the course |
|---|---|---|
| EXECUTING, ROLLING_BACK, VERIFYING (not yet interrupted) | VERIFYING, `interrupted` | `interrupted_by_restart` |
| ROLLBACK_PENDING | MANUAL_RECOVERY_REQUIRED | `rollback_lost_on_restart` |
| APPROVED, WAITING_APPROVAL | CANCELLED, release `invalidated` | `approval_lost_on_restart` |
| PREFLIGHT | CANCELED | `preflight_lost_on_restart` |
| FAILED | ESCALATED | `failed_before_restart` |
| DETECTED, ANALYZED, PROPOSED, final states | unchanged | – |

An interrupted action is called “Result unknown, needs to be checked” and will **never happen again
executed once**. Releases from the guard only live in memory and are after a
restart gone; That's why the release expires here. **DECIDED:** PREFLIGHT is canceled
(the check must be rerun) and FAILED escalated (the decision to rollback was made
no longer before the restart). After an interruption, the key's circuit breaker is off
open (since package I derived from the dataset, section 10.4). Does the restart rule take an action that is already EXECUTING
had reached, final (FAILED → ESCALATED, ROLLBACK_PENDING → MANUAL_RECOVERY_REQUIRED),
Your router will be blocked as in section 5.1. Every shop puts these endless holds on hold
new data sets (Section 5.1), even if the loop protection in the file was broken.

Locks and duplicate identifiers are rebuilt when loading from the data sets. **Block
Write access outside the engine is no longer possible when loading** - after a restart
none of them run anymore. Holds (5.1) and the security clock (5.2) are in the file and
survive the restart.

**Loss and Damage.** A missing file is a first start (default values). One
Unreadable, foreign or newer main version starts empty, remains as `.bak` (or HAs
`.corrupt.<Zeit>`), **pauses Auto-Heal for the entire fleet** for 24 h (reason
`store_lost`) because attempts and circuit breakers are unknown and **locks the entire fleet**
for 24 h (Hold `store_lost`). Individual broken parts (data record, duplicate identifier,
Settings, maintenance list, loop protection) are skipped and counted; then there is
also a `.bak` copy and the break (reason `store_damaged`), and:

- a broken record or a broken maintenance window with a **readable** router identifier
  blocks this router for 24 hours (Hold `record_unreadable`);
- if the router ID cannot be read or the loop protection is broken, the **entire fleet**
  blocked for 24 hours;
- still shows a broken record in its raw `state` or history (`history[].to_state`).
  EXECUTING, VERIFYING or ROLLING_BACK (a router call may have been run), the hold applies
  **endlessly**, only one administrator cancels it (Review 2, point 3) - for his router,
  if the router identifier for the fleet is unreadable.

**Read size (Packet L1).** Is the file larger than `STORE_READ_MAX_BYTES` (10 MB, that
Ten times the write limit because a delayed write with only open actions over 1MB
allowed to go), it is **not read**: the same way as an unreadable file (`.bak`,
empty, pause and hold `store_lost`, counters `load_failed` and `load_too_big`). The test is over
in `heal_store.py` in front of the core common loader; the loader itself and the memory of the
other modules remain unchanged. If the size cannot be determined, the loader decides how
so far. Test: `tests/test_heal_l1_v1530.py`.

**DECIDED (coordinator, P2-7):** locked means observe, release and auto-heal blocked; the
The ban is valid for 24 hours or until an administrator removes it, is in the file and is visible
(`router_hold()`, `stats()["holds"]`). Broken settings are called default values, i.e. Observe
for each router.

**DECIDED (Coordinator, Review 2 Item 3):** a broken data set that still shows that it
has reached a router call, blocks indefinitely; without this notice it remains 24 hours.
**DECIDED (sub-session):** if the router ID is not readable, the **fleet** will be without
End locked - the exit is unknown on any router and only an administrator can
say which one. A completed data record with such a history also counts (strictly:
the course alone decides, not whether the outcome was known).

**Limits** (none of which ever throws out a current action; all times on the
Safety clock, section 5.2):

| border | Value | behavior |
|---|---|---|
| Total records | 500 | a new one displaces the oldest final state, never one that a valid hold calls (Review 3); if there is none, it will be rejected (`CapacityError`) |
| open each router | 20 | above this a new one is rejected |
| Storage of end states | 90 day security clock from the end | `prune()` removes older ones; measured from the security time at which the record ended (`loop.terminal_at`), never by its wall clock stamps (Review 2, P2-4) |
| Idempotence | 24 hours, maximum 1000 | the identifier of an **open** action always remains; the one that is finished is forgotten after 24 hours (see below) |
| Maintenance window | 100 at most, completed 90 days | a window will not close until the wall clock **and** security clock are 90 days past its end (its times are the administrator's wall clock times) |
| Attempt counter | 7 days without an attempt, only outside the 24 hour window and with no ongoing cooldown, maximum 1000 (the cap only displaces those) | |
| Circuit breaker | an **open** always remains; closed 90 days, maximum 1000 | |
| Holds | endlessly only by an administrator; with end after | |
| External write accesses | the last 200 | |
| File | 1,000,000 bytes | Above that end states fall, oldest first (never one named by an applicable hold) - but **only if that brings the file below the limit**. If the open data sets alone are too large, nothing happens (Review P2-10): a delayed write is still carried out (counted, `save_over_size`), because otherwise an open action would be lost, and a write before action is rejected (`over_size`) |

**Idempotence (Review P2-5).** A known idempotence identifier whose record is missing
(repressed or removed), is rejected (`IdempotencyExpiredError`) and **never** to a new one
Action. After expiration (24 hours on the security clock, action completed), the identifier is forgotten; one
Repeat can then create a new data record. What a second version anyway
prevented, tests show: if the first action is still open, the double check returns it
(your ID will also never be forgotten); When it is finished, the loop protection is closed
permanent step with `cooling_down` or `max_attempts`.

**Size.** The size is an upward estimate from the cached sizes
Data sets (each data set measured once in depth in the file, plus separator);
only the part outside the data records is serialized per write. The whole thing used to be
Payload re-serialized on each relocation (around 70ms near 1MB in the event loop).

Measured (Python 3.13, HA's own JSON serialization, indented as HA writes): a
completely filled data set as in `full_action()` of the tests has **5 908 bytes**, a new one
2,269 bytes. 500 complete records would be 2,952,828 bytes; so the file limit holds
at most around 170 such data sets, the remaining end states fall beforehand. Open can at
20 per router and around 6 KB per data set for around 8 routers all in the file at the same time
stand. **DECIDED:** 1 MB retained from draft; the limit is the stricter, and one
Action that no longer fits safely into the file will not be executed.

### 5.1 Blocked routers (holds)

A **Hold** (`heal_model.RouterHold`, in `loop.holds`, key router identifier or `""` for
the fleet) is something different than the router lock (`LockRecord`): the lock applies as long as
a repair is in progress; a hold remains thereafter until an administrator releases it or its time
expires. As long as a hold applies:

- is the effective mode of the router Observe (`effective_mode()`), even if Approval or
  Auto-Heal is set;
- For an action with risk 1 or more, the memory rejects each step to a write:
  WAITING_APPROVAL, APPROVED, EXECUTING, ROLLBACK_PENDING, ROLLING_BACK (`RouterHeldError` or
  `router_held`);
- only reading diagnoses (risk 0) continue.

| reason | when | end |
|---|---|---|
| `outcome_unknown` | an action that had reached EXECUTING ends in MANUAL_RECOVERY_REQUIRED | administrator only |
| `outcome_escalated` | Such an action ends in ESCALATED - unless the router has cleanly rejected the call (EXECUTING → FAILED with `call_result` `rejected`, not interrupted) | administrator only |
| `record_unreadable` | broken data record when loading (router, otherwise fleet) | 24 h or administrator; **admin only** if its raw state or history still shows EXECUTING, VERIFYING or ROLLING_BACK |
| `store_lost` | File lost, unreadable or new (Fleet) | 24 h or administrator |
| `stuck_released` | an administrator ends a hanging action (`admin_release_stuck`) | administrator only |
| `lock_forced` | an administrator removes a hanging foreign lock (`admin_force_release_lock`) | administrator only |

**DECIDED (Coordinator, P2-8):** a hold with reason, time and action identifier, separated from
the router lock, is in the file and is valid until expressly released by you
Administrator (`release_hold(router_id oder None, actor=admin, ts=…)`); reading diagnoses
(Risk 0) are not blocked. If two holds hit the same key, the one that stays
applies longer.

**Holds from the data sets (Review 2, P2-2).** The holds `outcome_unknown` and
`outcome_escalated` follow from the completed data records themselves (`hold_reason_for`). Every store
resets it for each such record, without end - a broken section `loop` counts
So they no longer have a 24-hour hold on the fleet. An administrator releases the hold on a router
on, `release_hold()` marks every completed data record of this router, the end of which has a hold
sets, with `flags.hold_released`; marked records do not reset their hold. This
**only happens if a hold has actually been lifted** (returns True); without hold changes
`release_hold()` nothing and returns False, so can never silently future holds
defuse (Review 3). **DECIDED (Sub-session, Review 3):** this variant instead of “True,
if marked”, because a call without hold would otherwise restore a broken one
Section `loop` could switch off.

The record behind an applicable hold is **never evicted and never removed after 90 days**
(neither when creating nor because of the file size nor from `prune()`; Review 3): otherwise there would be lag
a broken section `loop` nothing to restore the hold. Only after release
its storage applies again. Holds without data set (`lock_forced`, `record_unreadable`,
`store_lost`) do not come back if the section `loop` is broken; then the 24-hour hold applies
the fleet.

**Ways out for the administrator (Review P3).** `admin_release_stuck(action_id, actor=admin, ts=…)`
executes an action that depends on EXECUTING, VERIFYING or ROLLING_BACK
Recovery edges (EXECUTING/ROLLING_BACK → VERIFYING with `interrupted`, then →
MANUAL_RECOVERY_REQUIRED), releases the router lock and leaves the hold
`stuck_released`; never a new execution or a rollback.
`admin_force_release_lock(router_id, actor=admin, ts=…)` removes a hanging foreign lock
and leaves the hold `lock_forced`; a lock on the engine doesn't affect it. Checks both
only the type of actor; that an HA administrator really acts and the audit comes with the
Routes (package C2/F).

**Known limit in 1.53.0 (package L1): a hold without end cannot be released.**
`release_hold`, `admin_release_stuck` and `admin_force_release_lock` have none in 1.53.0
Callers outside of the tests, and there is no write route. A hold without end occurs
when loading anyway: for a broken data record that is still EXECUTING, VERIFYING or
ROLLING_BACK shows (`_restore`, Hold `record_unreadable` without end), and for one ended
Record that required manual recovery or escalated (`_rebuild_loop`,
`outcome_unknown` or `outcome_escalated`). 1.53.0 itself never runs such records
So only arise from a file of a later, executing version - realistically
a **downgrade** from an unlocked version to 1.53.0. The effect is **display only**: the
Tab and the mode sensor (attribute `held`) show the router as locked (effective mode Observe, which is available in 1.53.0
applies anyway); Holds never block existing buttons and switches (Section 10.3).
**Way out:** Stop Home Assistant, delete `.storage/openwrt_router.self_healing`, Home
Start Assistant. Self-Healing then begins as it did the first time (without a pause, without a hold).
All data records with their history (observed incidents, recommendations and you) will be lost
output), the modes and settings per router (in 1.53.0 anyway Observe), attempt counter,
Circuit breakers, dual identifiers, maintenance windows and the safety clock; the 30 day counter
of entities start from zero. The entries in the audit log of the core and the module switches
`self_healing_enabled` (in the options). With the first version that writes comes
the release by an administrator via a route. Such data sets have been shown since Package I
also an **open circuit breaker** (derived from the data set, section 10.4); that too
is just an indication and disappears with the same exit.

### 5.2 Security watch

All loop protection waiting times run on the **safety clock**
(`heal_model.SafetyClock`, in `loop.clock`, queried with `SelfHealingStore.now()`), not on
the wall clock. She **never goes backwards** and **maximum 900 s per observation**
(`CLOCK_STEP_MAX_S`). How far depends on whether there is an observation from the same run
of HA gives (Review 2, P2-1):

- **While HA is running** the **monotonic clock** (default `time.monotonic`, in memory over counts
  `monotonic=` adjustable): the step is the monotonic time since the last observation
  (`observe(wall, elapsed=…)`). The wall clock then does not move the safety clock **at all**. The
  Highest mark `high` moves the same step with (and to the wall clock time if that is higher
  is; Review 3) – so the time counted during the run does not count again at the next start,
  even if the wall clock was reset while it was running.
- **On the first observation after a start** (the monotonic clock starts with every process
  new) and without a monotone source, the wall clock counts, but **only as long as it is above the maximum mark
  is** (`high`: the highest wall clock time seen, advanced by the counted time;
  is in the file and never sinks). A jump back counts for nothing, and the distance to the
  The highest mark does not count again afterwards.

Jumps are counted (`jumps_ahead`, `jumps_back`, in `stats()`).

Previously, after jumping back from the lower wall clock time, the clock would advance again:
a wall clock that jumped back and forth by 900 s gave about 22 hours of safety time in around 200 s,
a decay time of 30 min was over after around 16 s, and the 24-h window of the experiments left
lever themselves out in the same way (Review 2, P2-1).

**Guarantee.**

- **While HA is running, no change to the wall clock will reduce waiting time** - neither before nor
  back and forth again. The safety clock then never runs faster than the monotonous clock,
  so never faster than real time.
- **The waiting time can only be shortened by starting HA**, by a maximum of 900 s each
  Start**: at the start only the wall clock time above the maximum mark counts, a maximum of 900 s. Because the
  Mark advances in the run with the counted time, this is real downtime or time to
  the wall clock precedes the real time - the two cannot be distinguished from the outside. Real
  Time never counts twice (Review 3: previously the running time counted after a reset when
  next start again, 48 such cycles in 12 h resulted in 24 h). A wall clock that once
  If you proceed incorrectly and stick with it, you will only win the 900 s once.
- Everything else **extended** waiting times at most: downtime over 900 s, more than 900 s
  between two observations, a wall clock that is below its maximum mark after a start
  (It only counts again when it overtakes the mark).
- If the security time is less than 400 days before `TIME_MAX` (an absurd wall clock at
  first start), the permanent step in EXECUTING with `clock_invalid` rejects, and holds and
  Pauses during loading end at `TIME_MAX` (Review 3). The clock stops there; just one
  Administrator can resolve this (recreate file).

**DECIDED (P2-9, Review 2 P2-1): if in doubt, wait longer** - monotonous clock during the run,
Highest mark over starts. The price: the wall clock once went far ahead and was then corrected,
does not count downtime after the next reboot until the real time reaches the maximum mark;
while HA is running, time passes normally. The engine (package C1) asks the clock at least all
5 minutes, otherwise minutes over 900 s will be lost per query (longer, never shorter).

**Retention (Review 2, P2-4).** End states are no longer displayed on your `updated_at`
(wall clock) measured: the safety clock started with a wide range when it was first started
preceding wall clock, every `prune()` would have immediately deleted every data record that was completed later.
Now the memory stamps the security time at which a record ends
(`loop.terminal_at`), and measures the 90 days from there; a completed data record without a stamp (after
a broken section `loop`) gets the current safety time when loading. Maintenance window
carry administrator wall clock times; one only falls when wall clock **and** security clock
90 days beyond its end.

| Waiting time | Clock | Jump back | Leap forward |
|---|---|---|---|
| Cooldown, Backoff (`cooldown_until`) | Safety watch | during the run: no effect (real time continues to count, the mark moves with it), it does not count again at the next start; after a start: nothing below the mark – longer | while running: no effect; at start: at most +900 s above the mark |
| 24-hour window of experiments | Safety watch | no effect while running; after a start longer | never shorter in the run; at the start no more than 900 s shorter |
| Fleet Pause (`paused_until`) | Safety watch | likewise | likewise |
| Hold with End (`until`) | Safety watch | likewise | likewise |
| Idempotence (24 h) | Safety watch | no effect while running; keep longer after a start | likewise |
| Retention final states (90 days) | Safety watch from `loop.terminal_at`; never a record that calls an applicable hold | likewise | as well; never measured by wall clock stamps |
| Storage experiments (7 days), circuit breaker (90 days) | Safety watch | likewise | likewise |
| Retention maintenance window (90 days after `end`) | Wall clock **and** safety clock | keep longer | keep longer |
| Maintenance window active | Wall clock **or** security clock | counts as long as one of the two is in the window: longer | also: longer |
| Release (`approval.expires_at`) | Guard the core, not this memory (the field is just information) | open for C2: a jump back may not extend a release | expires earlier (safely) |
| Router Lock (`since`) | Wall clock, information only | never expires | never expires |
| History, `created_at`, `updated_at` | Wall clock, as handed over | captured as he came | captured as he came |

**Versions:** Subversions only additive (a newer subversion is read, unknown ones
keys are ignored); an unknown major version → `.bak` and empty, as with the
Core saving.

**As of today:** built and tested. Since package C1, the engine loads memory at startup; the
File is created with the first data record (section 1). Package D added Minor 2
(`recent`, Section 10.2), C2-B Minor 3 (`extensions`, Release 1.59.0).

## 6. The one safety chain

```
Plan → Risiko → Vorabprüfung → Freigabe → [letzte Vorabprüfung] → Ausführen → Prüfen → Abschluss | Eskalation
```

Planned: Only `heal_executor` writes to a router, with a ticket that only the
Engine can build. The `binding_hash` is the guard enable checksum; it changes
Status between release and execution, the checksums no longer match, the action is
canceled (`binding_changed`) and re-proposed. Consumed shortly before the router call
the executor receives one-time write permission from the guard. `POST …/execute` requires one
`Idempotency-Key`; a repeat returns the existing record and never calls
second time. “Completion” means: The exam says `resolved`; Nothing happens on the router
“committed” because no action changes configuration.

Planned Guard actions: `self_healing.<aktion>` (CRITICAL, way over a human),
`self_healing.auto.<aktion>` (MUTATING, only the engine in auto-heal, according to its own
Policy), `self_healing.settings` (MUTATING, administrators only), `self_healing.enable_auto`
(CRITICAL, administrators only), `self_healing.rediagnose` (ACTIVE, limited).

**As of today:** only the data parts: `binding_hash()`, `idempotency_id()`, the fields for
Approval and execution and writing before acting. No executor, no ticket, none
Guard action, not a router call.

## 7. Closed catalog of promotions

Code: `heal_catalog.py` (Package D), catalog version `CATALOG_VERSION = 1`. The catalog is
**Data**: an immutable `CatalogEntry` per action in a read-only image
(`CATALOG`), built once upon import. There is no function that adds an action,
replaced or removed; an identifier from the frontend, a service or an incident becomes
looked up, never interpreted. The risk is calculated (basic class + context, section 9),
never read just from the name.

| Identifier | Parameters (closed) | Router call (name only) | ACL | Status | Basic risk | Rollback statement |
|---|---|---|---|---|---|---|
| `observe.evaluate` | – | none | – | ready | 0 | `read_only_nothing_changes`: nothing changes |
| `diag.refresh` | – | `coordinator.refresh` (a normal poll) | existing read rights | ready; at most once for 5 minutes per router (`min_interval_s = 300`, `heal_policy.interval_verdict`) | 1 | `read_only_nothing_changes` |
| `diag.ha_probes` | – | `diag.manual_run` (HA side) | – | ready, only with diagnostics switched on | 1 | `read_only_nothing_changes` |
| `service.restart` | `service` ∈ {`dnsmasq`, `odhcpd`} | `rc.init.restart` | `rc/init` (not in ACL v8; today only via root login) | **ready** for the first write release (`first_write_release_approval_only`), only with release | 2 | `applies_saved_config_no_undo_manual_if_not_back`: the restart loads the **saved** configuration - if it differs from the current one, it applies this change; there is no taking back; the service does not come back, **manual restore** |
| `wifi.radio_restart` | `radio` ∈ {`radio0` … `radio3`} | `network.wireless.down_up` | `network.wireless/down`, `/up` (in ACL v8) | **locked** (`call_unverified_on_fleet`) | 2 | `up_undoes_down_only_while_path_holds`: a second call (`up`) takes it back, **only as long as the management path holds**, otherwise manually |
| `router.reboot` | – | `system.reboot` | `system/reboot` (not in ACL v8) | **locked** (`modelled_blocked_no_out_of_band`); the existing button remains | 3 | `no_rollback_no_out_of_band_path`: no rollback, manual restore |
| `config.restore` | `version_id` = `bkp_` + 32 hex | none (no exporter) | – | **locked** (`restore_dry_run_only`); Playbook F only provides a test run | 3 | `no_rollback_restore_is_manual`: no rollback, manual |
| `interface.cycle` | `interface` ∈ {`lan`, `wan`, `wan6`} | `network.interface.down_up` | `network.interface/down`, `/up` (not in ACL v8) | **locked** (`recommendation_only_no_acl`), recommendation only | 3 | `up_undoes_down_only_while_path_holds` |

**Never in the catalog** (such an identifier is rejected like any unknown one, the explanation
calls the family): actions on clients (`client.*`: disconnect, block, redirect;
`never_client_action`), firewall (`never_firewall`), VLAN (`never_vlan`), management address
(`never_management_ip`), routing (`never_routing`), firmware (`never_firmware`),
`network reload` (`never_network_reload`), a reboot of `wpad` (`never_wpad_restart`; as
Service name of `service.restart` is `wpad` also not a permitted value), deleting
DHCP leases (`dhcp.*`, `never_dhcp_lease_delete`), UCI writes and commands
(`never_config_write`, `never_shell`).

**Tentative, not decided:** The selection above (only `service.restart` for the first
writing release; Radio restart, router restart, restore and interface off/on
modeled and locked; Auto-Heal only up to risk 1) is the **strict default setting from the
Order for package D**. The owner does not yet have open questions Q5-Q7 (Section 16).
answered; The only thing that has been decided is that 1.53.0 is only observed.

Each entry also has: Version, whether he writes what he interrupts (`disruption`:
none, service, radio, interface, router), the target component, the **facts that the policy
needs** (`needs_facts`, fields of `heal_policy.RiskContext`), the **checks afterwards**
(`verification_probes`, e.g. `service_running_new_pid`, `service_stable_two_polls`,
`root_incident_not_reopened`) and the estimated interruption.

**Test** (`validate(action_type, params)` → `ValidatedAction` with parameters and component,
otherwise `CatalogError` with a code that never repeats the value): the identifier must be a
be exact `str` and be in the catalog (no upper/lower case, no spaces, no
subclass of `str`); Parameters must be a mapping with exactly the known names; everyone
Value must be an exact `str` from the closed set or the fixed form `bkp_` + 32 hex
(complete, `fullmatch`). Each value is read **exactly once**; is checked and retained
same value, as a read-only image. Code: `action_type_invalid`,
`unknown_action`, `never_*`, `params_invalid`, `param_unknown`, `param_missing`,
`param_value_invalid`, `entry_not_in_catalog`, `components_invalid`. A blocked action
passes the form test; She rejects the policy as “Not Supported” with her reasons
off.

**There is only a `ValidatedAction` for the catalog entry itself** (Review PR #77):
`__post_init__` requires `entry` to be **the same object** as `CATALOG[entry.action_type]`
(an identical or modified copy is rejected with `entry_not_in_catalog`), checks the
parameters again and derives the components from them (other components:
`components_invalid`). `dataclasses.replace` runs through the same check.

**DECIDED (Package D):** no rollback type "heals itself via the service supervisor". procd starts
A crashed service is new, but that is not a rollback: `dnsmasq` comes after one
Reboot not up due to a configuration error, procd also fails. The statement for
`service.restart` is therefore the stricter “no configuration change, otherwise manual”.
**DECIDED:** Radio and interface only take names from a fixed list
(`radio0`–`radio3`, `lan`/`wan`/`wan6`), no names supplied by the router – both actions
are blocked and a fixed list cannot be infiltrated.

**1.53.0 does not do anything that calls a router:** `EXECUTABLE_IN_RELEASE` contains only
`observe.evaluate` (no router call). Package C2 includes `service.restart` (dnsmasq only) (Section 18).

Common pre-checks (each `pass`, `fail` or `unknown`; `fail` or `unknown` one
critical blocks): router accessible, identity clear, action supported, rights
available, no simultaneous repair, maintenance observed, no dangerous condition,
Management route OK, components known, restoration clarified (Risk 3 without
Mechanism → lock), release valid, circuit breaker closed.

Confirmed commit (`uci apply` with rollback) exists in rpcd, but it is unused, not in
the ACL, only covers UCI and is lost when rpcd or the router is restarted. None
Watchdog, no second access route.

**As of today (Package D):** Catalog, parameter check, rollback statements and the list of
never allowed families are built and tested (`tests/test_heal_catalog_v1530.py`). None
Entry has one exporter; `router_call` and `required_acl` are just names for explanation and
Exam.

**As of today (Package E):** The common preliminary tests above have been built
(`heal_preflight.py`, Section 7.1). They do not yet call the engine and routes (connection
in the adapter package or C2); 1.53.0 uses it read only for “what would lock”.

### 7.1 Preliminary Checks (`heal_preflight.py`, Package E)

Two parts in one file:

- **The pure core** (no module-level HA import, no clock, no router call):
  `run_preflight(facts, action_type, params, approval=…, limits=…)` leads the thirteen
  Checks from `PREFLIGHT_CHECK_IDS` in this order via a snapshot
  `PreflightFacts` and outputs `PreflightResult`. Each test reports `pass`, `fail`,
  `unknown` or `not_applicable`, whether it is critical for **this** action, a reason code,
  more codes (`detail`) and the facts she read (`facts_used`). Overall verdict:
  `blocked` as soon as a critical check is `fail` **or `unknown`**, otherwise `clear`.
  Unknown never passes a critical test.
- **The Collector** (`collect_preflight_facts(hass, router_id)`, below
  `facts_from_sources(FactSources(…), router_id, wall_now=…)`): builds the snapshot **only
  from what is already in memory** – coordinator data from the last poll, router registry,
  Core version index and lock, Network Intelligence, Security Center, Network Diagnostics,
  Memory of self-healing. No poll, no refresh, no router call, no executor job,
  no retrieval of the Configuration Manager. The HA-related modules are only added to the collector
  imported. Without engine running (its memory has the security clock, holds, locks,
  maintenance window) there is `PreflightError`. `preflight_for(hate, router_id, action, params,
  record=…)` collects and checks in one step, saves nothing, executes nothing.

Each fact (`Fact`) carries value, source (`source`, e.g. `coordinator.data.services`), age
(`age_s`; poll facts with the age of the poll, storage facts 0, registry facts without
Stamp `None`) and if the value is unknown, a reason (`reason`, mandatory). Values are just
Truth values, numbers, short codes or tuples thereof; a value that looks like an IPv4, IPv6 or
MAC address looks like will be rejected. Data from a poll that failed or is older than two
Poll intervals are not used (`poll_failed`, `poll_stale`); then everyone is
Router health facts unknown, never out of the old poll. The age of the poll is
Wall clock minus wall stamp. So that resetting the wall clock after the poll does not contain old data
To make it look fresh, the collector delivers the **backlog** of the wall clock behind the highest
Wall clock time the memory has ever seen (`wall_clock_lag_s` = `SafetyClock.high` minus
wall clock; up to 1 s tolerance 0; never negative, a negative value is rejected). The poll is just
fresh if **age plus lag** is at most two intervals - this is the age vs
the brand of the memory measured -, otherwise `wall_clock_set_back`; the residue is unknown,
the poll is not fresh. The deadline for a release is measured in the same way (table,
`approval_valid`). It is not possible to age the poll on the security clock: the coordinator data
only bear the wall stamp `last_seen`, the memory does not see any poll.

**Strictness that remains (second review of PR #80):** What was wanted was just a reset
counts if it happened **after** the aged (after the poll, after the decision). When it
happened, the memory doesn't know: it only holds the mark `high`, no time of a jump, and
Package E does not change `heal_model`/`heal_store`. That's why the backlog always counts, even if
the jump was before the poll or before the decision. What that means:

- A small NTP step only costs its size (5 s back: a 10 s old poll counts as
  15 s old). Previously, any step over 1 s locked each poll for the entire run.
- A **large distance blocks further.** The wall clock was once one day ahead (the mark is
  saved) and was then corrected, every poll and every release is one day too old:
  `router_reachable` remains `unknown wall_clock_set_back` for every action with router call,
  any release `fail`. In a running instance, this **never** ends - the brand runs with the
  monotonous clock continues, the distance remains the same. **Even a restart doesn't stop it
  immediately:** upon first observation after loading, the mark does not advance by the downtime,
  The gap only shrinks by the time that Home Assistant was off. It ends when the
  Downtime has used up the distance. The solution requires a change to the memory (e.g
  record the distance at start or save the safety time of each jump); that is
  to plan. Until then, it's better to block than fresh on suspicion.
- Leftovers that the backlog does not cover: (1) a jump **before** the poll, which none
  Observation of the memory saw, and then a jump back - the poll works around that
  Forward leap younger (the brand never knew the presented time; same before). (2) Stand
  the engine lasts longer than 900 s (`CLOCK_STEP_MAX_S`, the mark moves no more than this per observation
  far ahead), the part of the residue that lies above it is lost. (3) A memory without
  monotone clock (only in tests; it always has one in operation) leaves the gap with the real one
  time decay.

The collector never throws because of what he reads (Review PR #80): every part runs protected,
an exception is its facts `unknown collector_error`, a value in the wrong form
`unknown value_unreadable`. A maintenance window whose target the model assumes, a code but
cannot carry (capital letters, `@`, address form), makes `component_windows` unknown
(`window_target_unreadable`); a check status like “not checked” becomes `unknown`. He just throws for
his own inputs: no memory, wrong router ID, wall clock outside, security clock
not readable.

| exam | critical for | reads (source) | unknown today / border |
|---|---|---|---|
| `router_reachable` | any action involving a router call or write (also `diag.refresh`); `n/a` for `observe.evaluate`, `diag.ha_probes` | `coordinator.last_update_success`, `data.last_seen`, `update_interval`, `wall_clock_lag_s` (Memory) | older than 2 intervals (`poll_stale`) or age plus delay of the wall clock above (`wall_clock_set_back`): `unknown` |
| `identity_unique` | writing | Registry: state of the record, identity flags (`primary_identity_status`), number of records with this identifier or entry | – |
| `action_supported` | always | Catalog (status, rejection), registry capabilities (`transport.ubus`, `data.services`, `data.wireless`, `config.restore`), `diag_enabled` | locked catalog entries always `fail` |
| `permissions_present` | writing; `n/a` without router call or with HA-side samples | Cache of api methods rejected by rpcd (`_acl_blocked`, memory; api.py has no public access, read behind `_safe_call`, other form → `unknown acl_cache_shape_changed`), login as root (`config_ssh_user_is_root`, no network), for `diag.refresh` the fresh poll | **now never `pass` for a writing action:** `rc/init` is not in ACL v8 → without root `fail acl_does_not_grant`, with root `unknown root_rights_not_verified`; Rights from ACL v8 → `unknown deployed_acl_not_verified` (whether the file is on the router is not in memory). Fills: C2 (a checked rights sample) |
| `no_concurrent_repair` | from risk 1 (`n/a` for `observe.evaluate`) | Memory: Hold, Fleet Pause; for writing additional router lock (engine/external), open repairs on the router, on routers in front of it or behind it (topology of network intelligence), in the fleet (limit 1), circuit breaker/cooldown time/attempts the loop key of the action | Router before/after without topology: `unknown topology_unknown`, never 0 |
| `maintenance_window_ok` | from risk 1, **critical only for Auto-Heal** (and if the path is unknown); with release only displayed | `ni.in_maintenance(entry)` (router or fleet), component memory maintenance window (router reboot: each), effective mode | – |
| `no_critical_state` | writing | fresh poll: memory pressure (> 85% or < 16 MiB frei), CPU-Last (> 100% of cores, only with measured load average), runtime (< 600 s, einstellbar 300–3600 s; 0 ist der Vorgabewert vor dem ersten Lesen → `unknown`); Sperre des Configuration Managers; offene Security-Funde (auch flottenweite ohne Router-Kennung); Vorfälle auf dem Uplink und hinter dem Router (Network Intelligence) | Security Center aus → `unknown security_center_off` (ein ausgeschaltetes Modul sagt nicht „nichts gefunden“) |
| `management_path_available` | schreibende mit Unterbrechung | Katalog (`disruption`), frischer Poll, abhängige Router (Topologie), Funk-Uplink (`sta_interfaces`) | Dienst-Neustart `pass` (kein Link, keine Route, keine Adresse fällt weg) nur mit frischem Poll und bekannter Topologie, sonst `unknown`, Router nicht erreichbar `fail router_unreachable`; Router-Neustart `fail cuts_own_management_path`; Funk mit Routern dahinter `unknown` (deren Uplink-Medium ist nicht bekannt); `lan` `fail`, `wan`/`wan6` `unknown`; leere STA-Liste heißt „keine“ **oder** „Erkennung gescheitert“ → `unknown` |
| `components_known` | schreibende | frischer Poll: `services` (`enabled`), Funk (`wifi_radios.phy`), Schnittstellen (`logical_name`); Versionsindex; Registry | **`odhcpd` wird nicht gepollt** (`DEFAULT_SERVICES`) → `unknown service_not_in_poll`; Funk über den iwinfo-Weg trägt andere Namen → `unknown radio_not_identified`; ein absichtlich abgeschalteter Dienst `fail service_disabled_on_purpose` |
| `config_captured` | Konfiguration ändernde Aktionen (Katalog v1: `config.restore`) und gespeicherte Konfiguration anwendende (`CONFIG_APPLYING`: `service.restart`, `router.reboot`), sonst `n/a` | Restore: Versionsindex des Core (Speicher), neueste `ok`/`partial`-Sicherung jünger als 24 h; Dienst- und Router-Neustart: `service_config_unapplied` | **Dienst- und Router-Neustart heute immer `unknown config_drift_not_tracked`**; auch mit der Anbindung aus Paket G bleibt es unbekannt (`running_config_not_tracked`, Abschnitt 7.2: der Configuration Manager kennt die laufende Konfiguration nicht); unbekannt sperrt |
| `backup_present` | wie oben | Versionsindex: `ok`, Prüfstatus `valid`, Prüfsumme vorhanden, jünger als 24 h | `unverified` → `fail backup_not_validated` |
| `recovery_path_checked` | schreibende | Katalog (Rollback-Art, Grundrisiko), Fähigkeit `config.restore`, Sicherungen, Ergebnis von `management_path_available` | Wiederherstellen ist ein Probelauf: **Sicherung vorhanden, aber nicht wiederherstellbar → `fail restore_unavailable_dry_run_only`** (Detail `backup_present_not_restorable`); Risiko 3 → `fail no_recovery_mechanism`; Funk: zweiter Aufruf nur, solange der Weg hält; Dienst-Neustart `pass manual_recovery_statement` (die ehrliche Aussage des Katalogs) **nur, wenn `management_path_available` bestand und eine Freigabe nötig ist**; Router nicht erreichbar (Weg-Prüfung `fail`) → `fail router_unreachable` wie dort; sonst `unknown`; liest dann die Fakten der Weg-Prüfung |
| `approval_valid` | schreibende ab Risiko 2; Risiko 1 außerhalb von Auto-Heal; sonst `n/a` | der übergebene `RemediationAction`-Datensatz: gleicher Router, Aktion, Parameter; **Datensatz im Zustand `approved`** (`EXECUTION_START_STATE`, von dort beginnt die Ausführung; sonst `fail approval_record_state`); Freigabe `approved`; Guard-Kennung; `binding_hash` = `binding_hash(Datensatz mit diesem Fingerabdruck)`; Rückstand der Wanduhr bekannt (`wall_clock_lag_s`, unbekannt → `unknown`), Wanduhr nicht vor der Entscheidung (Zeit des Schritts nach `approved` in der Historie); Frist gegen die Wanduhr der Momentaufnahme (`approval_expired`) **und** gegen Wanduhr plus Rückstand (`wall_clock_set_back`), höchstens 15 min voraus und höchstens 15 min nach der Entscheidung | die Freigabe des Guard selbst prüft C2; über einen Neustart sieht E ein Zurückstellen nicht (Pflichten 4 und 7 unten) |

**Fingerabdruck** (`state_fingerprint`, `PreflightResult.fingerprint`): sha256
(`canonical_sha256`) über die Router-Kennung und die Werte der Fakten in `FINGERPRINT_FACTS`;
statt Alter, Prozentwerten und Client-Zahlen gehen nur ihre Schwellen ein (`poll_fresh`,
`memory_high`, `cpu_overloaded`, `recent_reboot`). Seit dem Review von PR #80 gehen auch
`lease_routers` (ein neuer Router mit Lease hängt nun am Dienst), `service_config_unapplied` und
der Vorfall ein (Typ, Status, Schwere, Wurzel, Ursachenstatus und -stufe; nicht Konfidenz,
Familienzahl, Frische). Der Test pinnt die Liste wörtlich. Gleiche Fakten ergeben denselben Wert, jede
Änderung eines relevanten Fakts (auch bekannt → unbekannt) einen anderen. Keine Adresse,
kein Geheimnis, keine Freigabe (sonst wäre die Bindung zirkulär). Eine Freigabe bindet über
`expected_binding(record, fingerprint)`; ändert sich der Zustand, passt sie nicht mehr.

**Bindung und Frist:** Ein Ergebnis gilt nur für (Router, Aktion, Parameter) und für
`valid_for_s` Sekunden **Sicherheitszeit** ab `facts.safe_at` (Standard 120 s, einstellbar
10–300 s). `result.validity(router_id=…, action_type=…, params=…, safe_now=store.now())`
antwortet `valid`, `blocked`, `expired`, `not_yet`, `other_router`, `other_action` oder
`tampered`. Ein Sprung der Wanduhr bewegt die Sicherheitsuhr nicht (Abschnitt 5.2) und
verlängert oder beendet ein Ergebnis nicht.

**Kein grünes Ergebnis von außen** (wie `gate`): `PreflightResult` nimmt nur Fakten (genau
`PreflightFacts`, jedes Feld genau `Fact`), Aktion, Parameter (einmal gelesen, eingefroren),
den Datensatz mit der Freigabe (genau `RemediationAction`) und Grenzen (genau
`PreflightLimits`). Urteil, Prüfungen, Fingerabdruck und Frist sind `init=False` und werden in
`__post_init__` berechnet; `dataclasses.replace` kann nur Eingaben tauschen und prüft dann neu.
Die Aktion wird erneut gegen den Katalog geprüft (`try_validate`). Das Ergebnis hält eine neu
geprüfte **flache** Kopie der Fakten: das `PreflightFacts`-Objekt ist neu, die einzelnen
`Fact`-Objekte teilt es mit dem Aufrufer (sie sind eingefroren). Ändert jemand ein geteiltes
`Fact` mit Gewalt, hält die Kopie das nicht fern – `validity()` meldet es als `tampered`, weil
die Prüfungen nicht mehr aus den gespeicherten Fakten folgen (Test). Die Grenzen werden bei jedem Ergebnis und bei jeder
Nachprüfung erneut gegen ihre Schranken geprüft, die geteilte Standard-Instanz zusätzlich gegen
die Standardwerte, und die Gültigkeitsdauer wird in ein privates Feld kopiert. `validity()`
rechnet vor `valid` alles aus den gespeicherten Fakten nach (auch `in_release` und
`executable_now`); ein hinter dem Rücken der eingefrorenen Klasse geändertes Feld ergibt
`tampered`.

**Was die Fälschungserkennung kann und was nicht (ehrlich):** Sie hat **kein Geheimnis**. Sie
erkennt nur **widersprüchliche** Änderungen: ein abgeleitetes Feld, das nicht mehr aus den
gespeicherten Eingaben folgt; Grenzen außerhalb ihrer Schranken; die geänderte Standard-Instanz;
eine Dauer, die nicht zur bei der Erzeugung geprüften passt. Wer Eingaben **und** alle
abgeleiteten Felder stimmig ändert (etwa `facts.safe_at`, `safe_at` und `valid_until` gleich
weit nach vorn, oder Grenzen innerhalb der Schranken samt privatem Feld), wird nicht erkannt;
ein Test hält genau diese Grenze fest. Auch geschmiedete Fakten (etwa `wall_clock_lag_s=0`
nach einem Zurückstellen) sieht der Kern nicht. **Und nicht nur geschmiedete:** über einen
Neustart von Home Assistant liefert auch der Sammler selbst ehrliche Fakten, mit denen eine
längst abgelaufene Freigabe besteht (Pflicht 7, mit Beispiel). Deshalb gelten die Pflichten für
C2 unten.

**Verbindliche Pflichten für das Paket, das die Vorabprüfung anbindet (C2):**

1. Die Fakten **selbst mit dem Sammler bauen** (`collect_preflight_facts`), nie von außen
   annehmen (der Kern prüft Form, nicht Herkunft).
2. **Unmittelbar vor dem Router-Aufruf neu sammeln und neu prüfen**; `validity()` vergleicht
   nur mit den eigenen gespeicherten Fakten, nicht mit dem Zustand von jetzt.
3. Die Vorabprüfung **vor dem Nehmen der Reparatur-Sperre** laufen lassen oder die eigene Sperre
   ausnehmen (sonst sperrt sie sich mit `repair_running` selbst).
4. Die **Freigabe des Guard selbst prüfen**: vorhanden, nicht verbraucht, Prüfsumme gleich
   `binding_hash`, nicht abgelaufen – beim Guard, nicht nur im Datensatz.
5. Den **Zustand des Datensatzes prüfen** (die Vorabprüfung verlangt `approved`; C2 hält den
   Übergang `approved → executing` atomar mit der Prüfung).
6. Den **echten Ausführungsweg** übergeben, nicht den eingestellten Modus (davon hängt ab, ob
   `maintenance_window_ok` kritisch ist).
7. **Freigaben überleben keinen Neustart von Home Assistant:** C2 behandelt jede Freigabe,
   die vor dem aktuellen Start entschieden wurde, als abgelaufen, und zählt die vergangene Zeit
   zusätzlich als das Größere aus Wanduhr- und Sicherheitszeit seit der Entscheidung. Grund:
   `Approval` trägt nur die Wanduhrzeit `expires_at`, der Datensatz keine Sicherheitszeit der
   Entscheidung (Paket E ändert `heal_model` nicht), und über einen Neustart sieht der Speicher
   ein Zurückstellen nicht. Beispiel: entschieden um T0 für 600 s, gleich danach die Wanduhr
   eine Stunde zurück, Home Assistant nach 1 h 30 s Ausfall neu gestartet. Die Fakten des
   Sammlers zeigen keinen Rückstand, Wanduhr und Sicherheitsuhr je 50 s seit der Entscheidung –
   die längst abgelaufene Freigabe **besteht** `approval_valid`.
   `test_known_gap_c2_duty_7_approval_survives_restart_clock_set_back` hält dieses heutige
   Verhalten fest; es ist keine Zusage. In einer laufenden Instanz misst E die Frist gegen
   Wanduhr plus Rückstand und sperrt vor der Entscheidung. Das Laden des Speichers bricht
   einen APPROVED-Datensatz bei einem Neustart schon ab (`approval_lost_on_restart`, Tabelle
   in Abschnitt 5); C2 nimmt den Datensatz deshalb nur aus dem Speicher, nie aus einer Kopie,
   die über einen Start gehalten wurde.
8. **Den Fingerabdruck beim Freigeben mit denselben Sammler-Eingaben bilden** wie die letzte
   Vorabprüfung vor dem Router-Aufruf (`incident_id`, `exclude_action_id` an
   `facts_from_sources`/`collect_preflight_facts`). Sonst passt die Bindung nie
   (`approval_bound_to_other_state`: sicher gesperrt, aber nie ausführbar).
9. **Die nicht zutreffenden Prüfungen mit dem Datensatz speichern:** `to_model_checks()` lässt
   sie weg (das Modell kennt kein `not_applicable`), deshalb lässt sich die gespeicherte Liste
   allein nicht nachprüfen – fehlt eine Prüfung, weil sie nicht zutraf oder weil sie verloren
   ging? C2 bzw. das Adapter-Paket speichert die Kennungen (`to_dict()["not_applicable"]`) oder
   den Ausführungsweg, aus dem sie folgen, mit dem Datensatz.

**Fakten für die Richtlinie** (für das Adapter-Paket): `risk_context_for(facts, aktion,
params)` → `heal_policy.RiskContext`, `incident_facts_for(facts, aktion, params)` →
`IncidentFacts` (oder `None` ohne Vorfall). Was die Momentaufnahme nicht weiß, bleibt `None`.
`service_dependant_routers`/`_clients` sind Untergrenzen aus den DHCP-Leases dieses Routers
(Router über die MACs der Registry); 0 gesehene Leases heißt `None`, nicht 0 (statische
Adressen sieht man nicht). `service_config_unapplied` kommt aus der Momentaufnahme (heute
unbekannt, auch mit Paket G, Abschnitt 7.2), `source_families` wird auf 64 begrenzt statt zu werfen,
`clients_on_target` `None` (Clients je Funk sind nicht zugeordnet), `temporal_only` und
`cause_outside_router` bleiben `None` (Paket F); `target_fact` ist `direct` nur, wenn der
Dienst der Aktion im frischen Poll eingeschaltet ist und nicht läuft.

**Heute unbekannt und wer es füllt:** Rechte der Root-Anmeldung und Stand der ACL auf dem
Router (C2); ob die gespeicherte Dienst-Konfiguration geladen ist (auch Paket G weiß es
nicht: es bräuchte einen Blick auf die laufende Konfiguration, Abschnitt 7.2); `odhcpd` im Poll
(eigenes kleines Paket oder C2: `DEFAULT_SERVICES`); Uplink-Medium der abhängigen Router und
Funkname des iwinfo-Wegs (F/C-Funk, gesperrt); ob eine Wiederherstellung ausführbar ist (kein
Ausführer); Ursache außerhalb des Routers, nur zeitliche Nähe (F); Alter der Registry-Fakten
(die Registry stempelt sie nicht); ein öffentlicher Zugriff der api auf den ACL-Cache (späteres
Paket; heute das private `_acl_blocked` hinter `_safe_call`).

**DECIDED (Paket E):**

- `router_reachable` ist für **jede** Aktion mit Router-Aufruf kritisch, auch für den lesenden
  `diag.refresh` (ein Refresh eines ausgefallenen oder veralteten Routers beweist nichts).
- Eine Wartung sperrt nur Auto-Heal; mit Freigabe wird sie angezeigt (ein Mensch entscheidet),
  bei unbekanntem Weg sperrt sie.
- `heal_model.CheckOutcome` kennt kein `not_applicable`, und Paket E ändert das Modell nicht
  (Review PR #80): eine nicht zutreffende Prüfung hat **keine** Modellform und wird **nie** als
  `pass` gespeichert. `to_model_checks()` lässt sie weg, `PreflightResult.not_applicable` und
  `to_dict()["not_applicable"]` nennen sie, `CheckResult.to_model()` wirft für sie. Das
  Speicherformat bleibt unverändert (kein neuer Wert). Das Adapter-Paket kann den Wert ergänzen.
- Eine Freigabe zählt nur auf einem Datensatz im Zustand `approved` (`EXECUTION_START_STATE`).
- Ein Dienst-Neustart wendet die gespeicherte Konfiguration an: `config_captured` verlangt
  `service_config_unapplied = false` (heute unbekannt, sperrt; Paket G ändert das nicht). Seit dem zweiten Review von
  PR #80 auch für `router.reboot` (er wendet alle gespeicherte Konfiguration an; zusätzlich
  bleibt er über `no_recovery_mechanism` gesperrt).
- `management_path_available` für den Dienst-Neustart besteht nur mit frischem Poll und
  bekannter Topologie; `recovery_path_checked` dort nur, wenn der Weg bestand und eine Freigabe
  nötig ist; ist der Router nicht erreichbar, scheitern beide (`router_unreachable`).
- Die Wanduhr-Prüfung rechnet mit dem Rückstand hinter der Marke des Speichers statt mit
  „zurückgestellt ja/nein“ (zweites Review von PR #80). Die Zeit eines Sprungs ist im Speicher
  nicht bekannt, also zählt der Rückstand auch für Sprünge vor dem Poll oder der Entscheidung;
  die Strenge bei großem Abstand steht oben („Strenge, die bleibt“).
- Flottenweite Security-Vorfälle (ohne Router-Kennung) zählen für jeden Router.
- Speicherdruck: über der Schwelle ist hoch, auf ihr nicht (`>`, die Regel des Coordinators);
  eine Freigabe mit `expires_at` gleich jetzt ist abgelaufen (die Frist ist exklusiv).
- Als laufende Reparatur zählen offene Datensätze nach der Planung (ab `preflight`, ohne
  Endzustände); für die Flotten-Grenze die, die eine Sperre halten oder freigegeben sind.
- Konfiguration ändernd ist im Katalog v1 nur `config.restore`.

### 7.2 Anbindung an den Configuration Manager (`heal_config_link.py`, Paket G)

**Stand heute:** gebaut und getestet (`tests/test_heal_config_link_v1530.py`), **nicht an die
Engine angebunden** (die Naht `HealFactsProvider` aus Paket X steht in Abschnitt 2.1; wie man
sie füllt, steht unten). Nur lesen: kein Router-Aufruf, kein Wiederherstellen, kein Probelauf,
kein Audit-Eintrag, kein Laden eines Speichers. Ein Test mit dem echten Core und dem
aufzeichnenden api-Objekt des Coordinators weist null Router-Aufrufe nach
(`test_recorded_calls_zero_router_calls`): der einzige Aufruf beim Anbieter ist der Vergleich
zweier gespeicherter Versionen.

**Was der Vergleich doch schreibt (Korrektur, Review PR #82):** die frühere Aussage „nichts wird
geschrieben, kein Bus-Ereignis“ stimmte nur bei unversehrten Artefakten. Ist ein gespeichertes
Artefakt beschädigt (Prüfsumme oder Größe falsch), markiert der Versionsspeicher des Core die
Version beim Vergleich als `corrupt`, ist die Datei gelöscht, als `missing`; er speichert seinen
Index **einmal** (`openwrt_router.config_catalog`) und feuert **ein** Bus-Ereignis
`configuration.integrity_failed` mit `{version_id, status: corrupt|missing}`. Das
geschieht einmal je beschädigter Version, ohne Router-Aufruf; der Fakt ist dann `diff_failed`.
Beim nächsten Lesen ist die Version nicht mehr vergleichbar, es wird nichts mehr geschrieben.
Sonst schreibt die Anbindung nichts. Das ist Verhalten des Core, nicht dieses Moduls; Paket G
ändert es nicht (Test `test_review_compare_over_a_damaged_artifact_writes_once`, beide Fälle).

**Quellen.**

- Der **Versionsindex** des Core im Speicher (`core.versions.records(router_id)`, nur wenn
  `loaded`; ein Core, der nicht geladen oder geschlossen ist, zählt als nicht laufend). Je
  Version: Kennung (`bkp_…`), angelegt und – bei einer Wiederholung desselben Inhalts – zuletzt
  wieder gesehen, Status, Prüfstatus, ob das Archiv eine sha256 trägt, die Prüfsumme des
  UCI-Inhalts und die Art (`full_archive`, `uci_snapshot`, `partial`). Die Prüfsumme des Inhalts
  wird nur verglichen und nie ausgegeben.
- Der **Vergleich zweier gespeicherter Versionen**:
  `ConfigurationApi.async_compare(ConfigRef.backup(a), ConfigRef.backup(b),
  actor=Actor.for_module("self_healing"))`. Beide Verweise sind Sicherungsverweise, also liest
  der Core nur die gespeicherten Artefakte.
- **Nicht benutzt**, weil sie den Router lesen oder schreiben: die Live-Drift-Prüfung
  (`async_detect_drift`, `DriftReport`), der Probelauf des Wiederherstellens
  (`async_prepare_restore`: Router-Verbindung, Audit). Die Drift-Zusammenfassung des
  Router-Zustands nennt keine Bereiche und hilft deshalb nicht.

**Beobachtungen.** Jede vergleichbare Version (Status `ok`, Prüfstatus `valid` oder
`unverified`, mit Inhaltsprüfsumme) ist eine Beobachtung ihres Inhalts beim Anlegen und, wenn
sie wiederholt wurde, beim letzten Wiedersehen. Die Wiederholung einer älteren Version
(Deduplizierung vergleicht nur mit der neuesten Version derselben Art) wird über das
Wiedersehen richtig als Rückkehr zum alten Inhalt erkannt.

**Zeitfenster (DECIDED, Review PR #82).** Feste Konstante `CONFIG_CHANGE_WINDOW_S = 86400`
(24 h). Das Fenster endet am Ende `E` = `before` (Beginn des Vorfalls; ohne Vorfall die
Momentaufnahme `wall_at`) und beginnt bei `S = E − 24 h`. Es zählen nur Beobachtungen **strikt
vor** `E`. Verglichen wird die **neueste Beobachtung bei oder vor `S`** (die Basis) mit der
**neuesten Beobachtung vor `E`**. Der Vergleich zeigt damit die **Vereinigung** aller Änderungen
im Fenster: eine frühere Änderung im Bereich des Vorfalls wird nicht von einer späteren
Änderung anderswo verdeckt (früher wurde nur die letzte Änderung verglichen). Die Regeln, in
dieser Reihenfolge:

| Lage im Speicher | Ergebnis |
|---|---|
| keine vergleichbare Beobachtung vor `E` | unbekannt `no_usable_version` |
| keine Beobachtung bei oder vor `S` | unbekannt `window_base_missing` (**nie** „keine Änderung“) |
| zwei verschiedene Inhalte mit derselben Zeit ab der Basis (auch an der Basis selbst) | unbekannt `ambiguous_order` |
| keine Beobachtung nach der Basis | unbekannt `change_too_old`: die letzte Änderung ist älter als das Fenster oder nicht belegt |
| im Fenster nur der Inhalt der Basis gesehen (gleicher Inhalt an beiden Enden, nichts anderes dazwischen) | unbekannt `no_change_seen` (siehe unten: **nie** ein bekanntes „keine Änderung“) |
| am Ende wieder der Inhalt der Basis, dazwischen ein **gespeicherter** anderer (A→B→A) | unbekannt `changed_and_reverted` |
| der Basis-Inhalt wurde zuletzt **vor** `S` gesehen, bevor der erste andere Inhalt kam | unbekannt `change_may_predate_window`: die erste Änderung kann vor dem Fenster liegen |
| sonst | Paar (`VersionPair`), der Vergleich entscheidet |

**Nie ein bekanntes „keine Änderung“ (DECIDED, zweites Review PR #82).** Der Speicher kann nie
belegen, dass sich nichts geändert hat: eine Änderung kann noch nicht gesichert sein (der alte
Inhalt wurde zuletzt Stunden vor dem Beginn gesehen), ein A→B→A kann ohne eine Version von B
geblieben sein, ein neuer Inhalt kann genau zum Beginn gesichert worden sein (er zählt nicht,
„strikt davor“). In der Simulation der Tests hat rund ein Viertel der Läufe, in denen der
Speicher keine Änderung zeigt, in Wahrheit eine Änderung im Fenster (442 von 1548). Deshalb gibt
diese Anbindung `diff_proven` nur `true` oder unbekannt, **nie `false`** – dieselbe Regel wie für
`config_change_24h`. Auch ein Vergleich, der keine Änderung zeigt, ist `no_change_seen`
(unbekannt). `Selection.no_change_seen` (in `to_dict()` unter `window.no_change_seen`) ist nur
eine Anzeige „im Speicher keine Änderung gesehen“, nie ein Fakt.

Strenge Lesart (DECIDED): „belegt“ heißt, **jede** verglichene Änderung liegt nachweislich im
Fenster (`first_changed_after ≥ S`). Wird nur einmal am Tag gesichert, liegt die Basis oft vor
`S` und der Fakt bleibt `change_may_predate_window` – das ist gewollt: eine ältere Änderung ist
keine Drift dieses Vorfalls. Eine Änderung, die älter ist als das Fenster, macht F also nie
zuständig (Review-Fall „Änderung vor Monaten“).

**Ehrlich: mit einer Sicherung am Tag ist Playbook F fast wirkungslos (akzeptiert für 1.53.0).**
Belegt ist eine Änderung nur, wenn der alte Inhalt **innerhalb** der 24 h vor dem Beginn noch
gesehen wurde und danach ein neuer. Bei einer Sicherung am Tag liegt die letzte Beobachtung des
alten Inhalts meist mehr als 24 h zurück. Das Review hat es nachgemessen: eine Änderung 20 h vor
dem Vorfall, von der nächsten täglichen Sicherung erfasst, für jede der 24 möglichen
Anfangsstunden – **0 von 24** belegt (immer `change_may_predate_window`). F wird damit erst
wirksam, wenn öfter gesichert wird oder eine Sicherung angelegt wird, sobald eine Drift erkannt
ist (beides nicht in Paket G). Bis dahin bleibt der Fakt meist unbekannt; das ist die sichere
Richtung (F schlägt ohnehin nichts vor).

`VersionPair`: Basis, die neueste Version, `first_changed_after` (zuletzt den Basis-Inhalt
gesehen vor dem ersten anderen; ≥ `S`), `changed_after` und `changed_at` der **letzten**
Änderung im Fenster (zuletzt den Inhalt davor gesehen, zuerst den neuen gesehen). Jede Änderung
liegt nach `first_changed_after`, die letzte in `(changed_after, changed_at]` (Zufallstest gegen
simulierte echte Änderungszeiten). Die **Sicherung des Plans** ist das neueste von Hand
wiederherstellbare Archiv (`ok`, gültig oder ungeprüft, mit sha256, `full_archive`) mit dem
Basis-Inhalt unmittelbar vor der ersten Änderung, sonst die Basis selbst (`backup_present` dann
`false`).

**Grenze (bekannt):** der Vergleich zeigt nur die Netto-Änderung zwischen den Enden. Ein Bereich,
der im Fenster geändert und **vor** dem Ende wieder zurückgesetzt wurde, während sich ein anderer
Bereich dauerhaft änderte, erscheint nicht. Ganz zurückgesetzte Fenster (A→B→A) sind nur
erkannt (`changed_and_reverted`), wenn B gespeichert wurde; sonst ist es `no_change_seen`.
Teilweise zurückgesetzte nicht. Dafür müsste man jede
Zwischenversion vergleichen; das tut Paket G nicht.

**Zeitgrenze (DECIDED):** `ConfigFact.changed_at` ist die **spätere** Grenze der **letzten**
Änderung im Fenster, also der Zeitpunkt, an dem sie beobachtet wurde. Playbook F verlangt
`changed_at < started_at`. Weil die wirkliche Änderung ≤ `changed_at` liegt, ist sie dann strikt
vor dem Beginn des Vorfalls; die frühere Grenze könnte eine Änderung als „vorher“ werten, die
erst danach geschah. Für `config_change_24h` gilt dieselbe Fensterlogik mit der Momentaufnahme
als Ende: „ja“ nur, wenn ein belegter Vergleich einen der Bereiche des Ziels nennt, die erste
verglichene Änderung im Fenster der letzten 24 h vor `wall_at` liegt (`first_changed_after ≥
wall_at − 24 h`) und `changed_at` nicht nach `wall_at`.

**Grenze der Uhren (bekannt, nicht erkennbar):** beide Seiten benutzen die Wanduhr (Network
Intelligence Epoch-Sekunden, der Configuration Manager UTC-Zeitstempel). Ging die Uhr beim
Speichern einer Version nach und sprang später vor, ist deren Stempel zu früh; eine Änderung
nach dem Beginn kann dann als „vorher“ erscheinen und Playbook F wählen. Niemand sieht das im
Speicher. Die Richtung ist vorsichtig: F schlägt nichts vor, es ersetzt höchstens einen
Neustart-Vorschlag durch einen Plan, der nie ausführt. Network Intelligence verschiebt seine
Zeiten bei einem Sprung, der Versionsindex nicht.

**Was gefüllt wird und was unbekannt bleibt:**

| Fakt | gefüllt | unbekannt (Grund) |
|---|---|---|
| `ConfigFact.version_known`, `version_id`, `backup_present` | mit Paar: die Sicherung des Plans; ohne Paar: die neueste nutzbare Version; leerer Index: `false`/`false` („keine Sicherung“ ist ein bekanntes Nein) | Index nicht lesbar: `core_not_running`, `versions_not_loaded`, `source_error`, `invalid_router_id` |
| `diff_proven`, `changed_areas`, `change_risk`, `changed_at` | Vergleich des Paars gelesen: `true` mit Bereichen, höchstem Risiko (unbekannt, wenn ein Risiko fehlt) und `changed_at`; **nie `false`** | `no_usable_version`, `window_base_missing`, `change_too_old`, `no_change_seen` (im Fenster nur der Basis-Inhalt gesehen oder der Vergleich zeigt keine Änderung), `changed_and_reverted`, `change_may_predate_window`, `ambiguous_order`, `diff_not_read`, `diff_other_versions`, `diff_failed`, `diff_unreadable`, `diff_truncated`, `diff_area_unknown`, `config_one_sided`, `secrets_not_comparable` |
| `restore_check` | – | **immer** `None` (`restore_dry_run_not_run`: der Probelauf spricht mit dem Router) |
| Vorabprüfung `backups` | auf einem sauberen Speicher dieselben Zeilen wie `heal_preflight._backup_facts` (Test), neueste zuerst, höchstens 64; Abweichungen auf einem seltsamen Speicher siehe unten | wie oben (Index nicht lesbar); Einträge vorhanden, aber keiner lesbar: `source_error` (nicht „keine Sicherung“) |
| Zusammenfassung `config_captured`, `backup_present` | `current`/`outdated`/`none` bzw. `verified`/`unverified`/`outdated`/`none`, nach den Regeln der Prüfungen (Test gegen `run_preflight`) | `snapshot_time_ahead`, `backup_time_ahead` |
| `service_config_unapplied` | – | **immer** `running_config_not_tracked`: der Configuration Manager liest nur die gespeicherte UCI-Konfiguration, nie die laufende. Ein Dienst- oder Router-Neustart bleibt damit gesperrt |
| `config_change_24h` | `true`, wenn ein Vergleich eine Änderung in einem der Bereiche des Ziels im Fenster belegt (Fensterlogik wie oben) | sonst `None`, **nie `false`** (der Speicher kann nicht belegen, dass sich nach seiner neuesten Version nichts geändert hat); ein `str` statt einer Liste von Bereichen gibt `None` |
| Wiederherstellen | – | `restore_executable` immer `false`, `reasons.restore = restore_unsupported_dry_run_only`; `DriftPlan` lehnt jeden anderen Wert ab |

`ConfigLink.reasons` nennt zu jedem unbekannten Fakt den Grund (Codes aus `REASONS`, deutsche
Texte in `REASON_TEXT_DE`). `to_dict()` enthält Kennungen, Codes, Zeiten und Bereiche, keine
Prüfsumme, keine Adresse, keinen Konfigurationsinhalt. Fehler werden nur mit ihrem Typnamen
protokolliert.

**Strenge beim Vergleich (DECIDED):** ein abgeschnittener Vergleich, eine einzige nicht
vergleichbare Änderung oder eine vergleichbare Änderung ohne bekannten Bereich macht den ganzen
Vergleich unbekannt – sonst könnte ein fehlender Bereich F übersehen lassen. Nicht vergleichbar
ist entweder eine Konfiguration, die nur auf einer Seite vorliegt (der Anbieter meldet sie ohne
Abschnitt und Option: `config_one_sided`, eigener neutraler Text), oder ein Geheimnis mit
anderem Installationsschlüssel (`secrets_not_comparable`); kommt beides vor, gilt
`config_one_sided`. Ein Vergleich anderer Versionen als des gewählten Paars (auch ein
Live-Verweis) zählt nicht.

**Gleichheit mit den Vorabprüfungen (abgeschwächt, Review PR #82):** die Sicherungsfakten
(`backups`) stimmen mit dem eigenen Sammler der Vorabprüfungen (`heal_preflight._backup_facts`)
nur auf einem **sauberen** Speicher überein. Auf einem seltsamen Speicher weicht die Anbindung
mit Absicht ab (ein Test hält jede Abweichung fest,
`test_review_parity_with_the_preflight_holds_on_clean_stores_only`):

| Speicher | Anbindung | `heal_preflight._backup_facts` |
|---|---|---|
| doppelte Kennung | einmal (die erste) | beide Zeilen |
| Version eines anderen Routers | weggelassen | behalten |
| Zeit außerhalb `0..TIME_MAX` | weggelassen (ist dann nichts lesbar: `source_error`) | behalten |
| Einträge vorhanden, keiner lesbar (Kennung und Zeit) | unbekannt `source_error` | bekannt `()` („keine Sicherung“) |
| `records()` antwortet `None` | unbekannt `source_error` | unbekannt `versions_unknown` |

Dass `_backup_facts` bei einem nicht iterierbaren Ergebnis oder einem Generator, der mitten im
Lesen scheitert, eine Ausnahme wirft, gehört zu Paket E und ist hier nicht geändert.

**So steckt ein späteres Paket die Anbindung ein** (Paket G verdrahtet nichts; `heal_engine.py`
bleibt unverändert):

1. **In der Faktenquelle** (`HealFactsProvider.facts(context)`, synchron, ohne I/O, in der
   Ereignisschleife):
   `link = heal_config_link.config_link_for(hass, context.router_id, wall_now=time.time(),
   before=<Beginn des Vorfalls>, diff=<StoredDiff aus dem Zwischenspeicher oder None>)`.
   `config_link_for` only reads the memory and only throws if you make incorrect entries
   (`ConfigLinkError`; the engine counts an exception from the source as “nothing known”).
   `before` is the beginning of the incident in Wall Clock Seconds from Network Intelligence
   (`first_seen`). The data set has it rounded to milliseconds (`params.first_seen`);
   Anyone who takes this value deducts 0.001 s so that “strictly before” is not caused by rounding
   is softened.
2. **Read the comparison outside of the decision-making process**, such as when an incident is reported
   or the version index changes: `link = await async_config_link_for(hass, router_id,
   wall_now=…, before=…)` (oder `async_read_stored_diff(core.manager.api(1), knowledge,
   before=…)`; dort ist `before` Pflicht, ohne gültigen Wert gibt es `None` and no call)
   and `link.diff` each (router, `base_id`, `other_id`). An outdated one
   Cache storage is harmless: the comparison no longer matches the selected pair
   Fact `diff_other_versions` (unknown).
3. **Playbook F:** Give `heal_playbooks.Evidence(…, config=link.config_fact)` to `assess`.
4. **Policy:** `HealFacts(config_change_24h=link.config_change_24h(areas_of_target),
   context=replace(risk_context, service_config_unapplied=link.service_config_unapplied.value),
   …)` (der Wert ist heute immer `None`).
5. **Preflight checks:** `dataclasses.replace(collect_preflight_facts(…),
   **link.preflight_overrides())` setzt `backups` und `service_config_unapplied`.
6. **Never:** compare a live reference, `async_prepare_restore` or `async_detect_drift`
   call from the fact source, use an actor other than `self_healing` or
   Set `restore_executable` (the guy rejects it).

**Mandatory rules for the package that wires the adapter** (Review PR #82, eight from the
first round, 9 and 10 from the second):

1. The same `before` for async reading (`async_config_link_for` / `async_read_stored_diff`)
   and the synchronous call (`config_link_for`); otherwise the comparison belongs to someone else
   Window and the fact is `diff_other_versions`.
2. Cache the comparison by (Router, `base_id`, `other_id`), not by time.
3. Perform a comparison no more than once per pair (writes over a corrupted artifact
   the core the first time, see above).
4. There is **no known no** from this module: `diff_proven` is `true` or `None`, never
   `false`; `None` (also `no_change_seen`) and a missing area are called “unknown” and are
   never a permission (e.g. for a restart). `Selection.no_change_seen` is just a display.
5. Never compare live references (`ConfigRef.live`); only two backup references.
6. Never call `async_detect_drift` or `async_prepare_restore` (both talk to the router).
7. `config_change_24h` give a list of areas, never a `str` (a `str` gives `None`).
8. Treat every exception from the connection as “nothing known”, never as “safe”.
9. The start of the incident comes from a value rounded to milliseconds
   (`params.first_seen`), `before` = this value − 0.001 s; otherwise the rounding will be “strict.”
   before” on.
10. Rebuild and cache the connection every time the version index changes, not for every change
    Clock: the synchronous path costs around 9 µs per version (measured 8–12 µs; maximum 1000
    versions per router, i.e. around 10 ms).

### 7.3 Check after repair (`heal_verify.py`, package H)

**As of today:** built as pure logic with a collector who only reads. No HA import, none
Router call, no time source (the times come from the caller as security time), none
`await`. The engine doesn't call it yet; Model and memory are unchanged.

**The five classes** are `heal_model.VerificationResult` (same as order §11 and draft):
`resolved` (successfully resolved), `partial` (partially), `not_resolved` (not resolved),
`unknown` (condition unknown), `new_fault` (new fault caused). The rules, in this
Order (`_decide`):

1. **`new_fault`**: some criterion is measured **worse** (`worse`). always wins,
   also against improvement and against the unknown; `escalate` is then true and that
   Result final. The module only reports that I have to escalate.
2. **`unknown`**: some criterion is unknown. Likewise if the time or evidence situation
   no judgment allowed (gate review below), and when the incident is resolved, the **effect** of the
   Action but was not seen (`action_effect_not_seen`: never credited to the action).
3. **`not_resolved`**: the effect of an action taken is not seen and the incident
   not resolved; or neither the incident nor a target condition has improved. Likewise, if
   the incident is resolved, but a guard is **bad on both sides** (`not_improved`:
   administrative route or WAN `down`, before and after) and a letter was executed;
   without writing it is `unknown` (Review PR #83, P3-10). Another incident or a
   disrupted dependent routers that were there before and remained the same
   `held` and do not hinder anything (Review 2, NEW-3).
4. **`resolved`**: the incident has been **measured** solved (`incident_cleared` = `improved`) and has
   Held for 300 s, every target state is improved or maintained, every effect seen, none
   Guards worse or bad on both sides, nothing unknown.
5. **`partial`**: otherwise, if the incident or a target condition has improved.

**Assignment** (`attribution`): `action` only with a writing catalog action
Call result `ok`; `action_unconfirmed` at `inconclusive`; `no_write` for a reading
Action, without call (`None`) or with `rejected` (rejected before any change). Credited
(`credited_to_action`) will only be `resolved` with `action`. **“Fixed by itself”** is not one
sixth grade, but `resolved` with `no_write` (`verdict_key` `cleared_by_itself`); it is
the **only** good result with no writes performed, and in 1.53.0 (only
`observe.evaluate` executable) the only good result at all (test).
`verdict_key` is one of nine fixed identifiers for the display: `repaired_by_action`,
`repaired_execution_unconfirmed`, `cleared_by_itself`, `partially_repaired`,
`action_did_not_help`, `not_cleared`, `worse_after_action`, `worse_without_action`,
`cannot_tell`.

**Criteria** (`criteria_for`). Each has a role: the main criterion, target states,
Effects and Guardians. Without an executed write (or with a read action) only apply
the main criterion and all ten guards, and the two client guards
(`CLIENT_CRITERIA`: `clients_within_tolerance`, `radio_clients_within_tolerance`) are then
**just information** (Review 2, NEW-1a): they compare, but never do `new_fault`,
never prevent `escalate` and never “fixed itself”. Clients come and go on their own.

| Action (executed) | Target state | Effect | Guardian |
|---|---|---|---|
| `service.restart` | `service_running` (the service is running) | `service_restarted` (new PID, no longer the old one) | all ten; the target service does not count in `services_still_running` |
| `wifi.radio_restart` | `radio_aps_present` (AP interfaces no less) | `radio_restarted`: **always unknown** (not measurable) | without `ap_interfaces_kept` |
| `interface.cycle` | `interface_up` | `interface_cycled`: **always unknown** | all ten; the target interface does not count in `interfaces_still_up` (only if executed; otherwise it counts like any other) |
| `router.reboot` | – | `router_rebooted` (runtime smaller than before) | without `no_unplanned_reboot` |
| `config.restore` | – | `config_matches_version`: **always unknown** (the loaded version is not recorded) | all ten |

Main criterion `incident_cleared`: the target incident was previously open (`active` or
`acknowledged`), is after `resolved`, was not reopened (`reopen_count` same),
the solution is after the start (safety time of the snapshot minus age of the solution ≥
Start) and is **measured**: Reason `cleared`, or `quiet` only with log coverage (`log_ok`
true; a log status `error` is not coverage). The solution must be **`VERIFY_CLEAR_HOLD_S` =
Lasted 300 s**, calculated until the last look of Network Intelligence (age of
solution minus age of incident condition ≥ 300 s); previously it is `unknown`
(`clearing_not_held_long_enough`) and not definitively, sees a reopening during this time
the next look as `not_improved` (Review P2-3). The age of the solution is wall clock: it counts
only if the wall clock and the security clock ran the same distance between the two snapshots
are (deviation ≤ `CLOCK_BACK_TOLERANCE_S` = 1 s), otherwise `unknown` (`wall_clock_jump`; missing
a wall time: `wall_time_unknown`; Review P2-5). This also captures a HA break between the
Snapshots in which the safety clock continues counting for a maximum of 900 s (strict). `no_data`, `router_removed`, any other reason, an ignored incident or a
unknown state results in `unknown`; still open or reopened results in `not_improved`;
a smaller `reopen_count` after is `unknown` (`incident_history_inconsistent`).

The Ten Guardians (worse is called `new_fault`; “both sides bad” is called `not_improved`
and prevents `resolved`):

| Guardian | worse if |
|---|---|
| `management_path` | reachable before (fresh, successful poll), not afterwards, **and the failure lasts at least `EARLY_LOSS_PERSIST_S` = 120 s** (age of the failed poll = time since the start of the disruption; order test 21). Shorter, about a single failed poll: `unknown` (`management_path_loss_too_short`, Review 2, NEW-2a). Both sides bad: not reachable before and after |
| `clients_within_tolerance` | Rule `client_loss_worse` (Review P2-6, Review 2 NEW-1b): set to 0 only from `CLIENT_ZERO_WORSE_FROM` = 3 clients before; from 1 or 2 to 0 is **unsayable** (`unknown`, `clients_gone_cannot_tell`: a phone was working or sleeping); among 7 clients a loss of more than 1; otherwise more than `max(2, vorher × 30 // 100)` |
| `radio_clients_within_tolerance` | same rule **per radio interface** (client's AP interface, `radio`), but **only if the total number also fell beyond its tolerance** (Review 2, NEW-1b): a change from 2.4 to 5 GHz or a renamed AP interface is not a loss. If the total number fell above this, an interface that is subsequently missing is `unknown` (not 0). The result only contains counters (previous interfaces, of which worse or unclear), no names |
| `services_still_running` | a previously running service (other than the target) is no longer running or is missing |
| `interfaces_still_up` | a previously active interface (other than the target) is down or missing |
| `wan_not_lost` | WAN before `up`, after `down` or `absent`; is `wan_down_s` known and shorter than 120 s: `unknown` (`wan_loss_too_short`, Review 3, P2-1); `down` ↔ `absent` is unknown; both sides bad: both times `down` |
| `ap_interfaces_kept` | fewer AP interfaces |
| `dependants_not_degraded` | more dependent routers (behind this one in the topology) with open root incident (`active` or `acknowledged`) than before; the same number: `held`; less: `improved` (Review 2, NEW-3). Only one counter: if a disturbed one swaps for another, it is not seen (limit; entry identifiers never come into a fact) |
| `no_new_incidents` | a new identifier **or an increased level** (`warning` → `critical`) among the open root incidents (`active` or `acknowledged`) `warning`/`critical` of this router (excluding the target incident); the fact holds (identifier, level). Previously open and the same: `held` (`other_incidents_unchanged`); away or lower: `improved` (Review 2, NEW-3) |
| `no_unplanned_reboot` | Runtime later smaller than before (order test 23; already 1 s less) |

**DECIDED: a guard who is bad on both sides prevents `resolved`** —
executed writing: `not_resolved` (`action_did_not_help`), without writing: `unknown`
(`cannot_tell`) because it is impossible to say whether the router is healthy again (Review P3-10; previously
allowed package H `resolved`). Only two guardians have such a condition (administrative route,
WAN); Since Review 2 (NEW-3) there is another incident that was previously open and has remained the same
and the same number of faulty dependent routers `held`: one correct repair next to one
External, open fault is `repaired_by_action` (test). The counters are called `held`.
`no_new_incidents` compares two snapshots: an incident that occurs **between** them-
and closes again, is not seen (border).

**Any** criterion whose fact is unknown **or too old** on a page is `unknown`
(Reason `<fakt>_unknown_<seite>` or `<fakt>_stale_<seite>`), and thus the entire test
(Test on every criterion, every action, both sides and each unknown, too old and age
unknown).

**Age of Facts** (Review P1-1). Each fact bears its age (`age_s`, wall clock seconds
between measurement and snapshot); its measurement time is `taken_at − age_s` on the
Safety watch. A fact only counts if its age is known and not negative and the
Measuring time fits: **before** between `started_at − 300 s` and `started_at`, **after** from
End of waiting time (`started_at + 600 s`). Otherwise it is unknown (`age_unknown`,
`measured_too_early`, `measured_too_late`); a fresh snapshot of old data is old
Data. A failed poll is only measured when the coordinator signals the start of the poll
Disturbance knows (`_failure_since`, read only): his age is the time since then, otherwise
unknown.

**Early loss** (`EARLY_LOSS`, Review P2-7, Review 2 NEW-2). A loss of
Administrative channel or the WAN is before the waiting time `new_fault` with `escalate` if he
**all** of these conditions are met; then the gate checks “waiting time not reached” and apply
“Snapshot too early” does not:

- it started **after the start** (measuring time from `started_at`);
- it lasts **at least `EARLY_LOSS_PERSIST_S` = 120 s**, documented in memory: for the
  Administrative route the start of the disruption from the coordinator (`_failure_since`; the age of the
  failed polls), for WAN the fact `wan_down_s` (how long WAN has been gone; beginning
  `taken_at − Alter − wan_down_s` from the start). A single failed poll is
  `unknown`;
- for an **executed** letter whose catalog entry announces a failure
  (`heal_catalog` `est_outage_s`, read only: `service.restart` 5 s, `wifi.radio_restart`
  30 s, `interface.cycle` 30 s, `router.reboot` and `config.restore` 120 s), only from
  Call end + `est_outage_s` + 120 s. A rejected call does not announce anything.

Without a write executed, such a loss is reported as `worse_without_action`, with
same duration rule (a forced disconnection of the provider of 100 s is `cannot_tell`, not
final; final; after 130 s `worse_without_action`; test). The snapshot afterwards still has to be taken
be usable (not in the future, not after the maximum waiting time, at most 180 s old);
one that is too old and shows the loss remains `unknown`. **Boundary today:** the coordinator is holding
no time “WAN gone since”; The collector therefore always sets `wan_down_s` unknown
(`wan_down_time_not_in_memory`): an early WAN loss is not recognized from memory,
a WAN loss only counts after the waiting time. **After the waiting period** the duration rule applies
WAN, as soon as `wan_down_s` is known (Review 3, P2-1): it is usable according to the age rule
and shorter than `EARLY_LOSS_PERSIST_S` = 120 s, `wan_not_lost` is `unknown`
(`wan_loss_too_short`, like `management_path_loss_too_short`), so neither
`worse_after_action` another `worse_without_action` another hold; from 120 s it remains `worse`.
**Open:** `wan_down_s` is unknown (always today, the collector doesn't fill it yet) or later
unusable due to the age rule, a WAN loss after the waiting period counts as no
Permanent rule (QUESTION below; decided in the connection package). Everyone else
Deteriorations (e.g. fewer clients) wait for 600 s.

**Time** (Safety Clock, Section 5.2; the module does not read a clock). `started_at` is the
Safety time of the end of the action (when observing: the beginning).

| constant | Value | Meaning |
|---|---|---|
| `VERIFY_SETTLE_S` | 600s | before `started_at + 600` there is no judgment (`settle_time_not_reached`, even in case of deterioration, except for early loss); a snapshot before is `after_snapshot_too_early`; a fact after that must be measured after that point in time |
| `VERIFY_MAX_WAIT_S` | 3600s | from `started_at + 3600`, `unknown`, `not_resolved` and `partial` become **final**; a snapshot after that is `after_snapshot_beyond_max_wait` (except in the one-time extension below) |
| `VERIFY_LATE_CLEAR_EXTRA_S` | 480s | a solution with evidence from the last 300 s before the maximum waiting time (not yet held) extends the waiting time **once** until solution + 480 s (hold time 300 s + a snapshot age 180 s), i.e. at most 480 s above; `max_wait_until` in the result shows the end. A solution after the maximum waiting time never extends (Review 2, NEW-7) |
| `EARLY_LOSS_PERSIST_S` | 120s | This is how long a loss of the administrative channel (always) or the WAN (early) has to last before it counts |
| `BEFORE_MAX_AGE_S` | 300s | the snapshot before and each of its facts is at most this old (at start), never after start |
| `AFTER_MAX_AGE_S` | 180s | The snapshot afterwards is at most as old in the judgment, never in the future (in the future: `after_snapshot_in_future`, **not** final, a later one may still fit) |
| `VERIFY_CLEAR_HOLD_S` | 300s | This is how long the solution must last before it counts |

The limits are tested (599.999 s / 600 s, 3599.999 s / 3600 s, 180 s / 180.001 s,
300s / 300,001s). A jump of the wall clock doesn't change it: only monotonous time counts as it runs
(Test with `SafetyClock.observe` over jumps of days back and forth). `final` means: a
later judgment no longer changes the class; `resolved` and `new_fault` are instant
final, the others only after the maximum waiting time (or if the evidence suggests that it will never happen again
allowed, for example a missing snapshot before).

**Binding and forging.** `VerifyResult` only takes the inputs (action, type, parameters,
Call result, both snapshots, start, judgment time) and derives everything else itself
(`init=False`); Parameters are read once and frozen, types are checked precisely (no
Subclasses), catalog and parameters via `heal_catalog.try_validate`. `binding` is sha256
via inputs and both time constants. `check_binding(…)` first redirects and reports
`tampered` (input or derived field behind the back of the frozen class
changed, even only in the **type**: `final = 1`, `attribution = "action"` as `str`, a criterion
with `str` instead of `Comparison`, a list instead of a tuple; a split `Fact` in place and
position changed, a constant changed at runtime), then `other_action` or
`other_snapshot`, otherwise `valid`. A writing action without a call result (`None`) is
rejected (`VerifyError`); it always has one, `rejected`, when the router refused (Review
P3-10). **Saved** is a result via `to_dict()` (pure JSON) and its inputs,
never over `pickle` or `copy.deepcopy`: when loading it is with `verify(…)` from the
saved entries are recreated and compared to the saved one with `check_binding(…)`
`binding` checked. **Honest limit as in
the preliminary tests:** there is no secret; who inputs and all derived fields
changes harmoniously together is not recognized (test
`test_known_limit_a_fully_consistent_forgery_is_not_seen`).

**No names.** A snapshot carries service and interface names (validated ones only
codes, not addresses) for comparison; carries a result (`to_dict`, `to_verification`).
only identifiers (`rem_`, `rtr_`, incident), codes, counters and truth values. addresses,
Hostnames, client names and secrets never go in (test with data containing them).
**A snapshot is only saved in the form `to_storable()`** (Review 2, NEW-6),
never over `to_dict()`: any service, interface and AP interface name outside the
fixed name sets of the catalog (`SERVICE_NAMES`, `INTERFACE_NAMES`, `RADIO_NAMES`).
replaced by a fixed, keyless short hash (`h_` + 16 hex characters of sha256 des
name); the same name gives the same sign, the age remains exact. `from_storable()` builds
the snapshot again (rejects any name that is neither in the fixed quantities nor a
such a sign is); `verify()` gives the same result for the restored pair
(Test with names in the form of hostnames and people). The goals of an action are always off
the fixed quantities and remain legible. Keyless means: a well-known name can get through
Find out again; the hash just prevents names from being stored in plain text.
A collision of two characters in a fact makes it unknown (`storable_name_clash`).
**`verify()` compares both snapshots in the hashed form** (`VerifySnapshot.hashed()`,
same replacement as `to_storable()`): the binding saves the snapshot before it
hashes and then builds them fresh in every cycle; Without this a service `dropbear` or
an AP interface `phy0-ap0` hashed on a page as lost (a false
alarm; found when testing the storage form). Any mix of the shapes gives the same result as
the unhashed pair (test); the binding continues to check the input as it was passed.

**Collectors** `snapshot_from_sources(src, router_id, incident_id, *, safe_now, wall_now)` (Style
from `heal_preflight.facts_from_sources`, same `FactSources`): never throws, only gives `None`
with unusable own input, every fact is known or unknown with reason. Source
are the last poll of the coordinator (only if successful and at most two intervals old;
a failed poll is `management_path = False` with the age since the start of the
Disturbance, all other poll facts `poll_failed`) and Network Intelligence (only if their last
run no more than two intervals ago). The wall clock serves the age of these dates and will
held in the snapshot as `wall_at`; a wall clock behind the poll or network
Intelligence is unknown. No router call, no refresh (test with the recorded
Call stack of real api and coordinator).

Rigor in reading (Review P1-1, P1-2):

- **An unreadable or incomplete line makes the whole fact unknown**, it never will
  skipped: Services (`service_row_unreadable`), service instances
  (`service_instance_unreadable`, also a running instance without a valid PID),
  Interfaces (`interface_row_unreadable`, `interface_status_unreadable`),
  AP interfaces (`ap_interface_unreadable`), clients without a readable radio interface
  (`client_radio_unreadable`). Names like `IoT` or `4g` are valid (`[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}`);
  they remain in the moment.
- **Services from a previous poll:** if `service list` fails, the coordinator copies
  the services of the last poll continue while `last_seen` remains fresh; `service_instances`
  is then `None`. The collector therefore only counts services if `service_instances` in this
  Poll is an assignment; otherwise they are unknown (`services_freshness_unknown`). Episode:
  on routers whose services come via the `rc/list` path (without instances) are services
  **always** unknown, so there can be nothing `resolved` reading services (strict).
- **Limits that memory cannot distinguish:** beats reading the
  AP interfaces fail, the coordinator sets `[]` (indistinguishable from 0;
  The apparent loss is then `new_fault`, never a false success, Review 2 NEW-7). Without
  This cannot occur in executed writing when it comes to clients (information, NEW-1a);
  But `ap_interfaces_kept` is a guard for every action: a read error
  AP interfaces can also result when observing `worse_without_action` with hold (safe
  page, no failure). The very first poll also sets an ACL lock on the clients
  `[]`. The number of clients per radio interface
  comes from the poll's client list (hostapd/iwinfo, each client names its
  AP interface).
- Open incidents are `active` **and** `acknowledged` (an acknowledged incident is further
  a fault), for other incidents such as dependent routers.

**What the model doesn't hold (for I/C2):** `heal_model.Verification` holds up well, `before`,
`after` and `checks`; `to_verification()` fills them (`improved`/`held` → `pass`,
`not_improved`/`worse` → `fail`, `unknown` → `unknown`). **Not** in the model and therefore of
I/C2 to store: `attribution`, `final`, `escalate`, `credited_to_action`, `verdict_key`,
`binding`, `started_at` and `judged_at` (safety times), plus the snapshot before
itself (without it, after a restart, every verdict is `unknown`, `before_snapshot_missing`).
`execution.call_finished_at` is wall clock; C2 must be the **safety time** of the end of the call
give along.

**Connection (later, I/C2; `heal_engine.py` remains unchanged in package H):**

1. Immediately before the call (after the last preliminary check), the engine builds the
   Snapshot before with `snapshot_from_sources` and **only** saves its shape
   `to_storable()` with the data set (never `to_dict()`, Review 2 NEW-6); it is loaded with it
   `VerifySnapshot.from_storable()`.
2. After the call: `started_at` = safety time of the end of the call, transition EXECUTING →
   VERIFYING.
3. **In every bar from the end of the call** (not only from `settle_until`, Review 2 NEW-5):
   Snapshot after that, `verify(…)`, then `check_binding(…)` with the saved ones
   Inputs (only `valid` may be used). This is the only way to see an early loss.
   Results prior to `settle_until` are **not final** except for an early loss
   (`new_fault`, `final`); `planned_end` gives `None` for them. Safety time (`safe_now`)
   and wall time (`wall_now`) of a snapshot come from **the same** observation
   (a `SafetyClock.observe(…)` call and the wall time it got), otherwise the
   Check a wall clock jump (`wall_clock_jump`).
4. As long as `final` is false, the record remains in VERIFYING (until `max_wait_until`, that
   a young solution can extend once).
5. Final: `planned_end(result, from_state=…, interrupted=…)` (Review P2-4) gives the
   Target state **according to `verdict_key`, never according to class** (tested against the real one
   Transition table from `heal_model`, actor ENGINE). Each output with `counts_as_failure`
   goes to `heal_policy.record_outcome` (Circuit Breaker, Fleet Pause; Package D); `hold` sets
   the hold (section 5.1). From VERIFYING:

   | Action | `verdict_key` | Condition | counts as a failure | credited |
   |---|---|---|---|---|
   | writing | `repaired_by_action` | RESOLVED | no | **yes** (only here) |
   | writing | `repaired_execution_unconfirmed` | MANUAL_RECOVERY_REQUIRED | yes | no |
   | writing | `partially_repaired`, `action_did_not_help`, `not_cleared` | FAILED | yes | no |
   | writing, call rejected | `cleared_by_itself` | FAILED | yes | no |
   | writing | `worse_after_action`, `worse_without_action` | ESCALATED, with Hold | yes | no |
   | writing | `cannot_tell` | MANUAL_RECOVERY_REQUIRED | yes | no |
   | **reading** | `cleared_by_itself`, `not_cleared`, `cannot_tell` | RESOLVED | **no** | no |
   | **reading** | `worse_without_action` | ESCALATED, with Hold | **no** | no |

   **A reading action** (catalog: `writes` incorrect) **never** counts for the circuit breaker or
   the fleet break, whatever the incident did (Review 2, NEW-4). VERIFYING is RESOLVED
   the **only** final state of the transition table that is not a failure (the others:
   FAILED, ESCALATED, MANUAL_RECOVERY_REQUIRED; no CANCELLED from VERIFYING): a reading
   Action therefore ends RESOLVED with `credited` incorrect, even if the incident is **not** resolved
   is or it cannot be said. RESOLVED does not mean “the reading action is finished”.
   “the incident has been resolved” (the incident belongs to Network Intelligence). **The table is missing one
   End state “finished, not solved, no failure”** (heal_model unchanged; QUESTION
   below). A new error still holds the router (ESCALATED with hold, without failure). A
   **rejected** call to a **writing** action remains a failure (FAILED).
   Because RESOLVED also occurs here without credit, a later counter “successes” is only allowed
   Count records with `credited` true, never RESOLVED every one (Review 3).

   FAILED is MANUAL_RECOVERY_REQUIRED (VERIFYING → FAILED.) if the data record is interrupted
   only applies without interruption). From PROPOSED (Watch, do nothing): `cleared_by_itself`
   → CANCELLED (the observation end state, like `_close` of the engine; never credited, none
   failure); `worse_without_action` → no state change (PROPOSED → ESCALATED may only
   ADMIN), but Hold; everything else doesn't change anything. `None` gives a non-final result;
   a manipulated or a different initial state is rejected (`VerifyError`).
6. Interrupted (restart in VERIFYING): without a saved snapshot before that
   Judgment `unknown` and final, never repeated.

**DECIDED (Package H):**

- The five classes are those of the model; “fixed by itself” is `resolved` + `no_write`,
  no sixth grade (the model remains unchanged).
- Waiting time 600 s and maximum waiting time 3600 s (draft: two stable polls; the 600 s stand
  for “at least two polls every 60 s to 300 s”, real stability over two polls
  the module does not measure).
- Client tolerance 30%, minimum 2 (draft: wireless clients back to ≥ 70%); after the review
  (P2-6): among 7 clients more than 1, and the same scale per radio interface; after review 2
  (NEW-1): on 0 only from 3 worse (1 or 2 on 0: not to say), per radio interface
  only if the total number fell beyond their tolerance, without writing just information.
- Facts before this must be measured in the 300 s before the start (not just “before the start”), like
  the snapshot itself (Review P1-1).
- The start of a failed poll comes from `coordinator._failure_since` (private, only
  read); if it is missing, the failure is not measured.
- Services only count as fresh with `service_instances` of the same poll (routers with `rc/list`:
  services unknown).
- Early loss only for management path and WAN, only after 120 s duration and not in
  announced failure of the executed action (Review 2, NEW-2).
- “Both sides bad” only have administrative channels and WAN (since Review 2; also before
  dependent routers and other incidents); with letter `not_resolved`, without `unknown`; checked
  only if the incident is resolved.
- Off PROPOSED: `cleared_by_itself` → CANCELLED, `worse_without_action` → Hold without
  Change of state. From VERIFYING is `cleared_by_itself` after a **rejected call
  writing action** a failure (FAILED); a **reading** action is never a
  Failure (Review 2, NEW-4).
- A wall clock jump also captures a HA pause between snapshots (strict).
- Only incidents `warning`/`critical` count as new disturbances (`info` is noise).
- `quiet` only counts as measured solved with log coverage.
- `escalate` only for `new_fault`; `not_resolved` and `partial` are only available with the
  Maximum waiting time final.
- Each guard applies to every action (except the one that the action itself replaces).
- A router reboot is only detected if the runtime drops (a router that
  restarts between snapshots and then runs longer than before, stays
  unrecognized; at a distance of 600–3600 s only possible with a very short runtime beforehand).
- Funk → phy is not assigned; `radio_aps_present` counts all AP interfaces of the
  router.
- “Self-Fixed” requires known guards like any `resolved` (strict; open question
  in the package's report) and, since the review, no guard who is bad on both sides.
  The client guards do not count without writing (Review 2, NEW-1a).
- Evidence for the duration of a loss is only the beginning of the disorder from memory, not
  a number of failed polls (the poll interval is adjustable, 60-300 s). For the
  Administratively, the permanent rule applies in both the early and final settlements; for WAN since
  Review 3 (P2-1) also in the final version, but only with the known, usable `wan_down_s` (under
  120s: `unknown`). The case remains open without `wan_down_s` (today always, the collector fills
  not yet): there a WAN loss counts after the waiting time without a duration rule.

**Open questions (Review 2):**

- QUESTION: Should the coordinator keep a point in time “WAN off since” so that `wan_down_s`
  is measured (early WAN loss, continuous rule even after the waiting time)? | yes, in the package
  Connection / no, WAN loss only after the waiting time | Recommendation: yes, in the connection package.
- QUESTION: Does the transition table need an end state “finished, not solved, none
  Failure” for read actions? | new state in heal_model / RESOLVED with `credited`
  wrong like now | Recommendation: RESOLVED as now until read actions are wired.
- QUESTION: Should `cannot_tell` continue to count as a failure after a write has been executed
  (MANUAL_RECOVERY_REQUIRED)? | yes, safe side / no, only hold without failure |
  Recommendation: yes, because “not to say” after a letter requires a person.

## 8. Playbooks A-G

All playbooks only work on the **root incident** of Network Intelligence; their reading steps
use data that is polled anyway. Quick overview (details in 8.4):

| Playbook | Possible action | Hard rule |
|---|---|---|
| A `dns_recovery` | `service.restart dnsmasq` | no restart if the cause is external (WAN off, upstream disturbed, gateway not reachable, Network Intelligence names an external cause), is not measured externally healthy or dnsmasq is intentionally off |
| B `dhcp_recovery` | `service.restart dnsmasq/odhcpd` only if the service is not running or is in an observed restart loop, and only for the service that issues DHCP | never touch leases; full pool (measured or mentioned by Network Intelligence), unknown occupancy at "no address" or conflict is a recommendation |
| C `radio_recovery` | `wifi.radio_restart` (not available) | never on a radio with STA or Mesh interface |
| D `interface_recovery` | none (recommendation) | no automatic switching off and on of an uplink, WAN or management interface or one with an unknown role |
| E `wan_recovery` | none (recommendation) | no blanket restart |
| F `drift_recovery` | none (plan with version, areas, test result, manual steps) | no automatic reset; Restore is a **dry run** |
| G `client_recovery` | none | no disconnection, no locking, no forced redirection |

**As of today (Package F):** the seven playbooks are built as **data**
(`heal_playbooks.py`, register version 1, every playbook version 1), plus the matcher and each
Playbook an analysis. Pure logic: no HA import, no clock, **no router call**, nothing
is executed. The engine does not yet call the module (connection as with D via a
own package); who received the evidence data (`Evidence`) from Coordinator, Network Intelligence,
Network diagnostics, WiFi RF, client stability, configuration manager and topology fills is
also a matter of connection. The model has the fields `playbook_id` and `playbook_version`.

### 8.1 What each playbook carries as data

- Identification, version, roles (`gateway`, `access_point`), necessary core capabilities
  (`data.services`, `data.wireless`, `config.capture`, `config.diff`), rights (reading rights
  of the poll plus the ACL of the catalog actions, **derived from the catalog**).
- **Detection:** the real incident types from Network Intelligence that fit and whether the
  Detection is here today (`available`, `partial`, `not_available`); something is missing, it says there,
  which detection is missing.
- **Risk class:** the maximum of the basic risks of the catalog actions that the playbook mentions;
  never a separate, lower number. If it doesn't call an action, it's 0.
- Pre-checks only with the identifiers from package E (`router_reachable`, `identity_unique`,
  `action_supported`, `permissions_present`, `no_concurrent_repair`, `maintenance_window_ok`,
  `no_critical_state`, `management_path_available`, `components_known`, `config_captured`,
  `backup_present`, `recovery_path_checked`, `approval_valid`). The playbooks with possible
  All but `backup_present`, E and G only name the three reading ones as service or radio action
  (`router_reachable`, `identity_unique`, `components_known`), F all thirteen.
- **Steps, typed:** Read (what data in memory, what the step infers, what it
  **can't** know today), classifying, suggesting, and later steps with the package that
  it brings (execute C2, check H, document K, restore G). All reading data
  are polled or calculated anyway; one step retrieves nothing.
- Test samples (those from the catalog plus your own names), abort conditions, rollback (literally the
  honest statement of the catalog), escalation, never rules.
- **only `service.restart`** can be suggested (A: only `dnsmasq`; B: `dnsmasq` or `odhcpd`),
  built via `heal_catalog.validate` and with the playbook's own constant value as
  Parameters, never with a text from the router. C, D and F only name their catalog campaign as
  **modeled**; they never suggest them. E and G do not mention any action.

The register check is running during import: unknown catalog action, unknown
Pre-check, unknown incident type, one incident type in two playbooks, one action at the same time
suggested and forbidden or a code without German text – then the module will not load.
Each Network Intelligence incident type belongs to **exactly** playbook or has a reason
for “no playbook.”

### 8.2 Matchers (`match`)

One incident results in **at most one** playbook, deterministic; the first rule that applies
applies:

1. unknown incident type → no playbook;
2. no root incident (`is_root` False) → no playbook (`not_root_incident`); unknown
   (`None`) → no playbook (`root_unknown`);
3. **only temporal proximity** (`temporal_only` True) → no playbook. Is out of connection with
   Root (`correlation`) **no** source family observed (also: none at all), applies
   `temporal_only` as True, **no matter what value was passed** (Review PR #79: a
   Passed False does not make mere timeliness a proof);
4. Fleet-wide incident → no playbook;
5. Incident type without playbook → its reason (table below); `system_service_restart` follows up
   the service: `dnsmasq` → A, `odhcpd` → B, `hostapd`/`wpad` → C, `network` or none →
   `service_not_covered`;
6. Known role doesn't fit, or a necessary skill is missing (False; unknown doesn't count
   as missing) → **not supported** with reason (`role_not_supported`,
   `capability_missing`); the steps then don't run. The playbook is being tested
   Incident type **before** F can overlay it;
7. **Drift Overlay** (decided by coordinator, Review PR #79): F replaces the playbook
   the incident type only if (a) a **comparison** (not just time) represents a change in a
   Area occupied by the incident, (b) the **time of the change is known** and
   **before the start of the incident** is (`ConfigFact.changed_at` < `IncidentInput.started_at`,
   beide als Zeitstempel übergeben, keine Uhr im Modul), (c) F auf diesem Router passt und
   (d) das ursprüngliche Playbook **keinen Hinweis** auf eine Ursache außerhalb gesehen hat
   (`outside_signal`, siehe 8.3; zweite Review-Runde, entschieden vom Koordinator: nicht nur
   ein gemessenes True sperrt, sondern jeder Hinweis). Das prüft schon `match` (entschieden,
   dritte Runde: `match` und `assess` geben dasselbe Ergebnis, `assess` übernimmt das von
   `match` unverändert): sieht das ursprüngliche Playbook einen Hinweis, behält es den Fall,
   sein Befund samt Wert bleibt, die Änderung ist nur ein Hinweis. Schon `match` nennt den
   Grund, und der Befund trägt denselben (dritte Review-Runde): `drift_hint_outside_measured`,
   wenn das Playbook die Ursache außerhalb gemessen hat (True), sonst
   `drift_hint_outside_signal` (etwa WAN aus **und** lokaler Resolver scheitert: A sagt None,
   F übernimmt nicht); Empfehlung `rec_review_diff`. Ist
   die Zeit unbekannt oder liegt sie nicht davor, bleibt das ursprüngliche Playbook, die
   Änderung ist nur ein **Hinweis** (`drift_hint`, `rec_review_diff`).

| Vorfallart ohne Playbook | Grund |
|---|---|
| `system_cpu_high`, `system_ram_high`, `system_conntrack_jump`, `lan_port_load` | `load_not_repairable` |
| `system_clock_skew` | `clock_not_covered` |
| `system_reboot`, `wan_ip_changed`, `wan_gateway_changed`, `dns_server_changed`, `lan_lldp_change` | `event_not_a_fault` |
| `router_unreachable`, `lan_unreachable` | `router_unreachable_no_data` |
| `wifi_weak_clients`, `wifi_channel_busy` | `coverage_not_a_fault` |
| `wifi_auth_wave` | `security_domain` (Security Center) |

### 8.3 Ergebnis (`assess`, `PlaybookFinding`)

`assess(incident, evidence)` gibt Matcher-Ergebnis und, wenn ein Playbook passt, seinen Befund:
eingeordnete Ursache, Schritte mit Ergebnis (`known`, `unknown`, `not_in_release`, `not_run`),
Empfehlungs-Codes, was das System **nicht** tut (immer auch „diese Version führt nichts aus“),
Gründe, ein Vorschlag oder „nur Empfehlung“, zurückgehaltene Katalogaktionen mit Grund, bei F
der Plan. Status: `proposal`, `recommendation_only`, `nothing_to_repair`, `unsupported`.

Der Befund füllt `heal_policy.IncidentFacts`, auch **`cause_outside_router`** (True, False
oder None). Die Quellfamilie `correlation` zählt dabei nicht als Beweis.

**Wo der Fehler liegt – Erlaubnisliste (Review PR #79).** Jedes Playbook leitet seinen Wert
aus den Beweisen ab; danach gleicht `_settle` ihn mit der Ursache ab, die Network Intelligence
nennt: eine Ursache aus `OUTSIDE_CAUSES` des Playbooks ergibt True; **False** bleibt nur, wenn
**keine** Ursache genannt ist oder eine aus der festen Liste `INSIDE_CAUSES`; jede andere
genannte Ursache (von der Wurzel geerbt, am Client, in der Konfiguration) macht aus False ein
None. Die Liste ist im Test festgeschrieben:

| Playbook | `INSIDE_CAUSES` (False erlaubt) | `OUTSIDE_CAUSES` (ergibt True) |
|---|---|---|
| A | – (nur ohne Ursache) | `uplink_down`, `lan_unreachable`, `router_unreachable`, `wan_down` |
| B | `dhcp_server` | die drei Upstream-Ursachen, die Client-Ursachen (`client_side`, `client_driver`, `client_power_save`, `psk_wrong`, `sae_mismatch`, `wrong_network`, `static_ip`, `mac_filter`), `ip_conflict` |
| C | `radio_restart` | `interference`, `power_supply` |
| D, E | – (D und E sagen nie False) | – |
| F | `dhcp_server`, `radio_restart`, `vlan`, `uplink_config` | – |
| G | – (nur ohne Ursache) | die Client-Ursachen |

`dns_resolution` (aus dnsmasq-Logzeilen, nur Hypothese) steht bei A nicht auf der Liste
(entschieden: eine Logzeile ist kein Beleg für „auf diesem Router“).

**Kein False neben einem Hinweis nach außen (zweite und dritte Review-Runde).**
`outside_signals(playbook, incident, evidence)` sammelt jeden genannten oder gemessenen
Hinweis, dass der Fehler außerhalb liegen kann; ein Hinweis ist kein Urteil (äußerer und
innerer Hinweis zusammen ergeben None). `_settle` macht aus False ein None, sobald ein Hinweis
da ist; so steht `cause_outside_router` False bei **keinem** der sieben Playbooks neben einem
Hinweis. Die Hinweise sind **einmal** als gemeinsame Menge festgelegt
(`SHARED_OUTSIDE_SIGNALS`, entschieden vom Koordinator), die **jedes** Playbook prüft; ein
Playbook darf einen gemeinsamen Hinweis nur über einen benannten Eintrag in
`SIGNAL_EXCEPTIONS` übergehen – heute gibt es keinen. F nimmt die Ausnahmen des Playbooks,
das es ersetzt, nicht einen eigenen Eintrag:

| Hinweis | Feld |
|---|---|
| `sig_wan_down` | `Evidence.wan_up` False |
| `sig_wan_link_down` | `WanFact.link_up` False |
| `sig_wan_interface_down` | `WanFact.interface_up` False |
| `sig_wan_no_address` | `WanFact.has_address` False |
| `sig_upstream_router_down` | `InterfaceFact.upstream_router_down` True |
| `sig_uplink_port_down` | `InterfaceFact.role` `uplink` und `link_up` False |
| `sig_chain_stage_not_healthy` | Stufe Gateway, WAN oder Internet `failed` oder `degraded` |
| `sig_upstream_resolver_failing` | `DnsFact.upstream_ok` False |

Dazu je Playbook (`SPECIFIC_OUTSIDE_SIGNALS`): eine genannte Ursache aus `OUTSIDE_CAUSES`;
A `sig_dns_log_hint` (`DnsFact.log_hint` True); B `sig_address_conflict` (Vorfall
`dhcp_conflict`); C `sig_interference` (gemessen); F nimmt die Hinweise des Playbooks der
Vorfallart. **`log_hint`** sind die dnsmasq-Zeilen „no servers“ und „query limit“
(`net_rules`: Ursache `dns_resolution`, nur Hypothese): „keine vorgelagerten Server“ kann
der Upstream oder die Konfiguration sein, „Anfragegrenze“ Last; ein Beleg für einen Fehler
**auf** dem Router ist keins davon, also gilt es als unklar (None, kein Vorschlag;
entschieden vom Koordinator, strenge Lesart). Bewusst **keine** Hinweise für A und B
(entschieden): Interferenz am Funk, die Client-Auffälligkeit `dhcp_dns_anomaly` (sie zeigt
eher auf DHCP/DNS des Routers) und die dnsmasq-Zeilen bei B (sie betreffen DNS, nicht DHCP).

**Gespeicherte Änderung des Dienstes (dritte Runde, entschieden vom Koordinator).** Belegt
ein Vergleich eine Änderung in einem Bereich des Dienstes (dnsmasq: `dns`, `dhcp`,
`services`; odhcpd: `dhcp`, `services`), gleich ob ihre Zeit bekannt ist oder danach liegt,
schlägt A oder B keinen Neustart vor (`drift_in_service_area`,
`wont_restart_unreviewed_change`, `rec_review_diff`): ein Neustart würde die gespeicherte,
nicht geprüfte Änderung übernehmen. Der Befund trägt `service_config_unapplied` als
unbekannt, und `to_decision_input` gibt in diesem Fall nie `service_config_unapplied=False`
weiter, auch wenn der Kontext False sagt.

`to_decision_input`
macht aus einem Vorschlag den `DecisionInput` der Richtlinie; Fakten, die das Playbook
gelesen hat, ergänzen den `RiskContext` nur dort, wo er nichts weiß – widersprechen sie
ihm, wird das Feld unbekannt. Ein Befund ohne Vorschlag ergibt **keinen** `DecisionInput`.
Das Playbook gewährt nie etwas; es entscheidet die Richtlinie (`heal_policy.gate`).

Ein Vorschlag entsteht nur, wenn **alles** stimmt: der Dienst ist eingeschaltet
(`rc list`), er läuft nicht oder steckt in einer **beobachteten** Neustart-Schleife;
`cause_outside_router` ist False; `temporal_only` ist False **und** mindestens eine Familie
außer `correlation` ist beobachtet; die Fähigkeit `data.services` des Routers ist
**ausdrücklich True** (unbekannt: der Treffer bleibt, aber nur Empfehlung,
`wont_restart_capability_unknown`; entschieden vom Koordinator); der Dienst ist bei B der, der
auf diesem Router DHCP vergibt; der Katalog führt die Aktion als bereit. Sonst: nur Empfehlung.

**Neustart-Zähler allein (entschieden vom Koordinator).** `restarts_24h` ist nur zusammen mit
einer beobachteten Schleife (`crash_loop`) oder einem nicht laufenden Dienst ein Fehler-Fakt.
Ein laufender Dienst ohne Schleife mit mindestens `RESTARTS_UNCLEAR` = 2 Neustarts in 24 h ist
„unklar“ (`faulty` None, höchstens Empfehlung); mit weniger gilt er als gesund.

Deutsche Texte stehen als feste Tabelle im Modul (`TEXT_DE`, `strings.json` gehört anderen
Paketen); kein Text setzt Werte ein, Router-Texte erscheinen nie darin.

### 8.4 Die Playbooks

**A `dns_recovery`**

| | |
|---|---|
| Erkennung heute | **teilweise**: `system_service_restart` mit Dienst `dnsmasq` (procd meldet `running=false`, typisch nach einer Neustart-Schleife; ein mit dem Init-Skript gestoppter Dienst verschwindet aus `service list` und wird nicht gemeldet). Seit C2-I kommen Kette, WAN und `temporal_only` aus dem Betrieb, und die Meldung des Routers gilt als bestätigte Ursache; freigabefähig wird der Vorschlag an einem Access Point, am Gateway mit Pool nicht (18.9). Es fehlt eine Prüfung „DNS-Auflösung scheitert bei funktionierender IP-Verbindung“ (`dns_resolution_probe`); die dnsmasq-Zeilen „keine Server“ und „Anfragegrenze“ sind nur Ereignisse, kein Vorfall |
| Rollen, Fähigkeit | Gateway, Access Point; `data.services` |
| Schritte | Dienstzustand (Poll `rc list`/`service list`; nicht bekannt: warum er stoppte) · lokaler Resolver (Probe der Diagnose von HA aus; keine Prüfung auf dem Router) · Upstream (Diagnosekette, WAN) · Konfiguration und Logs (Ereignisse, Configuration Manager; nicht bekannt: ob gespeicherte und laufende Konfiguration abweichen) · betroffene Clients · Vorschlag · kontrollierter Neustart (C2) · DNS erneut prüfen (H) · dokumentieren (K) |
| Darf vorschlagen | `service.restart` mit `dnsmasq`, nur mit Freigabe (Risiko 2) |
| Ursache außerhalb | **True**, wenn nur äußere Hinweise da sind (WAN dieses Routers aus; Stufe Gateway, WAN oder Internet der Kette gescheitert; lokaler Resolver antwortet, der vorgelagerte nicht) oder Network Intelligence `wan_down` oder einen verlorenen Upstream nennt (`uplink_down`, `lan_unreachable`, `router_unreachable`); **False**, wenn nur innere Hinweise da sind (dnsmasq an, aber aus oder in einer Schleife; lokal scheitert, vorgelagert antwortet), keine Ursache genannt ist **und** außen **gemessen** gesund ist: der vorgelagerte Resolver oder die Internet-Stufe antwortet, keine Stufe Gateway/WAN/Internet ist gescheitert **oder „degraded“**, das WAN ist nicht aus. Ein WAN, das nur „oben“ ist, ist keine Messung; sonst **None** |
| Nie | kein Neustart, wenn die Ursache klar außerhalb liegt (`cause_outside_router` True – die Richtlinie sagt dann ohnehin Not Safe); kein Neustart eines absichtlich abgeschalteten dnsmasq (dann „nichts zu reparieren“); nie ein Router-Neustart |
| Abbruch | Ursache außerhalb, Dienst absichtlich aus, Konfiguration nicht übernommen, Router unerreichbar, laufende Reparatur, Vorfall erledigt, neuer Wurzelvorfall, Zustand seit Freigabe geändert |
| Eskalation | Neustart hilft nicht → Administrator, kein zweiter Versuch ohne Bestätigung; Ursache bleibt unklar → von Hand; Schutzschalter offen → nur Administrator |

**B `dhcp_recovery`**

| | |
|---|---|
| Erkennung heute | **teilweise**: `dhcp_pool_full`, `dhcp_conflict`, `wifi_no_ip`, `wifi_dhcp_after_connect`, `system_service_restart` mit `odhcpd`. Es fehlt eine Rate fehlgeschlagener Lease-Vorgänge je Router (`failed_lease_rate`; heute nur je Client). Ein dnsmasq-Neustart-Vorfall geht an A |
| Rollen, Fähigkeit | Gateway, Access Point; `data.services` |
| Schritte | Dienstzustand · Belegung des Adressbereichs (Poll `dhcp_pools`) · Logs und Vorfall · VLAN-Zuordnung (nicht bekannt: in welchem VLAN ein Client landet) · Konfigurationsänderungen · Vorschlag · Neustart nach Freigabe (C2) · Funktion belegen (H) |
| Darf vorschlagen | `service.restart` mit `dnsmasq` oder `odhcpd` – **nur für den Dienst, der auf diesem Router wirklich DHCP vergibt**; ist das unbekannt oder vergeben beide, nur Empfehlung |
| Ursache außerhalb | **True** bei Ursache am Client (siehe Tabelle in 8.3), verlorenem Upstream oder Adresskonflikt; **False**, wenn der vergebende Dienst an, aber aus oder in einer Schleife ist und keine Ursache außer `dhcp_server` genannt ist; jede andere genannte Ursache (etwa `vlan`, `uplink_config`, `ap_full`) → **None**; sonst **None** |
| Nie | nie Leases löschen (es gibt keine solche Aktion, `dhcp.*` steht nicht im Katalog); voller Adressbereich → nur Empfehlung: Vorfall `dhcp_pool_full`, **von Network Intelligence genannte Ursache `pool_exhausted`** (gleich welche Belegung gemessen ist) oder Belegung ≥ 90 % (`POOL_FULL_PCT`, genau 90 % ist voll); bei `wifi_no_ip` und `wifi_dhcp_after_connect` mit **unbekannter** Belegung kein Neustart (`pool_usage_unknown`, nur Empfehlung); kein Neustart bei unbekanntem Dienst; kein Neustart eines absichtlich abgeschalteten Dienstes |
| Abbruch | Adressbereich voll, Dienst absichtlich aus, Dienst unbekannt, Konfiguration nicht übernommen, sowie die allgemeinen Abbrüche wie bei A |
| Eskalation | Neustart hilft nicht → Administrator; voller Adressbereich → Konfiguration durch den Administrator; Schutzschalter offen → nur Administrator |

**C `radio_recovery`**

| | |
|---|---|
| Erkennung heute | **teilweise**: `wifi_mass_disconnect`, `wifi_radio_change`, `system_service_restart` mit `hostapd` oder `wpad`. Es fehlt ein Vorfall „Funk fällt wiederholt aus“ (`radio_failure_counter`) |
| Rollen, Fähigkeit | Gateway, Access Point; `data.wireless` |
| Schritte | Funkzustand · hostapd-Ereignisse (nicht bekannt: Zustand im Treiber) · Funkwerte aus WiFi RF (ohne RF-Modul keine) · betroffene Clients · Uplink und Router (STA-Schnittstellen, Topologie) · Vorschlag · Auswirkung auf Clients · Prüfung (H) |
| Darf vorschlagen | **nichts**. `wifi.radio_restart` ist heute im Katalog gesperrt (`call_unverified_on_fleet`); den Satz „im Katalog gesperrt“ sagt nur die Nicht-Tun-Zeile `wont_restart_radio_disabled`, und nur solange der Katalog die Aktion nicht als bereit führt (aus dem Katalogstatus abgeleitet). Die Empfehlung „von Hand nach Freigabe neu starten“ kommt **nur**, wenn Uplink, Abhängige und Management-Weg als „nein“ bekannt sind und der Funk benannt ist. Liegt der Management-Weg darüber oder ist er unbekannt, sagt der Befund genau das (`rec_radio_carries_mgmt_path`, `rec_radio_mgmt_path_unknown`); ist der Funk nicht benannt, „erst feststellen, welcher Funk“ (`rec_identify_radio`) |
| Ursache außerhalb | **True** bei Interferenz oder Stromversorgung (genannt oder gemessen); **False**, wenn ein Funk- oder hostapd-Neustart die genannte Ursache ist (oder der hostapd/wpad-Dienst des Vorfalls aus oder in einer Schleife ist) und keine andere Ursache genannt ist; sonst **None** |
| Nie | nie ein automatischer Funk-Neustart auf einem WLAN-Uplink; nie, wenn andere Router daran hängen oder der Weg von HA darüber läuft; nie `wpad`. Jeder dieser drei Fakten sperrt **für sich**, auch unbekannt; ein unbekannter Fakt wird als unbekannt genannt („unbekannt, ob …“), nie als Tatsache. Diese Regeln stehen **vor** dem Katalogstatus: sie gelten auch an dem Tag, an dem der Katalog die Aktion freigibt (Test mit gepatchtem Katalog). Ein Kanalwechsel ohne Wiederholung ist „nichts zu reparieren“ |
| Abbruch | WLAN-Uplink, abhängige Router, Management-Weg, sowie die allgemeinen Abbrüche |
| Eskalation | wiederkehrende Ausfälle → von Hand; Schutzschalter offen → nur Administrator |

**D `interface_recovery`**

| | |
|---|---|
| Erkennung heute | **teilweise**: `lan_uplink_down`, `lan_port_flap`, `lan_port_errors`, `lan_port_speed_drop`. Es fehlt ein Vorfall für eine logische Schnittstelle, die unerwartet ausfällt (`logical_interface_down`) |
| Rollen, Fähigkeit | Gateway, Access Point; keine besondere Fähigkeit |
| Schritte | physische Verbindung (nicht unterscheidbar: Kabel oder Gegenstelle) · Fehlerzähler · VLAN-Konfiguration (nicht bekannt: VLAN am Switch) · Uplink-Abhängigkeiten · Ursache eingrenzen · Vorschlag |
| Darf vorschlagen | **nichts**, nur Empfehlung. `interface.cycle` ist modelliert (Risiko 3, im Katalog `recommendation_only_no_acl`) |
| Ursache außerhalb | **True** nur, wenn der vorgelagerte Router als ausgefallen bekannt ist; sonst **None** (am Port lässt sich Kabel und Gegenstelle nicht unterscheiden, False wird nie behauptet) |
| Nie | nie automatisches Ab- und Anschalten einer Uplink-, WAN- oder Management-Schnittstelle; nur eine bekannte LAN-seitige Rolle (`lan`, `other`) kann ein Rand-Port sein: Rolle `uplink`, `management`, `wan` **oder unbekannt** ist kritisch, ebenso ein Management-Weg oder Abhängige, die nicht als „nein“ bekannt sind. Sicher kritisch → `wont_cycle_uplink_or_mgmt`; nur unbekannt → `wont_cycle_role_unknown` („unbekannt, ob …“); nie eine automatische Schnittstellenänderung überhaupt |
| Abbruch | Uplink- oder Management-Schnittstelle, vorgelagerter Router aus, sowie die allgemeinen Abbrüche |
| Eskalation | Kabel und Gegenstelle prüft ein Mensch; Schutzschalter offen → nur Administrator |

**E `wan_recovery`**

| | |
|---|---|
| Erkennung heute | **vorhanden**: `wan_down`, `wan_unstable` |
| Rollen, Fähigkeit | nur Gateway (auf einem Access Point: nicht unterstützt) |
| Schritte | Router und Schnittstellen (Poll WAN, Ports) · Gateway (Diagnosekette; kein Ping vom Router aus) · externe Erreichbarkeit · DNS getrennt · WAN-Zustand und Logs (nicht bekannt: Zustand beim Anbieter) · Anbieter oder lokal · Vorschlag |
| Darf vorschlagen | **nichts**, nur Empfehlung |
| Ursache außerhalb | **True** (Störung beim Anbieter): WAN-Schnittstelle oben **mit Adresse**, aber Gateway- oder Internet-Stufe gescheitert → „am Router ist nichts zu reparieren“; **nie False** (Review PR #79): Leitung oben, Schnittstelle unten, keine Adresse sieht auch bei einer PPPoE-/DHCP-Störung beim Anbieter so aus (`wan_interface_down`, Empfehlung WAN-Einstellungen prüfen); Kabel, Modem, fehlende Adresse → **None** (vom Router aus nicht vom Anbieter zu unterscheiden) |
| Nie | nie ein pauschaler Router-Neustart als Standardantwort (`router.reboot` ist ausdrücklich ausgeschlossen) |
| Abbruch | Störung beim Anbieter, sowie die allgemeinen Abbrüche |
| Eskalation | Anbieter-Störung → Anbieter kontaktieren; lokale WAN-Störung → von Hand |

**F `drift_recovery`**

| | |
|---|---|
| Erkennung heute | **nicht vorhanden**: Network Intelligence meldet keine Konfigurationsabweichung als Vorfall (`drift_incident`). F greift als **Überlagerung** (Regeln in 8.2, Punkt 7): ein Vergleich des Configuration Managers belegt eine Änderung im Bereich des Vorfalls (DHCP, DNS, WLAN, VLAN, Schnittstelle, Routing, Dienste), ihre Zeit ist bekannt und liegt vor dem Vorfall, und das ursprüngliche Playbook hat **keinen Hinweis** auf eine Ursache außerhalb gesehen (nicht nur: nichts gemessen; 8.2 Punkt 7, Hinweise in 8.3). Nur zeitliche Nähe einer Änderung genügt nicht; unbekannte Zeit → nur Hinweis |
| Rollen, Fähigkeit | Gateway, Access Point; `config.capture`, `config.diff` |
| Schritte | letzte bekannte Version · Vergleich · relevante Änderungen · Auswirkung · Kompatibilität der Wiederherstellung (Probelauf; es gibt keinen Ausführer) · Rücksetz-Plan · Freigabe (C2) · gesicherte Wiederherstellung (im Register `deferred_to` „G“; Paket G bringt keinen Ausführer, der Schritt bleibt aufgeschoben, offene Frage in Abschnitt 16) · Prüfung (H) |
| Darf vorschlagen | **nichts**. Ergebnis ist ein Plan: Version, relevante und kritische Bereiche, Risiko der Änderung, Prüfergebnis, Sicherung vorhanden, manuelle Schritte (Vergleich prüfen, Probelauf, ausdrückliche Freigabe, von Hand wiederherstellen, danach prüfen); der Plan führt nie aus und verlangt immer eine ausdrückliche Freigabe (eine andere Einstellung lehnt der Typ ab). Seit Paket G füllt `heal_config_link` die Fakten (Abschnitt 7.2): die Sicherung des Plans ist das neueste wiederherstellbare Archiv mit dem alten Inhalt, der Plan nennt alle geänderten Bereiche (`changed_areas`), sagt `restore_executable: false` und prüft jedes Feld bei jeder Änderung neu (`invalid_plan`, `restore_not_executable`) |
| Ursache außerhalb | **False** nur, wenn ein Vergleich eine Änderung im Bereich belegt **und** die genannte Ursache auf einen Bereich zeigt, der sich wirklich geändert hat (`DRIFT_CAUSE_AREAS`: `dhcp_server` → DHCP, `radio_restart` → WLAN, `vlan` → VLAN, `uplink_config` → Schnittstelle oder WLAN); ohne genannte Ursache, bei einer anderen Ursache und für Vorfälle von D und E (`wan_down`, Ports) nie: **None**. Sieht das ursprüngliche Playbook einen Hinweis nach außen, greift F gar nicht (8.2) |
| Nie | nie eine automatische Wiederherstellung (`config.restore` ist Probelauf, gesperrt); nie eine automatische Rücksetzung kritischer Konfiguration (VLAN, Schnittstelle, Management-IP, Firewall, Routing, SSH, oder Änderungsrisiko hoch/kritisch) |
| Abbruch | Sicherung passt nicht, keine Sicherung, kritischer Bereich, sowie die allgemeinen Abbrüche |
| Eskalation | Wiederherstellen nur von Hand durch den Administrator; Abweichung bestätigen oder von Hand zurücksetzen |

**G `client_recovery`**

| | |
|---|---|
| Erkennung heute | **vorhanden**: `wifi_reconnect_storm`, `wifi_auth_failures`, `wifi_band_flapping`, `wifi_roam_flapping` |
| Rollen, Fähigkeit | Gateway, Access Point; `data.wireless` |
| Schritte | Stabilitätsverlauf (Client-Stabilität) · Signal · Roaming · Verfügbarkeit des AP · DHCP-/DNS-Auffälligkeiten (nicht bekannt: Zustand im Gerät) · einordnen · Empfehlungen |
| Darf vorschlagen | **nichts**, nur Empfehlung (Abdeckung, Roaming-Schwellen, AP prüfen, Client prüfen, A/B für DHCP und DNS) |
| Ursache außerhalb | **True** bei Ursache am Client (Treiber, Energiesparen, falsches Passwort, SAE, falsches Netz, feste Adresse, MAC-Filter); **False**, wenn der AP des Clients nicht verfügbar war und keine Ursache genannt ist; voller AP (`ap_full`), schwaches Signal, Roaming, Steering → **None** |
| Nie | nie Deauthentifizierung, Sperre oder erzwungenes Roaming; der Katalog hat keine Client-Aktion (`client.*` steht auf der Nie-Liste) |
| Abbruch | Client nicht mehr da |
| Eskalation | bleibt das Muster, prüft ein Mensch den Client |

### 8.5 Flotte

- Sechs arbeitende Router und ein abgeschalteter Eintrag; drei Access Points hängen hinter
  einem Access Point. Für C und D heißt das: ein Funk oder Port, dessen Abhängige oder
  Management-Weg nicht als „nein“ bekannt sind, gilt als kritisch.
- Zwei Repeater eines anderen Herstellers: Fehlt eine Fähigkeit (`data.services`,
  `data.wireless`, `config.*` als False), ist das Playbook **nicht unterstützt** mit Grund
  `capability_missing`; es wird nie angenommen, dass OpenWrt-Dienste da sind. E passt dort
  schon wegen der Rolle nicht.
- Auf dem kleinsten Access Point sind dnsmasq und odhcpd **absichtlich aus** (`rc list`):
  „läuft nicht“ ist dort der Sollzustand, keine Störung und nie ein Neustart-Kandidat (A und B
  melden „nichts zu reparieren“, genau diesen einen Status – auch wenn die Liste der
  vergebenden Dienste leer oder unbekannt ist: dann zählen beide Dienste als Kandidaten, und
  sind beide absichtlich aus, ist nichts zu reparieren).

## 9. Entscheidung und Konfidenz

Code: `heal_policy.py` (Paket D). Eingaben sind eingefrorene Fakten, **keine Zeit und kein
Router-Aufruf**: `DecisionInput` (Aktion, Parameter, `IncidentFacts`, `RiskContext`, Zahl der
fehlgeschlagenen oder unbekannten Versuche in 24 h, Konfigurationsänderung im selben Bereich in
24 h). Jedes Feld von `RiskContext` und `IncidentFacts` darf `None` sein, ebenso die Zahl der
früheren Versuche – das heißt „unbekannt“ und wird nie als „harmlos“ gelesen (Review PR #77:
kein `or 0`, kein Wahrheitswert-Test auf einem Eingabefakt). `DecisionInput` nimmt nur genau
`IncidentFacts` und `RiskContext` (keine Unterklassen) und hält die Parameter als eingefrorene
Kopie, deren Werte genau einmal gelesen wurden.

### 9.1 Risiko nach Kontext (`classify_risk`)

Ausgang ist das Grundrisiko des Katalogs (Abschnitt 7). Regeln **heben nur an**, keine senkt:

| Regel (Code) | gilt für | Wirkung |
|---|---|---|
| `role_unknown` | schreibende Aktion, Rolle des Routers unbekannt | HOCH |
| `identity_not_confirmed` | schreibende Aktion, Identität nicht bestätigt | HOCH |
| `open_security_finding` | schreibende Aktion, offene Erkennung des Security Centers | HOCH |
| `in_maintenance_window` | schreibende Aktion im Wartungsfenster | mindestens MITTEL |
| `service_disabled_on_purpose` | Dienst-Neustart eines absichtlich abgeschalteten Dienstes (er würde einen zweiten DHCP-/DNS-Server starten) | HOCH |
| `service_config_unapplied` | Dienst-Neustart, während die gespeicherte Konfiguration des Dienstes von der laufenden abweicht (`service_config_unapplied is True`): der Neustart würde diese Änderung in Kraft setzen; richtiger Weg ist das Drift-Playbook | HOCH |
| `service_serves_other_routers` | Dienst-Neustart auf einem Router, dessen DNS/DHCP andere Router bedient (`service_dependant_routers > 0`) | mindestens MITTEL (eigener Regelcode für die Freigabe) |
| `target_on_management_path` | Funk oder Schnittstelle auf HAs Weg zum Router; **jeder** Router-Neustart | HOCH |
| `wireless_uplink_radio` | Funk mit STA- oder Mesh-Schnittstelle | HOCH |
| `uplink_for_other_routers` | Neustart eines Routers, hinter dem andere hängen; Funk/Schnittstelle, die deren Uplink trägt | HOCH |
| `clients_affected` | Unterbrechung mit Clients am Router (Funk: am Funk) | mindestens MITTEL |
| `context_missing` | ein Fakt aus `needs_facts` der Aktion ist unbekannt | HOCH, **nicht bewertet** |

Für `service.restart` sind seit dem Review von PR #77 zusätzlich nötig: `service_enabled`,
`service_config_unapplied`, `clients_on_router`, `dependants` (hinter dem Router hängende
Router), `service_dependant_routers` und `service_dependant_clients` (Router und Clients, die
DNS/DHCP dieses Routers nutzen); fehlt einer, ist das Risiko HOCH und nicht bewertet. Einzige
Ausnahme seit C2-I: ein unbekanntes `service_config_unapplied` zählt bei `service.restart` nicht
als fehlend (`CONFIRMED_AT_APPROVAL`, Pflicht-Häkchen bei der Freigabe, 18.9). Die Rolle
ist für jede schreibende Aktion nötig. `classify_risk` nimmt nur eine echte `ValidatedAction`
und genau `RiskContext`, sonst `PolicyError`.

Beispiele aus der Form dieser Flotte (ein Gateway, mehrere APs; drei APs hängen hinter einem
AP; ein kleiner AP hat dnsmasq und odhcpd absichtlich aus):

- `wifi.radio_restart` (Grundrisiko 2) auf dem AP, hinter dem drei APs hängen: läuft deren
  Uplink über diesen Funk (`target_carries_dependants`), greift `uplink_for_other_routers` →
  HOCH; mit Mesh- oder STA-Schnittstelle zusätzlich `wireless_uplink_radio`. Derselbe Neustart
  an einem AP am Ende der Kette, ohne Uplink und ohne Management-Weg, bleibt 2. Das Ergebnis
  ist heute in beiden Fällen **Unsupported** (`action_disabled`, die Aktion ist gesperrt);
  die Not-Safe-Gründe stehen trotzdem in `hits` und würden auch nach einer Freischaltung
  sperren.
- `service.restart dnsmasq` (Grundrisiko 2) auf dem Gateway, dessen DNS/DHCP fünf Router und
  ihre Clients nutzen → bleibt 2 (Freigabe; **DECIDED** vom Auftraggeber: nicht höher), aber
  mit dem Regelcode `service_serves_other_routers`, und die Freigabe zeigt Zahl der Router und
  Clients (`impact`, siehe 9.3). Derselbe Neustart auf einem AP ohne abhängige Router hat
  diesen Code nicht und eine kleinere Auswirkung; das Risiko sinkt nie unter 2. Auf dem kleinen
  AP, auf dem dnsmasq absichtlich aus ist → `service_disabled_on_purpose` → HOCH, **Not Safe**:
  „läuft nicht“ ist dort der Sollzustand.

### 9.2 Konfidenzwert (`score`)

Ganze Punkte von 0 bis 100 (`ScoreBreakdown.unit` = Punkte/100 für `Decision.score`). Jeder
Beitrag steht mit Code und Grund in `contributions`; ihre Summe ist immer `total` (die
Begrenzung ist eine eigene Zeile).

| Faktor (Code) | Punkte |
|---|---|
| `cause_level` | confirmed 40 · likely 30 · possible 15 · unknown/fehlt 0 |
| `cause_status` | bestätigte Ursache +10, Hypothese 0 |
| `incident_confidence` | 10 × Konfidenz des Vorfalls (0–1), kaufmännisch gerundet; fehlt: 0 |
| `source_families` | 0 Familien 0 · 1 Familie 5 · 2 und mehr 10 |
| `target_fact` | direkter Zustand des Ziels 30 · nur Log-Hinweis 10 · keiner 0 |
| `prior_attempts` | −25 je fehlgeschlagenem oder offenem Versuch desselben Schlüssels in 24 h; **Verlauf unbekannt** (`None`): −25 (`prior_attempts_unknown`) und eine schreibende Aktion ist gesperrt (`history_unknown`) |
| `config_change` | −20 bei einer Konfigurationsänderung im selben Bereich in 24 h **oder wenn unbekannt** |
| `severity` | Schwere `info` −10, **unbekannt** (`None`, `severity_unknown`) ebenfalls −10, sonst 0 |
| `clamp` | was nötig ist, damit die Summe in 0..100 bleibt |

Schwelle für eine schreibende Aktion: **60** (`PolicyLimits.score_min`, nur strenger
einstellbar: 60–100). Ein bestätigter Wurzelvorfall (Konfidenz 1,0, Schwere nicht `info`,
keine Konfigurationsänderung) mit direktem Zielzustand und zwei Quellenfamilien liegt bei
40+10+10+10+30 = 100; derselbe Vorfall mit einem gescheiterten
Versuch in 24 h bei 75, mit zweien bei 50 (unter der Schwelle).

### 9.3 Die fünf Ergebnisse (`decide`)

`decide()` sammelt **jede** Regel, die greift (`hits` mit Code, Ergebnis, sperrend ja/nein,
Einzelheiten ohne Adressen), und nimmt das erste Ergebnis in dieser Reihenfolge:

1. **Unsupported**: Kennung nicht im Katalog oder `never_*`, Parameter abgelehnt, Aktion
   gesperrt (`action_disabled` mit ihrem Grund), schreibende Aktion für einen Folgevorfall
   (`not_root_incident`, repariert wird nur der Wurzelvorfall), Diagnose aus
   (`diagnostics_off`).
2. **Not Safe** (nur schreibende): Router nicht erreichbar, die harten Risikogründe aus 9.1
   (Identität, Rolle, Security, absichtlich aus, ungeladene Dienst-Konfiguration,
   Management-Weg, Funk-Uplink, Uplink anderer Router), offener Schutzschalter, gleichzeitige
   Reparatur, **Ursache sicher außerhalb des Routers** bei einem Dienst-Neustart
   (`cause_outside_router`, Regel von Playbook A), bewertetes Risiko HOCH
   (`risk_high_no_recovery`: es gibt keinen Rollback-Mechanismus).
3. **Insufficient Evidence**: ein nötiger Fakt fehlt (`context_missing`); für schreibende
   außerdem Verlauf der Versuche unbekannt (`history_unknown`), kein Vorfall, Wurzel unbekannt,
   bei einem Dienst-Neustart Ort der Ursache unbekannt (`cause_location_unknown`), **nur
   zeitliche Nähe**
   (`temporal_correlation_only`), veraltete Hinweise, Hypothese mit weniger als zwei
   Quellenfamilien, kein direkter Zielzustand, Wert unter der Schwelle. Nächster Schritt ist
   dann immer `diag.refresh`.
4. **Requires Approval**: schreibende Aktion mit Risiko ≥ 2.
5. **Recommended**: alles andere (Diagnose, Risiko ≤ 1).

Dazu zwei Hinweise, die nie sperren: `impact_summary` (Art der Unterbrechung, Clients am
Router und am Ziel, abhängige Router, **Router und Clients, die DNS/DHCP dieses Routers
nutzen**, geschätzte Unterbrechung) und `recovery_statement` (Rollback-Art und -Aussage aus
dem Katalog). Dieselbe Auswirkung steht in `PolicyDecision.impact` und in der Erklärung;
`to_impact()` liefert den `Impact`-Datensatz des Modells für den Plan (bei einem
Dienst-Neustart sind `clients_on_component` die Clients, die den Dienst nutzen; die Kennungen
der abhängigen Router füllt die Engine). Jeder Code hat einen deutschen Satz in
`REASON_TEXT_DE`; `PolicyDecision.explanation()` liefert Ergebnis, Begründung, Auswirkung und
alle Regeln als Klartext, `to_model()` den `Decision`-Datensatz des Modells.

**Zeitliche Nähe allein führt nie zu einer schreibenden Aktion:** `temporal_only` muss
ausdrücklich `False` sein; `None` zählt wie `True`. Eine lesende Aktion bleibt erlaubt und
bekommt den Hinweis `temporal_link_diagnose_only`.

**DECIDED (Paket D, jeweils die strengere Lesart):** fehlender Kontext → Risiko HOCH,
„nicht bewertet“ und **Insufficient Evidence** (nicht Not Safe: erst nachsehen, dann
entscheiden); unbekannte Frische zählt als veraltet, unbekannte Konfigurationsänderung als
Änderung, unbekannte Wurzel als Insufficient Evidence; jeder Router-Neustart gilt als auf dem
Management-Weg; Schwere `info` kostet 10 Punkte; Requires Approval hängt am Risiko, nicht am
Modus – den Modus prüft erst `gate()` (Abschnitt 10). **DECIDED (Review PR #77):** unbekannter
Verlauf der Versuche kostet 25 Punkte und sperrt jede schreibende Aktion; unbekannte Schwere
zählt wie `info`; unbekannter Ort der Ursache sperrt einen Dienst-Neustart (Insufficient
Evidence), sicher außerhalb heißt Not Safe; eine ungeladene Dienst-Konfiguration heißt Not
Safe für den Neustart, unbekannt Insufficient Evidence, nur sicher `False` lässt ihn weiter.
Die allgemeinen −20 für eine Konfigurationsänderung in 24 h bleiben daneben.

**Stand heute (Paket D, X):** Risiko, Wert, Ergebnis und Erklärung sind gebaut und getestet
(`tests/test_heal_policy_v1530.py`). Seit Paket X füllt die Engine, was sie im Speicher hat
(Abschnitt 2.1); die übrigen Fakten (Security Center, Topologie, Vorabprüfungen) kommen mit E
und F über `HealFactsProvider`. Bis dahin ist jedes unbekannte Feld „unbekannt“ und sperrt
eine schreibende Aktion.

**Anbindung an die Engine (Paket X, gebaut):** `heal_engine.PolicyDecider` (Abschnitt 2.1)
bildet `DecisionContext` auf `DecisionInput` ab und ruft `gate()`; die Fakten, die die Engine
im Speicher hat, sind gefüllt (Rolle, Identität, Wartung, Schutzschalter, Verlauf der
Versuche, Wurzel, Ursache), alle übrigen bleiben unbekannt oder kommen von einer Faktenquelle
(E, F). Der Modus kommt aus `heal_policy.effective_mode`. Eine schreibende Aktion bleibt damit
heute Insufficient Evidence (fehlender Kontext), außer eine Faktenquelle liefert alles; dann
höchstens Requires Approval, nie ausführbar.

## 10. Modi, Wartung, Schleifenschutz

**Modi** je Router: `observe` (analysieren, vorschlagen, nur lesend prüfen), `approval` (dazu
der Freigabe-Ablauf) und `auto_heal` (dazu automatisches Ausführen erlaubter Aktionen nach der
Vorabprüfung; nur ein Administrator kann umschalten, nie eine Automation, ein Dienst oder eine
Entität).

Entscheidungen des Eigentümers, im Modell umgesetzt:

- **Nach dem Update ist das Modul für jeden Router an, im Modus Observe**
  (`DEFAULT_MODULE_ENABLED = True`, `DEFAULT_MODE = observe`; `HealSettings.from_dict({})`
  liefert genau das, ebenso jeder unbekannte Router über `HealSettings.router(rid)`).
- **Auto-Heal ist nie voreingestellt, die Allowlist ist leer.**
- **Vorläufig (Frage Q7, strenge Voreinstellung, bis der Eigentümer entscheidet):** Eine
  Allowlist darf nur Aktionen bis Risiko 1 enthalten (`AUTO_HEAL_MAX_RISK`); Risiko 2 und 3
  lehnt das Modell ab. Höchstens 16 Einträge je Router.

**Wartung:** Netz und Router übernehmen das Wartungsfenster und den Router-Schalter von Network
Intelligence (eine Wahrheit für beide Module). Schnittstellen und Dienste bekommen eigene
Fenster im Speicher (`MaintenanceWindow`: `mtw_`-Kennung, Bereich `interface`/`service`,
Router, Ziel, Beginn, Ende oder offen, Grund, angelegt von `engine` oder `admin`, nie von
`recovery`). In der Wartung kein Auto-Heal; Vorschläge entstehen weiter und sind markiert.

**Schleifenschutz** – als Daten im Speicher (`LoopLimits`, `LoopState`):

| Mechanismus | Standard | Grenzen |
|---|---|---|
| Abklingzeit je (Router, Aktion, Bauteil) | 30 min | 10 min – 24 h |
| Versuche je Schlüssel in **jeder** Spanne von 24 h (gleitendes Fenster) | 2 | 1–3 |
| Wartezeit zwischen Versuchen | 30 min × 2^n | höchstens 24 h |
| Schutzschalter je Schlüssel | schließt nur durch Bestätigung eines Administrators | – |
| Flotten-Pause | ab 3 Fehlschlägen in 24 h, 24 h lang | 1–10; 1 h – 7 Tage |
| gleichzeitig laufende Aktionen in der Flotte | 1 | 1 |
| Mindestabstand je Router und Aktion (Katalog `min_interval_s`) | `diag.refresh`: 5 min | – |
| Doppelte (Review P2-6) | eine offene Aktion je (Router, Aktion, Parameter), **je Wurzelvorfall** (flottenweit) und **je (Router, Bauteil)** über alle Bauteile der Aktion (ohne Bauteil: der Router selbst); sonst wird die vorhandene offene Aktion zurückgegeben | – |
| Router-Sperre | eine laufende Reparatur je Router | – |
| Hold | Router (oder Flotte) nur Observe, Abschnitt 5.1 | – |

Die Schlüssel von Versuchen und Schutzschaltern sind (Router, Aktion, `kind:name` des Bauteils);
eine Aktion mit mehreren Bauteilen zählt bei jedem. Vorfälle nummeriert Network Intelligence
flottenweit (`inc-N`), deshalb genügt die Vorfallkennung allein als Schlüssel.

**Router-Sperre und Schreibzugriffe von außerhalb** (Entscheidung des Eigentümers): Das Modell
hat je Router **eine** Sperre mit genau einem Halter (`LockRecord`: Halter `engine` mit der
Aktionskennung oder `external` mit einer Quelle wie `button.reboot`). **Jeder Halter hat seine
eigene Kennung `lock_id` (`lck_` + 32 hex, Review P1-3):** ein zweiter Druck auf denselben Knopf
ist ein zweiter Halter und wird abgelehnt, solange der erste die Sperre hat, und freigeben kann
nur, wer die Kennung hat – nie über den Namen der Quelle. `LoopState.repair_active(router_id)`
sagt, ob gerade eine Reparatur den Router hält. Die Engine bekommt die Sperre automatisch mit
den Zuständen EXECUTING, VERIFYING, ROLLBACK_PENDING und ROLLING_BACK und gibt sie mit dem
nächsten Zustand wieder ab; ein Übergang in einen dieser Zustände, während ein anderer Halter
die Sperre hat, wird abgelehnt (`router_locked`). Knöpfe und Schalter (später) nehmen die Sperre
mit `try_external_lock(router_id, source, ts)` (gibt die `lock_id` zurück oder `None`), geben sie
mit `release_external_lock(router_id, lock_id)` frei und halten ihren Schreibzugriff mit
`record_external_write()` fest (Router, Quelle, Ziel, Zeitpunkt, Audit-Kennung; die letzten
200). Eine hängende Fremd-Sperre entfernt nur ein Administrator (Abschnitt 5.1). Seit Paket K2
tun die Knöpfe und Schalter genau das, über `heal_guard.py` (Abschnitt 10.3).

### 10.1 Richtlinie: Modus, Freigabe, Auto-Heal (`gate`, Paket D)

`gate(inp, mode=…, allowlist=…, module_enabled=…, held=…, fleet_paused=…, guards_green=…,
limits=…)` sagt, was mit der Aktion eines `DecisionInput` auf einem Router geschehen darf
(`Permission`: `none`, `recommend`, `run_read_only`, `needs_approval`, `auto_run`).

**Der Gate nimmt die Eingabe, nie eine Entscheidung** (Review PR #77, P1): er prüft Aktion und
Parameter selbst gegen den Katalog und ruft `decide()` selbst auf; die Entscheidung, die er
dabei getroffen hat, steht in `GateVerdict.decision`. Eine von außen gebaute, mit
`dataclasses.replace` veränderte oder umetikettierte `PolicyDecision` kann deshalb nichts
freischalten – es gibt keinen Weg, sie dem Gate zu geben (ein anderer Typ als genau
`DecisionInput` ist ein `PolicyError`). `limits` muss genau `PolicyLimits` sein. Ob Wartung
ist, liest der Gate aus `inp.context.in_maintenance` – derselbe Fakt, den `decide()` liest
(eine Quelle). `gate_for_router()` liest Modus, Allowlist, Hold und Pause aus `HealSettings`
und `LoopState`, auf der Sicherheitsuhr. Prüfreihenfolge, die erste passende gewinnt:

1. `module_enabled`, `held` oder `fleet_paused` ist kein echter Wahrheitswert (etwa `None`)
   → `none` (`gate_input_invalid`). Modul aus → `none` (`module_disabled`). Danach prüft der
   Gate seine eingefrorenen Eingaben noch einmal (`replace` von Kontext, Vorfall und Eingabe,
   Paket X, g): ein mit `object.__setattr__` nachträglich gesetzter Wert → `none`
   (`gate_input_invalid`); die Parameter werden dabei genau einmal gelesen, und die Aktion
   nimmt der Gate aus seiner eigenen Entscheidung (`PolicyDecision.refusal`, Katalogeintrag
   und Parameter der Entscheidung), nie ein zweites Mal aus der Eingabe. `decide()` prüft
   ebenso neu und wirft `PolicyError`; `limits` wird auch neu geprüft.
2. Aktion oder Parameter vom Katalog abgelehnt → `none` mit dem Code der Ablehnung; Aktion
   gesperrt (`action_disabled`) oder ihr Risiko **unter** dem Grundrisiko des Katalogs
   (`risk_below_catalog`) → `none`.
3. **Risiko 3 → immer `none`** (`risk_high_never_authorised`) – kein Modus, kein Schalter und
   keine Allowlist ändert das.
4. Entscheidung nicht Recommended oder Requires Approval → `none` (`decision_blocked`).
5. Risiko 0 und nicht schreibend → `run_read_only` in jedem Modus.
6. **Wirksamer Modus** (`effective_mode`): Modul aus → Observe; **gesperrter Router (Hold) oder
   pausierte Flotte → Observe für alles ab Risiko 1** (Entscheidung des Eigentümers); einer der
   drei Schalter kein echter Wahrheitswert → Observe; sonst der eingestellte Modus.
7. Observe → `recommend` (Grund `observe_mode`, `router_held` oder `fleet_paused`).
8. Freigabe → `needs_approval` für alles ab Risiko 1.
9. Auto-Heal → `auto_run` **nur**, wenn die Aktion Risiko ≤ 1 hat, nicht Requires Approval ist,
   ein gültiger Allowlist-Eintrag sie mit genau diesen Parametern deckt, **sicher keine**
   Wartung ist (`inp.context.in_maintenance is False`) und alle Vorabprüfungen **sicher grün** sind
   (`guards_green is True`); sonst `needs_approval` mit allen Gründen (`risk_above_auto_limit`,
   `not_allowlisted`, `in_maintenance`, `guards_not_green`).

Darf etwas laufen (`run_read_only`, `auto_run`), aber das Release kann die Aktion nicht
ausführen, kommt `not_in_release` dazu und `executable_now` bleibt falsch. In 1.53.0 ist nur
`observe.evaluate` ausführbar.

**DECIDED (Paket D):** eine pausierte Flotte heißt in der Richtlinie **Observe** (Regel des
Eigentümers), strenger als `SelfHealingStore.effective_mode()` aus Paket B, der dann Freigabe
liefert. Ein Test hält fest, dass die Richtlinie nie mehr erlaubt als der Speicher; die Engine
benutzt seit Paket X `heal_policy.effective_mode` und `gate`. **DECIDED:** `diag.refresh`
hat Risiko 1, ist also im Modus Observe nur eine Empfehlung und in 1.53.0 nicht ausführbar.
**DECIDED (Review PR #77):** der Gate nimmt den `DecisionInput` und entscheidet selbst
(statt `PolicyDecision` unbaubar zu machen); ein Schalter, der kein echter Wahrheitswert ist,
heißt `none`.

**Allowlist** (`validate_allowlist(vorschlag)` → `AllowlistVerdict`, alles oder nichts):
abgelehnt werden keine Liste (`allowlist_invalid`), mehr als 16 Einträge (`too_many_entries`),
ein Eintrag, den das Modell ablehnt (`entry_invalid`, darunter `max_risk` über 1), unbekannte
und `never_*`-Aktionen, gesperrte Aktionen (`action_disabled`), Parameter außerhalb der
geschlossenen Mengen, Aktionen mit Grundrisiko über 1 (`risk_above_auto_limit`: Risiko 2 und 3
nie), ein `max_risk` unter dem Risiko der Aktion (`max_risk_below_action_risk`, er könnte nie
passen) und Doppelte (`duplicate_entry`). `is_allowlisted()` prüft jeden gespeicherten Eintrag
beim Lesen noch einmal; ein Eintrag, der heute nicht mehr gültig wäre, passt nie. Heute bleibt
damit nur `diag.refresh` und `diag.ha_probes` als möglicher Allowlist-Inhalt.

### 10.2 Schleifenschutz als Entscheidungen (Paket D)

Alle Zeiten sind Zeiten der **Sicherheitsuhr** (`safe_now`, Abschnitt 5.2), nie die Wanduhr;
`safe_now_of(clock)` liest nur `clock.safe`.

- **Gleitendes Fenster** (Review PR #77, **DECIDED** vom Auftraggeber): höchstens N Versuche in
  **jeder** Spanne von 24 h Sicherheitszeit, nicht in einem festen Fenster, das nach 24 h neu
  anfängt. Jeder Versuchsdatensatz hält dafür die Zeitpunkte der letzten (höchstens 3 =
  größtes N) Versuche in `recent`; gezählt werden die, die jünger als 24 h sind
  (`AttemptRecord.times_in_window`). Sind N aufgebraucht, darf der nächste Versuch erst, wenn
  der älteste der N letzten die Spanne verlässt: `retry_at` = dessen Zeit + 24 h.
- **Abklingzeit und Wartezeit** (`cooldown_after`, `backoff_schedule`, `book_attempt`): nach
  Versuch *n* in den letzten 24 h wartet der Schlüssel max(Abklingzeit, min(Basis × 2^(n−1),
  Obergrenze)). Mit den Standards (30 min, Basis 30 min, Obergrenze 24 h, 2 Versuche) heißt das
  **1800 s nach dem ersten, 3600 s nach dem zweiten Versuch**; bei 3 erlaubten Versuchen 1800,
  3600, 7200 s. Eine laufende Abklingzeit wird **nie verkürzt** (`max(alt, neu)`), auch nicht
  wenn ältere Versuche die Spanne verlassen haben. Beim Buchen wird das Ergebnis auf „offen“
  (`None`) gesetzt. `book_attempt` bucht genau wie `heal_store._next_attempts` (ein Test
  vergleicht beide über Zufallsfolgen). Eine Buchung über die Grenze hinaus (die Prüfung
  lehnt sie ab, die Funktion muss aber für sich sicher sein) verdoppelt weiter ab der Stufe
  davor (Paket X, h): `recent` hält nur 3 Zeiten, ohne das würde die Wartezeit kürzer als nach
  der alten festen Regel. Die Fenstergröße `ATTEMPT_WINDOW_S` steht nur in `heal_model.py`
  (Paket X, k).
- **Speicherformat** (`heal_store`, Minor 2, nur hinzugefügt): `recent` ist ein neues Feld des
  Versuchsdatensatzes. Eine Datei des bisherigen Stands (Minor 1, ohne `recent`) lädt weiter;
  ihre Versuche gelten streng als **zum Zeitpunkt des letzten Versuchs** (`last_at`, sonst
  `window_start`) gemacht, so oft wie `count` (höchstens 3) – das zählt nie weniger als vorher.
- **Darf noch ein Versuch laufen** (`loop_verdict`, `loop_verdict_for`), Reihenfolge: offener
  Schutzschalter auf irgendeinem Schlüssel (`breaker_open`, kein Zeitpunkt – nur ein
  Administrator schließt), Flotten-Pause (`fleet_paused`, bis zu ihrem Ende), Abklingzeit
  (`cooling_down`, bis zur spätesten), Versuche in den letzten 24 h aufgebraucht
  (`max_attempts`, bis der älteste zählende die Spanne verlässt). Seit Paket X prüft
  `heal_store._attempt_refusal` beim dauerhaften Schritt nach EXECUTING dieselben Punkte in
  derselben Reihenfolge, auch die Flotten-Pause (vorher fehlte sie dort; ein Zufallstest
  vergleicht beide).
- **Mindestabstand** (`interval_verdict(action, last_run_at=…, safe_now=…)`): eine Aktion mit
  `min_interval_s` im Katalog (heute `diag.refresh`, 300 s) läuft je Router höchstens einmal in
  diesem Abstand; sonst `min_interval` mit `retry_at`. `last_run_at` `None` heißt „unbekannt“:
  eine lesende Aktion darf, eine **schreibende** wird abgelehnt (`interval_unknown`), außer der
  Aufrufer sagt ausdrücklich `never_ran=True` (Paket X, i; `never_ran` zusammen mit einer Zeit
  ist ein `PolicyError`).
- **Schutzschalter** (`record_outcome`, `OutcomeEvent`): **sofort offen** nach jedem Ausgang,
  der den Router sperrt (`not_resolved`, `partial`, `new_fault`, `unknown`, `escalated`,
  `stuck_released`), nach `rolled_back` und nach jedem unterbrochenen Versuch
  (`outcome_event_for` liefert dann `unknown`) – damit sind die beiden Auflagen für Paket I
  aus Abschnitt 15 erfüllt. Eine saubere Ablehnung durch den Router vor jeder Änderung
  (`rejected`) zählt und öffnet nach **1** automatischen oder **2** manuellen Fehlschlägen
  (`PolicyLimits`, nur strenger einstellbar). `resolved` schließt **nie** einen offenen
  Schalter und setzt den Zähler **nicht** zurück (Review PR #77, **DECIDED**: sonst öffnen
  manuelle Ablehnungen im Wechsel mit Erfolgen ihn nie); die Fehlschläge zählen, bis ein
  Administrator bestätigt. Schließen und Zurücksetzen nur `acknowledge_breaker(…, actor=admin)`.
- **Flotten-Pause:** jeder Ausgang außer `resolved` ist ein Fehlschlag; 3 Fehlschläge in 24 h
  (Sicherheitsuhr) pausieren Auto-Heal flottenweit für 24 h (Grund `fleet_failures`); eine
  schon laufende längere Pause bleibt.
- **Doppelte** (`dedupe_verdict`): je (Router, Aktion, Parameter), je Wurzelvorfall und je
  (Router, Bauteil), mit denselben Kennungen wie der Speicher; zurück kommen die Kennung der
  vorhandenen offenen Aktion und die Art (`action`, `incident`, `component`). Aktion,
  Parameter und Bauteile kommen aus der Prüfung des Katalogs, nie vom Aufrufer (eine
  abgelehnte Aktion ist ein `CatalogError`).
- **Konfidenzwert:** `prior_failed_attempts()` zählt für Abschnitt 9.2 die Versuche
  desselben Schlüssels in den letzten 24 h, die nicht sicher erfolgreich waren. Der Speicher
  hält je Schlüssel die Zeitpunkte und nur das Ergebnis des **letzten** Versuchs; nur wenn
  dieser letzte in der Spanne liegt und `resolved` ist, zählt er nicht. Ein Versuch, dessen
  Ausgang noch nicht festgehalten ist, zählt als **offen**, nie als Erfolg (das Buchen setzt
  das Ergebnis zurück). Über mehrere Schlüssel gilt der höchste Wert.

Beispiel aus dem Auftrag: `service.restart dnsmasq` scheitert zweimal am selben Router
(`not_resolved`). Nach dem ersten Mal ist der Schutzschalter des Schlüssels offen; ein zweiter
Versuch kommt ohne Bestätigung eines Administrators gar nicht zustande. Scheitern in 24 h
drei Aktionen irgendwo in der Flotte, pausiert die Flotte 24 h und jeder Router gilt ab Risiko 1
als Observe.

**Stand heute:** Grenzen, Zähler, Sperre, Holds und Fremd-Schreibzugriffe gibt es als Daten mit
Prüfung, Speicherung und Tests. Der Speicher zählt Versuche und hält Abklingzeit, Versuche in
24 h, offene Schutzschalter und Holds beim dauerhaften Schritt nach EXECUTING ein (Abschnitt 5).
**Paket D** liefert die Logik, die einen Schutzschalter öffnet, die Flotte nach Fehlschlägen
pausiert und den Modus wirksam macht – als reine Funktionen, die neue Kopien zurückgeben. Noch
ruft sie niemand auf und nichts schreibt ihr Ergebnis in den Speicher (die Engine aus C1 geht
nur bis PROPOSED; Anbindung als eigenes Paket, Ausgänge mit I). Am Speicher aus Paket B hat Paket D nur das gleitende Fenster, die nie verkürzte
Abklingzeit und das offene Ergebnis beim Buchen geändert (Review PR #77, Punkte 6–8, Minor 2).
Paket X: der dauerhafte Schritt des Speichers lehnt während einer Flotten-Pause ab
(`fleet_paused`, für jedes Risiko, wie `loop_verdict`), und eine Buchung über die Grenze
verkürzt die Wartezeit nicht. Seit Paket K2 benutzen Knöpfe und Schalter die Sperre
(Abschnitt 10.3).

### 10.3 Knöpfe und Schalter: Sperre und Audit (Paket K2)

Entscheidung des Eigentümers zu Q4: **„Sperre und Audit“**. Die vorhandenen Knöpfe und Schalter
beachten die Router-Sperre und schreiben einen Audit-Eintrag; sonst arbeiten sie genau wie
vorher. Code: `heal_guard.async_manual_action` (asynchroner Kontextmanager), benutzt in
`button.py` und `switch.py`. `heal_store.py` und `heal_engine.py` sind unverändert; der Wächter
nimmt nur ihre öffentliche Oberfläche (`async_get_self_healing`, `HealEngine.loaded`,
`module_enabled()`, `router_id_for_entry()`, `store.loop.repair_active()`,
`store.loop.lock_holder()`, `store.get()` mit `flags.interrupted`, `store.router_hold()`,
`try_external_lock()`, `release_external_lock()`, `store.loop.release_lock()`,
`record_external_write()`, `store.clock`), vom Core nur `enterprise_core.async_get_core`,
`loaded`, `closed` und `manager.api(1)`. Er ruft keinen Router auf.

**Welche Knöpfe und Schalter** (die Liste der Analyse, am Code geprüft, keine weiteren gefunden):

| Entität | unique_id | Router-Aufruf (unverändert) | Aktion im Audit | Ziel | Quelle der Sperre |
|---|---|---|---|---|---|
| Knopf WLAN neu laden | `{entry}_reload_wifi` | `network reload` | `wifi.reload` | `wifi` | `button.reload_wifi` |
| Knopf Neustart | `{entry}_reboot` | `system reboot` (SSH-Ausweg wie bisher) | `router.reboot` | `system` | `button.reboot` |
| Knopf Dienst neu starten (dnsmasq, dropbear, firewall, network, uhttpd, wpad) | `{entry}_service_{name}_restart` | `rc init {name, restart}` | `service.restart` | Dienstname | `button.service_restart` |
| Schalter Dienst an/aus (dieselben sechs) | `{entry}_service_{name}` | `rc init {name, start/stop}` | `service.start` / `service.stop` | Dienstname | `switch.service` |
| Schalter WLAN je SSID an/aus | `{entry}_wifi_ssid_{section}` | `uci set` → `uci commit` → `network reload` (Auswege wie bisher) | `wifi.enable` / `wifi.disable` | `wifi` (nie SSID oder UCI-Abschnitt) | `switch.wifi` |

Nicht dabei: der Knopf „Nach Updates suchen“ und der Wartungsschalter von Network Intelligence
(kein Router-Aufruf). **DECIDED (Review PR #85): „Nach Updates suchen“ bleibt ohne Wächter.**
Er lädt über SSH nur die Paketlisten neu (`apk update` / `opkg update`, ein Zwischenspeicher)
und listet aktualisierbare Pakete; er startet, stoppt und lädt keinen Dienst, ändert weder
UCI-Konfiguration noch WLAN oder Netz und berührt nichts, was eine Reparatur ändert oder
prüft. Er hat schon eine eigene Sperre (`update_check_running`, einer zur Zeit) und darf bis
180 s laufen (`UPDATE_CHECK_SSH_TIMEOUT`); die Router-Sperre so lange zu halten, hielte die
Engine minutenlang ohne Grund draußen. Ein WLAN-Schalter ohne bekannten UCI-Abschnitt ruft den Router
nicht auf (Warnung wie bisher) und läuft daher nicht über den Wächter.

**Die fünf Fälle:**

1. **Eine Aktion der Engine hält die Sperre** des Routers (`repair_active`) **und läuft
   wirklich**: der Druck wird abgelehnt mit `HomeAssistantError` (`translation_key`
   `repair_running`, Text in `strings.json`, `en.json`, `de.json`), die Oberfläche zeigt ihn.
   Kein Router-Aufruf, auch kein Nachladen der Daten danach. Ein Audit-Eintrag mit Ergebnis
   `refused_busy`. Die Sperre der Engine bleibt unberührt. **In 1.53.0 führt die Engine nie
   aus; dieser Fall kann im Betrieb noch nicht eintreten.** Die Tests erreichen ihn mit einem
   Stellvertreter: einem echten Speicher, dessen Aktion in EXECUTING steht.
   **DECIDED (Review PR #85): eine unterbrochene Reparatur sperrt nicht.** Nach einem
   HA-Neustart steht eine Aktion, die in EXECUTING, VERIFYING oder ROLLING_BACK war, in
   VERIFYING mit `flags.interrupted` (Abschnitt 5), und der Speicher baut ihre Sperre der Engine
   beim Laden neu auf; keine Engine führt sie aus. Ohne Ausnahme lehnte der Wächter dann jeden
   Druck ab, auch den Neustart des Routers. Darum: gehört die Sperre der Engine einer Aktion mit
   `flags.interrupted` (gelesen über `store.loop.lock_holder(rid).action_id` und
   `store.get(...)`; nur der Neustart setzt diese Marke), läuft der Druck, ohne eigene Sperre
   (`lock: none`, die Sperre der Engine bleibt), und das Audit sagt `interrupted_repair: true`.
   Eine laufende Aktion ohne die Marke lehnt weiter ab. `heal_store.py` und `heal_engine.py`
   sind dafür unverändert.
2. **Router im Hold** (Abschnitt 5.1, etwa `outcome_unknown`): kein Hindernis, der Administrator
   muss eingreifen können. Der Audit-Eintrag sagt `on_hold: true` und den Grund.
3. **Sonst** läuft der Druck wie vorher und hält für seine Dauer die Router-Sperre
   (`try_external_lock`, Halter `external`), damit die Engine nicht mittendrin beginnt (ihr
   dauerhafter Schritt wird dann mit `router_locked` abgelehnt). Gleichzeitige Drücke auf
   demselben Router teilen sich **eine** Sperre (Zähler im Arbeitsspeicher, `lock: joined`); der
   letzte gibt sie frei. Freigegeben wird bei jedem Ausgang: Erfolg, abgelehnter Aufruf,
   Ausnahme, Zeitüberschreitung, abgebrochene Aufgabe. Hat ein Administrator die Sperre
   inzwischen entfernt (`admin_force_release_lock`), gibt der alte Druck nichts frei, was ihm
   nicht gehört. Hält ein anderer externer Halter die Sperre, läuft der Druck ohne eigene Sperre
   (`lock: none`); die Engine bleibt trotzdem draußen. Wirft die Freigabe
   (`release_external_lock`), versucht der Wächter sie **einmal** neu; scheitert auch das, nimmt
   er seine eigene Sperre selbst weg (`store.loop.release_lock(rid, lock_id)`, das nur die Sperre
   mit genau dieser `lock_id` löst, nie eine fremde) und schreibt eine Warnung nur mit dem
   Fehlertyp. Ein späterer Druck nimmt und gibt die Sperre wieder wie gewohnt. Danach hält der
   Speicher den Schreibzugriff fest (`record_external_write`: Router, Quelle, Ziel, Zeit,
   Audit-Kennung).
4. **Ein Audit-Eintrag je Druck** über das Audit des Core: Typ `self_healing.manual.action`,
   Quelle `self_healing`, `actor` aus dem Kontext des Dienstaufrufs (Benutzerkennung, Kontext-
   und Eltern-Kennung; eine Automation ohne Benutzer heißt `automation`), `router_id` des Core,
   `entry_id`, `result` `success`/`denied`/`failure`, `severity` `info`/`warning`. `data` enthält
   genau: `action` (geschlossene Menge oben), `target` (Dienst aus `DEFAULT_SERVICES`, `wifi`,
   `system`, sonst `other`), `result` (`ok`, `refused_busy`, `failed`), `on_hold`,
   `hold_reason`, `lock` (`taken`, `joined`, `none`), `interrupted_repair` (wahr nur bei einer
   unterbrochenen Reparatur, Fall 1). `is_admin` des Akteurs ist nur wahr, wenn die
   Benutzersuche nach dem Aufruf rechtzeitig fertig wurde, sonst bleibt der Akteur
   unbestätigt (Benutzer- und Kontext-Kennung stehen trotzdem drin). Nie Adressen, Hostnamen, SSIDs,
   UCI-Abschnitte, Client-Namen oder Geheimnisse. `failed` heißt: der Aufruf warf, oder die api
   meldete `False` (etwa `rc init` abgelehnt). Ohne `dedup_key`, also nie zusammengefasst.
   **DECIDED (Review 2 von PR #85): Sicherheitsring.** Der Eintrag wird mit
   `security_relevant=True` geschrieben und liegt im Sicherheitsring des Core (500 Einträge des
   Core, `SECURITY_AUDIT_MAX_EVENTS`, dazu höchstens 500 Modul-Einträge,
   `SECURITY_MODULE_MAX_EVENTS`, je Modul höchstens 100, `SECURITY_MODULE_QUOTA`). Im allgemeinen Ring teilte er sich den
   Anteil des Moduls `self_healing` (100 Einträge, `AUDIT_MODULE_SHARE`) mit den
   Observe-Einträgen von Paket K1 (`self_healing.action_proposed` usw.); ein voller Ring hätte
   den ältesten Eintrag des Moduls verdrängt, also zuerst den Eintrag, wer „Neustart“ gedrückt
   hat. K1 schreibt in den Sicherheitsring nur EXECUTING und ROLLING_BACK, die es in 1.53.0 nicht
   gibt. Geprüft, dass die Marke sonst nichts auslöst: sie wählt nur den Ring
   (`CoreEvent.audit_ring`) und zählt `security_relevant_module_events` (nur ein Zähler in den
   Statistiken des Audits, niemand liest ihn). Kein Zuhörer des Core wertet sie aus: das
   Security Center (`_on_core_event`) entscheidet nur nach dem Typ (Drift, kritische Änderung,
   Sicherung, Router vergessen, Traffic-Hinweis) und überspringt alles andere, ebenso Time
   Machine, Configuration Manager, Netzwerkdiagnose und WiFi RF; das Logbuch zeigt jeden
   Core-Eintrag gleich; keine Benachrichtigung und kein Repair-Eintrag hängt am Audit. Lesen
   dürfen beide Ringe dieselben (Time Machine liest beide nur für Administratoren). Ein Druck
   erzeugt also keinen Befund, keinen Alarm und keine Benachrichtigung. Ein Test füllt nach
   einem Druck den Ring mit 5000 Einträgen `self_healing.action_proposed` des Moduls
   `self_healing`; der Eintrag des Drucks bleibt.
5. **Modul aus** (kein laufendes Engine-Objekt, Engine nicht geladen, Schalter in den
   Einstellungen aus, Engine geschlossen) oder Router der Engine unbekannt: keine Sperre, keine
   Ablehnung. **„Genau wie main“ heißt hier: dieselben Router-Aufrufe in derselben Reihenfolge,
   dasselbe Ergebnis, dieselbe Entität** (unique_id, Name, Verfügbarkeit) – **nicht** dasselbe
   Audit. Läuft der Core, wird auch mit ausgeschaltetem Modul ein Audit-Eintrag geschrieben
   (`lock: none`); main schrieb keinen. Ohne geladenen Core wird das Audit still übersprungen.
   Ein Fehler im Audit (Core nicht geladen, `emit` wirft, Präfix abgelehnt, Benutzersuche
   langsam) lässt den Druck nie scheitern. Ein Fehler im Wächter selbst fällt auf das Verhalten
   von vorher zurück (keine Sperre, keine Ablehnung, Warnung im Log; eine schon genommene Sperre
   gibt er sofort zurück); abgelehnt wird nur, wenn eine laufende Aktion der Engine wirklich
   gesehen wurde.

**Kein Warten vor dem Router-Aufruf (Review PR #85).** Vor dem Aufruf wird nichts erwartet:
Prüfung und Sperre sind synchron. Der Core wird nur benutzt, wenn er schon geladen ist
(`async_get_core`, `loaded`, nicht `closed`); der Wächter lädt ihn nie, wartet nie auf ihn und
bricht sein Laden nie ab. Core und Akteur werden erst **nach** dem Aufruf bestimmt, die Sperre
ist dann schon frei: die Kontext-Kennungen sind sofort da, nur die Benutzersuche
(`hass.auth.async_get_user`, nur mit Core und nur mit Benutzer) darf warten, höchstens
`AUDIT_LOOKUP_TIMEOUT_S` = 2 s. Nach einer Ausnahme gilt dasselbe; nach einer Ablehnung und
nach einem Abbruch wird nicht gesucht (Review 2 von PR #85: die Fehlermeldung „Reparatur
läuft“ erreicht den Benutzer sofort statt bis zu 2 s später; der Eintrag nennt Benutzer- und
Kontext-Kennung, `is_admin` bleibt unbestätigt). Wird der Druck während der Suche abgebrochen, wird der
Eintrag trotzdem geschrieben (unbestätigter Akteur) und der Abbruch weitergegeben. Das Nachladen
der Daten (`async_request_refresh`) läuft wie auf main nach dem Aufruf, außerhalb der Sperre.
Ein Test hält fest, dass der Router-Aufruf mit nicht geladenem Core und mit hängender
Benutzersuche nach weniger als 50 ms beginnt (vorher bis zu 2 × 2 s).

Prüfung und Sperre sind **ein Schritt ohne `await`** dazwischen: die Engine kann die Sperre nicht
zwischen „frei?“ und „nehmen“ greifen. Die Reihenfolge der Router-Aufrufe ändert sich nicht;
der Test `tests/test_heal_guard_buttons_v1530.py` hält sie für jeden Knopf und Schalter gegen die
aufgezeichnete Liste von main (1.52.3) fest, ohne `hass`, mit Core und mit Core und Engine.
Keine unique_id, kein Name und keine Verfügbarkeit einer Entität ändert sich.

**Audit-Präfix:** `self_healing.manual.` wird beim ersten Eintrag eines Core von `heal_guard`
registriert (Modul `self_healing`), weil die Präfix-Konstanten des Core in `core_models.py`
liegen und Paket K sie dort anlegt. **DECIDED (K2):** eigener, engerer Präfix, damit er sich mit
einem späteren `self_healing.` desselben Moduls verträgt (eigener Entferner, keine
Überschneidung; ein Test registriert `self_healing.` vorher). Paket K muss die Konstanten
`AUDIT_MODULE`, `AUDIT_PREFIX`, `EVENT_MANUAL_ACTION` aus `heal_guard.py` übernehmen oder
angleichen, und Time Machine ordnet `self_healing.` noch keinem Reiter zu. **Seit K1:**
`heal_journal.MODULE` ist `AUDIT_MODULE`, `AUDIT_PREFIX` liegt unter `heal_journal.EVENT_PREFIX`,
`EVENT_MANUAL_ACTION` ist kein Typ des Journals (Test `test_k2_manual_actions_share_the_module_and_coexist`
liest die Konstanten aus `heal_guard.py`), und Time Machine zeigt `self_healing.` als Audit
(Abschnitt 12.2).

**Stand heute:** gebaut und getestet (Paket K2). Nicht geprüft: in einer laufenden HA-Instanz
(der Kontext kommt dort von `entity_service_call`, der `Entity.async_set_context` aufruft; am
Quelltext von HA 2026.2 und 2026.11 gelesen), auf Routern.

**Offen:**

- „Unterbrochen“ erkennt der Wächter nur an der Marke `flags.interrupted` des Datensatzes
  selbst. Prüft ein späteres Paket eine unterbrochene Aktion erneut, während es die Sperre
  hält, laufen Drücke während dieser Prüfung durch.
- Im Sicherheitsring teilen sich die Einträge der Drücke die 100 Plätze des Moduls
  `self_healing` mit den Einträgen von K1 für EXECUTING und ROLLING_BACK, sobald die Engine
  ausführt. **Entscheidung des Eigentümers (K1-7), umgesetzt mit C2-F:** die Drücke haben einen
  eigenen Modulnamen im Audit (`self_healing_manual`).
- **Schon in 1.53.0 (Paket L1):** alle Drücke zusammen haben im Sicherheitsring nur die 100
  Plätze des Moduls `self_healing` (`SECURITY_MODULE_QUOTA`); der Ring verdrängt den ältesten
  Eintrag des Moduls, nicht nach Art. Häufige Drücke verdrängen deshalb ältere: schaltet eine
  Automation das Gast-WLAN zweimal am Tag, ist der Eintrag, wer „Neustart“ gedrückt hat, nach
  etwa 50 Tagen weg, lange vor den 90 Tagen Aufbewahrung. Für den eigenen Modulnamen (C2-F)
  gilt dann: Neustart und Dienste (Neustart, Start, Stopp) von den WLAN-Schaltern trennen
  (eigene Typen oder Anteile), oder WLAN-Schaltungen zusammenfassen (etwa ein Eintrag je
  Schalter und Tag mit Anzahl), damit ein WLAN-Schalter in einer Automation den Eintrag eines
  Neustarts nicht verdrängt. Nur Text, kein Code in L1.

### 10.4 Eskalation, Schutzschalter, Flotten-Pause (`heal_escalation.py`, Paket I)

Reines Modul (kein HA-Import, keine Uhr, kein Router-Aufruf, kein Schreiben in den Speicher).
Es entscheidet nur aus dem, was schon gespeichert ist: den Datensätzen und dem Schleifenschutz
(`LoopState`: Schutzschalter, Versuche, Flotten-Pause, Holds, `terminal_at`).

- **Was ein Ausgang zählt** (`outcome_of`): `counts_as_failure` nur für eine **schreibende**
  Aktion (Katalog, Abschnitt 7), die EXECUTING erreicht hat und nicht ohne Unterbrechung als
  `resolved` endete (`heal_policy.outcome_event_for`). Eine lesende Aktion, ein Vorschlag, ein
  Fehlalarm, eine Ablehnung durch den Administrator, ein Abbruch zählen **nie**. `credited`
  (ein Erfolg, der der Aktion gehört): `resolved`, schreibend, Aufruf `ok`, Prüfung
  `resolved` – wie `repaired_by_action` in Abschnitt 7.3. Eine Aktion, die der Katalog nicht
  kennt, zählt streng als schreibend, wird aber nie gutgeschrieben. Manuell ist ein Versuch
  nur, wenn ein Administrator WAITING_APPROVAL → APPROVED gegangen ist; sonst gilt er streng
  als automatisch (Schwelle 1 statt 2 für `rejected`).
- **Schutzschalter je Schlüssel** (Router, Aktion, Bauteil): `closed`, `open`, `half_open`.
  Die Sicht spielt die zählenden Ausgänge der Datensätze in der Reihenfolge ihres Endes auf
  der Sicherheitsuhr (`terminal_at`) nach, ab der letzten Bestätigung des Administrators, mit
  den Regeln von `record_outcome` (Abschnitt 10.2): sofort offen bei jedem Ausgang, der den
  Router sperrt, bei `rolled_back` und bei jeder Unterbrechung (`unknown`); `rejected` nach 1
  automatischen oder 2 manuellen Fehlschlägen; `resolved` schließt nie.
  **Abgeleitet und gespeichert:** gilt das Strengere – offen, wenn einer von beiden offen
  ist. Damit öffnet der Schalter nach einer Unterbrechung oder einem unbekannten Ausgang auch
  dann, wenn niemand `record_outcome` aufgerufen hat (Auflage aus Abschnitt 15 und 5) und auch
  nach einem kaputten Abschnitt `loop`. Kein neues Speicherformat; ein Neustart baut aus
  derselben Datei dieselbe Sicht.
- **Halb offen** (**DECIDED**, Paket I): bestätigt ein Administrator (`acknowledge`, nur
  `actor=admin`, über `heal_policy.acknowledge_breaker`), ist der Schalter geschlossen auf
  Probe. Bis zu einem gutgeschriebenen Erfolg desselben Schlüssels öffnet ihn der nächste
  zählende Fehlschlag **sofort**, auch eine manuelle saubere Ablehnung. Halb offen sperrt
  selbst nichts.
- **Keine Erholung nach Zeit** (**DECIDED**, Paket I): ein Schutzschalter öffnet nur durch
  einen zählenden Fehlschlag und schließt nur durch einen Administrator (Abschnitt 10.2).
  Abklingzeit, Versuche in 24 h und Flotten-Pause enden auf der Sicherheitsuhr. Ein Sprung
  der Wanduhr ändert nichts (die Sicht liest keine Uhr); ein Ende ohne bekannte Zeit zählt als
  „jetzt“ (in jedem Fenster, nach jeder Bestätigung), nie als „lange her“.
- **Je Router und je Playbook** nur als Anzeige: die schlechteste Phase ihrer Schlüssel.
  Gesperrt wird weiter je Schlüssel (Abschnitt 10.2).
- **Flotten-Pause:** 3 zählende Fehlschläge in weniger als 24 h (Sicherheitsuhr) pausieren
  für 24 h ab dem dritten (Grund `fleet_failures`); gespeichert und abgeleitet: das spätere
  Ende gilt. Anders als `record_outcome` zählt die Sicht nur `counts_as_failure` (kein
  lesender Ausgang, keine Ablehnung durch den Administrator).
- **Was auf einen Menschen wartet** (`Escalation`, sortiert, höchstens 200, der Rest gezählt):
  offene Schalter, Endzustände mit Hold-Grund (`outcome_unknown`, `outcome_escalated`), die
  noch nicht freigegeben sind, aktive Holds (Router und Flotte), die Flotten-Pause (endet von
  selbst, `admin_only: false`).
- **`verdict(keys)`:** `heal_policy.loop_verdict` auf dem strengeren Stand, dieselben Codes
  (`breaker_open`, `fleet_paused`, `cooling_down`, `max_attempts`).
- **`apply_outcome`** gibt den Schleifenschutz nach einem Ausgang als neue Kopie zurück (für
  C2, das ausführt); ein halb offener Schlüssel bucht wie ein automatischer Versuch.
  **Niemand ruft es in 1.53.0 auf.**

**In der Engine (nur Observe):** `HealEngine.escalation()` baut die Sicht bei jedem Aufruf aus
dem Speicher (`None` bei einem Fehler, Zähler `escalation_failed`; dann gilt „unbekannt“, nie
„nichts sperrt“). Der Kontext des Entscheiders bekommt die strengeren Schutzschalter und die
strengere Flotten-Pause, ebenso `effective_mode`. Die Route `plans` nennt die Codes oben als
Sperrgründe und erklärt sie im Feld `loop` des Plans, neben `explanation` (`blocked_by`,
`retry_in_s`, `admin_only`, `router_phase`, `fleet_paused`); eine unlesbare Sicht sperrt mit
`history_unknown`. `explanation` bleibt wie vor Paket I: `null`, wenn der Entscheider keine
Erklärung gibt oder sie nicht lesbar ist (der Tab zeigt dann „keine Erklärung vom Server“;
Review PR #91, P3-3). `plan_for` baut die Sicht einmal je Plan. Die Übersicht trägt für
Administratoren den Block `escalation` (Zähler, Flotte, Router, Playbooks, Schlüssel, Einträge;
ohne Wanduhr). Neue Codes gibt es nicht, der Tab „Self-Healing“ braucht deshalb keinen neuen
Text und kein neues Bundle. Den Block `escalation` selbst zeigt der Tab in 1.53.0 **nicht** an
(nur die Sperrgründe der Pläne); das hat C2-G nachgezogen (der Tab zeigt den Block `preflight`).

**Endzeiten (Review PR #91, P3-1, P3-5):** der Speicher stempelt jeden beendeten Datensatz
mit seiner Endzeit auf der Sicherheitsuhr (`terminal_at`). Fehlt sie, ist sie kaputt oder liegt
sie **nach jetzt** (die Sicherheitsuhr läuft nie zurück, ein solcher Wert kommt nur aus einer
kaputten oder von Hand bearbeiteten Datei), gilt das Ende als unbekannt und zählt als „jetzt“.
Ein Fehlschlag ohne bekannte Endzeit liegt nie vor einer Bestätigung, eine Bestätigung räumt
ihn also nicht ab. Ruht ein abgeleiteter Schalter oder eine abgeleitete Flotten-Pause auf
einem solchen Fehlschlag, zeigt die Sicht das ehrlich: `end_unknown: true`, keine Restzeit
(`remaining_s: null`), der Eintrag der Pause ist `admin_only: true`; gesperrt wird weiter
(nie lockerer). So zeigt eine Endzeit weit in der Zukunft keine Pause, die „in 500 Millionen
Sekunden von selbst endet“. **Gleiche Endzeiten** (P3-2): bei gleicher Zeit kommt ein
Fehlschlag vor einem Erfolg, nicht die Kennung entscheidet.

**Bekannte Grenze (Review PR #91, P2-1):** ein Schutzschalter, den nur die Datensätze offen
zeigen, endet, wenn sein Datensatz verdrängt wird (`heal_store`, älteste beendete zuerst) oder
nach 90 Tagen wegfällt; ein gespeicherter Schalter bleibt. In 1.53.0 ist das nur Anzeige und
betrifft nur Daten, die ein Downgrade hinterlassen hat (nichts führt aus). Ein Test hält das
als dokumentiertes Verhalten fest.

**Stand heute:** gebaut und angebunden wie oben, mit Tests. Nichts wird gespeichert, nichts
ausgeführt, kein neuer Schreibweg, keine neue Entität, keine Route, die etwas ändert.

**Offen:**

- Der dauerhafte Schritt des Speichers nach EXECUTING (`heal_store._attempt_refusal`) prüft
  nur die gespeicherten Schutzschalter. **C2 muss** `apply_outcome` im **selben dauerhaften
  Schritt** speichern wie den Endzustand des Datensatzes (sonst schließt das Verdrängen den
  Schalter, siehe bekannte Grenze); zusätzlich darf es vor dem Schritt `verdict` der Sicht
  prüfen.
- Die Entitäten aus K1 und der Block `fleet` der Übersicht lesen weiter nur die gespeicherte
  Flotten-Pause. Eine nur abgeleitete Pause kann es in 1.53.0 nicht geben (nichts wird
  ausgeführt), ab C2 schon.
- Bestätigen eines Schutzschalters hat noch keine Route (kommt mit dem Schreibweg).
- Die Sicht wird bei jedem Aufruf neu gebaut (Aufwand linear in der Zahl der Datensätze,
  höchstens die Grenze des Speichers): einmal je Plan, die Route `plans` baut sie also bis zu
  einmal je offenem Datensatz, dazu einmal je Router für `effective_mode` in der Übersicht
  (Review PR #91, P3-4). **C2** baut sie einmal je Anfrage und gibt sie weiter.
- **Seit C2-G erledigt:** der Tab „Self-Healing“ zeigt den Block `escalation` der Übersicht; früher zeigte er ihn nicht
  an (Schutzschalter je Schlüssel, abgeleitete Flotten-Pause, was auf einen Administrator
  wartet). In 1.53.0 sieht ein Administrator davon nur die Sperrgründe im Plan eines
  Datensatzes; der Block steht in der Antwort der Route `overview`. Braucht Texte, einen
  Render-Test und ein neues Bundle mit neuer `_PANEL_VERSION`.

## 11. HTTP-API, Entitäten, Ereignisse, Dienste

Geplant: Routen unter `/api/openwrt_router/enterprise/selfhealing/v1/` (`overview`,
`actions`, `actions/{id}`, `history`, `settings`, `plans`, `…/preflight`,
`…/request-approval`, `…/approve`, `…/reject|defer|cancel|escalate|acknowledge`,
`…/rediagnose`, `…/execute`, `audit`), schreibend nur für Administratoren, Rumpf höchstens
8 KiB, nur bekannte Schlüssel, Fehler wiederholen nie die Eingabe. Kein Endpunkt nimmt einen
Befehl, Pfad, Host oder freien Text an, der den Router erreicht.

Entitäten nur lesend (Flotten-Modus, aktive Aktionen, offene Freigaben, Erfolge und
Fehlschläge 30 Tage, letztes Ergebnis, „Auto-Heal an“ als Binärsensor, Modus je Router); sie
kommen in den unique_id-Snapshot. Ein Bus-Ereignis `openwrt_router_remediation_event` ohne
Adressen. **Keine Dienste.**

**Stand heute (C1):** fünf **lesende** Routen. Keine schreibende Route, kein Dienst. Seit
Paket K1 dazu die lesenden Entitäten und das Bus-Ereignis (Abschnitte 11.1 und 11.2).

| Route (GET) | Recht | Inhalt |
|---|---|---|
| `…/v1/overview` | Administratoren; andere Benutzer nur, solange ein Eintrag das Panel für alle öffnet, und dann nur Zähler | Stand, `release_mode: observe_only`, `write_path: false`, `automatic_rollback: not_available`, Zähler je Zustand, Flotten-Pause und -Hold, `last_activity` (letzter Übergang eines Datensatzes; für andere Benutzer auf die Minute abgerundet); für Administratoren dazu je Router Modus (eingestellt/geltend), `loaded` (in der Engine, aktiviert und `LOADED`), Hold, offene Datensätze und wartende Vorfälle |
| `…/v1/actions` | nur Administratoren | Datensätze, neueste zuerst; Filter `router_id`, `state` (Liste), `open` 0/1; `limit` 1–200 (Standard 50), `offset` bis 10 000 |
| `…/v1/actions/{action_id}` | nur Administratoren | ein Datensatz mit ganzem Verlauf, Hold des Routers, geltender Modus |
| `…/v1/settings` | nur Administratoren | Schalter, Einstellungen des Speichers, feste Grenzen |
| `…/v1/plans` | nur Administratoren | was die Entscheidungsschnittstelle vorschlagen würde und was blockiert (`router_id`, `action_id`); legt nichts an, ändert nichts, keine Freigabe. Geplant werden nur Datensätze der festen Liste `PLANNED_ACTION_TYPES`: `observe.evaluate` und – ab 1.59.9 – `service.restart` (der Neustart, der auf Freigabe wartet; der Tab zeigt „Freigeben …“ nur mit diesem Plan und seinem `blocked_by`) |

Reihenfolge der Prüfungen wie bei den Schwester-Routen: 401 ohne Anmeldung (HA), 403 für
fehlende Rechte (vor allem anderen), 410 solange die Panel-Ansicht aus ist, 503
`not_running` ohne laufende Engine, dann kein Rumpf (4 KiB-Grenze von `read_body`) und die
strenge Abfrage (nur bekannte Schlüssel, je einmal, höchstens 64 Zeichen, Kennungen nach
Muster); ein 400 nennt Feld und Grund, nie die Eingabe. Fehler haben feste Texte und
`Cache-Control: no-store`; ein 500 wird nur mit Typ und Stelle geloggt. Die Routen werden
erst mit dem ersten Start der Engine registriert (Schalter von Anfang an aus: keine Route);
wird später ausgeschaltet, antworten sie 503 und lesen nichts. Zeichenketten von außen
(Vorfallart, Ursachencode) stehen nur als JSON-Daten im Rumpf und nur, wenn das Modell sie
als Code annimmt.

**DECIDED (C1):** Die Übersicht folgt den Rechten der Time-Machine-Zeitleiste und der
Übersicht des Security Centers (maskierte Kurzfassung, Abschnitt 13); alles, was Router,
Vorfälle, Ursachen oder Modi je Router nennt, ist nur für Administratoren, weil es mehr zeigt
als die vorhandenen lesenden Enterprise-Routen Nicht-Administratoren zeigen. Die geplanten
Routen `history` und `…/preflight` sind in C1 in `actions/{id}` (Verlauf) und `plans`
(Vorschau) enthalten.

### 11.1 Entitäten (`heal_entities.py`, Paket K1)

Nur **Sensoren und ein Binärsensor**; kein Knopf, kein Schalter, kein Dienst. Jeder Wert kommt
aus dem Speicher der laufenden Engine (Datensätze, Einstellungen, Schleifenschutz). Kein
Router-Aufruf, kein Lesen von der Platte, keine Änderung am Speicher: die Sicherheitszeit ist die,
die die Engine zuletzt beobachtet hat (`store.loop.clock.safe`), nie ein neues `store.now()`. Die
Entitäten pollen nicht (`should_poll` aus); sie schreiben ihren Zustand, wenn das Journal das
Signal `openwrt_router_self_healing_update` schickt (nach jedem Zustandswechsel, nachdem Router
hinzugekommen sind oder einer entladen wurde, und bei jedem Takt der Engine, also spätestens alle
300 s). Ohne das Signal nach dem Hinzufügen stand der Flotten-Modus nach jedem Start bis zum
nächsten Takt auf unbekannt (Review PR #86, P3-1). Ohne laufende Engine sind sie nicht verfügbar.

| unique_id | Art | Wert |
|---|---|---|
| `openwrt_router_fleet_self_healing_mode` | Sensor, Aufzählung `observe`/`approval`/`auto_heal`/`mixed` | geltender Modus der geladenen Router, `mixed` bei verschiedenen; unbekannt ohne geladenen Router oder wenn ein Router unbekannt ist |
| `openwrt_router_fleet_remediation_active` | Sensor, Zahl | Datensätze nicht im Endzustand |
| `openwrt_router_fleet_remediation_pending` | Sensor, Zahl | Datensätze in WAITING_APPROVAL |
| `openwrt_router_fleet_remediation_succeeded_30d` | Sensor, Zahl, Attribut `window_days: 30` | in den letzten 30 Tagen mit RESOLVED beendet |
| `openwrt_router_fleet_remediation_failed_30d` | Sensor, Zahl, Attribut `window_days: 30` | in den letzten 30 Tagen in einem anderen Endzustand beendet, **nachdem** eine Ausführung begann (abgelehnte oder abgebrochene Vorschläge sind keine Reparatur) |
| `openwrt_router_fleet_remediation_last_result` | Sensor, Aufzählung `resolved`/`rejected`/`cancelled`/`escalated`/`manual_recovery_required`/`rolled_back` | Endzustand des zuletzt beendeten Datensatzes; Attribute `action_id`, `router_id`, `action_type`, `incident_type`, `ended_at` (nicht im Recorder) |
| `openwrt_router_fleet_auto_heal_enabled` | Binärsensor | Auto-Heal gilt auf mindestens einem Router; unbekannt, wenn ein Router unbekannt ist und keiner Auto-Heal hat |
| `<entry_id>_self_healing_mode` | Sensor, Aufzählung `observe`/`approval`/`auto_heal`, Diagnose, am Router-Gerät | geltender Modus dieses Routers; Attribute `router_id`, `configured_mode`, `held`, `fleet_paused`, `module_enabled` |

- Die Flotten-Entitäten haben kein Gerät und gibt es einmal je HA-Instanz. **Gastgeber:** wenn
  die Engine startet (oder der bisherige Gastgeber weg ist), wählt `heal_entities` unter den
  Einträgen, deren Plattform `sensor` (bzw. `binary_sensor`) schon ihr `async_add_entities`
  angeboten hat, den mit der kleinsten Eintragskennung. Dort bleiben sie, bis dieser Eintrag
  entladen wird – auch wenn später ein Eintrag mit kleinerer Kennung dazukommt. Dann übernimmt
  der kleinste übrige anbietende Eintrag (gleiche unique_id). Ein abgeschalteter Eintrag bietet
  nichts an und wird nie Gastgeber.
- Die Präfixe `openwrt_router_fleet_self_healing_*`, `openwrt_router_fleet_remediation_*`,
  `openwrt_router_fleet_auto_heal_*` und das Suffix `_self_healing_mode` kommen sonst nicht vor;
  der Snapshot (`EXPECTED_SELF_HEALING`, 8 Kennungen) hält sie fest, und die 130 vorhandenen
  bleiben unverändert.
- **Lebenslauf:** Die Plattformen `sensor` und `binary_sensor` jedes Eintrags bieten ihr
  `async_add_entities` an; angelegt wird, sobald die Engine läuft (Schalter
  `self_healing_enabled` an, Standard). Ausgeschaltet stoppt die Engine, und die Entitäten werden
  aus dem Entitätsregister entfernt. Mit dem Schalter aus beim Start entsteht keine. Ist der
  Schalter an und die Engine läuft nur noch nicht (Neustart), wird nichts entfernt. Ein fehlendes
  Entitätsregister wird nie angelegt.
- **Unbekannt bleibt unbekannt:** ein Fehler beim Lesen gibt `unknown`, nie einen erfundenen
  Wert; eine unbekannte Sicherheitszeit gibt einen unbekannten Modus.
- **Grenze der 30-Tage-Zähler:** Der Speicher verdrängt die ältesten beendeten Datensätze, wenn
  er voll ist (Abschnitt 5). Hat er das getan und liegt kein behaltener beendeter Datensatz vor dem
  Fenster, sind beide Zähler unbekannt. Der Zähler der Verdrängungen (`evicted_terminal`) wird
  nicht gespeichert: nach einem Neustart weiß die Engine nicht mehr, dass vorher verdrängt wurde,
  und die Zähler können dann zu klein sein (QUESTION K1-5, Abschnitt 16).
- **Sprache:** Namen und Zustandstexte stehen in `strings.json`, `translations/en.json` und
  `translations/de.json` (`translation_key`, `has_entity_name`).

### 11.2 Bus-Ereignis (`heal_journal.py`, Paket K1)

Ein Ereignistyp: `openwrt_router_remediation_event`, gefeuert mit `hass.bus.async_fire` und
`EventOrigin.local`, nur für Übergänge im eigenen Speicher der Engine. Das Journal hört auf kein
Ereignis und feuert nie eines weiter, das von außen kam.

| `state` | Übergang |
|---|---|
| `proposed` | → PROPOSED |
| `approval_required` | → WAITING_APPROVAL |
| `started` | → EXECUTING |
| `succeeded` | → RESOLVED |
| `failed` | → FAILED |
| `rollback_started` | → ROLLING_BACK |
| `rollback_failed` | ROLLING_BACK → MANUAL_RECOVERY_REQUIRED |
| `manual_recovery_required` | → MANUAL_RECOVERY_REQUIRED (von anderswo) |
| `escalated` | → ESCALATED |

Andere Übergänge (DETECTED, ANALYZED, PREFLIGHT, APPROVED, REJECTED, CANCELLED, VERIFYING,
ROLLBACK_PENDING, ROLLED_BACK) feuern kein Ereignis; ob sie einen Audit-Eintrag schreiben, regelt
Abschnitt 12.1. In 1.53.0 (nur Observe) kommt nur `proposed` vor.

Nutzdaten, genau diese 14 Schlüssel: `action_id`, `action_type`, `actor` (Akteursart),
`device_id` (HAs Gerätekennung des Routers, `None` wenn unbekannt), `from_state`, `incident_id`,
`incident_type` (nur ein Typ, den Network Intelligence kennt, zur Laufzeit aus `net_rules`
gelesen: Schwellen mit Regelart plus die zwei Änderungstypen der Netzwerkdiagnose; sonst wörtlich
`unknown_type`, nie durchgereicht; Review PR #86, P3-6; gilt auch für Audit und das Attribut des
letzten Ergebnisses), `outcome` (Ergebnis der Entscheidung, nur beim neuesten Verlaufseintrag),
`reason` (Code des Übergangs), `risk_class` (nur beim neuesten Verlaufseintrag), `router_id`
(Kennung des Core), `state`, `to_state`, `ts` (Zeit des Übergangs). **Nie** eine Adresse, ein
Host- oder Client-Name, ein Geheimnis oder ein Konfigurationsinhalt.

Rate: höchstens **30 Ereignisse in jeder Spanne von 60 s** (gleitendes Fenster auf der
monotonen Uhr); die übrigen werden verworfen und gezählt (`events_suppressed`), ihr
Audit-Eintrag wird trotzdem geschrieben.

**DECIDED (K1):** Das Ereignis trägt `device_id` (HAs undurchsichtige Kennung, wie die
Doku zu Integrations-Ereignissen empfiehlt), nicht die Eintragskennung.

## 12. Time Machine, Audit, Security Center, KI-Berater

Geplant:

- **Audit:** Präfix `self_healing.` mit Modul `self_healing`, Ereignisse für jeden Schritt ab
  dem Vorschlag, Pflichtereignisse ab der Freigabe. Den Anteil am Audit-Kontingent (siebtes
  Modul) und die Gesamtgröße passt ein späteres Paket an (K2, QUESTION K1-2), nicht Paket B
  und nicht K1.
- **Time Machine:** Marken `remediation_event` aus den echten Audit-Zeitpunkten, keine
  erfundenen Ereignisse; „vorher/nachher“ aus den eigenen Messungen der Aktion.
- **Security Center:** eine offene Erkennung am Router oder seinem Management-Weg heißt
  **Not Safe**; das Security Center legt ein Veto ein, nie umgekehrt. Sicherheitsrelevante
  Dienste stehen nicht im Katalog.
- **KI-Berater:** nur eine Schnittstelle; Rat ändert nie Risiko, Richtlinie, Modus, Allowlist
  oder Freigabe.

**Stand heute (Paket K1):** Audit mit eigenem Anteil, Time Machine (über das Audit) und das
Security-Veto sind gebaut; eine eigene Time-Machine-Quelle nicht (QUESTION K1-1, Abschnitt 16);
KI-Berater nicht. In `core_models.py` ändern sich nur `AUDIT_MAX_EVENTS` und
`AUDIT_SHARED_MODULES` (Abschnitt 12.1).

### 12.1 Audit (`heal_journal.py`)

- **Was ins Audit geht** (Review PR #86, P2-1, `AUDITED_STATES`): der Wechsel nach PROPOSED, nach
  WAITING_APPROVAL, jeder Wechsel in einen Pflichtzustand (ab der Freigabe) und jeder Wechsel in
  einen Endzustand – je Übergang genau ein Eintrag. **Nicht** ins Audit gehen DETECTED, ANALYZED
  und PREFLIGHT: sie stehen nur im eigenen Verlauf des Datensatzes (`history`), aus dem die
  Routen `actions/{id}`, die Entitäten und später das Dashboard lesen. Ein Vorfall in Observe
  kostet damit **höchstens zwei Einträge** (Vorschlag und das eine Ende, etwa CANCELLED mit
  `incident_cleared` oder `incident_gone`; Test
  `test_an_observe_incident_writes_at_most_two_audit_entries`). Vorher waren es vier, und jeder
  Audit-Eintrag erzeugt beim Core zusätzlich ein `openwrt_router_core_event` und eine
  Logbuch-Zeile.
- **Wann:** das Journal vergleicht nach jedem Vorfall, jedem Takt, dem Start und jedem
  hinzugekommenen Router die Länge des Verlaufs jedes Datensatzes mit der zuletzt gesehenen und
  behandelt jeden neuen Verlaufseintrag einmal. Ein Takt ohne Übergang und eine Entscheidung, die
  nichts ändert, schreiben nichts. Beim Start gelten die gespeicherten Längen als gesehen; nur den Eintrag, den die
  Neustartregel einem unterbrochenen Datensatz anhängt, schreibt es (`LoadResult.recovered`).
  Neue Einträge werden nach (Zeit, Kennung, Stelle) geordnet geschrieben.
- **Typ** `self_healing.action_<zustand>` (ein Typ je Zustand, 17), Quelle und Modul
  `self_healing`, Akteur `Actor.for_module("self_healing")` (die Akteursart des Übergangs steht
  in den Daten), `correlation_id` die Kennung des Datensatzes, `incident_ref` die Vorfall-Kennung,
  wenn der Core sie als Kennung annimmt.
- **Daten**, genau diese 12 Schlüssel: `action_id`, `action_type`, `actor`, `at` (Zeit des
  Übergangs), `delayed`, `from_state`, `incident_id`, `incident_type`, `outcome`, `reason`,
  `risk_class`, `to_state`. Nur Codes, Kennungen und Zahlen; die Maskierung des Core lässt sie
  stehen (Test). Die Zeit des Audit-Eintrags ist die Zeit des Schreibens (der Core nimmt keine
  andere); die Zeit des Übergangs steht in `at`.
- **Schwere und Ergebnis** je Zustand fest (`AUDIT_LEVEL`): `info` bis APPROVED/RESOLVED,
  `warning` für FAILED, ROLLBACK_PENDING, ROLLING_BACK, ROLLED_BACK, ESCALATED, `critical` für
  MANUAL_RECOVERY_REQUIRED. **Pflichttypen** (nie dedupliziert) sind alle Zustände ab der
  Freigabe (11 Typen); **sicherheitsrelevant** sind EXECUTING und ROLLING_BACK.
- **Präfix:** `self_healing.` wird beim Binden der Engine an den Core registriert
  (`register_event_prefix`, `register_audit_mandatory_types`), beim Stoppen wieder abgemeldet; die
  Einträge bleiben im Audit. **Abstimmung mit Paket K2** (`heal_guard.py`, PR #85, parallel
  gebaut): K2 registriert für **denselben** Modulnamen `self_healing` das engere Präfix
  `self_healing.manual.` und schreibt `self_healing.manual.action` (Drücken eines vorhandenen
  Knopfs oder Schalters). Die Typen von K1 liegen alle unter `self_healing.` außerhalb von
  `.manual.` (Test). Beide Präfixe bestehen nebeneinander, in jeder Reihenfolge; der Entferner des
  einen nimmt dem anderen nichts weg; beide zählen als ein Modul (ein Anteil). Test mit dem echten
  Core: `test_k2_manual_actions_share_the_module_and_coexist`.
- **Ohne Core** (noch nicht da, Präfix abgelehnt) warten Einträge in einer begrenzten Schlange
  (100, die ältesten fallen zuerst, gezählt) und werden beim Binden geschrieben; dann ist
  `delayed` wahr, wenn mehr als 5 s seit dem Übergang vergangen sind. Jeder Fehler wird gezählt
  (`stats()["journal"]`, Diagnose) und nur mit seinem Typ geloggt; nichts wirft in die Engine.
- **Anteil am Kontingent:** Self-Healing ist das siebte Modul im allgemeinen Ring (neben
  config_manager, net_diagnostics, security_center, time_machine, traffic_analytics, wifi_rf).
  Mit 100 je Modul und 400 für den Core hätten die garantierten Anteile 1100 von 1000 Einträgen
  ergeben. **Seit K1:** `AUDIT_MAX_EVENTS` = 1100 und `AUDIT_SHARED_MODULES` = 7
  (`core_models.py`); `AUDIT_MODULE_SHARE` (100) und `AUDIT_CORE_SHARE` (400) bleiben. Kein
  Eigentümer verliert garantierte Einträge; der Ring hält 100 Einträge mehr. Der Sicherheitsring
  ist unverändert (Core 500, je Modul 100, alle Module zusammen 500). Tests:
  `test_the_ring_fits_seven_module_shares_and_the_core` (Konstanten wörtlich) und
  `test_every_owner_keeps_its_full_share_with_self_healing` (alle sieben Module und der Core
  genau an ihrem Anteil füllen den Ring ohne Verdrängung; weitere Einträge von Self-Healing
  kosten nur seine eigenen ältesten).
- **K2s manuelle Einträge** (`self_healing.manual.action`, echte Schreibzugriffe am Router)
  teilen sich den Anteil des Moduls `self_healing` im allgemeinen Ring. Damit Observe-Einträge
  sie nicht verdrängen, schreibt K2 sie sicherheitsrelevant (Sicherheitsring, Entscheidung des
  Koordinators; K2s Code ändert K1 nicht). Test
  `test_a_flood_keeps_every_share_and_the_security_relevant_manual_entry`: ein solcher Eintrag,
  dann 5000 Einträge von K1 auf vollem Ring – der manuelle Eintrag, die 400 des Core und die 100
  jedes anderen Moduls bleiben. **Grenze:** ab dem Schreib-Release schreibt auch K1
  sicherheitsrelevante Einträge (EXECUTING, ROLLING_BACK) unter demselben Modul; sie teilen sich
  dann im Sicherheitsring dessen Quote von 100 mit K2 (K1-7: entschieden und mit C2-F umgesetzt, seitdem haben
  die Drücke einen eigenen Modulnamen). Seit dem Merge von K2 läuft der Druck in diesem Test
  über K2s echten Weg (`heal_guard.async_manual_action`), die Flut über echte Einträge des
  Journals (`self_healing.action_proposed`, `…_cancelled`).

### 12.2 Time Machine

**Wahrheit oder unbekannt:** Die Time Machine zeigt die Audit-Einträge von Self-Healing über ihre
vorhandene Quelle `core_audit` als Marken der Art `audit_event` (nur für Administratoren), mit dem
Titel `core_audit.<typ>` und der Zeit des Audit-Eintrags. Das gilt für die Übergänge der
Datensätze (`self_healing.action_<zustand>`, K1) **und** für das Drücken vorhandener Knöpfe und
Schalter (`self_healing.manual.action`, K2); `tm_sources._MODULE_KINDS` nennt das Präfix
`self_healing.` ausdrücklich mit der Art `audit_event` (der Test nimmt den Typ wörtlich,
`heal_guard.py` wird nicht importiert). Keine
erfundenen Zeiten, keine eigenen Ereignisse; ein Test mit dem echten Core belegt die Marken.
`tm_sources.py` bekommt nur diese Zeile: eine eigene Quelle oder Art `remediation_event` braucht Texte und
Tabellen im Frontend (die Tests `test_tm_panel_texts_v1500` und `test_tm_modules_v1520` binden
beides aneinander), also Paket J (QUESTION K1-1). „Vorher/nachher“ aus den eigenen Messungen
gibt es erst mit Paket H.

### 12.3 Security-Veto (`HealEngine.open_security_findings`)

Die Zahl offener Erkennungen ist ein **Fakt der Engine** (`DecisionContext.open_security_findings`)
und geht in `RiskContext` vor jedem Wert einer Faktenquelle; eine Faktenquelle kann Erkennungen
weder verstecken noch erfinden.

- Gezählt werden Erkennungen mit Status `open` oder `confirmed`, jede Schwere, am Router **und
  alle ohne Router** (Flotte); dieselbe Zählung wie `heal_preflight`, nie lockerer.
  **K1-6:** der Eigentümer hat die Wahl der Wartungssitzung überlassen; sie hat entschieden:
  seit C2-F sperrt das Veto Schreiben erst ab Schwere `warning` (eine nur informative
  Erkennung sperrt dann nicht mehr); bis dahin sperrt jede Erkennung jeder Schwere, wie gebaut.
- Mehr als 0 → **Not Safe**; der Datensatz bleibt eine Empfehlung (RECOMMENDED, READ_ONLY).
- **Security Center aus**, nicht geladen, nicht bereit, keine lesbare Liste, eine unlesbare
  Erkennung, ein Fehler beim Import oder Lesen → **unbekannt** (`None`, nie 0). Unbekannt zählt
  als hohes Risiko und sperrt damit jedes Schreiben; ein Modul, das aus ist, sagt nicht „nichts
  gefunden“.
- Nur aus dem Speicher des Security Centers, kein Router-Aufruf, wirft nie.

## 13. Dashboard „Self-Healing Center“

Geplant: Tab `selfhealing` mit Übersicht (Modus je Router, laufende Aktionen, offene
Freigaben, Schutzschalter, Flotten-Pause und dauerhaft die Zeile „Automatischer Rollback: auf
dieser Plattform nicht verfügbar“), Warteschlange, Aktionsdetail (Analyse, Plan, Prüfliste,
Sicherungsverweis oder „nicht nötig: keine Konfigurationsänderung“, Risiko, Verlauf, vorher und
nachher, Rollback-Aussage), Freigabe-Ablauf (Knöpfe nur für verfügbare Aktionen) und Verlauf.
Andere Benutzer sehen eine maskierte Kurzfassung ohne Knöpfe.

**Stand heute (Paket J):** der Tab „Self-Healing“ unter Enterprise (Reihenfolge 35, nach
Netzwerkdiagnose, vor WiFi Intelligence), **nur lesend**. Er ruft ausschließlich die fünf
GET-Routen aus Abschnitt 11 auf und hat keinen Knopf, der etwas ändert (kein Freigeben,
Ausführen, Aufheben, Pausieren, kein Moduswechsel); Freigabe-Ablauf und Warteschlange mit
Knöpfen kommen erst mit einem Schreibweg. Code in
`frontend/topology/src/enterprise/selfhealing/`, `_PANEL_VERSION` `20261130-selfhealing2` (Nacharbeiten aus dem zweiten Review von PR #84 und
PR #86; vorher `20261127-selfhealing1`).

Von oben nach unten:

- **Hinweis, immer oben** (auch beim Laden, bei Fehlern und ausgeschaltet): „Nur beobachten –
  diese Version ändert nie etwas an einem Router.“ Meldet der Server je etwas anderes als
  `observe_only` und `write_path: false`, steht das darunter.
- **Übersicht:** Kacheln aus `counts.by_state` (offen, laufend, wartende Freigaben, erfolgreich,
  fehlgeschlagen, ohne Aktion abgeschlossen), letzte Aktivität, Zahl der Datensätze und Router,
  wartende Vorfälle, die Zeile zum automatischen Rollback. Die Kachel „Blockierte riskante
  Aktionen“ steht auf „unbekannt“ mit Grund: keine Route liefert diese Zahl.
- **Router und Modus:** Flotten-Pause und Flotten-Hold mit Grund und Restzeit; je Router
  eingestellter und geltender Modus (mit dem Grund, den der Server erkennen lässt), Hold mit
  Grund und Ende, geladen, offene Datensätze. Router heißen wie in den anderen Tabs „Router
  xxxxxx“ (die Routen senden nur `rtr_`-Kennungen).
- **Datensätze:** alle Datensätze (höchstens 200, neueste zuerst; Hinweis, wenn es mehr gibt),
  Filter Alle/Offen/Abgeschlossen und Router im Browser. Je Zeile Zeit, Zustand, Vorfallart,
  Router, Ursache, Entscheidung, Aktion und Risikoklasse.
- **Ein Datensatz** (aufgeklappt unter seiner Zeile, lädt `actions/{id}` und
  `plans?action_id=`): Vorfall und Ursache, Entscheidung mit Beiträgen zur Konfidenz,
  Erklärung der Richtlinie (Ergebnis, Gründe, Risiko, Auswirkung, Wiederherstellung, Erlaubnis
  des Gates, unbekannte Fakten), der Kandidat mit dem Etikett **„Kandidat – nicht ausgeführt“**
  (oder der Satz, dass der Server keinen nennt – im Live-Betrieb von 1.53.0 der Normalfall),
  „Was würde blockieren“ (Blocker des Plans und gespeicherte Vorabprüfungen), Zähler
  (Wiederöffnungen, Ausführungsversuche, frühere Versuche laut Richtlinie, Schritte im
  Verlauf), der Verlauf und die übrigen Felder (Freigabe, Sicherung, Rollback, Nachprüfung,
  Bauteile).
- **Einstellungen (nur Anzeige):** Schalter, Modul im Speicher, Grenzen und Aufbewahrung.

Regeln: Was der Server nicht oder nicht als Code sendet, steht als „unbekannt“ (nie 0, „nein“
oder grün). Ein fehlgeschlagener Abruf zeigt einen Fehler mit „Erneut versuchen“. Scheitert ein
späteres Aktualisieren, bleibt die frühere Antwort sichtbar, aber gestrichelt gerahmt und mit
„Veraltet – Aktualisieren fehlgeschlagen (Grund). Die Werte unten sind vom <Stand> and can
be outdated.” – per part (overview of routers, list, settings, open data set).
“Nothing observed yet” is its own friendly state, but only for `total: 0` and
empty list.

Never a calm state from a broken, incomplete or old answer:

- A 2xx response without JSON or in incorrect form (overview without `status`/`counts`, `actions`
  or `plans` not a list, `settings` not an object, a record without a valid `action_id` or
  with a foreign identifier) is an error `invalid_body` (“The answer... was not readable”), none
  empty answer.
- The tab counts lines in the list without a valid identifier (“n data records cannot be read”); fits
  `total` is not one of the lines supplied or is missing, it says so.
- If a key is completely missing (router lock, playbook, backup, verification, scheduled
  modification, components), it says “unknown”; “none” only if the server explicitly `null`
  or sends an empty list.
- If `plans` does not provide a plan for the data set, it says “no plan in the answer” (not
  “not a candidate”); “No candidate” only if a plan with an explanation does not name one.
- An unknown `status` of the overview and unknown states in `counts.by_state` are raw
  with their number there. The tab counts a number in `counts.by_state` that is not an integer starting from 0
  (“n number(s) unreadable due to condition”); “(all others: 0)” and “in no state
  Data set” only if all 17 states have been read, otherwise “unknown: …” with the states
  without a readable number. If an administrator is missing the router list, that's exactly what it says (not just
  for administrators”).
- Counter of the overview, open data records per router and `total` of the list: a negative number
  is unreadable (“unknown”). If `routers_held` is missing, it says “barred from: unknown”.
  The tab counts router lines without a valid identifier as unreadable data records (“n router line(s)
  “not readable”).
- If `cause`/`cause_code` is missing, the cause is “unknown”; “no cause reported” only
  `null`. If `blockers` is missing, it says “unknown – not in the answer”; “The server says nothing,
  that blocks.” only with `null` or empty list; unreadable blockers are counted.
- Record and plan errors apply only to the record to which they came; a
  Another opened data record shows “being loaded”, never the error of the previous one.
- If an update fails after a “switched off” response, the box remains
  “turned off” visible but marked as “Deprecated”; the reason is there once.
- If the policy is missing the information `open_security_findings` (Package K1: the Security Center is
  off, not ready or its detections are unreadable), says a line under the risk,
  that there is no response from the Security Center and the candidate will therefore not be evaluated
  can, and that a new network diagnosis does not change anything. He claims that it's over
  Don't tab; It does not display `next_step` of the policy.
- Every mode except Observe has the addition “Nothing will happen in this version
  executed.”; a block with the reason “outcome of an action unknown” or “escalated”.
  Sentence that this version has not performed any action and the lock from the saved
  Condition comes from.

Retrieval: one load at a time with a `AbortController` (`shLoader.ts`); one call all
60 s does not start while one is running; “Update” or a new record breaks the
running, quitting the tab stops and no longer reports anything. Every request ends after
30 s (`timeout`) – no other tab has a time limit, 30 s is your own decision. Module from (`module_disabled`), 503 `not_running` and 404 without
Route show the box “switched off” with the way to the switch. Non-administrators see
only the overview of the numbers (the tab does not request a different route for you); 403 means “Only for
Administrators”. All reasons come from **a** table in the frontend (`shTexts.ts`, copy
from `heal_policy.REASON_TEXT_DE` plus blocker, history, hold and pause reasons; a test
compares them with the Python sources); an unknown code is shown raw. The lyrics
The tab does not use `texts_de` of the server. Retrieved when opened, with “Update” and afterwards
at most every 60 s, only as long as the page is visible; another tab is not mounted
and doesn't ask anything. The panel is just dark; there is no bright design.

**Known gaps of the reading routes** (the tab shows them as “unknown” or not at all;
planned for a later package): display names of routers, number of blocked risky ones
Actions, attempts per router in 24 hours, remaining cooldown time, a history with your own
Filter across all records. The route provides the block `escalation` of the overview (package I).
yes, the tab doesn't show it in 1.53.0 (shown since C2-G, section 10.4).

Read-only is four-fold checked: every request is GET without body; every clickable element
all rendered states are on a fixed list (refresh, retry,
Show/close details, the three filters and the router selection); any DOM event handler
in the sources of the tab is located on a button, a filter chip or the router selection (the
rendered page does not reveal a handler at `span`, `li` or `div`; `shApi.test.mjs`); the modules used
(`wifiLogic.ts`, `utils/format.ts`, `registry.ts`) do not name a writing method or one
network call; The built bundle contains exactly as many `"POST"`/`"PUT"`/`"DELETE"`/`"PATCH"` as
on `main` in front of the tab (12/0/0/0), plus two `"GET"` of the tab (`shBundle.test.mjs`).

The example answers of the frontend tests (`shFixture.json`) are generated and checked
`tests/test_sh_panel_fixture_v1530.py` from the real routes against a test engine
(`SH_WRITE_FIXTURE=1` recreates it). The confidence of a data set is its
decision; the statement in `plans` evaluated with the facts as of now and can be relied upon
differ - the tab labels both as follows.

## 14. Threat Model

| Threat | Countermeasure | As of today |
|---|---|---|
| Non-administrator or automation triggers a write | Guard, write routes for administrators only, no services, read entities only | **partially**: since K1 only sensors and one binary sensor, no button, no switch, no service (static test); writing routes only for administrators with a login session, blocked by the bar (C2, section 18.3) |
| Release repeated, executed twice | one-time write permission, idempotence, checksum | **partial**: the model only allows EXECUTING once; If the idempotency, action, incident or component identifier is the same, the memory returns the existing action, rejects an idempotence identifier without a record, and the inputs to this check are frozen |
| State changes between release and execution | `binding_hash` with fingerprint, final pre-check | Function `binding_hash()` available; Binding and fingerprint are immutable after planning |
| Engine repairs its own side effects | Marking your own actions, circuit breakers, attempts, pause, one action at a time | **partial**: memory respects cooldown, attempts, and open circuit breakers when executing; the logic that opens circuit breakers and pauses the fleet is built (`heal_policy.record_outcome`, package D) but not yet called (outputs with I); since package X rejects the permanent step in the fleet break |
| Automatic intervention only due to proximity | `temporal_only` must explicitly be `False`, otherwise Insufficient Evidence | **built** in the policy (Section 9.3) |
| Risk 3 allowed via a general switch or an allowlist | Risk 3 never allowed; Allowlist only up to risk 1; the gate checks the catalog and parameters itself and makes the decision itself | **built** in the policy (Section 10.1) |
| Falsified or changed decision (own constructor, `dataclasses.replace`, parameters other than checked, inputs subsequently changed with `object.__setattr__`) | `gate()` just takes the `DecisionInput`, rechecks it with `replace` and calls `decide()` itself; the action comes from his own decision; a `ValidatedAction` only exists for the catalog entry itself, with the parameters checked again; Parameters are read once and frozen | **built** (Review PR #77 and Package X, Sections 7 and 10.1) |
| Fact source (E/F) provides incorrect types or lies about engine facts | Type exactly `HealFacts`, checked again, otherwise “nothing known” (counted); Engine facts always apply, even unknown ones; deep copy of the context (also hold and allowlist), checking of record, holds and settings after the decision (`decision_tampered`); your candidate only in the declaration, with the parameters checked by the catalog; nothing beats PROPOSED | **built** (Package X and both reviews of PR #81, Section 2.1) |
| Fake reports drive up counters or computing time | Message trigger only; Repeat of a recorded opening not counted; waiting incidents without a new data record per cycle, limited watch list | **built** (Package X, Section 2.1) |
| Unknown context read as harmless | every unknown field counts as HIGH and not rated; unknown course of the attempts blocks writing; Switches of the gate (`held`, `fleet_paused`, `module_enabled`) must be real truth values ​​| **built** (Sections 9 and 10.1) |
| Trial limit at the window edge bypassed (two trials just before and two just after the end of a fixed window) | sliding window: at most N trials in each 24 h period; Cooldown never reduced; an open outcome never counts as a success | **built** in Policy and Storage (Section 10.2) |
| Result unknown, next action makes it worse | Hold until approved by an administrator | **built** in memory (Section 5.1) |
| Wall clock jumps (NTP, RTC, hand) | Safety clock: monotonous time during the run, maximum mark of the wall clock over starts, if in doubt wait longer | **built** (Section 5.2); a start can gain a maximum of 900 s |
| Forced disruptions (DNS intentionally broken) | maximum 2 attempts in 24 hours, rule “cause outside” | **partial**: the policy blocks a service restart at `cause_outside_router` (safe outside: Not Safe, unknown: Insufficient Evidence); Package F populates the fact from the evidence data (Section 8.4, A) and, if True, never suggests a restart; it is not called yet |
| Injected parameters | closed catalog, checked parameters, never SSH for write access | **partial**: the model only accepts short words, numbers and truth values ​​and rejects secret key names and key-like values; the catalog (package D) only takes exact `str` from closed sets, no subclasses, no additional keys, and never repeats rejected values; never families (client, firewall, VLAN, management, routing, firmware, `network`, `wpad`, UCI, Shell) are not in the catalog. No writing path available |
| HA restarts in the middle of an action | Write before acting, “unknown”, never repeat | **built**: readback, restart rule, tests 22 |
| Router lost in the middle of the action | `inconclusive` → VERIFYING → MANUAL_RECOVERY_REQUIRED, no repeat | transitions available; since package H is a lost administrative route in the exam `new_fault` (escalate), a `inconclusive` is never credited (Section 7.3) |
| Success reported without proof (missing, outdated or unknown data after the action; incident “solved” only because silent or without data; glitch that went away on its own attributed to the action; router restarted during the action) | Unknown is never success, every measured deterioration wins, `resolved` only with measured solution after start and seen effect, assignment only with `ok`; waiting times on the security clock; Attachment to action and snapshots | **built** as logic (package H, section 7.3); not yet called; a consistent forgery of all fields is not detected |
| Bypassing using existing buttons and switches | Note lock, audit | **built** (Package K2, Section 10.3): rejected as long as a running action of the engine holds the lock (one interrupted after a restart does not); otherwise block for the duration of printing and an audit entry; admin-only remains open (Q4 c) |
| Secrets or addresses in logs, audit, storage | only identifiers, counters, codes | **built** for memory, audit and bus events (fixed key lists, test with masking the core, test without address, title or secret in the payload) |
| Flood of bus events drives automation | a maximum of 30 events in 60 s, only your own transitions, never an external event further | **built** (K1, Section 11.2) |
| Security Center off or not ready is considered “no detection” | Fact of the engine, unknown instead of 0, unknown blocks every write, fleet detections count for every router | **built** (K1, Section 12.3) |
| Shut down module leaves entities | Remove from entity register on power off, nothing on startup with switch off | **built** (K1, Section 11.1) |
| Memory tampered with or lost | atomic write, private file; Loss → Observe, 24 h fleet break and 24 h hold of the fleet; broken data set → 24 hour hold of his router, without end if it still shows an execution; Holds from completed data sets are reset each time they are loaded | **built** |

## 15. Work packages and releases

| Package | Content | Stand |
|---|---|---|
| **B** | State machine, data model, memory, restart rule, limits | **built** (PR #75) |
| **C1** | Engine framework, module switches, wiring, reading routes, listeners | **built** (PR #78; Observe only, sections 2.1 and 11) |
| **D** | Catalog (`heal_catalog.py`) and Policy (`heal_policy.py`): Risk by Context, Confidence Score, Five Outcomes, Modes, Allowlist, Cooldown, Circuit Breaker, Fleet Pause - Pure Logic | **built** (PR #77) |
| **E** | Pre-checks (`heal_preflight.py`, Section 7.1): thirteen checks, fingerprint, binding to router/action/parameter and security time, collector only from memory, facts for `RiskContext`/`IncidentFacts`; not connected (adapter package: engine and fact source; C2: final pre-check before running) | **built** (PR #80) |
| **F** | Playbooks A-G as data (`heal_playbooks.py`): register, matcher, analysis per playbook, never rules, German texts; **fills `IncidentFacts.cause_outside_router`** (True/False/None per Playbook, Section 8.4; Playbook A: no DNS restart if the cause is clearly outside the router). Pure logic; the engine does not call it yet (connection via the fact source `HealFactsProvider`, Section 2.1), the evidence data fills the connection | **built** (PR #79) |
| **X** | Policy in the engine: `PolicyDecider` over `gate`, facts of the engine, seam `HealFactsProvider` for E/F, mode of the policy in the engine, routes and diagnostics, brackets only for writing, explanation in `plans`; Fleet break in permanent step; Review points a–k | **built** (PR #81) |
| **G** | Connection Configuration Manager (`heal_config_link.py`, Section 7.2): Version index and comparison of saved versions → facts for Playbook F (backup reference, drift plan) and preliminary checks; no test run (it talks to the router), no wiring into the engine | **built** (PR #82) |
| **H** | Post-repair check (`heal_verify.py`, Section 7.3): the five classes from two snapshots, criteria per action, ten guards (clients also per radio interface), "resolved by itself", age of each fact, 300 s hold time of the solution, early loss of management path and WAN, target state after `verdict_key` (`planned_end`), waiting time 600 s and Maximum waiting time 3600 s on the security clock, binding, collector only from memory. Pure logic, not connected: **I/C2 must** have the snapshot before, `attribution`, `final`, `escalate`, `credited_to_action`, `verdict_key`, `binding` and the safety times Save `started_at`/`judged_at` (the model has no fields for this), enter the safety time of the end of the call and call the check in VERIFYING (process in 7.3) | **built** (PR #83) |
| **I** | Escalation, circuit breaker, fleet pause, rollback states (model only); The decisions for this are provided by package D (`record_outcome`, `outcome_event_for`), I have to call them after each output and save the result; **the circuit breaker must open at ROLLED_BACK** - the ROLLED_BACK → ESCALATED edge of the design no longer exists (section 4), so it cannot be crossed; **the circuit breaker must also open if an output is unknown** (`outcome_unknown`, `outcome_escalated`, `stuck_released`): if an administrator releases the hold today (`release_hold`), the same action can run again as soon as its cooldown time has passed (Review 2, proven in the reviewer's test). **Implemented** in `heal_escalation.py` (Section 10.4): the switch is derived from the records (stricter than stored), so it opens on ROLLED_BACK and any unknown output without memory change; is only saved with C2 (`apply_outcome`) | **built** (PR #91) |
| **J** | “Self-Healing” tab in the panel (section 13): read only, only the five GET routes, no button that changes anything; Release process with C2-G (Section 18) | **built** (PR #84; C2-G PR #138) |
| **K2** | existing buttons and switches observe the router lock and write an audit (`heal_guard.py`, Section 10.3) | **built** (PR #85); K1 is tailored to this (Section 12.1) |
| **K1** | Entities, event, audit prefix and mandatory types, Time Machine over the audit, security veto, unique_id snapshot (Sections 11.1, 11.2, 12) | **built** (PR #86) |
| **J, rework** | Tab “Self-Healing”: Reworking from the second review of PR #84 and PR #86 (unknown instead of complete, handler only on buttons, chips and selection, errors only in your own data set), new bundle, `_PANEL_VERSION` `20261130-selfhealing2` (Section 13) | **built** (PR #87) |
| **L1** | Security review before 1.53.0: honest option text, known limits, README section, version list without list in pre-check, read limit 10 MB of memory | **built** (PR #89) |
| **L2** | Overall test and release 1.53.0: full test runs, runtime sample, upgrade path, documentation, render test for the plan error of another data set, version, CHANGELOG | **built** (release PR 1.53.0) |
| C2 | Write path (`restart_service_typed`, Executor, Release routes, Execute with idempotency) | **built** (C2-A to C2-H), locked by the bolt (Section 18) |
| Tab, Escalation | Show block `escalation` of the overview in the tab (section 10.4) | **built** (C2-G) |

**Edit from Review PR #77, done with package X:** the permanent storage step after
EXECUTING (`heal_store._attempt_refusal`) now checks Hold, Circuit Breaker, **Fleet Pause**,
Cooldown and attempts, in order of `loop_verdict`; the memory is thus never
looser than the guideline.

Owner's decisions:

- **1.53.0 is Observe only**: no router write path, no ACL change, no additional
  Router call. The first writing action is built with package C2 and remains blocked by the lock until the user releases it (Section 18.4).
- After the update, the module is **on for every router, in Observe mode**.
- Merging will only take place after an independent review.

**DECIDED (Master, Review 2) for the package that includes the existing buttons and switches
wired:** on a **locked** router (Hold, Section 5.1) they remain permitted - the
Administrator then restores manually – and writes an audit entry. Rejected
They will only be activated as long as an action by the engine holds the router lock (`try_external_lock`
then gives `None`). The memory already implements it like this today: `try_external_lock` doesn't check any
Hold.

## 16. Owner's decisions and open questions

| # | Question | Stand |
|---|---|---|
| Q1 | Writing path in phase 7? | **decided:** 1.53.0 Observe only; the writing path (C2) has been built and will only be opened after acceptance via the panel and approval by the user (Section 18.4) |
| Q2 | Default after update | **decided:** on, every router in Observe; Auto-Heal never preset, allowlist empty |
| Q3 | Router rights for `rc init` | open (draft recommendation: document root login, later a separate rpcd user) |
| Q4 | existing buttons and switches | **decided (b), built with K2:** “Lock and Audit” (Section 10.3); whether they will only be for administrators (c) is an open question
| Q5 | Radio restart | **open, provisionally strict** (default from package D order, owner has not yet responded): modeled and blocked; only `service.restart` (dnsmasq, odhcpd, risk 2, with release only) is intended for the first write release |
| Q6 | Router reboot as an action | **open, temporarily strict** (default from the order for package D, the owner has not yet responded): modeled and blocked, as well as restore and interface on/off; the existing button remains |
| Q7 | What Auto-Heal may contain | **open, temporarily strict** (default from the order for package D, the owner has not yet responded): only risk ≤ 1; Risk 3 does not allow a general switch; unrated risk counts as HIGH |
| Q8 | Watchdog on the router | open (draft: none) |
| Q9 | Step `secured_restore` of Playbook F calls `deferred_to` “G”, but package G does not bring an executor | open (Recommendation: rename in a later package with a new playbook version, for example to the package of a recovery executor; unchanged until then, the plan never runs anyway) |
| K1-1 | Own Time Machine source or type `remediation_event` | open (recommendation: with package J, because frontend texts and tables are necessary; until then via `core_audit`) |
| K1-2 | Portion of a seventh module in the general ring | **decided (coordinator):** Ring to 1100, seven shares of 100, core 400; no share smaller (Section 12.1) |
| K1-3 | Audit prefix: `self_healing.` or `rem_` | **decided (coordinator):** Module name `self_healing`, prefix `self_healing.`; `rem_` is just the identifier of the records and nowhere an audit prefix; `self_healing.manual.` belongs to K2 |
| K1-4 | Include `self_healing` in `core_models.MODULE_EVENT_PREFIXES` | **done (C2-H):** `self_healing` → `self_healing.` is in `core_models.MODULE_EVENT_PREFIXES`; The pressures have been running since C2-F under `self_healing_manual.`, old entries with `self_healing.manual.` remain assigned in the Time Machine |
| K1-5 | Save counters `evicted_terminal` so that the 30-day counters detect displacement after a reboot (Review PR #86, P3-7) | open, **deliberately moved** (the memory is not allowed to change in K1; recommendation: in the next package that is allowed to change `heal_store.py`) |
| K1-6 | Security veto: does an open detection **of any severity** block every letter, even a purely informative one? | **decided, implemented with C2-F** (the owner left the choice to the maintenance session, she voted): the veto blocks letter Severity `warning`; Until then, any detection will lock as built (in 1.53.0 it doesn't lock anything because nothing writes). Just text, no code in K1 |
| K1-7 | Security-relevant entries from K1 (EXECUTING, ROLLING_BACK) and K2's manual entries share the quota of 100 of the module `self_healing` | in the security ring **decided (owner), implemented with C2-F:** the manual pressures get their own module name in the audit (own quota of 100 in the safety ring and own share in the general ring); until then as built. Just text, no code in K1. Displacement by frequent presses already in 1.53.0 and what the own module name should then separate: Section 10.3 (Package L1) |
| I-1 | Should a circuit breaker become half-open on its own after a period of time (recovery over time)? | open, **tentatively strict** (Package I): no - Section 10.2 says "closes only by an administrator"; Half open is only available as a sample after its confirmation (Section 10.4). Recommendation: leave it like that |
| I-2 | Who stores loop protection after an exit? | **decided (Review PR #91, P2-1):** C2 saves `heal_escalation.apply_outcome` in the same persistent step as the final state; In addition, it may check the view before the step after EXECUTING `verdict`. Until then, the view derives |
| I-3 | Do exits from reading actions also count towards the fleet break? | **decided (Package I, strictly against false alarms):** no, only counting failures of writing actions (order: “a false alarm, a reading action never counts”); `record_outcome` itself counts every output except `resolved`; `apply_outcome` only calls it for counting misses and credits |

## 17. Tests and what is not tested

- `tests/test_heal_model_v1530.py`: the entire matrix state × state × actor against the
  Table, exhaustive search and random paths (no second EXECUTING, end states remain),
  Restart rule, history with the transferred times, time jump backwards,
  Round trip of each field, broken records, duplicate and idempotency identifiers, none
  Access data (masking the core), loop protection, settings, lock, maintenance.
- `tests/test_heal_store_v1530.py`: first start, round trip, each of the 17 states through the
  memory, restart during execution (job test 22), loss, newer version,
  broken file and broken parts, duplicates over a reboot (job test 32), limits and
  Repression (never an open action), writing before acting with all types of errors, HAs
  real store on a temporary disk, 40 controlled random runs with restarts (at least
  half actually execute), lock and external write access, no access data in the
  file.
- `tests/test_heal_review_v1530.py`: the reversed one for every point in the review of PR #75
  Attack test (red before correction): Close during readback (FakeDisks and HAs
  real store), delayed writing during persistent step, frozen
  Double fields, one holder per lock, field rules, idempotence after displacement and after
  Process, duplicates per incident and component, holds in case of broken data record, loss and
  unknown exit, security clock, repression only if it helps, administrator's way out,
  key-like names; plus the breadth search of the review using the table with up to three
  reboots.
- `tests/test_heal_review2_v1530.py`: the points of the second review (red before the correction):
  Safety clock (false back and forth, back and forth jumps, cooldown and 24 hour window).
  jumping wall clock, monotonous steps, high mark over restarts), broken section
  `loop` keeps holds endlessly, holds that have been lifted do not come back, broken data record
  Execution in the history locks indefinitely, storage from the security stamp, `add()` only
  for new data sets. In addition, tests for protective mechanisms that were already there, but without testing
  fails if you remove them (each one checked individually by removing them): hold check and
  Trial booking in the permanent step, locking flush and closing, reserving the
  Write number, number check when reading back, idempotency identifiers of open actions,
  `audit_refs` only growing.
- `tests/test_heal_review3_v1530.py`: the points of the third review (red before the correction):
  Runtime does not count twice the next time it is started (model and cooldown in memory), capped
  the high mark, the record remains behind a hold (displacement, size, `prune()`), clean
  Rejection near `TIME_MAX` (execute and load), `release_hold()` without hold changes nothing. To that
  Tests for protective mechanisms without a failing test: maintenance window only for both watches,
  outdated end stamps, data sets without stamps, resetting the monotonic reference time when loading,
  monotonous clock backwards. Each protection was removed individually; the tests then fail.
- `tests/test_heal_catalog_v1530.py` (Package D, 86 tests): the catalog is exactly the list of
  Owner, each entry is consistent (status with reason, rollback type matches the
  Action – never write `read_only`, reboot, restore and service restart only
  manual; the facts are fields of `RiskContext`, in the policy test), `service.restart` is
  the only ready write action, 1.53.0 doesn't do anything that calls a router,
  the catalog is immutable, the table is pure JSON; Checking valid and blocked ones
  Actions, any never family, parameter errors (also shell characters, case sensitivity,
  subclasses of `str`), error messages without the value; a property test is also included
  5 starting values × 2000 random identifiers and parameters (only catalog entries come through).
- `tests/test_heal_policy_v1530.py` (Package D, 141 tests): Risk per role and topology, each
  Context rule single, lack of context, risk never decreases (random); the rules table of the
  value, sum and repeatability; all five results with explanation and German text;
  unauthorized actions, risk 3 via a general switch, fake risk (to
  high and below the catalog); every Not-Safe and Insufficient rule, close in time as
  Property, subsequent incident, diagnosis off, limits of `PolicyLimits`; Observe, release,
  Auto-Heal, Hold, Pause, Maintenance, Module off, `effective_mode`, `gate_for_router`;
  Allowlist checking and rechecking of saved entries; waiting time, cooldown time,
  Trials and windows **against `heal_store._attempt_refusal` and `_next_attempts`**;
  Circuit breaker per output, threshold for `rejected`, `outcome_event_for` against
  `hold_reason_for`, interrupted → `unknown`; Fleet break and window, longer break
  remains, the dnsmasq example of the order; circuit breaker tour through `LoopState`;
  only safety clock (wall clock changed, result the same); doubles; Policy never looser than
  `SelfHealingStore.effective_mode`; Purity (via AST: no import of `homeassistant`,
  `api`, `coordinator`, `heal_store`, `aiohttp`, `asyncssh`, `subprocess`, `socket`, `time`,
  `datetime`).
- **Mutation Check Package D:** 32 targeted changes to `heal_catalog.py` and
  `heal_policy.py` (one protection rule removed or relaxed, for example `wpad` allowed,
  Restart ready, no limit on value, risk 3 not rejected, allowlist entries
  not newly tested, `resolved` closes the circuit breaker, wall clock instead of safety clock);
  all 32 cause at least one test to fail.
- `tests/test_heal_review_pr77_v1530.py` (Review PR #77, 108 tests): on every point of the
  Reviews the flipped attack test; Compared to the status before the correction, 94 of them fail
  The rest hold onto protection that was already there, but without testing (such as `fullmatch`, clean
  Rejections during the fleet break). Gate does not make any decision (not even about
  `dataclasses.replace`), re-checking action and parameters, parameters that apply to each
  Reading delivers something different; unknown course; `held`/`fleet_paused`/`module_enabled`
  `None`; fake `ValidatedAction`; Role, topology and impact of service restart;
  sliding window and policy/memory comparison via random sequences; Loading a file
  in Minor 1 format; never reduced cooldown; open exit; uncharged
  service configuration; cause outside; Checking the security identifier with `fullmatch`;
  `is_root=None` alone; clean rejections in the fleet break; threshold 59/60; Confidence
  over 1, negative, NaN, bool; Type testing of `limits`; alternating manual rejections
  successes; `diag.refresh` 5 min each; `dhcp.*`; the documentation names Q5–Q7 provisionally. One for each
  Test for the ten mutations that survived the review and for your own ones first
  survived (clients on the radio, every restart on the management path, `max_risk` of the entry,
  `risk_high_no_recovery`, Auto-Heal never at Requires Approval, type test before every early
  Rejection, waiting time after lowered limit, `resolved` only for your own attempt).
- **Mutation Check Review PR #77:** the reviewer's 32 mutations (4 of them to the new one
  Code adapted because the location has changed) and 44 of your own to the new rules (Gate,
  Catalog binding, None rules, sliding window in policy and memory, cooldown,
  open result, cause outside, unloaded configuration, effect, minimum distance):
  each of the 76 fails at least one test, including the ten that the review
  had survived (M3, M5, M6, M8, M16, M19, M22, M23, M24, M26).

- `tests/test_heal_playbooks_v1530.py` (Package F, first version 130 tests): Order tests 10 (DNS plan:
  Steps, suggestion `service.restart dnsmasq`, through the gate only recommendation or release,
  never executable), 11 (DHCP: only the allocating service, unknown or not allocating
  Service, full area, conflict, cause on client), 12 (radio: recommendation with reason
  “locked”, channel change, interference, single failure), 13 (WAN: provider fault “nothing
  to repair”, five classifications), 14 (form of the drift plan, overlay only with comparison),
  34 (only root prolapses; one root with children results in exactly one finding). Every playbook
  against the catalog and only known preliminary checks; Incident types, causes, areas,
  Families, diagnostic levels against `net_rules`, `net_events`, `config_const`, `diag_model`; each
  Never rule individually (cause outside, no lease and no client action in the catalog, radio
  on uplink – also with a patched catalog that releases the action – uplink/management
  Interface, no reboot anywhere, no automatic recovery, critical
  configuration); Fleet (smallest AP with services intentionally switched off, repeater without
  ability); unknown evidence → `None` and recommendation only; Matcher deterministic and
  at most a playbook, just proximity in time doesn't mean anything; hostile texts (shell characters,
  HTML, nullbyte, subclasses of `str`, 5000 characters) does not reach either suggestion or text;
  3000 random cases through `heal_policy.gate` in all three modes: `executable_now` always False,
  at most “approval required” and only for `service.restart`; Purity per AST (standard only
  library, `heal_catalog`, `heal_policy`, `heal_model`; no HA, no API, no clock).
- **Mutation check package F, first version:** 38 targeted changes to `heal_playbooks.py`
  (a never rule, a matcher rule or a derivative of `cause_outside_router`
  removed or loosened) in one copy; In the first run, five survived (duty off applies
  as disturbed, cause on the client at B, uplink role and unknown dependents at D, value of
  caller instead of constant), a test was added for each. **Correction (Review PR #79):** the
  The earlier statement that “constant instead of caller value” was proven by mutation was true
  not. The **normalization** is occupied: `_member` gives the constant of the closed
  Set back and rejects subclasses of `str` (mutants M23 and M24 fail on
  `test_closed_set_members_are_the_modules_constants_not_the_callers` and
  `test_str_subclasses_are_not_catalog_values`). The second check when building the proposal
  (`_Run.propose` sets the constant, M30) and the cross-check in `assess` (M25) is achieved
  **no test**: every path there already passes the constant. They are hedging in the
  Depth, not a tested property.
- **Review PR #79, second round** (`tests/test_heal_playbooks_v1530.py`, now 320 tests):
  Regression tests from the samples of the review, each failed at level b32a393 (tested
  in a copy with the old module and two ineffective fields `started_at`/`changed_at`,
  69 tests red): Permission list `INSIDE_CAUSES` committed; any known cause except
  The list does not result in False for any playbook and never for a suggestion; lost upstream
  A and B outside; “degraded” and “only WAN above” at A not healthy; `pool_exhausted`
  mentioned, unknown occupancy with “no address”, limit exactly 90%; Drift with WAN failure
  or provider failure, time of change known/unknown/after/same; E never False (all
  combinations), provider failure with address only; only `correlation` or no family
  `temporal_only` False, None and True, plus a subsequently faked flag; smallest AP
  with empty, unknown and set roster; C with management path yes/unknown and
  unnamed funk, each funk fact on its own; D with roller `wan` and unknown; Restart counter
  1 and 2 (`RESTARTS_UNCLEAR`), capability `data.services` unknown/False; none
  Factual texts for unknown facts; The phrase “locked” only applies to a locked catalog
  (Test with patched catalog). The random test now has two generators (3000 cases each):
  the equally distributed one and one close to the proposal, which draws at most three facts hostile
  (named causes with disrupted service, occupancy by 90%, `temporal_only` False at only
  `correlation`, restart counter alone, degraded, WAN up only, capability and drift time
  unknown); For each suggestion, he checks the necessary facts from the input. He found 1807 suggestions against the old module, 201 of which had causes outside of it
  List (P1-2), 42 without measured upstream (P1-2), 15 with full or unknown range
  (P1-1) and 92 with no observed family (P1-5); no violation of the new one (1400
  suggestions). Third addition (coordinator's decision on drift): for **everyone**
  The test checks the findings of both generators to ensure that False is never displayed in addition to an indication to the outside world
  stands. **Correction (third round):** in stand e59f754 the oracle for this was a copy of
  `outside_signal` and couldn't find a missing note. Now it is one
  own, literal list of `Evidence` fields (`OUTSIDE_TROUBLE` in the test: WAN facts,
  upstream router, uplink port, gateway/WAN/Internet stages, upstream resolver;
  plus each playbook `log_hint`, conflict, interference) plus each cause mentioned outside
  the literally written list `INSIDE_OK`. What it proves: no finding
  Random cases says False next to one of these fields. What it **doesn't** prove: that the list
  is complete - it cannot find a field that is missing in both. Named tests: everyone
  common hint in every playbook that can say False (A, B, C, F, G); the gaps of the
  Reviews (upstream router off, uplink port down, WAN without address, WAN line
  below) on Gateway and AP without suggestion; the clean cases of A and B continue to beat
  before; `log_hint`; saved changes in the area of ​​the service; F only with the area of
  cause; `match` equals `assess` over 3000 random cases; Timestamp (infinity, far in
  the future, negative, bool, text) for `changed_at` **and** `started_at`. Against the stand
  e59f754 fails 72 tests (the commits only because new names are missing); `fuzz3.py`
  The reviewer found 15,341 cases of “release required” with an external indication of the new status
  none in the four gap categories (remaining: interference, `dhcp_dns_anomaly` and the
  dnsmasq lines at B, intentionally no references, see 8.3).
- **Green mutation check (second round):** first 58 changes - the reviewer's 35
  (M01–M35, transferred to the new code, M15 separated by dependent and management path)
  and 22 for the new rules (N01-N22: permission list, “degraded”, drift time and
  -Handover, capability, observed family, smallest AP, occupancy, C recommendations,
  D rolls, E never false, restart counter), plus three more after the drift decision
  (N23 `_settle` without hint check, N24 failing upstream no hint, N25 F inherits
  the clues don't; N07 now checks the overlay's hint lock): 61 changes,
  59 fail at least one test. **Third round:** 79 changes, plus the four
  of the reviewer for timestamps (N21a-c, N22) and one for each note (S01-S09), the
  Exception list (S10), the acceptance of the notes by F (S11), the saved change
  (S12, S13), the areas of F (S14-S16) and the transfer in `match` (N07): 77
  fail at least one test, including
  the survivors of the review M09 (90%), M15 (dependent and management path separately), M31
  (provider fault with address only) and M34 (restart threshold). Survive **M25**
  and **M30**: Protection at a depth that no test reaches (see correction above).
- **Third review round (three little things):** `match` names itself when handing over
  “measured” or “just an indication”, the finding has the same reason (test with both cases and
  over 3000 random cases); F subtracts the exceptions of the replaced playbook (test with
  patched, non-empty exception list); the generator close to the suggestion now also pulls
  `WanFact` and `InterfaceFact`, so that the independent oracle A reaches there: take A
  `sig_wan_link_down`, `sig_upstream_router_down` or `sig_uplink_port_down` gone, fails
  the random test (one test each; it doesn't fail with the old generator). After the merge
  of package E, a test compares the pre-check identifiers with `heal_preflight.py`.
  320 tests in the module.

Not checked (package F): who fills `Evidence` and whether the values ​​are correct (connection); that the
Incident types and causes of network intelligence occur on the real fleet as the
Playbooks they expect; the German texts in one interface. The identifiers of the
Pre-checks have been checked against `heal_preflight.py` since the merge of package E: the same
thirteen in the same order, and a real run of `run_preflight` reports exactly them
(Test `test_preflight_ids_match_the_real_module_of_package_e`; no difference found).

Not checked (package D, X): who the remaining facts of `RiskContext` and `IncidentFacts`
fills (about `service_config_unapplied`, `service_dependant_routers`, `cause_outside_router`)
and whether they are correct (topology, security center, preliminary checks – E, F); the exits (I); that the router calls the blocked actions on the fleet
function as the catalog says; the German texts in one interface.

- `tests/test_heal_engine_v1530.py` (C1): Order test 1 (Observe: one data set up to
  PROPOSED, never further, no plan can be carried out, not even with an acting decision-maker and
  confirmed cause; no service, no bus event, no lock), job test 34 (one
  Root of the real network intelligence engine results in exactly one via its bus message
  record, its solution closes it with the engine's time; repetition, child, fleet,
  multiple routers do not add up; temporal proximity alone becomes `insufficient_evidence`),
  zero additional router calls (real api/coordinator from `full_router_kit`), startup and
  Stop with the entries, restart with records on the disk (interrupted execution
  remains untouched; Open Observe data sets are only displayed when Network Intelligence is loaded
  closed), hold and fleet pause, module off (nothing occurs), clock and safety clock,
  Decision interface, diagnostic block without identifiers, option switch.
- `tests/test_heal_views_v1530.py` (C1): Order test 31 (only GET routes in the table and
  in the router, 405 for any other method, 401 without login, 403 for non-administrators
  on all routes except the overview, even with the panel open; Overview then only counters),
  410, 503, body rejected, strict query without echo, filters and pages, history, `plans`
  changes nothing, holds and pauses visible, no secret, no address, no name in the body.
- `tests/test_heal_c1_review_v1530.py` (C1): the points of the review of PR #78 (before the
  Correction red): only `LOADED` entries (option switch, engine, overview), the entry in
  his own setup starts the engine, switch in the lock reread, no engine
  without configuration directory, option flow saves without `heal_engine`, fake
  Reports (`resolved` closes nothing, unknown or never reported incident generates nothing
  and blocks nothing, `remote` ignored, without Network Intelligence nothing), broken
  Messages without warning, `last_activity` for other users on the minute, catch up
  a restart and in time (limited, one data record per opening, no router call). To that
  Tests for protective mechanisms that were already there, but without a failing test (mutations of the
  Reviewers M06, M10, M15, M18, M20, M23, M27, M28): Exception in the receiver, exception in the clock,
  Upper limit of the waiting list, cancellation of the core binding when stopped, only your own planning
  Close records, failed unload.
- `tests/test_heal_preflight_v1530.py` (Package E, 255 tests after the second review of PR #80): Contract test 8 (one
  failed critical check locks; a non-critical one; today everyone is blocking
  writing action), 9 (Router offline: `router_reachable` fails for every action
  Router call, the status of the router is not read from the old poll; outdated,
  Time ahead, without interval: unknown), 26 (second action on the same router, repair
  on a router behind or in front of it via the topology, fleet limit, external lock,
  Memory circuit breaker - with the real memory and the collector), 27 (Maintenance of
  Network intelligence and storage maintenance windows; locks auto-heal, with release only
  displayed). Each of the thirteen exams in `pass`/`fail`/`unknown`/`not_applicable`, so far
  the catalog allows it; Property test “unknown never passes”: for each passed one
  critical examination and every fact she read makes “unknown” to her `unknown` or `fail`
  and judgment `blocked`; an unknown fact never increases the number of exams passed.
  Forgery: no judgment as input, `replace` rechecks, `object.__setattr__` on each
  derived field and on the facts results `tampered`, subclasses and dummies are
  rejected, the action is checked against the catalog, parameters frozen, addresses as
  Fact rejected. Fingerprint stable, changes with every relevant fact (aka →
  unknown), not with age, percentages, clients. Deadline on the real one's safety watch
  Memory: Jumps on the wall clock (one day forward, two days back) don't change anything, real time does.
  Lock hold and fleet pause from real memory; `service.restart` one intentionally
  service switched off (the policy also says Not Safe); Management path at the access point
  with three routers behind it; Backup exists but cannot be restored. Collector: after
  two polls of the real api/coordinator from `full_router_kit` adds collecting (also via
  `collect_preflight_facts` and `preflight_for`) does not add anything to the recorded call list
  and doesn't call a refresh; outdated or failed poll, missing entry, missing
  Core, Network Intelligence, Security Center or Diagnostics result in “unknown” with reason.
  Purity per AST (no `homeassistant`, `api`, `coordinator`, `time`, `datetime`, `socket`,
  `subprocess`, `aiohttp`, `asyncssh` somewhere; Engine, Storage, Core, Network Intelligence,
  Security Center and diagnostics only imported into the collector).
- **Mutation Check Package E:** 97 targeted changes to `heal_preflight.py` in one copy (one blocking rule for each of the thirteen checks removed or relaxed, plus judgment, binding, deadline, anti-counterfeiting, fingerprint, address check and collector); on a green baseline, each causes at least one test to fail. In the first run, one survived (“a writing action does not need a release in Auto-Heal”); `test_a_write_needs_an_approval_also_in_auto_heal` was added for this.
- **Review of PR #80** (tests `test_review_<Befund>_…`): every attack from the reviewer was closed
  your own regression test - release on a data set in any state except
  `approved` (proposed, waiting, all end states, executing...), boundaries and shared
  Default boundaries behind back changed, `executable_now`/`in_release` enforced,
  `safe_at` forward (what is recognized and the limit held), expired release after
  Wall clock reset (facts and real memory), stale poll after reset,
  Maintenance window with `LAN`/`eth0@br`/address form, api without root method, topology run with
  Exception, check status “not checked”, throw all sources, path and restore the
  Service restarts to nothing, N/A never saved as `pass`,
  `service_config_unapplied`, fleet-wide security incidents, fingerprint with
  `lease_routers` and incident (list pinned verbatim). The property check “unknown
  never passes” now reaches every exam except `permissions_present` (which is currently available for none
  writing action can exist; a separate test confirms this).
- **Proof “fails before correction”:** 19 deconstruction mutants in one copy take one each
  Correction of findings 1–11, 13 and 14 back; everyone fails their review tests. The
  20 attacks by the reviewer against the new status: 16 now fail; 4 continue to exist and
  are not a gap in the core (same router case and catalog table are correct behavior;
  `validity()` only reads your own facts, mandatory 2 of C2). **Correction (second review):**
  It was said here that the revival of an expired release was only possible with forged facts
  (Duty 1). That was wrong: the collector also delivers when you restart Home Assistant
  even such facts (example and test in Duty 7, Section 7.1). Duty 7 requires
  therefore, shares do not survive a restart.
- **Post-review mutation check** (green baseline, Python 3.14): the 36 mutants of the
  Reviewers M01-M36 all killed (three patterns adapted to the new code: M19, M25, M33),
  including the nine survivors M10, M20, M21, M22, M23, M29, M31, M32, M33; your own 97
  also all (one pattern adapted: `mgmt: not critical`).
- **Second review of PR #80** (tests `test_review2_…`, `test_known_gap_…`): the clock test
  with the backlog instead of “deferred yes/no” – NTP step of 5 s before the poll via one
  whole day (fresh), the clock once a day ahead (keeps locked up, strictness maintained), locked up
  Reset after poll and after decision (locks), negative backlog
  rejected; the restart case of Duty 7 as a known vulnerability (the test holds today
  Insist, no commitment); shared `Fact` objects as `tampered`; the ones that don’t apply
  Identifiers in `to_dict()`; `router.reboot` to `CONFIG_APPLYING`; Restoration of the
  Service restart fails if router is not reachable. Plus tests for three survivors
  of the new reviewer mutants (N11, N20; N06 is equivalent: a data set without a step after
  `approved` is already rejected by the model for the binding when it is new, a test shows this).
- **Proof and mutation after second review** (green baseline, Python 3.14): 13
  Dismantling mutants (one per code change: old strict rule in poll and release,
  Backlog ignored, boundaries shifted by one, unknown backlog as 0, collector none
  Backlog or no tolerance, negative backlog assumed, recovery again
  `unknown`, `router.reboot` from `CONFIG_APPLYING`) make all their tests fail. The 61st
  Reviewer mutants M01–M36 and N01–N25 (six patterns adapted to the new code: M01, N01,
  N02, N04, N05, N21): 60 killed, N06 equivalent (above). Your own 97: all killed.
- After the entire test run, there must not be any directory `MagicMock` (Hook
  `pytest_sessionfinish` in `tests/conftest.py`, otherwise the run will fail). Since package X(s)
  a red section names the directory, and the last line reads “N passed, 1 stray
  MagicMock directory (run failed)” instead of just “N passed”.
- `tests/test_heal_x_policy_v1530.py`, `tests/test_heal_x_engine_v1530.py`,
  `tests/test_heal_x_misc_v1530.py` (package X): the gate checks subsequently changed ones
  New inputs and reads parameters exactly once (g); Bookings across the border never shorter than
  the old rule, random comparison (h); unknown last run blocks writing (i); the
  three surviving mutations of the review (same copy of a catalog entry,
  `PolicyLimits` subclass without check, window margin under one second) (j); one
  Definition of `ATTEMPT_WINDOW_S` via AST (k); Fleet break in permanent step and
  Comparison with `loop_verdict` via random sequences. Engine with real policy: standard of the
  running engine, filled and unknown facts, facts of the engine suggest the source,
  Circuit breakers and failed attempts from the `LoopState`, cheap source for `service.restart`
  at most Requires Approval, 13 hostile sources and 6 candidates (nothing above PROPOSED),
  Fallback on policy error, hold and pause show Observe (engine, overview,
  Diagnosis), the bracket in both directions, the explanation in `plans` (and about the real one
  Route) without saving, true network intelligence engine end to end, zero additional
  router calls; points a–d of the engine; Hook(s) in a child process; Option text (f).
- **Mutation check package X:** 47 targeted relaxations on `heal_policy.py`,
  `heal_store.py` and `heal_engine.py` (recheck in gate, rejection path, cooldown over
  the border, unknown last run, fleet pause in memory, priority of engine facts,
  Illustration of maintenance, brackets, points a–d, explanation). Ten survived in the first run,
  all behind a second protection (e.g. notepad and preliminary check of the slot in c, Reconcile
  and `_close_stale` in d, a bracket condition that today's catalog never violates); for
  each was given its own test, after which each of the 47 failed at least one test.
- **Review PR #81** (`tests/test_heal_x_engine_v1530.py`, “Review of PR #81” section):
  Fact source and decision maker do not change anything in the memory (state, incident type, cooldown time,
  circuit breaker, even in stored form); a record that occurs during the
  Decision changes, is not applied and restored (`decision_tampered`);
  unusable maintenance responses remain unknown; the record only carries its own
  Decision, the candidate is identified in the declaration; different kind, different
  Router or a 1 s to 3600 s later `first_seen` is a different incident; Unknown
  the engine suggests the factual source; Heavy from Network Intelligence, concurrent
  repair from memory; a reopening gets its own data set; the gate
  gets the module switch and `guards_green=None`; unknown identifiers count per identifier
  once; Limits of the explanation (depth 6, 64 entries, 256 characters) and the watch lists (1000,
  Waiting list 200) as fixed numbers. The reviewer's samples were used as tests.
- **Mutation Check Review PR #81:** 82 mutations on green status (the reviewer's 61,
  transferred in the same way in changed places, E24 replaced by E24b, and 21 new ones). All from
  Review required (E02-E04, E06-E08, E18, E23, E30, E31, E34, E39, E40) fail. From 6
  4 survivors received a test (E35, E41, N19, N21). E36 remains equivalent because it
  Pre-check of the slot returns earlier. P05 was **not** equivalent (second review):
  without checking the refusal, the permit remains `none`, but the reason becomes different
  (`param_missing` instead of `param_unknown` or `param_value_invalid`).
- **Second review PR #81** (`tests/test_heal_x_engine_v1530.py`, section “Second review
  of PR #81", and `tests/test_heal_x_policy_v1530.py`): a factual source that is in hold,
  Allowlist and cause of their context writes, does not change the memory, and the check
  has nothing to put back; a decision maker that reaches the memory differently and a hold
  terminates, deletes or sets, rewrites the allow list or replaces the settings
  not applied, everything is reset and counted; without change nothing becomes new
  built; `ROLLBACK_PENDING` counts as a concurrent repair; the candidate only shows that
  parameters checked by the catalog; the gate states the reason for its own rejection (P05).
  Green mutation testing: 93 mutations (the 84 of the second review, the three
  transferred to the extended examination for examination after the decision, and 9 new ones
  holds, settings and candidate parameters); 90 fail, including N04, N05, N06, P05
  and N13. Three remain equivalent: E36 (as above), N22 (your own facts with playbook:
  `decision_input` does not read the playbook, the proposal does not carry one) and X08 (no
  `schedule()` after reset: the lazy write serializes the memory first
  when writing, and there is no running between writing and resetting in a decision).
- **Third review of PR #81** (Section “Third review of PR #81”): a data set recorded during
  the decision is replaced by another object or removed comes under his
  ID back (also in the saved form) and is decided again in the next cycle;
  a hold without a JSON form or settings of the wrong type counts as a change. Mutations:
  G01-G13 of the reviewer and three for the reset condition; all fail except G07
  (like X08) and G11 (the snapshot after `context_for`: `context_for` writes nothing).
- `tests/test_heal_config_link_v1530.py` (Package G, 129 tests): closed sets verbatim
  (Reasons, values, types of changes against `ChangeKind`, actor against `heal_engine.MODULE`,
  key of the plan, `CONFIG_CHANGE_WINDOW_S = 86400`); Normalization (everything strange becomes
  unknown, never an error); Choice of versions in the time window with deduplication, both
  Window limits to one floating point step, tie (also on the side of the
  base), A→B→A, missing base and change in front of the window; a random test with 8000
  Courses against simulated **real** change times and against one from the rules
  written expectation (each result at least 20 times); “no change seen”.
  checked against the **true** timeline (442 of 1548 such runs have a real change
  in the window, therefore unknown), and no run and no input results in `diff_proven = false`
  (own test over 1500 simulated memories and every kind of comparison); the comparison with real ones
  `ConfigDiff` objects and the real provider of the Configuration Manager; Contract tests 14,
  18, 19 about `assess` and `run_preflight`; Equality of security facts with
  `heal_preflight._backup_facts` on a clean memory and any deviation on one
  strange; a test with the real core: **zero router calls**, only the comparison with
  provider; a test over a corrupted and a deleted artifact: exactly one save
  of the version index and an event `configuration.integrity_failed` (`corrupt` or
  `missing`), nothing left on the second reading. The cases
  of the review of PR #82 (change months ago, hidden previous change, A→B→A and missing
  The basis for the connection, one-sided configuration) are our own tests; they fail on that
  Standing before the review. Green mutation check: first 85 mutations from
  `heal_config_link.py` and the plan in `heal_playbooks.py`, all fail (ten only after
  new tests: address in a code, live reference with backup identifier, reason outside the
  Quantity, latest usable version, subsequently changed comparison, strange
  Range entries, short checksum, closed core, limit in async way, all changed
  areas in the plan; an eleventh, order by time, previously only happened by chance). After that
  Review: 111 mutations (the 85, twelve of them adapted to the new code, and 26 new, each
  one for each changed rule: constant, window length, limit of base, missing base,
  too old change, tie, proven “no change”, A→B→A, change in front of the window,
  Base and end of the comparison, time limits, backup of the plan, end of the window,
  `before` as mandatory, anchor in `ConfigLink` and in async way, one-sided configuration,
  unreadable entries); 106 fail immediately, five only after new tests (latest version
  strictly before the end, twice; Securing the plan in fact; first instead of last change in
  `config_change_24h`; Marking an entire configuration without an option). The test on
  a `str` in `config_change_24h` is equivalent without them (the letters of a `str`
  are not areas) and therefore not a mutation. Second review: the three submissions of
  Reviewers (change not yet saved, A→B→A without saved B, new content exactly as of
  Beginning) are our own tests and fail at the previous level; 115 mutations (four
  adjusted, including the one that makes `no_change_seen` back to `false` - in fact and at
  empty comparison -, and four new ones: reason, display flag, `to_dict`, `missing` in the docstring),
  everyone fails.
- `tests/test_heal_verify_v1530.py` (Package H, 465 tests after the second review of PR #83): Job tests 15 (failed
  Repair: `partial` and `not_resolved`), 16 (successful check), 17 (failed
  exam), 21 (administrative route lost: `new_fault`, even without action) and 23 (restart of the
  Routers during the promotion: `new_fault`; the effect of the planned restart); each of the five
  classes; “fixed itself” for any action without writing and as the only good result
  in 1.53.0; “unknown is never success” for **every** criterion, every action and both sides
  (literal list of which fact feeds which criterion) and for each fact; every guard
  individually worse (also wins against unknowns); Limits of client tolerance, WAN
  and the incident (17 cases); all time limits and a wall clock jump over `SafetyClock`;
  Binding (`valid`, `other_action`, `other_snapshot`, `tampered` for each derived field,
  each input, a shared `Fact`, a constant) and the known limit of the consistent
  forgery; exact types and limits; no names and addresses in the result; 32,000
  Random cases against your own oracle from the inputs for **each** of the eight actions, with
  random aging of facts, early losses, wall clock jumps and hold times (each class,
  that an action can achieve is achieved); “Unknown is never success” even for those who are too old
  facts and facts of unknown age; one test per review point (P1-1 to P3-10), which is based on
  as of 6d6e277 fails, except for the limit tests for the reviewer's eight survivors,
  which already apply on the old code and kill the mutations;
  closed sets and constants as literal lists; Purity by AST. The Collector:
  any reason for unknown, broken sources without exception, and with the real api and
  Coordinator from `tests/full_router_kit.py` after two polls **zero additional
  Router calls** (call list same, no refresh) until the result is “resolved by itself”.
- **Mutation test package H:** 78 targeted relaxations on `heal_verify.py` (order of
  Classes, gate check and both time constants, every rule of the incident, every guard, goals
  and effects, allocation, binding, collector) on a green baseline. Survived in the first run
  five (and one didn't fit, wrong indentation in the script): `partial` too early final, one
  previously missing target service as held, binding without parameters, binding without waiting time,
  and “held counts as solved” for the main criterion. There was one test each for the first four
  to that; In the second run, 77 of the 78 failed at least one test. The last one is
  equivalent: the main criterion is never `held` (it has changed or not; the
  Random test confirms this).
- **Mutation testing after reviewing PR #83** (green baseline, 424 tests): the 60th
  Reviewer's Mutations: 50 fit the new code and all fail, including his
  eight survivors G7, T2, R1, R3, R4, X3 and S8; the ten whose code has changed
  (G4, G6, C2, C3, P3, P7, U1, U2, S10, S12), ran as eleven adapted mutations with the same
  Intention and all fail (U1 included). New: 55 mutations, at least one each
  changed rule (age of both sides, unknown and negative age, start of
  Poll failure, freshness of services, each strict line, hold time, `planned_end`,
  Wall clock, client rule and radio guard, early loss, both sides bad, future not
  final, acknowledged incidents, `None` when writing, exact types); 54 fail (three first
  after each further test), one is equivalent: `call_result` from the test in
  Taking `_untampered` doesn't change anything because `call_result` is in `binding`. The 78 own
  Mutations, adjusted: 72 of 74 fail; `held_counts_as_primary` is equivalent to
  previously, `dependants_worse_off` hit dead code (removed; same mutation on new rule
  fails).
- **After the second review of PR #83:** the oracle is rewritten from the rules (it
  knows the permanent rule, the announced failure, the client rules without and with writing, the
  Stages of the other incidents and the one-time extension), with the 18 false alarms of the
  Reviews as solid cases (change 2.4 → 5 GHz, the only phone goes, renamed
  AP interface, depending also after a successful restart; stranger open incident;
  single failed poll; restart at +30 s; `interface.cycle` on wan at +10 s;
  Forced separation 100 s and 130 s). Two properties about all random cases: unknown or
  is never obsolete `resolved`; without executed writing nothing is a failure
  Repair, and other client numbers never change the result. One test per point NEW-1 to
  NEW-8 fails at the level before the review (except for the limit tests N36 and N43, which are on the
  old status already applies and mutations kill); NEW-5 is just a documentary.
- **Mutation testing after the second review** (green baseline, 461 tests): 158 mutations,
  100 from the samples from both reviews (adjusted where the code has changed) and 58 new,
  at least one for each new rule (client information, radio rule only in case of total loss, 0 only from
  3, duration 120 s, announced failure, `wan_down_s`, incident levels, held
  dependent routers, reading actions in `planned_end`, storage form, extension). 155
  fail. Three have survived: N9 is equivalent (the branch “solution without known
  “confirmation time” is unattainable because the age rule catches it beforehand); R2l
  (`wan_down_s` without age or with negative age) and R6f (rounded age in the
  storage form) were each given a test that kills them. Then the hashed form was compared
  to this (above); her mutant (the line removed) fails two tests.
- The unique_id snapshot (`tests/test_unique_ids_snapshot_v1494.py`) is unchanged green:
  C1 does not bring any entity. Since K1 he has also recorded the 8 identifiers of self-healing
  (`EXPECTED_SELF_HEALING`): with the module on, they are added to the 130 existing ones,
  with the module off none; none existing changes.
- `tests/test_heal_events_audit_v1530.py` (Package K1, 95 tests): names, limits, audit types,
  Mandatory and security states, data and payload keys as literal lists; the
  entire edge table of the model (32 edges) against the event state; exactly one audit entry
  per transition with the exact data, none per cycle; Completion, restart (the entry of
  restart rule once), shorter history, forgotten records, time order; Queue
  without core, limit 100, `delayed`, rejected prefix, failing `emit`, close;
  every point where the engine calls the journal (start, added routers, incident,
  beat, stop) writes their transitions immediately; the signal exactly once per pass
  change; Event with exactly the 14 keys, without address, title or secret,
  `EventOrigin.local`, no event for an external message, rate 30/60 s, one discarded
  Event retains its audit entry, failing bus and device query; one
  Incident identifier that the core does not accept is missing from the entry; with the **real core**:
  saved entries, masking leaves identifiers, Time Machine brands of the kind
  `audit_event` with the time of the entry, nothing for non-administrators, the constants
  of the general ring literally, the ring with 1100 entries for seven modules and the core
  without repression, coexistence with the prefix `self_healing.manual.` of K2 and
  Time Machine trademarks for `self_healing.manual.action`;
  Security veto: no security center → unknown and in front of the
  Fact source, quiet security center → release required, open detection → Not Safe (the
  Data set remains RECOMMENDED/READ_ONLY), a fact source cannot hide detections
  still inventing which detections count, eleven types of an unusable security center →
  unknown, import error → unknown, the copy of the context keeps the fact.
- `tests/test_heal_entities_v1530.py` (Package K1, 33 tests): unique_ids, options and
  key literal; Enumeration sensors with options, frozen descriptions, English
  and German texts; static: no button, no switch, no service, no `api`, no
  `store.now(`; Values (fleet mode with `mixed`, an unknown router makes it unknown,
  unknown security time, auto-heal, mode per router with hold, counter, 30-day window with
  both edges, displacement and unreadable counters, last result); Entities
  (Availability, even with an engine that is still loading, values, device, category, errors when
  reading, signal); Resume (created once, removed from and recreated, from before
  Saving the options, off at startup, on without the engine running removes nothing, none
  Entity register is created, fleet relocation when unloading, broken module, platforms
  stay); **zero additional router calls**: two polls with `full_router_kit`, module off
  against module on with all 9 entities read, same call stack.
- Eight existing tests in `tests/test_heal_x_engine_v1530.py` get quiet security
  Center (Fixture `quiet_security`): their fact source reported “0 detections,” and since K1
  the fact of the engine applies.
- Six existing tests of the audit log (`tests/test_core_audit.py::test_case14_rings_are_separate_and_bounded`
  and five in `tests/test_core_audit_general_quota.py`) calculate with 1100 entries and seven
  Modules (the list of modules now calls `time_machine` and `self_healing`, that
  redundant module is the eighth).
- **Mutation test package K1:** 92 targeted relaxations on the green status (34 on the journal, 25 on
  the entities, 25 on the engine, 3 on the platforms `sensor`/`binary_sensor`, 3 on the
  Shares of the audit log, 2 of the time machine allocation): one each
  Rule removed or relaxed, such as no `rollback_failed`, restart rule entry not
  or everything rewritten, no time order, decision and risk at every entry,
  Snake without limit or with loss of the latest, `delayed` never, never safety relevant,
  no mandatory types, half registration remains, rate 31 or double window,
  `EventOrigin.remote`, a key `host` in the payload, error from bus or `emit`
  throw; Fleet mode without `mixed`, counter with end states, window border, failure without
  Execution, repression ignored, last result the oldest, unknown as false,
  `store.now()`, always available, wrong signal, not diagnostic, off without removing, on
  created entity register; Security veto only `open`, without fleet detections, without
  Checking `loaded`/`enabled`/`ready`, unreadable detection skipped, error as 0,
  Fact source wins; Journal not started, bound or closed, one missing each
  Location of the journal in the engine, engine without journal, no entities, no removal at
  Power off, no device ID; Platforms without self-healing or with an error that causes the
  causes platform to fail; Ring back to 1000, six parts, smaller module part; one
  different type or no explicit assignment for `self_healing.`; the journal with the prefix
  `self_healing.manual.` or another module name. In the first run, 13 survived; came for 12
  a test for this (signal each
  Passage with change, rejected incident identifier, an unknown router does the
  Fleet mode unknown, APPROVED does not count as an open release, unreadable counters
  Memory, loading engine, reloading host without engine running, immediate journal
  at start, added routers, stop and clock, explicit assignment `self_healing.` in
  `_MODULE_KINDS`). Now 91 out of 92 fail. One remains
  equivalent: `_ended_at` checks that the last history entry is the state of the data record
  is; the model rejects any other data set during construction (`heal_model`, check
  `history`).

Not checked (package K1): in a running HA instance (entity register, relocation of the
Fleet entities between real entries, display in the logbook, Time Machine in the browser); that
real security centers with real detections (the tests use dummies with the same ones
attributes); the transitions from WAITING_APPROVAL on during operation (they are available in 1.53.0
not, they are only checked on the journal with built data sets); the 30 day counter after one
Restart with previously displaced data sets (QUESTION K1-5).

- `tests/test_heal_escalation_v1530.py` (Package I, 99 tests after the review of PR #91; see also
  Displacement takes the derived switch with it, unknown and future end times without
  Remaining time and only for administrators, same end times, plan without explanation remains `null`,
  one view per plan, the last ten identifiers, release of attempts, `admin_only` of
  plan; `tests/test_heal_l1_v1530.py` additionally states that `heal_verify`,
  `heal_playbooks` and `heal_config_link` like `heal_preflight` are not loaded at runtime
  `heal_escalation` but already): Form of the module (in via AST,
  no clock, no async), closed sets; Tables: what each output of a writing
  and a reading action counts, never executed and open data records, unknown action,
  Credit conditions, manual/automatic, incorrect entries; Circuit breaker: immediately
  open, `rejected` 1 automatic / 2 manual, success never closes, saved wins,
  Confirmation → half open → sample, failure counts towards confirmation time and unknown time,
  Confirm only administrator and as a copy, no time jump changes the phase; cooldown time,
  trials, order of judgment; Fleet: 3 in 24 hours, distance exactly 24 hours, window of
  Counter, reading and crediting never counts, stored against derived, unknown
  time than now, boundaries; Entries, Holds, Pause, List Limits, Playbooks; the view
  changes nothing; Round trip about a restart; `apply_outcome` agrees with after saving
  agree with the view (coincidence); Random runs (6 seeds × 150) against an independent
  Reference model for phase, counter and fleet break; Connection: `plans` with `explanation.loop`
  and blocking reasons, derived switch in context, fleet pause in context, plan and
  `effective_mode`, block `escalation` for administrators only, unreadable view blocks and
  counts, module writes nothing.
- **Mutation test package I:** 42 targeted relaxations (36 on `heal_escalation.py`, 6 on the
  Connection in `heal_engine.py`). In the first run, 5 of 36 survived; A test was added for 3
  (Fleet counting window at the edge, never executed data set without playbook,
  `derived_from_records` with the switch saved open), plus one for the fleet break in
  `effective_mode` (survived among the 6 of the connection). Now 40 out of 42 fail. Two
  remain equivalent: the check “from the administrator WAITING_APPROVAL” (the model loads
  no other course, a test records this) and `remaining_s` an expired break
  (`FleetState.paused_until` is then already `None`).

Not checked (Package I): in a running HA instance; with real outputs (in 1.53.0 leads
nothing wrong, all data sets in the tests are built); the panel shows the new block of the
No overview yet (no new texts, no new bundle); the render test of the panel was running
not locally (it needs `esbuild`, not installed), the remaining 51 frontend tests are running.

Not checked (package E): whether the security clock status `high` is in a running instance
a real reset of the system clock is as in the test (the tests reset the clock of the
memory by hand); the safety time for the decision to release (exists in the model
not, duty 7 for C2); the time of a jump of the wall clock (the memory does not know; large
Distances therefore block for a long time, Section 7.1 “Strictness that remains”); the collector against the real core, the real network intelligence and
the real security center in a running HA (the tests use dummies with the same ones
attributes; only api, coordinator and storage are real); whether `primary_identity_status`,
Capabilities and version index on the fleet have the values ​​that the table in 7.1 assumes;
the collector about `hass.config_entries` with real entries; the callers (engine, routes,
Executor), which doesn't exist yet.

Not tested (Package G): the version index of a real fleet (the tests take the real one
Core with the test provider and mock versions with the same attributes); the choice of
Pair after a real jump of the wall clock (limit above in 7.2); a source of facts that
Connection actually used (doesn't exist yet); Running time of the comparison for large archives.

Not checked (package H): the check against real routers and a running HA instance; whether
Network Intelligence resolves an incident after a real repair with `cleared` (the tests
take dummies with the same attributes, the collector also takes the real api and the real one
coordinator); whether 600 s on each fleet is enough for two stable polls (at 300 s
Poll distance only just under CPU load); whether PIDs from `service_instances` on all
Change OpenWrt states when restarting; the connection (engine, storage fields,
transitions) that do not yet exist. After the review: whether `coordinator._failure_since` in everyone
HA version is called this (private, read only; if it is missing, a failure is not measured, strict);
how many routers in the fleet only provide services via `rc/list` (services are always there
unknown); whether each client of the real coordinator has a radio interface (in the code
every way via hostapd and iwinfo, in the test the real api; a client without it does that
radio monitor unknown).

- `tests/test_heal_guard_buttons_v1530.py` (Package K2, 104 tests): recorded router calls
  of every button and switch equal to those of main (without `hass`, with Core, with Core and Engine,
  without core with engine, module out in four forms, audit broken); Rejection per button and switch
  (19 cases) with deputy holder, no call, one entry `refused_busy`; Hold blocked
  not; Lock during call (the engine gets `router_locked`), shared lock, last
  Release, lock removed by an administrator (an old print never joins a foreign lock and never deletes the share of the current one); Target outside the closed set becomes `other`; Release after exception,
  timeout, `False` and abort; Fields of the entry without address, name, SSID,
  UCI section, MAC, password (the title of the entry is lowercase so no
  random identifier contains it); Source code check that every write call in `button.py` and
  `switch.py` is in the guard. After reviewing PR #85: interrupted repair after a
  Restart (the restart button and all 19 presses run, Audit `interrupted_repair`; a
  ongoing campaign without a brand continues to reject); Router call after less than 50 ms with not
  loaded core and with hanging user search, the search only after the call and without lock,
  Upper limit held for 2 s, aborted during search; Release repeated once, then the
  your own block removed (never someone else's), a later pressure blocks again; Error in the guard
  When the lock is taken, she gives back and never refuses; Users and context for each of the 19
  pressures; every reload after release; Engine without core binding does not take lock and
  does not invent a router identifier. According to review 2: the entry of a print survives a full one
  Ring with 5000 entries `self_healing.action_proposed` (security ring, data protection test
  checks the ring); a rejection does not wait for the user search (less than 50 ms). Mutation check on green status (CHANGELOG, package K2).

Not checked: on routers (there is no router call), in a running HA instance
(The C1 tests run with a mock `hass`, the real network intelligence engine
and HA's real View wrapper on an aiohttp test server; Option flow, reload and diagnostics
Download not in real HA), with real disk errors except the trailing `WriteError`,
with more than one process on the same file, and sizes with records all
Fill fields to their limits (only the test data set is measured).

**Known Limits and TODO (Review P3 and Consequences):**

- `binding_hash` and `state_fingerprint` are sha256 values; the masking of the core holds
  64 hex for key material. The tests exclude exactly these two fields
  (`DIGEST_FIELDS`); Anyone who later displays the file with the core masking (package J/K) must
  Also mark them as a checksum, otherwise they will be blacked out.
- Key-like name checking (`_token`) now also rejects sections like JWT,
  API key or Base64 pieces look like (from 12 characters with uppercase, lowercase and
  digits, or from 16 characters with at least 4 digits). A real router name of this form
  (such as `Wohnzimmer12AP`) would also be rejected; the data record is then not created. None
  Heuristics recognize every key.
- Time when HA was off counts on the safety clock for a maximum of 900 s (section 5.2):
  After a long rest, cooldowns and holds take longer. The engine asks them
  Clock every 300 s since C1 (test `test_the_tick_reads_the_safety_clock_every_five_minutes`).
- A start with a wall clock above the maximum mark can result in a maximum waiting time of 900 s
  shorten (Section 5.2); this is indistinguishable from real downtime. A wall clock,
  which advances by another 900 s with each start, gains 900 s per start (reviewer's test
  `test_restart_loop_with_ever_further_ahead_clock_gains_n_steps`).
- A broken record that is terminated (such as RESOLVED or FAILED), but in history
  EXECUTING shows, locks its router until it is approved by an administrator (strictly
  selected, see section 5). The
  Model test by the reviewer `test_clock_wrong_then_corrected_gains_time` (pure wall clock, without
  monotonic time) therefore remains green; in memory, this path only applies to the first observation
  after a start.
- The guard checks the release deadline (`approval.expires_at`) of the core (package C2); there has to be one
  The wall clock jumps back and does not extend a release either.
- Whether an administrator is really an HA administrator, check the routes (C2); the memory
  only sees the type of actor. The audit of these interventions comes with package F/K.

---

## 18. The C2 writing path at a glance

Status: Package C2-H (Plan `docs/plans/2026-12-06-self-healing-c2-schreibweg.md`, status header).
Everything in this section is built in code and verified with tests. It's on a router
**not** checked, except for the one call from hardware acceptance (18.6). It will be delivered
with closed latch (18.4).

### 18.1 What can be done

There is exactly one promotion: `service.restart` with `service = dnsmasq`.
`heal_catalog.EXECUTABLE_IN_RELEASE` contains `observe.evaluate` and `service.restart`.

- It does not change any configuration. It is executed via
  `api.restart_service_typed("dnsmasq")`, i.e. via the ubus call `rc init` with fixed
  Roster.
- The only caller is `heal_executor.py`. This is determined by a static test.
- The catalog estimates the interruption to be 2 s (`est_outage_s`). The measurements were taken on an AP
  less than 1 s, so the estimate is conservative.
- There is no rollback: a failure ends in ESCALATED or in
  MANUAL_RECOVERY_REQUIRED.
- The action is only suggested by Playbook A `dns_recovery`. For this, all of these have to be done
  Conditions apply:
  - Network Intelligence reports incident `system_service_restart` for dnsmasq.
  - The service is turned on and not running or is in a watched state
    Reboot loop (`ServiceFact.faulty`).
  - The cause is on this router, not on WAN or upstream.
  - The incident is not only temporally related to something, and at least one
    Source family has been watching him.
  - The ability `data.services` is explicitly present.
  - There is no unchecked saved change in the DHCP/DNS area.
  - Outside is **measured** healthy: The stage `internet` of the diagnostic chain answers (since
    C2-I from the periodic HA rounds, 18.9).
  - The DHCP pool condition from C2-H has been **dropped since C2-I** (18.5).

### 18.2 Process and states

```
Vorfall (Network Intelligence) → Observe-Datensatz (observe.evaluate)
  → Kandidat als eigener Datensatz (service.restart), der Observe-Datensatz schließt
    mit superseded_by_candidate
  → PROPOSED → [Admin: Vorabprüfung] → PREFLIGHT → WAITING_APPROVAL
  → [Admin: Freigabe mit Häkchen „gespeicherte Konfiguration ist die laufende“]
  → APPROVED → letzte Vorabprüfung, Schleifenprüfung der Engine, authorize+consume
  → EXECUTING (dauerhaft geschrieben, mit Vorher-Schnappschuss) → Gatter → ein Aufruf
  → VERIFYING → RESOLVED | MANUAL_RECOVERY_REQUIRED | FAILED → ESCALATED
```

- **Only in “Share” mode.** A router defaults to Observe (E1). The mode
  an admin switches over for each router. Auto-Heal is not part of C2.
- **Backup:** Before the first preliminary check, a backup is made via the Configuration Manager
  created, with a total deadline of 420 s. If the module is off, `backup: not_available` applies.
  Failure results in CANCELLED `backup_failed`.
- **A release applies to exactly one version** (E4). It is at `binding_hash` and
  `preflight_fingerprint` bound, and the ticket to `write_seq` and `attempt_no`.
- **Immediately before the call** the gate `_call_gate` checks these points:
  - bars and mode;
  -Hold;
  - Maintenance (Dataset and Network Intelligence);
  - when restarting DNS, the neighbors: no one blocks (`neighbour_blocks`), and they close
    confirming are exactly the confirmed quantity live (`neighbours_changed`, 10/18);
  - Circuit breaker (saved and from loop view);
  - Security veto from `warning`.

  An unknown booth is also blocked.
- **Never sent:** The call is not sent (lock, no API object, executor rejects
  from), the data record ends as FAILED `call_not_sent_<code>` and then ESCALATED
  `call_not_sent`. This doesn't count for the circuit breaker. Since C2-H this also applies to one
  Executor rejection after permanent EXECUTING. The record does not stay in
  EXECUTING hang.
- **Loop test twice (C2-H):**
  - Before redeeming the share, the engine asks the loop view itself, additionally
    to storage. If the view is unknown it aborts with `loop_view_unknown`, if it is one
    Block with the reason.
  - Nothing is redeemed and nothing is consumed.
- **Recheck** (`heal_verify`, on the engine clock of 300 s):
  - A judgment will be given at the earliest after `VERIFY_SETTLE_S` = 600 s and at the latest
    `VERIFY_MAX_WAIT_S` = 3600s.
  - A clarification only counts if it has held `VERIFY_CLEAR_HOLD_S` = 300 s. At later
    480 s are added once for clarification.
  - At the end of the window, the engine schedules two checks, 60 s before and 30 s after.
  - Final state and `apply_outcome` are in a permanent letter.
- **“Unknown” is never success:**
  - `cannot_tell` and `verify_overdue` end in MANUAL_RECOVERY_REQUIRED.
  - An unknown `call_result` counts as `inconclusive`.
  - A record that was interrupted by a restart of HA only ends in MANUAL or
    ESCALATED and will never be credited to the promotion.

### 18.3 Routes and rights

Base: `/api/openwrt_router/enterprise/selfhealing/v1`. There is one registered person for each route
user obligation; Without registration, HA itself responds with 401.

**Reading routes (GET):**

| Route | Who |
|---|---|
| `overview` | Admins. Other users only as long as an entry opens the panel for everyone, and then only numbers |
| `actions`, `actions/{action_id}`, `settings`, `plans` | only admins |
| `facts` (after 1.59.4, Section 18.10) | only admins |

What the reading answers report:

- `write_path_released` is the latch alone.
- `write_path` means installed **and** released.
- `viewer {admin, session}`.
- Router names for admins only. Values that look like addresses, hostnames, or IDs will
  discarded.
- `plans[]` has blocks `preflight` and `escalation`, list `blockers` and **since C2-H
  `blocked_by`**. This is the subset that stops an execution anyway:
  `write_path_not_released`, `breaker_open`, `router_held`, `fleet_paused`, `in_maintenance`,
  `cooling_down`, `max_attempts`, `history_unknown` (loop view unknown) as well
  `no_active_dhcp_pool` and `dhcp_pool_unknown` (dnsmasq restart without active DHCP pool;
  no longer triggered since C2-I, the codes remain valid).
  If the plan is missing, the tab does not offer release (`plan_unknown`).

**Writing routes (POST):** only for admins with login session (`token_type` normal), completely
no matter how the panel is set up.

| Route | Bodysuit | success |
|---|---|---|
| `settings` | `router_id`, `mode` (`observe`/`approval`) | 200 |
| `actions/{id}/preflight` | `{}` | 202 |
| `actions/{id}/approve` | `binding_hash`, `preflight_fingerprint`, `acknowledged: ["saved_config_is_running"]` | 200 |
| `actions/{id}/reject`, `…/cancel`, `…/escalate` | `{}` | 200 |
| `holds/release` | exactly one of `{router_id}` or `{fleet: true}` (fleet stop, C2-H) | 200 `hold_released` / `fleet_hold_released` |
| `breakers/acknowledge` (C2-H) | `router_id`, `action_type`, `component` | 200 `breaker_acknowledged` |
| `actions/{id}/release-stuck` (C2-H) | `{}` | 200 `stuck_released`: Data set → MANUAL_RECOVERY_REQUIRED, the router remains on hold |

**Check sequence for each writing route:**

1. 403 `write_path_not_released` as long as the latch is closed. This applies to every caller and
   comes before body, rights or audit are touched.
2. 403 for non-admins.
3. 403 `token_type_not_allowed`, for example for a long lived token.
4. 410 when the module is off.
5. 503 if no engine is running.
6. Testing the body:
   - maximum 4 KiB;
   - only known keys;
   - since C2-H a duplicate key is an error: 400 `duplicate_key`;
   - Errors give 400 or 413.

**Reply if engine rejects:**

| Status | case |
|---|---|
| 409 `refused` with `details.reason` | e.g. B. `breaker_not_open`, `no_hold`, `no_fleet_hold`, `state_not_allowed`, `action_busy`, `loop_view_unknown`, in the preliminary inspection `service_disabled_on_purpose` / `service_enabled_unknown` (`no_active_dhcp_pool` / `dhcp_pool_unknown` only up to C2-H) |
| 404 | Record or router unknown |
| 429 `rate_limited`, `details.reason = preflight_rate_limited` | since C2-H: a maximum of one preliminary check per router in 30 s (Guard action `self_healing.preflight`). Just read before the admin exams; bookings are only made when a candidate is there |

**Rights in the engine:**

- Every engine entry checks the lock, the writing path and the admin session
  `token_type` itself.
- Only those entries that trigger or enable an action check the loaded router
  (Mode, pre-check, release). **Exceptions:** Confirm circuit breaker, stop a router
  solve, solve fleet hold and solve a stuck check “loaded router” not. A
  Stop, an open circuit breaker or a hanging record may cause a discharged router
  do not last; none of these steps call the router.
- Admin steps run via the guard action `self_healing.decide` (MUTATING, only
  admin user).
- The release runs via `self_healing.service.restart` (CRITICAL, checksum =
  `binding_hash`).
- There is no service, no entity and no button that writes.

### 18.4 The delivery bar

`heal_engine.WRITE_PATH_RELEASED: Final = False` is a code constant. No option, none
Route and no memory value can change it. This is what an AST test checks: Only `heal_engine.py`
she assigns.

While it is off, block:

- any writing route (18.3, step 1);
- every engine entry with the same code;
- the gate before the call;
- since C2-H the executor itself (`ExecutionRefused.NOT_RELEASED`).

Reading, watching, entities and storage remain unchanged. The tab then shows none
Controls, but only the note that repairs have not yet been activated.

**Opening Condition:**

- A decrease via the panel on the real instance. The steps are in the plan below
  “What is missing until the latch is opened?”
- Then the user's express approval.

**What changes in the code when opened:**

- `WRITE_PATH_RELEASED: Final = True`.
- The tests that record the delivered standard are consciously adapted and in PR
  justified: `test_the_latch_is_off_by_default` and `…_nothing_assigns` (source text
  `= False`) as well as the asserts on `write_path_released is False` in the tests for diagnostics,
  reading routes and fixtures.
- The frontend reads the bar at runtime (`write_path_released`) and does not need one
  Remodeling.
- `_PANEL_VERSION` stays as long as the bundle stays the same. Exception: Becomes the fixture
  `shFixture.json` (mock “bolt closed”) from the real routes must be regenerated by the generator
  to explicitly set the bar for them. Otherwise the bundle changes and then is
  a new `_PANEL_VERSION` is necessary.

### 18.5 Preliminary Checks

`heal_preflight.py` (Section 7.1) checks 13 points. The facts only come from memory,
there is no additional router call.

The first preliminary check is considered `clear` if `approval_valid`/`no_approval` alone blocks; the
There is no release yet.

**DHCP pool (C2-H, since C2-I only information).**

User decision from 2026-12-06: “Yes, even without a pool”. Since C2-I is
`heal_preflight.DHCP_POOL_SERVICES` empty. A dnsmasq restart does not need an active pool
more; an access point on which dnsmasq only does DNS can also receive a suggestion. The
The fact remains in the fingerprint, the reasons remain valid as codes. This is what the rule looked like in C2-H:

- The fact `dhcp_pools_active` is the number of established, not ignored
  IPv4 DHCP pools. It comes from `uci get dhcp`, which the poll reads anyway
  (`coordinator.active_dhcp_pool_count`), and is included in the fingerprint.
- The `components_known` exam evaluates it only for a dnsmasq reboot:
  - 0 Pools: FAIL `no_active_dhcp_pool`;
  - unknown, for example before the first successful read: UNKNOWN `dhcp_pool_unknown`.
    This also blocks.
- The suggestion also only arises with at least one pool that is known for sure.
- Limit: A pool, when set up, counts whether dnsmasq is currently running or not.
  This is exactly the case for a reboot. Whether dnsmasq on an AP without its own pool only DNS
  for clients was not recognized; such a router received no suggestion.

**The security condition since C2-I** is the same as for any service restart
(`components_known`):

- The service is in the fresh poll, otherwise `service_not_in_poll` (UNKNOWN, blocked).
- `enabled` is known, otherwise `service_enabled_unknown` (UNKNOWN, blocked).
- `enabled = false` locks with `service_disabled_on_purpose`. A deliberately switched off one
  So dnsmasq (smallest AP) gets neither suggestion nor execution.

Since C2-I, both have been checked using poll data from the router model
(`tests/test_heal_c2i_live_facts.py`), not on real hardware.

### 18.6 Hardware acceptance from 2026-12-06

**Occupied:**

- A dnsmasq reboot on an access point via **the same ubus call** that the
  Executor sends. Return 0.
- Stop and start were in the same second (less than 1 s), after which the service was stable.
- The rights come via the rpcd login (fact `session_access`, E2). `acl_granted=False` in
  Catalog says “not allowed by integration ACL file”. An ACL change is
  not necessary.

**Not occupied:**

- the reaction of the integration: verification, final state, entities, audit on the real one
  instance;
- a restart on the gateway;
- one pass through the panel: pre-check, approval, execution.

**Consequences in C2-H:**

- Estimate 5s → 2s.
- New DHCP pool check.
- The review window remains. 600 s Settle cover at any poll rate (60, 120 or 300 s)
  at least two polls, and 300 s clear hold covers two polls at 60 s and 120 s.
  Limit: In SSH fallback (300 s), the clear hold only covers one poll. That will be the case
  Decrease observed.

### 18.7 Audit

All entries have the module `self_healing` with the prefix `self_healing.`. Since C2-H stands
it in `core_models.MODULE_EVENT_PREFIXES` (K1-4). Pressures run under `self_healing_manual.`
(K1-7). No entry contains MAC, IP or hostname.

- Every change of state is recorded (K1). EXECUTING is in the security ring.
- A rejected admin request becomes `self_healing.admin_step_refused`. are excluded
  410 and 503.
- New in C2-H, each mandatory type and never deduplicated:
  - `self_healing.admin_step_done` with `data.code` `hold_released`, `fleet_hold_released`,
    `breaker_acknowledged` or `stuck_released`;
  - `self_healing.approval_consumed_unused` (result failure, WARNING; the counter remains);
  - `self_healing.approval_repeated` for a repeated `approve`.

### 18.8 Boundaries and consciously open

- **No rollback.** If dnsmasq doesn't come back, the router is put on hold. Make the handle
  the user: check saved configuration, then `/etc/init.d/dnsmasq restart` or one
  Restore via Configuration Manager.
- **No safe test path for a suggestion.** Without a real failure of dnsmasq, none occurs
  candidate. There is no injection of an incident into production code. For acceptance see
  the plan.
- **No release-capable suggestion at the gateway (C2-I).** Anyone who has the dnsmasq of a router
  active DHCP pool cannot be derived from the existing data. The fact remains
  unknown and blocked (master's decision).
- **No suggestion without measured outside world (C2-I).** Do not run periodic HA rounds
  the network diagnostics with a confirmed Internet destination, the cause remains “unknown” and
  there is only one recommendation (18.9).
- **The 24-hour lock `drift_in_service_area` never takes effect during operation.** The engine builds it
  Config link without read comparison (`diff_not_read`). That needs its own fact trail
  via the Configuration Manager and is its own package (TODO).
- **Saved APPROVAL with the bolt closed** cannot be accessed on Observe
  put back. This would require a writing route despite the bars. None delivered
  Installation has this condition.
- **The Time-Limited Fleet Pause** does not have an admin step. It ends by itself
  the safety watch.
- **Gateway, integration response and panel pass** are not on real hardware
  checked (18.6).

### 18.9 Facts in operation (C2-I)

Until C2-H, Playbook A could never suggest a restart when operational: the engine didn't read any
Diagnostic chain, no WAN and left `temporal_only` open. `dns_cause_outside` stayed with that
unknown. C2-I fills these receipts from data that is already there. **No new ubus or
SSH call.**

| receipt | Source | Unknown if |
|---|---|---|
| `chain` (levels `router`, `gateway`, `wan`, `internet`, IPv4 only) | `NetDiagnostics.heal_chain`: passive router chain from the poll plus the fresh results of the HA rounds. If a level is known twice, the worse state | applies Diagnostics off, router unknown, poll outdated or failed, no fresh HA round |
| `wan_up` | `wan_status.connected` from the poll | Poll not fresh, router without WAN (`wan_found` not True) |
| `temporal_only = False` | Root incident `system_service_restart` for dnsmasq (`OBSERVED_RESTART_SERVICES`), with at least one source family of its own other than `correlation` | in any other case, including other services |

The chain is empty as long as the router itself does not have a fresh passive finding: One
HA measurement says nothing about the outside world of this router without its own chain. The HA measurement counts
for self-healing a maximum of `HEAL_HA_MAX_AGE_SECONDS` = 900 s (three standard rounds), narrower than that
Hour of display. If the interval is longer, no candidate arises.

Immediately before the router is called, the engine decides the candidate again on the current one
Document (`_still_proposed_now`). What counts is not just the same action with the same parameters,
but also the result of the decision: It must still be `requires_approval`. Is that
Cause has migrated to the outside since the release, the candidate is missing or says the policy now
`insufficient_evidence` or `not_safe` (e.g. because a neighbor now occupies the destination as
DNS or its location is no longer readable), it aborts with `last_preflight_blocked`
(Review of the fix in 18.10, P1-1).

**What a candidate requires in the company:**

1. dnsmasq is `enabled` and reports `running=false` (procd has a restart loop
   abandoned). A service stopped with `/etc/init.d/dnsmasq stop` is not consciously stopped
   recognized.
2. Network Intelligence announced the incident after the Settle period.
3. Network diagnostics are on, periodic HA rounds are running, and a confirmed target is in
   Internet responds. No level `gateway`, `wan` or `internet` is `failed` or
   `degraded`, and the WAN is not down.

“WAN on” alone is not a measurement. An access point without a WAN gets the candidate if the
HA round measures the Internet's health.

**Limit:** The HA measurement applies to every router with its own chain, including a gateway
own connection through which HA does not access the Internet at all. If the WAN interface is “up” there
However, the provider is disturbed and C2-I does not see this. An assignment via the topology is still missing.

**When the policy agrees (Extension C2-I, 2026-12-06).** Without this extension
decided the policy for each candidate `insufficient_evidence` (`context_missing`,
`hypothesis_single_source`, score 10). Three decisions close the gap; the threshold 60
and all other rules remain:

| point | Rule | Source |
|---|---|---|
| Cause | `PolicyDecider.decision_input` sets cause and status to `confirmed` if `_procd_cause` applies: `service.restart` of a service from `OBSERVED_RESTART_SERVICES`, the fresh poll says `enabled` and not `running` (`HealFacts.service_fault`), root incident, not just temporal, cause on the router, direct fact to the target, at least one source family. If NI itself names a cause, it remains that cause. Then score 40 + 10 + 5 + 30 − 20 = 65 | User: “Yes” to the question of whether the router’s message can be considered a confirmed cause |
| `service_config_unapplied` | Unknown does not count as missing (`heal_policy.CONFIRMED_AT_APPROVAL`, only for `service.restart`). The human must check “The saved configuration is the current one” when releasing; without check mark denied `async_approve` with `config_not_acknowledged`. A proven “yes, not applied” makes the risk still HIGH, the preliminary check blocks with `saved_config_not_running` | Master |
| `service_dependant_clients` | Only if `service_dependant_routers` is derived as 0 (the same strict derivation: fresh poll, pools securely 0 with read DHCP configuration, no other router distributes this address as a DHCP DNS option; neighbors that the admin confirms after 18.10 count as “does not use”, the confirmation also covers their clients) and the fact is not known from your own leases, is it considered 0. Otherwise it remains unknown and blocked. **Limit:** A client with this address permanently registered as DNS is invisible; a note in the release dialog is still missing (TODO) | Master, based on the user decision “Yes, even without a pool” |
| `service_dependant_routers` | `_dns_dependant_routers` derives only "0": fresh poll with `dhcp_pools_active` = 0, its own address is an IP, and every other router entry has a fresh poll (at most `DNS_DEPENDANTS_POLL_MAX_AGE_S` = 600 s) with read DHCP configuration, its resolver (`wan_status.diag_facts.dns_servers`) and distributed DNS servers (`dhcp_dns_servers`) are readable and do not contain this address. A loaded entry without runtime data or with a short poll gap (under `NEIGHBOUR_UNREACHABLE_AFTER_S` = 30 min), an entry in a transition state or an unreadable address makes the fact unknown. Since the fix in 18.10, an entry for which HA permanently has no data (deactivated or not loaded) and a loaded entry with readable, clean last data that has not been accessible for 30 minutes are no longer locked hard, but are confirmed individually in the release dialog. Only switch entries (not a router) and detections ignored in HA (unmanaged, like any router outside of HA) are skipped. Otherwise the fact remains unknown and is blocked, even if a router is proven to be using it Master |

The remaining context facts come from operation as before, `dependants` (router behind
this) from the topology of Network Intelligence. If the router is missing there, that will also block it.

**Result:** An access point without a DHCP pool that no other router uses as DNS gets
for a dnsmasq failure reported by procd, a suggestion with `requires_approval`. In mode
Watching it remains a suggestion; in release mode it appears in the panel. is executed
it only works when the bolt is open (`WRITE_PATH_RELEASED`, today `False`). Stay at the gateway with pool
`service_dependant_routers` unknown, the policy says `insufficient_evidence`.

**Limits of derivation** (from the review, deliberately left so because they don't contain any new ones
router call may need):

- Only the address through which Home Assistant reaches the router is compared. A second
  The derivation does not see the address of this router as the DNS of another. They're in the fleet
  AP addresses static and the routers use the gateway as DNS.
- Routers that are not registered in Home Assistant do not see the derivation.
- What a neighbor distributes or where he forwards reads `dhcp_health.parse_dns_dependency`
  from the same `uci get dhcp` query that the poll is already making (no new call): the
  DNS option of each section (`dhcp`, `tag`, `mac`, `vendorclass`…, also several options in one
  Text like `'3,… 6,…'`), the odhcpd list `dns` of the `dhcp` sections and the `server` and
  `local` rules of dnsmasq sections. Without cuts. The neighbor is considered unknown if a
  Value is unreadable (even a radio button that is neither number nor `option:`/`option6:`),
  if a `serversfile`, a `rev_server`, an odhcpd-`dnr` or other than the usual one
  `resolvfile` is set or if the
  Answer does not contain dnsmasq section. **Not read** are `confdir` and
  `/etc/dnsmasq.conf` (does not belong to `uci get dhcp`): A redirect that only appears there
  doesn't see the derivation. If a neighbor shows 8 or more of its own resolvers (limit
  `DIAG_MAX_DNS_SERVERS`, the list may be shortened), it is also considered unknown.
- `service_dependant_clients` on the AP also requires that there is no odhcpd as RA or
  DHCPv6 server is running (`ra`/`dhcpv6` = `server` or `hybrid`, also odhcpd as
  DHCPv4 server via `dhcpv4`): Then the AP cancels itself
  as DNS for the clients. The odhcpd behavior is from the documentation, not tested on hardware.
- The poll reads the DHCP configuration of an AP without a pool about once an hour
  (`DHCP_CONFIG_RETRY_CYCLES` = 60 polls). A pool turned on at this hour on AP
  is not yet known. If a later read fails, the DNS dependency is maintained until
  next successful read unknown and blocked (in the event of a general error the
  Pool count as before, the latest status; If reading is no longer allowed, so is she
  unknown).
- `enabled` of a service comes from `rc list`, which is reread at most every 6 h
  (`RC_LIST_REFRESH_INTERVAL`; switching via HA empties the buffer). Is dnsmasq sent via
  SSH or LuCI with `disable` is switched off and then crashes, it can take up to 6 hours
  are considered “switched on”. In any case, a person has to release it.

The procd cause only applies with the engine's own `MemoryFactsProvider`, never with one of
external fact suppliers. This is due to a saved, unchecked change
`drift_in_service_area` in the findings, sets the engine `service_config_unapplied` to `True`
(not sure), not on unknown.

**Tested:** `tests/test_heal_c2i_live_facts.py` goes from router model to real network
Intelligence, real network diagnostics, `MemoryFactsProvider` and `PolicyDecider` up to
Candidates `service.restart dnsmasq`, without hand-set facts and without additional
Router call. At the access point it ends at `requires_approval` and a data record in the state
“proposed”; The only thing missing from the gateway with pool is `service_dependant_routers`. Counter-tests: a
consciously stopped dnsmasq produces nothing, a switched off one blocks (also on the AP), a neighbor,
who uses or distributes the AP as DNS or whose poll is out of date blocks a occupied one
unapplied configuration locks. The missing checkmark checks
`tests/test_heal_c2_verify_flow.py::test_d_the_approval_needs_the_config_confirmation`. On
This has not been tested on real hardware.

### 18.10 Disabled router entries (Fix after C2-I)

**Problem.** After reviewing C2-I (P0-1) everyone made disabled router entry
`service_dependant_routers` of all other routers unknown. A single router that is permanent
is switched off, self-healing is paralyzed for the entire fleet. The reason for P0-1 remains
correct: HA knows nothing about a deactivated entry. The router can still run and
use or distribute the target as DNS.

**Solution.** A neighbor from which HA has no data remains unknown. But it doesn't block
more harsh, but is treated like the unknown saved configuration: only on the
Release path, with its own mandatory checkmark for each router that calls it by name.

| part | Rule |
|---|---|
| Who Matters | One body decides: `heal_engine.classified_neighbours` divides each neighbor via `neighbour_kind` (confirm, clear, block). Fact, derivation, release and route read the same classification. **To be confirmed** are (1) `is_unconfirmed_neighbour`: entry deactivated (`disabled_by` set) or in the state `NOT_LOADED`, `SETUP_ERROR`, `SETUP_RETRY` or `MIGRATION_ERROR` (`CONFIRMABLE_ENTRY_STATES`), and (2) on `LOADED` entry without a successful poll for at least `NEIGHBOUR_UNREACHABLE_AFTER_S` = 1800 s (30 min, measured from `data.last_seen` to the wall time, but never below the maximum mark of the security clock `SafetyClock.high`, see “Clock reset”), the last data of which is still readable in `coordinator.data` (same reading logic as for fresh neighbors) and do not mention the address of the target. As before, switch entries and ignored detections do not count |
| What continues to block hard | an entry in the condition `SETUP_IN_PROGRESS`, `UNLOAD_IN_PROGRESS`, `FAILED_UNLOAD` or an unknown condition (not a permanent finding); a **loaded** neighbor with a poll gap under 30 minutes (temporary: wait) or without readable last data; any neighbor whose data – fresh or last known – shows that it is using, distributing or forwarding to the address; an unreadable entry list; more than `NEIGHBOURS_MAX` = 16 entries to be confirmed |
| Fact | `PreflightFacts.dns_neighbours_unconfirmed`: the sorted neighbor identifiers (`heal_preflight.neighbour_token`: “n” and 16 hex characters of a sha256 over the entry ID; never entry ID, address or name). The derivation only counts such a neighbor if this fact calls it |
| Derivation | `_dns_dependant_routers` returns (0, n): 0 dependent routers, n to confirm. The context facts are called `service_dependant_routers` = 0 and `service_neighbours_unconfirmed` = n |
| Policy | `service_neighbours_unconfirmed` > 0 cancels a service restart to at least MEDIUM, reason `service_neighbours_unconfirmed`. `service.restart` is MEDIUM anyway, Auto-Heal is at most LOW: Nothing works without people |
| fingerprint | An empty amount remains outside (`_fingerprint_view`), so older fingerprints remain the same. A non-empty quantity is received sorted, an unknown one with its own marking (`null`). If the quantity changes between the preliminary check and the call, the last preliminary check usually terminates with `binding_changed` |
| Release | `async_approve(…, neighbours_confirmed=…)` only releases a restart of an observed DNS service if the confirmed identifiers are **exactly** the set of neighbors to be confirmed at that moment. Otherwise `neighbours_not_acknowledged`, unreadable `neighbours_unknown`. Reason in progress: `approved_neighbours_acknowledged` (without neighbors as before `approved_config_acknowledged`) |
| Binding to the confirmed quantity | The confirmed set is at the entry: `Approval.neighbours_confirmed` (identifiers only, sorted; only written to memory if not empty - an entry without the field has no confirmed neighbors). It is only executed if (1) the last preliminary check knows the quantity and it corresponds **exactly** to the confirmed one and (2) the check finds the same quantity live immediately before the call (`_call_gate`, nothing waiting in between). Otherwise abort with `neighbours_changed` (before the call; at the gate as `call_not_sent_neighbours_changed`). Unknown counts as unequal. This means that there is no restart over a router that the admin has not checked off, even if it was there again briefly between the preliminary check and approval |
| Routes | `GET …/actions/{id}` returns `neighbours_to_confirm`: `[{"token", "name"}]` (`name` only as a display name according to the same rules as the router name, never an address; otherwise `null`) or `null` if not readable. `POST …/approve` optionally takes `neighbours_confirmed` (list of identifiers, each once, at most 16) |
| Name | Same sources as the router name in the tab, best first: name the user gave the device, device name, title of the entry - each with `_plain_name` (no address, no hostname with a dot, no pure identifier). If several routers in the list have the same name, the route appends the beginning of its identifier (“AP (n1a2b3)”, longer if necessary; maximum 64 characters) |
| Dialogue | One tick for each router: “Router “X” is switched off or neither uses the address of this router itself as DNS nor distributes it to its devices.” The button is only free when all checkmarks are checked |
| Check when calling | `_still_proposed_now` additionally requires that the new decision be `requires_approval` (18.9). A neighbor who has been occupied since the release or whose position has become unreadable will stop the call even if the fingerprint remains the same |
| Hard barrier at the gate | `_call_gate` reads the classification `classified_neighbours` again (`_neighbour_gate`) immediately before the call (no waiting in between). If any neighbor blocks there (fresh poll names the target, transition state, loaded without data, short gap...), the data record ends as FAILED `call_not_sent_neighbour_blocks`, even if the quantity to be confirmed remained the same. If the division is not readable or the quantity is different, `call_not_sent_neighbours_changed` |
| clock reset | The poll age of the neighbors is measured by `classified_neighbours` against `max(Wall-Zeit, SafetyClock.high)` (`_neighbour_now`), just as the age of one's own poll is measured by `wall_clock_lag_s` at the same, never lowered mark. If the HA host's clock is reset, a neighbor who has been silent for 40 minutes does not appear to be 5 minutes old (otherwise he would be "free", without a checkmark). Without a running engine or without a brand, no loaded neighbor is free or confirmable (it blocks) |

**Deviation from the master's suggestion.** The suggestion named a hard lock as an occupied one
“hangs behind the goal”, e.g. B. from the last known topology. There is such a memory
not: Network Intelligence forgets the uplinks of an entry as soon as it is unloaded
(`net_engine`, `_uplinks.pop`), and does not save them over a reboot. For a router that
It's been off for weeks, so there's nothing. Hart therefore only locks what the data is loaded
Show router (above). The text of the check mark asks about DNS usage, not the location in the
Net, because only that counts for the dnsmasq restart. Additionally, confirmation only applies to entries
without data and for loaded routers that have not been accessible for at least 30 minutes and their
last data is clean (Review P1-2, so a permanently failed but loaded router
does not block the fleet without a time limit); a loaded router with a short poll gap continues to block,
instead of being confirmed.

**Limits.** Confirmation relies on the knowledge of the admin. A switched off one
Router, which is still running and uses the destination as DNS, loses for the duration of the restart (a few
seconds) the name resolution. If the router is not accessible and is loaded, the last ones show
Data as of at least 30 minutes ago; The derivation does not see any change after that.
The threshold measures against the highest mark of the security clock: If the clock jumps forward, a router can
are considered “unreachable” earlier, and after a reset a newly polled neighbor is considered
until the brand catches up as older - it is then only offered for confirmation or blocked, never
automatically ignored. A saved “last known topology” per entry is missing
(TODO).

**Checked:** `tests/test_heal_disabled_neighbour.py`: Derivation in the live way (deactivated,
`setup_retry`, `not_loaded`, `setup_error`, `migration_error` are confirmed; transition states,
a loaded neighbor with a short gap or unreadable last data, an unlisted one and a
Neighbors who use the address - even in their most recent data - continue to block; one since 30
Minutes unreachable with clean data is confirmed, fact, identifiers, names and route
same), fingerprint (empty, set, unknown), policy, release in the engine (exactly the
Quantity, saved quantity, “B on again, only A confirmed, B off again” breaks with
`neighbours_changed` aborts, unknown quantity aborts, gate compares live and blocks one
neighbor, which switches to “locked” shortly before the call), reset clock (a silent one
Neighbor will never be “free”), names from the
Device management and unique names, both routes. `tests/test_heal_c2i_live_facts.py` checks,
that a candidate that is no longer releasable (gateway with unknown dependents) is called
doesn't count. This has not been tested on real hardware.

### 18.11 Preview facts (route `facts`, diagnostic block)

Whether a router is in the topology of network intelligence and what facts self-healing is for
a dnsmasq restart can be checked before an incident. **None
Router call**, no record, no change.

**Route** `GET /api/openwrt_router/enterprise/selfhealing/v1/facts` (View
`SelfHealingFactsView`, name `api:openwrt_router:enterprise:selfhealing:v1:facts`, content off
`heal_preview.facts_preview`). Admins only (403 for everyone else, even with an open panel; 401
without registration; 410 `integration_not_loaded` as long as the panel view is off because the last
Entry was unloaded; 503 without running engine). Query only `router_id` (optional; unknown → 404
`unknown_router`). Answer:

- `action`: `{"type": "service.restart", "service": "dnsmasq"}`.
- `topology`: `loaded`; with a loaded NI, add `routers`, `routers_without_place`, `gateways`,
  `routers_without_id`.
- `fleet`: `ni_fleet_maintenance` (NI fleet maintenance, `"unknown"` non-NI),
  `self_healing_fleet_paused`.
- `routers[]`: `router_id`, `name` (same filter as the tab, never an address),
  `topology` (`known_to_ni`, `in_topology`, `role` gateway/child, `parent` as
  `{router_id, name}`, `edge` observed/inferred/remembered, `depth`, `behind`; `null` without
  loaded NI), `facts` and `preflight_blocking` (`check:reason` of the preliminary test for
  `service.restart dnsmasq`, codes).
- `facts`: `dependants`, `upstream_hops`, `related_repairs`, `uplink_incidents`,
  `degraded_dependants`, `ni_maintenance` (router or fleet maintenance), `component_windows`,
  `held`, `fleet_paused`, `service_dependant_routers`, `service_neighbours_unconfirmed`,
  `service_dependant_clients`, `management_path_available`. Each entry is `{"value": …, "reason": null}` or
  `{"value": "unknown", "reason": <Code>}`; `management_path_available` carries the status of
  Examination (`pass`/`fail`/`unknown`) and its reason.

Reasons for an unknown `service_dependant_routers` (`heal_engine._dns_dependants`, a
Derivation for each router via `heal_engine.service_dependants`):
`dhcp_pools_unknown`, `dhcp_pool_active`, `poll_not_fresh`, `own_address_unknown`,
`neighbours_unreadable`, `neighbour_blocks` (a neighbor blocks hard, see 18.10),
`neighbour_not_listed` (a neighbor to be confirmed is missing in fact `dns_neighbours_unconfirmed`)
or `source_error`. `service_neighbours_unconfirmed` shows how many routers without data the admin has
would have to confirm individually upon release (18.10).

**Preview limits.**

- The preview does not apply the engine's config overrides
  (`heal_config_link.ConfigLink.preflight_overrides`: `backups`, `service_config_unapplied`) still
  the context of a finding (`drift_in_service_area`, Facts of the Playbook). `preflight_blocking`
  may therefore differ from the engine pre-test to a real incident; decisive
  remains the engine.
- A router with no space in the tree (`routers_without_place`) does not count as a parent
  Dependent. `dependants` of its real parent and all routers above it would then be closed
  low. Since December 18th, the number in this case is only considered a **minimum value**: such a router
  Must be confirmed by name before release. Only the dependents are unknown
  Routers without space itself.

**Diagnostic download** of each router: Block `intelligence.topology` (without identifiers, see
[network-intelligence.md](network-intelligence.en.md#privacy)): per router `index`,
`this_router`, `in_topology`, `role`, `parent` (index), `edge`, `depth`, `behind`, in addition
`routers_without_place` and `gateways`.

**Tested:** `tests/test_ni_topology_switch_behind_ap.py` with the model
`tests/fleet_switch_behind_ap_case.py` (seven routers, a managed switch covers the LLDP of the
Gateways): tree, diagnostic block, route (admin, non-admin, no address, no router call)
and the path of an AP behind a derived edge to `requires_approval` and a
Preliminary check that only blocks the missing release.

**Addendum (Fix after 1.59.5):** On the real network with 1.59.5 only the gateway was in the tree. Cause: the
Network Intelligence listener only read the router address from a `dict`, the data from a
But the config entry is a `MappingProxyType`; without an address does not provide a trunk map
an LLDP management IP a router (the board MACs are empty). Tested with
`tests/test_ni_topology_real_net.py` and the model `tests/fleet_real_net_case.py` (from the
read raw data of the fleet, values invented): way via the real listener, tree, `ap3`
to `requires_approval` and the facts route.

### 18.12 Number of routers behind it: secured or minimum value

**Problem.** `dependants` counts the routers that the Network Intelligence tree behind the
Target mounts. A router with no space in the tree or a router that only derives (ARP + FDB,
not observed via LLDP) is mounted, can actually hang lower, so also
behind the target. On the real network this hit ap4 and ap5 (only derived) and ap6 (mesh,
without space); Since the fix after 1.59.6 only ap4 (derived) and ap6 (observed via mesh, but behind
ap4). Without a rule, the number would have been too low without anyone noticing.

**Rule (master's decision according to 1.59.5).**

| part | Rule |
|---|---|
| Secured | Every other router in the fleet (all router entries except switch entries and ignored detections, `heal_engine.neighbour_entry_ids`) is either in the target's subtree (counts) or is demonstrably outside: its entire path up to the gateway at the root of the target or to an observed ancestor of the target consists of observed edges, or it is itself this gateway or such an ancestor (`net_rules.Topology.unsure_of`). Any other gateway is considered insecure: a gateway never gets a parent, so a cascaded router with a WAN seen once could hang behind the destination |
| Minimum value | Any other router with no space or a derived edge on its way up could hang behind the target. Then `dependants` is just a minimum value |
| Fact | `PreflightFacts.dependants_unconfirmed`: the sorted identifiers of these routers (`neighbour_token`, as in 18.10). Unknown (`placement_unknown`) if the entry list is unreadable or the router itself has no space. The fingerprint takes in a non-empty or unknown quantity, an empty one remains outside (older fingerprints remain the same) |
| Context | `RiskContext.dependants_unconfirmed` = number. If the quantity is unknown, `dependants` is also unknown (`context_missing`, risk HIGH). A minimum value of 0 is never considered “does not carry a router” (`target_carries_dependants`, radio and interface test) |
| Policy | For any action that requires `dependants`, `dependants_unconfirmed` > 0 raises the risk to at least MEDIUM, reason `dependants_lower_bound`. No automatic |
| Release | A common list of “Routers whose location or status I confirm” (`heal_engine.routers_to_confirm`): the routers from 18.10 (reason `dns`, only when restarting an observed DNS service) and the routers of this rule (reason `placement`, during any action with `dependants`). A router with both reasons is there. The same mechanics as 18.10: The release needs exactly this amount (`neighbours_not_acknowledged`), the amount is saved with the release, the last pre-check and the gate directly before the call compare them again (`neighbours_changed`). Unreadable: no release (`neighbours_unknown`) and no call |
| Without other routers | If there is no other router entry, nothing can be confirmed (even without network intelligence); the number itself still needs the tree |
| Visible | Action view: `neighbours_to_confirm` per router with `reasons` (`dns`, `placement`). The checkmark says “Router “X” is not behind this router.” Route `facts`: `dependants` (number), `dependants_sure` (`true` secured, `false` minimum value) and `dependants_unconfirmed` (identifier and name for each router). Plan/reason: `impact.dependants_unconfirmed` and the reason `dependants_lower_bound` |
| Remains | An observed or derived document “hangs behind the target” counts as before and is blocked according to the existing rules |

**On the real network (model `tests/fleet_real_net_case.py`, status after 1.59.6).** For ap3 are ap2
(observed ancestor), the gateway, ap5 and ap7 (both observed under ap2) secured.
To be checked off are ap4 (only derived at the gateway) and ap6: ap6 is monitored via mesh on ap4,
But if ap4 were behind ap3, then also ap6. For ap2 there are also ap4 and ap6 (ap2 hangs itself
only derived at the gateway), none at the gateway (all routers have a place). Until 1.59.6
For ap3 and ap2 it was ap4, ap5 and ap6, for the gateway it was ap6.

**Tested:** `tests/test_ni_topology_real_net.py` (generally on model, ap3 to
`requires_approval` with reason `dependants_lower_bound`, check mark ap4/ap6, binding and gate,
facts route), `tests/test_heal_disabled_neighbour.py` (joint list with 18.10),
`shNeighbours.test.mjs` (reasons, checkmark text).

### 18.13 Incidents on feeder routers (Fix after acceptance on 2026-12-07)

**Reason.** In the second acceptance run, the dnsmasq restart on ap3 never reached release: Approximately
Five seconds before the first pre-check, Network Intelligence reopened on AP2
`wifi_weak_clients` (Hard info), and `no_critical_state` locked with `incident_on_uplink`.
Such clues are constantly emerging in the real network; Self-healing would almost never be a part of everyday life
executed.

| point | Rule |
|---|---|
| What Matters | Active incidents without `parent_id` on a router above the target (`topology.chain`), as before |
| Ignored | A type of `heal_preflight.UPLINK_INFO_IGNORABLE_TYPES` with the gravity exactly `info`: `wifi_weak_clients`, `wifi_band_flapping`, `wifi_roam_flapping`, `wifi_no_ip`, `wifi_dhcp_after_connect`, `dhcp_conflict`, `dhcp_pool_full`, `system_clock_skew`. They affect the router's clients, not the path to the destination
| Always locks | The management route (`UPLINK_PATH_INCIDENT_TYPES`), regardless of severity: accessibility (`router_unreachable`, `lan_unreachable`, `lan_uplink_down`), ports (`lan_port_*`, `lan_lldp_change`), WAN and gateway (`wan_*`, `dns_server_changed`), radio and backhaul (`wifi_radio_change`, `wifi_channel_busy`, `wifi_mass_disconnect`, `wifi_reconnect_storm`, `wifi_auth_wave`, `wifi_auth_failures` with `backhaul_auth_failed`) and the status of the router itself (`system_reboot`, `system_cpu_high`, `system_ram_high`, `system_service_restart`, `system_conntrack_jump`) |
| Keep blocking | Any ignorable type with warning or critical (promoted by Network Intelligence or set higher in its settings) |
| Unknown | An unknown type, missing or unknown severity lock (`uplink_incident_blocks`, fail-closed). Each type of network intelligence is in exactly one of the two sets; `tests/test_heal_info_uplink.py` strikes a new species |
| Visible | Route `facts`: `uplink_incidents` (number of blocked) and `uplink_incidents_ignored` (`art|rtr_…` per ignored incident and router; never entry ID, address or name). Plan and saved pre-check: `no_critical_state` passes with reason `uplink_info_ignored` instead of `no_dangerous_state` |
| fingerprint | `uplink_incidents_ignored` is volatile (`VOLATILE_FACTS`): Coming and going notices do not invalidate a release. What locks remains bound via `uplink_incidents`; If an ignored incident is upgraded to warning, the number increases and the release no longer fits |
| Router behind | Same rule for `degraded_dependants`, with the narrower set `DEPENDANT_INFO_IGNORABLE_TYPES` (`wifi_weak_clients`, `wifi_band_flapping`, `wifi_roam_flapping`, `system_clock_skew`): DHCP types like `wifi_no_ip` continue to count after the target because a restart of dnsmasq/odhcpd at the destination can leave clients without an address exactly there. A router behind the target is only considered compromised if one of its incidents counts. Ignored ones are in `degraded_dependants_ignored` (volatile, route `facts`). The follow-up test (`heal_verify`, `dependants_degraded` before/after) counts the same way
| Unchanged | Security finds as before; a discovery without a router (e.g. for a single client) continues to count for each router (TODO.md) |

**Blocking reason in the entry.** If the first preliminary check is blocked, the entry ends as before
`cancelled`/`preflight_blocked`; Now the exams with results and reasons are in the field
`preflight` of the entry (route `…/actions/{id}`). The tab then shows a red notice
“The preliminary exam blocked …” with the exams that failed (excluding those at the
first check always lacks approval). A reason with a colon (`capability_unavailable:…`)
has no form in the entry; The test then stands there for no reason. Older entries
without saved checks say the reason was not saved.

**Tab after “Start preliminary check”.** If the entry is in `preflight`, the tab loads it every 2 s
new, for a maximum of 2 minutes until it waits for release or is finished. “Release and
execute” is still only available with `waiting_approval`; an open dialogue closes as soon as it happens
the entry changes.

**Waiting notice after restarting Home Assistant.** Immediately after starting
`service_dependant_routers` a few minutes `unknown` (`dhcp_pools_unknown`, then
`neighbour_blocks`) until each router has reread its DNS and DHCP data (approximately
3-5 minutes). Wait before a preliminary inspection.

**Tested:** `tests/test_heal_info_uplink.py` (classification of all types, real case
`wifi_weak_clients`/info to ap2 before the preliminary test to ap3, cross-checks warning, route with
info, unknown type and severity, fingerprint, facts route, router behind it in advance and
verification), `tests/test_heal_c2_executor.py`
(Checks in aborted entry), `shLogic.test.mjs` (Reload, Note).

### 18.14 Rejected preliminary check: reason and note on the panel (1.59.10)

**Occasion.** Acceptance “Run 5” (2026-12-08): The first click on “Start preliminary test” for example
five minutes after restarting Home Assistant got 409 `nothing_executable`, the second one
a minute later went through. Nothing was visible on the panel.

**Cause (proven).** The network diagnostics plans its periodic round
`first_delay=interval` (`diag_runtime`, 300s); previously `_ha_last` is empty, and
`NetDiagnostics.heal_chain` does not provide stage `internet`. Playbook A
(`heal_playbooks.dns_cause_outside`) needs the outside as healthy for “cause on the router”.
measured (upstream DNS or stage `internet`). `cause_outside_router` remains without measurement
unknown, `_may_restart` doesn't suggest anything, `MemoryExecutionSource.candidate` doesn't provide one
candidates, and `async_request_preflight` rejects with `nothing_executable`. It worked in the panel
Answer only in the invisible read-aloud line (`.sh-live`).

| point | Rule |
|---|---|
| Code of Rejection | `netdiag_not_measured`: The network diagnostics are running, but there is no current measurement of level `internet` for the router (shortly after start, old or missing measurement). `netdiag_not_running`: The network diagnostics are not running. Only if Playbook A with a healthy measured level `internet` had a suggestion (cross-check `heal_playbooks.dns_waits_for_internet`, collected in `FactsSnapshot.waits_for_internet`; Review P1-1): An intentionally switched off service, a different playbook or a fault that the measurement does not clarify, keep `nothing_executable` (`heal_engine._netdiag_refusal`) |
| Route answer | 409 `refused` with `details.reason` = code (like the DHCP pool codes) |
| Plan | The code is also available under `blockers` (next to `insufficient_evidence_sources` and `nothing_executable`) |
| exam | Unchanged. The code just says what's missing; Without measurement there is no candidate. A measured external fault (internet failed) remains with the general `nothing_executable` |
| Freshness | The reason comes from the same collection that `candidate()` just rejected (read once), in plan from the facts of his decision; no additional collection is made (P2-1). The measurement chain is read at the current time of the engine: A measurement that has arrived in the meantime counts |
| Panel | Every rejection and every error of a step appears as a visible note (title, reason, what has to be done; can be closed), under the button of the displayed entry, otherwise at the top of the tab. The buttons remain operable |
| language | German; with a Home Assistant in another language English (`hass.locale.language`, just this note). A code without English text is called with the code |
| No answer | In the event of a timeout or network error, the message says “Result unclear” (it is not known whether the step ran) |
| Not sent | A release whose entry has changed since the dialog was opened is not sent and reports `not_sent_changed` |

**Tested:** `tests/test_heal_preflight_refusal_v15910.py` (Barrel 5 rebuilt with real
Router model, network intelligence and network diagnostics: rejected with
`netdiag_not_measured`, a candidate after the first round of measurements; diagnosis off; measured
disturbance outside; dnsmasq intentionally disabled; Code exactly once in the plan; Code up to 409
the route), `tests/test_sh_panel_fixture_released_c2g.py`
(recorded 409 of the real route in `shFixtureReleased.json`), `shFlow.test.mjs` and
`shReleased.test.mjs` (Note in German and English, location, button can then be operated).
Dev mock `?selfhealingmock=released-preflight` (with `&shlang=en` English): The first click
is rejected, the second one starts.
