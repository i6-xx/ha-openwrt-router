[English](2026-12-06-self-healing-c2-schreibweg.en.md) · [Deutsch](2026-12-06-self-healing-c2-schreibweg.md)

# Plan: Self-Healing Package C2 – the writing path

<!-- Ablage: docs/plans/2026-12-06-self-healing-c2-schreibweg.md · eigener Doku-PR nach der
     Freigabe; spätere Paket-PRs aktualisieren den Status-Kopf. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens. -->

## Status

- **Status:** 2026-12-06 · **Phase:** released (user, 2026-12-06), all packages built,
  Completion of C2-H in progress · Wave 1 in release 1.59.0, C2-F in 1.59.1, C2-D1/D2/E and bars
  (#131, #133, #134, #135) merged in 1.59.2 with bar AUS, C2-G (#138), in none yet
  Release. **The latch stays closed.**
- **Release:** The master asked the user “Do you give the C2 plan with the five
  Recommendations free?” presented. User's answer verbatim on 2026-12-06: “Yes, release like that”.
  This means that E1–E5 have been decided according to the respective recommendation (section “Decisions E1–E5”).
- **Branch/PR:** Plan on `claude/self-healing-c2-plan-1d5ff5` (Doku-PR #119) ·
  Implementation per package on `feature/self-healing-c2-<paket>` from `origin/main` · Basis: v1.58.1
- **Done (merged, release 1.59.0):** Plan (#119) · C2-A typed router call (#124,
  still without caller) · C2-B memory minor 3 (#122) · C2-C fact source, `plans` with block
  `preflight` (#125). Further just observe.
- **Done (merged, release 1.59.1):** C2-F (#129): own audit module name
  `self_healing_manual` (K1-7), rings 1200 or 500 + 800, security veto from `warning` (K1-6,
  moved here from C2-C). K1-4 not converted, migrates to C2-H.
- **Done (merged, release 1.59.2):** C2-D1 on `feature/self-healing-c2-d1` (PR #131). In it:
  - P2-2 from the review of #125 solved: At `in_maintenance`, `breaker_open` and
    `concurrent_repair`, the stricter engine and source value (`heal_engine._stricter`) applies.
  - `heal_executor.py` is the only place that calls `restart_service_typed`. That checks
    static test.
  - The engine entries are preflight, approve, reject, cancel, escalate, set_mode and
    release_hold.
  - The process up to one call: backup → first preliminary check → guard request → release →
    last preliminary check → `authorize`+`consume` → permanent EXECUTING → call.
  - E3 on the release path only for `service.restart`. Fact `session_access` (E2, volatile).
  - `call_result` is in the audit, not in the bus event.
  - The write path remains **switched off**: `WRITE_PATH_AVAILABLE` and `EXECUTABLE_IN_RELEASE`
    are unchanged, every entry rejects with `no_write_path`. Only tests open it
    Patching both constants.
- **Decisions in C2-D1:**
  - **The candidate becomes its own record.** `action_type` is a fixed field, a
    So `observe.evaluate` data record cannot become `service.restart`. The Observe dataset
    closes with `superseded_by_candidate`. As long as the candidate is open, this prevents
    Duplicate lock the storage a new Observe data set. Afterwards it is created for them
    Period again.
  - **The first pre-check is considered `clear`,** if only `approval_valid`/`no_approval`
    blocked (the release is not yet available).
  - **Backup:** If the ability `config.backup` `unavailable` (option off), will
    `backup: not_available` set. Otherwise there is a backup with a total deadline of 420 s. A
    Failure results in CANCELLED `backup_failed`.
  - **Admin steps** run via guard action `self_healing.decide` (MUTATING, only
    admin user). The release runs via `self_healing.service.restart` (CRITICAL, checksum
    = `binding_hash`).
- **Open for C2-D2:** Plan verification (VERIFYING → final state with `apply_outcome`),
  Restart check after HA restart, circuit breaker confirmation by an admin
  (`hx.acknowledge` without store function), release of the fleet hold, rate limitation of the
  Preliminary check, double check `loop_verdict` before the permanent step in the engine (today
  checks the memory alone) and `consumed_unused` as its own audit entry (today counter and
  Log).
- **Fixed from review of C2-D1:**
  - **P1-1:** A switch to Observe or a hold during the permanent step stops
    the call now. A check immediately before the call then results in FAILED `rejected`
    `mode_changed`.
  - **P2-2:** In every entry, the caller is first checked as an admin user.
  - **P2-4:** No record gets stuck in APPROVED.
  - **P3-5:** The ticket is built before the permanent step.
  - **P3-7:** The executor catches any write errors.
- **Open for C2-E/C2-D2:**
  - P2-3: Check “saved configuration unchecked” (E3) as `acknowledged`
    `approve` with the route, and record the confirmation.
  - P3-6: `write_seq` in the ticket.
  - P3-8: `set_mode` only for loaded routers.
- **Done (merged, release 1.59.2):** C2-D2 on `feature/self-healing-c2-d2` (PR #133). In it:
  - **Verification:** VERIFYING is assessed on the engine clock (300 s) with `heal_verify`,
    at the earliest after 600 s, at the latest up to 3600 s (+480 s with late clarification). Because the beat
    does not hit the end of the window, the engine then schedules two checks (60 s before and 30 s after
    the end) and judges the last snapshot from the window
    (`VERIFY_END_LEAD_S`/`VERIFY_END_LAG_S`, in memory only).
  - **Before snapshot** with the permanent step after EXECUTING (`verify.before`).
  - **Final state and `apply_outcome` in a permanent letter**
    (`async_apply_durable_end`). If writing fails, the record remains in
    VERIFYING and is terminated again on the next cycle.
  - FAILED is not a final state: FAILED is written permanently, then
    FAILED → ESCALATED `failed_no_rollback` (there is no rollback).
  - **“Unknown” is never success:** `cannot_tell` and “not judged in time”
    (`verify_overdue`) end in MANUAL_RECOVERY_REQUIRED. An unknown `call_result`
    counts as `inconclusive`. An interrupted data set (HA restart) only ends in MANUAL
    or ESCALATED and will never be credited to the promotion.
  - **Restart:** At startup and every cycle, the engine reassesses VERIFYING, without
    call again. Without a saved start time, the window starts at first glance
    the restart.
  - **E3:** `async_approve(..., config_acknowledged=True)` is mandatory (otherwise
    `config_not_acknowledged`). The confirmation is given as reason `approved_config_acknowledged`
    in history (P2-3 from the review of C2-D1).
  - **Write path open:** `WRITE_PATH_AVAILABLE = True`, `EXECUTABLE_IN_RELEASE` =
    `observe.evaluate` + `service.restart` (dnsmasq only). It can only be reached via the
    Engine entry points. A route, service or entity for this only exists with C2-E.
  - **Maintenance is critical on the release path** (`_c_maintenance_window_ok`, stricter than
    §6, Conditions of the Master).
  - Testing the productive source `MemoryExecutionSource` with the real playbook
    `dns_recovery` (`tests/test_heal_c2_facts.py`).
- **Delivery bar (C2 bar):** Branch `feature/self-healing-c2-release-gate` (PR
  #135, merged, release 1.59.2 with bar OFF). `heal_engine.WRITE_PATH_RELEASED: Final = False` is a code constant, not one
  option, and no route and no user can reroute it at runtime. As long as it's off:
  - Every writing route rejects every call with 403 `write_path_not_released` before
    Body, rights or audit can be touched.
  - Any engine entry (mode, pre-check, approval, decline/cancel/escalate,
    Hold release) rejects with the same code.
  - The check directly before the router call also blocks.
  - Reading routes, watching, entities and storage remain unchanged.
  - **Condition for opening:** only after hardware acceptance with the user and only with his/her
    set explicit release to `True`. The test `test_the_latch_is_off_by_default`
    maintains the standard.
  - **Review of the deadbolt:** no bypass, no P0-P2. Open to C2-G:
    - Reading answers continue to report `write_path: true` even though the latch is closed.
    - `plan_for` does not show `write_path_not_released` as a blocker.
    - A saved APPROVAL cannot be reset to Observe when the lock is locked.
      This only affects developer installations because #134 was never shipped.
    - The executor does not check the bolt himself. Today the gate that is handed to him locks
      will.
- **Done (merged, release 1.59.2):** C2-E on `feature/self-healing-c2-e` (PR #134). In it:
  - **Write routes for admins only** under `/api/openwrt_router/self_healing/`: `POST settings`
    (`router_id`, `mode` observe|approval; E1: Default remains Observe), `POST
    actions/{id}/preflight|approve|reject|cancel|escalate`, `POST holds/release`. Test sequence:
    403 Non-admin (even if the panel is open to everyone) → 403 `token_type_not_allowed`
    → 410 Module off → 503 Engine missing → Body maximum 4 KiB, only known keys.
  - **E5/P3-1:** Every engine entry requires `token_type`; only `normal` (browser session)
    applies, a long-lived token will be rejected. The route reads the type from the refresh token
    the request and checks that it belongs to the user.
  - **E3:** `approve` requires `binding_hash`, `preflight_fingerprint` and
    `acknowledged: ["saved_config_is_running"]`, otherwise 400.
  - **E4:** A release applies to exactly one version. Duplicate or parallel releases
    lead to exactly one call.
  - **P3-6:** The ticket carries `write_seq` and `attempt_no` of permanent EXECUTING. The
    Executor only calls if both match the saved status (`ticket_not_bound`).
  - **P3-8:** `set_mode`, pre-check and release for loaded routers only
    (`router_not_loaded`).
  - **P3-4:** Immediately before the call, the engine synchronously checks maintenance (data record and
    Network Intelligence), Circuit Breakers (Saved and Loop View) and
    Security veto. An unknown status also blocks (`maintenance_unknown`,
    `loop_view_unknown`, `security_unknown`; Review P3-2).
  - **P3-2 (Master decision):** A call never sent (lock, no API object,
    `api_closing`, `busy`, `auth_backoff`, `login_failed`) gets the reason
    `call_not_sent_<code>`, ends as ESCALATED `call_not_sent` and **doesn't** count for the
    Circuit breaker. A sent call with an unclear outcome continues to count strictly.
  - **Audit:** Any rejected admin request will be recorded as `self_healing.admin_step_refused`
    (mandatory type, never deduplicated); The guard audits successes. 410 and 503
    are not audited (module off or not ready). No MAC, IP or hostnames.
  - **Deviations from plan:** no `Idempotency-Key` header (the engine is itself
    idempotent), body limit 4 KiB instead of 8 KiB, circuit breaker and stuck confirmation
    only with C2-H.
- **From the security review of C2-E** (no P0-P2): fixed P3-2 (gate locks on
  unknown status) and P3-6 (the route requires the checkmark itself, `acknowledged: []` → 400).
  Open to C2-H: P3-1 a repeated `approve` (`already_approved`) is not audited;
  P3-3 allows an executor rejection after permanent EXECUTING (e.g. `ticket_not_bound`).
  the data record in EXECUTING (hardly accessible); P3-4 the engine checks the token type
  not yourself (just the route); P3-5 duplicate JSON key silently accepts `read_body`.
- **Open for C2-G/H to C2-E:** Tab display and operation of the routes (C2-G), German text
  for `unknown_action` only fits the catalog meaning, `release_mode` in `GET settings`
  outdated; Circuit breaker confirmation, release of fleet hold via stuck,
  Pre-check rate limiting, `loop_verdict` double check, `consumed_unused` as
  Audit entry (C2-H).
- **Done (merged, not yet in a release):** C2-G on `feature/self-healing-c2-g` (PR
  #138, merged after 1.59.2). In it:
  - **Reading routes:** You report the bar (`write_path_released`; `write_path` only to
    built-in and released writing path), the viewer (`viewer {admin, session}`) and
    Router names. The names come from the device or entry, only go to admins, and values,
    that look like addresses, hostnames, or IDs are discarded.
  - The diagnosis reports the latch in the same way. `plan_for` shows `write_path_not_released` as
    Blockers.
  - **Tab:**
    - The note above is honest and without any version promises.
    - Routers appear with names.
    - Mode per router.
    - Pre-check and escalation blocks.
    - The pending release shows all decision data: router, action, occasion,
      Pre-check, backup, what happens, no rollback.
    - Mandatory check mark and confirmation dialog: focus trap, Esc, first focus on
      “Cancel”. It is only sent if the data record, state, hash and fingerprint are still there
      fit.
    - “Manual restore required” appears as an alarm. Unknown is never green, and
      Status is never just color.
  - **Lock closed or no admin:** no controls, just the note “Repairs are in
    “This version has not yet been activated”.
  - POST is only available in `shWriteApi.ts`.
  - **Texts:** Each code from pre-check, escalation and routes has a German text.
    `shCodes.json` is pulled from the Python source code and matched by the test.
  - **Mocks:** `?selfhealingmock` (bolt closed), `=released`, `=released-user`, `=error`,
    `=empty`.
- **Open for C2-H to C2-G (processed in C2-H, see below):**
  - Buttons for hold release, cancel, escalate and circuit breaker confirmation in the tab.
  - Hide or mark the release button as long as circuit breaker, hold or
    Fleet pause blocks execution anyway. Today there is a rejection from the server.
  - The executor does not check the bar itself (see bar review).
  - Reset saved APPROVAL when the lock is pulled (developer installations only).
  - **From the hardware acceptance from 2026-12-06** (reboot ran on an AP, return 0,
    Interruption less than 1 s, then stable; not documented: reaction of integration and
    Gateway):
    - Adjust the duration estimate in the catalog (5 s) to the measured value.
    - `acl_granted=False` means “not allowed by the integration ACL file”. That's correct; The authorization comes via the rpcd login (fact `session_access`, E2, none
      ACL change).
    - The action should only be suggested on routers on which dnsmasq really supports DHCP
      or DNS for clients. Today the pre-check does not check for an active DHCP pool.
    - `enabled=false` locks according to code (`service_disabled_on_purpose`), unknown locks
      also (`service_enabled_unknown`). This has not been tested on real poll data.
- **In progress:** C2-H on `feature/self-healing-c2-h` (PR follows, not merged; bar remains
  to, no new entity and no new unique_id). In it:
  - **New Admin Steps** (Route, Engine Entry, Guard `self_healing.decide`, Audit
    `self_healing.admin_step_done`):
    - Confirm circuit breaker: `POST breakers/acknowledge` with `router_id`, `action_type`
      and `component`.
    - Resolve fleet hold: `POST holds/release` with `{fleet: true}`. Exactly one of
      `router_id` and `fleet` must be in the body.
    - Solve hanging record: `POST actions/{id}/release-stuck`. Only allowed in
      EXECUTING, VERIFYING and ROLLING_BACK, and only if the step in this engine
      no longer runs. The data record is then set to MANUAL_RECOVERY_REQUIRED, and the
      Router remains on hold.
  - **Pre-check rate limit:** one per router and 30 s (guard action
    `self_healing.preflight`). Above this the route responds with 429 `rate_limited`, reason
    `preflight_rate_limited`.
  - **`loop_verdict` double:** The engine asks the loop view before redeeming the
    Release itself. If it is unknown, it aborts with `loop_view_unknown`. This will
    nothing redeemed and nothing consumed.
  - **Audit:** `self_healing.approval_consumed_unused` is a separate mandatory entry
    Counter remains. A repeated `approve` will appear as `self_healing.approval_repeated`
    audited (P3-1 from the review of C2-E).
  - **K1-4:** `self_healing.` is in `core_models.MODULE_EVENT_PREFIXES`. The pressures are running
    since C2-F under `self_healing_manual.`.
  - **More P3:**
    - The executor checks the bolt itself (`ExecutionRefused.NOT_RELEASED`).
    - An executor rejection after permanent EXECUTING ends as FAILED
      `call_not_sent_<code>` and then ESCALATED, without hold and without the circuit breaker
      counts (P3-3 from the review of C2-E).
    - Duplicate JSON keys give 400 `duplicate_key` (P3-5). That sits in
      `security_views.read_body` and therefore also applies to RF, time travel and
      Traffic routes.
    - The token type has already been checked in the engine (P3-4, confirmed). `release_mode` is
      cleaned up since C2-G.
  - **New reading field `plans[].blocked_by`:** the blockers that require execution anyway
    stop. This allows the tab to hide the share button.
  - **Hardware acceptance:**
    - New pre-check DHCP pool, fact `dhcp_pools_active` from the existing one
      `uci get dhcp` of the poll (no new router call). 0 → `no_active_dhcp_pool`,
      unknown → `dhcp_pool_unknown`. Both lock.
    - A suggestion only arises if there is at least one known pool.
    - Interruption estimate drops from 5s to 2s.
  - **Texts and documentation:** “from 1.54.0” is removed from `heal_*.py` and `docs/self-healing.md`.
    `docs/self-healing.md` has the new section 18 “The C2 writing path at a glance”.
- **Decisions in C2-H:**
  - **Estimate 2 s instead of 5 s:** The AP measured under 1 s (stop and start in the same time
    second). 2 s leaves double buffer because the gateway is not measured. The estimate
    is only a display and risk classification; it does not make the review any shorter.
  - **The review window remains** (`VERIFY_SETTLE_S` 600, `VERIFY_CLEAR_HOLD_S` 300,
    `VERIFY_MAX_WAIT_S` 3600):
    - “Stable over two polls” is fulfilled. Settle covers at least 60, 120 and 300 s
      two polls, clear hold at 60 and 120 s. An invariant test records this.
    - A shorter window would gain nothing and would only lower security.
    - Limit: In SSH fallback (300 s), clear hold only covers one poll. That will be the case
      Acceptance observed and not changed in advance.
  - **Saved APPROVAL remains with the lock:** A reset path would be a writing one
    Route despite bars. No installed installation has this status because #134 never does
    was delivered with the latch open.
  - **The temporary fleet pause does not have an admin step.** It ends on its own
    via the safety watch. Only the fleet hold can be released.
  - **DHCP pool counts established pools,** not “dnsmasq is currently serving”. A stopped one
    dnsmasq on a router with a pool is exactly the repair case. An AP running dnsmasq only
    DNS without its own pool doesn't get a suggestion. That's conservative.
- **What is built (C2 total):**
  - Typed call (`rc init` with fixed roster).
  - Executor as the only caller.
  - Engine with candidate, backup, pre-check, release (E3, E4), gate, post-check and
    permanent end state.
  - Loop protection and escalation.
  - Writing admin routes with check sequence and audit.
  - Tab with mode, pre-check, escalation, pending release and confirmation dialog.
  - Bars with five blocking points: routes, engine entries, `plan_for` blockers, gates and
    Executor.
  - Overview in `docs/self-healing.md` Section 18.
- **What is missing until the latch is opened:**
  1. acceptance via the panel on the real instance (below);
  2. the user's express permission to open the bolt;
  3. then a separate PR “Open the latch” and a release (see “What happens when you open it
     changes”).
- **Acceptance via the panel (step list, suggestion):**
  - **Requirements for the real instance:**
    - An open latch build for acceptance only: a development status with
      `WRITE_PATH_RELEASED = True`, imported via HACS or Dev copy, with release of the
      user. No step can be operated without the latch open.
    - An HA backup and a backup of the printer configuration before importing.
    - Self-Healing, Network Intelligence and Configuration Manager modules. The backup before
      The preliminary check requires the Configuration Manager.
    - An admin user in the browser, not a long-lived token.
    - Target is a router (first an AP) with:
      - at least one active DHCP pool;
      - `data.services` active;
      - dnsmasq enabled;
      - no unchecked configuration changes in the DHCP/DNS area;
      - no maintenance;
      - no open security fund from `warning`.
    - Set this router to “Sharing” in the Observe tab.
  - **Get a suitable suggestion:**
    - **Verified in code: There is no safe way to test without a real failure.** A
      Candidate only emerges when everything comes together:
      - Network Intelligence reports `system_service_restart` for dnsmasq;
      - the service is not running or is in a restart loop (`ServiceFact.faulty`);
      - the cause lies in the router (WAN and upstream healthy);
      - at least one source family observed;
      - a pool is known.
    - Incidents are not fed into production code, only into tests
      `HealEngine.execution_source`.
    - **Way A (recommended, without new construction):** a controlled, short outage.
      - Run with user permission on the target AP `/etc/init.d/dnsmasq stop`.
        `enabled` remains on.
      - Consequence: The clients of this AP do not receive a new DHCP lease until the restart
        no DNS from AP. Existing leases continue to run.
      - Wait until the poll reports “not running” and Network Intelligence reports the incident
        opens. This takes about 1-2 polls; the rule `system_service_restart` has a
        window.
      - Then a suggestion `service.restart dnsmasq` appears in the tab.
      - Return at any time: `/etc/init.d/dnsmasq start` by hand.
    - **Way B (would have to be built):** a test entry only for admins, which is for exactly one
      Router creates a candidate without incident. He would be a new writing route and a
      new avenue of abuse and needs its own review. It is **not** recommended.
  - **Panel cycle:**
    1. Open the proposal and select “Pre-check”. Expected: 202, then PREFLIGHT →
       WAITING_APPROVAL, backup created, block `preflight` without blocker, `blocked_by` empty.
    2. Check the release: router, action, reason, backup, “what happens”, no rollback.
       Check the box and confirm in the dialog.
    3. Expected: EXECUTING, a call with return 0, dnsmasq is running again (poll).
    4. Expected: VERIFYING and RESOLVED after 600 s at the earliest. Check:
       - entities;
       - Audit (state change, EXECUTING in the security ring);
       - time travel;
       - that no further proposal arises.
    5. Counterchecks:
       - Long Lived Token → 403.
       - Non-admin → no controls and 403.
       - Second preliminary check within 30 s → 429.
       - Router in maintenance → locked.
    6. Then set the router back to Observe and compare the acceptance build
       Replace the delivered stand with the latch closed.
    7. Only then does the user decide whether to open it. The gateway is disconnected
       removed or remains on Observe until then.
- **What changes in the code when opened (verified):**
  - `heal_engine.WRITE_PATH_RELEASED: Final = True`. That is the only allocation; a
    AST test only allows `heal_engine.py`.
  - Deliberately adapted tests, based on PR:
    - `tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default` and
      `…::test_the_latch_is_a_code_constant_nothing_assigns` (checks the source code `= False`);
    - the asserts `write_path_released is False` in `tests/test_heal_engine_v1530.py`
      (diagnosis), `tests/test_heal_views_v1530.py`, `tests/test_heal_c2g_read_fields.py` and
      `tests/test_sh_panel_fixture_v1530.py`.
  - The frontend reads the bar at runtime (`shLogic.ts`, `write_path_released`) and
    does not need any modification. `_PANEL_VERSION` remains as long as the bundle remains the same.
  - If `shFixture.json` (mock “bar closed”) is recreated from the real routes, the
    Generator to specifically patch the latch for this purpose. Otherwise the bundle changes, and
    then a new `_PANEL_VERSION` is necessary.
  - In addition CHANGELOG, `docs/self-healing.md` (header and section 18.4), version number and a
    Release with user approval.
- **From the release check 1.59.0:** The reasons `no_facts_source`, `source_error` and
  `facts_failed` have German texts with #128 (frontend tests again 665/665, new CI job
  `frontend`). Open for C2-G: around 100 check/reason codes from `heal_preflight.py` without text,
  as soon as the tab shows the block `preflight`.
- **C2-I (Addendum 2026-12-06, in progress on `feature/self-healing-c2-i`):** The
  Preparation for the hardware acceptance test showed that the engine never made a suggestion in operation
  `service.restart dnsmasq` forms. The reason: The fact source does not fill DNA or chain data
  WAN facts, and `temporal_only` remains unknown. Additionally, no AP has an active DHCP pool.
  The user decided: “Code package first”, and when asked whether a dnsmasq restart also
  may be allowed on APs without their own DHCP pool: “Yes, even without a pool”. Scope and
  Acceptance criteria can be found in the “Package C2-I” section. The latch stays closed.
- **Blocker:** none. The gap in the directive from the first C2-I version has been decided and
  is closed in C2-I (“Package C2-I” section, extension). The blocks from “Blocks due to parallel work” have been lifted:
  the `switch.py`/`follow_*` fix is merged with #120, the frontend work with #121 and #126.
- **Next step:** Check and merge C2-H (master). Then confirm acceptance with the user
  plan the panel (path A, acceptance build). The bolt only opens once the user has given permission
  after this acceptance.

Marking: **verified** = seen in code on commit `16451f7` (`datei:zeile`, paths
relative to `custom_components/openwrt_router/`, except `docs/`, `tests/`, `scripts/`);
**Assumption** = not proven, with test path; **Proposal** = Draft of this plan.

Target version: The plan **does not specify a fixed version**. The documentation and code texts say “1.54.0”, that
is now the managed switch (`const.py:99`, **verified**). C2-H replaces all
“from 1.54.0” places with the actual version at release (references below, R9).

## Package C2-I – Facts in Operation (Addendum 2026-12-06)

**Occasion (verified on `origin/main` 543a51d):** `MemoryFactsProvider.evidence`
(`heal_engine.py`) does not read DNS measurement, diagnostic chain and WAN. `incident_input`
leaves `temporal_only` open. This means that `heal_playbooks.dns_cause_outside` can never become `False`,
and `_may_restart` requires exactly that. A suggestion “restart dnsmasq” arises during operation
so never; The tests only reach it with hand-set facts (`Diagnosed` in
`tests/test_heal_c2_facts.py`). To do this, the preliminary check blocks every dnsmasq restart since C2-H
a router without an active DHCP pool, and this affects all APs.

**User Choices (2026-12-06, via Master):** “Code Pack First”. To the question
for APs without their own pool: “Yes, even without a pool”.

**Scope:**

1. **Chain from network diagnostics (existing data, no router call).** Is new
   `NetDiagnostics.heal_chain(router_id, wall)` to `diag_runtime.py`. The method reads only
   Memory, never throws an exception and returns the IPv4 state for each chain level:
   - `router`, `gateway`, `wan` from the passive findings of the router (poll data, only as long as
     the poll is fresh, as in `_router_view`);
   - `internet` (and `gateway`/`wan` of the HA chain) from the fresh HA-side report
     (`_ha_current`, periodic round measurements);
   - if a stage is known in both chains, the worse status applies (`failed`
     `degraded` before `healthy`);
   - Module off, router unknown, data too old: empty, therefore unknown.

   `MemoryFactsProvider.evidence` becomes `Evidence.chain`.
2. **WAN from the poll.** `Evidence.wan_up` = `wan_status.connected`, only if the router is on
   WAN has (`wan_found` True) and the poll is fresh (`heal_preflight._poll_fresh`). Otherwise
   it remains unknown. A WAN that is “on” does not count as a measurement of the outside world
   (Rule from Playbook A); a WAN that is “off” is a signal to the outside world.
3. **“More than just temporal”.** `incident_input` only sets `temporal_only = False` if all
   these conditions apply:
   - the incident is a `system_service_restart`;
   - the incident mentions the service itself as an object;
   - it is a root prolapse;
   - Network Intelligence has at least one source family of its own other than `correlation`.

   Then the service itself is observed, not just linked over time. In all others
   In some cases the value remains unknown.
4. **Preliminary check without pool.** `DHCP_POOL_SERVICES` becomes empty, so neither locks
   `no_active_dhcp_pool` nor `dhcp_pool_unknown`. The fact `dhcp_pools_active` remains as
   receive information. The security condition for this already applies to every service restart:
   - The service must be in the fresh poll, otherwise `service_not_in_poll` (unknown blocks).
   - `enabled` must be known, otherwise `service_enabled_unknown` (locks).
   - `enabled` must be True. An intentionally switched off dnsmasq (like the smallest AP)
     fails with `service_disabled_on_purpose`, and Playbook A doesn't beat anything there anyway
     before (`never_restart_disabled_service`).
5. **Detection remains as it is.** A service that remains in `service list` is detected and
   `running=false` reports, typically after procd, “crash loop” (respawn abandoned). A with
   `/etc/init.d/dnsmasq stop` deliberately stopped service disappears from the list and becomes
   still **not** reported (`net_rules.detect_services`). For acceptance on an AP
   This is enough: Repeating `kill -9` of the dnsmasq process until procd gives up, produces exactly
   this condition. Only the DNS of the AP itself fails, not the house.

**Requirement in the company (new, honestly named):** Without a measured, healthy outside world
no suggestion arises. That means:
- The network diagnostics is on.
- Run periodic HA rounds.
- At least one confirmed destination on the Internet responds; this becomes the level `internet`
  `healthy`.

If this is not met, it remains “recommendation only” as before. This measurement is not a substitute
the rule “Cause on the router”: dnsmasq must also be `enabled` and `running=false`
report, and no level `gateway`/`wan`/`internet` may be `failed` or `degraded`.

**Not in C2-I (TODO):** The 24-hour lock `drift_in_service_area` never takes effect during operation because
the engine builds the config link without reading the comparison (`diff_not_read`, `diff_proven` never
True). This is another fact path (configuration manager saved comparison) and
will be its own package.

**Result after implementation and review (2026-12-06):** The evidence from 1-3 is filled, and Playbook A
delivers the candidate in the company. However, the directive (package D) decides further
`insufficient_evidence`. Reason is `context_missing` (`service_config_unapplied`,
`service_dependant_routers`), `hypothesis_single_source` (NI does not mention a cause) and
`score_below_threshold` (10 < 60). Ein freigabefähiger Vorschlag entsteht also noch nicht. Das
Anlass-Ziel war damit nur zum Teil erreicht; die Entscheidung kam am selben Abend und ist
unten als Erweiterung umgesetzt (freigabefähig am AP). Aus dem ersten Review umgesetzt:
- Kette leer ohne eigenen Router-Befund (P1-1).
- HA-Messung höchstens 900 s (P2-1).
- Neuentscheidung vor dem Aufruf (P2-2).
- `temporal_only` nur für dnsmasq (P3-6).
- Grenze zum Gateway mit eigenem Anschluss dokumentiert (P2-3).

**Erweiterung nach der Entscheidung (2026-12-06 abends, über den Master):**

- **Entscheidung des Nutzers:** Der Master fragte: „Darf die Meldung des Routers ‚dnsmasq
  eingeschaltet, läuft aber nicht' als bestätigte Ursache gelten?“ Antwort: „Ja“.
  - Umsetzung in der Engine (`decision_input`): Nennt NI keine Ursache, gilt der procd-Befund
    als bestätigte Ursache. Dann gelten `cause_level` und `cause_status` `confirmed`, und die
    Zahl der beobachteten Familien kommt aus NI. Der Befund zählt nur, wenn alle diese
    Bedingungen gelten:
    - frischer Poll, dnsmasq `enabled` True und `running` False;
    - Kandidat `service.restart` mit diesem Dienst;
    - `temporal_only` False, Ursache auf dem Router (`cause_outside_router` False);
    - direkter Fakt zum Ziel.
  - Die Schwelle 60 bleibt. Geändert wird nur, was der procd-Beleg zum Score beiträgt.
  - Eine Ursache, die NI selbst nennt, hat immer Vorrang.
- **Master-Entscheidung `service_config_unapplied`:** „unbekannt“ ist für einen Neustart auf dem
  Freigabeweg zulässig, weil der Administrator das Pflicht-Häkchen „Die gespeicherte
  Konfiguration ist die laufende“ setzen muss. Ohne Häkchen gibt es keine Ausführung
  (`config_not_acknowledged`); das bleibt erzwungen und getestet. Ein belegtes „ja,
  unangewendet“ sperrt weiter (Risiko HIGH, Vorabprüfung `saved_config_not_running`). Die
  Vorabprüfung behandelt das schon seit C2 so (E3, `CONFIG_UNKNOWN_CONFIRMABLE`). Neu ist, dass
  die Richtlinie diesen einen Fakt für `service.restart` nicht mehr als fehlend zählt.
  Für alle anderen Aktionen bleibt er Pflicht.
- **Master-Entscheidung `service_dependant_routers`:** Der Fakt wird für einen dnsmasq-Neustart
  aus vorhandenen Daten abgeleitet. Er ist 0, wenn alle diese Bedingungen gelten:
  - Der Router hat sicher keinen aktiven DHCP-Pool.
  - Jeder andere eingeschaltete Router-Eintrag hat einen frischen Poll mit bekannter
    Resolver-Liste (`wan_status.diag_facts.dns_servers`).
  - Kein anderer Router nennt die Adresse dieses Routers als Resolver oder als DHCP-DNS-Option
    (`dhcp_dns_servers`).

  Sonst bleibt er **unbekannt und sperrt**: am Gateway mit Pools immer, und auch dann, wenn ein
  anderer Router diesen Router als Resolver nutzt. Abgeleitet wird nur „keine Abhängigen“. Das
  ist gewollt.
- **Master-Entscheidung `service_dependant_clients`** (nach dem Review, auf Grundlage der
  Nutzer-Entscheidung „Ja, auch ohne Pool“): Ein AP ohne Pool hat keine Leases, der Fakt war
  dort immer unbekannt und machte jeden AP-Vorschlag unmöglich (das Testmodell hatte dem AP die
  Gateway-Leases gelassen). Er gilt jetzt als 0, wenn `service_dependant_routers` als 0
  hergeleitet ist (frischer Poll, Pools sicher 0 bei gelesener DHCP-Konfiguration, kein Nachbar
  verteilt die AP-Adresse als DHCP-DNS-Option) und die eigenen Leases nichts sagen. In jedem
  anderen Fall unbekannt, sperrt. Grenze: Ein Client mit der AP-Adresse als fest eingetragenem
  DNS ist unsichtbar; der Hinweis im Freigabe-Dialog ist TODO (Frontend-Umbau).
- Nicht gelockert werden:
  - die Schwelle;
  - die Belegprüfungen;
  - die Vorabprüfung;
  - der Modus (Standard bleibt „Beobachten“, Ausführung nur nach Freigabe im Panel);
  - der Riegel (`False`).

**Akzeptanzkriterien C2-I:**
- I1: Ein Test zeigt den Weg von Poll-Daten bis zum Vorschlag `service.restart dnsmasq` ohne
  von Hand gesetzte Fakten. **Erreicht** (mit der Erweiterung bis `requires_approval`, I6). Die
  Bausteine sind:
  - Poll-Daten aus dem Router-Modell `tests/full_router_kit.py` (dnsmasq `running=false`);
  - echte Network Intelligence (`net_engine` mit `detect_services`);
  - echte Netzwerkdiagnose (Kette aus dem Poll, HA-Runde mit gemessenem Internet);
  - echte `MemoryFactsProvider` und `PolicyDecider`.
- I2: Ohne HA-Messung, mit `internet` `failed`/`degraded`, mit WAN aus oder mit einer
  Verknüpfung nur über die Zeit entsteht kein Vorschlag.
- I3: Ein AP ohne aktiven Pool, aber mit `enabled` dnsmasq, besteht die Prüfung
  `component_known`. Ein AP mit abgeschaltetem dnsmasq scheitert weiter
  (`service_disabled_on_purpose`); unbekanntes `enabled` sperrt.
- I4: Null Router-Aufrufe durch das Sammeln der Fakten (aufzeichnendes api). Aufrufliste v1492
  und unique_id-Snapshot unverändert.
- I5: `WRITE_PATH_RELEASED` bleibt `False`; keine Änderung an `manifest.json` und `CHANGELOG.md`.
- I6 (Erweiterung): Aus Poll-Daten eines APs entsteht ein **freigabefähiger** Vorschlag. Die
  Richtlinie entscheidet `requires_approval`, der Kandidaten-Datensatz steht auf PROPOSED, und
  die Vorabprüfung auf dem Freigabeweg sperrt die unbekannte Konfiguration nicht. Bei
  geschlossenem Riegel ist er nicht ausführbar. **Erreicht**
  (`test_c2i_an_ap_gets_an_approvable_proposal`). Den Schritt „Prüfen“ → WAITING_APPROVAL mit
  Admin-Sitzung prüfen die Flow-Tests von C2-G/H mit gesetzten Fakten
  (`tests/test_heal_c2_verify_flow.py`), nicht dieser Weg aus Poll-Daten.
- I7: Gegen-Tests ohne Vorschlag bzw. ohne Ausführung:
  - bewusstes `stop` (Dienst verschwindet aus `service list`) erzeugt keinen Vorfall und keinen
    Vorschlag;
  - abgeschalteter dnsmasq sperrt;
  - Gateway mit aktivem Pool sperrt (`service_dependant_routers` unbekannt);
  - ein anderer Router mit diesem AP als Resolver sperrt, ebenso ein deaktivierter
    Router-Eintrag, ein veralteter Nachbar-Poll und eine ungelesene DHCP-Konfiguration;
    ebenso ein Nachbar, der die AP-Adresse per DNS-Option (auch per `tag` oder mehrere Optionen
    in einem Text), per odhcpd-`dns` oder per dnsmasq-`server`/`local` verteilt bzw.
    weiterleitet, eine `serversfile`, eine abweichende `resolvfile`, ein unbekanntes
    Optionsfeld und eine Antwort ohne dnsmasq-Sektion (Review 4); nach einem Lesefehler ist die
    DNS-Abhängigkeit unbekannt;
  - ohne gelesene eigene DHCP-Konfiguration bleiben die abhängigen Clients unbekannt;
  - belegte unangewendete Konfiguration sperrt;
  - fehlendes Häkchen sperrt die Freigabe (`config_not_acknowledged`).

## Problem und Zielverhalten

Self-Healing erkennt, erklärt und schlägt vor, aber es führt nie etwas aus. Jeder Datensatz
bleibt in PROPOSED stehen (`heal_engine.py:1685-1737`, `WRITE_PATH_AVAILABLE = False`
`heal_engine.py:135`, **verifiziert**). Nach C2 kann ein Administrator für **einen** Router, den
er selbst in den Modus „Freigabe“ gestellt hat, einen vorgeschlagenen **Dienst-Neustart**
(`service.restart`, zuerst nur `dnsmasq`) im Panel prüfen lassen, freigeben und ausführen
lassen. Die Engine prüft danach nach festen Regeln, ob der Vorfall gelöst ist. Jeder Schritt
ist auditiert und überlebt einen HA-Neustart ohne doppelte Ausführung. Wenn etwas schiefgeht
(Router weg, HA-Neustart, Ergebnis unklar), wird **nie wiederholt**: Der Router bekommt einen
Hold, der Schutzschalter öffnet, und der Administrator stellt von Hand wieder her.

**Nicht-Ziele:**
- Kein Auto-Heal für schreibende Aktionen. Die Allowlist bleibt auf Risiko ≤ 1 begrenzt
  (`heal_policy` Abschnitt 10.1), `service.restart` hat Risiko 2.
- Keine weiteren Aktionen: `wifi.radio_restart`, `router.reboot`, `config.restore` und
  `interface.cycle` bleiben gesperrt (`heal_catalog.py:316-405`, **verifiziert**).
- Kein Rollback-Mechanismus, kein Watchdog (Q8), kein Wiederherstellen einer Konfiguration.
- Keine neuen Entitäten, Knöpfe, Schalter oder HA-Dienste, also keine neue unique_id.
- Keine Änderung an den Options und der Config-Entry-Version.
- Kein SSH-Weg für das Schreiben.
- Q4 (c), vorhandene Knöpfe nur für Administratoren, gehört nicht zu C2.

## Akzeptanzkriterien

- [ ] **AK1** Nach dem Update ist jeder Router weiter in Observe (E1). Ohne Moduswechsel durch
  einen Administrator erreicht kein Datensatz PREFLIGHT, und es gibt keinen Router-Aufruf.
  Test: Engine-Lauf mit aufzeichnendem api-Objekt, null Schreibaufrufe.
- [ ] **AK2** Nur ein Administrator kann über eine **Browser-Sitzung** (kein Long-Lived-Token,
  E5) Modus, Vorabprüfung, Freigabe, Ablehnen, Abbrechen, Eskalieren, Schutzschalter-Bestätigung
  und Hold-Aufhebung auslösen. Nicht-Admin → 403; Automation/Dienst/Entität → kein Weg vorhanden
  (statischer Test: keine `async_register` für Self-Healing-Dienste, keine Knopf-Entität).
- [ ] **AK3** `service.restart` mit `service=dnsmasq` ruft den Router **genau einmal** mit
  `rc init {name: dnsmasq, action: restart}` auf, und zwar nur, wenn alle der folgenden
  Bedingungen gelten:
  - Router im Modus Freigabe, auch noch bei der letzten Vorabprüfung;
  - erste Vorabprüfung `clear`;
  - Guard-Freigabe gültig (höchstens 15 min) und an `binding_hash` gebunden;
  - letzte Vorabprüfung nach APPROVED `clear`, mit gleichem Fingerabdruck;
  - Guard-Erlaubnis von der Engine eingelöst und verbraucht;
  - Datensatz dauerhaft in EXECUTING geschrieben und zurückgelesen.

  Jede fehlende Bedingung → kein Aufruf, ein fester Fehlercode. Test je Bedingung. Ausdrücklich
  getestet werden außerdem diese Fälle:
  - mit eingeschalteter Sicherung läuft die Ausführung durch (kein falsches `binding_changed`);
  - zweimal Fakten sammeln ohne Änderung ergibt denselben Fingerabdruck;
  - Erlaubnis abgelaufen → Abbruch ohne Aufruf;
  - Admin bricht während der letzten Vorabprüfung ab;
  - Admin stellt zwischen Freigabe und Aufruf auf Observe zurück.
- [ ] **AK4** Eine Wiederholung derselben Freigabe (gleicher `Idempotency-Key`, Doppelklick, zwei
  Tabs) liefert den vorhandenen Datensatz und ruft den Router nie ein zweites Mal auf.
- [ ] **AK5** HA-Neustart in jeder Phase (vor/nach dem dauerhaften Schritt, während des Aufrufs,
  während VERIFYING, auch zwei Neustarts nacheinander in VERIFYING) → kein zweiter Aufruf. Nach
  jeder Unterbrechung ist der Schutzschalter des Schlüssels offen (`unknown`), und der Datensatz
  wird nie gutgeschrieben. Der Endzustand ist MANUAL_RECOVERY_REQUIRED oder ESCALATED mit Hold.
  Das gilt auch dann, wenn die Messung danach gut aussieht: unterbrochen heißt nie `resolved`
  mit Anrechnung. Test mit HAs echtem Store.
- [ ] **AK6** Router weg während des Aufrufs (Timeout, Verbindungsfehler) → `call_result =
  inconclusive` → VERIFYING → nie `resolved` gutgeschrieben, Endzustand mit Hold.
  Router lehnt vor jeder Änderung ab (Permission denied, Not found) → `rejected` → FAILED.
- [ ] **AK7** Nach jedem Endzustand steht das Ergebnis von `heal_escalation.apply_outcome` **im
  selben dauerhaften Schreiben** wie der Endzustand (I-2). Ein Rücklesen ohne den Ausgang ist
  nicht möglich.
- [ ] **AK8** Solange die Engine die Router-Sperre hält, lehnen die vorhandenen Knöpfe und
  Schalter ab (`repair_running`), mit Audit. Damit wird Fall 1 aus Abschnitt 10.3 im Betrieb
  erreichbar. Test mit laufender Engine-Aktion, nicht nur Stellvertreter.
- [ ] **AK9** Jeder Zustandswechsel, jede Guard-Entscheidung und jeder Router-Aufruf steht im
  Audit. Die Einträge enthalten nur Kennungen, Codes und Zähler, keine IP, keinen Hostnamen,
  kein Token. Die Drücke der Knöpfe stehen unter einem eigenen Modulnamen (K1-7).
- [ ] **AK10** Der Tab zeigt den Block `escalation` sowie den Freigabe-Ablauf (Vorabprüfung,
  Rollback-Aussage, Bestätigung) und meldet `write_path: true` ehrlich. Nicht-Admins sehen keine
  Knöpfe.
- [ ] **AK11** Keine neue unique_id (`tests/test_unique_ids_snapshot_v1494.py` unverändert grün),
  keine neue ACL-Version (bei E2 = A), kein zusätzlicher Aufruf im Poll-Pfad (aufgezeichnete
  Aufrufliste `tests/test_wifi_switch_ids_v1492.py` unverändert).

## Befunde im Code (Ist-Stand)

### Was für den Schreibweg schon da ist (verifiziert)

- **Zustandsmaschine:** 17 Zustände, eine Tabelle `TRANSITIONS` (`heal_model.py:477-511`).
  - APPROVED → EXECUTING darf nur die Engine, nur einmal und nur dauerhaft (`:494`).
  - WAITING_APPROVAL → APPROVED darf nur ein Admin (`:490`).
  - PREFLIGHT → APPROVED ist der Auto-Heal-Weg (`:488`).
  - Die Neustartregel steht in `:516-530`.
- **Schreiben vor dem Handeln:** `SelfHealingStore.async_apply_durable` (`heal_store.py:924-1023`)
  schreibt, liest zurück und prüft dabei Hold, Sperre, Schutzschalter, Flotten-Pause, Abklingzeit
  und Versuche (`:966-985`, `:1025-1056`). Es bucht den Versuch im selben Schreiben. Im
  Produktivcode gibt es **keinen Aufrufer**.
- **Katalog:** `service.restart` ist `ready` mit `first_write_release_approval_only`, Risiko 2,
  `service` ∈ {dnsmasq, odhcpd} (`heal_catalog.py:62`, `:280-315`). `EXECUTABLE_IN_RELEASE`
  enthält nur `observe.evaluate` (`:420`). Der Kommentar „C2 adds service.restart here“ steht in
  `:419`.
- **Richtlinie:** `gate` mit Modi, Risiko-3-Sperre und `not_in_release`
  (`heal_policy.py:1333-1385`). Dazu `record_outcome` und `loop_verdict`
  (`heal_policy.py:1535-1750`).
- **Vorabprüfung:** 13 Prüfungen (`heal_preflight.py:103-117`), Ergebnis mit Fingerabdruck und
  Gültigkeit von 120 s (`:121-122`, `:1555-1619`). Die Freigabeprüfung mit `binding_hash` und
  15 min steht in `:1387-1460`. Im Produktivcode nicht aufgerufen, die Engine nutzt
  `UnknownFactsProvider` (`heal_engine.py:515-521`, `:2372`). Die Doku nennt neun Pflichten für C2
  (`docs/self-healing.md:1215-1252`).
- **Nachprüfung:** `heal_verify.py`
  - fünf Klassen;
  - Fristen 600 s bis 3600 s auf der Sicherheitsuhr (`:130-155`);
  - `planned_end` bildet das Urteil auf den Folgezustand ab (`:1916-2005`).

  Nicht angebunden. Das Modell hat **keine Felder** für Vorher-Messung, `attribution`,
  `verdict_key`, `judged_at` (`docs/self-healing.md:3249`, Paket H).
- **Eskalation:** `heal_escalation.apply_outcome` ist ausdrücklich für C2 gebaut
  (`heal_escalation.py:860-883`). Heute leitet die Sicht den Schalter nur ab.
- **Guard (Core):**
  - Aktionsklassen READ/MUTATING/CRITICAL/ACTIVE (`core_models.py:892-906`);
  - eigene Aktionen über `register_action` (`core_guard.py:288-344`);
  - `authorize` und `consume`, einmalig, auf dem Event-Loop (`core_guard.py:348-406`, `:896-973`);
  - Freigabe 15 min, Erlaubnis 5 min, nur im Speicher (`core_models.py:217-218`,
    `core_guard.py:1022-1029`);
  - eine Automation darf nichts CRITICAL anfordern (`core_models.py:1545-1582`);
  - Selbstfreigabe ist erlaubt und wird als `self_approved` auditiert (`core_guard.py:794`).
- **Router-Sperre, Holds, Fremd-Schreiben:** K2 ist gebaut (`heal_guard.py:500`, eingebunden in
  `button.py:205,237,344`, `switch.py:250,273,479,491`, `follow_engine.py:786`).
- **Configuration Manager:** `async_create_backup(router_id, reason=BackupReason.PRE_CHANGE, …)`
  wartet auf das Ende (`config_api.py:2777`, `:1692-1786`). Es braucht `config_backup_enabled`,
  das standardmäßig **aus** ist (`core_models.py:187-188`, `config_api.py:622-628`). Die Grenze
  liegt bei 180 s je Auftrag (`const.py:819`).
- **Audit:**
  - `AuditLog.emit` maskiert `data` (`core_audit.py:422-510`);
  - Präfixe werden registriert (`:307-332`);
  - `self_healing.manual.` liegt heute unter Modul `self_healing` (`heal_guard.py:68-69`, `:412`).
- **Frontend:**
  - Tab `enterprise/selfhealing/` (`SelfHealingView.tsx`), nur GET (`shApi.ts:163-177`);
  - Admin-Erkennung `register.ts:44`;
  - Vorbild für zweistufige Bestätigung im Security-Tab: `useAction` (`securityUi.tsx:94-117`),
    `statusStep` (`securityLogic.ts:198`);
  - Dialog mit Pflicht-Häkchen: `ConfigModal`/`ConfigRestoreCheck.tsx:154-159`.

### Was fehlt (verifiziert)

- Kein `heal_executor.py`, kein `restart_service_typed`, keine schreibende Route
  (`heal_views.py:4-6`, nur GET `:322-461`), kein Aufrufer von `async_apply_durable`.
- `api.control_service` (`api.py:5443-5467`):
  - nimmt **jeden** Dienstnamen und jede Aktion;
  - gibt nur `bool` zurück;
  - fängt nur MethodNotFound/Response ab, Timeout und Verbindungsfehler werfen weiter.

  `rejected` und `inconclusive` (`heal_model.py:318-323`) lassen sich damit nicht unterscheiden.
- **Rechte:** ACL v8 erlaubt `rc` nur `list` (`acl_provisioning.py:141`). Optionale Stufen dürfen
  keine Schreibrechte enthalten (`acl_provisioning.py:723-735`). Der Katalog sagt
  `acl_granted=False`.
- **Vorabprüfung sperrt `service.restart` heute immer:** `config_captured` verlangt
  `service_config_unapplied` (`heal_preflight.py:1249-1260`). Dieser Fakt ist immer unbekannt
  (`heal_config_link.py:63-66`).
- `odhcpd` steht nicht in `DEFAULT_SERVICES` (`const.py:682`), also bleibt `components_known` für
  odhcpd unbekannt.
- Die Engine registriert keine Guard-Aktion `self_healing.*`. `set_settings`
  (`heal_store.py:1400`), `release_hold`, `admin_release_stuck` und `admin_force_release_lock`
  (`heal_store.py:1455-1549`) haben keinen Aufrufer. Damit ist faktisch jeder Router in Observe.
- Zwei Frontend-Tests verbieten jede schreibende Methode im Tab: `shApi.test.mjs:153-158`,
  `:187-201` und die Bundle-Zählung `shBundle.test.mjs:2-22`.
- Code-Texte „ab 1.54.0“: `heal_policy.py:1902`, `heal_catalog.py:419`, `heal_engine.py:134`,
  `heal_preflight.py:38,1440,1650`, `heal_playbooks.py:30,880,963,1207`, `heal_verify.py:1847`,
  `heal_views.py:5`, `heal_escalation.py:27,860`.

### Annahmen

- **A1:** Die vorhandenen Dienst-Knöpfe rufen `rc init` erfolgreich auf. Grund: rpcd gibt der
  root-Anmeldung standardmäßig `write '*'`. Prüfung lesend: `ubus call session access
  '{"ubus_rpc_session":"…","scope":"ubus","object":"rc","function":"init"}'` auf `openwrt`
  (Gateway) und auf einem Dumb-AP, nur mit Freigabe. Alternativ den Audit-Eintrag eines echten
  Drucks lesen.
- **A2:** `session access` darf jede Sitzung für sich selbst aufrufen, ohne eigenes ACL-Recht.
  Prüfung: rpcd-Quelle (`session.c`, Methode `access`) und lesend am Router.
- **A3:** HA lässt im View den Token-Typ der Anfrage erkennen (`KEY_HASS_REFRESH_TOKEN_ID` →
  `refresh_token.token_type`). Prüfung: HA-Quelle der unterstützten Mindestversion (`hacs.json`).
- **A4:** HA erreicht die Router über die IP, nicht über einen Namen, den der Router-eigene
  dnsmasq auflöst. Sonst kann ein dnsmasq-Neustart kurz den Verwaltungsweg treffen. Prüfung:
  Config Entries lesen (Host-Feld), ohne etwas zu ändern.
- **A5:** Ein dnsmasq-Neustart unterbricht DNS und DHCP für wenige Sekunden. Der
  Katalog schätzt die Unterbrechung (`estimated_disruption`). Gemessen wird erst bei der
  Hardware-Probe.

## Komponenten und Datenfluss (Vorschlag)

```mermaid
flowchart TD
  NI["Network Intelligence: Wurzelvorfall"] --> EN["heal_engine: DETECTED→ANALYZED→PROPOSED"]
  PB["heal_playbooks + heal_config_link (HealFactsProvider)"] --> EN
  UI["Tab Self-Healing (Admin, Browser-Sitzung)"] -->|POST preflight| VW["heal_views (POST)"]
  VW --> EN
  EN --> BK["PREFLIGHT: optional Backup PRE_CHANGE (config_api)"]
  BK -->|run_preflight| PF["heal_preflight: 13 Prüfungen"]
  PF -->|clear| WA["WAITING_APPROVAL + Guard-Anfrage der Engine (CRITICAL)"]
  UI -->|POST approve + Idempotency-Key + binding_hash| VW
  VW -->|nur Guard approve| G["core_guard"]
  G --> AP["APPROVED"]
  AP --> LP["letzte Vorabprüfung + Modus, Engine löst ein + consume"]
  LP --> DU["store.async_apply_durable → EXECUTING"]
  DU --> EX["heal_executor (Ticket nur von der Engine)"]
  EX --> API["api.restart_service_typed → ubus rc init"]
  API --> VE["VERIFYING: heal_verify, Fristen 600–3600 s"]
  VE --> END["Endzustand + apply_outcome im selben dauerhaften Schreiben"]
  END --> AU["heal_journal: Audit + Bus-Ereignis"]
```

**Betroffene Dateien (über alle Pakete):**
- Backend: `api.py`, `heal_model.py`, `heal_store.py`, `heal_engine.py`, neu `heal_executor.py`,
  `heal_catalog.py`, `heal_preflight.py`, `heal_views.py`, `heal_guard.py`, `heal_journal.py`,
  `heal_policy.py`, `core_models.py`, `tm_sources.py`, `diagnostics.py`;
- Frontend: `frontend/topology/src/enterprise/selfhealing/*`, `topology_panel.py`, `dist/`;
- Doku: `docs/self-healing.md`, `README.md`, `CHANGELOG.md`, `TODO.md`.

**Poll-Kosten:** keine. Pro Ausführung kommen hinzu: 1 × `session access` (bei der
Vorabprüfung), 1 × `rc init` und, falls die Sicherung an ist, ein Backup-Lauf des Configuration
Managers.

**ACL-Änderung:** keine, wenn E2 = A. Bei E2 = B gilt ACL v9, mit einem rpcd-Neustart auf jedem
Router.

## Entwurf im Einzelnen (Vorschlag)

### 1. Typisierter Router-Aufruf (`api.restart_service_typed`)

- Neue Methode neben `control_service`, die nicht verändert wird. Parameter ist ein **`ServiceName`
  aus der geschlossenen Menge des Katalogs** (`heal_catalog.SERVICE_NAMES`). Die Methode prüft
  selbst noch einmal, mit genauem `str`-Typ und Mitgliedschaft. Ein anderer Wert wirft vor jedem
  Netzwerkzugriff `ValueError`.
- Rückgabe `ServiceCallResult` mit den Feldern `ok` | `rejected` | `inconclusive`, dazu ein fester
  Code. Die Fälle:
  - **`ok`:** ubus-Status 0.
  - **`rejected`:** ubus 2/3/4/6 vor jeder Wirkung (Invalid argument, Method/Object not found,
    Permission denied).
  - **`inconclusive`:** Timeout, Verbindungsabbruch, Token-Erneuerung mitten im Aufruf, unbekannter
    Status. Der Aufruf kann angekommen sein.
- **Kein SSH-Ausweg, kein Retry.** Das gilt auch nicht nach Error 6: Ein Re-Login mit erneutem
  Aufruf wäre ein zweiter Aufruf. Error 6 vor dem Senden heißt neu einloggen, danach genau ein
  Aufruf. Error 6 als Antwort gilt als `rejected`, weil rpcd ohne gültige Sitzung nichts tut
  (**Annahme**, Test gegen das Router-Modell).
- Kurzer, fester Timeout (Vorschlag 15 s). `service_actions[name]` wird gesetzt wie bei
  `control_service`, damit die Dienst-Sensoren den Neustart erkennen.
- Lesend dazu `async_session_access(scope, object, function)` → `True`/`False`/`None`. Damit
  füllt die Vorabprüfung `permissions_present` (A2). Aufgerufen wird es nur bei einer
  Vorabprüfung, nie im Poll.

### 2. Executor (`heal_executor.py`, neu)

- Einzige Stelle, die für Self-Healing schreibend `api` aufruft. Ein statischer Test prüft: Kein
  anderes `heal_*`-Modul importiert `api` oder ruft `restart_service_typed`.
- `ExecutionTicket`: unveränderlich. Bauen kann es nur die Engine über ein modulinternes
  Sentinel, wie bei `ValidatedAction`. Es enthält:
  - `action_id`, Router, `ValidatedAction`;
  - `binding_hash` und den Fingerabdruck der letzten Vorabprüfung;
  - die verbrauchte Guard-Erlaubnis;
  - `write_seq` des dauerhaften Schritts.
- Der Executor prüft das Ticket gegen den Speicher. Datensatz in EXECUTING, `intent_written_at`
  gesetzt, gleiche Bindung, noch kein `call_result`: Erst dann ruft er genau einmal auf. Das
  Ergebnis schreibt er dauerhaft, bevor VERIFYING beginnt.
- Je Aktionstyp eine Funktion aus einer festen Tabelle. Für C2 gilt nur `service.restart` →
  `restart_service_typed`. Jede andere Kennung → `CatalogError`, kein Aufruf.

### 3. Freigabe-Ablauf (wer, wie, Routen)

**Akteure:**
- Der Administrator stellt den Modus um, stößt die Vorabprüfung an, gibt frei, lehnt ab, bricht
  ab, eskaliert, bestätigt den Schutzschalter und hebt Holds auf.
- Die Engine führt aus, prüft nach und schließt ab.
- Automationen, Dienste und Entitäten haben **keinen** Weg.

**Ablauf:**
1. Der Router steht im Modus **Freigabe**: `POST …/v1/settings`, nur `mode` je Router, Werte
   `observe` | `approval`. `auto_heal` lehnt die Route in C2 ab. Guard-Aktion
   `self_healing.settings` ist MUTATING, `admin_user_only`.
2. `POST …/v1/actions/{id}/preflight`, nur aus PROPOSED. Antwort 202, der Rest läuft in der
   Engine:
   1. Der Datensatz geht nach PREFLIGHT.
   2. **Sicherung zuerst** (Abschnitt 4, Schritt 1), damit die neue Version schon im
      Fingerabdruck steht. `backups` zählt zum Fingerabdruck (`heal_preflight.py:512`) und
      dieser zur Bindung (`heal_model.py:1634`). Eine Sicherung erst nach der Freigabe endete
      deshalb **immer** in `binding_changed` (Befund des Planner-Reviews).
   3. Echte Fakten sammeln über `HealFactsProvider` (Playbooks, Config-Link, Security, Sammler
      aus dem Speicher, `session access`).
   4. `run_preflight` ausführen:
      - `blocked` → CANCELLED mit den Gründen. Ein neuer Vorschlag entsteht beim nächsten Takt.
      - `clear` → WAITING_APPROVAL. **Die Engine** legt die Guard-Anfrage
        `self_healing.service.restart` an (CRITICAL, Prüfsumme = `binding_hash`).
3. Der Tab zeigt:
   - Plan, Risiko und Unterbrechung;
   - die Rollback-Aussage `applies_saved_config_no_undo_manual_if_not_back`;
   - den Sicherungsverweis;
   - die Vorabprüfung mit Restgültigkeit.

   Zum Freigeben gibt es einen Dialog mit Pflicht-Häkchen „Mir ist klar: kein automatisches
   Zurück, bei Fehlschlag stelle ich von Hand wieder her“. Bei E3 = A kommt ein zweites Häkchen
   für „gespeicherte Konfiguration wird wirksam (nicht geprüft)“ dazu.
4. `POST …/v1/actions/{id}/approve` mit Rumpf `{binding_hash, preflight_fingerprint,
   acknowledged: [...]}` und Kopfzeile `Idempotency-Key` (24 h, `heal_store`-Idempotenz).
   Ablauf:
   - **Die Route ruft nur `guard.approve`** (Selbstfreigabe erlaubt und auditiert,
     `core_guard.py:794`);
   - WAITING_APPROVAL → APPROVED (Akteur admin);
   - danach löst **die Engine** die Freigabe ein und führt aus (APPROVED → EXECUTING darf nur
     die Engine). Nur wer die Anfrage gestellt hat, darf einlösen (`core_guard.py:636`,
     `core_models.py:3887`). Deshalb muss es die Engine sein, die angefragt hat. Ein Einlösen in
     der Route würde abgelehnt.

   Die Antwort kommt sofort mit dem Datensatz (202). Den Fortschritt liest der Tab über
   `actions/{id}`.
   **Abweichung vom Entwurf** (`docs/self-healing.md` Abschnitt 6): **keine eigene Route
   `…/execute`**. Freigeben heißt ausführen lassen. Das ist eine Angriffsfläche weniger und ein
   Zustand weniger, der eine Freigabe ohne Ausführung bis zum Ablauf offen hält.
5. Weitere Routen: `…/reject`, `…/cancel` (bis APPROVED), `…/escalate` (aus PROPOSED,
   WAITING_APPROVAL, VERIFYING, FAILED), `…/breaker/acknowledge` (Schlüssel aus dem Datensatz,
   nie frei), `…/holds/release` (Router oder Flotte), `…/stuck/release`.

   Jede dieser Routen ist eine eigene Guard-Aktion (MUTATING, `admin_user_only`) und entspricht
   einer vorhandenen Store-Funktion.

**Gemeinsame Regeln für alle POST-Routen:**
- Reihenfolge wie bei den GET-Routen: 401, 403, 410, 503.
- **Zusätzlich 403 `token_type_not_allowed` bei einem Long-Lived-Token** (E5, A3).
- Rumpf höchstens 8 KiB, nur bekannte Schlüssel, Kennungen nach Muster, keine freie Zeichenkette,
  die den Router erreicht.
- Fehler wiederholen nie die Eingabe. `Cache-Control: no-store`.

### 4. Letzte Vorabprüfung, Sicherung und Ausführung (Engine)

Die Schritte verteilen sich auf zwei Zeitpunkte. Alles läuft auf der Sicherheitsuhr.

**In PREFLIGHT** (vor der Freigabe):
1. **Sicherung, wenn möglich:**
   - **Option `config_backup_enabled` an:** `async_create_backup(router_id, reason=PRE_CHANGE,
     actor=module)`. Die 180 s gelten nur fürs Sammeln (`config_api.py:1752-1768`); davor können
     die Flotten-Warteschlange und bis zu 5 min Router-Sperre liegen (`config_api.py:977`,
     `core_models.py:222`). Deshalb gilt eine **Gesamtfrist** mit `asyncio.timeout`
     (Vorschlag 420 s) um den ganzen Aufruf. Der `BackupRef` kommt in den Datensatz.
   - **Fehlschlag oder Zeitüberschreitung:** CANCELLED (`backup_failed`).
   - **Option aus:** Kein Backup. Der Datensatz trägt `backup: not_available`, und der Dialog
     zeigt es.

   Begründung: Die Sicherung macht die gespeicherte Konfiguration, die der Neustart in Kraft
   setzt, nachweisbar und für eine manuelle Wiederherstellung greifbar. Ein Rollback ist sie
   nicht.
2. Danach Fakten sammeln und erste Vorabprüfung (Abschnitt 3, Schritt 2).

**Nach APPROVED** (Engine, ohne längere Wartezeiten dazwischen):
3. **Letzte Vorabprüfung:** Fakten neu sammeln und `run_preflight` mit `approval` ausführen.
   - Fingerabdruck **oder** Bindung anders → CANCELLED `binding_changed`, neu vorschlagen.
     Flüchtige Fakten zählen nicht zum Fingerabdruck (`VOLATILE_FACTS`,
     `heal_preflight.py:524-547`).
   - Eine Freigabe aus der Zeit vor einem HA-Neustart gilt nie (Doku 7.1, Pflicht 9).
   - Zusätzlich den **wirksamen Modus** neu prüfen (`gate_for_router`). Ein Admin, der zwischen
     Freigabe und Aufruf auf Observe zurückstellt, stoppt die Ausführung. `async_apply_durable`
     prüft den Modus nicht (`heal_store.py:963-987`).
4. **Guard einlösen (`authorize` mit der Freigabe) und sofort `consume`** auf dem Event-Loop,
   direkt vor Schritt 5. Die Erlaubnis lebt 5 min und gilt einmal. Zwischen `consume` und dem
   Router-Aufruf liegt nur der dauerhafte Schritt.
5. **`async_apply_durable` → EXECUTING.** Dabei prüft der Speicher Hold, Sperre, Schalter, Pause,
   Abklingzeit und Versuche und bucht den Versuch.
   - Ergebnis nicht `ok`: kein Aufruf, CANCELLED mit dem Code des Speichers.
   - Hat ein Admin inzwischen abgebrochen (`TransitionError`, `heal_store.py:953`): kein Aufruf.
     Die verbrauchte Erlaubnis verfällt ungenutzt, das Audit meldet `consumed_unused`.
6. **Executor ruft auf.** Das `call_result` wird dauerhaft geschrieben, dann geht der Datensatz
   nach VERIFYING (oder bei `rejected` nach FAILED).

Zur Gültigkeit: Die erste Vorabprüfung muss beim **Freigeben** nicht mehr frisch sein. Maßgeblich
ist die Freigabe (höchstens 15 min, an die Bindung gebunden) und die letzte Vorabprüfung nach
APPROVED. So hat der Admin für den Dialog bis zu 15 min.

### 5. Nachprüfung, Schleifenschutz, Eskalation

- Für die Werte aus Paket H bekommt das Modell neue Felder im Datensatz: Vorher-Messung,
  `attribution`, `final`, `escalate`, `credited_to_action`, `verdict_key`, `verify_binding`,
  `verify_started_at`, `judged_at`. Das ist Store-Minor 3, nur hinzugefügt.
- Die Engine plant die Prüfung mit `async_call_later` auf der Sicherheitsuhr. Ablauf:
  1. erste Prüfung frühestens nach 600 s;
  2. weitere Takte, bis `planned_end` endgültig ist, höchstens 3600 s;
  3. der Endzustand folgt `planned_end` (`heal_verify.py:1916-2005`).
- **Endzustand und `apply_outcome` in einem dauerhaften Schreiben** (I-2, AK7). Dafür bekommt
  `async_apply_durable` eine Variante für Endzustände, die `LoopState` aus `apply_outcome`
  mitnimmt.
- Danach gilt: Ein offener Schutzschalter sperrt jeden weiteren Versuch, bis ein Admin bestätigt
  (I-1 bleibt: kein Halb-offen nach Zeit). Flotten-Pause nach 3 zählenden Fehlschlägen in 24 h.
- **Schleifenschutz doppelt:** Die Engine fragt `loop_verdict` und `escalation.verdict` vor dem
  dauerhaften Schritt. Der Speicher prüft beim Schritt noch einmal (zweite Linie).
- **Wiederanlauf nach HA-Neustart:** Die Neustartregel macht aus EXECUTING und VERIFYING ein
  VERIFYING mit `interrupted`. C2 ergänzt, dass die Engine nach dem Laden für solche Datensätze
  die Prüfung **wieder plant**, nur zum Urteilen. Sie wird nie ausgeführt, nie wird ein Versuch
  gebucht. Ohne Vorher-Messung urteilt `planned_end` `cannot_tell` → MANUAL_RECOVERY_REQUIRED +
  Hold `outcome_unknown`.

### 6. Wartungsmodus, Hold, Router-Sperre, alte Knöpfe

- Wartung von Network Intelligence bzw. ein eigenes `service`-Fenster für `dnsmasq` hat diese
  Wirkung:
  - Die Vorabprüfung `maintenance_window_ok` ist auf dem Freigabeweg nicht kritisch
    (`heal_preflight.py:1039-1060`, **verifiziert**).
  - **Vorschlag:** Der Freigabe-Dialog zeigt die Wartung deutlich an.
  - Auto-Heal gibt es ohnehin nicht.
  - Fenster anlegen und beenden gehört **nicht** zu C2. Die Wartung kommt von Network
    Intelligence.
- **Hold:** Jeder Schritt zum Schreiben ist gesperrt (`HOLD_BLOCKED_STATES`). Ein Admin hebt ihn
  über die neue Route auf und gibt dabei einen Grund an.
- **Router-Sperre:** Die Engine nimmt sie ab EXECUTING bis zum Endzustand. Die vorhandenen Knöpfe
  und Schalter laufen über `heal_guard` und werden in dieser Zeit abgelehnt (AK8). Q4 (c) bleibt
  offen, ebenso der Knopf „Updates prüfen“ ohne Wächter (DECIDED PR #85).

### 7. Audit

- Guard-Aktionen werden beim Binden der Engine registriert:
  - `self_healing.service.restart` (CRITICAL);
  - `self_healing.settings`, `self_healing.reject`, `self_healing.cancel`,
    `self_healing.escalate`, `self_healing.breaker_ack`, `self_healing.hold_release`,
    `self_healing.stuck_release` (MUTATING, `admin_user_only`);
  - `self_healing.preflight` (ACTIVE, Rate-Limit 1 je Router und 30 s).
- Zusätzlich gilt das K1-Audit je Zustandswechsel (`heal_journal.py:116-120`). EXECUTING steht im
  Sicherheitsring. Die Kennung des Router-Aufrufs, `call_result` und der Code kommen in `data`.
- **K1-7:** Die manuellen Drücke bekommen den Modulnamen `self_healing_manual`, mit eigener
  Quote im Sicherheitsring und eigenem Anteil im allgemeinen Ring. Dafür werden die Ringgrößen
  angepasst (**Vorschlag**, im Paket gegen `core_models.py:229-252` prüfen):
  - allgemeiner Ring 1100 → 1200, acht Anteile zu 100, Core 400 (K1-2);
  - Sicherheitsring: `SECURITY_MODULE_MAX_EVENTS` (heute 500, `core_models.py:238`) auf
    8 × 100 = 800, sonst teilen sich acht Module 500.
- **K1-4:** `self_healing.` kommt in `core_models.MODULE_EVENT_PREFIXES`. **Folge (Befund des
  Planner-Reviews):** Danach wirft `core_audit.py:399-403` für `self_healing.manual.` unter
  einem anderen Modul. Die Drücke werden deshalb in **`self_healing_manual.`** umbenannt.
  Betroffen sind `heal_guard.py:69-70`, die Zuordnung in der Time Machine
  (`tm_sources.py:650-653`), `tests/test_heal_guard_buttons_v1530.py` und
  `tests/test_heal_events_audit_v1530.py`. Die beiden Tests werden **bewusst** angepasst, das
  ist im PR zu begründen. Alte Audit-Einträge mit dem alten Präfix bleiben lesbar: Die Time
  Machine ordnet beide Präfixe zu.
- **K1-6:** Das Security-Veto sperrt erst ab Schwere `warning` (entschieden für das
  Schreib-Release).

### 8. Rückweg (pro Aktion und pro Release)

- **Pro Aktion:** Es gibt kein automatisches Zurück.
  - Kommt dnsmasq nicht wieder: Hold. Der Tab zeigt den Sicherungsverweis und den Handgriff:
    Gespeicherte Konfiguration prüfen und `/etc/init.d/dnsmasq restart` bzw. eine Wiederherstellung
    über den Configuration Manager ausführen, beides durch den Nutzer.
- **Pro Release:**
  - Modus aller Router zurück auf Observe. Das macht ein Admin in der UI. Ein Downgrade liest den
    Store 1.3 nicht, deshalb **muss** C2-B die Minor-Migration so bauen, dass ein älterer Stand
    die zusätzlichen Felder ignoriert. HAs Store lehnt eine höhere Minor-Version nicht ab
    (**Annahme**, prüfen in `homeassistant/helpers/storage.py` der Mindestversion). Sonst gilt
    `store_lost` → Flotten-Hold 24 h, die sichere Richtung.
  - Als Notbremse schaltet `self_healing_enabled = aus` das Modul flottenweit ab.

### 9. Offene Fragen aus Abschnitt 16, wie C2 sie behandelt

| # | Behandlung in diesem Plan |
|---|---|
| Q3 | E2 |
| Q5, Q6 | bleiben streng: gesperrt (Nicht-Ziel), keine Entscheidung nötig für C2 |
| Q7 | bleibt: Auto-Heal nur Risiko ≤ 1, kein schreibendes Auto-Heal in C2 |
| Q8 | kein Watchdog (Nicht-Ziel) |
| Q9 | unverändert bis zu einem Wiederherstellungs-Ausführer; C2 ändert Playbook F nicht |
| K1-1 | bleibt über `core_audit`; eigene Time-Machine-Art später (nicht C2) |
| K1-4 | C2-F |
| K1-5 | C2-B (Zähler `evicted_terminal` im Store-Minor 3) |
| K1-6, K1-7 | C2-C bzw. C2-F |
| I-1 | bleibt: kein Halb-offen nach Zeit |
| I-2 | C2-D2 (AK7) |

## Sicherheit

### Risikoauslöser des Skills, einzeln

- **rpcd-ACL und `ACL_VERSION`:**
  - **E2 = A (Empfehlung):** keine Änderung. `ACL_VERSION` bleibt 8. Die Vorabprüfung fragt das
    Recht über `session access` (`permissions_present` `unknown` → gesperrt).
  - **E2 = B:** Es braucht ACL v9 mit `rc: ["init"]` im Schreib-Abschnitt.
    - rpcd-ACLs können **nicht nach Parameter einschränken**: `rc init` erlaubt jeden Dienst und
      jede Aktion, auch `firewall stop`.
    - Ein Deploy startet rpcd auf jedem Router neu.
    - `_forbidden_optional_right` müsste gelockert werden (`acl_provisioning.py:723-735`).

    Diese Variante erweitert die Rechte also, statt sie zu begrenzen.
- **Neue ubus-/SSH-Aufrufe:** Es gibt zwei neue ubus-Aufrufe, beide außerhalb des Polls:
  `rc init` (schreibend, nur Executor) und `session access` (lesend, nur Vorabprüfung). Kein SSH.
  Tests:
  - neue Aufrufliste je Ausführung;
  - `tests/test_wifi_switch_ids_v1492.py` unverändert;
  - Router-Modell `tests/full_router_kit.py` um `rc init` (Status 0/6/Timeout) und
    `session access` ergänzen.
- **Options-Struktur, Config-Entry-Version:** keine Änderung. Der Modus je Router liegt im
  heal-Speicher (`set_settings`), nicht in den Options.
- **unique_ids/Registry:** keine neue Entität. Der Snapshot-Test bleibt unverändert grün (AK11).
  Ein statischer Test hält fest: kein Knopf, kein Schalter, kein Dienst für Self-Healing.
- **Diagnostics/Logs/Notifications:**
  - `diagnostics["self_healing"]` meldet `write_path: true`, `release_mode: approval_available`
    und Zähler der Ausführungen und Ausgänge. Weiterhin keine Router-, Aktions- oder Entry-IDs
    (`diagnostics.py:670-677`).
  - Logs nennen nur Typ und Code, nie Host oder Token.
  - Das Bus-Ereignis bleibt ohne Adressen.
  - Notifications: keine neuen (Reparaturhinweise sind Nicht-Ziel). **Vorschlag:** Später ein
    HA-Repair bei MANUAL_RECOVERY_REQUIRED, als eigenes Paket.
- **Logik über mehrere Router:** Höchstens eine Aktion gleichzeitig in der Flotte (`LoopLimits`),
  die Flotten-Pause bleibt. Ein dnsmasq-Neustart am Gateway trifft die Clients aller APs. Darum
  `components_known` streng und ausführbar zuerst nur `dnsmasq` (E4).

### Missbrauchswege und Gegenmaßnahmen

| Weg | Gegenmaßnahme |
|---|---|
| Automation oder Skript mit **Long-Lived-Token eines Admins** gibt frei | E5: schreibende Routen nur mit Browser-Sitzung (Token-Typ `normal`), sonst 403. Zusätzlich verlangt die Freigabe `binding_hash` und `preflight_fingerprint` aus einem frischen GET. Ein blindes Wiederholen scheitert an der Gültigkeit von 120 s |
| Nicht-Admin, Automation-Kontext, HA-Dienst | 403 vor allem anderen. Guard prüft den Akteur gegen `hass.auth` neu und lehnt CRITICAL im Automationskontext ab (`core_models.py:1545-1582`). Es gibt keinen Dienst |
| Wiederholte oder doppelte Freigabe | `Idempotency-Key` (24 h), einmalige Guard-Erlaubnis, EXECUTING nur einmal (Modell) |
| Zustand ändert sich zwischen Freigabe und Ausführung | letzte Vorabprüfung + `binding_hash` → `binding_changed`, neu vorschlagen |
| Eingeschleuste Parameter (Dienstname `firewall`, `; reboot`) | geschlossene Menge im Katalog, erneute Prüfung in `ValidatedAction`, Ticket und `restart_service_typed`, kein SSH. Router-Antworten werden nie als Befehl genutzt |
| CSRF | Annahme: HA-API nutzt Bearer-Token, keine Cookie-Session → nicht anwendbar. In C2-E belegen |
| Gefälschter Vorfall treibt Neustarts | Schutzschalter nach 1 Fehlschlag, 2 Versuche/24 h, Abklingzeit 30 min, Flotten-Pause, Freigabe durch einen Menschen je Aktion (E3/E4) |
| Panel für alle geöffnet | schreibende Routen ignorieren `_panel_open_to_all`, immer nur Admins |
| Reparatur verdeckt Angriffsspuren | Security-Veto ab `warning` sperrt das Schreiben, Audit im Sicherheitsring |

### HA-Neustart mitten in einer Aktion

| Zeitpunkt | Ergebnis |
|---|---|
| vor dem dauerhaften Schritt (APPROVED) | Neustartregel: CANCELLED, Freigabe `invalidated`, kein Aufruf |
| dauerhafter Schritt geschrieben, Aufruf nicht gesendet | VERIFYING `interrupted` → Prüfung ohne Wirkung → MANUAL_RECOVERY_REQUIRED + Hold. Streng, weil unklar ist, ob gesendet wurde |
| Aufruf gesendet, Ergebnis nicht geschrieben | wie oben, `call_result` unbekannt → nie gutgeschrieben |
| VERIFYING | Selbstschleife einmal, Prüfung neu geplant, Urteil nach `planned_end` |

In allen Fällen wird nie erneut ausgeführt, und der Schutzschalter ist offen (aus dem Datensatz
abgeleitet und mit C2 gespeichert).

### Router offline mitten in der Aktion

- Timeout oder Verbindungsabbruch beim Aufruf: `inconclusive` → VERIFYING. Bleibt der Router weg,
  ist der Poll veraltet, die Fakten sind unbekannt, und `planned_end` liefert `cannot_tell` nach
  höchstens 3600 s → MANUAL_RECOVERY_REQUIRED + Hold.
- Verlust des Verwaltungswegs nach 120 s → `new_fault` → ESCALATED + Hold.
- Kein Wiederholen, keine Folgeaktion.

## Alternativen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: ein großer PR „C2“ | ein Review | > 3000 lines, review hardly thorough, ACL/Store/UI mixed |
| **B: eight packages with their own PR (recommendation)** | Each package has a clear risk trigger, review can be done, the early packages don't change anything for users more PRs, order mandatory because of the same files (`heal_engine.py`) |
| C: auto-heal for read actions first, write later | less risk | does not solve problem C2 |

**Recommendation:** B. As with B-L2, it can only be executed with C2-D2 (sets
`EXECUTABLE_IN_RELEASE`), accessible only with the routes (C2-E), visible only with the tab
(C2-G).

## Risks and Compatibility

- **R1 False success:** A restart apparently “helps” because the problem went away anyway.
  Countermeasure: Package H rules (`cleared_by_itself`, effect must be seen).
- **R2 Saved, non-running configuration becomes live:** This fact is unknown (E3).
  Countermeasure: Check mark in dialog, save beforehand, hold on failure.
- **R3 dnsmasq at the gateway gone:** DNS and DHCP are down for the entire fleet. procd starts one
  crashed service, but not in the event of a configuration error. Countermeasure: manual
  Restoration, Hold. Check A4 (administrative route without DNS).
- **R4 rights:** If the root login `rc/init` is missing, the call `rejected`. That's clean,
  but counts as a failure (circuit breaker). Countermeasure: `session access` in the
  Pre-check, then `unknown`/`fail` instead of calling.
- **R5 clock jump:** A large delay in the wall clock permanently blocks any release
  (`docs/self-healing.md` 7.1). That is the safe direction. Remedy in Store Minor 3
  (C2-B, optional): Hold distance when starting.
- **R6 Store migration 1.2 → 1.3 and downgrade:** See the Way Back section. A tour with the
  real store is being tested.
- **R7 Guard shares only live in memory:** An HA reboot discards open shares. That is
  wanted (restart rule).
- **R8 frontend tests:** The tests deliberately block POST. They are only loosened in a targeted manner: precisely
  a new file `shWriteApi.ts` with an allowlist of paths, and the bundle count will be new
  set. A test prohibits POST to all other files in the tab.
- **R9 version texts “1.54.0”** in code, documentation and UI (references above): C2-H replaces them.
- **HA-Floor:** no new HA API except token type (A3) and `async_call_later` (exists).
- **OpenWrt:** `rc init` is available in procd systems from 19.x (**assumption**). On a dumb AP is
  dnsmasq often. Then `components_known`/`service_running` applies → no suggestion.

## Work packages

All packages: own branch `feature/self-healing-c2-<x>` of current `origin/main`, own
PR, `scripts/checks.py` green, **independent review without open P0/P1** (G4), merge only after
green CI and explicit release. No version number, no CHANGELOG entry before C2-H.

| ID | role | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| **C2-A** | OpenWrt | `restart_service_typed` with `ServiceCallResult`, `async_session_access`, router model expanded. No caller yet | `api.py`, `tests/full_router_kit.py`, new `tests/test_api_service_typed_c2.py` | – | M | ok/rejected/inconclusive depending on ubus status, timeout, connection error, error 6. Foreign name → no network access. Call stack v1492 and unique_id snapshot unchanged |
| **C2-F** | HA | K1-7 own audit module name `self_healing_manual` with prefix `self_healing_manual.`, ring sizes of both rings, K1-4 prefixes | `heal_guard.py`, `core_models.py`, `tm_sources.py`, `core_audit.py` (only if necessary), `tests/test_heal_guard_buttons_v1530.py`, `tests/test_heal_events_audit_v1530.py` (deliberately adjusted) | – | M | Press under your own module, quotas of both rings tested, displacement by pressure does not affect the engine entries, old entries with `self_healing.manual.` remain assigned in the Time Machine |
| **C2-B** | HA | Store Minor 3: Verification fields, `BackupRef` usage, `evicted_terminal` (K1-5), permanent end state with `apply_outcome` (I-2), optional clock distance (R5). Migration 1.2 → 1.3 | `heal_model.py`, `heal_store.py`, Tests | – | L | Round trip of each new field, migration from 1.2, downgrade behavior documented, random tests of the restart rule still green, no caller |
| **C2-C** | HA | Connect fact source: `HealFactsProvider` from playbooks, config link, preflight collector; Security veto from `warning` (K1-6). **Continue just Observe**, `plans` shows real blocking reasons | `heal_engine.py`, `heal_preflight.py` (connection only), `heal_policy.py` (veto to `:458`), tests | – | M | `plans` gives real reasons instead of `no_write_path`/unknown. Zero router calls (recording api). `config_captured` remains strictly implemented until E3 |
| **C2-D1** | HA | `heal_executor.py`, ticket, engine entries for the routes (preflight, approve, reject, cancel, escalate, holds, switch, mode), process PREFLIGHT (with backup) → WAITING_APPROVAL → APPROVED → final pre-check → redeem/`consume` → EXECUTING → call → VERIFYING/FAILED, guard actions, audit content (`call_result`) in `heal_journal.py`, E3/E4. **`EXECUTABLE_IN_RELEASE` and `WRITE_PATH_AVAILABLE` remain unchanged**, can only be executed in the test via a switch in the test environment | new `heal_executor.py`, `heal_engine.py`, `heal_preflight.py`, `heal_journal.py`, tests | C2-A, C2-B, C2-C | L | AK3, AK4 (engine side), AK6, AK8 as tests. Static test: only the executor calls `restart_service_typed`. In the productive path there are still zero router write calls |
| **C2-D2** | HA | VERIFYING with `heal_verify` and deadlines, restart after restart, final state with `apply_outcome` in a permanent letter, **then** `EXECUTABLE_IN_RELEASE += service.restart` and `WRITE_PATH_AVAILABLE = True`, diagnosis `write_path` | `heal_engine.py`, `heal_catalog.py`, `diagnostics.py`, Tests | C2-D1 | M | AK5, AK7 as tests with real store (reboot in each phase, two restarts in VERIFYING). Only this package makes the writing path accessible |
| **C2-E** | HA | writing routes (settings, preflight, approve, reject, cancel, escalate, breaker/acknowledge, holds/release, stuck/release), token type check (E5), idempotency. Only calls the engine entries from C2-D1 | `heal_views.py`, tests | C2-D2 | M | AK2, AK4, 401/403/410/503/400 order, 8 KiB, unknown keys, long-lived token 403, CSRF finding documented |
| **C2-G** | Frontend | Tab: Block `escalation`, release process (two-stage, mandatory check mark), mode per router, confirm holds/switches, honest note above. `shWriteApi.ts`, tests specifically relaxed, bundle new, `_PANEL_VERSION` new | `frontend/topology/src/enterprise/selfhealing/*`, `dist/topology-bundle.js`, `topology_panel.py` | API contract from C2-E | L | AK10. `node --test` green, non-admin without buttons, POST only in `shWriteApi.ts`, mobile phone view checked (screenshot) |
| **C2-H** | Documentary/Release | `docs/self-healing.md` (Sections 1, 6, 7, 10-16), README, CHANGELOG, TODO, replace version texts "1.54.0", overall review, release PR | Documentation, texts in `heal_*.py`, `manifest.json` | all | M | G5. Full test runs, upgrade path 1.58.x → retested, validation gaps identified |

**Order and parallelism (same files never parallel):**
- **Shaft 1, parallel:** C2-A (`api.py`), C2-F (`heal_guard.py`, `core_models.py`,
  `tm_sources.py`), C2-B (`heal_model.py`, `heal_store.py`) and C2-C (`heal_engine.py`,
  `heal_preflight.py`, `heal_policy.py`). The four do not have a common file, checked in
  Planner review. `heal_guard.py` only imports `const` (`heal_guard.py:57-60`). If too little
  Review capacity is in the order A → B → C → F.
- **Wave 2:** C2-D1 to A, B, C (touches `heal_engine.py` and `heal_preflight.py` like C2-C →
  never parallel).
- **Wave 3:** C2-D2 to C2-D1 (same file `heal_engine.py`).
- **Wave 4:** C2-E to C2-D2. C2-G may run **parallel to C2-E** (disjoint files) as soon as
  the route contract from Section 3 is stipulated in the C2-E-PR. C2-G will only be merged later
  C2-E.
- **Wave 5:** C2-H, then hardware sample (bottom), then release release.

**Blocks due to parallel work (as of 2026-12-06):** A fix to `switch.py` is running in parallel
and `follow_*.py` (PR follows) and a fix on the frontend.
- **C2-F only starts after merging the `switch.py`/`follow_*` fix.** C2-F modifies these files
  Although not itself. But it changes `heal_guard.py`, and its `async_manual_action` becomes
  `switch.py:250,273,479,491` and `follow_engine.py:786`. It also fits the tests
  Button presses on. Check the merged version to see whether call points have changed.
- **C2-G only starts after merging the frontend fix.** It rebuilds the bundle
  (`dist/topology-bundle.js`) and sets `_PANEL_VERSION` (`topology_panel.py`). Both
  inevitably overlaps with every other front-end PR.
- **C2-A, C2-B, C2-C, C2-D1, C2-D2, C2-E** do not touch `switch.py`, `follow_*.py` or that
  Front end. Before starting C2-A, check whether the `switch.py`/`follow_*` fix `api.py`
  changes. If so, C2-A will only start after its merge.
- **C2-H** changes `heal_*.py` texts and documentation and runs alone as the last package anyway.

**Per package: files, acceptance criteria, tests, not parallel to**

| Package | Files (final; new files marked) | AK | Tests (new files, plus always all `tests/test_heal_*_v1530.py`) | Not parallel to |
|---|---|---|---|---|
| C2-A | `api.py`, `tests/full_router_kit.py`, new `tests/test_api_service_typed_c2.py` | AK11 (call list/unique_ids), precursor to AK3/AK6 | `test_api_service_typed_c2.py`; unchanged green: `test_wifi_switch_ids_v1492.py`, `test_unique_ids_snapshot_v1494.py`, `test_api.py` | any PR that modifies `api.py` or `tests/full_router_kit.py` |
| C2-B | `heal_model.py`, `heal_store.py`, new `tests/test_heal_c2_store.py` | Precursor to AK5/AK7 (fields, permanent final state) | `test_heal_c2_store.py` (round trip, migration 1.2 → 1.3 with real store, downgrade, `evicted_terminal`); unchanged green: `test_heal_model_v1530.py`, `test_heal_store_v1530.py` | C2-D1 and C2-D2 (read the new model) |
| C2-C | `heal_engine.py`, `heal_preflight.py`, `heal_policy.py`, new `tests/test_heal_c2_facts.py` | AK1 (zero router calls, continue observing) | `test_heal_c2_facts.py` (real ban reasons in `plans`, veto from `warning`, recording api without calling, stable fingerprint when collecting twice) | C2-D1, C2-D2 (same files) |
| C2-F | `heal_guard.py`, `core_models.py`, `tm_sources.py`, possibly `core_audit.py`, `tests/test_heal_guard_buttons_v1530.py`, `tests/test_heal_events_audit_v1530.py`, new `tests/test_heal_c2_audit_module.py` | AK9 (own module name, prefixes) | `test_heal_c2_audit_module.py` (odds of both rings, displacement, old prefixes in Time Machine) | Fix to `switch.py`/`follow_*.py` (only after its merge); every PR to `core_models.py`/`tm_sources.py` |
| C2-D1 | new `heal_executor.py`, `heal_engine.py`, `heal_preflight.py`, `heal_journal.py`, new `tests/test_heal_c2_executor.py` | AK3, AK4 (Engine), AK6, AK8, AK9 (`call_result`) | `test_heal_c2_executor.py` (each condition from AK3 individually, backup on, permission expired, abort/mode change in between, `rejected`/`inconclusive`, static test “only executor writes”) | C2-C, C2-D2 |
| C2-D2 | `heal_engine.py`, `heal_catalog.py`, `diagnostics.py`, new `tests/test_heal_c2_verify_flow.py` | AK5, AK7, AK1 (default remains Observe) | `test_heal_c2_verify_flow.py` (HA restart in each phase and twice in VERIFYING with real store, router offline, `apply_outcome` in the same letter); `test_diagnostics.py` | C2-C, C2-D1 |
| C2-E | `heal_views.py`, new `tests/test_heal_c2_write_routes.py` | AK2, AK4 (route) | `test_heal_c2_write_routes.py` (rights order, long-lived token 403, 8 KiB, idempotence, no services/buttons static); `test_heal_views_v1530.py` | every PR to `heal_views.py` |
| C2-G | `frontend/topology/src/enterprise/selfhealing/*` (new `shWriteApi.ts`), `shApi.test.mjs`, `shBundle.test.mjs`, `dist/topology-bundle.js`, `topology_panel.py` | AK10 | `node --test` the tab tests with targeted relaxation (POST only in `shWriteApi.ts`), render test release dialog and `escalation` | Frontend fix (only after its merge); any other PR who builds the bundle |
| C2-H | `docs/self-healing.md`, `README.md`, `CHANGELOG.md`, `TODO.md`, texts in `heal_*.py`, `manifest.json` | G5, all AK as a total run | full `pytest` run, `scripts/checks.py --frontend`, upgrade path | all other C2 packages (runs last) |

All packages need an independent review without open P0/P1 findings and green CI beforehand
Merge. C2-D1, C2-D2 and C2-E also require a safety review.

## Validation plan

- **Local (without hardware):**
  - `python ~/.claude/skills/project/scripts/checks.py` (+ `--frontend` for C2-G);
  - `pytest` of all heal tests;
  - State machine random paths with executor proxy;
  - HA's real store for restart and readback cases;
  - `scripts/mock_router.py` for an end-to-end run: Incident → Release → `rc init` on Mock →
    Testing with an accelerated safety clock.
- **CI:** tests (Py 3.13/3.14), hateproof, hacs per PR.
- **Can only be tested on real hardware (validation gaps until then):**
  - A1 and A2: root login rights, `session access`. **Reading**, still needs it
    Allowing the user to access.
  - A4: Administrative route without DNS (read config entries).
  - Real pause duration and procd behavior of a dnsmasq restart (A5).
  - Verification with real polls and network intelligence incidents.
- **Hardware steps that require the user's explicit approval** (individually for each action,
  about the master with direct quote):
  1. **Update the instance** to the release candidate (HA backup beforehand, no printing in progress).
  2. Put **a** router in sharing mode. Suggestion: first use a dumb AP
     running dnsmasq, if available, otherwise `openwrt` (gateway) in a time window without
     Usage.
  3. **A** release of a `service.restart dnsmasq` from a real or artificial one
     triggered incident. This is a router write access and needs the release exactly
     this action. Do not cause the incident beforehand by interfering with the router.
  4. Then reading: Audit, Dataset, Hold/Switch, Service PID.

  Way back: Mode back to Observe. If failed `ssh openwrt '/etc/init.d/dnsmasq restart'`
  by the user.
- **Review:** each PR independent (fresh agent or `/code-review` only with diff and the AKs
  this plan). C2-D1, C2-D2 and C2-E also have a safety review (`/security-review`).

## Decisions E1–E5 (decided 2026-12-06)

**Decided by the user on 2026-12-06**, according to the recommendation. He submitted it
Master the question “Are you releasing the C2 plan with the five recommendations?”, the user’s answer
is literally: “Yes, release like that”.

| # | decision |
|---|---|
| E1 | After the update, every router remains in Observe. An admin switches on the “release” mode for each router themselves. |
| E2 | No ACL change, `ACL_VERSION` remains 8. The call runs via the root login, the permission is checked via `session access` before each execution. |
| E3 | An unknown fact “saved configuration is running” is not critical in the release path. There is a mandatory check mark in the dialog and a backup beforehand if the option is on. He remains critical for Auto-Heal. |
| E4 | Initially only `service.restart` can be executed for `dnsmasq`. It is released per action (data record), for a maximum of 15 minutes and once. |
| E5 | Writing routes only from a browser session. Long-lived tokens are rejected, including those from admins. |

The reasons are below in the original questions.

1. **E1 - Default after the update:** Every router remains in Observe and switches on an admin
   “Share” mode for each router?
   **Recommendation: yes.** This corresponds to decision Q2. There is no surprise effect
   during the update, and the write path is deliberately opened router by router.
2. **E2 – Rights for `rc init` (Q3):**
   - A: no ACL change, access via root login like the existing service buttons,
     Check the right before each execution using `session access`;
   - B: ACL v9 with `rc/init`.

   **Recommendation: A.** rpcd cannot limit `rc init` to dnsmasq/odhcpd, so there would be v9
   *more* rights and cost an rpcd restart on all six routers. One of your own
   rpcd user remains a later package.
3. **E3 - Unknown fact "saved configuration running" (`config_captured`):** It locks
   `service.restart` always today. Options:
   - A: rate as **not critical** on the release path. There is a mandatory check mark for this
     Dialogue, a backup beforehand (if the backup option is on), and for Auto-Heal it stays
     critical;
   - B: leave it strict, then C2 can never be executed;
   - C: build a detection first (comparing service start time against the last one
     saved `dhcp` change).

   **Recommendation: A.** C would be heuristic and would hold up C2 for a long time. A conscious yes from the admin
   more honest than an uncertain recognition.
4. **E4 – What actions in the first step:**
   - only `service.restart` for **`dnsmasq`**;
   - or `odhcpd`. This needs its own reading service list for self-healing because
     `DEFAULT_SERVICES` would create new buttons and unique_ids.

   **Recommendation: only dnsmasq.** Playbook A and B cover the most common cases. odhcpd comes
   as a small follow-up package if the hardware sample was good. Everything else remains blocked (Q5–Q7
   strict). In both cases the following applies: **each version needs its own release**, none
   Action runs without. Released **per action (data record)**, not per playbook. The release
   binds to `binding_hash` and pre-check, valid for a maximum of 15 minutes and once.
5. **E5 – Release only from a browser session:** Should the writing routes be long-lived?
   Reject tokens, even those of an admin?
   **Recommendation: yes.** Otherwise an automation with `rest_command` and admin token can be released and
   In this way, the rule “only one person gives free” can be circumvented. Costs: Approvals only take place in the panel, not via
   script. This is intentional.

## Decisions

- 2026-12-06 – Plan suggests **no route `…/execute`**: Release means let it be executed –
  less attack surface, no state with open, unexecuted release - plan (proposal,
  Part of the plan release).
- 2026-12-06 - Self-Healing **never writes about SSH**, not even as a way out - threat model
  “never SSH for write access” (`docs/self-healing.md` Section 14) – adopted.
- Previous decisions of the owner continue to apply: Default on/Observe (Q2), buttons “Lock
  and Audit” (Q4 b), Merge only after independent review and green CI, K1-6/K1-7 for that
  Writing release.

## Test protocol

- 2026-12-06 `claude/self-healing-c2-plan-1d5ff5@16451f7` – plan only, no code. Current status
  collected and randomly sampled by three Clawd researchers (heal_*, Core/Config/api, Frontend).
  read (`heal_engine.py:135`, `heal_catalog.py:418-420`, `heal_preflight.py:1249-1260`,
  `acl_provisioning.py:139-142`, `:723-735`, `api.py:5443-5467`, `const.py:682`,
  `heal_escalation.py:860-868`, `core_guard.py:794`). No tests were run, no router or
  HA access.
- 2026-12-06 - Clawd Planner review of the draft. Incorporated:
  - Backup before WAITING_APPROVAL (otherwise always `binding_changed`);
  - Engine requests and redeems itself (`core_guard.py:636`);
  - Total period of security;
  - Abort or mode change between release and call;
  - Prefix renaming for K1-4/K1-7 with subsequent files;
  - Safety ring quota;
  - C2-D divided into D1/D2;
  - `heal_journal.py` assigned;
  - C2-C in wave 1;
  - AK5 clarified.
- 2026-12-06 – Plan released by user (“Yes, release like this”, via master). E1-E5
  entered, table “Per package” and blocks due to parallel work added. Documentary PR against
  `main`, not merged.
