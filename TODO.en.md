[English](TODO.en.md) · [Deutsch](TODO.md)

# TODO — ha-openwrt-router

As of: 2026-11-30 · Version: v1.53.0

---

## Backlog

### Open from 1.59.9 (self-healing “Release…” for waiting restarts)

- [ ] **Check on the real panel (only with user approval, lock only in the test instance
  open):** A `service.restart` entry in "awaiting release" shows "release..." if
  nothing blocks; `GET selfhealing/v1/plans?action_id=<id>` provides exactly one plan
  `action_type: service.restart`. In 1.59.9 only proven by testing.
- [ ] **Tab: “What would block” on a waiting reboot (Review 1.59.9, P2).** The plan
  A `service.restart` in “waiting for release” always has `not_in_planning` in `blockers`
  and `nothing_executable` (state outside `_CLOSABLE`, `plan_for` never executable), often too
  `insufficient_evidence_sources`. They are not in `blocked_by` and block the release
  not, but the block “What would block” shows it next to “Unlock…” (see also
  “Executable: no”). Suggestion: for data sets outside of the planning there only `blocked_by`
  show (API remains the same; bundle and `_PANEL_VERSION` new).
- [ ] **Tab: clearly display ongoing inspection.** During `verifying` the tab shows
  `verification` with `before {}`, `after {}`, `checks []` – that looks like “no measurement”
  (Acceptance 2026-12-08, run 4, ap5). No logic error: the previous measurement is in
  `action.verify.before` (written before the router call, `heal_engine.py` `_async_execute`,
  step `intent_written`); `verification` is only written at the final verdict
  (`_verified_changes`, “not final yet: nothing is written”). Judgment will be made after at the earliest
  `VERIFY_SETTLE_S` (600 s) and with the clock (`TICK_S` 300 s); only an incident that has been resolved counts
  according to `VERIFY_CLEAR_HOLD_S` (300 s). Suggestion: at `verifying` “Inspection ongoing, verdict
  at the earliest…” plus `verify.started_at` and “Previous measurement available: yes/no”.
  `verify.before` instead of empty measured values. Confirmed live: The entry from run 4 ended after
  Filled with `verified_repaired_by_action`, `before`/`after` for around 33 minutes.

### Open from 1.59.8 (Self-Healing Info incidents on uplink #154)

- [ ] **Check on the real instance after updating to 1.59.8:** facts route for ap3:
  Open info incidents on Gateway/ap2 are under `uplink_incidents_ignored`; latch closed;
  Tab shows the red message when the preliminary check is locked (only visible when the lock is open).

### Open from 1.59.7 (ap5/ap6 in NI tree #152)

- [ ] **Check on the real instance after updating to 1.59.7:** Route `selfhealing/v1/facts`:
  `routers_without_place` = 0; ap5 under ap2 with observed edge; ap6 under ap4 with
  Mesh Edge (`link` = `mesh`); Checkmark list for ap3 without ap5. Log without errors of the new one
  Mesh query, self-healing continue to “observe”.

### Open from the “Info incidents on the uplink” fix (Self-Healing, PR #154)

- [ ] **Count security findings for a single client only at the client's router.**
  Today an open find without `router_id` counts (e.g. `trust_suspicious`, `wifi_multi_ap_auth`:
  the client moves, therefore no router) for each router (`heal_preflight._security_fact`)
  and raises the risk to HIGH (`heal_policy`) via `open_security_finding`. In
  During the acceptance run, two warning findings for ONE client blocked the repair of ap3. Suggestion:
  real fleet findings (management, ACL, configuration) further fleet-wide; Client finds only on
  Router on which the client is currently hanging (or just displaying); unknown types of finds
  fleet-wide (fail-closed). Change preliminary and guidelines pages together, with tests for each type of discovery.
  Information discoveries do not count today (`finding_vetoes`).
- [ ] **Recreate silent click on “Release and Run”.** During the course of 2026-12-07 was
  the entry 2.4 s after “Start preliminary check” is already `cancelled`/`preflight_blocked`; the
  The user was then able to press “Release and execute” and the server received an audit
  Nothing wrong, there was no response. The code only releases when
  `waiting_approval` frees and locks the dialog when changed (`shFlow.ticketMatches`); like that
  Clicking was possible, it doesn't follow. With the new reload (every 2 s during
  `preflight`) and the note at `preflight_blocked` in the browser; if the button
  is still accessible: Find the cause and add a test in the tab.
  As of 1.59.10: Not the same place as the silent 409 in the preliminary check (that has been fixed).
  The one silent exit in the code (`shFlow.confirm` with changed entry) now reports
  "Not sent: the process has changed..." (`not_sent_changed`), and any rejection
  of the server shows a visible notice. The re-enactment of the real process is still missing.

### Open from 1.59.6 (LLM connector #149, NI router addresses #150)

- [x] **Check on real instance after update to 1.59.6** (done 2026-12-07, tree as expected, no new incidents): Route
  `selfhealing/v1/facts` as admin: `topology.routers_without_place` = 1 (the mesh AP); the AP
  behind the first dumb AP with `in_topology true`, parent of this AP, edge observed,
  Depth 2, `dependants_sure false`, `dependants_unconfirmed` with the derived or not at all
  attached routers. Diagnostic block `intelligence.topology` with all APs. Self healing
  continue to “Observe” everywhere, write routes 403. New NI reports and incidents after
  View update (expected, see CHANGELOG “After the update”), `binding_changed` frequency
  observe.
- [ ] **Check LLM connector with a real MCP client** (Claude Desktop or Claude Code on
  `/api/mcp/openwrt_router`, own admin): all seven tools, no MAC in the answers,
  Repair note `llm_connector_mcp_exposure` with open `/api/mcp`, audit counter per hour.

### Open from 1.59.5 (Self-Healing Neighbors #146, NI Topology #147)

- [ ] **Check on the real instance after updating to 1.59.5** (checklist in the release PR):
  Router tree in diagnostics (`intelligence.topology`), APs behind an AP with space,
  Route `selfhealing/v1/facts` as admin, continue to “watch” self-healing everywhere,
  Write routes 403.

#### NI Topology: LLDP behind derived edge (PR #147)

- [ ] **Switch port assignment as evidence for the NI tree:** the port assignment of the managed
      Switch (`switch_fdb` / `topology_switch`) as an additional derived document in
      Take `net_rules.build_topology`. Today an AP without LLDP is hanging behind another AP
      (e.g. on the `lan2` of the AP) via derivation on the gateway because its FDB has it on the switch port
      shows (docs/network-intelligence.md, “How the router tree is built”).
- [ ] **Derivation from the FDB even without ARP:** today the derivation needs the address of the
      other router in the ARP table next to the FDB entry (`trunk_port_map`). About the
      The router's own MACs (`collect_own_macs`) could also be used without an ARP entry
      assign to a port.
- [ ] **Audit for (fleet) maintenance:** Set and stop maintenance via
      `intelligence/settings` (`OpenWrtIntelSettingsView.post`) does not write an entry into the
      Audit (`core_audit`). Retrofitting (who, when, router or fleet, duration).
- [ ] **Fleet maintenance in diagnostic download:** the block `intelligence` only shows maintenance
      of the router (`maintenance`), not that of the fleet (`settings.maintenance.fleet_until`).
- [x] **Router without space does not count for any parent:** `behind` or `dependants` of the real one
      The parent and all routers above it would then be too low. Solved (Fix after 1.59.5):
      `Topology.unsure_of` names any router with no space or with derived edge on the way
      upwards; Self-Healing then reads `dependants` as a minimum value, risk at least MEDIUM,
      Tick the name of each router (docs/self-healing.md 18.12).
- [x] **ap5 (FRITZ!Repeater) mount correctly via fleet-wide ARP/FDB comparison:** ap5 hangs
      derived below the gateway, one level too high. Evidence on the real network: the Bridge-FDB from
      ap2 displays ap5's MAC (from the gateway's ARP table) to ap2 `lan2`; ap2's trunk map knows
      ap5 just doesn't because ap5 isn't in ap2's ARP. Idea: Trunk maps from your own FDB and
      the ARP tables of the entire fleet (MAC → router), then the existing one takes effect
      Derivation. After that, ap5 drops out of the checkmark list at ap3/ap2 (18.12), provided the edge
      observed or otherwise secured. Model: `tests/fleet_real_net_case.py`.
      Done (after 1.59.6, `fleet_trunk_maps`): ap2's trunk map knows ap5 at `lan2`; with ap5s
      LLDP of ap2 on its way up the edge is observed, ap5 fails at ap3/ap2
      the checkmark list. Not yet tested on the real instance (after release).
- [x] **mount ap6 (802.11s mesh):** ap6 attaches to ap4 via mesh, neither side shows this in LLDP
      or FDB (ap6 has an empty bridge FDB), therefore no space. Idea: Mesh peers out
      `iwinfo`/`iw dev mesh0 station dump` (MAC of the peer → router via `collect_own_macs`) as
      own observed edge type. Until then, ap6 is on the checkmark list for every router
      (18.12). Done (after 1.59.6, `api.get_mesh_peers`, edge `mesh`): ap6 hangs observed
      to ap4, `routers_without_place` = 0. **Rest:** ap6 remains on the checkmark list at ap2/ap3,
      as long as ap4 itself is only connected to the gateway (no LLDP between gateway and ap4).
      Not yet tested on the real instance (after release).
- [ ] **Port names LLDP versus FDB (`eth0` vs. `eth0.1`):** a router names its way up
      in LLDP unlike in the FDB, the LLDP run holds the port for one down and can
      hang the parent under it (upside down edge, as in 12822fb). The
      Base name equation from 3416c1c is withdrawn: it attached a router with
      `local_port='wan.1'`, which then became a candidate for router above it (Gateway 0 instead of 3
      dependents), and considered `eth0.1` and `eth0.2` to be the same (correct edge rejected).
      Solution would need `local_port` from the trunk map and only base↔subinterface
      equate, never `.1`↔`.2`. An LLDP port name also acts as `local_port` in the
      Derivation and can mount a router there incorrectly.
- [ ] **Router without lldpd passing through LLDP (Review #147 Round 4, P2):** real G–A–X–B, X
      by derivation under A, A sees B through X via LLDP → B hangs observed under A
      (one level too high), X counts 0 dependents. Remedy: no space in `_LldpWalk._below`
      if `node` already has a child on the same port without its own LLDP data. Before
      Check real hardware whether something like this happens (Linux bridge does not pass LLDP).
- [ ] **Ambiguity caused by new observed edges (Review P2-1):** real G–A–B–C; after one
      new observed edge, the rule “exactly one next candidate” of the derivative can be used (step
      2) become ambiguous for C, C then remains without space. For C itself, certain (unknown), the
      Parent numbers are then considered the minimum value (18.12). Not intentionally changed.
- [ ] The first LLDP run from the gateways only sets a child's own port from its own
      LLDP; If the parent's entry is missing, `local_port` remains empty (the new run from
      The trunk map then takes the remaining routers). Adjust if it bothers you.

#### Self-Healing: switched off or silent router entries (PR #146)

- [ ] **Save last known location per router entry:** Network Intelligence forgets this
      Uplinks an entry when unloading and after a reboot. With a saved one
      The last location (and the last read DNS destinations) could be a switched off router
      was demonstrably behind the target or used their address, continue to be hard blocked instead
      can only be confirmed with a checkmark (docs/self-healing.md 18.10). For a loaded, since
      If the router is unreachable for 30 minutes, the derivation is already reading its last data
      Memory (Review P1-2); they are missing after a HA restart or for deactivated entries.
- [ ] Check on real hardware and in the browser: dialog with checkmarks for each switched off router,
      Release only with all ticks checked; a loaded router that doesn't respond for 30 minutes,
      appears in dialogue; Routers with the same name have their short identifier.

### Open from 1.59.4 (Before/After and Sleep Detection #144, Self-Healing C2-I #143)

- [ ] **Check on the real instance after updating to 1.59.4** (checklist in the release PR):
  Before/after without incorrect “gone” entries, event sensors “· sleeping”, gaps “not
  observed”, self-healing continues everywhere “observing”, writing routes 403.

#### Self-Healing C2-I (PR #143)

- [ ] Note for people in the release dialog or in the preliminary check: At the access point
      without a pool, `service_dependant_clients = 0` (master decision) applies. A client that
      If the AP address is permanently entered as DNS, it is invisible. Needs a new one
      Check/notice code, frontend text (`shTexts.ts`) and a bundle rebuild with new
      `_PANEL_VERSION`; therefore not in C2-I (docs/self-healing.md 18.9).
- [ ] `enabled` for the procd cause only from fresh `rc list` (today up to 6 hours old,
      Review P2-1) and limit the age of the DHCP configuration (up to ~1 h, P2-2) - without new ones
      Router calls can only be solved via time stamps and shorter read cycles. (After a
      Read errors, the DNS dependency is unknown since Review 4; keeps the pool count
      continue with the old status.)
- [ ] Redirects that are only in `confdir` or `/etc/dnsmasq.conf` are seen
      Derivation of the dependent routers not (not part of `uci get dhcp`).
- [ ] Drift branch `drift_in_service_area` → `service_config_unapplied=True` in
      `MemoryFactsProvider.collect` without own test (only `to_decision_input` tested).

#### Before/After, sleeping devices, not observed (PR #144)

- [ ] **Hysteresis for automatic sleep detection** (`client_analysis.detect_sleep`):
  If a device is close to a threshold (10% online, median 600 s, −75 dBm), it can
  Switch class from window to window. Separate switch-on and switch-off thresholds.
- [ ] **Before/After after roaming:** If a client switches from the gateway to an AP, it stands
  in comparison as “gone”, even though he only changed the router. Comparison of all routers
  expand if the snapshots allow it.
- [ ] **CompareView wiring without test:** `utils/compare.ts` is tested, selecting the
  Snapshots in `CompareView.tsx` do not.

### Open from 1.59.3 (Switch Edge #139, Self-Healing C2-G #138 and C2-H #141, Test Environment #140)

- [ ] **Check on the real instance after updating to 1.59.3** (checklist in the release PR):
  Switch edge gateway → switch derived, self-healing tab without controls, all routers
  “Observe,” Write Routes 403.
- [ ] **HACS does not offer new versions in a timely manner.** Installation so far only with
  explicit version information; Clarify the cause (release detection, cache, `hacs.json`).
- [ ] **Preliminary check before the update: “Printer unavailable” is considered “no print”.**
  Clarify whether an unreachable printer can be considered secure or blocked as unknown
  must.
- [ ] **Removal of the self-healing writing path via the panel** on the real instance and on
  Gateway is pending (steps in `docs/self-healing.md` Section 18). Only afterwards and only with
  Open release of user `WRITE_PATH_RELEASED`.
- [ ] **Test with time limit:** `tests/test_core_masking.py::TestHostileNesting::test_wide_dict`
  tests for under 2 s and fails under high load (e.g. test multiple sessions
  simultaneously).
- [ ] **Self-Healing: A saved APPROVAL cannot be activated when the latch is closed
  reset** (would only work via a write route despite the lock; only applies
  developer installations).
- [ ] **Self-Healing: `VERIFY_CLEAR_HOLD_S` (300 s) covers all SSH fallback** (poll
  300 s) only one poll; observe when removing the panel.
- [ ] **Switch edge, P3 from the review of #139:** own line style for “derived”;
  add derived gateway port if only the switch port is entered; Note
  “Order unclear” when two switches are tied.

### Open from 1.59.2 (topology #136, self-healing C2-D1/D2/E and bars)

- [ ] **Check on the real instance after updating to 1.59.2** (checklist in the release PR):
  Uplinks, no double edges in the cabling, empty sockets dark, AP uptime,
  Device tab without placeholder signal, self-healing everywhere “Watch”, write routes 403.
- [x] **Hardware acceptance of the self-healing writing path:** first part occupied on the AP (1.59.3,
  `docs/self-healing.md` Section 18); Panel acceptance see “Open from 1.59.3”.
- [x] **Self-Healing-Tab (C2-G):** Texts, `write_path` and bar as reason for ban in 1.59.3
  (#138).
- [ ] **Configuration Manager: Restore dialog triggers a server run when opened** (should
  only run at the push of a button).
- [ ] **Configuration Manager: Schedule “Daily from 03:30”** against the actual runs
  check.
- [ ] **Panel queries the snapshot several times** (in the browser check three times when loading; on
  the instance is not trailed: one query when loading, one when re-entering, then
  every 30 s).
- [ ] **Security Center: Router names** need a field `router_name` in the backend (like
  `tm_state.py`); raw evidence see 1.58.2.
- [ ] **Topology: two routers only connected via mesh that see each other** - one
  doesn't get a parent router. Panel works in circle cases globally by rank, the backend
  per router (P3 from the review of #136).

### Open from 1.59.1 (Router Card #130, Self-Healing C2-F #129)

- [ ] **Check on the real instance after updating to 1.59.1** (checklist in the release PR):
  Gateway shows exactly WAN, LAN1–LAN3, each AP only its sockets, LED flashes when there is traffic,
  Cables dock into the correct sockets.
- [ ] **swconfig devices (without DSA) only show `eth0` as a socket** because their switch ports do not have any
  have your own Netdevs; Derive ports there from `swconfig`/`switch_vlan` (new data source,
  own plan).
- [ ] **Match mock and real data format:** The mock only had wan/lan1–3 (no WLAN,
  Tunnel and conduit entries) and ports not in backend format `port_stats`, the adapter
  lost the byte counters unnoticed. #130 has gateway and AP of the mock on `port_stats`
  converted; the remaining mock parts (switch, clients, self-healing) against real snapshots
  check or generate from recorded answers.
- [ ] **K1-4:** `self_healing.`/`self_healing_manual.` in `core_models.MODULE_EVENT_PREFIXES`
  (needs entries in `docs/dev/configuration-api-v1.md`), with C2-H.

### Open from 1.59.0 (Router Card #126, Self-Healing C2-A/B/C)

- [ ] **Check on the real instance after updating to 1.59.0** (checklist in the release PR):
  Memory migration of self-healing without errors in the log, further observe, router card for
  Gateway and each AP, tap cable, pull cell phone, switch card unchanged.
- [ ] **Router card: Traffic per port as a rate from the backend** (today it flashes
  Activity LED only after byte counters between two queries).
- [ ] **Router card: RAM history in the backend** (today only from `cpuHistoryBackend.mem`, missing
  otherwise).
- [ ] **Router map: positions per installation** instead of just in the respective browser.
- [ ] **Self-Healing tab: Texts for the check and reason codes from `heal_preflight.py`**
  (around 100 codes without German text). Belongs in the package that contains the block `preflight` in the tab
  makes visible (C2-G). The three reasons `no_facts_source`, `source_error`, `facts_failed`
  have been translated since 1.59.0 (#128).
- [ ] **Make CI job `frontend` the release gate** (`release.yaml` is just waiting today
  tests and hateproof).

### Open from 1.58.2 (WLAN switch #120, panel #121)

- [ ] **Check on the real instance after updating to 1.58.2** (checklist in the release PR):
  Registry without duplicates/unavailable, name and category of switches to `mesh_laden`,
  Client lists on ap5, panel on cell phone and in the companion app.
- [ ] **Question: Lock mesh/uplink off?** A mesh or uplink switch can
  switched off today and then disconnects the router or AP from the network.
- [ ] **Question: Assign client list via channel?** Two switched on interfaces
  of the same band with the same SSID without a known kernel interface (UCI way).
  no client list for now; Check the client interface channel as an additional feature.
- [ ] **Question: `connected_clients` `None` retained?** Since 1.58.2, the attribute can be empty
  be if the assignment cannot be verified; An alternative would be to have your own status attribute.
- [ ] **Security Center: raw evidence** like “login_failures=9 connected_after=False”
  (Python Bool) readable (`SecurityIncident.tsx`, `security_rules.py`).
- [ ] **Security Center: Router as a shortened ID** (“rtr_b5a02d…”) instead of with a name
  (`shortId` to `securityLogic.ts`).
- [ ] **Search does not mark nodes**, it only filters expanded client lists; the
  Card counter remains the same (`TopologyView.tsx`).
- [ ] **Mock data:** aPclient1 shows “4 clients” on the map, in detail “Clients (6)”
  (hardwired into `mockData.ts`, Dev only).

### Automatic detection (Plan `docs/plans/2026-12-01-discovery.md`, 1.56.0)

- [x] Way 1: Manifest matcher DHCP/Zeroconf, anonymous ubus probe, confirmation step.
- [x] Path 2: Candidates from Leases and LLDP, option switch `discovery_suggest`.
- [ ] **Check on the real instance after the release (AK8):** after restart and 60 min none
      Card for your own routers and the switch; Debug log `homeassistant.components.dhcp`.
- [ ] View DHCP browser in HA (user): Are the routers there with host names?
- [ ] Optional later (F2 b/c): Detect IP change of a router (MAC in `entry.data`,
      Minor migration) – initially rejected by the user.

### Self-Healing (Phase 7, developer documentation `docs/self-healing.md`, 1.53.0 Observe only)

- [ ] **Check on the real instance after updating to 1.53.0** (checklist in the release PR):
      +13 entities on six routers, fleet mode “observe”, tab renders, panel version
      `20261130-selfhealing2`, no duplicate or `unavailable` registry entries,
      WiFi switch IDs unchanged, audit entry at the push of a button.
- [ ] **C2, write route (1.54.0):** `restart_service_typed`, executor, release routes,
      `apply_outcome` in the same permanent step as the final state (Sections 10.4, 15).
- [ ] **Tab: Show block `escalation` of the overview (1.54.0)**; the route delivers him since
      Package I, the tab only shows the blocking reasons for the plans (Section 10.4).
- [ ] **Own audit module name for the pressures (1.54.0, K1-7)** and security veto only
      Heavy `warning` (K1-6).
- [ ] Open questions Q3, Q5–Q9, K1-1, K1-4, K1-5, I-1: Section 16 of the developer documentation.

### Network Time Machine (Plan `docs/plans/2026-11-21-network-time-machine.md`, 1.50.0 to 1.52.0)

Developer documentation: `docs/time-machine.md`.

- [x] **Phase A** Read layer: Route `…/enterprise/timemachine/timeline`, one switch for all
      Router, diagnostic block, Enterprise tab “Time Travel” (1.50.0).
- [x] **Phase B** Own index: marks for failures, HA gaps, channel/DFS, uplink and
      Fingerprint, Fault and Configuration Reference Marks, Checkpoints (1.51.0).
- [x] **Phase C** Client sessions beyond 24 hours, with their own switch, rights and
      “Forget Client”; Client Sessions Panel View (1.51.0).
- [x] **Phase D** “State at time T” and comparison of two points in time, routes and
      “State” / “Comparison” panel views (1.52.0).
- [x] **Phase E** assign client brands of the modules to the same client (never via `cli_` values);
      Export for administrators (1.52.0).
- [x] **Phase F** Jumps into the subject tabs (`ref` → Tab, Security Center selects the incident,
      Configuration of the router) (1.52.0).
- [ ] **Remains from Phase F:** Link from the topology to time travel (the topology doesn't know any
      `rtr_…` identifiers; needs an assignment in the backend); in WiFi Intelligence,
      Network Diagnostics and Traffic Analytics select an object instead of just opening the tab;
      Select the version in the Configuration Manager (previously the router).
- [ ] **Known limits of 1.52.0:** Condition only known from the update to 1.52.0; none
      WAN state at time; Versions are the latest kept; Export without
      Client histories and without client filters.
- [ ] **Known limits of 1.52.1 (clock jump, `docs/time-machine.md` 20.3 and 24):**
      Nothing will be deleted because of a clock jump (decision made after the second review by
      PR #72); for this:
      - Return that no jump before corrects (start without RTC and without NTP): none
        Record until the clock reaches the old time, with no upper limit (worst case:
        as long as the clock stood back; “Clear history” ends it). A small jump
        before that just shortens by its size. After the correction, the rest of the remains
        Section unknown to which the time fell back (usually up to one day; in the last
        section before the stop to the stop). The only way it would be better is to assign
        Marks to sections (storage format).
      - Clock forward, then back: no recording as long as the clock was forward; what the
        Line recorded before remains and reads unknown until it is stored
        falls away. Conscious, documented true or unknown exception (`_undoes`), on
        two ways: The clock is then set forward again by exactly the same amount; or her
        was reset while HA was off (the start found the jump back), and in the
        During the remaining waiting time, some major jump occurs (e.g. a host that is longer
        was stopped than the remaining waiting time). Then read the values of the previous ones
        Line before than known, to a date that is late by the old lead: real
        Measurements with incorrect date where 1.52.0 showed “unknown”.
      - Later, idea: certainly shorten the wait. This requires proof that the
        clock ahead (not just a recorded jump forward; a jump forward and a
        the same size jump back looks the same whether the line between was before or
        the lines around it back), e.g. B. a trustworthy time source or the time of
        router. Without a receipt: keep waiting, don't delete anything.
      - NTP sets the clock while HA is off and a recorded jump is in
        the double time: the entire double time remains unknown (at a start 400 days
        back the entire history before the stop, for storage). It's missing at startup
        Measuring whether the watch continues the line before jumping back.
      - P2-2 from the second review of PR #72: With a radio that is permanently off (on
        long section without a new base), a corrected jump remains until the whole
        Span of the jump unknown, for the whole storage (`_clean_cut` ends at the end
        this section). Fix later, e.g. B. with a new base even if there is no radio
        or with the assignment of brands to sections.
      - Jumping ahead with a stamp older than 14 days no longer protects twice as long
        before shortening.
      - Entries from other modules (audit log, configuration backups) from one line
        are further in the list of the timeline.
      - Clock more than 14 days ahead: the storage deletes the real one at the next clock
        History before (even before 1.52.1).
      - P2-2 from the first review of PR #72 (not fixed, just noted here): Client brands of the
        second run, the client stability dates back to `tm_clients.TS_SKEW_MAX_S`.
        `_unseen_jump` doesn't treat them separately: They don't trigger anything, but they've been working since
        P2-1 (fixed: the end of double time comes from the marks of all odds, triggers
        remains the infrastructure) at the end of the double time.
- [ ] **Open findings of the extended oracle (second review 1.52.0)**, only for starting values
      outside of the fixed ones, largely already present before the review:
      - after an unclean stop, an uplink/role change is missing before the last one
        letter was first seen and only then acknowledged (its badge is lost);
      - two radios on the same band: a channel swap is assigned to the wrong radio;
      - `gap_s` of an unclean `ha_gap` can be negative after a clock jump;
      - `radiooff+restartany+jumpback+jumpfwd+eval`, starting value 41: accessibility, role,
        Uplink and radio are considered known at individual points in time without being observed
        were (`*_known_without_observation`); also with the code from 1.52.0 and before
        Review of PR #72, so not created by 1.52.1. Open.
      - `jumpback+jumpfwd` (also `+restartany`), starting value 171: an incorrect uplink
        (`uplink_wrong`); identical to the code from 1.52.0, so not through 1.52.1
        emerged (second review of PR #72, P2-4). Open.
      - `jumpback` and `jumpback+restartany`, starting value 59, as well
        `jumpback+jumpfwd+restartany`, starting value 244: `radio_down_but_present_ambiguous` /
        `radio_wrong_channel_ambiguous` (two radios on the same band, see above); with that
        Code from 1.52.0 identical. Open.
      - `jumpback+restartany`, seed 114: `radio_wrong_channel` (a false known
        channel at individual points in time); with the code from 1.52.0 and before the second review
        from PR #72 identical, so not created by 1.52.1. Open.
      - `jumpback+jumpfwd`, starting values 264 and 298, as well as `jumpback+jumpfwd+restartany`,
        Starting values 261 and 264: already present with the code from 1.52.0 (the review from PR #72
        confirmed that the findings from 1.52.1 are a subset of those from 1.52.0
        are). Open.
- [ ] **Known limitations of Phase A:** only reads what the modules retain (failures and
      Channel changes before a HA restart are missing until phase B); no client brands;
      Configuration changes for number and reference only; more brands with the same
      Timestamps as `limit` are truncated; Configuration versions maximum 500
      and without `until` (older then `cut: unreachable`); the time budget interrupts the
      synchronous reading functions of the modules are not possible; Core module key by name only
      awarded.
- [ ] **Known limits of 1.51.0:** as long as Time Machine is off, nothing will be shortened;
      open intervals are not shortened after 14 days; more reaching into the window
      Intervals as `limit` are truncated; “Forget Client” only in your own history;
      There is no operation for “Forget client” / “Delete history” in the tab.
- [ ] **Check in the browser and in a real instance** (Time Travel tab with all four views,
      Export and jumps at 360/768/1280 px, light/dark; Rights as a non-admin; Switching off deletes it
      Client histories in the real file). So far only tests with mocks and render tests.

### Known limits from 1.49.4

- [ ] **Traffic when changing WAN:** The WAN measurement point depends on the WAN device of the individual poll.
      If the WAN device changes (failover with mwan3, LTE fallback path, `wan` ↔ `wwan0`), begins
      “WAN Entire” new and jumps back when returning; Home Assistant can jump back
      of a `TOTAL_INCREASING` sensor count as consumption (derived, not in HA
      measured), and the overview shows two WAN lines for up to 24 hours. Fixed WAN devices
      are not affected. Digits: `traffic_collect.py` (`wan_device` from `l3_device`),
      `traffic_engine.wan_point`/`_add_totals`, `traffic_entities._wan_total`.
- [ ] **Traffic uplink detection:** `trunk_port_map` contains every host with ARP/FDB entry,
      not just routers; Any LAN port with a known host is considered an uplink, wired
      Client assignments on these ports are no longer necessary; access points usually receive an “uplink
      unknown.”
- [ ] **MAC redaction in free text** (Core, Configuration Manager, Network Diagnostics) applies
      rarely other things: parts of a ULID, number sequences in hyphens or
      Colon shape (`26-11-21-15-30-00`), `commit abcdef123456`, parts of one
      SSH fingerprints. A MAC immediately after a hyphen (`esp-a1b2c3d4e5f6`) is
      not blackened.
- [ ] **Check on real routers** (read only, with release): whether `network.device status` at
      PPPoE/LTE lists the WAN device (`pppoe-wan`, `wwan0`).

### Enterprise Core (Plan `docs/plans/2026-11-17-enterprise-core.md`, 1.44.0)

Branch `claude/enterprise-core-49ade2`. User documentation: `docs/enterprise-core.md`, contract:
`docs/dev/configuration-api-v1.md`, ACL: `docs/dev/acl-tiers.md`.

- [x] Stable router ID, registry, identity, capabilities, audit log (part 1).
- [x] Guard with releases, version storage, Configuration API v1 (part 2).
- [x] 1.44.0: get staged ACL via HA reboots, ACL offering via core
      distribute, `rf.*` from the distributed ACL, option `config_backup_enabled`
      (default off), SSH host key pins per router with confirmation, verdicts Q3–Q6,
      Docking Security Center, Network Diagnostics and WiFi RF.
- [x] **Interface for sharing** (1.45.0, only what the Configuration Manager needs):
      Export, confirm/reset ACL offer `config_backup_read` and SSH pin
      in the panel “Enterprise → Configuration”.
- [ ] **Interface for sharing with other modules and for “Deleting”:** it continues
      no panel tab, service or WebSocket command for `delete`,
      `installation_key_reset` and the applications of other modules.
- [x] **Backup engine (`config-manager`) as provider** (1.45.0): see below.
- [ ] **`rf.*` only from your own ACL file:** Rights from other files in
      The core does not see `/usr/share/rpcd/acl.d/` (then `permission_denied`, although
      rpcd allows it).
- [ ] **Common SSH path does not check host key:** the SSH fallback of the poll and
      the remaining SSH calls outside the pinned path continue to connect to
      `known_hosts=None` (`api.py`). The pinned path (backup, ACL write) reports
      Since 7c82e78 only appears when the key is confirmed; the first contact there sends
      no access data. Check whether the shared path can use the same pins.
- [ ] **Dedupate guard rejections:** each rejection writes its own today
      Entry in the security ring and can displace older core entries. Repeated
      Count rejections for each (actor, action, reason) instead of rewriting them (contract §19.5).
- [ ] **General audit ring without module quota:** Module events can be recorded there
      displace older entries; The quota currently only applies in the security ring.
- [ ] **`npm ci` in the frontend needs `--legacy-peer-deps`:** the lock file under
      `frontend/topology/` does not resolve without the switch (ERESOLVE). Already available
      PR #55 before; Clean up peer dependencies so that `npm ci` runs without a switch.
      1.49.4: `npm ci` ran locally with npm 11.19.1 without switches (before and after
      Removing `vite-plugin-css-injected-by-js`); confirm with the CI npm version.
- [ ] **One MAC pattern for all modules:** since 1.49.4 use Core, Configuration Manager,
      Network Diagnostics and Security Center `core_masking.MAC_IN_TEXT_RE`; WiFi RF
      (`rf_privacy._MAC_IN_TEXT`, without letter rule and without space form) and
      Traffic still has its own patterns. Adjust if their tests bear it.
- [ ] **Adoption after archiving:** If an entry is removed, its
      Versions under `removed/<router_id>/`; a later adoption won't get them
      back automatically.
- [ ] **`async_reload_entry` in `__init__.py` is dead code** (no update listener
      registered). Remove or document; never register as a listener while
      use the Reauth steps `async_update_reload_and_abort` (HA blog 2026-05-07,
      an error from 2026.12).
- [ ] Check for hardware (read only, with release): router IDs and capabilities
      after a HA restart, `rf.*` per router.

### Configuration Manager (Plans `docs/plans/2026-11-17-config-manager.md`, `docs/plans/2026-11-18-config-manager-integration.md`, 1.45.0)

Branch `claude/config-manager-d9fdac`. User documentation: `docs/configuration-manager.md`.

- [x] Phase 1: Backup (Archive, UCI Snapshot, Inventory), Schedule, Service
      `openwrt_router.create_config_backup`, versions with Dedup and GFS retention (Core),
      Drift with areas and risk levels, diff, restore check, sensors, panel tab
      “Configuration”, export with release, diagnosis.
- [ ] **Automatic restore at UCI level with `uci apply` rollback** as a later phase
      (Phase 2). Phase 1 returns nothing; the recovery remains manual and is
      not automatically reversible.
- [ ] **Encryption of the archives** on the disk (Phase 1 saves in plain text
      File rights `0700`/`0600`; Protection only via file rights and HA backup encryption).
- [ ] **Comparison between different routers** (Compare panel and service only
      versions of the same router).
- [ ] **Deleting versions in the panel** (today only storage; no way to delete
      Admins) and **Change description later**.
- [ ] **Measuring the real load** on devices: running time and size of `sysupgrade -b`, load on
      the router during the archive, memory size after a few weeks.
- [ ] **Dedup over byte-equal files** (Core since 1.44.0) check with real archives; if
      Archives are never the same byte, the memory grows daily. If applicable, core rule
      loosen up.
- [ ] **Core retention size limit:** manual versions will only be released after all
      removed from others; a planned release may drop earlier than necessary
      (`tests/test_config_retention_acceptance.py`, strict `xfail`).
- [ ] **Read free space on the router** for the restore check (`insufficient_space`
      can never trigger today, `Inventory.free_bytes` remains empty).
- [ ] **Automatic drift check only covers poll data** (fingerprint); changes
      Firewall, Dropbear and the like without a poll trace only appear during the manual check
      or when comparing with the current status. Check whether a rare run every 14
      Configs should be updated.
- [ ] **Check for hardware** (read only, with release): Backup via `cgi-backup` and above
      SSH, router without `rpc-sys`, router without `cgi-io`, panel in the real Home Assistant as admin
      and non-admin, desktop and mobile.
- [ ] Adapt `docs/enterprise-core.md` to 1.45.0 (“No backup module included”, “None
      Approval interface”).
- [ ] **Option “second admin must enable export”.** Today the requester can do his
      release your own export (the audit notes the self-release); one should be an option
      Release can be forced by another admin.
- [ ] **Reject `authSig` on GET routes.** Reading routes should have a sent one
      Don't accept the signature silently, but reject the request with 400.
- [ ] **Remember exit of SSH archive path** (PR 59, review). Root on HTTPS, `cgi-io`
      missing, SSH port from Home Assistant to: Every daily run requests the archive and
      ends incomplete (`unreachable`/`timeout`) until the next sample runs. As with
      cgi path (`_cgi_seen`) remember the real output of the SSH path so that display
      (`config.ssh_root`) and make the running decision earlier. Since 1.46.1 this is called
      Panel the SSH route and the next step honestly.

### Traffic Analytics (Plan `docs/plans/2026-11-20-traffic-analytics.md`, 1.49.0)

Branch `claude/traffic-analytics-d7ae50`. User documentation: `docs/traffic-analytics.md`, construction plan:
`docs/plans/2026-11-20-traffic-analytics-bauplan.md`.

- [x] Phases A-L: measurement model, collection from the existing query, history with profiles
      `compact`/`standard`, abnormalities, capacity, flows from an external collector,
      Routes, panel tab with settings, sensors, diagnostics, performance and quality tests
      (1.49.0).
- [ ] **Check on real routers** (read only, with release; blueprint §12 Risks 1, 2, 11):
      WAN and bridge counters with hardware offload, DSA port counters with hardware switched
      Traffic, direction and bit width of hostapd station counters, actual write load
      of the two profiles.
- [ ] **Check panel in real browser**, even at 360 px width, as admin and non-admin.
- [ ] **Collector Aggregate** (`client_aggregate`, `interface_aggregate`) assume: needs
      your own collector time series in addition to your own measurement; today `kind_not_supported`.
- [ ] **W1** NI: public interface for candidates, thus traffic anomalies
      NI incidents are (today only core events).
- [ ] **W3** Core: common client pseudonym across modules (today results in the same MAC in
      Traffic and security various `cli_…`).
- [ ] **W4** Core: Reserve `traffic_analytics` and `traffic.` as namespaces.
- [ ] **W5** Core: Quota per module in the audit ring.
- [ ] **W6 (rest)** WiFi RF: reading API per station for the byte counters (`AssocCounters`),
      so that traffic does not need its own `iwinfo assoclist`. Airtime per radio, retry rate per radio
      Client and the radio identifier have been around since 1.49.1.
- [ ] **W7** Network Diagnostics: Latency/loss per router for correlation.
- [ ] **W8** `client_engine`: wired clients (only WLAN today).
- [ ] **W2 (Rest)** Security Center: Assign traffic alerts to a device and save them as
      count trust indicator; needs W3 (today only timeline entry, 1.49.1).
- [ ] **Check conntrack replacement path on the device** (read only, with release): how much rpcd from
      `/proc/net/nf_conntrack` supplies; limited since 1.49.1, a truncated value applies
      as unknown. Since 1.49.3, a response of 3496 bytes or more is considered truncated (4096 minus
      assumed longest line of 600 bytes): the longest real line (with labels, zone,
      secctx) measure and confirm `CONNTRACK_LINE_MAX_BYTES`.
- [ ] **Separate “discarded” line:** `rolled_buckets`, `replaced_client_points` and
      `expired_points` are in `overview()["drops"]`, but are not losses (compression,
      replacement, expiry). Since 1.49.4 every key has a German text
      (`tests/test_traffic_drop_texts_v1494.py`); Consider your own line or note.
- [ ] **Fine memory over limit on very first write** (found at the
      Diagnosis for 1.52.3, theoretically): There is no file yet and the first payload is there
      of `traffic_fine` after shortening each part (`_fit`).
      `TRAFFIC_FINE_STORE_MAX_BYTES`, writes `fine_payload` `{}` (`self._last_fine or {}`).
      Nothing on the disk is lost (there was no file), but the history of that run
      is not saved. No two-line fix: this would require further shortening (like
      `rf_store._trim` in 1.52.3) or written above the limit. With the budgets of the
      The case is not yet accessible to profiles.

### WiFi RF (1.48.0, review 1.49.3)

- [ ] **Check memory limit after a week with 1.52.3:** Diagnosis `wifi_rf` →
      `store.last_save_bytes` and `store.drops.trimmed` of the real instance (13 radios, expected
      about 3.1 MB, `trimmed` 0). If `trimmed` grows, the values ​​are longer than in the simulation.
- [ ] **Option: Save values ​​rounded** (not implemented; review of 1.52.3). Unrounded
      Only utilization (`100 * busy / active` from ms counters) and retry rate (quota from
      packet counters); Their totals in the buckets then have up to 17 digits. expressiveness
      of the sources: The utilization is based on ms counters over approximately 300 s (1 ms ≈ 0.0003%), which
      Retry rate on packet counters (with a few hundred packets per window, more than four carry
      Don't put anything). Utilization rounded to 2 and retry rate to 4 decimal places (sums,
      Minimum, maximum when writing; Check beforehand how many places the panel and sensors have
      show) should not lose anything visible and brings a radio from
      about 238 KB to about 224 KB (32 radios about 7.2 MB instead of 7.6 MB); in the worst case
      (all fields full) the profit would be greater. Mean values from rounded totals differ in
      from the last position shown by a maximum of one rounding. Only after feedback from the
      implement real sizes.

- [ ] **Confirm retry count on real hardware** (read only, with release): since 1.49.3
      A 0 is considered a real 0 as soon as a client of the same radio > 0 in the Retries window
      had; `rf.retry_high` needs at least 50% of the clients measured (starting values). On
      mt76 with and without WED check whether a radio with WED never reports retries > 0.
- [ ] **Same “0 means unknown” rule in `rf_clients._retries_unverified`** (mt76 without
      known WED condition) is outside `rf_evaluate`; no effect today because
      `rf_evaluate` does not pass a driver. When a driver is detected, regulate together.

### Security Center (Plan `docs/plans/2026-11-17-security-center.md`, 1.46.0)

Branch `claude/security-center-6fdcdd`. User documentation: `docs/security-center.md`.

- [x] Center, trust book, detections (WLAN, firewall, DNS, configuration), syslog path A,
      Routes, fleet sensors, diagnostics, panel tab (1.46.0).
- [ ] Build **Collector (Path B)**: `log_path: collector` reports “not available” today.
- [ ] **Group b sources with ACL:** Conntrack maximum, nft counter, `/proc/net/snmp`,
      dnsmasq metrics, IPv6 neighbors, wifi scan, `uci get firewall`; Rights over the tiered
      Offer core ACL (not built in 1.46.0).
- [ ] **Bind address of the syslog receiver can be set** (currently fixed `0.0.0.0`, only IPv4).
- [ ] **Sender with hostname:** Routers that are entered with hostname instead of IP come
      not on the sender list (no DNS lookup).
- [ ] **Learn the router's time zone offset:** today the log time is the reception time.
- [ ] **Router names in the security API:** the tab shows routers as a shortened ID.
- [ ] **Build mark in the topology** (affected routers and devices).
- [ ] **Confirm log formats on real devices** (read only, with release): fw4 log fields,
      dnsmasq query line, logd remote line header, dropbear missing line; after that
      Customize `FORMAT_CONFIRMED`. Also open: Port 5514 on HA OS, panel in the real home
      Assistant as admin and non-admin.
- [ ] **Disconnected Detections** from plan: Admin login failure (dropbear), MAC spoofing
      and traffic indicator, unusual connection times, rogue AP indicator.
- [ ] **`fw_mgmt_access` without management addresses:** the center does not pass `mgmt_addrs`;
      today only the destination ports count.
- [ ] **Idea: Keep DNS names optional.** Option `keep_dns_names` was added in 1.46.0
      removed because it didn't work. A later version might provide query names as an example
      Keep DNS clues. Clarify data protection consequences beforehand: names reveal surfing behavior,
      end up in memory, in the timeline and on the core bus; only for administrators,
      shortened, with its own storage period and documentation note.

### Network Diagnostics (Plan `docs/plans/2026-11-17-net-diagnostics.md`, 1.47.0)

Branch `claude/net-diagnostics-f989ed`. User documentation: `docs/network-diagnostics.md`.

- [ ] **Quality value of the access points:** since 1.49.3 “unknown” below 25% coverage (one AP
      without WAN and without samples is around 7%). For a real assessment, APs need their own
      Measurements (e.g. gateway accessibility from the AP); Limit 25% and cap
      `50 + 50 × Abdeckung` are starting values.
- [x] Runtime (off / not ready / ready), Home Assistant measurements (TCP, DNS, HTTP) against
      confirmed targets with SSRF protection, chain router → gateway → WAN → Internet → DNS,
      Cause classes, statistics, baselines, power quality value with coverage, limited
      History memory, routes, 6 fleet sensors and a gateway binary sensor per router,
      Incidents `wan_gateway_changed` and `dns_server_changed`, context from Configuration Manager
      and Security Center, Panel Tab, Diagnostics Block (1.47.0).
- [ ] **Router side tests** (Ping, `nslookup`, `traceroute` on router): today only
      Interface and capability check, no exporter and no ACL right; needs one
      Tiered core ACL with single release.
- [ ] **View for the detailed route** (`/details`) in the panel.
- [ ] **Edit targets and area lists in the panel:** today only display, changes via the
      Route `settings`.
- [ ] **Tuning thresholds on real data:** Weights and point tables of value,
      Baseline thresholds and learning time are reasonable assumptions.
- [ ] **Feed jitter baseline:** the block exists, the runtime does not use it.
- [ ] **Measure gateway link:** The binary sensor “Gateway accessible” is without router measurement
      unknown (`not_measured`).
- [ ] **Clean up TCP measurement of the coordinator to `8.8.8.8:53` (`ping_ms`)**, own PR; she is
      unchanged and not part of the burden of network diagnostics.
- [ ] **Live testing against real routers, targets and a real Home Assistant instance** (only with
      release); So far the tests have been running without devices and without a network.

### Client Stability (Plan `docs/plans/2026-11-16-client-stability.md`, 1.42.0)

B1-B9 on `claude/client-stability-f9a22b`. User documentation: `docs/client-stability.md`.

- [x] State machine per MAC, hourly/daily buckets, score, pattern,
      AP comparison, recommendations, API routes, stability tab, sensors for
      selected clients, own store with size limit.
- [x] 1.43.0: all window numbers in detail, real last 60 min, rougher
      7/30 day history, abort/reconnect bars, AP change strips,
      Sorting by AP/7 days/trend, weights and class boundaries in the panel,
      SSID in the store (Branch `feature/client-stability-panel-1.43`).
- [ ] **VLAN filter** in client table (not in 1.43).
- [ ] **Associate identity with changing MAC** (private MAC per network or
      rotating); Today every MAC is its own client, see
      `docs/client-stability.md`.
- [ ] Evaluate **numeric 802.11 reason codes** where the log provides them
      (today only text).
- [ ] **B7a: replace v1.36 reconnect count** (`AssociationTracker` →
      Count from client stability, 300 s → log events), own
      later PR. Decided (2026-11-17): until then both counts remain;
      the detachment changes the behavior of the `unstable_clients` sensor.
- [ ] **Visual inspection in the real HA frontend**, desktop and mobile (table,
      Detail charts, map layout under 760 px), as admin and non-admin;
      since 1.43 also strips 7/30 days, AP alternating strips with legend,
      Bar aborts/reconnects and the form for weights/limits.
- [ ] **Header bar runs below 420 px to the right of the image** (panel status bar
      with filters, search and switches; known since 1.43.1, not fixed).
- [ ] **Precalculate pattern at hour change** (the table retrieval with
      Otherwise, 1000 clients will be blocked for about 1.4 s because of the hourly pattern
      of all clients).
- [ ] **Precalculate 7-day values at hour change** (1.43, Review
      LOW-2): the first table query per hour, sorted by
      7-day availability or trend, runs about 0.46 s for 150 clients
      Event loop.
- [ ] **`infra` per radio instead of per router** for `wifi_radio_change`: today
      A channel change marks the entire router for 300 s. Needs in
      `client_history.py` one `infra` assignment per router and radio.
      1.48.0 Part 2 (WiFi RF) checked this and did NOT build (open
      Question): Log lines know their interface (Phy clean), but a client,
      who just disappears from the list only knows his in `client_history`
      band, not the phy; with two radios in the same band there is no Band→Phy
      clearly. Just refining the log lines would cause the same crash
      classified differently depending on the source. For this `ClientObs` would have to have the Phy
      carry along.
- [ ] **Remove guest clients earlier** (total online < 1 h, gone for 7 d;
      private MACs with no return after 7 d) – planned in 4.2, not built;
      today only after `retention_days` or when shortening.
- [ ] Check for hardware (read only, with release): Store size after some
      days, score plausible, AP failure as a measurement gap.

### Network Intelligence (Plan `docs/plans/2026-11-16-network-intelligence.md`, planned 1.40.0)

P1–P7, the review fixes and the documentation (P8) are on `feature/network-intelligence`,
Not yet merged and not released. User documentation: `docs/network-intelligence.md`.

- [x] Events, incidents with cause, health score, entities, HA event
      `openwrt_router_incident_event`, Maintenance Mode, Diagnostics Tab,
      Persistence over HA restarts (Store `openwrt_router.intelligence`).
- [ ] **`async_unload_entry` should return `None`** (HA Developer Blog
      “Config entry functions now return None”, 2026-10-23); today `bool`.
      Check beforehand which HA version and what the return value is
      means failed platform unload.
- [ ] **Group documents in incident detail:** many same lines
      “system cpu load” among themselves; combine the same evidence
      (number, first/last time).
- [ ] **Tests in the real HA frontend** (diagnosis tab, warning symbols, settings
      as admin and non-admin), **on a real cell phone** and **on
      Hardware** (AP failure with clients, store size, score plausible,
      Fleet entities when reloading a router) - read only and with
      Release.
- [ ] **Cleanup from P8 (code, own order):** `_record_events` in
      Remove coordinator once the panel is moved; Panel rules
      Remove `useAlerts.ts` except for “possible router/repeater”; Tab
      Merge “Alarms” afterwards.

### After installing 1.39.0 (Plan `docs/plans/2026-10-28-ssh-polling-und-audit.md`)

Reading everything, installation and HA restart only after OK.

- [x] Download **Diagnostics** of a router and look for MAC/IP patterns,
      Search hostnames and SSIDs (A5).
- [ ] **Open panel as non-admin** (403 notice, no sidebar entry),
      “show to all users” option on/off without reboot; Session flow
      without request loop (A13, C11 never checked in the browser).
- [x] **Roles in the panel:** Gateway + two APs; Edges present (A12) – via the Snapshot API,
      Display in the panel not viewed.
- [x] **Poll offset:** in the debug log, every router continues to poll, with
      different times (A7).
- [x] **Interface counter:** `network.device status {}` supplies
      `statistics` for `br-lan`/`wan` (A9).
- [x] Activate **rate sensors** in HA and check that they no longer show 0 (A9) –
      `wan` RX/TX activated on the gateway, values in the kB/s range.
- [x] **ARP:** Size of `/proc/net/arp` on gateway, `getHostHints` response (A10).
- [x] **“Check for updates”** on gateway and AP: Duration, output of
      `apk list -u` or `opkg list-upgradable` (A6). Error message without SSH
      not checked (no router without SSH). `ap4` has 70 package updates
      open (including `rpcd`, `ubus`) – installation only at your own discretion.
- [x] **Tracker:** after HA restart report absent clients `not_home` (A3).
- [x] **Recorder:** instead of DB size (MariaDB, many other integrations) directly in the
      History checked: `packages`, `system_packages`, `last_check` have been used since 1.39.0
      no longer saved (A8).
- [x] **Dev script `scripts/_add_topology_card.py`** reads the removed
      Attribute `topology_snapshot` - deleted (no dashboard uses the attribute).
- [x] **Frontend consequences from A12:** deprecated (`stale`) clients/edges
      gray out, show `lldp_duplicates` as a parallel link, if there are several
      Consciously choose gateways instead of `routerNodes[0]`. Not yet viewed in the browser.
- [ ] Optional: “Remove outdated trackers” button (like `fritz`).

### Bug fix after 1.37 (Plan `docs/plans/2026-10-27-fehlerkorrektur-nach-1.37.md`)

- [x] P1/P2/P6 (v1.37.5), P3 + ACL v7 (v1.38.0), P4 (v1.38.1), P5 + B2 (v1.38.2),
      B1 (three config entries removed without router).
- [ ] **B3: Evaluate rpcd memory measurement with ACL v6** and into the test log
      of the plan.
- [ ] **Hardware check after update** (reading): ACL v7 on gateway and APs
      distributed, CPU sensor against `cat /proc/loadavg` + `nproc`, “Reload WLAN”
      applies, channel from `config` block, HA log after reboot without
      Root warning series, without "network.reload" warning and without
      `device_registry` Deprecation.
- [ ] **Panel visual inspection** in HA: Clients with private MAC without manufacturer
      (List, name “Private MAC…”, detailed view).
- [ ] **Check release v1.38.2:** Release text = CHANGELOG section, and whether
      HACS shows it in the update dialog (not described in the HACS documentation).
- [ ] **WAN entities on `ap2`/`ap4`** are still on `unknown` (E3: none
      Registry intervention, `enabled_default` only works for new entities) –
      If necessary, deactivate it manually in HA.
- [ ] **Finding 13:** two restored device trackers with old AP name in entity ID
      (`unavailable`, `restored: true`) – Clarify cause, registry intervention
      only with OK. Since 1.39.0 (A3) `not_home` instead of `unavailable`; the old ones
      Entity IDs (`secureap_ap3_…`) remain.
- [ ] **Finding 14:** `uci_section` in the path `network.wireless status` (netifd
      delivers `section` alongside `ifname`). A fix changes the `unique_id`
      WLAN switch affected router - needs your own decision.
- [x] **GitHub repo description** updated without a fixed version number.

### HA modernization (follow-up work from the compatibility review 2026-07)

- [x] **Outage as Repairs Issue** (v1.29.0) — `fleet.FleetOutageTracker` +
      `issues.py`; simultaneous failures of all routers → a `lan_unreachable`.
- [ ] **SSH fallback as repairs issue** — the SSH fallback message (coordinator.py,
      `async_create`) to `issue_registry`, as a fixable issue
      (Run RepairsFlow → `acl_provisioning.ensure_acl()` again). `issues.py`
      and the `issues:` section in strings.json/en.json/de.json exists since v1.29.0.
- [ ] **Notification-/Event-i18n** — Hardcoded German texts in the coordinator
      (SSH fallback notification, outage notification, event timeline messages
      “WAN connected/disconnected”, “CPU load increased”, …) make it translatable.
      Makes sense with the Repairs migration.
- [ ] **`topology_card`-WIP module** — Import is guarded since v1.19.0; Module
      finish or remove guard + references.
- [ ] Optional: **pytest-homeassistant-custom-component** as additional
      Smoke test layer (real `hass` fixture for setup/unload/config flow) —
      existing mock suite remains the basis.

### HACS / Release

- [ ] **HACS Default Store — Restart.** PR hacs/default#6421 was released on 2026-03-21
      unmerged closed. Before new submission: current HACS submission process
      check (hacs.xyz/docs/publish), send PR to `home-assistant/brands`
      (Requirement for default listing), then resubmit.
      Until then: Installation as a custom repository (see INSTALL.md).

### Operation / Validation

- [ ] **Prod validation v1.19/v1.20** — 24h RSS/rpcd monitoring on the
      Productive gateway after the session leak fix (comparison with
      `diagnostics/prod-24h-baseline.jsonl`, Sampler: `scripts/_prod_24h_sample.sh`).
- [x] **Persistent Event History** — with Network Intelligence (Store
      `openwrt_router.intelligence`, 30 days). The old in-memory timeline in
      Inspector (`_record_events`) stays until the cleanup.

### LLDP gleanings (from the merge review of PR #14, 2026-09-09)

- [ ] **OUI table exists twice** — `custom_components/openwrt_router/oui.py`
      (~667 entries) is a hand copy of `OUI_TABLE` in
      `frontend/topology/src/api.ts`. Set one source and the other
      generate, otherwise the two will drift apart. Has already happened:
      `d2:4e:4f` was only missing from v1.37.0 in `oui.py`, the panel followed suit in v1.38.2.
- [ ] **Clean up unused LLDP constants** in `const.py`:
      `LLDP_CLI_CHECK_CMD`, `LLDP_INIT_ENABLED_CMD`, `CAP_LLDP_NEIGHBORS`
      (duplicated as a string literal in `config_flow._LLDP_CAP`), in addition
      `SOURCE_ARP/FDB/DHCP/OUI`, `CLIENT_KEY_VLAN_IDS`, `CONNECTION_TYPE_WIRED`.
- [ ] **Specify checklist note** — LLDP not only needs `lldpd`,
      but also SSH access. On a router with clean ACL v5 **without**
      Dropbear login remains LLDP permanently `unavailable`, which calls advisory text
      but only the lldpd installation.
- [x] **Pin `ruff` to CI** — Install `tests.yaml` and `release.yaml`
      `ruff==0.17.3`.

### Topology Frontend (wishlist, open unchanged)

- [ ] Per-Client Traffic Chart — RX/TX history per WLAN client
- [ ] Shift+Click Multi-Device Compare
- [ ] Bridge FDB visualization in the PortStrip (which port sees which MACs)

### Entities / Features (Roadmap)

- [ ] Per-client online time
- [ ] Link quality metrics (Signal/Noise per radio)
- [ ] Parental Control Support

---

## Done (excerpt — details in CHANGELOG.md)

- [x] v1.49.4 — Traffic router sensors on gateway (WAN device from netifd), sysfs wayout
      only for active interfaces, MACs in free text (Core, Configuration Manager,
      network diagnostics; in the diagnostic download their blocks) blackened, German texts for
      all traffic discard counters, unused Vite plugin removed, 130 unique_ids one
      Gateways committed (limits in test docstring)
- [x] v1.38.x — CPU load per core + rpcd-ACL v7, channel from the `config` block,
      AP interfaces in SSH fallback, WAN sensors on routers without WAN
      off by default, panel without OUI manufacturer for private MACs,
      Release texts from CHANGELOG.md
- [x] v1.37.x — `random_mac`, rpcd-`rc/list` leak bypassed, tape detection
      (UCI `band`, 6/60 GHz), panel footer/WAN rate/HA names, log hygiene,
      `async_get_device` Deprecation
- [x] v1.29–v1.36 — Repairs (failure, RAM pressure, channel conflict), switches
      advanced WLAN sensors, channel plan, router log + ACL v6, DFS events,
      DHCP pools, stuck/unstable clients
- [x] v1.20.0 — HA Compatibility Review: `config_entry=` to DataUpdateCoordinator
      (HA-2026.8-Deadline), dead `register_static_path` fallback removed,
      `integration_type: hub`, HA-Floor 2026.2.0, German translation (de.json),
      Blueprint on plural syntax + source_url, release workflow gated,
      CI-Matrix 3.13/3.14 (3.12 resolved HA 2024.x), ha-compat pins real latest HA
- [x] v1.19.0 — rpcd session leak fix (destroy on re-login), ACL re-validation,
      Cache for ACL blocked methods
- [x] v1.18.0 — Subprocess + panel lifecycle hardening, 24h prod sampler
- [x] v1.17.x — Error sensor + outage notifications, sshpass security fix (`-e` instead of argv)
- [x] v1.16.0 — HTTPS support (http / https / https-insecure)
- [x] Fixtures `tests/fixtures/router_*.json`, brand/icon 256×256,
      hassfest/HACS/tests/ha-compat/release CI workflows, GitHub releases
