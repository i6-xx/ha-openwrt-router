[English](2026-12-01-master-router.en.md) · [Deutsch](2026-12-01-master-router.md)

# Plan: Master router (Wi-Fi networks follow a router)

## Status

- **As of:** 2026-12-02 · **Phase:** P1–P4 done, merged with PR #103, delivered in 1.55.0
- **Branch/PR:** `feature/master-router` (a PR for P1-P4) · Base: `origin/main` @ 6193430 (with "Switch Warnings", PR #101)
- **Completed:** P1 (pure logic), P2 (engine, hook, wiring), P3 (options dialog, texts en/de), P4 (diagnosis, README, CHANGELOG under "Unreleased") · **Open:** P5 (hardware sample, only with release)
- **Blockers:** none. F1–F10 decided (user); two follow-up questions decided by the master on 2026-12-01: manual deviation on the follower only as an attribute `differs`, no repair notice; Confirmation window remains 300 s, check in P5.
- **Next step:** P5 only with explicit approval of the switching test.

## User's wish (literally)

> "I would like to build another feature that if you have several routers, you can choose a "master" router that then controls all the others, e.g. gateway is master, turn off guest WiFi then the guest network is off for everyone. It would be nice if you could then select which routers should follow for master"

## Problem and target behavior

Today every router has its own WLAN switch (`switch.<ssid>_<band>` per config entry). Who that
If you want to switch off guest WiFi throughout the house, you have to switch each router individually or get one
Build group/automation. The following applies: A router becomes the **master** in its options
done, there you select the **following routers** and the **networks (SSIDs)** that should follow.
If you switch such a network on the master, the following routers switch on the same network. Where that
If it doesn't work (router offline, network missing, repair blocked), you can see it on the master switch
and – in the case of genuine errors – as a repair guide; a returning router is followed suit.

**Non-targets (V1):**
- Do not follow services (`dnsmasq`, `firewall`, `network`, `wpad` …) and do not follow entire radios
  (Risk of lockout, see risks). No comparison of SSID names, passwords, channels.
- No display in the topology panel (no frontend build, no `_PANEL_VERSION` jump).
- No permanent enforcement (followers are not “forced back” with every poll).
- No chains (master → follower → follower) and no router that is both master and follower.
- No new entity in V1 (thus no new unique_ids, see F7).

## Acceptance criteria

- [ ] AK1 Options dialog of a router offers "Master for other routers"; if it is on, follows
  second step with multiple selection of the following routers and the networks to be followed. Offered
  only other loaded **router** entries will be displayed (no SNMP switch entries, not the master
  itself, no other masters, no followers of another master).
- [ ] AK2 Switching a selected network on the master via HA switches the same network on all of them
  reachable inferences that have it into the same state; the master switch itself behaves
  The timing and router calls are exactly the same as in 1.54.0.
- [ ] AK3 follower offline / network not available / not switchable (no UCI section) /
  Repair lock / error: is shown for each follower in the attribute of the master switch, in the log
  reported once; offline/error/lock additionally as a repair notice on the master, which is from
  itself disappears as soon as all followers agree.
- [ ] AK4 A follower who has been offline will be on the first successful poll after returning
  the last specified state is drawn (once, maximum age see F3).
- [ ] AK5 No endless loop and no double switching: a follower switching process never triggers one
  further disclosure; The poll after one HA switching process on the master does not trigger a second one
  distribution from; after HA restart, the first poll doesn't trigger anything.
- [ ] AK6 A network that any router in the fleet uses as an **uplink** (STA/client mode).
  cannot be selected as a follow-up network (error in the dialog).
- [ ] AK7 feature off (default): not a single change to poll calls, switching calls and
  unique_ids — `tests/test_wifi_switch_ids_v1492.py` and `tests/test_unique_ids_snapshot_v1494.py`
  remain green unchanged; with feature on also the same 130 unique_ids and the same
  Poll call list.
- [ ] AK8 Every follower switching process runs via `heal_guard.async_manual_action` (lock + on
  Audit entry per router, with the context of the triggering user).

## Findings in the code (verified, status `origin/main` 810654e)

- `switch.py:113–266` – `OpenWrtWifiSwitchEntity`; unique_id `"{entry_id}_wifi_ssid_{uci_section or ifname}"`
  (`switch.py:151–152`). Switch: `api.set_wifi_state(uci_section, enabled)` in
  `async_manual_action(...)`, then `coordinator.async_request_refresh()` (`switch.py:222–266`).
  **No switching occurs without UCI section** (warning only, `switch.py:230–234`).
- `switch.py:57` – `PARALLEL_UPDATES = 1`: one switching action per router at the same time.
- `api.py:2999–3070ff.` – `set_wifi_state`: `uci set wireless.<section>.disabled`, `uci commit`,
  then `reload_wifi(applied_by_commit=True)` (`network.reload`, `api.py:3872–3890`), SSH fallback
  with the UCI blocked. Each call = one commit + one reload per router.
- `api.py:5656–5678` – iwinfo way: `RADIO_KEY_ENABLED: True` (“iwinfo only shows up interfaces”),
  `RADIO_KEY_UCI_SECTION: ""` → such routers are already **not switchable**, and a
  Switched off network is **invisible** there (can never be switched on again).
- `api.py:5696–5757` – `_parse_uci_wireless` (UCI way, according to the v1492 test the way of the real routers)
  returns **no** `RADIO_KEY_MODE` → STA uplinks (“uplink” in the v1492 model) are in
  `wifi_radios` cannot be distinguished from AP networks.
- `api.py:2444–2500` – `_ap_interfaces_from_uci` delivers `RADIO_KEY_MODE` (`mode_uci`) **and**
  `RADIO_KEY_UCI_SECTION`; `coordinator.py:885` always polls `ap_interfaces`,
  `coordinator.py:899` additionally `sta_interfaces` → Mode and uplinks are without new ones
  Router call can be derived from existing coordinator data.
- `const.py:240` – `GUEST_SSID_KEYWORDS = ("guest", "gast", "visitor", "public", "hotspot")`,
  `RADIO_KEY_IS_GUEST` per radio → good preselection of networks.
- `const.py:134` – `is_switch_entry()`: SNMP switch entries are in the same domain and
  must be removed from the follower selection.
- `const.py:667` – `DEFAULT_SERVICES` contains `network`, `firewall`, `wpad`, `dropbear` →
  Allowing consequences would be a risk of lockout.
- `config_flow.py:168–335` – `OpenWrtOptionsFlow.async_step_init`: **a** form, options are
  mixed (`{**opts, **user_input}`), effect directly without update listener and without reload
  (Comment: Update listener collides with Reauth, an error from HA 2026.12).
- `config_flow.py:887–914` – `_write_time_machine_through`: Pattern options across entries.
- `heal_guard.py:500–535` – `async_manual_action(hass, entry_id, action, target, context)`:
  denied during ongoing repair (`HomeAssistantError repair_running`), writes one
  Audit entry, never SSID names in audit.
- `issues.py:110/131` – `async_raise_issue` / `async_clear_issue` present (not persistent).
- `__init__.py:156–171,535` – `entry.runtime_data = OpenWrtRuntimeData(api, coordinator)` →
  Follower API and Coordinator are via `hass.config_entries.async_get_entry(id).runtime_data`
  accessible without touching `api.py`.
- `tests/test_wifi_switch_ids_v1492.py:252–264` – checks unique_ids and exactly one
  `set_wifi_state("lan_5g", enabled=False)` when switching; `tests/test_unique_ids_snapshot_v1494.py`
  – 130 unique_ids of a gateway.
- **Assumption:** `ap_interfaces` does not carry `uci_section` on the iwinfo route (not there anyway
  switchable) – hold in P1 by testing against `full_router_kit.py`.
- **Assumption:** `network.reload` after `uci commit wireless` starts depending on the OpenWrt version
  Whole radio new (all SSIDs on the band briefly gone). Reading cannot be tested, only with one of the
  User shared switching sample.

## Review: How is “the same network” recognized across routers?

| Key | Advantages | Disadvantages |
|---|---|---|
| unique_id / UCI section | clearly per router | Section names are free per router (`guest_2g`, `wifinet2` …) → worthless across routers |
| **SSID alone** | corresponds to "the guest network"; Guest only 2.4 GHz on the master, 2.4+5 GHz on the follower → both off | Master has separated `Home` on 2.4 and 5 GHz: 5 GHz off would switch off both bands on the follower |
| SSID + band strict | precise | Follower with `Gast` on 5 GHz (master only 2.4 GHz) would remain on → contradicts the wish |
| **SSID, band exactly where the master has the band (recommendation)** | Guest case as requested; `Home` 5GHz case precise | one more rule, needs clear display in the dialogue |

Rule (suggestion): If the master switches network *S* to band *B*, a follower switches all of its
**AP** networks with SSID *S* on band *B*; in addition its AP networks with SSID *S* on bands on which the
Master *S* doesn't have it at all. SSID comparison exact (upper/lower case counts, like in WLAN).
STA/Mesh interfaces (mode from `ap_interfaces`, section in `sta_interfaces`) will never
switched. The selected networks are saved as **SSID text** (not as unique_id); will
If the SSID is renamed on the master, the dialog shows the network as "no longer available" (decision, see below).

## User flow (options dialog)

```
Einstellungen → Geräte & Dienste → OpenWrt Router → Gateway → Konfigurieren
  [Schritt init]  … bestehende Optionen …
                  [ ] Master für andere Router (WLAN-Netze folgen lassen)      ← einziges neues Feld
  → Absenden; ist das Feld an, folgt:
  [Schritt follow_master]
     Folge-Router   [x] APclient1 [x] AP3 [x] AP4 [ ] AP5 [x] AP6
                    (nicht angeboten: SNMP-Switch, andere Master, Folger anderer Master,
                     deaktivierte Einträge – als Hinweistext genannt)
     Netze          [x] Gast (2,4 GHz)   [ ] Home (2,4 GHz)  [ ] Home (5 GHz)  [ ] IoT (5 GHz)
                    (Vorauswahl: Netze mit is_guest; Uplink-Netze werden abgelehnt)
     Vorschau       „Gast: vorhanden bei AP3, AP4, AP6 · fehlt bei APclient1 · nicht schaltbar: —"
     [ ] Folger jetzt einmal an den Master angleichen            (F6)
  → Fehler im Dialog: kein Folger gewählt / kein Netz gewählt / Uplink-Netz gewählt /
    Router ist bereits Master oder Folger eines anderen Masters.
```

Switch off: Uncheck “Master for other routers” → Follower list remains saved, but works
not (simply switch on again). Nothing changes in terms of options on the follower entry; be
WLAN switch shows in attribute `follows: "Gateway"`.

Why tick + second step instead of menu: `init` is now a single form; a renovation
to the menu would be an intervention in the options structure (risk trigger) and would be parallel to the
Package in `strings.json` collide. One field + one new step is additive.

## Data model

**Options on master entry** (additive, no config entry version change, no migration):

| Key | Type | Default | Meaning |
|---|---|---|---|
| `follow_master_enabled` | bool | `False` | Feature on this router on |
| `follow_followers` | list[str] | `[]` | `entry_id`s the follow router |
| `follow_networks` | list[str] | `[]` | SSIDs that follow |
| `follow_catch_up` | bool | `True` | Follow up with followers who were offline (F3) |

The only source of truth is the Master Entry; Follower entries are **not** described (no
Write-through like with Time Machine → no option changes to external entries). Deleted
or unloaded follower IDs are skipped at runtime and removed the next time you save.
Downgrade: older versions ignore the keys; the merge `{**opts, **user_input}` keeps them.

**Runtime** (`hass.data[DOMAIN]["follow"]`, one `FollowController` per HA instance, not persisted):

```python
@dataclass(frozen=True)
class FollowTarget:          # follow_model.py, reine Logik
    follower_entry_id: str
    uci_section: str
    ssid: str
    band: str

class FollowResult(StrEnum): # je Folger und Netz
    OK, UNCHANGED, OFFLINE, NOT_PRESENT, NOT_SWITCHABLE, REFUSED_BUSY, FAILED, PENDING

class FollowController:      # follow_engine.py
    last_commanded: dict[tuple[master_id, ssid, band], bool]   # Kantenerkennung/Dedup
    last_seen_master: dict[tuple[master_id, ssid, band], bool] # für Poll-Kanten (F2)
    pending: dict[(follower_id, uci_section), (bool, timestamp)] # Nachziehen (F3)
    results: dict[master_id, dict[follower_id, dict[ssid, FollowResult]]]
```

After HA restart: no follow-up from the old run; the first poll only sets the basis. One
pure **read** test “do the followers agree with the master?” runs with every master poll
from Coordinator data (no router call) and fills attribute + repair note.

## Components and data flow

```mermaid
flowchart LR
  U["Nutzer: switch.gast_2_4_ghz (Gateway)"] --> S["switch.py: async_turn_off"]
  S --> G1["heal_guard (Master)"] --> A1["api.set_wifi_state (Master)"]
  S -- "nur bei Erfolg, Hook 1 Zeile" --> F["follow_engine.FollowController.async_propagate"]
  F --> M["follow_model.match_targets (rein)"]
  F --> G2["heal_guard (je Folger)"] --> A2["Folger-api.set_wifi_state (vorhandene Methode)"]
  F --> R["Folger-Coordinator.async_request_refresh"]
  C["Master-Coordinator Poll"] -- "Listener (F2)" --> F
  CF["Folger-Coordinator Poll"] -- "Listener: zurück online → Nachziehen" --> F
  F --> X["Attribut am Master-Schalter · Log · Reparaturhinweis"]
```

**Affected modules:**

| File | Change | Risk of conflict with “switch warnings” |
|---|---|---|
| `follow_model.py` (new) | SSID/band mapping, AP filter, uplink detection, master/follower validation none |
| `follow_engine.py` (new) | Controller: Passing, Edges, Trace, Results, Issue | none |
| `switch.py` | after a successful `set_wifi_state` a call `follow_engine.async_after_manual_switch(...)`; Attributes `follow`/`follows` (in `_unrecorded_attributes`) | low |
| `__init__.py` | Create controller during first router setup, log listener on/off for each entry (`entry.async_on_unload`) | low |
| `config_flow.py` | a field in `init`, step `follow_master` | low (elsewhere) |
| `const.py` | `OPTION_FOLLOW_*`, Defaults | low (block at end of file) |
| `diagnostics.py` | Section `follow` (entry_ids, results; SSIDs masked as usual) | none |
| `strings.json`, `translations/en.json`, `de.json` | Options step, error, issue `follow_out_of_sync`, exception texts | **yes** → last, after rebase |
| `issues.py` | **not** change; `async_raise_issue`/`async_clear_issue` import only, issue ID helper in `follow_engine.py` | avoided |
| `api.py`, `coordinator.py` | **no change** | — |

Poll cost: **0** additional router calls (existing coordinator data only).
Switching costs: one `set_wifi_state` per follower and affected network (uci set + commit + reload),
just like a manual click on the follower.
ACL change: no (same rights as the existing WLAN switches).

## Switching process (including errors)

1. User switches "Guest (2.4 GHz)" on the master → existing path remains unchanged (lock, audit,
   `set_wifi_state`). If the master call fails (Exception or `False`) → **no** propagation.
2. Success → Hook checks: Master feature on and SSID in `follow_networks`? Otherwise end (feature off =
   a dict lookup, no behavior new).
3. Controller notices `last_commanded[(master, ssid, band)] = enabled` and starts forwarding
   as a background task (`entry.async_create_background_task`): the master switch returns so quickly
   back like today.
4. For each follower (for order see F8: recommended one after the other with a short break):
   - Entry not loaded / `runtime_data` missing / last poll failed → Set `OFFLINE`, `pending`.
   - `match_targets` empty → `NOT_PRESENT` (no error, no issue).
   - Hit without UCI section (iwinfo path) → `NOT_SWITCHABLE` (Issue because user has to act).
   - Hit already in target state → `UNCHANGED`, no router call.
   - otherwise ever hit `async_manual_action(hass, follower_id, WIFI_ENABLE|DISABLE, TARGET_WIFI, context)`
     + `follower_api.set_wifi_state(section, enabled=…)`, timeout per follower (e.g. 45 s);
     `HomeAssistantError repair_running` → `REFUSED_BUSY` + `pending`; other exception/`False` → `FAILED`
     + `pending`; Success → `OK`, then `async_request_refresh()` of the follower.
5. Results into the `follow` attribute of the master switch, one log line per propagation
   (Info if successful, warning with number per result, without SSID/IP in plain text according to masking rules).
6. Issue `follow_out_of_sync_<master_entry_id>` (warning) as long as a follower `OFFLINE`, `FAILED`,
   `REFUSED_BUSY` or `NOT_SWITCHABLE` has **or** the read test has a deviation without an open one
   `pending` finds; disappears if there is a match.
7. **Follow up (F3):** Follower coordinator reports successful poll and there is `pending` younger than
   the maximum age → switch once (step 4 for this follower), then delete `pending`. Switches
   If the user creates the follower himself in the meantime, `pending` is discarded (user has decided).
8. **Edge from router (F2):** Master poll shows a different state than for a selected network
   `last_seen_master`, **and** the new state ≠ `last_commanded` → pass on as from step 3,
   Context without users (“system” audit). First poll after start/option change only sets
   `last_seen_master`. Master network `unavailable`/`None` is not an edge.

**Loop protection (structural):** Followers cannot be masters (validation in dialog and
checked again at runtime); Follower switching operations of the controller do not go through the
Switch hook, but directly via the Follower API; the hook in the switch is only for master entities
active. `last_commanded` prevents double transfer after switching on your own. Additionally
Lock per master: a transfer is running, a new one replaces the old one (last command wins, old one
Task is aborted, not parallel).

## Alternatives

| option | Advantages | Disadvantages |
|---|---|---|
| A HA switch group (helper "Group → Switch") from all guest switches | today without code; HA standard | maintain manually for new routers/SSIDs; Group state ≠ master state; no passing on changes directly to the router (LuCI); no dragging; no response as to which router failed; the usual master switch does not control |
| B Automation/Blueprint “when master switch changes → switch follower” | flexible, without integration | same care disadvantages; Uplink protection, repair lock and tightening are missing; Template logic required for SSID/band |
| **C integration feature (recommendation)** | Automatic assignment via SSID, even for new routers; uplink protection; Block/audit like every click; tightening; status visible; Operation remains the familiar switch on the gateway | Code + Care; Logic across multiple routers (risk triggers) |

**Recommendation:** C – the user wants exactly the “Gateway switch controls all” operation
selection of followers; Group/automation cover the normal case, but not offline followers,
Router-side changes and uplink protection. In the README A is mentioned as a solution without a feature.

## Risks and Compatibility

- **Wi-Fi interruption throughout the house:** every `set_wifi_state` does `network.reload`; if that
  When the radio restarts, all clients on the band briefly lose their connection - at the same time
  Share on all routers throughout the house at the same time. Antidote: Follow along one after the other
  Pause (F8). Assumption to check with hardware sample.
- **Lock out:** If a network is selected via which a router is connected via WLAN (APclient1
  is a client router according to the name), you switch off its uplink and HA can no longer reach it,
  to take it back. Antidote: AK6 (uplink networks not selectable), STA/Mesh interfaces
  never switched, services/radios are non-target.
- **iwinfo way:** Routers without a UCI section cannot be switched and show switched off networks
  not at all → `NOT_SWITCHABLE` + Issue; never say "OK".
- **Radio off:** If the wifi device is deactivated, the network remains off despite `disabled=0`
  (`api.py:2488–2489` also evaluates Device-`disabled`). Read check then reports deviation → Issue.
- **unique_id/Registry:** no new entity, no changed unique_id; Attributes just change
  with the feature switched on. Validation through both snapshot tests (feature off **and** on).
- **Multiple Router / Config Entries:** SNMP switch entries, disabled and not loaded
  Entries, deleted followers, reload of a follower during transfer (entry unloaded → `OFFLINE`).
- **Self-Healing:** Passing uses the same lock; the engine is only an observer in 1.54.0.
  A healing later may not “repair” the guest WLAN that was deliberately switched off (note for phase 7).
- **HA floor** (`hacs.json`: 2026.2.0): `SelectSelector(multiple=True)`, `entry.async_create_background_task`
  and issue registry are available there – no hurdle.
- **Parallel package:** Conflicts only in `strings.json`/`translations/*.json`; therefore there last
  and work in a contiguous block, after rebase to the status with "switch warnings".
- **Privacy:** SSIDs are network data → mask in Diagnostics (`core_masking`), in
  Audit never (existing rule in `heal_guard`), only number/role in the log.

## Test strategy

**Local (`scripts/checks.py`, ruff + pytest):**
1. `tests/test_follow_model.py` (pure, fast): Assignment rule including guest only 2.4 GHz on the master
   / 2.4+5 GHz on the follower, `Home` 2.4/5 separated, SSID large/small, network missing, STA-`uplink` with
   same SSID is never target, iwinfo radios without section → `NOT_SWITCHABLE`, validation
   (no master as a follower, follower of only one master, SNMP entries out), uplink SSID detection.
2. `tests/test_follow_engine.py`: Sharing to 3 followers with mixed results (OK, offline,
   missing, `repair_running`, Exception, Timeout); Master error → no propagation; Dedup (Poll after
   switching on your own doesn't trigger anything); first poll after start triggers nothing; Router Edge with F2;
   Retightening after return, discarded after manual follower switching, expired after maximum age;
   “last command wins”; Issue open/close; no follower switching process reaches the switch hook (loop).
3. Add `tests/test_config_flow.py`: field in `init`, step `follow_master`, selection lists,
   Error, merge preserves all other options, feature off = form as before plus one field.
4. **unique_id snapshot** (CLAUDE.md "Lessons from 1.49.x"): in `tests/test_unique_ids_snapshot_v1494.py`
   a variant with `follow_master_enabled=True` + followers/networks → **same 130 unique_ids**;
   Add note to docstring (feature does not create entities). File otherwise unchanged.
5. **Recorded Router Call History:**
   - `tests/test_wifi_switch_ids_v1492.py` remains unchanged green (poll list 1.47.1, on
     `set_wifi_state("lan_5g", enabled=False)` when switching).
   - new `tests/test_follow_calls_v155.py`: Gateway + two followers from `tests/full_router_kit.py`
     (true to rpcd: `iwinfo info {}` → status 2, no `network.wireless`), poll with feature on →
     **Poll call list for each router identical** to the list with feature; Guest on the master from →
     Master calls identical to 1.54.0, exactly the calls of a manual click per follower
     (`uci set`, `uci commit`, `network.reload`), recorded once with the 1.54.0 code and as
     Constant held (like `EXPECTED_1_47_1`).
6. Diagnostics test: Section `follow` without plain text SSID/IP.

**CI:** tests (Py 3.13/3.14), hateproof, hacs after PR creation.

**Hardware:** reading in advance (only with user consent for access, no writing):
`uci show wireless` per router (which routers have the guest SSID, which route, which uplinks).
A real switching test (guest WLAN off/on via the fleet) changes the router status → **only after
express release of exactly this action**, with return path “master switch back on” or
`uci set wireless.<sec>.disabled=0; uci commit; wifi reload` per router. Without release: named
Validation gap in PR.

**Review:** independent review mandatory (large, risk trigger “logic across multiple routers”,
“Structure of Options”).

## Package splitting

Start only after merging the “Switch Warnings” package; each package a PR of current `origin/main`.

| ID | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|
| P1 | Pure logic: mapping, AP/uplink filters, validation | `follow_model.py`, `tests/test_follow_model.py` | – | S | Tests 1 green, no other files touched |
| P2 | Controller without UI: propagation, results, tracing, edges, issue helpers; Hook in `switch.py`, wiring in `__init__.py`; Options constants | `follow_engine.py`, `switch.py`, `__init__.py`, `const.py`, Tests 2/4/5 | P1 | M | Tests 2, 4, 5 green; v1492 and v1494 tests unchanged green; Feature not accessible without options |
| P3 | Options dialog + texts (en/de) + issue/exception texts | `config_flow.py`, `strings.json`, `translations/en.json`, `translations/de.json`, Test 3 | P2, Rebase on "Switch Warnings" | M | Test 3 green, hate-proof green, de/en complete |
| P4 | Diagnostics, README (incl. alternative switch group), CHANGELOG, version 1.55.0 (suggestion) | `diagnostics.py`, `README.md`, `CHANGELOG.md`, `manifest.json` | P3 | S | Test 6 green; Document checked against code |
| P5 | Hardware sample (only with release) + registry check after release | – | P4 | S | Log with command and return path in changelog |

P1 and P2 can be built before merging "switch warnings" (no shared files
except possibly `const.py` end); P3 strictly according to this.

## Open questions for the user

**Q1 – What follows?**
- (a) only guest networks (automatically detected)
- (b) freely selectable WLAN networks of the master, guest preselected **← recommendation**
- (c) additionally entire radios and services
Reason: (b) covers “guest from” without additional effort and allows e.g. B. an IoT network; (c) contains
Risk of lockout (`network`, `firewall`, uplink radio).

**Q2 – When will it be passed on?**
- (a) only if you set the master switch to HA
- (b) additionally, if the network changes directly on the master (LuCI, schedule on the router), detected during poll **← Recommendation**
- (c) permanent: Followers are forced to the master state with every poll
Reason: (b) keeps the fleet the same, even if switching is done on the router itself; loops are
excluded (followers are never master, dedup via “last command”). (c) fights against everyone
conscious individual switching process.

**F3 – Follow-up router offline: follow suit?**
- (a) no, just report
- (b) yes, for the first successful poll after returning, no more than 24 hours old **← Recommendation**
- (c) yes, without age limit
Reason: otherwise the guest network will remain on exactly there after an AP restart; the border prevents
that a router that has been dead for days suddenly switches off later.

**F4 – Reporting problems?**
- (a) only attribute on master switch + log
- (b) additional repair notice for offline/error/lock/cannot be switched, disappears by itself **← Recommendation**
- (c) additional persistent notification of each failure
Reason: Repair instructions are HA standard, loud and self-healing; "Network is missing from the follower" is
no error and produces no notice.

**F5 – Switch followers individually by hand?**
- (a) permitted; The next time the master is changed, the adjustment will be made again **← Recommendation**
- (b) allowed, but immediately reset
- (c) locked (error message on the follower switch)
Reason: (a) allows exceptions (e.g. guest in the garden house), without fighting with the user; the
Master switch shows "different" in the attribute.

**Q6 – Adjust immediately during setup?**
- (a) no, only the next time the master switches
- (b) by checking “adjust now” in the dialog, by default from **← Recommendation**
- (c) always immediately
Reason: Saving the dialog shouldn't turn anything off unexpectedly; If you want it, check the box.

**F7 – Status display as a separate entity?**
- (a) no, only attributes on the existing WLAN switches + diagnostics **← recommendation**
- (b) one diagnostic sensor "Following status" per master (new unique_id, snapshot test is expanded)
- (c) Display in the topology panel (frontend build)
Reason: (a) does not change unique_ids (lessons learned from 1.48.0) and does not need a frontend; (b)/(c) possible later.

**F8 – Sequence for switching the followers?**
- (a) all at the same time (fastest effect)
- (b) one after the other with a pause of approx. 5 s **← Recommendation**
- (c) one after the other, pause in the dialogue can be set
Reason: every switching triggers `network.reload`; At the same time, the WLAN can be used throughout the house
break away briefly, clients can switch to another AP one after the other.

**F9 – Multiple masters?**
- (a) exactly one Master in the fleet
- (b) multiple masters allowed, each router follows at most one master, one master follows no one **← Recommendation**
- (c) any, including chains
Reason: (b) costs the same test as (a), allows e.g. B. a second house/building with its own
Masters; Chains/cycles remain excluded.

**Q10 – Assignment of networks across routers?**
- (a) SSID only (all bands of the follower)
- (b) SSID + band strict
- (c) SSID, exactly where the master has the band, otherwise SSID-wide **← Recommendation**
Reason: see evaluation table; (c) turns off “guest off” everywhere and switches off when disconnected
`Home` 5 GHz network does not accidentally use 2.4 GHz.

## Decisions (proposal, made in plan)

- 2026-12-01 – No intervention in `api.py`/`coordinator.py`; Followers will be informed about the existing ones
  `set_wifi_state` switched, mode/uplinks from existing `ap_interfaces`/`sta_interfaces` –
  zero new router calls in the poll, existing call lists remain valid - scheduler.
- 2026-12-01 – Only source of truth = Options of the master entry, no write-through in sequence –
  fewer registry/options interventions, easier way back (check mark off) – planner.
- 2026-12-01 - Networks are stored as SSID text, not unique_id - section names are
  different per router – planner.
- 2026-12-01 - `issues.py` is not changed, only imported - Avoid conflict with "switch warnings" - Scheduler.
- 2026-12-01 - Maintenance mode (Network Intelligence) does not block propagation; only those
  Self-Healing Lock (`heal_guard`) does this - Maintenance suppresses messages, not actions - Scheduler.
- 2026-12-01 – Version proposal 1.55.0 (new feature, additive) – Planner.

## Test protocol

- 2026-12-01 `docs/master-router-plan` @ 810654e - code read only; no tests, no hardware, no HA.
- 2026-12-01 `feature/master-router` (P1+P2 @ 810654e) – ruff green; full suite py3.13 and py3.14: 12900 passed, 2 skipped, 2 xfailed (previously 12834); v1492/v1494 unchanged green. No hardware, no HA.
- 2026-12-01 `feature/master-router` (P1–P4, rebased on 6193430) – Tests 1–6 available (`test_follow_model`, `test_follow_engine`, `test_follow_options`, `test_follow_ids_v155`, `test_follow_calls_v155`, `test_follow_diagnostics`); Full suite results in PR. No hardware, no HA.
- 2026-12-02 Review round for PR #103: seven findings fixed (one commit each): only networks with known AP mode, uplink memory per entry (store `openwrt_router.follow_uplinks`), reevaluation in the follower poll, reload of the master → open commands become follow-up orders, router change in the 300 s window, pause also in between Commands, unloaded followers remain in the dialog. No hardware, no HA.
