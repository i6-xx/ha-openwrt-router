[English](CHANGELOG.en.md) · [Deutsch](CHANGELOG.md)

# Changelog

All notable changes to the OpenWrt Router integration will be documented in this file.

## [Unreleased]

## [1.59.10] - 2026-12-08

### Fixed

- **Self-Healing: a rejected preliminary test was silent on the panel.** In the acceptance test “Run 5”
  (2026-12-08) the first click on “Start preliminary check” was about five minutes after
  Home Assistant restart refused with 409 `nothing_executable`, worked a minute later
  same click through. Nothing was visible on the panel.
  - Cause in the panel: The answer of each step only ended up in the invisible one
    Read-aloud line (`.sh-live`). Now the tab shows a message directly every time it is rejected
    below the button (or above if the entry is no longer displayed): what
    was rejected, why and what to do. The clue can be concluded that
    Buttons remain operable. Language: German, with a home assistant in one
    another language: English (just this note; the rest of the tab remains German).
  - Cause in the backend: The network diagnostics only measure the Internet one round after the start
    (300s, `diag_runtime`: `first_delay=interval`). Until then, Playbook A is missing the stage
    “Internet”, the cause remains unknown and there is no suggestion. The rejection
    now calls it machine-readable: `netdiag_not_measured` (diagnosis is running, but still without
    current measurement) or `netdiag_not_running` (diagnosis off). The code is just there
    where Playbook A with measured Internet would actually have a suggestion (countercheck
    `heal_playbooks.dns_waits_for_internet`); an intentionally switched off service or a
    other playbook keep the general code. The plan also lists the code under the
    Blockers. The test itself is unchanged: without measurement, the result is rejection.
  - If there is no response (timeout, network error), the message says “Result
    unclear” instead of “not carried out”.
  - A click on “Share and Run” which sends nothing because the entry has been since
    changed when the dialog was opened, now also reports this (`not_sent_changed`).
    It is not proven whether this explains the silent click from 2026-12-07 (TODO.md).
  - Unchanged: The bolt `heal_engine.WRITE_PATH_RELEASED` remains `False`; delivered
    just observes self-healing.

## [1.59.9] - 2026-12-08

### Fixed

- **Self-Healing: "Release..." was missing on a reboot waiting for release.** The route
  `selfhealing/v1/plans` only provided plans for observation entries (`observe.evaluate`). For
  The resulting `service.restart` entry came up with `plans: []`, the tab reported “The plan
  This entry is not yet loaded" and never offered the button. A release was only
  possible via the API (acceptance on the real network, 2026-12-08).
  - The route now plans the fixed list `PLANNED_ACTION_TYPES` (`observe.evaluate`,
    `service.restart`). The plan continues to name anything that stops execution in `blocked_by`
    (circuit breaker, lock, pause…); then the button remains off.
  - Unchanged: Release only for administrators with a session, only with the lock open and in
    Release mode; the bolt `heal_engine.WRITE_PATH_RELEASED` remains `False`. This
    Panel bundle is unchanged.

### Note

- The empty check during `verifying` (`before {}`, `after {}`, `checks []`) is not
  Measuring error: The before measurement is in `verify.before`, the result only after the verdict in
  `verification`. A more understandable display can be found in TODO.md.

## [1.59.8] - 2026-12-07

### Fixed

- **Self-Healing: An information incident on a router above blocked any repair suggestion
  (#154).** An uplink router experienced a harmless incident such as “weak WLAN clients” (Severity
  info), aborted the preliminary check with `no_critical_state:incident_on_uplink`.
  - Info incidents of certain client types (fixed whitelist) on routers above the target
    no longer block. Block warnings and critical incidents as before. Incidents of the
    Block management route (e.g. WAN, DNS, radio channel changes) regardless of the
    heaviness; an unknown type or severity always disables.
  - For routers behind the target (pre-check and post-check) the same rule applies with a narrower one
    list; DHCP incidents such as “client without IP” continue to count there.
  - Visible in route `selfhealing/v1/facts` as `uplink_incidents_ignored` or
    `degraded_dependants_ignored`; The test then passes with reason `uplink_info_ignored`.
- **Self-Healing: The reason for a blocked preliminary check was not stated anywhere (#154).** Now is
  the locking checks in the canceled entry (field `preflight`), and the tab shows one
  red notice “The preliminary check has blocked…”. An entry in the preliminary check is shown in the tab
  reloaded every 2 s (maximum 2 min, only when the page is visible).

### Changed

- **Self-Healing continues to just observe.** The delivery bar
  `heal_engine.WRITE_PATH_RELEASED` remains `False`; every writing route rejects with 403,
  every router remains in “Watch”. The new rule only takes effect when the bolt is open.

### Notes

- Bundle rebuilt (#154), `_PANEL_VERSION` `20261207-heal-info-uplink-1`. No new ones
  ubus, SSH or SNMP calls; unique_ids unchanged, not a new entity.
- Details and list of incident types: `docs/self-healing.md` 18.13.
- **Not checked:** on the real instance until the update; real hardware, real browser.

## [1.59.7] - 2026-12-07

### Fixed

- **Network Intelligence: ap5 and ap6 hang correctly in the router tree (#152).**
  - The trunk maps are being added fleet-wide: the MAC of a router is in the bridge FDB
    of another, whose trunk map now knows it even without its own ARP entry. Which MAC
    Which router belongs to comes from the ARP tables of the entire fleet and your own MACs
    the router; Conflicting entries add nothing.
  - One router doesn't see the other via LLDP, but the other sees it via LLDP on his
    On the way up, your own FDB counts as proof of direction. This means that a router like ap5 (a
    FRITZ!Repeater with OpenWrt) observes behind the AP where it is actually connected, instead of one
    Level too high at the gateway.
  - 802.11s mesh peers are a separate, observed type of edge. A mesh-connected AP
    (ap6) gets a place under its mesh partner. Reading is only possible on routers
    Mesh interface, at most every 10 minutes (`iwinfo assoclist`, `network.device status`;
    Rights already in ACL v1). Routers without mesh do not make a new call.
  - Self-Healing: The checkmark lists become shorter. In the model of the real network, ap5 is omitted;
    ap6 remains as long as its mesh partner ap4 hangs only derived. The lines of the tree
    (Diagnostics, Route `facts`) have the new field `link` (`mesh` or empty).

### Changed

- **Self-Healing continues to just observe.** The delivery bar
  `heal_engine.WRITE_PATH_RELEASED` remains `False`; every writing route rejects with 403,
  every router remains in “Watch”.

### Notes

- **New router call, only on routers with 802.11s mesh:** at most every 10 minutes
  `iwinfo assoclist` and `network.device status` per mesh interface (one `iwinfo devices`,
  if the UCI section does not mention a `ifname`). The rights are already in the ACL, **none
  ACL deploy, no rpcd restart**. Routers without mesh do not make a new call.
- No new bundle, `_PANEL_VERSION` remains `20261207-heal-placement-1`; unique_ids
  unchanged, not a new entity.
- **After the update:** The router tree changes (one AP one level lower, one mesh AP new
  attached). Assignments of incidents along the tree can therefore shift.
- **Not checked:** on the real instance until the update; real hardware, real browser.

## [1.59.6] - 2026-12-07

### Fixed

- **Network Intelligence never got the addresses of the routers (#150).** The data of one
  Config entries are read-only in Home Assistant (`MappingProxyType`).
  But the takeover checked for a normal `dict`. This meant that every router address, and all, was missing
  Functions that assign routers to each other ran without them.
  - Now the address arrives; The router tree contains the access points, including those behind
    another AP.
  - This means that the fix from 1.59.5 (LLDP from every attached router) is only now taking effect
    a real instance.
- **Self-Healing: Number of addicts is a minimum value (#150) if the situation is uncertain.** Has a
  Router has no place in the tree or it just hangs on the way up
  `dependants` of the parent and all routers above it is too low instead of “unsafe”.
  - `dependants` is now either a secured number or a minimum value; new facts
    `dependants_sure` and `dependants_unconfirmed` (route `selfhealing/v1/facts`).
  - With a minimum value, the risk is at least “medium”; In the release dialog, the admin must
    Check off each unsafely classified router individually by name (docs/self-healing.md 18.12).

### Added

- **LLM connector v1, read only (#149).** A language model can be used via the MCP server from
  Home Assistant answer questions about the network (document `docs/llm-connector.md`).
  - Option `llm_connector_enabled` in the router options, applies to the entire fleet,
    **off by default**. Requires Home Assistant 2026.11 or newer; on older versions
    the switch does not appear and nothing is registered. The minimum version of the
    Integration remains unchanged.
  - Seven tools, all read only: network overview, router details, search device,
    Client list, radio plan, incidents, self-healing status. No tool calls a router
    or changes something.
  - Only for administrators, checked when connecting and every time it is accessed; maximum 30 views
    per minute per user; Audit per hour, tool and user.
  - MAC addresses are never sent out in plain text, but rather as a pseudonym `device_ref`; each
    Response is checked again for MAC pattern before sending. Answers no more than 6 KB.
  - Own address `/api/mcp/openwrt_router`; Repair note if the general one
    MCP access also offers writing tools. Diagnostic block `llm_connector`.

### Changed

- **Self-Healing continues to just observe; There are no repairs in this release
  unlocked.** The delivery bar `heal_engine.WRITE_PATH_RELEASED` remains `False`
  (`tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default`); everyone who writes
  Route rejects with 403 `write_path_not_released`, every router remains in “Watch”. The
  A checkmark list for unsafely classified routers is built, but only appears when it is open
  bars.

### Notes

- **After the update:** The network analysis functions (Network Intelligence, on it
  building self-healing) run for the first time with the router addresses. It can therefore
  **new reports and incidents appear** that were previously missing due to lack of assignment
  Example of AP switching of clients, routers as LLDP neighbors, uplink ports or
  related incidents along the router tree. Also reports about a changed
  Assignment (`binding_changed`) may become more common. This is expected and not a new bug
  on the net.
- Bundle rebuilt (#150), `_PANEL_VERSION` `20261207-heal-placement-1`. No new ubus,
  SSH or SNMP calls; unique_ids unchanged, not a new entity. New translations only
  for the option switch and the repair instructions for the LLM connector.
- **LLM connector, data protection:** Every answer goes to the provider of the used
  language model. Host names and IPv4 addresses are in plain text; the pseudonym
  `device_ref` remains the same across all calls, so one provider can use one device
  recognize. Do not combine access with writing tools in the same client
  (Details in `docs/llm-connector.md`, “Data protection” and “Residual risk”).
- **Known Limits** (Details in `TODO.md`):
  - A router that is only connected to the gateway, even though it is behind an AP
    one level too high; a router using 802.11s mesh does not yet have a place in the tree. Both
    are on the checkmark list of the routers above until the solution is resolved.
  - Port names in LLDP and FDB can be different (`eth0` vs `eth0.1`).
- **Not tested:** the LLM connector with a real MCP client on the real instance; the
  new router tree on the real instance until the update; real hardware, real browser.

## [1.59.5] - 2026-12-07

### Fixed

- **Self-Healing: A switched off router entry locked the entire fleet.** Was some
  Router entry in Home Assistant switched off, self-healing could no longer be used for any router
  Suggest a dnsmasq restart because it remained unclear whether the switched off router
  Target router uses as DNS.
  - A neighbor without data (entry switched off, not loaded or in error state, or
    loaded and silent for 30 minutes without his last data mentioning the target as DNS)
    no longer locks hard. It raises the risk to “medium”
    (`service_neighbours_unconfirmed`); The automatic system therefore remains blocked.
  - In the release dialog, the admin must check off each of these routers individually by name. The
    confirmed quantity is saved at release; if it changes, the process stops
    (`neighbours_changed`, right before the router call `call_not_sent_neighbours_changed`).
  - Further hard locked: a router that is busy behind it, a loaded router with it
    short data gap, transition states and any unreadable position. **These locks take effect
    now also directly before the router call** (`call_not_sent_neighbour_blocks`); before
    did not re-examine the last decision before calling them.
  - A clock set back does not make a silent neighbor “free”.
- **Network Intelligence: APs behind an AP were missing from the router tree or hanging incorrectly
  Gateway.** The LLDP search only ran from the gateways. An AP without LLDP was connected to the gateway (approx
  via the managed switch), the LLDP edges beneath it were never used. Self-healing remained
  for such a router if there is “too little evidence” (`router_not_in_topology`).
  - Now the tree looks for LLDP from every router that is already mounted, alternating with that
    Derive until nothing changes.
  - Can only be hung with a directional document; a watched edge only moves a router
    deeper in the same chain, never sideways. A noted LLDP edge has priority for 30 minutes
    a coarser derivation, so a single LLDP read failure does not trigger a router
    above.

### Changed

- **Self-Healing continues to just observe; There are no repairs in this release
  unlocked.** The delivery bar `heal_engine.WRITE_PATH_RELEASED` remains `False`
  (`tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default`); everyone who writes
  Route rejects with 403 `write_path_not_released`, every router remains on “Watch”, the
  Tab shows no controls. The checkmark list for each neighboring router is built and appears
  but only when the bolt is open.
- **New, read only:**
  - Diagnostic block `intelligence.topology`: space in the tree for each router (role, parent, edge,
    Depth, number behind it) and the number of routers without space, without IDs, names or addresses.
  - Admin route `GET /api/openwrt_router/enterprise/selfhealing/v1/facts` (optional
    `?router_id=`): the space in the tree and the derived self-healing facts for each router, respectively
    Value or “unknown” with reason. No router call, no addresses.

### Notes

- Bundle rebuilt (#146), `_PANEL_VERSION` `20261206-heal-neighbours-3`. No new ones
  ubus, SSH or SNMP calls; unique_ids unchanged, not a new entity.
- Downgrading to 1.59.4 or older keeps saved shares with verified neighbors
  for damaged (safe side; only applies to open latch installations).
- **Known Limits** (Details in `TODO.md`, `docs/network-intelligence.md` “Limits”,
  `docs/self-healing.md` 10/18 and 11/18):
  - A router without space in the tree does not count for any parent; whose number of dependents is
    then too low instead of “unknown”.
  - A router without LLDP behind an AP continues to be connected to the gateway via a derivative.
  - Port names in LLDP and FDB can be different (`eth0` vs `eth0.1`).
  - For disabled entries and after a HA restart, there is no saved last one
    topology; the check mark then asks about DNS usage.
- **Not checked:** on the real instance until the update (router tree, diagnostic block,
  Facts route, check mark list only visible with the latch open), on real hardware, in the real one
  Browser.

## [1.59.4] - 2026-12-06

### Fixed

- **Topology, before/after: incorrect “away” entries.** When comparing a saved
  In snapshots with “Now”, every saved client appeared as removed with a pink minus.
  - **Cause:** Saved snapshots included the gateway's wireless clients that
    Live page the access points.
  - **Now** both sides compare the same quantity, the gateway's WLAN clients. New
    Save snapshots under `clients`; older snapshots (key `routers`).
    read unchanged. The WAN state comes from `wanConnected` instead of the
    Accessibility.
- **Client Stability: Event sensors were considered unstable.** A battery sensor ever
  Event is only awake for seconds, got abandonment rates in the thousands, even when done manually
  was marked as sleeping.
  - A device is now automatically considered sleeping if everything applies: at least 6 h
    observed, a maximum of 10% of the time online, at least 3 short sessions (median maximum
    10 min), no abort with error, in the router log at least as often as `inactivity`/`leave`
    `unknown`, good signal (at least 10 readings, average at least −75 dBm). A device on
    This does not excuse the edge of reach.
  - `inactivity` does not count for sleeping devices; other terminations, reconnections and
    AP changes count per hour observed. Aborts with errors and failed ones
    Registrations continue to count per online hour.
  - The API provides `score.sleep` and `sleepy_auto`; the panel shows “· sleeping” in the
    Table and a note in the detailed view.
- **Client stability: Gaps in the timeline were called “gap”.** They have been done before
  drawn hatched and not counted as a demolition; Tooltip, legend and key figures say
  now “not observed”.

### Changed

- **Self-Healing: Evidence from ongoing operations (C2-I). Self-Healing continues to just observe;
  Repairs are not enabled in this release.**
  - **The delivery bar `heal_engine.WRITE_PATH_RELEASED` remains `False`**
    (`tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default`). Anyone who writes
    Route rejects with 403 `write_path_not_released`, every router remains in “Watch”,
    the tab shows no controls.
  - So far, a suggestion for Playbook A (restart dnsmasq) only emerged in manual tests
    set documents. Now the engine fills the documents from the existing poll data
    (Router findings from network diagnostics, procd message “dnsmasq switched on, but running
    not", dependent routers and clients from the DHCP configuration that has already been read).
  - **A dnsmasq restart can now also target an access point without its own DHCP pool
    be** (user decision); 1.59.3 required an active pool. One like that
    Suggestion is waiting for approval and cannot be executed due to the lock. At the gateway with
    Pool it remains locked, also when dnsmasq is switched off, conscious stop, one
    Neighboring router that uses or distributes the AP address as DNS, and at each
    incompletely read configuration (“unknown”) blocks.
  - When releasing, the checkmark is “The saved configuration is the current one”
    Mandatory (`config_not_acknowledged`); an unused configuration blocks.
  - No new ubus or SSH call; The same `uci get dhcp` response is read that the
    Poll is already coming. Documentation: `docs/self-healing.md` Sections 8.4, 18.8 and 18.9.

### Notes

- Bundle newly built since #144, `_PANEL_VERSION` `20261206-compare-sleep`. unique_ids
  unchanged, not a new entity.
- **Known Limits:**
  - A client that has the AP address firmly entered as DNS is responsible for derivation
    invisible; invisible; A note in the release dialog is still missing.
  - The procd cause can be up to 6 hours old, the DHCP configuration up to around 1 hour old.
    Redirects only in `confdir` or `/etc/dnsmasq.conf` will not be seen.
  - Sleep detection without hysteresis; a client roaming from the gateway to an AP is in the
    Before/after as “gone”.
- **Not checked:** on the real instance until the update (before/after, sleeping devices,
  Self-healing suggestion on AP), on real routers (procd failure, odhcpd behavior). The new one
  Bundle was only checked with tests, not in the real panel.

## [1.59.3] - 2026-12-06

### Fixed

- **Topology: The managed switch is hanging on the gateway again.** On the real instance (1.59.2)
  the switch node was online but did not have a single edge; the switch head just called
  “Gateway port unknown”.
  - **Cause:** The Gateway → Switch edge only arose when the switch itself was in the
    The gateway's tables are available (Bridge FDB or ARP). A switch that never connects to the gateway
    speaks, it's not there. The uplink port on the switch side was known by its own MAC table
    of the switch, the only thing missing was the step that connects both tables. The error is
    old (1.57.0 to 1.59.2), no regression.
  - **Now** the gateway port is derived from both MAC tables: there are at least two
    Devices that the switch learns behind its other ports are all on one port at the gateway,
    A dashed line “derived” connects this gateway port with the uplink port of the
    Switches (method `switch_fdb_devices`, only the number of devices, no MACs).
  - Ranking: measured (the switch itself in FDB/ARP of the gateway) before the entered one
    Port assignment before derivation. If the derivation contradicts the entry, it remains
    Entry stands and the edge is marked as a contradiction.
  - No edge if there is a router or another switch in front of it; in a cascade
    the upper switch gets the edge, if there is a tie no one gets one. Devices behind the switch
    are not repositioned.
  - Without proof, the switch card gives the reason (gateway port unknown, ambiguous, not
    directly) and the route via the port assignment in the switch options.
  - No new ubus, SSH or SNMP call; the data comes from the existing FDB
    Gateways and the Switch FDB round.

### Changed

- **Self-Healing: The repair path is fully built, but remains blocked in this release.
  Self-Healing only observes and does not change anything on a router.**
  - **The delivery bar `heal_engine.WRITE_PATH_RELEASED` remains `False`**
    (Code constant, no option; `tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default`
    maintains the standard). Every route that is written, including the new admin steps, is rejected
    403 `write_path_not_released` from; every router remains in “Watch”.
  - **Tab Self-Healing (C2-G, C2-H):** When the latch is closed, the tab does not show any
    Controls, only the note “Repairs are not yet in this version
    unlocked; Self-Healing just observes.” It shows routers with names (only for admins),
    the mode per router, the blocking reasons for the preliminary check, circuit breakers, holds and
    Fleet break, history and review. Unknown is never green, status is never just about color.
    Each code has a German text; the old version promise is removed.
  - Built for later, approved operation (today blocked by the bolt):
    Approval and rejection with confirmation dialog and mandatory checkmark, admin steps
    (Confirm circuit breaker, release router and fleet hold, end hanging process),
    Pre-check at most every 30 s per router (429 `preflight_rate_limited`).
  - Reading answers now report `write_path_released` and `write_path` honestly (only true,
    if the write path is also enabled), `plans` names `write_path_not_released` as
    Blocking reason, new reading field `blocked_by` per waiting data record. The diagnosis reports this
    Bars as well.
  - From the first hardware acceptance: A dnsmasq restart is only possible on routers
    active DHCP pool suggested (from existing poll data, no new router call);
    the estimated interruption drops from 5 s to 2 s.
  - Documentation: `docs/self-healing.md` Section 18 describes the writing path C2 at a glance and
    the steps of the still outstanding acceptance via the panel.
- **Enterprise Routes:** A JSON body with a duplicate key is now displayed as 400
  `duplicate_key` rejected instead of silently taking the last value (common
  `read_body` for Config Manager, Diagnostics, Self-Healing, Time Travel, WiFi RF, Security
  center, traffic).

### Notes

- Bundle newly built, `_PANEL_VERSION` `20261206-c2h-tab3`. No new ubus, SSH or
  SNMP calls in the poll; unique_ids unchanged, not a new entity.
- Development: common test environment for all worktrees (`scripts/test.sh`,
  `scripts/test-env.sh`); without any effect on integration.
- **Known Limits:**
  - A `inferred` line only has the representation “dashed with ?”, not its own line type
    for “derived”.
  - If only the switch port to the gateway is entered and no gateway port, it remains
    Edge gateway port empty.
  - If two derived switches are tied, the clue also tells the top one “behind
    another switch”.
  - A device that is currently switching from the switch to the gateway's WLAN can derive up to
    Set to “unclear” for about 300 s.
  - A saved APPROVAL cannot be reset when the bolt is closed (only
    Developer installations affected).
  - `VERIFY_CLEAR_HOLD_S` (300 s) only covers one poll during SSH fallback (poll every 300 s).
- **Not tested:** on the real instance until the update (switch edge, self-healing tab),
  the acceptance of the write path via the panel and at the gateway, real routers. Verified with tests
  and in the browser on the mock at 1280, 976, 430 and 375 px.

## [1.59.2] - 2026-12-06

### Fixed

- **Topology: fake uplinks, a circle and a made-up WAN port.** On the real one
  Instance (1.59.1) the panel showed:
  - an AP (aP4) connected via cable to the gateway port LAN2 as a “WiFi Mesh” or
    “WLAN Repeater”;
  - in the wiring aP6 → aP4 and aP4 → aP6, i.e. a circuit between the two
    Mesh partners;
  - a FRITZ!Repeater 3000 (aP5, has no WAN port) as “Gateway LAN1 → aP5 WAN”, although
    LLDP reports it to LAN2 from aPclient1.

  **Causes:** lldpd on aPclient1 sends its MAC and “lan2” as port ID only in the
  port description; without an occupied direction, the LLDP pair was sorted by router ID, aP5
  was not considered tethered, and the gateway's ARP edge set "wan" as the AP port.
  This is how each router runs the other as a WLAN client via the 802.11s mesh
  Uplinks in both directions. The panel took the last read edge for multiple uplinks.

  **Now every router has exactly one uplink**, in this order of precedence: LLDP, cable via
  DHCP/ARP, seen by the parent router as a WLAN client, from its own Mesh/STA interface
  derived, subnet guess. Only one occupied direction (WAN/uplink port, accessibility
  from gateway, hop depth, switch FDB) makes an uplink; an LLDP connection without a document
  is written in the cabling as “↔ direction unknown” and does not displace an occupied uplink.
  An edge that would close a circle is eliminated; an edge never names a port
  the device does not have; an LLDP port ID in MAC form is replaced by the port description.
  Backend and panel use the same ranking.
- **Topology: Empty sockets glowed green (“Link: Up”).** netifd holds an empty DSA socket
  “up”; the display now follows the carrier of the socket from the same `network.device` query
  (no new router call). Empty sockets remain dark.
- **Topology: AP cards always showed “—” during uptime.** The uptime of the APs is now coming
  on the map.
- **Device tab: “-60 dBm” for cable APs.** The placeholder for the signal is omitted.

### Changed

- **Topology, minor corrections:**
  - The Alerts filter shows APs with open alerts.
  - German texts on the router card (“Connection”, “Speed”, “Topology”), signal quality
    “very good/good/moderate/poor”.
  - The topology button only zooms as far as the map fits into the view (ran on the phone
    them beyond the screen).
  - The router card can be focused using the keyboard and opens the details with Enter;
    `aria-pressed` on the overlay and filter switches; Status in AP detail with text;
    Tab bar touch targets at least 44 px.
  - CPU history timeline no longer truncated, time in time travel without
    Space (“08:27:30”).
  - Switch head mentions the detected uplink port instead of “port unknown”; “Direction
    Gateway” is no longer shown twice.
  - Traffic block without `lo` and WLAN interfaces.
  - The search highlights hits in the topology.
- **Self-Healing: Execution route prepared, blocked in this release. Self-healing changes
  nothing more about a router.**
  - Completely built in code is the path for one released by an administrator
    Restart dnsmasq (only this service, only one call per share, never SSH, never one
    Repetition): Execution via the new module `heal_executor.py` (C2-D1), verification
    after the call, where “unknown” never counts as a success (C2-D2), and writing
    Admin routes for mode, pre-review, approval, decline, cancel, escalate and
    Hold release, only for administrators in the browser session, not with long-lived tokens
    (C2-E).
  - **The delivery bar `heal_engine.WRITE_PATH_RELEASED` is out in 1.59.2**
    (Code constant, no option; the test
    `tests/test_heal_c2_release_gate.py::test_the_latch_is_off_by_default` keeps the standard
    fixed). This means that every writing route rejects every call with 403 `write_path_not_released`
    off, no router can be set to “release”, and the check directly in front of you
    Router call also blocks. Reading routes, observing, entities and storage are
    unchanged; every router remains in “Watch”.
  - The latch is only opened after the real hardware has been removed and only with it
    express permission from the user.
  - German texts for the new reasons in the Self-Healing tab.

### Notes

- Bundle newly built, `_PANEL_VERSION` `20261206-uplinks2`. No new ubus or
  SSH calls in poll; unique_ids unchanged.
- **Known Limits:**
  - Reading self-healing answers continue to report `write_path: true`, and `plans` calls the
    Bars not as a reason for blocking; The tab also shows some outdated texts (C2-G).
  - Two mesh routers that are only connected via the mesh and see each other: one
    doesn't get a parent router (not a circle, but not a guess either).
  - swconfig devices only show `eth0` as a socket.
- **Open from the UI test** (see `TODO.md`): The Restore dialog of the Configuration
  Managers triggers a server run when opened; the schedule “Daily from 3:30 a.m.” is against
  to check the actual runs; the security center shows raw evidence and the
  router identifier instead of name; the panel queries the snapshot several times when loading
  (not added to the instance); outdated self-healing texts in the tab.
- **Not checked:** on the real instance until the update (uplinks, empty sockets,
  AP uptime, device tab), on real cell phones, on real routers. The self-healing execution path
  has only been tested with tests, with the latch open only in test environments. Checked
  with tests and in the Vite Dev server with mock data at 375, 430, 976 and 1280 px.

## [1.59.1] - 2026-12-06

### Fixed

- **Topology: The router card showed interfaces that are not sockets.** In 1.59.0
  The gateway card on the real instance (Cudy WR3000, real four sockets) showed twelve ports
  and drew sockets in a second row: in addition to WAN and LAN1–LAN3
  WLAN interfaces (`phy0-ap0`, `phy1-ap0` ...), the WireGuard tunnel `wg0` and the internal
  `eth0`.
  - **Cause:** `get_port_stats` left every entry from `network.device status`
    `devtype` “ethernet”, “dsa” or without `devtype`. netifd delivers for
    WLAN interfaces and `wg0` is not `devtype`, and `eth0` is `ethernet`, but the
    CPU connector (DSA conduit) from wan/lan1–3. The map recorded each entry as a port;
    the development mock data only had wan/lan1-3, so it wasn't noticeable there.
  - **Fix:** Each port now has the identifier `jack` from the same answer (not a new one
    ubus or SSH call): DSA ports are sockets; `ethernet` is a socket, except it is
    the conduit of a DSA port or a virtual device (tap, veth, ifb, dummy…); WiFi,
    Tunnel, Bridge, VLAN and Loopback never. If an older netifd does not provide any `devtype`,
    A naming rule is decided in the panel (also for older snapshots). A Cudy WR3000
    shows again WAN, LAN1, LAN2, LAN3, a repeater with a socket exactly one.
  - `port_stats`, the port sensors and their unique_ids remain unchanged.
- **Topology: The activity LED always remained off on the real instance.** The adapter of the
  Panels did not take over the byte counters of the ports. Now the LED flashes when the counter
  change between two queries; If the counters are frozen or missing, it will be checked
  2.5 interrogation intervals quiet (150–660 s).
- **Topology: VLAN line of the port tile was truncated.** If there are more than two VLANs, it says
  now “10 · 20 +2”; the tooltip names everyone.

### Changed

- **Self-Healing remains while watching: Nothing is changed on a router.**
- **Self-Healing: own audit module name for button and switch presses (K1-7).** Press the
  Existing router buttons and switches are listed in the audit as `self_healing_manual.action`
  under the module `self_healing_manual` (previously `self_healing.manual.action` under
  `self_healing`) and have their own quota. The audit rings are growing: generally 1100 →
  1200 entries, module entries in the security ring 500 → 800 (core entries further 500). Older
  Entries remain readable, continue to count for `self_healing` and appear in the time travel
  with German title.
- **Self-Healing: Security veto only from severity `warning` (K1-6).** An open find of the
  Security Centers only blocks a repair after “Warning”; block pure information (`info`).
  no more, a missing or unknown severity continues. Use engine and pre-check
  same rule. Only works when Self-Healing is allowed to do something.

### Notes

- Bundle newly built, `_PANEL_VERSION` `20261206-routerports2`.
- **Downgrade:** An older version shortens the audit rings when loading back to 1100/500 (the
  oldest entries are omitted) and shows new pressures in the journey through time with replacement titles.
- **Known limit:** Devices with swconfig switch (without DSA) continue to only show `eth0` as
  socket because their switch ports do not have their own network devices.
- **Not tested:** on the real instance and on the cell phone until the update (sockets per router,
  LED for traffic, docking the cables), on real routers. Verified with tests (including a
  Image of the `network.device` response of the real gateway) and in the Vite Dev server with
  Mock data at 375 and 1280 px.

## [1.59.0] - 2026-12-06

### Added

- **Topology: use one router card for all routers.** Gateway and every access point
  same card: head with status, LAN | WAN | Uptime, CPU and RAM with history, VLAN pills,
  one tile per port (Link, Speed, VLAN; tapping opens the port details) and one
  Drawn back with RJ45 sockets (link LED, activity LED), POWER and RESET.
  - The activity LED only flashes if bytes have flown between two queries.
  - A missing value appears as “—”. **WAN and uptime are always available for access points
    as “—”** because the snapshot does not provide these values for APs; the RAM history is missing,
    if the backend doesn't provide one. Ports without data are missing, ports without a link remain dark.
  - Maximum of 5 port tiles per line, on mobile (≤ 480 px) 2; the card comes with the
    Port number wider.
  - **Removed** from the card: SSID badge, signal bar, uplink and health badge,
    the old port bar and the cudy front. Details remain via port tile, context menu,
    Detailed view and diagnosis accessible.
  - The managed switch map remains unchanged.
- **Cable from socket to socket.** Connections run as curves with a tracer from the
  Socket of the port, also from the switch port; without a known port, they end at the as before
  Map. Tapping highlights a cable and its sockets, Esc or a tap into the void
  that again.
- **Move router.** Routers can be dragged by the head (mouse, finger, arrow keys).
  Follow cables. **The arrangement is only saved in the respective browser** (not in Home
  Assistant, not for other devices). “Reset Arrangement” appears as soon as a card
  was postponed.
- **Motion can be switched off.** A switch in the status bar stops all animations;
  `prefers-reduced-motion` is observed.
- **Self-Healing: real ban reasons.** The engine now reads its facts from memory
  (Pre-checks, Configuration Manager, Playbooks). The route `plans` has the new block
  `preflight` with judgment (`clear`/`blocked`/`unknown`), blocking tests, checklist and
  Fingerprint of the action that would run. Without a factual source, the verdict is `unknown`;
  If the collection fails, the facts are considered unknown and blocked - never tacitly
  `clear`. The Self-Healing tab shows the block
  not on yet. The reasons `no_facts_source`, `source_error` and `facts_failed` have in
  Tab already has German texts.

### Changed

- **Self-Healing remains while watching: Nothing is changed on a router.** None
  Router call by self-healing, no repair, no release, no new entity and
  no new unique_id.
- **Self-Healing: new storage format 1.3** (`openwrt_router.self_healing`, Minor 2 → 3).
  The migration runs automatically the first time it is started, old data sets are loaded without loss. New
  is the section `extensions` (check data per action, counter of displaced entries, which is now
  survives a restart). Prepared, but still without a caller: final state and escalation
  together in a write process with readback.
  - **Downgrade:** A return to 1.58.x will continue to load all data sets (checked against the
    code from 1.58.1); the section `extensions` is ignored and the next
    Writing discarded. After another update, the counter of displaced entries is up
    back to 0. Since Self-Healing doesn't do anything yet, this section doesn't contain any today
    Test data.
- Internal (Self-Healing C2-A): typed router call `restart_service_typed` (only
  `dnsmasq`/`odhcpd`, exactly one call, result ok/rejected/inconclusive) and read
  Rights check `async_session_access` in `api.py`. **No caller yet**; no change
  Poll, entities or rpcd ACL (no ACL deployment required).

### Fixed

- **Topology: Cables could not be reached with the mouse.** The map layer was above
  them, that's why the cables' hover tooltip never appeared.

### Notes

- Bundle newly built, `_PANEL_VERSION` `20261206-shtexts1`. No new ubus or
  SSH calls in poll.
- Development: The GitHub CI has the new job `frontend` (`npm ci`, `tsc`, `npm test`); he
  is not yet a gate for release. The comparison test of the self-healing texts is now reading
  also the `PREFLIGHT_*` codes of the backend.
- **Not tested:** on the real HA instance (storage migration, registry), with touch on
  a real cell phone and in the companion app, on real routers. Proven with tests and im
  Vite Dev server with seed data at 375, 430, 976 and 1280 px.

## [1.58.2] - 2026-12-06

### Fixed

- **WLAN Switch: Mesh and uplink interfaces looked like normal WLANs.** One
  802.11s section without SSID (e.g. `mesh_laden`, UCI `mode mesh`) received a switch
  the name “(2.4 GHz)”; the mode was never evaluated. Mesh, Uplink (STA), Ad-hoc and
  Monitor interfaces are now called “Mesh <Mesh-ID> (Band)” or “Uplink <SSID> (Band)”,
  are under **Configuration** (entity category `config`), show the attribute `mode`
  (also `mesh_id` for Mesh) and are never connected or offered by the master router.
  - **For users:** The name and category of these switches will change; Entity ID and
    `unique_id` remain the same, automations continue to run. The new category is catching up
    reloading the integration or restarting the HA. A self-assigned name remains.
  - Mesh ID and mode come from the same answers as before (`uci get wireless`,
    `network.wireless status`, on the SSH route `uci show`): **no new ubus or
    SSH calls.**
- **WLAN switch: Client list only by SSID.** Two radio modules with the same SSID
  (e.g. `lan_5g` and `lan_5g_hi`, or 2.4 and 5 GHz with the same name) showed the same
  clients. Now applies: known kernel interface → exactly its clients; otherwise SSID plus
  Client interface tape from the same poll.
  - **For Users:** Two powered-on interfaces on the same band share an SSID
    and if no kernel interface is known (UCI way), the switch initially shows ** none
    Client list** (`clients: []`) and `connected_clients` is **empty (`None`)** instead of one
    double counted number. Templates with number comparison on `connected_clients` should
    Intercept `None`. Mesh and uplink switches do not have their own clients.
- **Panel: Not everything was accessible on the cell phone and in narrow panels.**
  - The status bar wraps instead of search, overlay switch, grouping and “view
    “adapt” (three compact lines on the cell phone; if it fits, it remains one
    48 px line). The heatmap legend now hangs below and follows the safe area edge.
  - The wiring table scrolls sideways within the map; all columns are
    accessible and remain aligned.
  - Device view on the cell phone: lines break, no more side scrolling. The lower one
    Tab bar holds ten (even eleven) entries starting at 360 px.
  - Detail sheet: “Online” no longer wraps letter by letter (even on the desktop); missing
    Values like uptime show “—”.
  - “1 problem” instead of “1 problems”; in the router view of the Configuration Manager only
    another “update”.
- **Time travel:** Self-healing entries (`core_audit.self_healing.*`) have German ones
  Title instead of “Code core_audit.self_healing…”.
- Bundle newly built, `_PANEL_VERSION` `20261206-mobilefix1`. Development: `?diagnosemock`
  in Vite Dev Server shows the Diagnostics tab (Dev only).
- **Not tested:** on real routers (name, category and client lists of the switches
  `mesh_laden` and `lan_5g`/`lan_5g_hi`), on a real phone and in the companion app,
  on the real HA instance (transferring the category to the existing registry). Tested with
  Tests and in Vite Dev server with mock data at 375, 430, 976 and 1280 px.

## [1.58.1] - 2026-12-05

### Fixed

- **Mobile phone: the menu below was missing.** Since Home Assistant 2026.8, HA has moved the contents of a
  own panels around the security edges of the device (status bar, notch,
  home indicator; `--safe-area-inset-top`/`-bottom`). The panel was still accurate
  `100dvh` and therefore ran over both edges of the screen. Since 1.57.2
  the mobile view applies to 480 px, and its last line is the tab bar: it lay
  completely below the edge of the screen (adjusted at 430 × 932 px with 59/34 px margin:
  Bar at 943-991 px). The panel height now subtracts both edges; are outside of HA
  the variables are empty (0 px), nothing changes on the desktop.
- **Mobile: “Overview” towered above the maps.** The 160 px wide minimap was at the bottom right
  over the almost screen-wide maps. It is now in the mobile phone view (up to 480 px).
  hidden; it stays on the desktop.
- Development: `?safearea=<oben>,<unten>` in Vite Dev Server recreates the edge of HA
  (Dev only, not in bundle). Bundle newly built, `_PANEL_VERSION` `20261205-safearea1`.
- **Not tested:** on real phone and companion app; checked in the browser
  375, 430, 462 and 1280 px with a mock border.

## [1.58.0] - 2026-12-05

### Fixed

- **Security Center: DNS detections were incorrect behind a dedicated resolver.**
  DHCP distributes AdGuard Home as a DNS server in the network; AdGuard only passes `.lan` names,
  private PTR queries and the Nabu-Casa name to the gateway's dnsmasq. Live
  (2026-12-05) reported `dns_nxdomain_cluster` 14 tips (passed on `wpad.lan` one
  Windows workstation, PTR queries of a CCU), `dns_many_domains` one (the ~100
  PTR queries per minute of the router itself) and `dns_tunnel_hint` one (190 queries
  ONE name `<32 Zeichen>.ui.nabu.casa` including `.lan` attachment from an Echo Show).
  - Requests from loopback (`127.0.0.0/8`, `::1`) no longer count for
    `dns_nxdomain_cluster` and `dns_many_domains`; `dns_rate` and `dns_tunnel_hint`
    further evaluate the router yourself.
  - Known resolvers no longer evaluate `dns_nxdomain_cluster` and `dns_many_domains`:
    automatically every address that a router distributes via DHCP as a DNS server
    (`dhcp_option` 6, from the `uci get dhcp` that was read anyway, not a new router call),
    The new setting `dns_resolvers` (maximum 16 IP addresses, only via API).
  - `wpad.*`, reverse queries of private areas and local domain names (`lan`,
    `local`, `home.arpa` and the dnsmasq-`domain`) do not count for NXDOMAIN or for
    “many domains”.
  - `dns_many_domains` counts registrable domains (eTLD+1, rule of thumb: last two labels)
    instead of full names.
  - `dns_tunnel_hint` counts different eye-catching names per client and registrable
    domain; the same name counts once, an attached local search domain is removed, and
    `nabu.casa`, `a2z.com`, `amazonaws.com` are not evaluated. A second limit ever
    Client across all domains (`DNS_TUNNEL_SPREAD_FACTOR` = 3 × threshold per domain, default
    30) captures a tunnel that is spread across several domains. Empty windows are displayed
    discarded for any evaluation; a displaced empty window line does not count in any recognition
    more than loss (`capacity`).
  - `dns_resolvers` rejects IPv6 addresses with zone (`fe80::53%br-lan`); registered
    Resolvers take precedence over auto-detected ones when the cap of 64 applies.
- **DNS hints did not name a client** (`has_client: true`, but `client: null`, also for
  administrators). Cause: The notice only saved the client as a MAC pseudonym
  `client_ref`; However, DNS findings mention an IP from which `client_ref()` does not form a pseudonym,
  and the admin view looked for the MAC using exactly this pseudonym. Notes and
  Timeline entries now keep the IP in `client_ip`; Administrators get them in
  `client`, everyone else just wears the mask. The IP remains as long as the timeline
  (14 days after the notice was last seen).

## [1.57.2] - 2026-12-05

### Fixed

- **Syslog receiver: Start race on HA start, one warning instead of several, none
  5 minute gap.** All router entries share a security center, and everyone calls the
  Start `async_activate()`. As long as the recipient of the first entry was still binding, it was valid
  as “doesn’t listen”; the second entry closed it and rebanded, got `port_in_use` and
  wrote the warning “the syslog receiver cannot listen on UDP port 5514 (port_in_use)”
  (live on 1.57.1: two warnings at startup). In the worst case scenario, no one would listen afterwards
  until the repeat attempt (at least 5 minutes) runs. Now starts, restarts and
  Stop the receiver under a `asyncio.Lock` per center: If you wait, you will find it afterwards
  listening receiver. A recipient whose commitment has failed will no longer be with everyone
  The call is immediately re-bound, but only when the port is changed or when “Syslog
  desired” or by the time-controlled repeat attempt; a foreign process is holding it
  Port, there is one warning instead of six. Unchanged: change port, turn off syslog and
  a receiver that lost its socket after successful operation, take effect immediately.
- **Panel did not switch to mobile view on large phones.** The tab bar at the bottom
  and the single-column layout only worked up to 420 px width. Mobiles with 428-430 px
  (iPhone Plus/Pro Max) got the desktop sidebar, the page ran over the side and
  the switch card was cut off. All cell phone rules now apply up to 480 px.
- **Switch card showed no port assignment.** The MAC table was valid, but devices on
  Cables never become client nodes (clients are WLAN stations), so stand on each one
  End device port just a number in the tooltip. Ports now carry `devices`: end devices behind
  the port with name and IP from DHCP leases and ARP tables of the fleet, never with MAC
  (maximum 64 per port, named first). The card shows the list underneath
  “Port occupancy” (uplink, router, devices, number of unnamed MACs). A tip on that
  Port number selects the port as on the front panel. Additive to contract 7.12; without
  MAC table is missing the field.
- **Not tested:** on a real phone and in the companion app.

## [1.57.1] - 2026-12-05

### Fixed

- **Automatic port assignment failed on every round on the real TL-SG3424.** The block
  `fdb` of the diagnosis was permanently set to `status: failed`, `polled_at: null`. Cause: The
  Switch does not output the port column of its MAC table in ascending OID order
  (78 lines, around 40 jumps, the first between lines 2 and 3); 1.57.0 rated
  every setback is seen as “not making progress”. Now the order doesn't matter: one line counts,
  if their OID has not yet been read in this round (amount of OIDs read per round
  across all pages, not in `coordinator.data`, without repr). An OID that has already been read
  (repeat or loop of the switch) ends the round without result: status `failed`,
  Withdrawal, no suspicion of crash, last valid lap remains for its holding time. This
  End of column is the first OID outside the column or `endOfMibView`, regardless of which
  Order. The cursor is always in the port column. All boundaries remain: just
  GET/GETBULK, one column, max-repetitions ≤ 10, ≤ 32 objects per page, 0.1 s pause,
  ≤ 8 pages and ≤ 600 s per round.
- **Diagnostics:** The block `fdb` has the new field `last_failure` with the reason of the last one
  Failure as text without MAC (`not_advancing`, `timeout`, `snmp_error`, `bad_page`,
  `unexpected`, `too_large`, `too_slow`; `null` until the first failure). Additive, contract
  7.12 added.
- **Tests:** Simulator variants `unordered` (the measured table in fixed, not
  sorted order, only replacement MACs `02:…`) and `unordered_loop` (an OID comes back).
- **Not tested:** on the real switch in a real Home Assistant instance.

## [1.57.0] - 2026-12-04

### Added

**Automatic port allocation of the managed switch (TL-SG3424).** Plan:
`docs/plans/2026-12-04-switch-port-assignment.md`, contract 7.12. Just reading, not a new one
Entity, no new router calls.

- **Query:** new private query type `fdb` reads the port column of the private MAC table in
  Pages of 32 lines maximum (one page per update, one round every 300 s, maximum
  8 pages and 600 s). Error, retraction and crash protection as with the other private queries;
  Repair note R3 also mentions the MAC table.
- **Topology:** Uplink port (entered before measured), router “measured behind port n”
  (Method `switch_fdb`), known devices per port as a list, other MACs as a number. The
  Registration has priority; Contradictions `uplink_port_differs`, `fdb_port_differs`,
  `fdb_seen_at_uplink`; Notes `uplink_ambiguous`, `router_ambiguous`, `shared_port`. Without
  valid round, the topology is unchanged.
- **Panel:** “measured, confirmed entry”, uplink port marked, port details with measured
  routers and devices, information list; `_PANEL_VERSION` 20261204-fdb1.
- **Options:** “Automatically map ports” (`switch_fdb_enabled`, default on).
- **Diagnostics:** Block `fdb` only with numbers, no MAC.
- **Not tested:** on a real switch in a real Home Assistant instance (V1-V4 in plan).

### Fixed

- **WLAN switch shows “off” even though the router is sending (older rpcd ACL without uci write permission).**
  There the router rejects `uci commit` with “method not permitted”. `set_wifi_state` detected
  just “access denied”/“permission”, threw the error and left the already sent `uci set` in
  reserved for the rpcd session; `uci get` then read the noted value. Now “not
  permitted” (also “rpcd ACL blocks …” from the ACL cache) like “access denied”: `uci apply`,
  then SSH. After each failed commit, `uci revert wireless` takes the flag
  back; If the withdrawal fails, it is logged, not thrown. The error reaches the
  Caller as before (master router follower: `failed`). Router calls if successful
  unchanged.

## [1.56.0] - 2026-12-02

**Automatic detection of OpenWrt routers.** Plan: `docs/plans/2026-12-01-discovery.md`.
An OpenWrt device without an entry appears under “Discovered”; The user and password are given by the
user themselves. Existing entries, their unique_ids and the router calls during retrieval
remain unchanged.

- **Way 1, Home Assistant:** Manifest matcher `dhcp` (hostname `openwrt*`) and `zeroconf`
  (`_ssh._tcp.local.` with `daemon=dropbear`). No manufacturer matcher, no SSDP.
- **Way 2, own routers:** After each retrieval, DHCP leases and LLDP neighbors (the
  LLDP query now retains the chassis description) by hostname `openwrt…` or
  Searched “OpenWrt” in the LLDP description. New option for each router “Other
  Suggest OpenWrt devices on the LAN” (`discovery_suggest`, on).
- **Check:** an anonymous `session access` call to `/ubus` (HTTPS/443, then HTTP/80),
  without password and without rpcd session, at most once per candidate and HA run.
- **No Duplicates:** Host each router and switch entry, interface IPs and own MACs
  loaded router, bridge MAC of the switch. The discovery flow runs under the MAC
  (“Ignore” per device), the entry retains `<host>_<port>`.
- **Not tested:** no real, unconfigured OpenWrt device in test; at one
  Nothing happens automatically when changing IP.

**Fix: outdated registry call.** The incident event and the self-healing journal are looking for this
Router device with `async_get_device_by_identifier` instead of the outdated `async_get_device`
(dropped in HA 2027.8). Older cores (from 2026.2) continue to use the old call. None
Change to unique_ids or router calls.

**Internal: `device_lookup`.** The device queries for router devices now run via the
common helper `device_lookup.py`. Pure restructuring, no change in behavior (PR #108).

## [1.55.0] - 2026-12-02

**Panel: Device images.** The topology panel shows the TP-Link TL-SG3424 as a front panel
Port LEDs from the same port data as the port grid and the Cudy WR3000 as a device with its
LEDs (status, WAN, WLAN bands, LAN ports) and gradient lines for CPU, RAM and load. Others
Models retain the previous representation. The LED animation is pure CSS and rests at
“Reduce movement”. After the update, the browser reloads the panel once.

**Managed Switch: Broadcast storm and loop alerts (read only).** Plan:
`docs/plans/2026-12-01-switch-warnungen.md`, instructions: `docs/managed-switch.md`
(“Warnings” section). Nothing changes about routers; the 221 unique_ids of the switch
1.54.0 remain unchanged.

- **Broadcast Storm:** The counter query additionally reads the incoming broadcast and
  Multicast packet counter. New binary sensor “broadcast storm” on the switch (on) and per port
  (out), per port “broadcast incoming” and “multicast incoming” in packets/s (out). A storm
  starts after 60 s over 1000 broadcasts/s, 5000 multicasts/s or 20 times that
  usual value and ends after 180 s of rest. The beginning and end fire the event
  `openwrt_router_switch_storm_event` (without MAC, address or community); has the instructions
  an example automation.
- **Loop Protection (TL-SG3424):** The integration only reads the private area of the switch
  with GET/GETBULK: every 120 s the loop status of the ports (immediately if there is a storm
  starts), every 600 s loopback detection, spanning tree, storm control and DoS protection. New:
  “Loop detected” and “Loop protection” (on), “Spanning tree” and
  “Spanning tree topology change” (diagnosis, off), per port “loop” (off).
- **Repair notes:** “Switch… has no loop protection”, “Switch… reports one
  Loop” (with ports and blocked ports) and “Protection settings query
  switched off” (if the switch restarts immediately after a failed protection query).
  They disappear on their own and when the entry is removed.
- **Robust:** A failed protection query never makes the switch “unreachable”.
  repeated with increasing intervals up to 1 hour; A switch answers the private ones
  If objects are not protected, the integration no longer queries them until they are reloaded. An empty one
  Loop table is called “no data” and doesn’t turn anything off.
- **Entities:** for the TL-SG3424 101 new ones (3 of them on), a total of 322 (78 on).
- Tested against the switch simulator according to measured values ​​of the real TL-SG3424 and HA core in the test;
  The acceptance of the real switch is pending.

**Master router: WiFi networks follow a router.** Plan:
`docs/plans/2026-12-01-master-router.md`. Off by default; without the new options changes
Nothing changes: no new entity, no changed unique_id, no additional router calls
when polling, the master switch makes the same router calls as in 1.54.0.

- **Options:** new checkmark “Master for other routers” (`follow_master_enabled`). On, follows
  a second step: following routers (only routers that are allowed to follow: not himself, none
  Switch, no other master and none of its followers, only loaded ones), networks (the SSIDs of the
  Masters with their bands, guest networks preselected), “Follow up routers that were offline”
  (on) and “Now adjust the follower to the master” (off, will not be saved).
  A network that a router in the fleet uses as an uplink will be rejected.
- **Transfer:** A successful switching process on a selected network of the master switches
  the same network on the followers, one after the other with a 5 s pause, over the existing ones
  `set_wifi_state` behind the self-healing lock (one audit entry per router). Assignment via
  SSID, exact band, wherever the master has the band, otherwise on all bands of the follower; just
  Access point networks, never STA or Mesh. A change directly to the master will be made to the next one
  Retrieval recognized and forwarded; a call that is read before the actual switching process
  is not considered a change for up to 300 s. The switching process of a follower gives
  never further (no loop).
- **Follow:** A follower that was offline, locked (repair in progress), or failed,
  is set to the last state on the first successful retrieval if this is at most
  is 24 hours old; a failure is repeated once. A follower that you switch by hand,
  stays like that.
- **Status:** Attribute `follow` on the WLAN switches of the master (per follower), `follows`
  those of the follower; Repair notice “Router not following… not” that disappears on its own.
  New section `follow` in diagnostics (only role and numbers, no SSID, no name).
- Tested with tests against rpcd-faithful test routers (call lists when retrieving and switching,
  unique_ids in the UCI and iwinfo way); on real routers and in a real instance
  not checked.

## [1.54.0] - 2026-11-30

**Managed switch (SNMP v2c, read only).** In addition to OpenWrt routers, you can now
Integrate a managed switch, developed on the TP-Link TL-SG3424. Integration just reads it
(SNMP GET/GETNEXT/GETBULK, never SET) and shows it as a device with entities, as a node in the
Topology and as a card with a front plate in the panel. **Nothing changes about routers:** none
Router unique_id changes, no new router calls, router dialog is the same.
Instructions: `docs/managed-switch.md`.

What comes with it:

- **Setup:** When adding, the integration first asks whether an OpenWrt router or a
  managed switch is added. For the switch: address, UDP port (usually 161) and
  reading community; then the dialog shows what it found (name, model, interfaces,
  64 or 32 bit counter). The community is saved like a password and in the diagnosis
  blackened. If the switch doesn't respond, the dialog lists all three possible causes
  (address, SNMP off, wrong community) because SNMP v2c cannot distinguish them.
- **Switch options:** Polling interval (15-300 s, default 30; for 32-bit counters only
  maximum 25 s), “Change connection” (address, port, community; only to the same device) and
  “Port occupancy” (the switch port for each router, plus the gateway port of the switch; “unknown”
  means no information). Routers do not get a new menu item.
- **Entities:** one device per switch (manufacturer and model from `sysObjectID`).
  “Accessible”, “Uptime” and “Ports with Link”; per port “Link”, “Reception rate” and
  “Send rate” (bit/s, displayed in Mbit/s). By default: per port speed,
  Receive/send errors, dropped packets and management status, on device counter width and
  Query duration. For the TL-SG3424 there are 221 entities, 75 of which are on. An unknown value is
  “unknown”, never 0; If the switch is not accessible, “Accessible” is set to off and everything
  others to “not available”.
- **Repair note “Switch…: Ports report different names”** if an interface number
  (ifIndex) reports a different port name than the first time (e.g. after a
  Firmware update). The entities of these ports are then not available and no data is sent
  postponed; the hint disappears as soon as the names match again.
- **Topology:** The switch is its own node with ports, link status and rates. Every line
  carries their origin: “measured” (the address table of the gateway sees the switch at one
  Port), “entered” (your port assignment) or “assumed” (AP behind the gateway port of the
  Switches without a registered switch port). Without proof there is no line. Contradictions (Port
  off, different speed, different gateway port, different router uplink).
  marked, your information will never be discarded. If the switch is connected to a gateway port, it replaces it
  there the previously only suspected switch; the switch itself no longer appears as a client.
  Without a switch entry, the topology data is the same byte by byte as in 1.53.0.
- **Panel:** The switch is its own card with name, model, address, “x/24 Link” (or
  “not reachable”) and the line as it hangs on the gateway (“behind LAN2 · measured ·
  Switch port 1” or “Port unknown”). Below the front panel: one LED in two per port
  Rows like on the device. The LED indicates the status even without color (filled = link, hollow = none
  Link, × = switched off, dashed with ? = unknown; ▲ Port to the gateway, ▼ registered
  Routers, ! contradiction); Tapping a port reveals its details, even on mobile. Lines:
  solid = measured, solid with “entered”, dashed with “?” = suspected,
  “!” = contradiction. If an AP has multiple uplinks, the registered edge on the switch wins. The
  The previously assumed switch is now called “assumed · behind LAN2”. Panel version
  `20261130-switch6`.
- **IoT OWL design panel** (section below).

Unchanged: Version of the configuration entry (no migration), all router unique_ids (test:
router snapshot with switch loaded); The new test holds the Switch-unique_ids
`test_unique_ids_snapshot_switch_v1540.py`.

Known limits:

- **Read only and only SNMP v2c** (no SNMP v3; the community is unencrypted over the network).
- **No LLDP and no MAC table via SNMP** on the TL-SG3424: which router on which port
  the switch cannot report. You enter the **port assignment in the options**.
- Tested against a simulated TL-SG3424 according to the measurements of the real switch; the
  Acceptance on the real switch in a real Home Assistant instance is still pending.
- In the “switch without connection” scenario, the badge of the suspected line can become an AP
  partially located under the switch card.

Dependencies:

- New dependency `pysnmp>=7.1.22,<8` (for the switch; HA installs it on update).

### Panel: IoT OWL

**New panel look: IoT OWL.** Carrying the topology panel and all enterprise tabs
now the IoT OWL design (same design as the scanservjs add-on): almost black
Background, acid green accent color, headings in Syncopate, text in Barlow, numbers and
Addresses in JetBrains Mono. **Otherwise nothing changes:** same views, same texts,
same buttons, no new router calls, no changed entities.

- **Status colors retain their meaning:** OK acid green, warning turquoise, warning yellow, high
  Level (e.g. Health Warning, Risk “High”) Orange Red, Error Pink; “unknown” is a
  neutral gray-green and never looks “OK”. Pink only stands for errors: upload, 5 GHz,
  6 GHz, AP labels on edges, Comparison B and the AP colors in the roaming stripe are
  now other colors.
- **Readable (WCAG AA), this is exactly what is checked:** every text color in the panel's stylesheets
  (`color`, for SVG text `fill`) has at least 4.5:1 contrast on each panel area (`--bg`,
  `--bg2`, `--surface`, `--surface-raised`, `--surface-hover`), with its own tinted
  background color and opacity of the rule; Symbols and points at least 3:1. Opacity
  of higher-level rules, the general test does not count (the arrow on the AP cards is
  checked individually). Error chips
  are black writing on solid pink (pink tones do not reach 4.5:1 on every surface).
  The test only checks colors that components set in the code (chart lines, inline styles).
  Meaning, not contrast. The focus frame is always visible (even for the top talkers
  in the footer, where it was previously missing). The panel remains dark, even in the light Home Assistant theme.
- **Fold is Barlow 600:** owl-brand only supplies Barlow up to 600; all `700`/`800` of the panel
  are now `600`, the browser does not invent a bolder font (`font-synthesis: none`).
  Syncopate headings remain 700.
- **Buttons and selection lists** show Barlow instead of the browser font (Arial), e.g. B. “Clients”
  in the AP cards and “Group”.
- **Three local colors** in addition to owl-brand 1.0.0 (marked in `owl-theme.css`):
  `--x-high` #ff6244, `--x-mint` #55ff55, `--x-lilac` #808099.
- **Fonts come from the integration itself** (`frontend/owl-brand/fonts/`, Latin only
  characters, around 122 KB, licenses OFL 1.1 and Apache 2.0 next to it); the panel doesn't load anything from it
  Internet.
- **Less movement:** If “Reduce movement” is set in the operating system, none will run
  Animations and transitions.
- Some colors that were previously missing from the panel (including information, warning and map areas in older ones
  Views) are now set.
- Before/After pictures: `docs/images/owl-brand/` (After pictures from the built bundle).
  Panel version `20261130-owl3`.
- **Open:** an icon or text next to status colors for colorblind users; `--x-high`,
  `--x-mint`, `--x-lilac` and the area values as a suggestion for owl-brand 1.1.

## [1.53.0] - 2026-11-30

**Self-Healing (Phase 7), observe only.** Self-Healing evaluates the root incidents of Network
Intelligence, classifies the cause and shows which repair would be suitable. **On none
Router is changed slightly:** no additional router call (test: same call list with the
Module on and off), no repair, no release, nothing happens by itself. After the update
the module is on (switch “Self-Healing for all routers”, `self_healing_enabled`, in the
Integration options), each router is in “Observe” mode. Developer documentation:
`docs/self-healing.md`.

What comes with it:

- **Tab “Self-Healing”** in the panel under Enterprise, read only: overview, router and mode,
  Records with history, policy explanation, and what would block. No button, that
  something changes; If a value is missing, it says “unknown”. Panel version `20261130-selfhealing2`.
- **13 read-only entities on six routers:** 7 for the entire fleet (mode, active,
  waiting, successful and failed repairs, last result, binary sensor
  “Auto-Heal active”) and a diagnostic sensor for each router in “Self-Healing mode”. Turning off the
  module removes it. No existing unique_id changes.
- **Bus event** `openwrt_router_remediation_event` per new suggestion (in 1.53.0 only
  `proposed`) and audit entries, maximum two per incident.
- **Audit every press** on the existing buttons and switches for restart, services and WiFi
  (`self_healing.manual.action`), even with self-healing switched off. They work like
  so far; They would only be rejected as long as an action by the engine blocks the router, and that
  Engine doesn't run anything in 1.53.0.
- **Audit Log** holds 1100 instead of 1000 entries (a seventh share of 100 for self-healing,
  no share becomes smaller). An existing audit log is read unchanged.
- **WiFi RF:** Rework on radio history storage from the 1.52.3 review (below).

Unchanged: Version of the configuration entry (no migration), `manifest.json` except for
Version number, the storage files of the other modules. Only the file is new
`.storage/openwrt_router.self_healing`; it is created with the first data set.

Known limits:

- Not yet tested on real routers and not in a real Home Assistant instance.
- **No automatic rollback** and no repair: Repairs come with approval
  at the earliest with 1.54.0.
- The tab shows the block `escalation` of the overview (circuit breaker, derived
  Fleet break) not yet, only the blocking reasons in the plan of a data set (planned 1.54.0).
  Routers are called “Router xxxxxx” in the tab, the routes do not provide display names.
- All pressures share 100 places in the safety ring of the audit log; frequent switching
  (e.g. guest WiFi via automation) replace older entries after weeks. 1.54.0 gives that
  Press your own module name.
- The 30 day counters may be too small after a restart if the memory contains records in
  window (then “unknown” where recognizable).
- A hold without end (only after a downgrade from a later, executing version).
  does not resolve in 1.53.0; it only affects the display. Way out: section “Package L1”.

The individual package sections below describe the status according to each package.

### WiFi RF: Rework on 1.52.3

Rework from 1.52.3 review on WiFi RF history storage (`rf_store.py`).
No data loss during normal operation, no additional router call, no new entity,
no changed unique_id, file format unchanged.

#### Fixed

- **Forgotten router immediately from the file:** If WiFi RF forgets a router (approximately after
  Removing his entry) is now written immediately, not after 15 minutes. Ran
  just a letter whose snapshot still contained the router is then immediately sent
  written again.
- **`drops.trimmed` counted twice:** The writing overlapped during unloading and on
  delayed write, both counted the same truncated buckets. The only thing that counts now is
  what was actually removed from memory.
- **Atomic writing:** The file is written via a temporary file and rename
  (like Time Machine, Traffic and Configuration Manager). A crash during one of the up to
  96 writes per day will no longer leave a truncated file. Costs in the executor:
  3 MB about 26 ms, 7.6 MB about 69 ms (measured on the development VM).
- **Memory:** The file read at startup (13 radios about 3 to 4 MB in memory) is
  released after the first good letter. If a later course of events could not be taken into account
  If you shorten the limit (unavailable at 8 MB and a maximum of 32 radios), it will be over the limit
  written, never empty.

#### Corrected (data from 1.52.3)

- **Size per radio:** 1.52.3 calculated with rounded values (around 224 KB per radio, 32 radios
  7.2MB). With values as provided by the sources (utilization and retry rate, unrounded).
  remaining rows integers), it is about 238 KB: 13 radios about 3.1 MB, 32 radios about
  7.6MB; the full 8 days still fit all 32 radios. In the worst case (any
  Floating point field with full number of digits) it is about 283 KB: 13 radios about 3.7 MB, 32 radios
  about 9.0 MB. Then the trimming starts at about 28 radios, and 32 radios keep about
  6.5 days hourly progression. The limit remains 8 MB. Rounded saving is available as an option
  TODO.md.

#### Known limits

- **Failed write:** Home Assistant's `Store` catches a write error,
  logs it and reports nothing back. WiFi RF then considers the writing to be done
  (`dirty` deleted, `last_save_bytes` set), even though the file is older. The next one
  Query sharpens the next write, so the file catches up a delay later;
  just an error on the last write before unloading or shutting down won't
  repeated.

#### Tests

- `tests/test_rf_store_followup.py` (14 tests): Handover between thread and event loop
  (Result applied in loop, payload built in executor when unloaded, `dirty` remains
  a query for the snapshot), recovery from a failed write with
  the real `Store`, forgotten router during a write, counting of `trimmed`,
  Capacity with supplied values and in the worst case (27 radios fit, 29 don't),
  atomic write, release of the loaded file.
- Each change undone once: result applied from the write thread,
  Payload built in event loop when unloading, change counter check removed,
  rewrite after forgetting during a write removed, forgetting
  Another delay waits, every cut is counted, not atomically: one test fails;
  keep loaded file: three tests fail.

### Self-Healing in 1.53.0 (Overview)

**1.53.0 as a whole:** Self-Healing only observes and never changes anything on a router; to this
There is a read-only “Self-Healing” tab in the panel, 13 read-only entities on six routers
(7 for the fleet, plus one mode sensor per router), a bus event for suggestions
(`openwrt_router_remediation_event`, in 1.53.0 just `proposed`) and an audit entry for each
Press the existing buttons and switches for restart, services and WLAN. Where the sections
of the individual packets below say “no entity” or “no bus event”, they describe the
As of this package; K1 and K2 later changed that.
Package I only provides a display: what a circuit breaker, a cooldown time or a
would block fleet break (route `plans`, overview for administrators); its module
`heal_escalation.py` is loaded at runtime, `heal_preflight.py` and `heal_verify.py` are not.

### Self-Healing, package L1 (texts, known limits, minor hardening before 1.53.0)

Result of the security review before 1.53.0. No new router call, no new entity, none
changed unique_id, file format unchanged.

- **Option text** `self_healing_enabled` (English and German) now says what was delivered
  will: just watch, never a change on the router, only read tab and only read
  Entities, events per new recommendation, audit of presses on existing buttons and switches.
  Gone are “the tab will follow in a later version” and “no Home Assistant service and no
  Entity”.
- **Pre-check** (`heal_preflight.py`, not loaded in 1.53.0): provides the version list
  of the Configuration Manager is something other than a list, the fact “backups” is unknown
  (`versions_unreadable`) instead of a `TypeError`.
- **Size when reading:** a file `.storage/openwrt_router.self_healing` over 10 MB will not
  read but treated as an unreadable file (`.bak` copy, blank start, pause and
  Fleet hold for 24 hours, counter `load_too_big`). Only the memory of self-healing; the
  common loaders of the core and the other modules remain unchanged.
- **README:** new section “Self-Healing (1.53.0)”.

#### Known limits

- **Endless hold cannot be released:** 1.53.0 has no way to release a hold (none
  writing route). A hold without end only arises from a file of a later,
  executing version, for example after a downgrade. The effect is only display (holds
  do not block any button or switch). Way out: stop Home Assistant,
  `.storage/openwrt_router.self_healing` delete, start; The data records are lost
  Self-healing, its settings per router, counter and maintenance window, not the audit log
  and not the module switch. Developer documentation: `docs/self-healing.md`, Section 5.1.
- **Audit of pressures:** all pressures share 100 places in the safety ring. Switches one
  Automation of the guest WLAN twice a day is the entry of who pressed “restart”.
  displaced about 50 days. 1.54.0 gives the presses their own module name; Reboot and
  Services should then be separated from the WLAN circuits or combined
  (Section 10.3).

#### Tests

- `tests/test_heal_l1_v1530.py` (26 tests): Option text in three files (statements,
  no outdated promises, same key trees, no duplicate keys), none
  Runtime integration of `heal_preflight`, version list without list, memory read limit
  (above limit never read, read at limit and unknown size, real file).

### Self-Healing, Package B (Basic, not yet wired)

First building block of phase 7 “Self-Healing”: data model with state machine and memory. For
User nothing changes: none of it is loaded, there is no router call, none
Route, no entity, no new unique_id, no file. Developer documentation: `docs/self-healing.md`.

- `heal_model.py`: one data set per repair attempt with 17 states and **one**
  Transition table (31 transitions, per transition the allowed actors engine, administrator,
  recovery). A transition records the point in time, actor and reason in the process; a
  unauthorized throws a typed error and changes nothing. No path leads twice
  Execution. Restart rule: An interrupted execution is called “unknown, needs to be checked
  will” and will never be repeated; Releases expire. loop protection, router lock,
  Write access from outside the engine, settings (default: on, every router in
  Observe mode, auto-heal off, allowlist empty and maximum risk 1) and maintenance window
  as verified data.
- `heal_store.py`: Store `openwrt_router.self_healing` (version 1.1, private file, atomic
  writing). Steps into execution are written **before** action and
  read back because HA's store catches a typo itself. A lost, newer one
  or damaged file starts empty or without the broken part, remains as `.bak`
  and pauses Auto-Heal for the entire fleet for 24 hours. Limits: 500 records, 20 open each
  Router, 90 days to complete, 1MB file; Only completed ones are repressed
  Records, never an ongoing action.
- According to the independent review of PR #75:
  - Write before acting: close and flush wait for the current step, and each
    Writing in the meantime already contains the new state.
  - The fields of the double check (action, parameter, incident, components, idempotence) are
    frozen after creation. Other fields only change with their transition;
    “interrupted” only sets the restart rule.
  - Double: one open action per root incident and per router and component.
  - An idempotence identifier without a record is rejected.
  - Each router lock has its own holder with its own identifier.
  - An unknown or escalated output, an unreadable record or a lost one
    Storage puts the router or fleet in Observe (Hold) until an administrator or
    time cancels it out.
  - Waiting times run on a safety clock: while HA is running, a jumping shortens
    wall clock they never; a start of HA can shorten it by a maximum of 900 s per start
    (As of the third review, see below).
  - Cooldown, attempts in 24 hours and open circuit breakers apply when executing.
  - Completed records only fall if that really pushes the file below the limit.
- According to the second review of PR #75:
  - Safety clock: While HA is running, only the monotonic clock counts; no change to the wall clock
    (forward, back, back and forth) then shortens the waiting time. After a start, the wall clock counts
    only if it is above the highest wall clock time ever seen (in the file), and
    A maximum of 900 s. The only way to shorten the waiting time is to start with a wall clock
    this mark, by a maximum of 900 s per start. Before, the clock ran back and forth at one time
    jumping wall clock many times faster than the real time (30 min cooldown time after around
    16 s over).
  - Holds after an unknown or escalated outcome resets every loading from the data records,
    without end; a broken loop protection section no longer makes it a 24-hour hold. Lifts
    If an administrator sets the hold, this will be noted in the data record and the hold will not occur
    again.
  - A broken data record whose status or history still shows execution will lock
    its router (unreadable router identifier: the fleet) until an administrator releases it.
  - Completed records are retained for 90 days from the security time of their end,
    no longer according to their wall clock times; a first start with the wrong wall clock
    no longer deletes history. Maintenance windows only fall when the wall clock and security clock
    90 days past its end.
  - The memory only accepts data sets as `RemediationAction.new()` creates them.
- According to the third review of PR #75:
  - Safety clock: The highest mark advances by the counted time during the run. Real
    This means that time never counts twice - before, the running time counted after the device was reset
    Wall clock again the next time you start it (a cooldown time of 30 minutes was after around 15 minutes
    over). Guarantee: while HA is running, no change to the wall clock will reduce waiting time; a
    Starting HA can shorten it by a maximum of 900 s per start (this much also counts for real ones
    downtime).
  - The record behind an applicable hold is never evicted and never removed after 90 days,
    so that the hold is created again after a broken loop protection section.
  - A security time close to the highest valid value will result in rejection when executed
    `clock_invalid` instead of an error; Holds and pauses while loading end there.
  - `release_hold()` only changes something if a hold has actually been lifted.
- `core_models.py`: Identifier prefix `rem_` for repair records.

### Self-Healing, package C1

The Self-Healing engine runs, **only in Observe mode**: it explains incidents and records them
as a data record, but does not change anything. No router call, no write path, no service,
no entity, no bus event, no new or changed unique_id, no additional poll
or refresh. Developer documentation: `docs/self-healing.md` (Sections 2.1 and 11).

- **Switch “Self-Healing for all routers”** in the options (`self_healing_enabled`). After
  the update **on**, every router in Observe mode, auto-heal off, allowlist empty. The
  Switch applies to the entire fleet and is written to all router entries; from means:
  no engine, no memory, no listener, no timer, no route.
- `heal_engine.py`: one engine per HA instance, started with the first router entry and
  stopped with the last one. It loads the memory (the restart rule first), listens to the
  Network Intelligence incident reports and reads the security clock every 5 minutes.
  The message is just a trigger: the engine reads the status, router, type and cause
  Network Intelligence itself; Messages fired via the API (`remote`) do not count, one
  fake message creates nothing and closes nothing. One from Network Intelligence
  reported root incident (roots only, after settling period) on exactly one loaded
  (`LOADED`), active router with router ID of the core is one record per opening that with
  the cause of Network Intelligence (nothing invented) to “proposed” runs and there
  remains standing. An incident that has been resolved, ignored or disappeared closes it with the
  Engine time. Fetches reported open incidents without a record (e.g. after a restart).
  the adjustment at the start and in every cycle, a maximum of 20 per run. Holds and
  Fleet breaks are noted and displayed. Rejections are counted, never thrown.
- **Interface for Package D** (Decision and Risk): `HealDecider` with
  `DecisionContext` and `Proposal`. Until then, the standard doesn't suggest anything feasible
  (“too few indications”, risk not assessed). Proximity or a single clue leads
  never to an acting recommendation; Nothing is executable in this version.
- `heal_views.py`: five **reading** routes below
  `/api/openwrt_router/enterprise/selfhealing/v1/`: `overview` (administrators; others
  User only with the panel open for everyone and only counters, the last activity on the
  Minute rounded), `actions` with filters and
  Pages, `actions/{id}` with history, `settings`, `plans` (preview, doesn't change anything) - these
  four for administrators only. No writing route.
- Diagnosis: new block `self_healing` with counters, modes, holds, fleet pause,
  Security clock and boundaries, without identifiers, names or addresses.

#### Tests

- New: `tests/test_heal_engine_v1530.py` (33 tests) and `tests/test_heal_views_v1530.py`
  (29 tests): Order tests 1 (Observe, never write), 31 (Rights of routes, none
  writing route) and 34 (incident correlation, with the real network intelligence engine),
  zero additional router calls (call list of two polls the same), start and stop,
  Restart with data sets on the disk, hold and fleet pause, module off, clock and
  Safety watch.
- New: `tests/test_heal_c1_review_v1530.py` (52 tests): the points of the review of PR #78
  (fake and broken messages, only `LOADED` entries, switch in lock, none
  Engine without configuration directory, options flow without `heal_engine`, catching up more open
  Incidents, rounded last activity) and tests for existing protection mechanisms that have been used so far
  no mutation was discovered.
- The test run fails if there is a directory `MagicMock` afterwards (hook in
  `tests/conftest.py`); the engine won't start without a real configuration directory.
- Adjusted: expected option keys (`test_config_flow.py`,
  `test_extended_sensors.py`) and the order of the diagnostic cases
  (`test_tm_diagnostics.py`, test renamed to
  `test_self_healing_wraps_the_time_machine_block_of_the_download`).
- Unchanged green: the unique_id snapshot (`test_unique_ids_snapshot_v1494.py`).

#### Known limits

- A maximum of one open Observe data set per router; further incidents are waiting in the engine.
  The waiting list is lost when restarting; the comparison catches up with the incidents.
- If unloading a router entry fails, it remains in the same as with Time Machine
  Engine, but she doesn't act for him.
- Incidents of the entire fleet or multiple routers, incidents under `notify_min_severity` and
  Maintenance incidents do not create a record.
- Not tested in a running HA instance and not on routers.

### Self-Healing, Package D (catalog and guidelines, not yet wired)

Second building block of phase 7: the closed catalog of actions and the guidelines
decides on every action. Both are pure logic without HA import, without router calls and
without execution route; nothing calls her yet. Nothing changes for users: no route,
no entity, no new unique_id, no file, no ACL change. Developer documentation:
`docs/self-healing.md`, Sections 7, 9 and 10.

- `heal_catalog.py`: eight actions as immutable data, each with parameters from one
  closed set, router call (only as name), necessary rights, basic risk, facts,
  Checks afterwards and an honest rollback statement. Only `observe.evaluate` are ready,
  `diag.refresh`, `diag.ha_probes` (read) and `service.restart` for dnsmasq and odhcpd
  (Risk 2, only with release, intended for the first write release). radio restart,
  Router reboot, restore and interface off/on are modeled and locked.
  Actions on clients, firewall, VLAN, management address, routing, firmware, `network reload`
  and a reboot of `wpad` never come into the catalog. Only executable in this state
  `observe.evaluate` which doesn't call router.
- `heal_policy.py`:
  - Risk by context: role, identity, security detection, maintenance, intentional
    switched off service, management path, radio uplink, uplink of other routers, clients. Rules
    just lift; an unknown fact counts as a high risk.
  - Confidence value 0-100 from a fixed rule table (cause, confirmation, confidence,
    source families, target state, previous attempts, configuration change, severity),
    Threshold 60.
  - Exactly one of the five results (Not Supported, Not Sure, Not Enough Evidence,
    Approval required, recommended) with every rule that applied and German text.
    Proximity alone never leads to a writing action.
  - Modes and check before running: Observe only recommends. Release from risk 1.
    Auto-Heal only for allowlist entries up to risk 1, outside of maintenance and with green
    Preliminary checks. Risk 3 does not allow any mode or switch. A locked router and
    A paused fleet is considered an observation from risk 1 onwards.
  - Checking an allowlist before an administrator saves it.
  - Loop protection as a decision: waiting times 30 minutes, then 60 minutes, a maximum of 24 hours. The
    Circuit breaker opens immediately after any unresolved, unknown, escalated or
    rolled back attempt; after a clean rejection only from 1 automatic or
    2 manual. Only an administrator can close it. Fleet break 24 hours from 3
    failures in 24 hours. All times are on the safety clock.
- On the memory from package B, only the counting of attempts changes (see below); a test holds
  determines that the policy and memory count attempts equally and the policy never allows more
  as the memory.
- Tests: `tests/test_heal_catalog_v1530.py` (86), `tests/test_heal_policy_v1530.py` (141) and
  `tests/test_heal_review_pr77_v1530.py` (108). During the mutation test, each of the 32
  targeted relaxations fail at least one test.

#### After reviewing PR #77

- **The gate no longer accepts a decision.** `gate()` gets the `DecisionInput`, checks
  Action and parameters yourself against the catalog and makes the decision yourself; one
  Decision that is fake or changed with `dataclasses.replace` cannot unlock anything.
  A `ValidatedAction` only exists for the catalog entry itself; Parameters will be accurate
  read once and frozen. The gate reads maintenance from the same fact as `decide()`.
- **Unknown never means harmless:** unknown attempt history blocks everyone writing
  Promotion (`history_unknown`) and costs 25 points; unknown severity counts as `info`;
  `held`, `fleet_paused` and `module_enabled` must be real truth values.
- **Service restart:** remains risk 2 on the gateway, but role, dependent routers and the
  Number of routers and clients using the router's DNS/DHCP are necessary facts; the
  Sharing shows these numbers, and a router whose DNS/DHCP serves other routers gets
  the rule code `service_serves_other_routers`. A saved one that hasn't been loaded yet
  The configuration of the service blocks the restart (Not Safe), unknown means Insufficient
  Evidence. What is new is the fact “cause outside the router” (packet F fills it): safe
  locks outside, unknown too. Rollback statement more honest: loads the saved
  Configuration, no rollback, manual restore if service down
  comes back.
- **Trial limit as a sliding window:** a maximum of N trials in each 24 h period
  (previously a fixed window that restarted after 24 hours). There will never be a running cooldown
  shortened, an attempt without a recorded outcome never counts as a success, and set successes
  the failure of a circuit breaker no longer returns. Storage
  `openwrt_router.self_healing` now version 1.2: the test data set only gets the field
  `recent` in addition; a file of the previous status continues to load (your attempts are considered as of
  last attempt).
- Smaller: `diag.refresh` a maximum of once every 5 minutes per router; the deletion of
  DHCP Leases (`dhcp.*`) is never in the catalog; `PolicyLimits` reports error as
  `PolicyError`; `limits` must be exactly `PolicyLimits`; Duplicates are made from the exam
  Catalog derived.
- The selection of actions (questions Q5–Q7) is a **preliminary strict default**
  described, not as a decision of the owner.
- Mutation check: the reviewer's 32 mutations (including the ten that the review
  had survived) and 44 of their own under the new rules allow at least one test each
  fail.

### Self-Healing, Package E

The preflight safety engine: what is checked before every writing action
and where the facts for it come from. In 1.53.0 none of this works writing; the exams
are not yet connected and are only supposed to show “what would block” later. For users
nothing changes: no router call, no route, no entity, no new unique_id,
no file, no ACL change. Developer documentation: `docs/self-healing.md`, Section 7.1.

- `heal_preflight.py`, pure core: thirteen tests in a fixed order (router
  accessible, identity unique, action supported, rights, no simultaneous repair,
  Maintenance, no dangerous condition, management path, components known, configuration
  recorded, backup available, recovery cleared, release valid). Everyone reports
  passed, failed, unknown or not applicable, whether it is critical for the action,
  a reason and the facts read. A failed **or unknown** critical
  Exam locks.
- A result applies only to router, action and parameters and only 120 s security time
  (adjustable 10–300 s); a jump in the wall clock does not extend it. A green result leaves
  cannot be built from outside or changed subsequently: it only takes facts and calculates judgment
  and checks itself, checks the action again against the catalog and detects changed fields.
- State fingerprint (sha256) about the facts that count, excluding addresses and
  secrets; a release only matches the fingerprint with which it was issued.
- Collector: only reads what is already in memory (last poll, router registry,
  Version Index, Network Intelligence, Security Center, Diagnostics, Self-Healing Storage). Everyone
  Fact bears source and age; Missing or outdated data is “unknown” with reason, never
  advised.
- Facts for the policy (`RiskContext`, `IncidentFacts`) from the same snapshot,
  for the package that connects engine and policy.
- Today no writing action passes the checks: the rights for `rc/init` are not
  checked (they are missing without root login), `odhcpd` is not polled, everything except
  `service.restart` is blocked in the catalog, a backup is not possible without an executor
  can be restored and whether the saved configuration of a service is already running
  not yet known.
- Tests: `tests/test_heal_preflight_v1530.py` (238), including contract tests 8, 9, 26 and 27
  and a test that the collector does not make a router call (recorded call stack from
  `full_router_kit`). Mutation checking: see developer documentation, section 17.

#### After reviewing PR #80

- A release only counts for a data set that is released and for execution
  waits; on a suggestion, a canceled or a terminated record.
- A clock set back (the clock is behind the highest time ever seen) leaves no room
  Expired approval applies again and no old poll looks fresh.
- Limits that were subsequently changed (including the common default values), and
  forced fields “now executable” / “in this release” are recognized as fake.
  The developer documentation now says openly what this detection cannot do (it has no secret)
  and what the connecting package therefore has to do itself.
- The collector will no longer abort due to unusual data (maintenance window with capital letters
  or address form, missing methods, an incorrect topology run, check status with
  spaces); what he cannot read is “unknown” with reason.
- A service restart no longer exists management path and recovery without facts; he
  requires information that the saved configuration is already running (unknown today, blocked).
- Inapplicable exams are no longer saved as “passed”.
- Fleet-wide security incidents count for each router; new routers with DHCP lease and a
  changed incident change the fingerprint.

#### After the second review of PR #80

- A small time adjustment of the clock backwards (about 5 seconds via NTP) no longer locks
  until the next restart. The exam now counts on the delay in the clock: a poll
  counts as many seconds older, a release expires that much earlier. A big distance
  continues to lock, for example if the clock was one day ahead and then corrected. This
  also continues over a restart until the time Home Assistant was off, the distance
  has used up. The developer documentation explains this and why (the memory knows the time of
  Don't jump).
- If the router is not accessible, a service restart will also fail
  Recovery check (previously “unknown”).
- A router restart, like a service restart, requires the saved configuration
  is already running (unknown today, blocked; it remains blocked anyway).
- The developer documentation lists new obligations for the connecting package: releases do not survive
  Restart Home Assistant; The fingerprint when released is created with the same entries
  like the last test; the inapplicable checks are saved with the data record.

### Self-Healing, Package F (Playbooks A-G as data, not yet wired)

Third building block of the logic of phase 7: the seven repair playbooks as versioned
Data with matcher and analysis (`heal_playbooks.py`). Pure logic without HA import, without clock
and **without router call**; the engine doesn't call it yet. Changes for users
nothing, 1.53.0 just remains Observe. Developer Documentation: `docs/self-healing.md`, Section 8.

- **Register A-G:** per playbook version, roles, skills, rights (from the catalog),
  the real incident types of Network Intelligence and whether the detection is there today (A, B,
  C, D partially, E and G present, F not - with the respective missing recognition),
  Risk class from the catalog, preliminary checks (only the identifiers from package E), typed
  Reading steps, test samples, cancellation, catalog rollback statement, escalation, never rules.
  A bad register will not load.
- **Matcher:** a root incident results in at most one playbook, always the same; subsequent incidents,
  unknown root, only temporal proximity and fleet incidents do not result in one. One by one
  Comparison proven configuration change in the affected area leads to Playbook F.
  If a router is missing a capability (such as a repeater from another manufacturer), that is
  Playbook “not supported” with reason.
- **Analysis:** classified cause, steps with result, recommendations, what the system
  does not, and `IncidentFacts` for the policy including **“Cause outside the router”**
  (yes, no or unknown). Only A (`service.restart dnsmasq`) and B can suggest
  (`dnsmasq`/`odhcpd`, only the service that issues DHCP), and only with but
  down or unstable service with the cause probably on the router. Everything else is one
  recommendation; The directive makes a proposal no more than “requires approval” and can be implemented
  is nothing in 1.53.0.
- **Never rules:** no restart if cause is outside; no delete leases, no restart
  full address range or unknown service; no radio reboot on a WiFi uplink;
  no switching off and on of uplink or management interfaces; not a flat rate
  router reboot; no automatic recovery and no automatic reset
  critical configuration (F only delivers a plan that never executes); none
  Client action. Intentionally switched off services (`rc list`) are not a disruption.
- German texts as a fixed table in the module; Texts from the router never end up in a suggestion
  or text.
- Tests: 130 new (contract tests 10-14 and 34, every never rule, fleet, enemy texts,
  3000 random cases due to the directive). Mutation check: 38 changes, each leaves
  fail at least one test.
- **Review PR #79 (before merge, stricter rules):**
  - “Cause on the router” (False) only without a stated cause or with one of one
    fixed list per playbook (`INSIDE_CAUSES`); any other mentioned by Network Intelligence
    Cause (inherited from the root, on the client, in the configuration) results in “outside” or
    “unknown”. A lost upstream (`uplink_down`, `lan_unreachable`,
    `router_unreachable`) counts as outside for A and B.
  - A: “externally healthy” requires a measured upstream (upstream resolver or
    Internet level); a WAN that is only at the top is not enough; There is no level “degraded”.
    healthy.
  - B: no reboot if Network Intelligence reports the address range as full
    (`pool_exhausted`), regardless of which occupancy is measured; if there is “no address”.
    unknown occupancy only recommendation. The smallest AP with intentionally turned off
    Services results in exactly “nothing to repair”, even when empty or unknown
    Roster.
  - An incident in which nothing is observed except the connection to the root is considered
    pure timeliness, no matter what value is passed: no suggestion.
  - Restart counters alone are no longer an error (only with observed loop or
    standing service); a proposal explicitly needs the capability `data.services`.
  - Drift (F) only replaces a playbook if the time of the change is known and before
    Incident lies and the original playbook has no indication of a cause outside
    has seen (not just no measured “outside”); otherwise it remains the original
    Playbook, the change is a clue. No one says “cause on the router”.
    Playbook next to such a note. The clues are once a common set
    defined (WAN line, interface, address, upstream router, uplink port,
    Diagnostic stages, upstream resolver) that every playbook checks; plus the
    dnsmasq lines “no servers”/“query limit” at A (unclear, not a suggestion).
  - No restart suggestion if a comparison shows a saved change in the area of
    Service occupied (the restart would take over). F says “on the router” only if
    the cause mentioned points to a changed area, and never with WAN or
    Port incidents. `match` and `assess` give the same result with drift, also the same
    Reason (“measured outside” or “indication only”). F adopts the exceptions of
    Playbooks that replaces it.
  - C: no recommendation to “restart radio manually” if the management path runs over it
    or that is unknown or the radio is not named; Texts say unknown things
    unknown. D: WAN interfaces and unknown roles are considered critical. E says never
    “on the router” (line above, interface below can also be the provider).
  - Tests: 320 in the module (regression tests from the samples of the review; random test by one
    Generator close to the suggestion with the hostile values of the review extended, also for
    WAN and interface; the identifiers of the preliminary checks against `heal_preflight.py`
    compared from package E, no difference).
    Green mutation test: 79 changes, 77 cause a test to fail; two
    (second check when building the proposal, cross-check in `assess`) are hedging in
    the depth that no test reaches.

### Self-Healing, Package X (Policy on Engine)

The engine from package C1 now decides with the policy from package D. Still only
Observe: nothing goes beyond PROPOSED, nothing is executable, no router call, no
Execution route. No new entity, no new unique_id, no ACL change. Developer documentation:
`docs/self-healing.md`, Sections 2.1, 9 and 10.

- **Decision on `heal_policy.gate`:** is the running engine decider
  `PolicyDecider`. He builds a `DecisionInput` from the context of the engine and asks the gate;
  the record carries the gate's decision about its own action `observe.evaluate`
  (Result, Risk, Value, Rules). If the directive fails, it remains the same
  Observe recommendation, and the error is counted.
- **Facts:** only what the engine itself knows (router identity and role,
  Router lock, fleet pause, maintenance, whether the incident is root, attempts, circuit breaker,
  Allowlist, security clock). Everything else remains unknown and therefore counts as a high risk
  or too few clues. For packages E and F there is the interface `HealFactsProvider`; the
  Default delivers nothing, and engine facts always take precedence.
- **Mode:** Engine, panel interface and diagnostics show the mode of the policy; a
  held router and a paused fleet show Observe.
- **Block from C1:** writing actions and risk 1 remain blocked; just a reading one
  Recommendation with risk 0 without planned change goes through.
- **Explanation:** `plans` shows action, planned changes and the explanation of each suggestion
  Decision (value lines, rules, codes, German texts, known and unknown facts).
  The declaration is not saved; `executable_now` is always wrong in this.
- **Memory:** the step after EXECUTING rejects during a fleet pause
  (`fleet_paused`), in the same order as `loop_verdict`.
- **Review points a–k:**
  - a: a resolved or ignored incident never gets a record.
  - b: repeated events of an already recorded incident do not count as duplicates;
    a double, which is only recognized by the memory, counts at most once per opening.
    Events with an incident number that Network Intelligence does not recognize count per number
    only once (`incidents_seen`, `skipped_unknown_incident`), as long as the number is among the
    last 1000 is unknown; Then it falls out and counts again next time.
    Invented numbers increase the counters by one per number and window, not ever
    event. Every event into one
    known incident continues to count in `incidents_seen`, every incorrect one
    `skipped_bad_event`.
  - c: deferred incidents are not rebuilt at every cycle; the notepad is
    limited.
  - d: is an incident number reused after a restart of Network Intelligence
    a new incident (later `first_seen`, different type or different router); the old one
    Data set is closed as disappeared (`incident_gone`), the new one gets one
    own.
  - e: a leftover `MagicMock` folder makes the test run red and is in the
    Summary.
  - f: the option text says in simple words what the module does.
  - g: the gate rechecks its frozen inputs and takes the action from its own
    decision.
  - h: an attempt over the limit keeps a cooldown at least as long as before.
  - i: an unknown last execution blocks a writing action (`interval_unknown`).
  - j: Tests for the three mutations that survived the review.
  - k: `ATTEMPT_WINDOW_S` is only in the model.
- Tests: `tests/test_heal_x_policy_v1530.py` (62), `tests/test_heal_x_engine_v1530.py`
  (113) and `tests/test_heal_x_misc_v1530.py` (2).

#### After reviewing PR #81

- **A fact source can no longer change a data set.** Decision maker and fact source
  get a deep copy of the context (record, cause, hold, allowlist, attempts and
  Circuit breakers rebuilt from their JSON form). Before the copy was flat, and over
  `object.__setattr__` a saved data set could be pushed to EXECUTING. Behind it
  The engine checks the data record after every decision: if it has changed, nothing will happen
  applied, it is restored and the case is counted (`decision_tampered`).
- **Unknown maintenance remains unknown:** the query fails with Network Intelligence or
  if no real truth value is returned, the maintenance is considered unknown, not “not in.”
  Maintenance”.
- **The record only carries the decision on its own action.** The candidate one
  Fact source (such as `service.restart`) only appears in the statement of `plans`, as
  Candidate labeled, never as a result, risk, playbook or planned change of the
  data set. A later package must make a candidate its own record,
  so that a release binds the actual ongoing action.
- **Same incident** now also means same type and same router; a later one
  `first_seen` is already a different incident after one second (Network Intelligence postpones
  the time just goes back).
- **Severity** comes from Network Intelligence incident, **simultaneous repair**
  the memory (repair lock or another record in execution); One can do both
  No longer set fact source. `diag_enabled` stays with the factual source (no
  entry switch).
- Unknown to the engine beats any claim of a factual source (role, identity,
  circuit breaker, root, source families, cause status); Tests are now confirming this, too
  the sizes of the watch lists and the declaration as fixed numbers.
- Green mutation check: the reviewer's 61 mutations (to the changed ones
  Positions transferred identically, E24 replaced by E24b) and 21 new ones in the changes to this
  Reviews. In the first run, 6 survived, including none of those required by the review. Four
  got their own tests. One stays because it doesn't change anything: the advance check of the slot takes effect
  already before. We considered the rejection of the gate (P05) to be equivalent; that wasn't true
  (see below).

#### After the second review of PR #81

- **Hold and Allowlist are safe from a fact source.** The deep copies of Hold and
  Allowlist had no test; a shared copy would have allowed a source to have a hold
  exit or rewrite the saved allowlist to `service.restart` with risk 3.
  Now a test checks that, and the engine compares for every decision except that
  Also record all holds and settings; If something has changed, nothing will happen
  applied, everything is reset and counted (`decision_tampered`). The record is coming
  also returned if it was replaced by another object or removed, and an error
  When comparing, counts as a change (third review). This is conscious
  for every write to memory during a decision, even a legitimate one:
  Decision makers and fact sources never write to memory.
- **Gate rejection:** without checking the rejection, the permission would remain the same
  (`none`), but the reason would be different (`param_missing` instead of `param_unknown` or
  `param_value_invalid`). A test now determines the reason.
- **Candidate:** the declaration only shows the parameters checked by the catalog
  (`candidate.policy.params`), no longer the raw ones from the fact source.
- **Known costs:** the route `plans` takes around 1 ms per plan with the policy (3- to
  4 times as long as before, linear); the test after a decision takes around 0.4 ms at 10
  routers and 3 ms at 100 (linear with settings and holds); no change.
- Green mutation check: 93 mutations, 90 fail (including the shared ones
  copies of hold, cause and allowlist and the rejection of the gate). Three stay because they
  not change anything (the pre-check of the slot, a playbook that doesn't read the decision,
  an additional save after the reset).

### Self-Healing, package G (configuration manager connection, not yet wired)

Self-Healing now reads what the Configuration Manager knows about the configuration
(`heal_config_link.py`). Read only: **no router call**, no restore, none
Test run, no audit entry. It is only written in one case, and that is what the core itself does:
If a saved artifact is corrupted or deleted, its version store marks the
Version when compared as `corrupt` or `missing`, saves the index once and fires an event
`configuration.integrity_failed`, once per corrupted version and without a router call (the
first draft of this entry said “nothing is written”; that was wrong). The engine doesn't call it yet
(The connection to the fact source `HealFactsProvider` is described in the documentation). For users
nothing changes, 1.53.0 only remains Observe. Developer documentation: `docs/self-healing.md`,
Section 7.2.

- **Source:** the version index of the core in memory and the comparison of two
  **stored** versions (`async_compare` with two backup references, as a module
  `self_healing`). The live drift check and dry run of restore read the
  Routers and are therefore not used.
- **Time window of 24 h** (fixed constant `CONFIG_CHANGE_WINDOW_S = 86400`): from the
  Times at which each version was seen (created and again when repeated
  seen), the latest version will be released **strictly before** the start of the incident with the latest
  compared at or before the start of the window. The comparison shows **all** changes
  windows; a previous change in the area of the incident is no longer affected by a later one
  hidden elsewhere. A change that predates the window is not a drift
  incident. **There is never a known “no change”:** the memory cannot occupy it
  (a change cannot be saved yet, an A→B→A without a saved B, a new one
  Content saved exactly at the beginning). `diff_proven` is therefore only “yes” or unknown, never
  “no”; If the memory shows no change, the reason is `no_change_seen`. New reasons:
  `window_base_missing` (no version in front of the window), `change_too_old`, `no_change_seen`,
  `changed_and_reverted` (changed and withdrawn in the window, only recognized if the
  Intermediate version is saved), `change_may_predate_window` (the first change can be made before
  lying near the window).
- **Honest note:** with one backup per day, a change can almost never be verified (that
  Review measured 0 of 24 initial hours). Playbook F is therefore almost ineffective until
  is backed up more often or a back-up is created when drift is detected; accepted for 1.53.0.
  Two different contents with the same time are also on the base page
  `ambiguous_order`. Known boundary: an area that is changed in the window and before its end
  was reset while another changed permanently is not visible.
- **Playbook F** gets real facts: proven change, changed areas, risk, time of
  Change and the backup that a restore would use (preferably the latest
  complete archive with the old content). The plan now also lists all the changes
  Areas (`changed_areas`) and says `restore_executable: false`; he will with every change
  rechecked and never runs (contracted tests 14, 18, 19).
- **Unknown remains unknown, with reason:** a truncated comparison, a not
  comparable secret, a configuration that is only available on one side (own
  neutral reason `config_one_sided`), an area without assignment, a failed one
  Comparison, an unloaded index. “No backup in memory” is a known no,
  an unreadable index is unknown, as are entries, none of which are readable
  (`source_error`).
- **Preliminary checks:** the backup facts agree with those of the
  collector from package E. On a strange memory they deviate on purpose
  (duplicate identifier, version of a different router, time out of range,
  none of the entries readable, a memory that responds `None`); one test holds everyone
  Deviation fixed. `service_config_unapplied` always remains unknown
  (`running_config_not_tracked`): the Configuration Manager only knows the saved one
  Configuration, not the running one. This means that a service restart remains blocked.
- **Guideline:** `config_change_24h` is only “yes” if a comparison shows a change in
  Area occupied in the last 24 hours (same window logic), otherwise unknown, never “no”.
- **For the package that wires the adapter:** ten mandatory rules in the documentation (section
  7.2), among others. the same `before` for async reading and synchronous calling (at
  `async_read_stored_diff` now mandatory), `before` = start − 0.001 s with one on
  Milliseconds rounded value, caching per (router, `base_id`, `other_id`) and per
  Change in the version index (about 9 µs per version), and: there is no from this module
  known no, `None` is never a permit.
- **Tests:** `tests/test_heal_config_link_v1530.py` (129 tests), including one random test
  with 8000 curves against the real change times (also “no change seen”: 442 of
  1548 such runs actually had a change), a test that no input
  `diff_proven = false` results in a test with the real core that has **zero router calls**
  proves, and one over a corrupted and a deleted artifact (exactly one
  Storing the index and an event, nothing on the second read). Mutation testing
  green status: 115 mutations (one for each rule changed in the two reviews, too
  the ones that `no_change_seen` turns back to “no”) all fail.

### Self-Healing, package H

The inspection after a repair (`heal_verify.py`): It decides based on measured facts
before and after an action, whether things got better. Pure logic without HA import, without clock and
**without router call**; the engine doesn't call it yet, model and memory are
unchanged. Nothing changes for users, 1.53.0 just remains Observe. Developer documentation:
`docs/self-healing.md`, Section 7.3.

- **Five classes** (those of the model): fixed, partial, not fixed, unknown, new
  Disturbance. **Unknown is never success:** a fact is missing or outdated, that is
  Result “unknown”. **Every measured deterioration wins** (“new fault”, for
  Escalation marked): Administrative channel lost, more clients gone than allowed (30%,
  at least 2), a service or interface down, WAN lost, less
  AP interfaces, more dependent routers disrupted, a new incident, an unplanned one
  Restart the router.
- **“Fixed”** only if Network Intelligence has resolved the incident in a measured manner after launch
  (`quiet` only with log coverage), the effect of the action is seen (when restarting the service
  a new PID; Radio restart, interface off/on and restore are not measurable
  and are therefore never “fixed”) and nothing is worse or unknown.
- **“Fixed by itself”:** without any writing performed (read action, no call,
  rejected) no action will ever be credited; in 1.53.0 this is the only good result.
  A call with an unclear outcome will never be credited.
- **Time on the security clock:** Waiting time 600 s, maximum waiting time 3600 s; Snapshot
  before that, no more than 300 s, after that no more than 180 s old. A jump in the wall clock doesn't change that.
- **Binding:** the result is bound to action, type, parameter and both snapshots;
  a later change will be recognized. There will be no consistent forgery of all fields
  recognized (as documented in the preliminary checks).
- **No names in the result:** only identifiers, codes and counters.
- **Collector** for snapshot from memory only (last poll, Network
  Intelligence); never throws, gives a reason for every unknown.
- Tests: 253 new (contract tests 15, 16, 17, 21, 23; each class; unknown for each
  criterion; every guardian; all time limits; 10,000 random cases against your own oracle;
  zero router calls with the real api and coordinator). Mutation test: 78 relaxations;
  77 fail a test, one is equivalent.
- **For a later package (I/C2):** the model has no fields for assignment, finality,
  Escalation, commitment, the safe times and the snapshot before; the process of the
  Connection is in section 7.3.
- **After reviewing PR #83** (stricter, none of this can produce success):
  - **Age of each fact:** A fact only counts with a known age and a suitable measurement time (before
    in the 300 s before the start, then only after the waiting time); a fresh snapshot
    old data is unknown. Services that the coordinator after a read error from the
    last poll is considered unknown.
  - **An unreadable line makes the whole fact unknown**, it is never skipped.
    Interface names such as `IoT` or `4g` are read.
  - **Holding time:** a solution only counts when it has held for 300 s.
  - **Wall clock jump** between snapshots: the solution age does not count.
  - **Clients:** from a number over 0 to 0 is always worse, under 7 clients it is
    loss of more than 1; same rule per radio interface (new guard).
  - **Early Loss:** is a freshly measured loss of the management path or WAN
    “New fault” immediately, without the 600 s waiting time.
  - A guard that is bad before and after (management path, WAN, dependent routers,
    other incidents), prevented “resolved”; Acknowledged incidents count as open.
  - A writing action without a call result is rejected; derived fields are included
    checked for exact type.
  - `planned_end` returns the target state to `verdict_key` (only `repaired_by_action` will
    RESOLVED), checked against the real transition table.
  - Tests: 424 (previously 253); 32,000 random cases against a separate oracle for each of the eight
    Actions. Mutation testing: the reviewer's eight survivors and one new mutation each
    fail per rule change; two equivalent ones are established in Section 17.
- **After the second review of PR #83** (false alarms; a false alarm never counts as
  Failure, a false success remains impossible, in case of doubt “not to say”):
  - **Clients:** without writing executed, both client guards are only information (never new
    Disturbance, never escalation, they do not prevent “resolved by themselves”). After a letter
    The radio monitor only counts if the total number fell above its tolerance (a change
    from 2.4 to 5 GHz or a renamed AP interface is no loss); one missing
    Interface is then unknown. On 0 it is only worse from 3 clients onwards, 1 or 2 on 0
    is “not to be said”.
  - **Early loss:** counts only after 120 s duration, recorded in memory (a single
    failed poll is unknown), and not in the announced failure of the executed
    Promotion (`est_outage_s` from the catalog + 120 s). New fact `wan_down_s`; the collector
    does not know it yet (unknown), so an early WAN loss is not yet recognized.
  - **Other Incidents and Dependent Routers:** only new or tiered incidents
    and count more malfunctioning routers; Those that have remained the same are retained, those that have disappeared are better.
    A correct repair in addition to an external, open fault is “through action
    fixed”.
  - **Read actions** never count towards the circuit breaker; they end RESOLVED without
    Credit (the only end state without failure) or ESCALATED with Hold. A
    A rejected call to a write action remains a failure.
  - **Storage form:** `VerifySnapshot.to_storable()` / `from_storable()` replaces names
    outside the fixed catalog quantities through a fixed, keyless hash; just this form
    is saved, the restored pair gives the same result.
  - **Late solution:** a solution from the last 300 s before the maximum waiting time extended
    the waiting time once, at most 480 s.
  - Documentation of the connection: Check in every cycle from the end of the call, results before
    Waiting time not final (other than an early loss), safety and wall time out
    same observation; the limit for reading errors of the AP interfaces.
  - **Same form in comparison:** the check compares both snapshots hashed; one
    Saved snapshot before and a freshly created one after can otherwise be read as
    lost service (false alarm, found during storage form test).
  - Tests: 465 (previously 424); the oracle is rewritten from the rules, with the 18
    False positives of the review as fixed cases, and keeps “unknown or out of date” is never
    fixed” and “without writing carried out nothing is a failure of the repair,
    Client changes never escalate.” Mutation testing: 158 mutations, 155 fail; from
    Of the three survivors, one is equivalent, the other two each received a test.
- **After the third review of PR #83:** a WAN failure that memory knows about
  If it is shorter than 120 s, “cannot be said” instead of “new fault” even after the waiting time.
  (no miss, no hold); without known `wan_down_s` it remains as before. Tests: 471
  (previously 465).

### Self-Healing, package J (“Self-Healing Center” tab, read only)

Under Enterprise there is the tab **“Self-Healing”** (after network diagnostics). It only shows
what Self-Healing observes, and has **no button that changes anything**: no release,
Run, cancel, pause, no mode switching. He only makes GET requests to the five
reading routes (`overview`, `actions`, `actions/{id}`, `plans`, `settings`). None
Router call, no new route, no entity, no changed unique_id; changes in the backend
nothing happens. Developer Documentation: `docs/self-healing.md`, Section 13.

- **Above, in any state:** “Just watch - this version never changes anything about you
  Router.”
- **Overview** (numbers per status, last activity, waiting incidents, “Automatic
  Rollback: not available on this platform"), **router and mode** (set and
  applicable mode, locks and fleet pause with reason), **data records** with filter and each
  Record History, Declaration, Candidate with the label “Candidate – Not Executed”, “What
  would block” and counters, **Settings** for display only.
- **True or unknown:** If a value is missing, it says “unknown” with a reason, never 0 or green. The
  Tile “Blocked risky actions” is set to “unknown” because no route has this number
  delivers. A failed retrieval shows an error, “nothing observed yet” shows an error
  own state (only with 0 data records and an empty list), a switched off module
  Box “switched off”.
- **Never a calm state from a broken, incomplete or old answer:** One
  Response without JSON or in incorrect form is an error (“unreadable”); unreadable lines
  are counted, a total number that does not match the lines is called. After one
  If the update fails, the old values are framed with dashed lines and marked as “out of date”.
  marked at their stand. A missing key is called “unknown”, just an explicit one
  `null` “none”; without a plan, the answer is “no plan” instead of “no candidate”. Unknown
  Status and condition codes are there with a number; every mode except Observe has “In.”
  This version still doesn’t execute anything.”
- **Retrieval with cancellation:** one loading process at a time, a new one cancels the old one, leaving the
  Tabs breaks; each request ends after 30 s.
- **Non-administrators** only see the numbers (as the route provides them) as long as the panel
  is open to everyone), otherwise “For administrators only”.
- **German:** all reasons from a table in the frontend; an unknown code becomes raw
  shown. As in the other tabs, routers are called “Router xxxxxx”.
- **Retrieval** when opening and then at most every 60 s, only as long as the page is visible and the
  Tab is open. Narrow view up to 360 px without side scrolling, controls 40 px.
- `_PANEL_VERSION` `20261127-selfhealing1`; the bundle is newly built.
- **Tests:** 84 frontend tests in `src/enterprise/selfhealing/` (logic, client, loading process,
  representation, narrow view, built bundle) on real answers of the routes; `tests/test_sh_panel_fixture_v1530.py`
  generates these answers from the five routes and compares them with `shFixture.json`.
  `tests/test_tm_panel_texts_v1520.py` now holds seven tabs; Self-healing is
  explicitly not a Time Machine jump destination. Among them: every request is GET without body,
  none of the tab's files name a writing method or path, none
  View has a clickable element other than Refresh, Details, Retry and
  the filters, the modules used do not call a network call, and the built bundle has
  no more writing method than `main`; the basic table agrees text for text with `heal_policy.REASON_TEXT_DE`, and everyone
  Blocker, history, hold and pause reason from `heal_engine.py`, `heal_model.py`,
  `heal_store.py` and `heal_policy.py` has a German text.

### Self-Healing, package K2 (buttons and switches: lock and audit)

Owner's decision on Q4: **“Block and Audit”**. The existing buttons and switches,
which restarts, starts or stops a service, reloads or switches the WLAN or the
Restart the router, now observe the self-healing router lock and write each print
an audit entry. Otherwise they work exactly as before: **same router calls in the same
Order**, no additional call, no changed unique_id, no changed name, none
changed availability. The only new thing is the audit entry (even with self-healing switched off,
as soon as the core is running). New: `heal_guard.py`; changed: `button.py`, `switch.py`, the
Translations. Developer documentation: `docs/self-healing.md`, Section 10.3.

- **Affected:** “Reload WiFi” button, “Restart” button, “Restart: <Dienst>” buttons, the
  Switch “Service: <Dienst>” (dnsmasq, dropbear, firewall, network, uhttpd, wpad, as far as possible
  the router) and the WLAN switches per SSID. Not affected: the maintenance switch
  and “Check for updates”; this only reloads the package lists, does not change any service, none
  Configuration and no WLAN, already has its own lock and can run up to 180 s, like that
  He shouldn't exclude self-healing for long.
- **Rejected while a repair is in progress:** an action by the self-healing engine holds the
  If the router is blocked, printing will be rejected with a translated error message (“On this
  Router is currently undergoing a self-healing repair…”); the router is not called. **In
  The engine never runs 1.53.0, so this case does not yet occur during operation.** One
  Repair that has interrupted a HA restart does not lock: printing is running, including that
  Rebooted the router and the audit entry noted `interrupted_repair`.
- **Hold does not block:** a router that points to an administrator after an unclear exit
  waits, remains operable; the audit entry notes the hold.
- **Lock for the duration of the print:** otherwise the print will hold the router lock as long as it is running
  (simultaneous pressures share one) so that self-healing does not start in the middle; she will
  released for every output, even in the event of errors, timeouts and aborts. If it fails
  Release twice, the guard removes his own lock himself.
- **No waiting before calling:** the router is called immediately; the core is only used
  if it is already loaded, and the user for the audit entry will only be searched for afterwards
  (maximum 2 s, without lock).
- **Audit:** an entry `self_healing.manual.action` in the audit of the core with user (from the
  service call), router identifier of the core, action, destination (service name, `wifi` or `system`),
  Result (`ok`, `refused_busy`, `failed`), hold and type of lock. No addresses,
  Hostnames, SSIDs, UCI sections, client names or secrets.
- **Module off:** without ongoing self-healing, no blocking and no rejection, same
  Router calls, same result and same entity as before; the audit entry becomes
  still written when the core is running (that's the only difference). An error in
  Audit never allows a print to fail.
- **For package K:** the audit prefix `self_healing.manual.` (module `self_healing`) is used by
  `heal_guard.py` registered on first entry; the constants are there and are with the
  Match prefix constants in `core_models.py`.
- **Tests:** `tests/test_heal_guard_buttons_v1530.py` (104 tests): the recorded ones
  Router calls of each button and switch are those of main (1.52.3), without `hass`, with Core
  and with core and engine; Rejection for each of the 19 pressures with a proxy holder;
  Hold, shared lock, release on error, timeout and abort; fields of
  entry; module off; broken or slow audit; Source code checking. With the buttons and switches
  of main, 55 of them fail (the remaining 10 check what also applies to main, or the guard
  alone). `tests/test_unique_ids_snapshot_v1494.py` unchanged green.
  Mutation check on green status: 42 relaxations (one rule removed or relaxed,
  such as no rejection, hold blocked, lock never taken or never released, no release
  in case of exception, joining a foreign lock, result always `ok`, open target set,
  User or router ID is missing, unlimited search for the core, audit error leaves the
  Print failure, wrong action or missing context in a button or switch). In
  First run, three survived (joining a foreign lock, deleting the share of one
  other pressure, target outside the crowd); three new tests kill them, in the second run
  all 42 fail.
- **Review of PR #85:** a test fell randomly (it searched “GW” in the whole entry, random
  Identifiers sometimes contain this; previously 2 out of 200 runs red, now 200 out of 200 green). One
  interrupted repair blocked all printing after a restart; before the call was up to
  Waited 2 × 2 s and loading of the core could be aborted; a failed release
  left the lock until restart; an error in the guard after the lock was taken gave it
  not back. Everything fixed, depending on test: 39 new tests (two old ones replaced), 22 changed;
  with the guard before the review, 33 of them fail (11 because of the fixed bugs, 22 just because of the new ones
  Field `interrupted_repair`). The reviewer's recording (420 pressures in six environments and
  five router behavior) is on main and the same here. Green mutation check:
  82 mutations (the 42 adapted, the reviewer's nine survivors re-expressed, his
  remaining and one new rule each), all fail.
- **Review 2 of PR #85:** the audit entry of a print is now in the security ring of the
  Core (`security_relevant`). In the general ring the Observe entries would have Self-Healing
  (Package K1) can displace it, first the entry of who pressed “restart”. The brand
  only selects the ring: the Security Center and the other modules do not evaluate it, one print
  produces no findings, no alarm and no notification. A rejection (“repair
  running") reaches the user immediately; previously it waited up to 2 s for the user search.
  Two new tests (full ring with 5000 entries; rejection under 50 ms), one modified.

### Self-Healing, package K1

Self-healing becomes visible and comprehensible, further **only observe**: no router call
Plus, no button, no switch, no service, no release, no execution. The module is
after the update on (switch `self_healing_enabled`, default on), every router in mode
Observe. Developer documentation: `docs/self-healing.md`, sections 11.1, 11.2 and 12.

- **New entities, read only** (`heal_entities.py`), only as long as the module is on:
  - once per HA instance, without device: “Self-Healing mode (all routers)”
    (`observe`/`approval`/`auto_heal`/`mixed`), “Active Repair Operations”,
    “Open Release Repairs”, “Successful Repairs, 30 Days”,
    “Failed repairs, 30 days”, “Last repair result” (each with the
    Addition “(all routers)”) and the binary sensor “Auto-Heal active (at least one router)”;
  - per router on the device, as diagnosis: “Self-Healing mode”.
  - unique_ids: `openwrt_router_fleet_self_healing_mode`,
    `openwrt_router_fleet_remediation_active`, `…_remediation_pending`,
    `…_remediation_succeeded_30d`, `…_remediation_failed_30d`, `…_remediation_last_result`,
    `openwrt_router_fleet_auto_heal_enabled` and `<entry_id>_self_healing_mode`. None
    existing unique_id changes.
  - The values ​​only come from the engine's memory; unknown remains unknown (e.g
    30 day counter when memory may have displaced a record in the window).
  - If you turn off the module, the entities are removed from the entity register; with
    none arises from the module.
  - The entities write their state after every state change as soon as router
    is added or one is discharged, and at each cycle (300 s); so the mode is the same
    known after the start.
- **One bus event** `openwrt_router_remediation_event` per state change with `state`
  `proposed`, `approval_required`, `started`, `succeeded`, `failed`, `rollback_started`,
  `rollback_failed`, `manual_recovery_required` or `escalated` (comes in 1.53.0 only
  `proposed`). User data only identifiers, codes, states, risk class, router identifier of the
  Core and `device_id`, never addresses, names, secrets or configuration; `incident_type`
  only if Network Intelligence knows the type, otherwise `unknown_type`. 30 at most
  events in 60 s; only from HA itself, never an event from outside.
- **Audit:** an entry in the audit of the core for the change to PROPOSED, for each step
  the release request (mandatory types) and for each end state, type
  `self_healing.action_<zustand>`, prefix `self_healing.`. DETECTED, ANALYZED and PREFLIGHT
  are only available in the data set's own history (Time Machine and routes read it there). A
  Incident in Observe therefore costs **a maximum of two entries** (proposal and end). No entry
  per cycle and none for a decision without change. **Each audit entry created
  also an event `openwrt_router_core_event` and a line in the logbook** (that's how it does it
  Core for each module). From release, the types are Mandatory, Execution and Rollback
  safety relevant. Without Core, up to 100 entries wait and will be added later
  `delayed` written. Module name `self_healing`; the narrower prefix `self_healing.manual.`
  (existing buttons and switches) belongs to package K2, both exist side by side.
- **Audit log larger:** Self-Healing is the seventh module in the general ring. So that everyone
  retains its guaranteed share (100 per module, core 400), the ring now holds **1100
  instead of 1000 entries** (`AUDIT_MAX_EVENTS`, `AUDIT_SHARED_MODULES` = 7). No share will
  smaller; the safety ring remains unchanged.
- **Time Machine:** the entries appear over the existing source “Audit” with their
  real time (only for administrators), also `self_healing.manual.action` from package K2;
  no own source, no made-up times.
- **Security Veto:** open detections of the Security Center (open or confirmed, any
  Severity, on the router or for the entire fleet) is a fact of the engine and is called **Not
  Safe**. If the security center is down or not ready, the fact is considered unknown; that
  blocks all writing. A factual source cannot overwrite the fact. Decided for
  1.54.0: then only detections lock Severity `warning`.
- **Known Limits:** the displaced records counter is not saved after a
  The 30-day counters may therefore be too small after a restart. The manual entries of package K2
  (`self_healing.manual.action`) share the share of the module `self_healing` in
  general ring; K2 therefore writes it as safety-relevant (safety ring), a test holds
  about K2's real path determines that 5000 real entries from K1 do not displace them. From 1.54.0
  also writes K1 security-relevant (execution, rollback); decided: get the pressures
  in 1.54.0 a separate module name in the audit.
- **Tests:** `tests/test_heal_events_audit_v1530.py` (103), `tests/test_heal_entities_v1530.py`
  (40), two new tests in the unique_id snapshot (8 new identifiers, the 130 existing
  unchanged); A test with `full_router_kit` shows **zero additional router calls** in
  two polls with the module on versus off. Eight existing tests in
  `tests/test_heal_x_engine_v1530.py` get a quiet security center because their
  Fact source “0 detections” no longer applies; also the example answers of the tab from package J
  (`tests/test_sh_panel_fixture_v1530.py`, the candidate remains “clearance required”;
  `shFixture.json` newly created: in 4 plans of the sample answers (`plans`, `plan_open`,
  `plan_closed`, `held_plan`) moves `open_security_findings` from the unknown to the
  known facts; it was already known in `plan_candidate`). Six tests of the audit log
  (`tests/test_core_audit.py`, `tests/test_core_audit_general_quota.py`) are now counting
  1100 entries and seven modules. Green mutation check: 92 mutations to journal, entities, engine, the two platforms, the shares of the audit log and the time machine allocation; 13 survived in the first run, a test was added for 12 (signal per pass, rejected incident identifier, an unknown router in fleet mode, release is not considered open, unreadable counters, loading engine, reloading the host without an engine, immediate journal at start, added routers, stop and clock, explicit time machine assignment); now fail 91. One remains because it doesn't change anything: the model rejects a record whose last history entry is not its state.

### Self-Healing, “Self-Healing Center” tab: Rework (second review of PR #84 and PR #86)

Display only, still reading only (GET only, no new button). No crash fixed but
Places where a broken, incomplete or old answer looked calm or complete.

- **Numbers by state:** A number in `counts.by_state` that is not an integer starting from 0 (approximately
  `"3"` as text), was silently omitted; `{"proposed": "3", "resolved": 0}` read as “in
  “No data record in any state”. Now it says “n number(s) unreadable due to condition”, “(all
  others: 0)" only if all 17 states were read, otherwise "(unknown: ...)" with the
  States without a readable number.
- **Another record error:** After a 404 on record A, record B showed “This
  The data record no longer exists,” until B’s answer came. Data set and plan errors
  now remember which data set they belong to (like the plan itself).
- **Turned off and deprecated:** Failed after a "turned off" response
  (`module_disabled`) an update (after about 30 s with no response), the box was set
  “Self-healing is switched off.” without “Outdated” and the error message twice. Now it is
  Box marked as outdated (with status and “Try again”), the reason is stated once.
- **Missing key is “unknown”:** If `cause`/`cause_code` is missing, it says “unknown” instead
  “no cause reported”; missing `blockers`, “unknown – not in the response” instead of “The server
  Don't say anything, it's a block.” “None” only if `null` is explicit or the list is empty;
  unreadable blockers are counted.
- **Counters and router lines:** Negative numbers (`counts.open`, `counts.total`, the rest
  Counters of the overview, open data records per router, `total` of the list) are considered unreadable
  (“unknown”). If `routers_held` is missing, it says “blocked: unknown”. Router lines without
  valid identifiers are counted (“n router line(s) not readable”) instead of silently disappearing.
- **Security Center without response (Review PR #86):** The policy is missing the information
  `open_security_findings` (Security Center off, not ready or detections unreadable),
  It just said “Missing information: open security detections” under “Too little evidence” and
  “Risk 3 will never be released”. Now a line says that there is no response from the Security Center
  is present (without claiming that it is over) that the candidate cannot therefore be evaluated
  and that a new network diagnosis doesn't change anything. The proposal `next_step`
  (`diag.refresh`) the tab still does not display.
- **Checking the controls:** A code test finds every DOM event handler in the tab
  and fails if it is not located on a button, a filter chip or the router selection
  (checking the rendered page does not see a handler at `span`, `li` or `div`).
- Comparison with the packages H, K2 and K1 merged since PR #84: the reading routes
  (`heal_views.py`) are unchanged; `shFixture.json` and
  `tests/test_sh_panel_fixture_v1530.py` match each other.
- `_PANEL_VERSION` `20261130-selfhealing2`; the bundle is newly built. The in
  `shBundle.test.mjs` recorded method numbers (GET 31, POST 12, PUT/DELETE/PATCH 0).
  unchanged.
- **Tests:** 11 new frontend tests (total 544), two existing render tests give their
  Error state now includes the data record.

### Self-Healing, Package I (Escalation, Circuit Breaker, Fleet Pause)

Self-Healing now knows what would be blocked after an exit, further **only Observe**: none
Router call, no new route, no new entity, no changed unique_id, no new
Storage format, nothing is executed or saved.

- **New pure module `heal_escalation.py`:** which is the end of a data record for
  Loop protection counts (only write actions that have been carried out; false alarm, read ones
  Action, rejection, cancellation never count), circuit breaker per key (open, half open after
  confirmation from an administrator, closed), cooldown time, attempts in 24 hours,
  Fleet pause and what awaits an administrator. Derived from data sets and
  saved loop protection; the stricter applies. A circuit breaker opens after one
  Interruption, an unknown output and after ROLLED_BACK, even if the output never
  was booked; it never closes by time, only by an administrator.
- **Engine:** Decider context and effective mode take the stricter ones
  Circuit breaker and the stricter fleet break. The route `plans` calls `breaker_open`,
  `cooling_down`, `max_attempts` or `fleet_paused` as the blocking reason and explains it in the field
  `loop` of each plan (besides `explanation`, which remains `null` as before if there is no
  explanation); If the status is unreadable, `history_unknown` (counter
  `escalation_failed`). There is no missing or impossible end time (after “now”)
  Time remaining and is considered to be solvable only by the administrator (`end_unknown`).
- **Overview:** for administrators of the block `escalation` (meters, fleet, routers,
  Playbooks, keys, entries). The example of the tab (`shFixture.json`) is newly created;
  the bundle is unchanged.
- **Known Limit:** a circuit breaker that only shows the records open ends when
  its data record is displaced or disappears after 90 days; in 1.53.0 display only and only
  possible after a downgrade. The package that executes therefore stores it in the same
  Step like the final state.
- **Tests:** `tests/test_heal_escalation_v1530.py` (99 tests, random runs against a
  Reference model, mutation check 40 of 42, two equivalent). Documentation: Section 10.4 in
  `docs/self-healing.md`.

### Self-Healing, package L2 (overall check before 1.53.0)

No new router call, no new entity, no changed unique_id, bundle and
`_PANEL_VERSION` unchanged.

- **Test:** new render test in the tab (`shRender.test.mjs`, “P3-b: a plan error of record A is
  never shown under record B whose details are there"): The plan of record A is
  failed, B's details are there, his plan is not yet - B shows "Plan is loading",
  never As error. The test fails if the data record check (`planErrorFor`)
  is removed; the previous test opened B while its details were still loading and saw the
  Plan part not at all. A total of 545 frontend tests.
- **Documentation:** Package table and header of `docs/self-healing.md` to the status of 1.53.0 (each
  package “built” with PR number); the block `escalation` in the tab as an open point for 1.54.0; a
  Slipped sentence to the tab back in its place. TODO.md with a section on self-healing.

## [1.52.3] - 2026-11-27

WiFi RF: The radio history (history charts of the radios and the radio data of the Time Machine)
will be saved continuously again and will never be emptied again due to its size. The error was there
any version since 1.48.0; on a real instance the whole process was according to one
Shut down away. No additional router call, no new entity, no changed one
unique_id, panel unchanged (`_PANEL_VERSION` remains). save file
`openwrt_router.wifi_rf` continued version 1; only the counter `trimmed` is added.

### Fixed

- **Since 1.48.0, the radio history has only been written during shutdown and could be done so
  be completely reset.** Three errors occurred together:
  1. Each query of each router pushed the delayed write (5 minutes) back again.
     As long as Home Assistant was running, no writing was ever done, only when shutting down
     when unloading the last entry. A crash or power outage lost everything since then
     last clean shutdown.
  2. If the history was over the limit of 2 MB, it was not shortened, but not
     written. However, the limit is reached as planned: per radio with all seven rows
     about 224 KB, from about ten radios over 2 MB after about a week (13 radios about 2.9 MB).
  3. Instead of the new history, the last good one should be written. A course that...
     Start was read from the file, but did not count as the “last good one”, and because of 1. there was
     it never gets a good write-up before shutting down. That's why it was written
     `{"radios": {}}`: All hourly and daily buckets on all radios were gone. The diagnosis
     then showed `radios: 0`, `last_save_bytes: null` and `save_over_size: 1`.

  **The history before such a reset is lost and cannot be restored
  restore:** The Time Machine charts and radio data (“State”,
  “Comparison”) show “unknown” for this time. There is only one fuse `.bak`
  unreadable file, not with this error.

  Now:
  - **Write during operation:** A delayed write is only armed when
    none outstanding (as in Network Intelligence, Client Stability, Time Machine, Traffic and
    audit). As long as something changes, we write at most every 15 minutes (previously
    set: 5 minutes; now longer because every write rewrites the whole file);
    a crash loses at most that much. When shutting down and discharging the last one
    Entry is written immediately as before.
  - **Short instead of refusing:** If the course is above the limit, the oldest ones are dropped
    Hour buckets of all radios according to time (not radio by radio), then only the oldest
    Daily buckets until the file is 5% below the limit. The newest bucket of each series
    always remains. The memory is also shortened, so the file and diagrams match.
    Counted in `drops.trimmed`; one warning per run, then debug.
  - **Never empty due to size:** The file as read at startup counts as
    last good stand. If the shortening does not go below the limit (only possible if every
    row only has its newest bucket left), the last good stand remains; there is none,
    the course is written above the border, never an empty one. A router that uses WiFi RF
    has forgotten, doesn't come back with the last good situation.
  - **Limit 8 MB instead of 2 MB:** This fits the full 8 days of hourly history and 32 days
    Daily course for 13 radios (about 2.9 MB) and also for 32 radios, the maximum (about
    7.2MB). Shortening is just the safety net. With the old border, after that
    Shorten 13 radios for about 4.8 days and 32 radios for about 1.1 days.
  - **No longer in the event loop:** The structure, size measurement and JSON of the payload ran in
    Event loop (13 radios about 14 ms, 32 radios about 34 ms per write). Now do that
    the Home Assistant executor (`serialize_in_event_loop=False`); remains in the event loop
    only shortening in memory when shortening occurs (less than 3 ms with 13 radios and 2 MB limit).

### Changed

- `WIFI_RF_MAX_STORE_BYTES` 2,000,000 → 8,000,000; new `WIFI_RF_TRIM_HEADROOM` (0.05);
  `WIFI_RF_SAVE_DELAY_SECONDS` 300 → 900.
- Diagnosis, block `wifi_rf` → `store`: `max_bytes` (the limit), `last_save_bytes` (will
  now also filled during operation) and the new counter `drops.trimmed` (shortened
  buckets). `drops.save_over_size` only counts writes that are above the
  border lay.
- The file is additive: 1.52.2 reads a file from 1.52.3 (the unknown counter `trimmed`
  is ignored), 1.52.3 reads a file from 1.52.2 unchanged.

### Tests

- `tests/test_rf_store_over_size_v1523.py` (20 tests): one delayed write per round;
  with the real `Store` from Home Assistant a letter while being polled every 0.05 s
  (delay shortened to 0.3 s), and the last write at shutdown
  (`EVENT_HOMEASSISTANT_FINAL_WRITE`) after loading a good file; Shorten under the
  Limit, latest buckets of each radio remain, counter, warning once, loading without
  `load_invalid`; Abbreviate the time across all radios; hours before days; first letter
  never empty above the limit without and with the file loaded; course that cannot be shortened retains the
  loaded file, without a forgotten router; 13 and 32 radios in steady state
  below a low limit; the 8 MB holds 32 radios with full buckets without shortening;
  Files from 1.52.2 and 1.52.3 in both directions; shortened hours read in the charts
  as a gap and in `window_at` (Time Machine) as `unknown`; Diagnosis. The tests set theirs
  own limit and do not depend on the value of the constant (except for the test of capacity).
- `tests/test_rf_store.py`: `test_payload_over_the_byte_limit_keeps_the_last_good_one` is called
  now `…_is_trimmed_not_refused` and checks the shortening.
- Each of the three fixes withdrawn once: without the ban against a second delayed one
  Writing fails 2 tests, without truncation 11, without “loaded file counts as last
  good standing” 1 test.

### Known limits

- **Downgrade to 1.52.2 or older:** From 1.52.3 the file can be larger than 2 MB. One
  older version reads it, but writes it blank the next time it shuts down (the error
  above). If you go back, you lose the radio history.
- The entire file is written every time: with 13 radios about 2.9 MB per write, at most
  every 15 minutes (up to about 0.28 GB per day), with 32 radios up to about 0.7 GB per day.
- The last good status remains in memory (13 radios about 3 MB, 32 radios about 8 MB), like
  already after every good write since 1.48.0.
- The sizes come from a simulation with all seven rows and samples every 60 s;
  longer numbers in real values ​​make the file slightly larger.
- Not tested in a real HA instance (see PR).

## [1.52.2] - 2026-11-27

Network Time Machine, “Time Travel” tab: three display errors in “Comparison” and “State”
fixed (all three were already in 1.52.0). Principle unchanged: “true or unknown”. This
Backend only changes additively (two new fields, no field is omitted, no meaning changes);
no additional router call, no new entity, no changed unique_id, memory
unchanged (version 1.2). Developer documentation: `docs/time-machine.md`, sections 20.2, 21, 24,
25.2 and 25.3.

### Fixed

- **“Comparison” no longer shows known values as “unknown”.** Was a page of one
  Characteristic unknown, the known side was previously also listed as “unknown”: A known one
  Uplink “no upstream router” became “unknown” and was the radio to one of the
  Times unknown, there was a line “Radio: unknown | unknown”. Both contributed to this
  Cells have the same reason, often that of the other side or none. Found after updating from
  1.51.0: “From” in the time of 1.51.0 (no router tracked yet), “To” now; “condition”
  showed the values for the same point in time, the “After” column did not. Now every cell is
  the value of their side, in the same words as “state” (the block `after` from `/compare`
  is the same answer as `/state`), and each unknown cell states the reason of its own
  Page. Radio: one line per radio on the known side (the other side is “unknown”.
  reason); Unchanged Funks are behind “Show Unchanged”. A line with a
  unknown page never counts as a change, and the number in "No known change; n
  Characteristics are unknown at any of the points in time.” is exactly the number of these lines (a radio
  is a feature; In the case above, more than before, where an entire radio block is one line
  was). Every unknown radio cell also gives a reason: “not at this time
  seen” if the full list of this page doesn’t have the funk, and the sentence too
  `not_observed` if the list is incomplete and empty. “Achievable”: they both say
  known cells Miscellaneous (“unreachable (LAN)” and “unreachable”) is the
  Line a change and is counted, never “unchanged”.
- **An emptied field no longer shows the old result.** Was “From”, “To” or the
  Time emptied of “condition” after an answer, the old result remained as
  it belongs to the fields. Now there is an immediate message (“Select “From” and “To”).” or
  “Select a time.”), after the input pause the result is deleted and a
  Answer that was still in transit will be discarded. A time that is because of the
  There is no time change, continues to show their mistake on the field; it disappears there too
  old result. Loading on opening, 400ms pause when typing and loading a hidden page
  remain visible as in 1.52.1.
- **A deactivated router is called “deactivated”.** A router whose integration entry in
  Home Assistant is deactivated, appeared in “Status” with four lines “unknown · none yet
  Value observed” and in “comparison” always as “routers with a difference”. Now: In “Condition”
  a line “disabled · turned off in Home Assistant, nothing at this point
  known”. In “Comparison” there is a deactivated router, of which there is nothing at both times
  is known, not among the differences and does not count in “n characteristics…unknown”;
  underneath it says "1 router is deactivated and not listed; at both times is from
  “Nothing known to him.” If it was still switched on at one of the times, its history is as follows
  otherwise there, with the badge “currently disabled”. “disabled” only replaces the values if
  any unknown value has the reason `not_observed` (what a disabled entry
  leaves); for any other reason (e.g. recording suppressed, not observed, watch
  jumped back) the values are there with their real reasons, with “currently deactivated”,
  and the router is listed in the comparison. Nothing else is different, she says
  Summary no longer “Nothing has changed between these points in time.” about
  Routers that nothing is known about, but “Nothing is known about 2 disabled routers;
  Nothing else has changed between these points in time.” (with events in between:
  “… otherwise the conditions are the same at both points in time, and there were in between
  events.”).
- **Documentation:** `docs/time-machine.md` (sections 20.3 and 24) said the time before memory 1.2
  be `not_recorded`. In fact, the time recorded by 1.51.0 is known globally, and
  every router there is `not_observed` (except what gives a recorded mark, like a
  ongoing failure); so it checks `test_a_real_1510_file_loads_unchanged_and_saves_as_12`.

### Changed

- `/state` and the blocks `before`/`after` of `/compare`: the new field `entry` for each router
  (`"enabled"`, `"disabled"` or null without integration entry), the status of the entry at
  Queries (read from `disabled_by`), not the one at the time.
- `/compare`, `changes.routers[]`: `reachable`, `role` and `uplink` carry additional weight
  `from_reason` and `to_reason` (reason per page, zero for a known page).
- Both fields are additive: A panel from 1.52.1 shows the new answer as before (with the
  old errors). The new panel also fixes the cells when there is a response from a server
  1.52.1, because it already contains the blocks `before`/`after`; without `entry` it just doesn't show
  “deactivated”, and without `from_reason`/`to_reason` a cell without a block gives the reason
  your side as before. `_PANEL_VERSION` `20261127-timemachine11`.

### Tests

- Python: `tests/test_tm_compare_display_v1522.py` (update from a real 1.51.0 file,
  Polls, with and without HA restart: the block `after` from `/compare` is `/state` to the same
  point in time, all routers and values; one disabled entry among three; a later one
  disabled router keeps its history; writes `tmFixtureCompare.json`),
  `tests/test_tm_panel_texts_v1520.py` (text per `entry`), `tmFixtureState.json` newly created
  (only the two additive fields were added).
- Panel: `tmState.test.mjs` and `tmRender.test.mjs` (before unknown / known after and
  vice versa, reason only in the unknown cell, summary counts the rows of the
  tables; `clear` of both reducers and a late response afterwards; emptied “From” and “To”
  after an answer; deactivated router in “state” and “comparison”, answer without that
  field). The test from 1.52.1, which stated that an emptied field retains the old result,
  now check the opposite.
- After the review: Summary with disabled routers not listed; “deactivated”
  only for `not_observed`, otherwise map and table with the real reasons; “Achievable” with
  “(LAN)” on one side; reasons for unknown radio cells; a cell without a block
  `from_reason`/`to_reason`. What a store does (empty or ask) is decided by the pure ones
  Functions `stateLoadStep`/`compareLoadStep` (tested); that both containers have their action
  Send immediately and without conditions, a test sticks to the source code (without DOM).

### Known limits

- `entry` is the status when querying: A router that is disabled today carries in everyone
  past time “currently disabled”; Time Machine knows when it was deactivated
  not (the history ends there as “no value observed yet”).
- A router whose entry has been deleted has `entry: null` and appears as before.
- A router with a known but empty radio list receives a line “Radio:
  unknown” like the card in “condition” (“no radio data”).
- `_radio_diff` carries no reasons per page; without a block, a radio cell gives the reason
  Server for the entire line or that of your page.
- Not tested in a real HA instance (see PR).

## [1.52.1] - 2026-11-26

Network Time Machine: two gaps closed after a **clock bounce**, plus
relatives who found the audit and reviews of the PR. Principle unchanged: “true or
unknown”, never a false known value. **Nothing will be deleted due to a clock jump**
and no copy `.bak` written (decision after the second review of the PR, see below). No effect if Time Machine is switched off
(the file is neither read nor written), no additional router call, no new one
Entity, no changed unique_id. Developer documentation: `docs/time-machine.md`, Section 20.3
(“Clock jump back”), 24 and 25.2.

### Fixed

- **A jump back by more than 14 days survives a restart.** Previously, the waiting time
  after the jump at startup only read from the brand `clock_shift`, and this brand was
  Deleted 14 days after the jump. A restart afterwards forgot the waiting time and the brands
  of the first run (dated later, kept longer) came back as known values,
  e.g. B. a channel that the router never had during this time. Now the brand stays as long as
  how the double occupied time she mentions is in the 14 days.
- **One jump forward ends a waiting time.** Starts HA e.g. E.g. go back 400 days with a clock
  and NTP corrects it a minute later, the line lived back only that minute: The
  The time used twice ends at the time shortly before the jump (parameter `wait_s`).
  mark), and the course before the stop is known again (as in 1.52.0; the first status
  this PR hid it for 14 days) as long as it is not in the section to which time goes back
  fell (see “Known Limits”). If NTP sets the clock while HA is off, the same applies
  at the next start (the line back wrote nothing after its last save), and the
  HA gap starts at stop instead of wrong time. The double time never ends
  in the middle of a section of the line in front of it: every brand recreates its reconstruction
  its base according to time, also that of the line back (found by the oracle; without this
  Usually the course showed a channel that only the line saw back). Is the clock according to that?
  Fast forward to the old days, and by then the rest will be doubled again.
- **Nothing will be deleted because of a clock jump.** An earlier version of this PR was deleted after
  Waiting a day, which was "explained" by a recorded jump (the clock went forward and was
  deferred), after a copy `.bak`. The second review found three cases in which the
  real, correctly dated history (a harmless jump from ten minutes ago
  a start far back; the same in one run; a device without a watch battery that works twice
  400 days back starts). A jump forward and a jump back of the same size look the same,
  whether the line between them stood in front or the lines before and after stood back; no
  Rule can make a difference. That's why this deletion no longer exists: no `.bak`, no
  Deleting markers, sections, coverage or checkpoints due to a clock jump. The
  Waiting time runs until the old time, without an upper limit (or until a jump before it
  ended, or until “Clear history”). After waiting for a day (`CLOCK_WAIT_LONG_S` = 86 400 s,
  counted from the jump, clock jumps do not count as waiting time, even over restarts)
  there is information in the log (only numbers) and the diagnostic counter `clock_waits_long` increases,
  once per waiting time and run; otherwise this value has no effect.
- **A double-occupied time in which a line can have written before will only be shortened,
  if the jump before exactly cancels the jump back.** If the clock went forward (recorded), then
  back, the values of the line before may be incorrectly dated; twice the time remains
  then unknown. Exception: The jump forward advances as far as the jump back went back
  (accurate to 300 s; after a jump back at the start, even more, around the time that HA was off).
  Then the clock continues to run on the line before the jump back and the line in between
  was the wrong one: double time ends at the jump ahead, and the course before that is known
  (the cases of the second review). At startup after NTP the clock with HA turned off
  it is not visible; there it remains unknown (see “Known Boundaries”).
- **“Delete history” ends an ongoing waiting time.** “Delete client histories only” allows
  they stand.
- **A jump back shortly before the stop is recognized at start** (already existed in 1.52.0):
  If the clock jumped back and HA stopped, before a poll or tick saw it, the file was ahead
  dated their own brands, and the double time showed the values of the first run.
  If the latest in the infrastructure is more than 300 s after `saved_at`, the start writes now
  a `clock_shift` mark (`lead_s` 600) and waits as with every return; the double
  Time extends to the latest mark of each quota.
- **Sections and open intervals end at clock jump** (found by oracle): On
  Section about a jump in front claimed the skipped time and played brands one
  other line; After a setback in operations, the new line closed an open gap
  the old one at an earlier time, and a failing router was considered “reachable”.
  Now both end at the last test before the jump.
- **The fleet tracker will no longer start to fail when the time is doubled
  adopted**: The tracker can keep a start from the first run. He took over
  Failure then an open gap, it started at this point, and the router applied between
  gap and at this point in time as “achievable”. Is the beginning after “now” or in the
  double time of a `clock_shift` mark (the whole one), the failure starts at the gap,
  which he takes over, otherwise now.
- **Panel, tab “Time Travel”: “State” and “Comparison” load when opened.** Previously it was under
  In the pre-assigned fields (now; the last 24 hours) only “A point in time
  choose.” or “Select “From” and “To.”: The first loading was the 400 ms pause after a
  input, and by then the view showed the hint; on a hidden when opened
  Page it stayed that way. Now opening loads immediately (an input continues after 400 ms, one
  hidden page as soon as it is visible), the first answer is preceded by “… loading…”,
  and the message only appears if a field is actually empty. No backend or
  API change; `_PANEL_VERSION` `20261127-timemachine10`.

### Changed

- Memory remains version 1.2 (`minor_version` 2), no new key; only that is new
  Mark parameter `wait_s` on a `clock_shift` mark. A file from 1.52.0 or 1.51.0
  loads without loss (tests with files written the unchanged code of these versions
  has). Time Machine will only continue to write a copy of `.bak` if its file is unreadable
  is (as before).
- Back to 1.52.0 or 1.51.0 (checked with their code and the real HA store): The file
  loads without errors and without a dropped mark; both accept any subversion of version 1
  and keep the unknown parameter. You don't know `wait_s` and you wait until again
  old wall clock time, so don't record anything until then; There are no wrong values,
  because the marks on a line are in double time.
  1.51.0 omits the keys from 1.2 when saving itself (as with 1.52.0).

### Known limits

- **Nothing will be deleted due to a clock jump, but the wait can take a long time.** As of
  the clock **back** and is not advanced (start without RTC and without NTP), nothing happens
  recorded until the clock reaches the old time: no upper limit, at worst like this
  long as the clock stood back. A leap forward in this time (even a small one).
  clock doesn't bring it back to the old time) doesn't end the wait, it just shortens it by his
  size. With a clock 400 days back and no NTP, that's 400 days until “History
  delete” it ends.
- If the clock was **ahead** and was reset: Nothing will be recorded as long as
  the clock was ahead (at one minute 400 days ahead so 400 days) and this time reads
  “unknown (clock jump)”. What the line recorded before remains in the file, reads
  but also “unknown (clock jump)” as long as the return mark remains (as long as
  their double time is in the 14 days); Afterwards it is no longer stored. The
  History before the jump remains known. **Deliberate, documented exception to the principle
  “true or unknown”** (`_undoes`), in two ways: (1) The clock then turns exactly
  the same range presented again (an incorrect time source twice). (2) Was the clock
  reset while HA was off (the start found the return), counts in the rest
  Waiting time for every major jump before the same, e.g. B. a host that was suspended longer than that
  remaining waiting time. In both cases, the clock with which it then runs is considered correct, and
  the values that the former line recorded before read as known, at a date,
  that is too late by the old lead time. They are real measurements with fake dates; 1.52.0
  showed “unknown” there. Nothing is deleted.
- NTP sets the clock while HA is off and there is a recorded jump in the
  double time (e.g. ten minutes ahead, two days before a start 400 days behind), remains
  the whole double time is unknown as long as it lies within the 14 days: in the example the whole
  History before the stop. Nothing is deleted; NTP sets the clock during operation, it is known.
- **Radio permanently off** (second review, P2-2): As long as a radio is missing or off, you get
  a section does not have a new base, so it can be many days long. If a corrected one occurs
  Jumping back to such a section, the time until the end remains unknown, i.e. until the
  entire span of the return, for all storage. Otherwise it's usually up to one
  Day (in the last section before the stop to the stop). Open, see `TODO.md`.
- A jump whose mark is older than 14 days no longer protects twice the time
  before shortening.
- Entries of other modules (audit log, configuration backups) included in the first
  Timeline dates continue to appear in the timeline list.
- If the clock is more than 14 days old, the normal storage is deleted (it counts on the
  Wall clock) at the next measure the real history before (as before 1.52.1; no deletion
  because of the jump itself).
- A 1.52.0 file in which the clock has already reached the time of the first run,
  is not repaired (the two runs can no longer be separated).
- The remaining limits of 1.52.0 continue to apply; open oracle findings in `TODO.md`.

## [1.52.0] - 2026-11-26

Network Time Machine, phases D to F: The “Time Travel” tab shows the **state of the network
one point in time**, **compares two points in time**, **exports** the marks of a window
(administrators only) and **jumps into the tab** that shows an entry. Furthermore, the
entire Time Machine **off by default**; switched off no effect and **none
additional router call** (test compares the call list of two polls with everything on and
everything). Everything comes from your own history and from reading functions of existing modules;
What is inferred is marked as “derived”, what is uncertain is expressly called “unknown”.
with reason, never advised. **If you have Time Machine turned on, you will get one with the update
extended file** `.storage/openwrt_router.time_machine` (Storage 1.2: `minor_version`
1 → 2, only the keys `seen`, `clients_cov`, `lost` and, if necessary, `lost_routers` come
added, written the next time you save); a 1.51.0 file loads unchanged. Back on
1.51.0 (confirmed by review): The file loads the additional keys without loss
remain until 1.51.0 saves itself. Condition and comparison are about it
**only known for times after the update, before “not recorded”**. When switched off
Time Machine will neither read nor write the file. Developer documentation:
`docs/time-machine.md`, sections 20 to 25. Panel version `20261126-timemachine9`.

### Added

- **Route `GET …/timemachine/state?at=…`** (state at the time): accessible per router,
  Role, uplink, channel and width per radio, plus ongoing failures and gaps, open ones
  NI incidents, hourly values of traffic (WAN) and WiFi RF (per band), for administrators the
  latest retained configuration version and (if client histories are turned on) the
  Clients per access point with cursor. Reconstructed carries `derived: true`, Uncertain is
  unknown with a solid reason (random oracle test).
- **Route `GET …/timemachine/compare?t1=…&t2=…`**: only the differences per router, brand
  in between per group, incidents opened and resolved, versions in between; at most
  14 days apart.
- **Route `GET …/timemachine/export`** (administrators only): Mark a window as
  JSON file, without names and without client brands, maximum 5000 per page with cursor; everyone
  Export is in the audit (`time_machine.exported`), without audit no export (503).
- **One client via modules**: Audit entries from Security Center, Traffic and WiFi RF are created
  assigned to the TM client via the respective process-internal function “Pseudonym for MAC”.
  Module, never by comparing the `cli_` values.
- **Jump targets**: documented figure `ref.module`/`ref.type` (+ `kind`) → Tab and
  Object (`tm_sources.JUMP_TARGETS`); Test that each combination created has a target or
  expressly has none. `/state` and `/compare` contribute to incidents and versions `target`.
- **Tab “Time Travel”, toggle “Timeline | State | Comparison | Client Sessions”**
  (Client sessions for administrators only). At 360 px, two rows with two 40 px high rows each
  Chips, at 768 and 1280 px a row with 32 px (test). Each view only loads as long as it does
  is visible, retains its state when switching and discards outdated answers.
- **"State" view**: Field for date and time (local time, default now), "Now",
  “−1 h”, “−24 h”, router selection; loads shortly after an entry and with “Now” at most all
  60 s as long as the page is visible. Each router has a card with reachable, role, uplink and
  radio; an unknown value stands as “unknown” with its reason (muted, never green or
  red), “unreachable” in warning color and as a word, inferred with “derived” (tooltip
  explains it). Sections: ongoing outages and gaps, open incidents, traffic and
  Radio utilization of the hour, for administrators configuration versions and connected
  Clients (number per router, “Load more”). If nothing is known about the time, it just says
  a box with the reason (not recorded, outside the 14 days, HA didn't run, not
  observed, repressed). Errors in words in the field (e.g. “The point in time is in the future.
  Please choose an earlier one.”). “Show in Timeline” opens the timeline with a
  own window ±30 min.
- **Comparison view**: “From”/“To”, speed dial (last hour, 24 hours, 7 days),
  router selection; Each router has a table “Features | Before | After” (with a narrow width
  Cards), changed with “changed” (for clients “from 2 to 1 (−1)”), unchanged behind
  “Show what is unchanged”, what is unknown without color and with a reason. A notice tape if to one of the
  Nothing is known about the dates; “Events in between” with numbers per type and jump into the
  Timeline, incidents, for administrators configuration changes; Entries from other modules
  in between as “Plus n entries from other modules.” (with a shortened count “at least n”).
  The sentence “Nothing has changed between these points in time.” only stands if both
  Points in time are known, no feature is unknown, nothing happened in between and all
  other modules have been read and are empty; If a source could not be read, it says “Ob
  “Something happened in between is unknown: a source could not be read.” with her name.
  “Not yet available” states the reason as in the status.
- **Timeline**: fifth window state "Own window" ("Window: November 21st 1:30 p.m. - 2:30 p.m.",
  “×” back to 24 hours, without automatic recharging); a selection field for administrators
  “Client” (sends `client=tmc_…`), clicking on a client abbreviation sets this filter, and
  “Export” with confirmation in the tab (“The export contains the brands of the selected
  Time slot without names and without client histories. It will be noted in the audit log.”),
  Save as a file (blob, no token in a URL), “Export another page” on one
  shortened export, 503 as "Export not possible: The audit log is not available."
- **Jumps “Open in tab →”** of brands, incidents and versions: Security Center (select
  the incident), configuration (selects the router version), WiFi Intelligence,
  Network diagnostics and traffic analytics (open the tab). One button, via keyboard
  attainable; none for entries without a destination, for the time travel itself or for a tab that
  the user does not have. After the jump, the focus is on the target tab.

### Changed

- Time Machine memory version 1.2 (additive: `seen`, `clients_cov`, `lost`, `lost_routers`);
  a 1.51.0 file loads unchanged, the time before is considered unrecorded.
- Review before release (backend, one test of the real writing paths, without the correction
  red; plus the review's random oracle with fixed starting values in the suite):
  - If the clock jumps back by more than 300 s, the time is only doubled
    “unknown” with the new reason `clock_shift`; the time before remains known. Recognized
    the jump will now also be the case with the poll; the mark is `lead_s` (seconds since the
    test before, the limit of twice the time). Until the wall clock overtakes the old time
    the engine doesn't track anything (not even after a restart during this time). A
    Jump ahead makes nothing unknown.
  - Uplink and role change: the uncertainty counts from the first poll that contains the new value
    saw (brand parameter `since`), even over failed polls; one more
    unconfirmed change makes uplink and role “now” unknown (`settling`).
  - “Clear history”, reloading a router and restarting sets ongoing failures
    (also the LAN failure), gaps and missing radios; before showed a still
    failed router then “reachable”.
  - A repressed ongoing failure makes the time until its end unknown (previously
    “reachable”).
  - LAN failure of the entire fleet: the mark does not start when the last router failed
    at the first single failure; each router is only starting from its own first
    failed poll “unreachable”, even with a backdated mark
    1.51.0.
  - “Delete history” no longer forgets a missing radio.
  - After a restart, a router is only successful from its first poll
    “reachable”; a short gap before it is no longer discarded.
  - The radio block only says `ok` when it is complete; on via a restart off
    remaining funk makes him `partial`.
  - Comparison: Marks count in the timeline window (`t1 ≤ ts < t2`); new field
    `changes.other_sources` counts the entries of the other sources in between.
  - Client list remains `partial` (`flapping`) as long as a client is above the daily limit
    can be connected without a session, even over midnight. Was his last capped
    Mark a disconnect (new parameter `gone`, “last disconnected”), `partial` ends with the
    brand; a later disconnection also ends it.
  - Second review: the reviewer's extended random oracle (clock jumps, restarts on
    anywhere, fleet failures, deletion, displacement, missing radios; 14 festivals
    Start values) and a measurement test for the time before a clock jump are an integral part of the suite.
  - An error in reading Traffic or WiFi RF only makes this part `unreadable` and
    the answer `partial` (previously error 500).
  - Export: Client brands are omitted in the query; a page can hold up to 5000
    Brands without client (previously 1675 with 64 routers); the loop gives up every 1000 tokens
    (longest block 4 ms instead of 24 ms).
  - “Remove Router” only makes the history of the routers whose brands named it unknown,
    no longer that of the entire fleet.
- Review before the merge (panel, browser check), each with test:
  - The times with date (ongoing failures in “State”, block “Runs since before
    Time windows”) have the wide time column and become cards from a list width of 920 px;
    previously the year rolled over in the 5em column. A structural test checks each brand with date
    over the cascade and is red with the old rule.
  - Export confirmation: `aria-modal`, description via text, focus on when opened
    “Cancel”, Escape cancels, Tab remains in the dialog, then focus back to
    “Export”. Tab and Shift+Tab also run in circles in the panel's Shadow DOM (the
    focused button is read from the root of the dialog, not from `document`). After exporting "n client entries are not included."
  - Client abbreviation: Tooltip “Name · tmc_…” (without name, only the pseudonym); the client filter
    is at least 24 px high on the phone and has the tab's focus ring.
  - There is only one reason for a failed router's radio; one over one
    Restarting without radio means “Not all radio modules are known: one remained
    a restart.", an unreadable part "Couldn't be read."
  - Under “Now” the field follows the loaded time (previously old time after returning).
  - Time change: A time of the skipped hour is an error in the field (“This
    There is no time due to the time change.”), one of the double hours is considered the
    first, with note.
  - Uplink and role changes show “first seen HH:MM:SS”; the reason `clock_shift`
    has sentence and short text; the parameters `lead_s` and `gone` have texts.
- Second browser check before the merge (panel), each with a test, in Chrome at 360 and 1280 px
  checked:
  - Export without label: The answer has neither labels nor running intervals (time travel is running
    not or is off, nothing in the selected window), the panel no longer saves a file
    and says why, e.g. E.g. "Nothing to export, no file was saved. The
    Time travel isn’t on right now.” or “… In the selected time window there are the selected
    Do not filter exportable brands.” Previously an empty file was saved and
    “Export saved.” reported. An export with brands remains unchanged.
  - Export confirmation: After clicking or tapping on your text, tab and
    Shift+Tab in the dialog and Escape closes it (focus back to “Export”); before
    the focus fell on the page, Shift+Tab left the dialog and Escape didn't work. The
    Dialog takes focus of a click itself (not in tab order); he falls
    but on the page, the same key rule applies as long as the dialog is open.
- Traffic and WiFi RF: new read-only functions `window_at` and `client_ref_for_mac`,
  Security Center: `client_ref_for_mac` (Test: same outputs and states with and without
  call).
- Security Center and configuration read a jump from time travel when starting
  (Registry `openEnterpriseTab`); without a jump they start unchanged (test).
- Long names without spaces break in narrow columns between letters; in the
  Rows (Timeline, Block, Sessions, Clients) have router and client names at most
  two lines with the full name in the tooltip, in cards entirely.
- Errors in a Time Machine route are now only logged with type and file:line, without
  Traceback (whose report could carry data).
- Audit entries of type `security_event` no longer lead to a tab (previously Security).
- Fixed: A `min_severity` filter no longer removes both entries of an event
  (own brand and NI double); Test with a real double rule NI event.

### Known limits

- Condition and comparison only for times after the update (before “not recorded”) and
  maximum 14 days back.
- No WAN state at the time (own history does not hold it); Traffic and
  Radio utilization only as hourly values, as long as the modules maintain them.
- The versions are the latest *retained*, not necessarily the one currently running at the time
  configuration; the number “new versions” in the comparison counts versions, not changed ones
  Settings.
- The export does not contain client histories and does not take the client filter into account.
- After the clock jumps back, time travel does not record anything until the clock returns to the old one
  Time has overtaken (with a jump back of one hour, around an hour “not recorded”).
- After a crash, an uplink or role change that occurred shortly before the last one may be missing
  Saving began; Two radios on the same band can be confused when switching channels
  become. The oracle only finds both for individual starting values; open.
- "Forget Client" lowers past client numbers without marking it.
- Jumps into WiFi Intelligence, Network Diagnostics and Traffic Analytics only open the tab;
  Network Intelligence entries do not lead to any tabs.
- No link from the topology to the time travel (the topology knows the router identifiers
  `rtr_…` not).
- **Not tested on a real instance and not on routers**; all statements come from
  Tests with mocks.
- The tab was checked headless in Firefox at 360, 768 and 1280 px before the merge (test server with recreated answers). The panel does not have its own light design and remains dark even in the light HA theme. Not tested on a real instance.

## [1.51.0] - 2026-11-21

Network Time Machine, phases B and C: Time travel has its own course
HA reboots**, and **client histories behind a dedicated switch** that
is off by default. Furthermore, the entire Time Machine is **off by default**; who
nothing turns on, gets no store write, no listener, no task, none
Router call and no entity (test). Visible changes are still happening: two new promotions
(“Forget client”, “Delete history”; if Time Machine is switched off, they answer with
an error), one more box in the options dialog (“Client History”), and when saving
the options dialog when Time Machine is switched off and when removing a router
the file `.storage/openwrt_router.time_machine` read once (written only if
contains client or router brands; nothing is written without a file). **Who the Time Machine
has already been switched on in 1.50.0, will automatically receive the permanent history with the update
on the hard drive:** File `.storage/openwrt_router.time_machine`, maximum 2.5 MB, 14 days,
without client histories (their switch is off). **No additional router call:** The history is created
only from the coordinator data and the events of existing modules (test compares the
Call list of two polls with everything on and everything off). Fixed codes, numbers,
Router identifiers `rtr_…`, times and, for clients, a pseudonym `tmc_…`; **not**
MAC and IP addresses, host names, SSIDs, Netdev names and free texts are stored.
Limits: 14 days retention, infrastructure quotas 3000 / referrals 2000 / clients
10,000 brands that never displace each other, a maximum of 200 brands per client per day, file
maximum 2.5 MB (full memory measured 1.63 MB). Developer documentation: `docs/time-machine.md`,
Sections 14.3 and 15-19. Panel version `20261121-timemachine5`.

### Added

- **Own history (Phase B).** Own memory when Time Machine is switched on
  `openwrt_router.time_machine` with router failures and fleet failures as an interval with
  End, observation gaps, HA gaps (clean/dirty), channel and DFS changes, missing
  radio modules, uplink and role changes, configuration fingerprint changes,
  Refer to audit entries (remain visible if the audit ring has suppressed them),
  Clock jumps and daily checkpoints. Delayed, batched writing (at most all
  5 min, plus a sign of life every 15 min); a broken or newer file remains as `.bak`,
  Open intervals end as “end unknown” after a restart. A full memory
  Displaces completed markers first, ongoing outages, and sessions last.
- **Client History (Phase C)** behind its own switch `time_machine_clients`
  (Standard off, one for all routers): Sessions per client with router, band, switching and
  Disconnections from client stability. Hostname only for administrators and only as long as the
  Client stability the client knows (never saved); over 200 brands per client per day
  is summarized. **Turning off will delete all saved client histories immediately.**
- **Route `GET …/enterprise/timemachine/sessions`** (administrators only): Sessions that have a
  Overlap windows, filter `client`, `router_id`, scroll over `cursor`/`next_cursor`
  (`next_until` for older clients).
- **Scroll with cursor** (timeline and sessions, additive): Parameter `cursor`, field
  `next_cursor` (`<ms>` or `<ms>:<id>`, send back with the same window). That's it
  Nothing is lost even if a millisecond holds more tokens than `limit` (e.g.
  Hundreds of sessions that start at once when you turn it on; Test: 280 out of 280 at `limit`
  200). Without cursor `next_until` stays like in 1.50.0 and then honestly says `truncated: true`.
- **Timeline:** new sources `tm_index`, `tm_refs` (admins only), `tm_clients` (admins only);
  additive fields per brand `code`, `end`, `end_state`, `client`, `client_name`, `peers`,
  `spans_in` and each source `duplicates`; Reason `clients_off`. Intervals in front of the window
  started and reach in, only come with the new parameter `spans=1` in its own field
  `spanning` (maximum 200, `spanning_truncated`, not counted towards `limit`), otherwise never.
  Duplicates are removed: the audit wins over its reference; an NI event only falls
  away if your own history is the same type on the same router in close proximity (180 s, at
  failures the entire interval); in doubt it remains. `v` remains 1.
- **Tab “Time Travel”:** Sources “Own History”, “References”, “Client Histories” (the two
  last blocked for non-admins), addition “· n double”; Duration of intervals (“Duration
  4 min 12 s”, “since 2:03 p.m., still open”, “end unknown”). The first page asks questions
  `spans=1`; What started in front of the window and still extends in (`spanning`) is at the top
  own block **“Runs since before the time window”** with date and time of start and
  the previous duration (“still open, so far 2 days 3 hours”, “duration ...”, “end unknown”);
  at `spanning_truncated` the sentence “More have been running since before the time window; time window
  or choose a narrower filter.” The block remains stationary when reloading and is only used by one
  new first page replaced; if the list is narrow, it becomes cards like the list. **“Load older”** scrolls through with `cursor=<next_cursor>`
  same window and with same filters (without `spans`) until `next_cursor` is missing; never again
  via `until=next_until`. A rejected cursor (400, field `cursor`) appears as “The
  The time to continue browsing is no longer within the time frame. Please “Update”.”;
  “Load Older” is then hidden until a new first page is loaded.
  Titles for all types of your own history (32 new, test); Clients as “Client <Name>” or
  “Client ·a1ce4d”, never as MAC, the full pseudonym `tmc_…` is in the tooltip (for “Client
  forget” with `client`); Change “from router 1 to router 2”; Art chip “Clients”. New
  **“Client Sessions”** view for administrators only (toggle “Timeline |
  Client sessions"): time window, router and client selectable, grouped by days, start,
  Duration or “still connected”, client, router (long names in the line no more than two lines,
  full name in tooltip, whole in cards), band and change, cards with narrow width,
  “Load older” (also with cursor), all states (off, client histories off, not
  available with reason “The recording is not currently running.” or “The saved history
  Still loading.”, empty, error). Note “Many new entries: The list starts over.”,
  if an update does not reach the loaded older pages, and “Sources
  (latest page)” to “Load older”. A separate, clearly visible focus frame in the tab
  (7.3:1 on chip background, test); the other tabs remain unchanged.
- **Actions** `openwrt_router.time_machine_forget_client` (exactly one of `mac` or the
  Pseudonym `client`; With the pseudonym no MAC ends up in HA's own protocol or
  Recorder) and `openwrt_router.time_machine_clear_history` (`clients_only`), only for
  administrators; the tab doesn't offer it. A currently connected client will be sent after the
  Forgotten will be recorded again from the next connection or change. After each
  Deleting client data also deletes the `.bak`/`.corrupt.*` copies of the file.
- **Remove Router** deletes its markers from your own history (as with the Network
  Intelligence); old copies `.bak`/`.corrupt.*` of the file remain for one
  Recovery lies and may contain marks of the removed router.
- Diagnosis: switches, counters and limits of your own history.

### Changed

- **Turning off Time Machine clears client histories** even if the switch
  “Client histories” stays on and even if no history is currently running (before they stayed
  in the file). All trademarks with client pseudonyms will be deleted; failures, gaps,
  Changes, references and checkpoints remain. The options dialog says this (de/en).
- **NI Incidents Read Limit:** tied to the actual number of stored incidents;
  they are read in their entirety, even if there are more active and confirmed incidents saved than
  the upper limit for fixed (test).
- Tab: the note about hidden client events does not promise a “later version”
  more, but gives the way to the options when client histories are switched off.
- `client_engine.py` / `client_history.py`: Transition and Forgetting Observer
  (`add_transition_listener`); unchanged without observer, same bookings with observer
  (Test), errors made by an observer do not reach the history.
- `net_engine.py`: read-only property `topology`.
- The ineffective constant `SOURCE_MARK_CAP` and its diagnostic value are `source_mark_cap`
  removed.

### Known limits

- **As long as Time Machine is off, nothing will be shortened:** The history of failures and
  Changes remain in the file until it is turned back on (then immediately to 14 days
  shortened) or “Delete history” is running.
- Open intervals will not be shortened after 14 days.
- More than 200 intervals reaching into the window: the rest are missing (`spanning_truncated`).
- If all routers were unreachable when the HA was started, the HA gap ends when the HA is set up
  integration; the time until the first router is loaded is an observation gap
  (`unloaded`), a LAN failure in it is not detected.
- Not retroactive: What happened before switching on is only in the phase A sources.
- Client sessions only while client stability is running; Hostnames only from her.
- “Forget Client” only deletes in the Time Machine history, not in other modules or in the
  HA recorder.
- After a crash, the beginning of the HA gap is only accurate to about 15-20 minutes.
- **Not tested on a real instance and not on routers**; all statements come from
  Tests with mocks. The tab was headless three times in Firefox at 360, 768 and before the merge
  1280 px checked (dark theme, test server with mock answers); the bright theme
  and a real instance does not.

## [1.50.0] - 2026-11-21

Network Time Machine, Phase A: a timeline that maps the events of existing modules to one
Axis lays, as a reading interface and as an enterprise tab “time travel”. **Off by default,
one switch for all routers.** No own memory, no additional router call (test
compares the calls of two polls with Time Machine on and off), no listener, none
Background task, no entities and no client brands. Developer documentation:
`docs/time-machine.md`. Panel version `20261121-timemachine2`.

### Added

- **Route `GET /api/openwrt_router/enterprise/timemachine/timeline`.** Reads on every request
  Enterprise Core audit log, network configuration versions, events and incidents
  Intelligence and the Security Center timeline via their public reading functions,
  converts them to marks and returns them newest first. Query `from`, `until`
  (half open, standard 24 hours, maximum 14 days), `source`, `router_id`, `kind`,
  `min_severity`, `limit` (default 200, maximum 500); each key at most once,
  unknown ones are rejected (400 without echo). Each source is used up to its capacity
  Memory read completely (exception: configuration versions, 500), rights, filters and
  Page Size applies the merge. Browse over `next_until` on one
  Millisecond grid, without sharing marks of the same timestamp, without doubles and without
  gaps; a shortened source stops the page at its edge, is never `empty` and says
  `cut` (`next_page` / `unreachable`). Per source state (`ok`, `empty`, `off`,
  `unreadable`) with a fixed reason and a time budget of 2 s (in the loops of the adapter
  checked); a faulty source makes the answer `partial`, never the whole request
  broken. Administrators see everything; others
  Users only when the topology panel is enabled and then only infrastructure, radio, topology
  and faults, without audit log and configuration versions; Condition, number and oldest
  Time per source applies according to the rights. No MAC or IP addresses,
  Hostnames, SSIDs, or WiFi Netdev names in responses, logs, or diagnostic data; Events
  of a single client are omitted and counted only for administrators
  (`omitted_client_marks`, for other users 0).
- **Enterprise “Time Travel” tab** (after Traffic Analytics). Time window 1 hour, 24 hours,
  7 or 14 days; Filter by source, severity and router, plus type chips that only the
  Filter loaded brands (“x of y brands”). One state in words for each source (“12 brands”,
  “empty”, “off” with reason, “source not readable” with reason, “abridged”, “older not
  available”); Sources that only
  Administrators are allowed to read but are blocked for other users. Brands newest first by
  Calendar days in local time (today, yesterday, day of the week with date), with time (UTC time in
  Tooltip), severity as a point and word, type, German title for each code that the backend
  can generate (test), key figures, router and source. “Loading Older” scrolls over
  `next_until`; a section with only hidden entries says this and offers “Older
  load”. Only updates every 60 s at most when the tab is visible; one
  Updating during Load Older does not make loaded markers disappear. Under the
  Width of a line, marks become cards, without side scrolling up to 360 px.
- **Option “Network Time Machine for all routers”** (`time_machine_enabled`, off) in the
  router options; Save writes the value to all router entries and leaves the rest
  Options unchanged. From the route `status: off` responds and does not read any source; the
  Tab then only shows the note with the way to the switch.
- **Diagnostic block `time_machine`**: Switches, limits, status and number of brands per source
  last 24 hours and counter of requests; nothing personal. From only `{"enabled": false}`.

### Fixed

- **Configuration Manager:** After a HA reboot, the drift summary showed the
  oldest instead of the newest audit entry.
- **Audit protocol:** A talkative module does not displace any on the general ring
  More entries from others. Each owner has a fixed share (Core 400, 100 per module);
  The oldest entry of an owner for his share is pushed out first. Repressed
  Entries are counted (`evicted_general`, per owner `general_evicted`).
- **Enterprise Core:** The description of `events` is correct again: entries come from
  oldest to newest, `limit` keeps the newest.

### Known limits

- The timeline only reads what the modules themselves retain. Failures and channel changes
  A HA restart is therefore missing until phase B takes its own course.
- No client trademarks; Events from individual clients are only counted.
- Configuration changes appear only as numbers and references, without content.
- More markers with the same timestamp (millisecond) than `limit` will be truncated
  (`truncated`).
- Configuration versions: maximum 500 per request and excluding `until`; are more than 500
  between `from` and now, the older ones are not accessible (`cut: unreachable`).
- The time budget of 2 s does not interrupt the synchronous reading functions of the source modules;
  it only takes effect in the loops of the adapter.
- Enterprise Core module keys are still only assigned by name.
- Only tested with tests and mocks, not on routers and not in a running HA instance.
  The tab has the test before the merge headless in Firefox with test answers at 360, 768 and
  Viewed at 1280 px, even after corrections (contrast of locked chips, map view off
  860 px, source column).
- Network Intelligence Incidents: With more than 500 open incidents, the storage is over
  reading limit; the rest are then missing and the source says `cut: unreachable`.
- If an update brings more new brands than one page, the list in the tab restarts;
  Previously reloaded older pages must be reloaded.

## [1.49.4] - 2026-11-21

Fixes the missing traffic sensors on the gateway and small residual points after 1.49.3:
MAC addresses in free text, missing German texts in the traffic tab, an unused one
Frontend package and a test that records the unique_ids of a gateway. No new ones
Router rights. When the traffic module is switched off, a poll makes the same router calls as
1.49.3; With traffic option `traffic_sysfs_fallback` switched on, read access is no longer possible
inactive interfaces (under “Fixed”). No existing unique_id changed (for the im
Test covered entities aligned with 1.49.3); with traffic switched on arise on
Gateway the router sensors new. Panel version `20261121-review2`.

### Changed behavior that users notice

- **MAC addresses in messages are blacked out.** Enterprise Core free text
  (error messages, reasons, notes, descriptions), texts from the Configuration Manager and
  all network diagnostic outputs show `**REDACTED**` instead of a MAC; in
  This applies to the Core, Configuration Manager and Diagnostics Download blocks
  Network diagnostics. Configuration Manager diffs, archives and admin views show MACs
  further because they are the content there (e.g. `@host{"mac":…}` in a diff).

### Fixed

- **Traffic Analytics: The gateway now gets its router sensors** (WAN download, upload,
  Total and peak, uplink utilization and uplink errors). `wan_status` gave netifd's WAN device
  (`l3_device`) no further, which is why the WAN measuring point was missing on real routers; the test data
  included the field by hand. Found during the first test on a real installation. No
  additional router call, no existing unique_id changed.
- **Traffic Analytics: The sysfs fallback query only reads devices from active interfaces.**
  Previously, for an inactive interface (e.g. `wan6`), it read eight nonexistent files and
  counted that as `source_missing`.
- **MAC addresses in free text remained readable** in `redact_text`/`scrub_text` (Core),
  `config_redact_text` (Configuration Manager) and the outputs of the network diagnostics
  (`log_safe`, findings, causes, events). Everyone now uses a common pattern,
  `core_masking.MAC_IN_TEXT_RE`: the tested sample of the Security Center from 1.49.3
  (colon, hyphen, period, without separator, with space; without separator and with
  Point only with at least one hex letter; linear). The Security Center uses it
  continues unchanged. 12-digit numbers, timestamps, phone numbers, hashes, core IDs and
  Pseudonyms (also `usr_` + 12 Hex) remain readable. `mask_for_output` and
  `config_mask_for_output` only redact MACs in structured data upon request
  (`macs=True`).
- **Traffic tab: “Dropped” showed “Code dropped_snapshots” and “Code stations_dropped”.**
  The other counters in the same line (`late_rates`, `dropped_points_*`,
  `store_trimmed_*` etc.) had no German text. Now everyone has the counter that the
  can provide an overview, a text; a test takes the keys from a running one
  Engine and will fail if one without text is added in the future.

### Internal

- **`vite-plugin-css-injected-by-js` removed.** `vite.config.ts` doesn't load it; the built one
  Bundle is byte equal.
- **Test against changing unique_ids** (`tests/test_unique_ids_snapshot_v1494.py`, model in
  `tests/full_router_kit.py`). A gateway with complete poll data via ubus
  (interfaces, ports, DHCP pool, services, a WLAN client) and rpcd-compliant WLAN
  queried twice without an SSH fallback route; then all platforms create their entities.
  130 unique_ids are recorded: 109 entities when the enterprise modules are switched off
  (92 sensors, including 16 interface, 8 port, 32 AP and 1 DHCP pool sensor, too
  those created deactivated; 7 switches, 1 device tracker, 6 buttons, 3 binary sensors),
  12 WLAN unique_ids of the iwinfo route (switch by interface name, noise and
  Signal sensors) and 9 when traffic is switched on (7 router, 2 fleet sensors). The
  Advanced WiFi Sensors option does not change unique_id. Without the traffic part delivers
  as of 1.49.3 the same lists; There, only the two are created at the gateway with traffic
  Fleet sensors. A changed unique_id each for port, interface, DHCP pool,
  Radio and AP sensor, WLAN switch and traffic sensor make the test red. Not
  Covered: WiFi RF, Network Diagnostics, Security Center, Configuration Manager, Network
  Intelligence and client stability, traffic client sensors and traffic to routers without
  WAN, `…_hwmode` sensors, WiFi switches via `network.wireless` and SSH.
- `CLAUDE.md` updated to 1.49.4.

### Known limits

- **WAN change.** The traffic WAN measurement point depends on the WAN device of the individual poll.
  If the WAN device changes (failover with mwan3, LTE alternative path, `wan` ↔ `wwan0`), the process begins
  Total “WAN total” new and jumps back when returning. Home Assistant can do that
  Count return of a `TOTAL_INCREASING` sensor as consumption (derived from the code,
  not measured in Home Assistant), and the overview shows up to 24 hours two
  WAN lines. This does not occur on routers with a fixed WAN device.
- **Uplink detection.** `trunk_port_map` includes any host with ARP or FDB entry, not
  only routers. Traffic therefore considers every LAN port with a known host to be an uplink,
  skips wired client assignments on these ports, and get access points
  usually “Uplink unknown”.
- **MAC redaction in free text** (Core, Configuration Manager, Network Diagnostics) rarely occurs
  also other things: parts of a ULID, number sequences in hyphen or colon form
  (`26-11-21-15-30-00`), `commit abcdef123456`, parts of an SSH fingerprint. A MAC directly
  after a hyphen (`esp-a1b2c3d4e5f6`) is not blacked out.
- **Not tested on real routers:** whether `network.device status` with PPPoE or LTE
  WAN device (`pppoe-wan`, `wwan0`).

## [1.49.3] - 2026-11-21

Corrections from independent testing of WiFi RF, the follow-up list 1.49.1, network diagnostics,
Security Center, Traffic Analytics and Configuration Manager, plus the Enterprise tabs in one for the first time
real browser (Firefox, 360 / 768 / 1280 px, light and dark
Home Assistant Design, Sample Data). No new router rights, no additional ones
Router call with modules switched off; With WiFi RF off, a poll continues to do exactly that
Router calls from 1.47.1 (Hotfix 1.49.2 unchanged). Panel version
`20261121-review1`.

### Changed behavior that users notice

- **Network diagnostics: Quality value of access points without WAN measurement now “unknown”**
  instead of 100 (see below). The fleet value is only based on rated routers.
- **Active Connections sensor shows “unknown” instead of 0** if there is no number
  (Timeout, no source readable), and more often “unknown” on routers without
  `nf_conntrack_count` because truncated tables are now recognized.
- **Configuration Manager:** a different next step in case of an SSH timeout.
- **Traffic Analytics:** For polls without a new counter query, the last valid one remains
  Traffic value stands until it is regularly out of date.

### Fixed

#### WiFi RF

- **Hanging additional query permanently blocked the others.** Was a reading from
  20-s round limit aborted, she got neither success time nor waiting time, and the
  Error counter did not increase: `freqlist`/`txpowerlist` were requested again with every poll
  (neither “all N polls” nor 300 s nor backoff), and because the order was fixed, came
  a late call like `get_status` is never available (12 polls long in one test). A termination
  due to the lap limit now counts as a temporary error (backoff 300 s, 600 s, ...,
  maximum 1 hour), also for the setup queries, and each round begins with a goal
  later. Affected routers with WiFi RF, whose answer to an additional query depends - just
  small devices that were put under additional strain by repetition.
- **Start deleted RF entities switched on router.** The RF entities are deleted after
  Setup of each entry matched; “on” only knew those that had been set up up to that point
  Entries. If the first one was a router with RF off, the comparison removed ALL of them
  RF registry entries, including those of a subsequently set up router with RF (also with
  reloading an entry); The scope, name and settings of these entities went
  lost. Now the switch of each entry of the integration counts: everything just becomes
  removed if RF is off everywhere, otherwise only the entities of the routers with their own
  Switch off. Network Diagnostics and Security Center have a module-wide switch and
  were not affected.
- **Channel utilization from `wifi_rf_every_n_polls` ≥ 10 permanently “unknown”.** The permitted
  The interval between two measurements was fixed at 600 s, but was read every `max(300, N × 60 s)` plus
  Poll time. The spacing now follows the actual reading interval.
- **Retry rate per radio systematically too high, incorrect `rf.retry_high`.** Because mt76 with WED
  reported 0 retries for all clients, any 0 was considered unknown; clean clients failed
  the packet weighted average (9 clean clients and one with 30% resulted in 30% instead
  3%). If a client of the same radio has > 0 in the Retries window, the driver counts
  provably, and the 0 of the others is a real 0 (also in the read interface
  `client_retry_rates`). Only zeros remain unknown. `rf.retry_high` needs additionally
  measured at least half of the radio's clients.
- **Reading interface `radio_utilization` crashed at `interfaces=None`** (TypeError)
  and if there were many invalid or duplicate names, checked each one. None and
  Non-lists are considered no names; a maximum of 256 entries are considered.

#### Network diagnostics

- **Router without WAN measurement received the quality value 100.** Without WAN component and without
  samples, the value was based only on “0 restarts”: 100.0 at around 7% coverage, just as
  marked “low informative value”. Affected primarily access points (in a typical fleet
  five out of six routers). Now following the Security Center model: less than 25%
  Coverage no value (“unknown”), above it at most `50 + 50 × Abdeckung`, below full
  Coverage at most 99. Even routers with partial coverage show slightly lower coverage
  Values (60% coverage: maximum 80).
- **Rejected manual run used up one spot in the rate limit.** The Guard counted that
  Already running when released, the scheduler was only asked for it; he refused (run
  already in the queue, own limit), the place was still gone. The scheduler
  answer first now.
- **Entity signal receiver remained connected after power off.** It will now
  disconnected and reconnected when turned on.

#### Security Center

- **Twelve-digit decimal numbers have been redacted as MAC** (`bytes=123456789012`,
  Telephone numbers, `202611211530`, `2026.1121.1530` became `<MAC>`). The form without
  Separators and the dot form are only used with at least one hex letter a-f
  blackened; the notation with spaces (`AA BB CC DD EE FF`) is now also
  redacted except as part of a longer hex dump. Consequence: a MAC made up of numbers
  without separator (`001122334455`) remains visible in free text.
- **Traffic notices could crowd out the timeline.** Up to 20 per hour over 14 days
  is 6720 entries with a limit of 2000. Traffic notes now have their own
  Upper limit of 500 (oldest goes first) and make room first when memory is full;
  a real security entry is never displaced by a traffic note.
- **Completed WiFi notices were not lost for anything.** With an old save file
  A new one deleted more than 50 open non-WLAN notices in the “other” class
  WLAN-Note completed WLAN-Notes, only to then fail even in the full class
  (recreated in the test). All three limits are now calculated first, only deleted
  if the new clue remains.

#### Follow-up list 1.49.1 (active connections)

- **truncated conntrack table was often considered complete.** rpcd reads procfs with a
  `read()` of 4096 bytes, the kernel only provides whole lines (190-340 bytes), the answer
  ends on a line break and is often shorter than 4000 bytes; in a sample
  a truncated table is considered complete in 1170 out of 2000 cases. Now one applies
  Answer from 3496 bytes (4096 minus the assumed longest line of 600 bytes) as
  cut off. Affected routers without `/proc/sys/net/netfilter/nf_conntrack_count`.
- **After the 5s timeout, the sensor showed 0.** Even if neither way
  was readable. Only a complete number is now a value, otherwise “unknown” (sensor and
  Network Intelligence).

#### Traffic Analytics

- **Does the integration call the listeners without a new query (e.g. after the
  Packet update check), the current rates are retained.** Previously WAN sensors
  and topology values empty until the next query, there was an incorrect one within 5 minutes
  Quality indicators and additional queries ran outside the query cycle.
- **Flow storage forgets and remembers silent sources after retention time
  a maximum of 256 sources.** A collector is only allowed to include router IDs of loaded routers
  send with analysis switched on (otherwise `unknown_router`). A faulty collector can
  This means that the memory can no longer be filled indefinitely.
- **Routers with more than 64 network devices no longer lose the WAN counter.** WAN device
  and uplink ports are adopted first; omitted devices are counted and as
  Coverage reason displayed.
- **Rejected Collector accesses have their own reporting budget per reason and user.** On
  A logged-in user who calls the route repeatedly cannot have real failed attempts
  push more out of the security center.
- **A collector call sent twice (e.g. after a timeout) is sent with the first
  Answer confirmed and not counted twice.**
- **After a hard crash, hourly and daily values are no longer counted twice (until
  to 30 minutes).** The compression mark is now also in the coarse memory; existing
  Files remain readable.
- **If the first write operation after the start is too large, the saved one remains
  Get 5 minute history instead of being emptied.**
- **Writes over a memory budget truncate in one pass instead of up to
  eight.** The event loop is blocked for around half as long.

#### Configuration Manager

- **Incorrect next step.** An SSH timeout (includes connection,
  Archive construction and transfer) reported “SSH (port 22) not reachable” even though the port was open
  was; now “SSH responds too slowly or the archive is too large; again later
  try”. For an HTTP entry, the step recommended “or the package cgi-io
  install”, although cgi-io is rejected there anyway; the note then disappears.

#### Panel

- **Large byte values as "987,654.3 GB".** The byte displays now know TB (the
  Archive size in Configuration Manager also GB).
- **Network Diagnostics showed the full router ID** (`rtr_aaaa11112222`), the other tabs that
  abbreviation; now “Router aaaa11” like there.
- **Network diagnostics history scrolled in its frame at narrow width**; under
  With a width of 560 px, each line becomes a map (container query like in the Configuration Manager).
- **Traffic Analytics, Router: omitted network devices were not visible.** The
  Router line now says "More than 64 network devices: N not measured" (new field
  `devices_omitted` of the overview), the coverage reason `devices_omitted_over_cap` has a
  German text, and “Discarded” also counts displaced flow sources (`dropped_feeds`).

#### Display (browser check)

- **Configuration Manager: Router and version list ran at 768 and 1024 px
  Image.** The tables need 718 or 824 px, but only became maps below 600 px;
  In between, the “Check”, “Export”, “Restore…” buttons were cut off
  and the page scrolled sideways. Maps now up to 840 px list width.
- **Light Home Assistant design: light selection fields, checkmarks and radio buttons in the dark
  Panel.** The panel is always dark and tells the browser that now (`color-scheme: dark`);
  affects the settings of Traffic Analytics, Network Diagnostics and Security Center.
  The “Collector Users” selection field is designed like the others.
- **Traffic Analytics, History: Values dropped in the middle of the number by** (“40.0 / GB”)
  600px width; The value now remains whole and, if necessary, slides under the designation.
- **Traffic Analytics, Anomalies: observed, usual value and threshold without unit**
  (“90,000,000”). Now in Mbit/s, for data volume candidates in bytes; unknown species
  remain just a number.
- **Traffic Analytics, Capacity: the threshold of a finding without a unit** (“Threshold 80.0”
  next to “92.5%”). Now with the same unit as the value.
- **Charts: the scale ranges from lowest to highest value, labeled only
  the upper end** (traffic history) or said “min.” top right next to the highest point
  (WiFi RF time history). “lowest value” / “min.” is now below the line.
- **Readability: Labels in the Enterprise tabs** (e.g. “Download now”, table headers)
  had about 2.5:1 contrast; now about 5:1.
- **Enterprise subtabs on mobile 31 px high**; now 40 px like the rest of the buttons.

## [1.49.2] - 2026-11-21

Urgent correction: Since 1.48.0 the WLAN switches had a different unique_id. No new ones
Router rights.

### Fixed

- **WiFi switch doubled since 1.48.0.** 1.48.0 asked in `get_wifi_status` `iwinfo info`
  per device (`iwinfo devices` and then each device) instead of the previous `iwinfo info {}`. Den
  rpcd rejects the old call (“Invalid argument”), so the integration reads the WLANs
  to 1.47.1 from the UCI configuration. The new call was successful and the WLANs came without
  UCI section. This meant everyone got a WiFi switch instead of `<entry_id>_wifi_ssid_<UCI-Sektion>`
  (e.g. `…_lan_5g`) the unique_id `<entry_id>_wifi_ssid_<Schnittstelle>` (e.g.
  `…_phy1-ap0`). Home Assistant put new switches next to it when it first started with 1.48.0
  old ones (e.g. `switch.…_5_ghz_2`, sometimes with a different name); the old ones became
  “not available”. In addition, the new switches always showed “on” (even when they were turned off
  WLANs were missing), STA interfaces (uplink) appeared as switches, new ones emerged
  Noise/signal sensors per interface (`…_radio_<Schnittstelle>_noise|signal`), and
  each poll made 1 + N additional iwinfo views. Affected are routers whose WLANs up to
  1.47.1 were read from the UCI configuration (switch unique_id with UCI section);
  observed on OpenWrt 12/25.
  - 1.49.2 makes the call from 1.47.1 again. The switches are back to their old ones
    unique_ids; the old entries with area, names and settings will be restored
    used, status and switching (which UCI section) are as in 1.47.1.
  - With WiFi RF off, a poll again makes exactly the router calls from 1.47.1 (test
    compares the complete call stack with that of 1.47.1). The statement in the section
    1.48.0, without the switch a poll “makes exactly the same router calls as before”,
    wasn't true: the test there only compared RF on with RF off, not with 1.47.1, and ran
    against a router model that answers `iwinfo info {}`.
  - With WiFi RF on, only the uplink detection (STA) reads iwinfo per device as in 1.48.0
    (Uplink with own MAC); The switches are also the old ones.
  - **Cleanup:** At startup, 1.49.2 removes the new ones under 1.48.0–1.49.1 once
    created double (switch and noise/signal sensors with interface names
    such as `phy1-ap0`, `wlan0` as key). Only entries of this router and this one
    Integration, only if the WLAN access was successful at start-up and all WLANs have a UCI section
    only if the original switch still exists, never an entry whose key
    is a UCI section or interface of the router, and only entries on or after
    were created on November 21st, 2026. Routers whose switches already have one before 1.48.0
    interface names as keys remain unaffected. The log says INFO,
    how many entries were removed.
  - **Please check for yourself:** Automations, scripts and dashboards in the meantime
    were switched to the new switches (usually with `_2` at the end), show after
    Update in vain and have to go back to the old entity_ids. Became an old switch
    deleted, its duplicate remains (unavailable) and can be deleted manually
    become.

## [1.49.1] - 2026-11-21

Follow-up orders for the Enterprise packages: Interfaces between WiFi RF, Traffic Analytics
and Security Center, a limited conntrack replacement path, `npm ci` and MAC redaction.
No new router calls, no new router rights.

### Added

- **WiFi RF: reading interface for other modules (request W6).**
  `RfCenter.radio_utilization(router_id, window_s, interfaces=())` and
  `RfCenter.client_retry_rates(router_id, window_s)` only read the last evaluation (no
  router call). Radio identifier is router ID + UCI radio name, clients only as
  `client_ref`; every value is `measured_at`, unknown is `None` with reason. Who
  If you already know the AP interface name, each radio will only receive its own.
  Traffic Analytics only reads WiFi RF about it and mentions each radio in the bottleneck findings
  Airtime, repetitions and the associated station measurement points.
- **Security Center accepts traffic tips (W2 request).** `traffic_analytics.indicator`
  is strictly checked and saved as a timeline entry with `evidence_ref`, at most
  20 per hour, each reference once. Never just an incident, not an indicator of trust
  (various pseudonyms, W3). Traffic now honestly shows the status of the connection
  (“ready,” “off,” or “not loaded”) instead of fixed “not tethered.”

### Fixed

- **conntrack replacement route limited (Traffic F2, risk 3).** Read without counting file
  `get_active_connections` the whole table `/proc/net/nf_conntrack` without border. Now
  maximum 5 s, 256 KiB and 2048 entries; a truncated result is as a lower bound
  marked. The “Active Connections” sensor and Network Intelligence evaluate this
  Value as unknown instead of too small number.
- **Security Center: MAC addresses remained in free text** as 12 hex digits or in dot form
  readable, even directly on an underscore. Now all four spellings are blacked out
  (like in WiFi RF, the gap didn't exist there).
- **Panel: `npm ci` is working again.** `vite-plugin-css-injected-by-js` back to 4.0.1 (5.0.0
  requires vite 8). The built bundle is unchanged.
- Tests: The recovery test test archive is now byte equal across multiple
  Views (fixed gzip timestamp); a CI run failed once because of this.

## [1.49.0] - 2026-11-21

Traffic Analytics: Traffic per router via WAN, ports, interfaces, VLANs and WLAN clients,
with history, top talkers, anomalies, capacity and optional flows from an external one
Collectors. Built on Enterprise Core 1.44.0. **Off by default, per router**;
Without the switch, a poll makes exactly the same router calls as before (test compares
the ubus calls without module, with module off and with module on). **No packet analysis, none
new router rights, clients only as pseudonyms.** User documentation: `docs/traffic-analytics.md`.

### Added

- **Traffic Analytics (Parts B-I: Backend).** Counter processing with gap, restart
  and 32-bit overflow detection, measuring ranges with coverage per measuring point (`full`, `partial`,
  `estimated`, `unavailable`, `unknown`) and protection against double counting, allocation of the
  WLAN clients including roaming, VLAN view, top talkers, flow storage only in the main memory
  (maximum 2000), abnormalities with robust baselines, capacity with P95 and
  cautious trends, correlation and safety warnings as core events. Course in
  two limited memory files (`traffic_fine`, `traffic_coarse`, maximum 2 MiB each).
  Three optional additional queries with their own switch, all off and limited:
  `iwinfo assoclist` and sysfs counters at most every 5 minutes, `uci get firewall`
  (Flow offloading) every 6 hours. Everyone uses existing rights; If one is missing, report it
  the analysis `permission_denied` and continues measuring without this query.
- **Traffic Analytics (Part J: Dashboard and Topology).** Read-only routes below
  `/api/openwrt_topology/traffic/`: `overview`, `points`, `series?point_id=…&window=1h|24h|7d|30d|90d`
  (maximum 500 values), `talkers`, `clients`, `vlans`, `capacity`, `anomalies`,
  `recommendations`, `evidence/{ref}` and for administrators `flows` and `settings`.
  Rights and errors as with WiFi RF and network diagnostics (registration required;
  Administrators, other users only if the topology panel is shared). Is the module
  every route responds to `status: off` without a router call and without access to the
  History. Only pseudonyms, no MAC addresses and no device names.
- **Enterprise tab “Traffic Analytics”** with overview, history, top talkers,
  Clients & VLANs, anomalies, capacity (with possible bottlenecks) and for administrators
  flows. Only loads as long as the tab is visible, at most every 60 s. Unknown is listed as
  “—” with reason there, never as 0; Data quality and reasons for non-providing sources
  (e.g. WiFi RF, Security Center) are visible. Daily values are UTC days and are expressed in
  Labeled local time. The message when the module is switched off now names the switch.
- **Topology:** If Traffic Analytics is running, router nodes carry WAN and port rates together
  Utilization and coverage, router uplinks the measured port rate of both sides. Is that
  Module off, the topology snapshot remains unchanged.
- **Traffic Analytics (Part K): Switch per router.** In the router options
  (Configure) `traffic_enabled`, off by default, plus the additional queries
  `traffic_station_detail`, `traffic_sysfs_fallback`, `traffic_offload_probe` (each individually,
  off) and the profile `traffic_history_profile` (`compact` default, `standard`
  selectable; the lowest profile of the switched on routers applies). Works immediately, without
  reload; the remaining options remain. As long as no router is switched on,
  there is no router call, no memory access and no entity.
- **Traffic sensors (Part K).** Per gateway WAN download and upload rate, WAN traffic
  total and WAN peak bandwidth (24 h, from 5 minute values); per router on the uplink
  Load (only with known link speed) as well as reception and transmission errors
  (Diagnostics, disabled by default); Traffic anomalies active for the fleet and
  the coverage of the measurement. Optionally up to 20 client sensors “WLAN traffic on AP”, only
  for selected clients. Unknown is “unknown”, never 0. Switching off removes the
  Traffic entities of the router from the registry, the history remains.
- **Write Traffic Settings (Part K):** `POST …/traffic/settings`, only for
  Administrators and only when the module is running, for the flow collector and the
  Client sensors. Strict checking, invalid entries change nothing.
- **Optional Collector Interface (Part K):** `POST …/traffic/collector/ingest`, schematic
  `traffic.collector.v1`, off by default. Only the registered Home Assistant user
  without administrator rights with long-lived tokens and only over HTTPS; maximum 256 KiB,
  500 entries and one call every 10 s. An invalid or too large call becomes complete
  rejected and counted, never partially adopted. The Flows section shows the
  Collector data, otherwise continue the honest advice.
- **Diagnostics:** Block `traffic_analytics` with switches, counters, memory sizes and
  capability states; no MAC, IP, client identifier or collector user.
- **Settings in the “Traffic Analytics” tab (Part L, administrators only).** Shows each
  Router, whether the analysis is running and with which profile (changes are made further in the
  integration options). Switches the collector input, selects its user and up to
  20 clients for client sensors. Only changed values ​​are sent; “Saved.”
  only appears after Home Assistant has responded; a rejection states the reason.
- **Route `GET …/traffic/collector/users`** (administrators only): selectable users for the
  Collector (active, not an admin, not created by the system) with display name and a
  Reference `usr_…`, which is re-encrypted every time it is started. `POST …/traffic/settings`
  takes `collector.user_ref`; no route gives out a user ID.
- **Performance and Quality Tests (Part L):** Router calls per query, time per query and
  Fleet round, peak sensor, flow memory at 2000 entries, collector call at 500
  Flows, time and size of each read route, memory growth over 10 hours; no lambda on
  dispatcher; no MAC, IP, AP interface, user ID or token in DEBUG level log.
  The measured numbers are in the user documentation.

### Fixed

Only affected the unpublished version in the branch:

- History in the “standard” profile only kept hourly values of the infrastructure for 7 days instead of 14.
  The limits now apply per profile and save file; each file remains under 2 MiB.
- The previous fleet-wide switch in memory is no longer read; it's all that matters
  the router option `traffic_enabled`.
- Route `series` overwrote the status and reasons of the module with those of the
  time window (e.g. `not_ready` showed reasons for the course); they are in now
  `window_reasons`.
- The connections to WiFi RF and the network diagnostics match their interfaces
  1.48.0.

### Known limits

- Not tested on real routers: hardware offload counter, DSA port counter and that
  Hostapd station counter behavior is assumptions; The cover is in place until the measurement is taken
  there on `partial`.
- The tab was not viewed in a real browser and not at 360 px width.
- Collector aggregates (`client_aggregate`, `interface_aggregate`) are included
  `kind_not_supported` rejected; the collector only delivers flows.
- Client meters on the access point are not internet consumption.
- Abnormalities are not incidents in Network Intelligence and the Security Center
  does not yet evaluate the traffic information (missing interfaces there).
- The same MAC produces different pseudonyms in Traffic Analytics and Security Center.
- Radio measuring points still have the interface name as an identifier, not the radio ID
  WiFi RF.
- The conntrack replacement path of `get_active_connections` continues reading without an upper limit
  (unchanged, outside this module).

## [1.48.0] - 2026-11-21

WiFi RF Intelligence: Radio image per radio (channel utilization, noise floor, retry rate, signal per
Client, channel conflicts, roaming, channel recommendations) from the existing poll data and
optional, limited additional queries. Built on Enterprise Core 1.44.0.
**Off by default**; without the switch, a poll makes exactly the same router calls as
before. **No scan, no new router rights, read routes only.**

### Added

- **WiFi RF Intelligence (Part 1: Backend).** Radio image for each radio from the
  existing poll data (noise, transmission power, channel width, signal per client,
  Airtime) and optional additional queries. **Everything is off by default**: Without the switch
  `wifi_rf_enabled` (per router in the options) a poll makes exactly the same router calls
  as before (test counts the ubus calls with RF on and off).
  - Additional queries, each with its own switch, all off and all limited (all N polls,
    Standard 5, at least 300 s per router and radio, one query per type at a time,
    Time limit per round): `hostapd get_status` (channel utilization from the difference between the
    Counter `airtime.time`/`time_busy`, not from byte `utilization`), `iwinfo assoclist`
    (Retry rate from the counter difference), `iwinfo freqlist`/`txpowerlist` (only at start and
    after changing channel or country) and `iwinfo survey`; `txpowerlist` and `survey` only with
    the appropriate core ability. Load at 5 polls: approx
    +11% WLAN calls (get_status and assoclist together, around 15 fps per router); Survey
    another +14%. On the FRITZ!WLAN Repeater 1750E (54 MB RAM) an ath10k survey can be up to
    Take 3 s - skip survey there.
  - No new ACL rights: A missing right is called “not supported” with reason, never
    Poll error. No scan (remains “not supported”).
  - Read-only routes under `/api/openwrt_router/enterprise/wifi/`: `overview`, `radios`,
    `channel_map`, `timeline?window=1h|24h|7d|30d`, `roaming`, `recommendations`. Registration
    necessary; necessary Administrators (non-admins only if the topology panel is shared, without
    roaming history); the roaming history once per panel session via the Core Guard.
    RF off or not ready gives status `off`/`not_ready`, never an error.
  - Without module key, router ID or source: “not ready”, no rating and no
    “everything is good”. Unknown values remain unknown, never 0. A full channel is just one
    Note.
  - Events in the general core ring only when there is a change (measured channel conflicts, persistent
    high utilization, new/completed recommendations; is the first evaluation after the start
    the base). `router.forgotten` deletes all RF data from the router; Unload writes the
    Course immediately.
  - Diagnostics: new block `wifi_rf` (only counters, states and reasons, masked).
- **WiFi RF Intelligence (Part 2: Connection).** Nothing changes with RF off
  (Tests compare findings, repair notes, incidents, scores and entities with RF
  and off).
  - Channel plan: An overlap of two router radios in the same channel remains a finding. You
    will only be downgraded to advisory (not a repair advisory) if RF on both radios
    has **measured** low utilization and sees no conflict. Unknown,
    not ready, not monitored or utilized to capacity: the findings remain as they were.
    Attribute `rf_status` with reason and measured values.
  - Network Intelligence: measured channel contention, sustained high utilization and high
    Retry rates are reported as pure WLAN events (`rf.channel_conflict`, `rf.channel_busy`,
    `rf.retry_high`) via the existing source of findings. They open, suppress or
    do not excuse any incident or change any score. They only come when there is a change,
    a maximum of 6 per poll, the same result only after an hour. No change in `net_*`.
  - Client Stability: RF reads the existing client history (disconnects, medium
    TX rate) for RF client evaluation; the additional source never lowers a rating
    (property test). The client view
    gets a pure message `rf_hint` (radio busy at that time). The
    Client stability score remains unchanged.
  - Entities (only with RF on and only on existing router devices, RF off: not created
    and removed from the registry): WiFi health, active roaming issues and
    Channel recommendations (all routers), AP radio health per router, channel utilization (%),
    Noise floor (dBm) and retry rate (%) per radio, maximum 4 radios per router.
    Unknown remains "unknown", never 0. Attributes without MAC, SSID or BSSID and not
    recorded. No separate airtime entity (same counter as channel utilization).
    A mistake in this never causes the setup to fail.
- **WiFi RF Intelligence (Part 3: Panel).** New “WiFi Intelligence” tab under Enterprise
  (after “Configuration”, “Security Center” and “Network Diagnostics”) with six views:
  Overview, radios, channel map, RF history (simple SVG, window 1h / 24h / 7d / 30d),
  Roaming and recommendations. The tab only reads about the routes from part 1 (only GET, none
  Switch or accept buttons) and polls at most every 60 s, and only as long as it
  is visible. Unknown values appear as “—”, never as 0. The roaming history per client
  is only visible to administrators and only after approval per session. This
  Frontend bundle is newly built (panel version `20261121-wifi-rf1`).

### Fixed

- **WiFi RF: Entities of routers whose device only appears after setup are created.**
  The receiver of the signal was `openwrt_router_wifi_rf_updated`, as in 1.47.1
  Network diagnostics, a Lambda without `@callback` and therefore ran in a worker thread where
  `hass.async_create_task` fails; The flag “Alignment in progress” then remained set. The
  Receiver is now a `@callback` function; cannot start the task, the
  Flag reset. The error only affected the unreleased version of this package.
- Tests: `tests/test_wifi_rf_dispatcher_thread.py` sends the signal through the real one
  Dispatcher from Home Assistant and checks thread, created entities and flags.

### Known limits

- **No scan.** Neighboring networks and foreign channels remain “not supported”; the
  Scan checks S1-S5 of the plan (`docs/plans/2026-11-17-wifi-rf.md`, Section 7.2) are
  not executed.
- **Not tested on real devices.** The router responses in the tests have the field structure
  the reading exams from 2026-11-18, but invented values; the finished integration was running
  neither against real routers nor in a real home assistant instance.
- **The tab is not viewed in the browser**, even at 360 px width; are only checked
  Logic and rendering tests without a browser.
- **Thresholds are educated guesses**, not aligned with real data.

## [1.47.1] - 2026-11-21

### Fixed

- **Network diagnostics: Gateway sensors of routers that only get their ID after setup,
  are re-applied.** The receiver of the signal `openwrt_router_net_diagnostics_updated`
  was a lambda without `@callback`; Home Assistant therefore listed it in a worker thread
  out. There he called `hass.async_create_task`, which appeared as ERROR after a HA restart
  the log said (“calls hass.async_create_task from a thread other than the event loop”). The
  The sensor was then missing, and because the “calibration in progress” flag remained set, I tried it too
  no more later signal. The receiver is now a `@callback` function and runs in the
  event loop; If the task cannot start, the flag is reset so that
  next signal tries again.
- Tests: `tests/test_diag_dispatcher_thread.py` sends the signal through the real dispatcher
  from Home Assistant and checks thread, created sensor and flag.

## [1.47.0] - 2026-11-21

Network Diagnostics: checks the chain Router → Gateway → WAN → Internet →
DNA and says for each link whether it is healthy, impaired, failed or **unknown**. You
builds on the Enterprise Core from 1.44.0 and uses data that the integration reads anyway,
In addition, measurements from Home Assistant against targets that an administrator has confirmed.
**Off by default**; When switched off there is no observer, no measurement, no socket and
no writes. **No additional router call per poll** in this version. Everyone
Active diagnostics only run after an explicit action by an administrator (manual
Run or regular measurement switched on with confirmed goals). **No new ones
Router rights.** User documentation: `docs/network-diagnostics.md`.

### Added

- **Runtime (`diag_runtime.py`).** One module per HA instance, docked like the Security Center
  (after setting up an entry, released after unloading; an error in it leaves neither
  Setup and unloading fail). Condition `off` / `not_ready` / `ready`; `not_ready` and
  unknown values always have a reason (for example `module_key_missing`,
  `core_unavailable`, `interface_dump_missing`, `no_confirmed_target`), never “healthy”. The
  For each poll, the passive part evaluates the data that the poll provided anyway: the WAN status and
  new, read-only facts from the already existing `network.interface dump` (standard route,
  next hop, DNS server, active interfaces). The dump will **not** be used again
  fetched.
- **Measurements from Home Assistant (`api.py`, “Network Diagnostics” block).** TCP connection,
  DNS query (A) and HTTP retrieval of a “no content” URL, only against ** from the administrator
  Targets set up and only via ID**: external targets must be confirmed, internal targets must be in
  located in a configured internal network, the regular measurement only takes confirmed targets.
  There is no function that accepts a free host. Protection against SSRF
  (`diag_targets.py`): only IP literals and hostnames according to RFC 1123 (no URLs, ports, numerical
  tricks), external targets must be globally routable and confirmed, internal targets must be in one
  configured internal network, loopback never, link-local and metadata addresses only
  network configured exactly for this purpose; what a hostname resolves is resolved again before connecting
  checked (protection against DNS rebinding), internal names never go to an external name server;
  the HTTP request sends no credentials, no cookies, no body and follows none
  Forwarding. Each measurement has a fixed time limit and provides a standardized result
  Codes and numbers, never with an address or reply text. An ICMP target is on the HA side
  skipped (no ping without rights).
- **Chain and states (`diag_chain.py`, `diag_model.py`).** Per link and address family
  `Healthy` / `Degraded` / `Failed` / `Unknown` / `NotApplicable`. There is “No error detected”.
  only if each applicable term has been measured directly; otherwise “partially measured” with the
  List of unknown members. The Internet link only fails if at least two
  failing hard on different reference targets in the same round; a single failing target
  is at most impaired. A measurement by Home Assistant is only considered indirect
  Evidence for a router if it explicitly mentions this router; she never confirms one
  Cause and never counts as coverage.
- **Cause classes (`diag_causes.py`).** `confirmed` / `probable` / `possible` / `unknown`.
  Confirmation requires a direct measurement at the site of the cause; the same abnormality in several
  Routering results in at most `probable`. Common causes (central internet access, path of one
  Segments, shared name server) only link routers that technically depend on it, and
  only findings from the same member and the same address family. Hide or change shortcuts
  no finding.
- **Statistics, Baselines, Value (`diag_stats.py`, `diag_baseline.py`, `diag_score.py`).**
  Mean, jitter, loss and coverage per row in the 1 h, 24 h, 7 d and 30 d windows;
  Gaps (no measurement, reboot, WAN failure while a router is starting up) never flow as
  loss a; a response (REFUSED, SERVFAIL, HTTP except 204) is not a loss. Baselines (EWMA with
  Hysteresis) only learn values below the exit threshold and freeze in the event of a fault
  a; slow drift over several days is recognized separately. Power quality value 0 to 100 out of seven
  weighted components **with coverage and “low significance”**; Components without data
  are considered unknown and never perfect; a network without data has no value.
- **Limited history storage (`diag_store.py`).** `.storage/openwrt_router.net_diagnostics`,
  delayed writing, immediately when unloading. Own quotas: a maximum of 64 router measuring points,
  32 rows for Home Assistant, 8 rows per router, 169 hourly and 31 daily buckets each
  Series, 64 restart gaps. Each quota is separate: a full measuring point does not displace anyone
  others. **Every discard is counted** and shown in the status. A reboot of Home
  Assistant or a router is a gap, not a loss. Rows without buckets and rows
  distant targets release their quota place (counted). Damaged parts start empty,
  an unreadable memory remains as `.bak`.
- **HTTP routes (`diag_views.py`)** under `/api/openwrt_topology/diagnostics`: `overview`,
  `history`, `details`, `settings` (read and modify) and `run`. All with registration. Order
  of checks: User and Administrator, then Panel Access, then Loaded Integration,
  then running module, then (`run` only) switched on module, **only then query and body**.
  Change settings and `run` only for administrators, `run` additionally via the Guard of the
  Cores (active action, rate limit, audit). Body at most 8 KiB and depth at most 3, only
  known keys; Target only via their ID. Errors only carry a fixed message, a code
  and at most field name and reason: 400 invalid, 403 not allowed, 404 unknown target or
  unknown router, 409 off / busy / conflict, 410 integration unloaded, 413 body too big,
  422 Target rejected, 429 Rate limit (with `Retry-After`), 503 Module or core not running.
- **Entities (`diag_entities.py`).** Six fleet sensors (network quality, monitoring
  coverage, active findings, Home Assistant Internet latency, loss (24 h), DNS response time)
  and for each router that already has a device, a binary sensor “gateway accessible”; at most
  6 + N entities, never one per target. They only exist when the module is switched on; Turn off
  removes them from the entity registry. Without data, the value is `None` (unknown), never 0.
- **Two network intelligence incident types (`net_rules.py`, `net_engine.py`).**
  `wan_gateway_changed` (next hop of a router has changed) and `dns_server_changed`
  (the set of its DNS servers has changed), both severity "info", without cooldown, never
  Root. They are only adopted by causes **the same router**: `wan_down` this one
  Router as well as `router_unreachable` and `system_reboot` of this router (only if the
  change after the start of the outage); As before, `lan_unreachable` takes over everything
  his window. A root of another router never takes over, and `wan_down` one
  other routers do not take their events with them. The existing correlation, the thresholds
  (`DEFAULT_SETTINGS`) and the root ranks remain unchanged.
- **Context of a finding (`diag_context.py`).** Configuration changes (Configuration
  Manager) and incidents of the security center **the same router** in the window of 30 min
  are linked as context, at most `probable` and never stronger than the finding itself;
  only areas that can technically explain the class (a missing standard way is a
  Routing problem, no VLAN change). If a source is missing or is off, it stands
  `context_unavailable` with reason, never “no change”.
- **Network Diagnostics panel tab** under Enterprise (after “Configuration” and “Security
  Center"): Overview, history, manual diagnostics and settings for administrators. The
  Tab only reads about the routes above; switched off it explains what the module does without
  Value. The frontend bundle is newly built.
- **Diagnostic download:** new block `network_diagnostics` (conditions, reasons, router and
  target IDs, counters; without address, host or domain). The new address fields of the poll
  (`wan_status.diag_facts`) are additionally blackened; the shared key list
  `DIAGNOSTICS_TO_REDACT` remains unchanged.

### Known limits

- **No tests on the router.** Ping, `nslookup` and `traceroute` on the router are available
  not in this version. All that is available is the interface for this and the check whether a
  Router it could; there is no exporter and **no ACL law** that would allow it.
  The status reports `router_probes: not_available` (`no_executor`).
- **No external target is preset.** Nothing external will happen without confirmed targets
  measured; The Internet and DNS links then remain unknown. Only come from the poll alone
  Router, WAN and route facts. The gateway link of a router could only be connected to one
  Measure measurement directly on the router; That's why the binary sensor "Gateway accessible" is in this
  Version unknown (reason `not_measured`).
- **The detail route does not yet have a view in the panel** (`details` is only readable via HTTP).
- **Targets and area lists are only readable in the panel.** They contain computer names and
  Addresses and are changed via route `settings`, not in the panel.
- **Thresholds are educated guesses, not tuned to real data:** Weights and
  Point tables of the value, thresholds and learning time of the baselines.
- **The existing TCP measurement of the coordinator remains unchanged:** one per poll and router
  Connection from Home Assistant to `8.8.8.8:53` (`ping_ms`). Your cleanup follows in one
  own PR; it is not part of the network diagnostics and is not included in its load.
- **The jitter baseline** is available as a building block, but is not yet affected by the runtime
  fed; Jitter is only in the window numbers and in the value.
- **Not tested** against real routers, real targets or a real Home Assistant instance;
  the tests run without devices and without a network.

## [1.46.2] - 2026-11-21

### Fixed

- **Security Center: Coverage no longer drops when a source is added.** Delivered
  the gateway firewall lines, the coverage fell from 71 to 65% and the cap of the
  Security value from 86 to 82. Two causes, both resolved:
  - Firewall log and DNS log are **fleet sources**: They are considered available as soon as a
    Router actually delivered lines (not just entered them). So far that's what counted
    worst condition of all routers, and access points never provide these lines. Overview
    and log path view now say “from N of M routers” (`coverage.fleet`,
    `log_path.status[].routers_delivering/routers/rate_limited`) and show the same numbers.
    A rate-limited supplier remains “restricted” (`rate_limited`). All other sources
    keep the “worst condition” rule.
  - Restrictions lower the coverage **monotonic**: A factor is not deducted as long as
    one of his expected sources is missing fleet-wide (it is already listed as a missing source
    counted), and all deductions together remain less than half the source share
    (`LIMITATION_SHARE_CAP`). In the observed case, the coverage now increases to 79%
    Lid at 90.
- **Security Center: `fw_inter_vlan` no longer consistently reports `dest_zone_unknown`.**
  fw4 lines never name the destination zone, and the outgoing interface (`OUT=`) was indeed
  read but not used. The target zone now comes out in this order: one
  configured assignment interface → zone (built, today without supplier: the
  Configuration Manager does not give modules read access to saved versions), one
  the rows learned assignment (in the chains `in`/`forward` the prefix zone is the zone of
  `IN=`; limited, only in memory, never remaining above the configured, conflicting values
  unknown) and most recently `subnet_zones`. Rows of the chain `in` with empty `OUT=` do not count
  as an inter-VLAN. No additional router call.
- **Security Center: A private destination outside of `subnet_zones` is no longer considered external.**
  It remains unknown (with `dest_zone_unknown`); only public targets count as external.
- **Security Center: fw4 format confirmed.** Two real line forms (`reject … forward:` with
  UDP and second `LEN=`, `reject … in:` with empty `OUT=` and ICMP) the parser reads;
  `FORMAT_CONFIRMED["fw4_nflog"]` is true, and the firewall detections do not appear in the panel
  more “format unconfirmed” (DNS still). The chain `out` and the judgments remain undocumented
  `drop`/`accept`, TCP flags and the field order in IPv6 (Fixture
  `fw4_kernel_unbelegt.txt`).
- **Security Center: After the module key returns, nothing becomes automatic immediately
  done.** The 24 quiet hours count from the first poll with a key (or from the
  last finding, if that is later); previously the blind time was counted as rest. A
  Starting with the key there immediately doesn't change anything.
- **Security Center: Missing core connection is retried from the poll.** Missing from
  Start the Configuration API or the event registration fails, the poll tries
  the connection again every 5 minutes as long as a core is running. One warning per condition “not
  bound” (without identities), no router call, errors never disrupt the poll.
- **Security Center: Devices that become suspicious without a key will receive their notification.**
  During the first poll with a key, the center gets the information for everything that is still conspicuous
  Device once (only in memory, maximum 256 devices). So far that has collected
  Trust book continued the indicators, but the clue was lost.
- **Security Center: Reserve for configuration and devices.** Of the 50 seats in the class
  “other” is 10 for non-WiFi sources only; Wi-Fi notices occupy at most 40, one
  Wi-Fi Flood no longer blocks drift or device alerts. No repression: a new one
  WLAN notice at full quota is counted (`incidents_wifi_quota_dropped`) and once each
  Hour noted in the timeline. The assignment comes from the detector's data source
  (`from_wifi`); Older versions with more than 40 WLAN information load completely. panel and
  Diagnostics show the WLAN share.
- Diagnosis: `interface_zones` with counters of the assignment (without names), `wifi_incidents`,
  `missed_device_hints`.
- Documentation: Coverage is the proportion of expected **data sources**, not detections.

## [1.46.1] - 2026-11-20

Configuration Manager: Routers that were listed as “incomplete” even though they can do more.
No new contract details, no changes to the core, masking unchanged.

### Fixed

- **The first backup clarifies the archive path.** Leaves the check for an HTTPS entry
  cgi or the SSH way “unchecked” (`not_probed`), a run without a fixed type requires this
  archive. If it doesn't work, the UCI snapshot remains: `uci_snapshot`/`ok`, if any way
  reports “not available” or “no rights”, otherwise `partial`. Before, such a run secured
  still only UCI.
- **cgi archive despite unreadable package list.** With the rpcd right `cgi-io: backup`, but
  If the package list is unreadable, the run requests the archive; the ability `config.cgi_backup` shows
  “not yet checked”, not “available”. Only a real cgi archive run proves it
  (Archive received: available; rejected: its reason), visible from the next check.
  An archive via SSH does not count for this. A noted rejection only applies to the ad:
  The run continues to query the archive, after installing `cgi-io` without
  HA restart; If rpcd confirms the right, a noted rights rejection no longer applies.
- **Missing optional UCI configs** (`sqm`, `mwan3`, `upnpd`, `openvpn`, `ddns`, `usteer`,
  `firewall`, `dhcp`, `wireless` ...) are “not available”, not `uci_failed` and make
  no version `partial`. Cause: ubus reports “not found”, the SSH replacement path was due
  of the host key that has not yet been confirmed, and this lock replaced the response. A
  “not found” from ubus no longer goes to SSH at all; just a real ACL lock
  takes the alternative route and remains a mistake if it fails. `network` and `system`
  it on every OpenWrt router: If they are missing, the run is `partial` (`incomplete`).
- **Run without archive attempt** states the reason for each path: `archive_not_attempted:cgi.<Ursache>`,
  `archive_not_attempted:ssh.<Ursache>` or `archive_not_attempted:requested`.
- **Run with failed archive** gives the reason for each attempt:
  `archive_unavailable:<Weg>.<Fehlerklasse>` (additional for HTTP
  `archive_unavailable:cgi.insecure_transport`); time is running out for the archive as a whole,
  Each path of the chain gets `<Weg>.timeout`. The panel shows them in plain text.
- **SSH port to is not “router unreachable”.** Root on HTTPS, `cgi-io` missing, SSH
  (Port 22) cannot be reached from Home Assistant: The run remains `partial`
  (`unreachable`/`timeout`), but the panel mentions the SSH way instead of “The router was not
  accessible” and the next step is to enable SSH or install `cgi-io`.
- **Host key reason visible.** `ssh_host_key:<Grund>` appears as a fixed code instead
  `**REDACTED**`; only the solid foundations of the core come back, everything else remains masked.
- **Panel “Incomplete”** shows error type, reasons in plain text and next step
  (for example “Confirm SSH host key”; if an unchecked method is used, “Back up now” because
  this run requests the archive).
- **Panel “Checksum”** shows the checksum of the saved content (archive, otherwise
  UCI snapshot) or “–”, never again that of the inventory, which looked the same on all routers.
- **Panel “Reading rights are missing”** only if they are really missing; the archive is running (e.g
  as root via SSH), the ACL offer is described as optional.
- **“Last backup” panel** shows “last attempt: incomplete, <Zeit>” instead of “none yet”,
  if there are only incomplete runs.

### Tests

- New: `tests/test_config_partial_v1461.py` (End-to-End Runtime → Core → real provider,
  only the router API is fake), panel tests `configPartial.test.mjs`; the pin memory for
  SSH Host Keys separates routers strictly by router ID (test, no code change). The solid ones
  Path codes (`archive_not_attempted:…`, `archive_unavailable:…`) come through unmasked
  (test, no code change).

## [1.46.0] - 2026-11-20

Security Center: an observation layer for the network on the Enterprise Core from 1.44.0 and
the network intelligence, client stability and configuration manager modules. It **watches
only**: no blocks, no quarantine, no scans, no firewall change. **By default
off**; When turned off there is no observer, no listener, no socket and no
Writes. **No additional router call per poll.** User documentation: `docs/security-center.md`.

### Added

- **Security Center (`security_center.py`).** One center per HA instance connects the pure ones
  Modules `security_*` with data that the integration already has: network intelligence (as
  Poll Observer: WiFi Rows, NI Events, Uptime, Clients), Client Stability
  (live state for the trust book) and the Enterprise Core (drift events,
  `router.forgotten`, skills, module key). Does the core forget a router before that
  Center is running, the center compares itself with the loaded router registry when it starts; one
  Unknown or unloaded registry does not delete anything. **No additional router call per poll** (test counts the ubus POSTs with and
  without center).
- **Off means off:** without `enabled` the center only reads its memory; no observer,
  no listener, no writes, no events. NI incidents, NI counters,
  Health score and client stability are identical with inactive and active centers
  (Three-run regression test).
- **Own `sec_*` notes** (open/done/confirmed, maximum 100, own counters,
  own events via the core in the security ring). NI incidents are only linked by ID,
  never changed or suppressed; If an open NI incident already covers a finding, it just says
  a linked entry in the timeline.
- **Cap of hints:** maximum of 100, divided into **two fixed odds without
  Displacement between them:** maximum 50 hints from the syslog receiver (firewall, DNS;
  Sender can be spoofed via UDP on the LAN) and a maximum of 50 from all other sources (WLAN,
  configuration change, trust ledger; WLAN findings can be triggered via radio). The
  Class follows from the detector's data source, never from the line content. In a full
  class, the oldest completed clue gives way to this class; open and confirmed
  never removed, confirmed counts. Otherwise only the new note of this class is discarded
  and counted (`limits.incidents_log_quota_dropped` or `limits.incidents_other_quota_dropped`,
  a maximum of one timeline entry per hour per class); the other class remains unaffected.
  Older saves with more than 50 in a class load fully and heal when
  clues are completed; Until then, what counts is `limits.incidents_cap_dropped`
  Total limit fails. The origin (`from_logs`) survives a reboot. events about
  the core for new or reopened clues: a maximum of 20 per 10 min, the rest will be
  counted (`limits.events_throttled`).
- **Re-observed:** A new finding on a confirmed clue that occurred later than 24 h
  comes after the last one, appears as an entry in the timeline, at most once per clue and
  24 h (time on notice, survives a restart); the severity increases, always.
- **Encrypted IDs:** Note, Event and Correlation IDs as well as Dedup Marks that
  stored, sent or output are HMAC values with the module key of the
  Cores and cannot be calculated back using a list of possible MACs. **Without
  The center does not record any information about the module key** (state “not ready”, reason
  `module_key_missing`; Findings only counted, confirming and naming the device results in 409
  `not_ready`). Until then, findings do not set an indicator in the trust book and open indications
  are not done automatically. The poll polls the bound core again every 5 minutes
  after the key (no router call), with a warning per “not ready” state without
  Identities. Older saves load without errors.
- **Drift → Segmentation:** a configuration change in VLAN/Firewall/Interface (areas
  from comparing two saved versions, no router contact) results in exactly one
  Note with reference to the drift ID. A finding shortly after a configuration change is made
  only linked in time, without any statement of cause.
- **Memory** (`.storage/openwrt_router.security_center`, maximum 512 KB, delayed
  Write, when unloading immediately; damaged sections start empty, an unreadable memory
  remains as `.bak`): Settings, Trust Book, Baselines, Masked Clues, Timeline
  (2000 entries / 14 days), Dedup brands. No HA user IDs.
- **Manual actions** (confirm device, set name, notification status, settings) only for
  Administrators via the Core Guard, each audited. No quarantine.
- **Overview:** Score with factors and coverage (without source `None`, never “healthy”),
  Notes, timeline with filters, device list, availability per detection (available /
  restricted / unavailable with reason, “format unconfirmed” for firewall and DNS logs).
  Plain text only for administrators, otherwise pseudonyms. The collector route reports “not
  available” with reason.
- **Syslog Receiver (`security_syslog.py`):** local UDP listener (default port 5514) for
  the remote log of the routers (`logd` `log_ip`/`log_port`). It **only** ties if the center
  is on and the log path `syslog` is selected; otherwise there is no socket. Sender only
  the router registry (IP literals of the management addresses, no DNS resolution, ambiguous
  addresses excluded); Foreign senders are discarded and counted. Lines over 2048 bytes
  are truncated, token buckets per sender and total as well as a buffer with at most
  4000 entries limit memory and CPU (all counted). Lines never appear above
  from DEBUG in the log and are never saved unfiltered. A bind error (port occupied,
  no authorization) makes the source “unavailable” with reason, the setup continues;
  a new attempt every 5 minutes from the poll. Does a router lose lines to a rate or the
  full buffer, its firewall and DNS detections are up to 5 minutes after the last
  discarded line “restricted” (`rate_limited`), with restriction in the security value and
  lower coverage. Changing the log path closes the socket;
  The shared Deduper filters resent lines. Limit: UDP senders are on the LAN
  spoofable, the list filters noise, it does not authenticate a router.
- **HTTP routes (`security_views.py`)** under `/api/openwrt_topology/security`, all with
  Registration: Overview (with filters), notice details, availability of detections and
  Read settings (administrators; other users only with the panel open for everyone,
  then with pseudonyms and the subnet assignment only as a number); Change settings
  (here the center is switched on), confirm or name the device and note status
  set only for administrators. Confirm and name the device (`/devices/confirm`).
  (`/devices/name`) wear the MAC in the bodysuit, never in the path. Strict testing of queries and
  Body (known keys,
  Types, ranges, maximum 4 KiB, JSON nested too deeply is 400); Mistakes only contribute
  a fixed message, a code and at most a field name and reason. A rejection by the
  Guard of the core is 403 `authorization_denied` without information about the core.
- **Fleet Sensors (`security_entities.py`):** Safety value, active and critical
  Security notices, unconfirmed devices, firewall log entries and WiFi login errors
  the last hour, coverage of detection. Values only from the center (no router calls,
  updated via signal); without supplying source `None` (unknown), never 0, even for active
  and critical notes; if the center is not ready (no module key), all seven are
  Sensors unknown. Value and coverage only count loaded routers; the clues and
  Baselines of an unloaded router remain saved. The sensors are only available
  center switched on; Turning it off removes it from the entity registry.
- **Panel tab “Security Center”** under Enterprise (next to “Configuration”) with the areas
  Overview, timeline, devices, detections and settings as well as the detail of a
  Notes. The tab only reads about the routes above; Only administrators have write buttons.
  With the center off, it explains what the center does and doesn't do. Confirm device and
  Set notification status ask once before sending; The tab shows without a module key
  “Not ready”, never “no findings”.
- **Diagnostics:** new block `security_center` at the end (counters, states and reasons only;
  masked and redacted, no MAC, address, hostname, user ID or key).

### Notes

- **Off by default.** Activate in the panel under Enterprise → Security Center (only
  administrators). There is no options dialog and no service for it.
- **No new router rights.** The ACL remains unchanged; the Security Center writes
  nothing on a router. The user sets up the log transmission from the router (`log_ip`) himself
  (Commands and return path in `docs/security-center.md`).
- **Firewall and DNS findings do not mark a device** in the trust book: mention their log lines
  an IP address, and there is no IP → MAC lookup.
- **No plaintext DNS names** on DNS hints; There is no setting for this (the
  The previous option `keep_dns_names` is removed, a save with it continues to load).
- **The Collector path is not yet available** (`log_path: collector` reports “not
  available”). Firewall and DNS detections require the syslog route; their log formats are
  unconfirmed on real devices.
- **Not tested** against real routers or a real Home Assistant instance; the tests
  run without devices.

## [1.45.0] - 2026-11-19

Configuration Manager: Configuration backup for OpenWrt routers in Home Assistant, on which
Enterprise Core from 1.44.0. **Off by default** (Option `config_backup_enabled` per router);
with backup turned off there are **0 additional router calls**, no new file on the
Disk and no changed `unique_id` or entity ID. User documentation: `docs/configuration-manager.md`.

### Added

- **Backups with versions:** one recoverable archive per router (`sysupgrade -b` format,
  via the LuCI endpoint `cgi-backup`, otherwise via SSH as root), a normalized
  UCI snapshot for comparisons and a package and system inventory. Router without archive path
  only get the snapshot. Dedup over the content hash, retention 7 daily/4
  weekly / 6 monthly, protected versions, checksums (core).
- **Schedule:** daily run at the set time with a fixed offset per router (up to
  59 min), one run at a time (parallelism 1), catching up after HA start, one follow-up attempt after
  15 mins; Additionally, a backup 300 s after a detected release change.
- **Drift detection:** Comparison of the current UCI status with the reference version, areas
  and risk levels, critical for management IP, VLAN, firewall, SSH access, uplink and
  web management; confirm or mark as known, never automatic reset;
  “not comparable” is its own condition. Automatic test after 5 minutes of debouncing,
  no more than once per hour, no more than 4 drift versions per router per day.
- **Diff View:** added/removed/changed, by area and risk, secret values only
  as “changed”.
- **Restore check:** Compatibility (blocking: different board, different switch model,
  invalid archive, incorrect checksum), preview and risks, instructions for manual
  Recovery and a checklist afterwards.
- **Panel:** Enterprise → Configuration (administrators only): overview, router detail,
  Versions, drift, comparison, export with release, access (SSH pin, ACL offer).
- **Sensors per router:** `config_last_backup`, `config_backup_status`, `config_versions`
  (diagnosis) and the binary sensor `config_drift`.
- **Service `openwrt_router.create_config_backup`** (`device_id`, optional `note`) with
  response per router; intended as a step before a firmware update (the integration does not have one
  own update path).
- **Options** `config_backup_schedule` (`daily` / `off`, default `daily`),
  `config_backup_time` (default `03:30:00`) and `config_drift_check` (default on), visible only,
  if the backup provider is logged in or the backup is on.
- **Diagnostics:** Block `config_manager` without snapshots, diffs, notes and user IDs.

### Security

- **Administrators only:** all routes of the manager (403 for everyone else, even with open
  Topology panel), `Cache-Control: no-store`, user IDs only as a pseudonym.
- **Masking on the server** for responses, logs, events and diagnostics; Secret values
  are only available in the snapshot as salted HMAC test values.
- **Archive check without unpacking:** Paths, symlinks, size and ratio limits (maximum
  16 MiB compressed, 64 MiB unpacked, 5000 members).
- **Export only with approval:** Application, confirmation, exactly one download per approval (15 min
  valid), newly calculated checksum before delivery, entry in the audit log.
- **File** under `<HA-Konfiguration>/openwrt_router/config_backups/` (folder `0700`,
  Files `0600`), never under `www`; nothing goes to external services.

### Notes

- **Off by default.** Activate per router in the options (`config_backup_enabled`).
- **New router rights only on offer.** The ACL level `config_backup_read` (`cgi-io: backup`,
  `uci`, `rpc-sys: packagelist`, all reading) is only offered when backup is switched on and
  only written to the router after express individual approval from an admin. **She gives
  Home Assistant Read access to all router secrets.**
- **No automatic recovery.** The integration does not affect a router
  back; You do the restore manually (LuCI or `sysupgrade -r`) and is not
  automatically reversible.
- **Archives contain Wi-Fi passwords, keys and password hashes in plain text.** None of our own
  encryption; Encrypt HA backups.
- No migration necessary: ​​existing `unique_id`s and entity IDs remain; the manager hangs himself
  not in the poll (`coordinator.py` is unchanged).

### Security

- **Host key pinning for the manager's SSH:** Archive via `sysupgrade`, `uci show` and
  Package list only runs via the core's pinned SSH path (first key pending until
  confirmation, different key rejected); Error class `denied` with reason `ssh_<grund>`.
- **Route pseudonyms with module key:** User pseudonyms in the route responses
  are salted with the derived module key of the core.

### Known limitations

Detailed in `docs/configuration-manager.md`, Section 13.

- SSH of the manager only with a confirmed host key: no archive until confirmed in the panel
  and no UCI data via SSH.
- Retention size limit (Core): a good planned release may drop earlier than necessary.
- Dedup requires byte-equal files in addition to the content hash (Core since 1.44.0).
- The warning “not enough space on the router” from the restore check does not appear (the free
  space is not read).
- No deletion in the panel, description only when creating, no comparisons between routers,
  Shares are lost during an HA restart.
- Runtime and size of a real `sysupgrade -b` were not measured on devices.

### Enterprise Core Addendums (from PR #56, now in 1.45.0)

#### Added

- Enterprise Core: Modules get their own, derived key
  (`api.async_get_module_key(module, purpose)`, HKDF-SHA256 from the
  installation key); only for modules with registered event prefix, never in log,
  Diagnosis or event. It separates modules against accidents, not against hostile code
  same process.
- Enterprise Core: `pseudonymise_identifier` / `pseudonymise_fields` replace MAC, IP,
  Hostname, SSID, BSSID and client identifiers through stable pseudonyms (`mac_…`, `ipa_…`,
  `hst_…`, `ssd_…`, `bss_…`, `cli_…`) under a module key.
- Enterprise Core: Modules can mark their own events as security-relevant
  (security audit) and register your own event types as requiring an audit (never
  summarized); `register_event_prefix` returns a remover.
- Enterprise Core: two new bugs for modules, `RateLimitedError` (`rate_limited`,
  with `retry_after`, repeatable) and `SafetyRefusedError` (`safety_refused`, with
  `reason`, not repeatable). Both error classes never end up in saved ones
  Version data.
- Enterprise Core: new guard class `active` for actions on the router or in the network
  do something without changing the configuration (scan, ping): users need admin,
  no release, audit in the general ring, optionally with rate limit per router
  (`rate_limited` with `retry_after`); the limit only applies to known routers, one
  Invented router ID is rejected (`unknown_router`) and may exceed the limit of a real one
  No more resetting the router. Modules can be read sensitively as
  Admin-required user registration (`sensitive_read=True`).
- Enterprise Core: Core events have five optional fields for modules:
  `client_ref` (only as pseudonym `cli_…`), `confidence`, `classification`,
  `incident_ref`, `radio_id`.

#### Changed

- Enterprise Core, Masking: Names a record its field in multiple name fields
  (`key`, `name`, `field`, `param`, `parameter`, `setting`), are all checked; a
  secret name masks the values regardless of the order (contract #114).
- Enterprise Core: Require drift check, restore dry run and backup check
  a user admin rights, like capture and comparison; the rejection is in
  Security audit. The backup check always needs an actor; without him she will
  rejected (`actor_required`) instead of running unchecked (security check of PR #56).
- Enterprise Core: Masking shows identifiers under a few names such as `rule_key` or
  `translation_key`, but only in strict form (core ID or short slug in
  lowercase letters); everything else underneath, including nested data, remains masked.
  `client_key`, `device_key`, `router_key`, `radio_key` and other names found elsewhere
  are a key, are completely masked again (security check of PR #56).
  Counters show numbers only if their name does not contain a secret word: `pin_total`,
  `otp_total` or `auth_failures` remain masked as before, `wan_failures` is readable.
- Enterprise Core: Security-relevant module events have a security audit
  own quota (100 per module, 500 for all modules) and never displace entries from the
  Core; a flooding module loses its own oldest entries (counted once in
  Log), not that of another module.
- Enterprise Core: The user pseudonym (`usr_…`) in the core event persists across reboots
  immediately as soon as the installation key exists. Without a key it's ever run
  random; This is in the log and in the counter `bus_salt_ephemeral`.
- Enterprise Core: The developer contract now describes what the code does (Read about
  the guard, module names and capability prefixes, all reserved prefixes in one
  Table, fleet identifier `-`). `registry.get("-")` also says `fleet: true`.

## [1.44.0] - 2026-11-18

Enterprise Core: an internal foundation for later modules (configuration backup,
Security Center, Network Diagnostics, WiFi RF). Not a new entity, not a changed one
`unique_id`, no changed device or entity ID, no new config entry version and
**0 additional router calls per poll**. **Visible:** Core events
(`openwrt_router_core_event`) appear in the logbook once at the first start
`router.registered` per router and in the recorder. A bug in the new code doesn't allow a poll or that
Setup of an entry fails, it is logged. User documentation: `docs/enterprise-core.md`.

### Added

- **Stable router ID** (`rtr_…`) for each config entry, regardless of IP and hostname
  Fleet Registry (Store `openwrt_router.router_registry`). Identity from data provided by the
  Poll gets it anyway: IP change, hostname change and factory reset keep the ID;
  Same hardware in two entries is reported as *suspected duplicate*, never
  merged; Only an admin can take care of a replaced or newly created router
  explicitly (adoption).
- **Capability detection** per router (`transport.*`, `data.*`, `stream.*`, `pkg.*`).
  the poll data, reevaluated only if there is a change. New in 1.44: `rf.txpowerlist`,
  `rf.survey`, `rf.scan` from the distributed rpcd ACL (with plain v8: `rf.scan`
  available, the others `permission_denied` with the missing rights; ACL unknown:
  `unknown` with reason). Modules can report their own capabilities under their prefix
  (`security.`, `diag.`, `rf.`, `log.`).
- **Configuration API v1** (`async_get_configuration_api(hass, version=1)`) for modules.
  **Without backup engine:** No provider is built in; all `config.*` capabilities
  remain `unavailable` until a provider is installed, and the core never calls for it
  the router.
- **Option `config_backup_enabled`** (default off). Off means: `config.*` is
  `disabled`, the provider is never called, the ACL level `config_backup_read` is
  rejected. The switch only appears in the options when a provider is installed
  is on (or while it is on).
- **Approvals (approval gate):** critical actions (export, deletion, distribute ACL,
  Confirm/reset SSH pin, key reset) for admin users only, with
  Request, release and one-time execution tied to router and checksum.
- **Audit log** with two rings (general 1000, security 500 entries, 90 days),
  HA bus event, Dedup with repeat counter; Events only carry IDs, counters and
  fingerprints.
- **Version storage** for later configuration backups: GFS retention (7/4/6),
  Size limits, checksums, sweep at startup. Manual and `pre_*` versions are available
  never thinned out; it states the size limit in case it needs to be removed. Dedup only at
  byte-equal artifacts (sha256 of the core). When removing an entry
  its versions moved (audited) to `removed/<router_id>/`.
- **Staggered rpcd ACL v9, as an offering only:** nothing is written automatically. A
  Admin applies for the levels, sees the difference and risks, approves; then he secures it
  Core writes the old file, restarts rpcd, checks the capabilities again and
  records command and return route on the security ring. A distributed tiered ACL
  persists across HA reboots (`ensure_acl_respecting_offer`, without additional
  router call).
- **Pinned SSH** for the config path and ACL distribution via SSH: own store
  per router (`openwrt_router.ssh_host_keys`, private, atomic). No silent TOFU: a
  Host key seen for the first time becomes *pending* until an admin confirms it
  (`ssh_pin_confirm`); a different key is always rejected and audited;
  Reset only via `ssh_pin_reset`. The poll's existing SSH fallback remains
  unchanged.
- **Panel:** Navigation entry “Enterprise” with sub-tab container; he stays
  hidden as long as no module registers a tab.

### Migration

Nothing to do. No ID changes; existing entries receive their router ID
next start without router contact. New stores: `openwrt_router.router_registry`,
`openwrt_router.audit`, `openwrt_router.config_catalog`,
`openwrt_router.ssh_host_keys` (the installation key
`openwrt_router.installation_key` only when a provider needs it).

### Fixed

- **Mobile phone: bottom bar can be used again.** The header was below 420 px
  closed, empty detail view (“Details ×”) above the new one
  Toolbar and intercepted every tip. The closed detail view is
  now invisible and no longer accepts tips; open it sits above
  the bar. Unchanged on the desktop.
- **Save display after start:** until the first save (up to 5 min
  after starting) the stability settings say “not yet
  saved” instead of “–”.
- **German numbers also in the footer** and everywhere where data rates and
  Amounts of data are available (traffic, detailed view, connection tooltip):
  “5.0 Mbps”, “8.9 GB”.
- **Screen reader:** the icons in the sidebar say their number again,
  e.g. B. “Diagnosis (3)”.
- **Detailed view on the cell phone:** no longer accepts tips when closed
  If the screen height is small, the “×” remains completely visible.

### Security (checking the Enterprise Core before release)

- **ACL levels:** optional levels may only have read permissions that are exactly released
  included (Allowlist, no patterns like `*` or `fil?`, files read only under
  `/proc/net`, `/sys/class/net`, `/sys/class/ieee80211`); the offer shows the admin
  any right, not just a checksum.
- **Pinned SSH:** on first contact, no password is sent to the router before the
  Host key is confirmed; the output is limited (abort with message instead
  unlimited storage).
- **Approvals:** Open applications are limited per user and in total; expired
  Applications and restore plans release their data.
- **Audit:** Data is masked before saving (also escapes JSON, URL encoded
  and disguised names); Dedup window limited; the “Configuration backup” option
  is audited when switching; the diagnostics only show user IDs pseudonymously.
- **Memory:** the startup sweep does not follow links/junctions; a replaced one
  Installation key reports a repair notice; hostile ACL JSON from
  Router (too big, too deep) is counted instead of thrown; Backup names collide
  no more.

### Fixed (Enterprise Core)

- setup_retry does not resweep memory on every attempt; the release only writes
  changed stores.
- A broken store under real HA (renamed to `.corrupt.*`) is considered
  failed loading; Version files remain as long as the index
  was restored.
- `backup_recovered` even after a deduplicated success and after a reboot.
- Capabilities: known → unknown → otherwise known reports the change.
- Setup: if the ACL was not written, the error states the reason (tiered
  ACL kept / ACL not readable / already current).

## [1.43.1] - 2026-11-17

Pure panel corrections on the *Diagnostics → Stability* tab; no new ones
Router queries, entities and sensor values unchanged.

### Fixed

- **German numbers in the entire tab.** All numbers (list, detail,
  AP comparison, settings, recommendations) run via an auxiliary function
  with decimal point: “5,404 aborts” becomes “5.4 aborts/100 h”, off
  “Memory: 0.11 MB” becomes “0.11 MB”. Rates have one decimal place and
  the unit “/100 h”, signal whole dBm, counter whole numbers.
- **AP comparison in ranked order.** The list came by internal AP ID
  sorted, but the rank number counts according to the fewest aborts ever
  100 client hours; the list now follows rank. APs with too little data
  (less than 10 client hours) are then sorted by name with “–”.
- **Settings:** Score weights and class boundaries overlap on the desktop
  no longer; Each field is under its label in its cell.
- **Client list:** Header on the desktop (name, access point, status,
  Score, availability 24 h / 7 days, reconnects 24 h, last problem,
  Data coverage, trend) and a separate trend column from the same values
  like trend sorting, with text for screen readers; “–” means too little
  Data. The last problem is shortened with “…” if there is not enough space (full
  text in the tooltip) and no longer overlaps the neighboring column.
- **Narrow list:** the client list changes according to its own width
  (below 820 px) to maps, even with the HA sidebar open or half
  Browser window.
- **Reconnects without aborts** are not a contradiction: the detail says now
  next to the number, that reconnects come from the router log and are short
  New registrations do not end a session.
- **Mobile phone:** below 760 px the six filters are behind one
  “Filter” button (shows how many are set); below 420 px the
  Page navigation to the bar at the bottom so that *Diagnosis* remains accessible.

## [1.43.0] - 2026-11-17

### Added

- **All key figures in client detail.** Now also observed for each period
  Time and measurement gaps, interruptions per class, signal Ø / Min / Max, average
  TX/RX rate, failed login, association and DHCP disconnected,
  Reason for last termination, roaming in and out, **medium
  Session duration** and the *proportion of measurement points with known IP*. One sentence
  under the numbers says that availability is the observed WiFi registration
  is, no end-to-end accessibility.
- **Noticeable events:** one number per period from aborts with errors
  or for no reason, fluttering and failed login, association and
  DHCP (definition in `docs/client-stability.md`).
- **Real last 60 minutes.** The 1 hour window is now the actual one
  last hour instead of the current hour. After a restart says
  the panel *no data since restart* or *signal and log values only since …*.
- **Rough course for 7 and 30 days:** the shares per hour or day
  online, offline, measurement gap (hatched) and unknown, never as offline
  shown, with cancel markers per section; Note *exact times
  only for 24 hours*.
- **Diagram aborts and reconnects** as real bars (1 hour each 5 minutes,
  otherwise every hour or day).
- **Diagram “AP change/roaming”:** colored stripes for each access point and
  Ribbon, markers for change and flutter, legend with AP name.
- **Table:** Sorting by access point, availability 7 days, trend and
  Availability descending; the *last problem* column also shows
  failed login, association and DHCP.
- **AP comparison** also shows registration errors and roaming in/out
  100 client hours, the proportion of weak signals and the clients with
  Infrastructure demolitions.
- **Score weights and class boundaries in the panel** (*Settings*, only
  Admins): Weights 0-100, at least one over 0, limits strict
  descending, button for default values.
- The last SSID per client is saved (maximum 32 characters); the
  SSID filter works even after a restart.

### Changed

- The *Check WiFi coverage* recommendation now comes from **4** instead of 10
  Problem aborts every 24 hours (with at least 30% weak signal).
- The 24-hour window remains aligned to hours (23 full hours plus the
  ongoing); the answer states the real beginning (`stats.start`).
- In the 24-hour timeline, the time before the first is saved
  Connection change now from this change or the current state
  derived rather than appearing unknown. A measurement gap remains
  measurement gap, even if a termination is backdated to its beginning.
- Immediately after a restart, reconnects, registration and roaming count
  1-h score only proportionally (event memory starts when loading); in
  They fall out completely in the first 18 minutes.
- A client with a changing private MAC remains its own client for each MAC;
  this is now tested and documented.
- **Last** (developer PC): unchanged per poll (1000 clients, best run
  about 9 ms, like 1.42.0). The storage file grows by about 30-35 bytes each
  Client for the SSID (1000 clients: 735 kB → 770 kB). Sort by
  7-day availability or trend costs for 150 clients × 30 days
  0.33–0.37 s for the first call per hour, then about 0.05 s. That
  Panel bundle grows by 12.2 kB.
- Saved data from 1.42.0 is read without loss; 1.42.0 reads
  also files from 1.43.0 (return possible). Entity IDs remain the same.

## [1.42.0] - 2026-11-17

### Added

- **Client stability (Beta).** A long-term history per WLAN client: how
  Is the device stable, since when, on which AP, and is it related to the device or
  on the net? **No additional router calls:** no new ubus query,
  no SSH, no file reading or executing, **no ACL change**. The
  Data comes from the client lists and log lines that the Network
  Intelligence evaluates after every poll anyway. In detail in
  `docs/client-stability.md`.
- **Condition with tolerance.** Each MAC `online`, `grace`, `offline` or
  `unknown`. Normal roaming is not a disruption, nor is a short absence
  (offline only after 2 polls and at least 150 s in no list). A
  AP failure or a poll gap is a measurement gap, never offline. Any termination
  gets a class from the log reason (`error`, `inactivity`, `leave`,
  `unknown`, `infra`); Aborts during a network intelligence root
  on the client's router count as `infra` and do not solve any of their own
  Alarm** off. For port roots (uplink off, port flap) this only applies to
  Routers whose crashes were linked by Network Intelligence (behind
  the port, or the owner when flapping his own uplink port), never for
  the gateway with a fluttering WAN port. A channel change marked
  The entire router, not just the affected radio, for 300 s.
- **Stability Score** 0-100 from seven parts (Aborts 30, Reconnects 15,
  Session Duration 15, Signal 20, Login 10, Roaming 5, Recurring
  Pattern 5) with classes *very stable* to *critical*. If there is too little data
  the score is unknown, never 100. Clients can be considered *sleeping*
  marked (inactivity then costs nothing).
- **Patterns and Recommendations:** Aborts at the same time of day, worse
  losing signal, problems only on one AP; Recommendations as
  Observation, hypothesis or confirmed, always with the measured values. text only,
  no action on the router.
- **AP comparison** per router and band over 24 hours / 7 days / 30 days, all values each
  100 client hours.
- **Tab “Stability”** under *Diagnostics* in the topology panel: Client table with
  Filter, detail with timeline, signal and availability history
  (1 h to 30 d), AP comparison and settings. Only loads when the tab is open
  at most every 60 s.
- **Sensors only for selected clients** (maximum 25, selectable in detail):
  Stability score and connection quality (on), reconnects 24 h,
  Connection duration and last termination (off). Without selection, none arise
  Entities.
- API routes `/api/openwrt_topology/intelligence/clients`, `clients/{mac}`,
  `clients/aps` and `clients/settings` (same access rules as the
  Network Intelligence routes, change for admins only).
- Diagnostic download: Section `client_stability` with numbers only (clients each
  State, memory size, shortened entries) without MAC, IP or hostname.

### Changed

- **Additional load in Home Assistant** (measured on a developer PC):
  One run through the client list and new log lines for each poll and router,
  with 1000 clients under 20 ms (best run 9 ms). A new file
  `.storage/openwrt_router.client_history`, default limit 3MB (1-8MB
  adjustable), written at most every 300 s; 150 clients × 30 days, all
  always online, results in 2.5 MB, writing then takes about 22 ms. This
  Panel only costs with an open tab: with 150 clients the table costs 0.26 s
  first retrieval per hour, then 0.11 s. At the limit of 1000 clients
  The first table query per hour blocks the event loop for around 1.4 s,
  the AP comparison 0.65–0.85 s, the first saving with shortening takes about 0.5 s.
  The panel bundle grows by 28.9 kB.
- The reconnect count of the v1.36 sensor `unstable_clients` (Connect
  within 300 s of a disconnect on the same router) remains unchanged; the stability view is the only thing that counts
  Reconnect events from the router log. Both numbers can change
  differentiate.

## [1.41.0] - 2026-11-17

### Added

- **Near real-time WiFi events (Way D).** The router log is now displayed at
  read every poll instead of every second one; WiFi events reach the
  Network Intelligence no more than one poll later (default 60 s). None
  Push stream, no new type of router calls, **no ACL change**
  (`log read` from ACL v6 is sufficient). Because `log read` every poll is now running instead
  Every other router, there is about one ubus call every two polls;
  on quiet routers the amount of logs read approximately doubles.
  Detailed in `docs/realtime-rca.md`.
- **Reasons for separation.** Each WLAN log line carries the category of yours
  802.11 Reason Codes (`radio`, `security`, `ap`, `inactivity`, `client`,
  `unknown`) and the code. Separations of categories `radio` (for example
  “missing ACKs”) and `security` are reported as an event with possible causes
  saved; Reconnect storms name the categories seen.
- **Cause level `cause_level`:** `confirmed`, `likely`, `possible` or
  `unknown`. *Probably* only with confidence ≥ 0.7 **and** at least two
  independent sources (log, poll, usteer, topology, fleet, neighboring clients,
  root connection); one source alone is at most *possible*. The stage
  is derived, not saved. New to the HA event
  `openwrt_router_incident_event` (field `cause_level`), in the Incident API
  and in the diagnostic download (`active_by_cause_level`).
- **Port flap as root.** A flapping uplink port (`lan_port_flap`)
  explains the AP crashes behind it: mass separations,
  Reconnect storms, clients with no IP and DHCP errors after connecting.
  He doesn't explain login errors, tape and roaming jitters; they stay
  own incidents and report back. The port of one flutters
  Neighboring router, the cause is only via a path seen via LLDP
  confirmed, otherwise hypothesis. If an AP's own uplink port flutters,
  The aborts on this AP are always considered confirmed, even if its uplink
  is only derived (the measurement is on the same router); for routers behind
  The LLDP rule applies to him again. A port that flutters for a long time only explains things
  Aborts close to one of his flaps (±60 s each). An uplink failure above
  remains the root.
- **Comparison with the neighboring clients.** A client with reconnects is included
  compared to the other clients on the same radio. At least three remain
  quiet, `client_side` (the device itself) is at the front and the
  AP power supply is off the list.
- **Recommendation per cause.** The incident API provides `recommendation_key`
  (`rec_<ursache>`); the panel shows the German text, the English texts
  are in `docs/realtime-rca.md`. Just text, no action on the router.
- **Log age in the diagnostics tab.** Per router “Log 40 s ago”, “Log: none
  Read permission” or the error with the time of the last good read
  (`summary` supplies `log` for each router).
- **Log gap after read errors.** Can read the log again after errors
  and if the router reports lost lines, exactly one is created
  `system.log_gap` event with `gap_s` and `missed`.
- Scenario suite `tests/test_net_rt_scenarios.py` and
  `tests/test_net_rt_log.py`: all twelve scenarios of the plan with test names
  documented.

### Changed

- usteer is read at its own pace every second poll from poll 3 onwards
  (`USTEER_READ_INTERVAL_CYCLES = 2`); Previously it only ran in polls without
  Log reading and would have been silent with the log for every poll.
- “Probably” now requires two independent sources; an incident that
  previously considered *probable* may appear *possible*.

## [1.40.0] - 2026-11-16

### Added

- **Network Intelligence (Beta).** From the data that integrates anyway
  queried, events, incidents with causes and a health score are created
  Router and for the entire fleet. **No additional router calls:** none
  new ubus queries, no SSH commands, no ACL change (ACL remains v8).
  Detailed information in `docs/network-intelligence.md`, overview in README.
- **Events.** New log lines (WLAN, DHCP, DFS, System) and changes
  between two polls (port link, WAN, restart, CPU…) become events
  with category, severity and origin (`observed` measured, `inferred`
  derived). For each router, the engine remembers the log position: lines from the
  Gaps after a restart are made up, possible losses are reported
  `system.log_gap` event.
- **Infrastructure Incidents:** `router_unreachable`, `lan_unreachable` (all
  Router away at the same time), `system_reboot`, `system_cpu_high`, `system_ram_high`,
  `system_service_restart` (dnsmasq, odhcpd, wpad, hostapd, network),
  `system_clock_skew`, `system_conntrack_jump`, `lan_port_flap`,
  `lan_port_speed_drop`, `lan_port_errors`, `lan_port_load`, `lan_uplink_down`,
  `lan_lldp_change`, `wan_down`, `wan_unstable`, `wan_ip_changed` (WAN only on
  WAN gateway), `dhcp_pool_full`, `dhcp_conflict`.
- **WLAN Incidents:** `wifi_reconnect_storm`, `wifi_auth_failures`,
  `wifi_auth_wave` (fleet-wide, various clients), `wifi_mass_disconnect`,
  `wifi_no_ip`, `wifi_dhcp_after_connect`, `wifi_band_flapping`,
  `wifi_roam_flapping`, `wifi_weak_clients`, `wifi_radio_change` (DFS, newer
  channel, CAC error).
- **Alarm logic per incident type:** Debounce, hysteresis, cooldown with
  Reopen (`reopen_count`), auto-resolve after 1800 s without new receipts,
  Status `active`, `resolved`, `acknowledged`, `ignored` (default 7 days).
- **Root cause and correlation.** From LLDP and trunk port mapping
  a router tree is created; Subsequent problems become their root
  (`lan_unreachable`, `router_unreachable`, `system_reboot`, `wan_down`,
  `wifi_radio_change`, `lan_uplink_down`, `wifi_mass_disconnect`) as children
  assigned. Each cause only contributes to `cause_status`: `confirmed`
  Measurement data, otherwise `hypothesis`; a link over a derived one
  Topology edge has at most confidence 0.6.
- **Health Score** 0-100 per router over five areas (WLAN 30, System 25,
  LAN 15, WAN 20, DHCP/DNS 10) with coverage; under 50% coverage
  `unknown`, never 100 if data is missing. Fleet score by coverage
  weighted.
- **New entities per router:** *Network health* (`{entry_id}_net_health`),
  *Active incidents* (`_incidents_active`), *Wi-Fi reconnects (1 h)*
  (`_wifi_reconnects_1h`) and *Wi-Fi authentication errors (1 h)*
  (`_wifi_auth_errors_1h`, both with AP interfaces only), *WAN reconnects
  (24 h)* (`_wan_stability`, without WAN off by default), binary sensor
  *Critical incident* (`_incident_critical`), switch *Maintenance mode*
  (`_maintenance_mode`). **Fleet** (without device, once per HA instance):
  `openwrt_router_fleet_net_health`, `openwrt_router_fleet_incidents_active`,
  `openwrt_router_fleet_incident_critical`.
- **HA event `openwrt_router_incident_event`** exactly once per root incident
  and status (`opened` after 90 s settle time, `reopened`, `resolved`).
  `warning` (adjustable), never for children. Fields `state`, `incident_id`,
  `type`, `severity`, `confidence`, `cause`, `cause_status`, `scope`,
  `routers`, `entry_ids`, `device_id`, for client incidents `mac`. Logbook text
  for the event.
- **Maintenance mode** per router (switch) and for the fleet (1/4/24 h in
  Panel): Events are saved marked, no incidents, none
  HA events, no score deduction, no straggler alarms.
- **Tab “Diagnostics” in the topology panel:** Overview, incidents (with
  Follow-up problems, evidence, cause level and recommendation), timeline with filters
  (router, category, severity, period), WLAN, infrastructure,
  Settings. Warning symbols on the router nodes of the topology open the
  Diagnostics of the router, also on the cell phone. Acknowledge, Ignore and Reactivate
  only as admin.
- **API routes** under `/api/openwrt_topology/intelligence/`: `summary`,
  `events`, `incidents`, `incidents/{incident_id}` (GET, POST status) and
  `settings` (GET, POST). Read like the topology snapshot, write only
  Admin.
- **Settings** (thresholds, weights, penalty points, exceptions for MACs,
  SSIDs, routers and incident types, retention, event limit,
  `notify_min_severity`): readable in the panel, only admins can change; strictly checked
  (Lists a maximum of 200 entries of 64 characters).
- **Persistence over HA reboots:** a store file for all routers
  (`.storage/openwrt_router.intelligence`), write at most every 300 s,
  Upper limit 1.5 MB (oldest events capped first), default 30 days and
  3000 events. An unreadable file is previously after
  `openwrt_router.intelligence.bak` copied. When removing a router
  his data will be deleted.
- **Diagnostic download** added a section `intelligence`: only
  Counters, Types, Times, Score, Coverage and Maintenance Mode, no MAC, IP,
  Hostnames, SSIDs or router names.

### Changed

- **Topology panel shows stale data.** Clients and connections one
  Routers that were not reachable when last accessed appear grayed out
  with the note “Data out of date – router not accessible”.
- **Parallel LLDP connections visible.** Sees LLDP between two routers
  multiple links, the AP map shows an “N×” badge; Detail view and
  Tooltip names the other ports.
- **Gateway selection with several or no gateways.** The panel no longer accepts
  the first router on the list, but prefers accessible gateways
  connected WAN, then the smallest router ID. All other routers remain as
  AP visible.
- **Topology Snapshot:** Router nodes carry `entry_id` and `incidents`
  (counted root incidents by severity), `meta.intelligence` den
  Fleet score and coverage. Without the engine running, the snapshot remains
  as before.
- **Unloading a router entry:** The fleet entities pull initially
  After unloading, they move to the next router entry and keep their entity IDs.
- The “Alarms” tab remains next to “Diagnostics” for the time being.

### Fixed

Found in Network Intelligence reviews before the first release and
fixed:

- A router behind a failed router will only be considered as its
  Follow-up problem if it fails at the same time; a
  accessible router refutes the link.
- A follow-up problem that remains open after the end of its root is counted
  their subsequent window itself (score, counter, HA event) instead of up to one
  To remain invisible for an hour, but only with your own new evidence after
  After window. Without new evidence, it remains silent until it dissolves itself;
  So it no longer reports as “new” with the cause being a long time ago
  fixed root. After another hour it is detached from the root.
- If a failed router is reloaded, the routers behind it will remain
  silent until they are released from him after an hour instead of a few minutes
  to be reported later as new problems.
- MAC exceptions with hyphens (`02-00-5e-10-00-01`) now work; MACs
  are stored uniformly as `02:00:5E:10:00:01`, already
  saved settings.
- Fleet incidents (`wifi_auth_wave`, `lan_unreachable`) now lower the
  fleet score; the router scores remain unaffected.
- Ignoring a reported incident sends `resolved`
  `reason: ignored`, so that automations waiting for the end do not hang
  stay. The event has the new field `reason`.
- The duration of an ignored incident ends as soon as its condition is over,
  instead of continuing to grow.
- The error message of the event query for an unknown category
  the permitted values again.
- Diagnostic panel: A subsequent problem that counts itself is no longer present
  indented under its previous root.
- Unloading or reloading a router will silently resolve its open failure
  (no `resolved` event, no logbook entry).
- Fleet incidents (`lan_unreachable`, `wifi_auth_wave`) only count in the
  Fleet entities, not additionally per router.
- No more health score 100 with an unreadable router log: the WLAN area
  only counts with readable log, an empty client list or empty
  Stored values are not considered measurements.
- A router with a registration error or a long-reported failure stops
  HA events no longer go back up to 900 s.
- The maintenance switch only takes over `on`/`off` after a restart;
  `unavailable` no longer turns off maintenance mode.
- `reopened` only comes after a previous `opened`; otherwise `opened`
  reported.
- A child's own cause of the same name comes when solving the
  Root no longer lost (inherited cause is now explicit
  marked).
- WLAN detection: Reconnect only when Down → Up within 30 s, a DHCPNAK with
  The following ACK within 30 s is not an error, mass disconnects only from one
  narrow time window, auth wave counts different clients, MAC exceptions
  apply to all WLAN detectors.
- Correlation: A radio change only explains a mass disconnect
  same radio as confirmed (otherwise hypothesis); before a failure only apply
  Router client and WiFi problems as a result; remembered topology edges
  expire after 24 hours; faster calculation for many incidents.

### Removed

- Dev script `scripts/_add_topology_card.py` (read the one removed in 1.39.0
  Attribute `topology_snapshot`).

## [1.39.0] - 2026-10-28

### Security

- **Diagnostics redacts personal and network data according to HA convention.**
  Previously, the diagnostic download only removed keys that were named after Secret
  sounded (`password`, `token`, `key` …). host and username of the router,
  its hostname and MAC, the WAN IP, all SSIDs and BSSIDs, the
  Interface IPs, DDNS domains and IPs as well as the complete client list
  MAC, IP, hostname and web URL of each device ended up in plain text in one
  File intended for bug reports. Now runs first
  `async_redact_data` via a fixed list of exact keys (`host`,
  `username`, `hostname`, `mac`, `bssid`, `ssid`, `ssids`, `ip`, `ipv4`,
  `ipv4_addr`, `ipv4_address`, `address`, `domain`, `web_url`, `chassis_id`,
  `management_ip`, `router`), then as before the substring filter for
  Secrets. The title of the entry, defaulting to the router hostname
  or the host, is also redacted, including in the last DFS event.
  For LLDP neighbors, the name and a port ID, which is a MAC,
  edited. The client list becomes number, number per connection type and
  Minimum/Maximum/Average of the signal; the lists `sticky`, `weak` and
  `unstable` of client stability become counters. Values that contribute to
  Troubleshooting is needed (interface name, protocol, connection status,
  Model, feature flags, ports) remain readable.
- **Topology panel and snapshot API by default for administrators only.**
  Previously, every HA user saw the Network Topology panel and the API
  `/api/openwrt_topology/snapshot` delivered to every logged in user
  DHCP leases, ARP and FDB tables per port, WAN IP, DDNS details and
  Device web URLs. Now the panel is only for administrators
  registered, and the API responds to non-administrators with HTTP 403. The
  new option **“Show topology panel to all users”** (Integration →
  Configure, standard off) releases both for everyone again. There is only
  One panel for all routers: It is open to all once loaded
  Router entry has the option activated. The release is done when loading and
  Unloading an entry and re-evaluating it with every option change, without
  restart; the panel will only re-register when the circle
  actually changes. The restriction only applies to the topology panel and
  the Snapshot API: entity states (e.g. Device Tracker with IP and
  Host name, sensors) remain visible to all users as usual in HA.

### Fixed

- **Errors building the topology snapshot are no longer displayed as empty
  Topology camouflaged.** The API returned HTTP 200 with a failure
  empty topology that looked like “all routers gone”. Now comes HTTP 500
  with a short message in `meta.error` (only the error type, no
  Stack trace, no router data). The panel reports 0 routers or one
  Error no longer has a critical alarm “WAN offline” and shows instead of “No
  routers online” shows the error.
- **Panel no longer reloads in a loop after the session has expired.**
  After a 401, any `hass` update reset the lock and solved it immediately
  the next request. Now the panel renews an expired token
  before the request and tries again exactly once after a 401 (new
  token or via `callApi`); only then does it rest until HA receives a new token
  or the tab becomes visible again. 401 and 403 are also recognized in the `callApi` fallback; at 403
  the panel explains that the topology is reserved for administrators. A
  Temporary error no longer replaces last loaded view —
  it stops, a small note at the top right shows the error.
- **An error in the panel registration no longer allows the entry to appear
  “Setup error” status with platforms loaded.** Panel and
  Lovelace maps resource are set up according to the platforms; a
  Errors there are now logged as a warning and the router entry loads
  anyway. When such an entry discharges, it counts the panel reference counter
  can no longer be downloaded (previously the panel of the other routers could do this
  remove).
- **Device trackers remain in the event of a single router failure and after a
  Restart reliably.** Previously, WLAN clients became “unavailable” as soon as
  the router that owns your tracker (such as a rebooting AP) does not
  responded, even if they were attached to another AP; People then stood
  to “unknown”. After an HA restart, absent clients “didn’t stay.”
  available” instead of “absent” and the name jumped to the MAC address. Now
  A tracker remains available as long as any router responds. A
  Single poll error changes nothing; If a router fails for a longer period of time (3 polls
  or 5 minutes), his old client data no longer counts. acquaintances
  Clients are created and reported from the entity registry when they start
  “absent”, excluding deactivated trackers; the last known hostname
  remains as a name. You can remove an outdated tracker by:
  first deactivates it and then deletes it.
- **Topology in case of WAN failure, offline routers and routers of the same name
  correct.** Previously, in the event of a WAN failure, the gateway became the AP: The panel
  showed no connections and no WAN, Ping or DDNS data, exactly
  during the disruption. Now the last connected gateway retains its role
  during outage; If HA starts in the middle of an outage, exactly one router wins
  with an uplink set up (a manually set protocol such as PPPoE,
  static or cellular before the OpenWrt standard `dhcp`). A dumb AP with
  leftover WAN entry does not become the gateway, and a router in the
  SSH fallback only counts if no other router reports a connected WAN.
  Clients and edges of an unreachable router are deprecated
  (`stale`) no longer marks and lands because of an old, better signal
  with him. Routers with the same host name (about three times “OpenWrt”) recognize LLDP
  now via MAC; duplicate LLDP observations of the same pair remain
  stable and stand in `lldp_duplicates`. If there are multiple gateways, everyone gets
  its WAN data, and an AP only hangs on one of them.
- **Check for updates now works, with apk and opkg.** Previously
  The button only apparently reported success, and the “Update status” sensor
  was always set to “current” because a package list was never fetched. Now
  The button queries the router's package manager via SSH (apk from OpenWrt 25,
  otherwise opkg), and only when pressed, never in the poll. The sensor shows then
  Number, package list with installed and available version and the
  time of examination; Before the first test it is set to “unknown”.
  Timeout, denied SSH login, missing package manager or one
  Checks that are still running appear as an error message in HA. The rpcd ACL
  remains unchanged.
- **Poll offset and interval corrected.** Several routers polled despite this
  offset at the same time because every entry got the same offset; a
  Switch could take up to 45 seconds to update shortly after startup
  wait; and after an ACL repair, the 5 minute interval of the
  SSH fallbacks stand until reloaded. Now every router has its own
  Timing, requested updates run immediately, and the interval
  (60 s, 120 s with high CPU load, 300 s in SSH fallback) is done for every poll
  redefined. Unexpected errors now count towards the failure report.
- **Interface traffic shows real values.** RX/TX bytes and rates of the
  Interfaces were always at 0 because the query does not return any counters.
  They now come from `network.device status`, the same call that the
  Already use port sensors, i.e. without additional router query. Rates without
  Show valid previous value (first poll, counter reset, outdated data).
  “unknown” instead of 0. In addition: Statistics class for free and temporary
  Memory, signal and noise sensors as signal strength, CPU history covers
  one hour regardless of the interval, and the “WAN connected” event
  shows the IP address again.
- **No more login attempts during the lockout period; complete
  ARP table.** If the password was incorrect, the integration attempted despite the lock
  a login in every poll. Now it is on hold until the ban expires, and
  Blocked polls do not count as registration errors, so do not open them too quickly
  the dialog for re-registration. Entries were missing on routers with many devices because rpcd
  `/proc/net/arp` performs at 4 KiB; they are now about the
  Host notes from LuCI (`luci-rpc getHostHints`) added, without
  ACL change and without SSH.

### Changed

- **Topology sensors no longer rewrite their state with every poll.**
  Previously, the integration built the topology snapshot on every attribute access
  new, about four times per poll and router, and put it along with the timestamp
  completely into the attributes. Each poll thus triggered a state write and
  a websocket push of up to ~80 KB per router. Now it is being created
  Snapshot once per update, and `sensor.*_network_topology` only carries
  small counters (`node_count`, `edge_count`, `interface_count`,
  `client_count`, `inference_used`, `source`, `schema_version`). **Removed
  Attributes:** `topology_snapshot`, `interfaces`, `clients` and
  `topology_debug` (with `generated_at`). Templates that have these attributes
  read, need to be adapted; provides the complete topology
  still the topology panel.
- **Volatile attributes no longer end up in the recorder database.**
  Client lists, signal values, uptime and remaining runtimes, `last_seen`, load
  and memory values, log counters, packet counters of the ports and the packet list of the
  Update checks created a new database entry for almost every poll,
  and the recorder database grew accordingly. The attributes are live
  still visible, but no longer appear in the history.
- The Snapshot API reads the HA instance via `KEY_HASS`
  `homeassistant.helpers.http` instead of `request.app["hass"]`.
- Unused panel component `MobileView.tsx` and the one never read
  Panel configuration `apiBase` removed.

### Removed

- **"Install updates" button.** It only called opkg and always reported
  success; OpenWrt advises against blanket package upgrades (Flash,
  dependencies). An existing entity remains as “unavailable”
  and can be deleted.

## [1.38.9] - 2026-10-28

### Fixed

- **WAN detection: LTE/modem gateways detected, dumb APs without mock WAN.** The
  Integration has so far taken the first interface from `network.interface dump`,
  whose name begins with `wan`, `wwan` or `pppoe-wan`, and otherwise the first
  active interface. On a dumb AP it was `lan` or `guest`: The AP
  reported a connected WAN, showed the guest traffic as a WAN download and
  -Upload and asked for the DDNS status in each poll. A gateway with a
  However, a cellular interface called `lte`, `modem` or `umts` was considered a router
  without WAN, and the topology classified it as an AP because of the protocol. Now
  An interface is considered a WAN if its name begins with `wan` or `wwan`
  or `pppoe-wan` if its protocol only occurs on one uplink
  (`pppoe`, `pppoa`, `qmi`, `mbim`, `ncm`, `modemmanager`, `3g`, `wwan`) or
  if it has a mobile phone name (`lte*`, `modem*`, `umts*`, `3g`, `4g`,
  `5g`); `proto none` never counts. Since netifd the interfaces alphabetically
  lists, if there are several hits, a ranking is decided instead of the
  Order: A mobile phone name without an uplink protocol (such as the static
  `modem` alias from the OpenWrt Wiki) only comes into play if there is no other
  hits; otherwise an active interface wins over an inactive one
  (Travel router with pulled WAN cable and WLAN uplink `wwan`, mwan3 with
  failed `wan` and LTE failover), then the name before the protocol,
  then the order of the dump. The fallback to the first active interface
  no longer exists: If there is no hit, the router reports “no WAN” (`wan_found`
  False), the WAN sensors are deactivated on such routers,
  `wan_connected` is False and DDNS is not queried. An empty dump
  and the SSH fallback are still considered “unknown” so that a read error occurs
  WAN sensors of a gateway are not hidden. In topology one counts
  Router with connected cellular, IPv6-only or tunnel uplink (`dhcpv6`,
  `dslite`, `map`, `6in4`, `6rd`, `6to4`) now as a gateway. Already created
  WAN entities of an AP remain and show “disconnected” or
  no value. Uplinks with other names will still not be recognized
  Uplink Protocol (`tethering`, `sta`, `repeater`); see README.

## [1.38.8] - 2026-10-28

### Fixed

- **Port mapping in the topology panel was empty since 1.38.3.** The bridge FDB
  is read via ubus since 1.38.3; the assignment port number → interface
  for that came from `file list /sys/class/net`, but only took that there
  `directory` entries. rpcd (confirmed with 2025.12.03 and 2026.10.04) reports
  each interface twice: as `symlink` with its name and as
  `directory` with the link target (`../../devices/…/net/lan1`). With that she wore
  Assigning the link targets as names, every FDB entry fell through the filter
  for physical ports, and the panel didn't show any devices connected to the router
  Ports (diagnosis: `device_count` 0, all devices “not assigned”). Before
  1.38.3 the FDB always fell back to SSH, which built its own mapping,
  therefore the error remained invisible. Now only a simple name counts as
  Interface, regardless of reported type. The assignment is also
  no longer read again with every poll (a `file list` plus a
  `port_no` reading per interface), but at most every 10 minutes –
  immediately new if the FDB contains an unknown port number (a port came
  to the bridge) or after an ACL deploy. Port numbers that also after that
  no member dissolves, does not force any further rebuilding per poll, and
  a new structure that does not dissolve a member (e.g. in the event of timeouts),
  retains the last good assignment and is repeated at the next poll.

## [1.38.7] - 2026-10-27

### Fixed

- **rpcd-ACL v8: resolved paths for newer rpcd.** Newer rpcd (confirmed
  with rpcd 2026.10.04 on OpenWrt 25.12.1 with updated packages; older
  2026 builds not checked, rpcd 2025.12.03 not affected).
  File ACLs additionally against the target of the symlinks: `/proc/net/arp` points to
  `/proc/<pid>/net/arp`, `/sys/class/net/<if>/…` to `/sys/devices/…/net/<if>/…`,
  `/var/run` to `/tmp/run`. These targets were missing in ACL v7, so rpcd was rejected
  There the reading of the bridge FDB and the ARP table takes place, and the integration
  fetched both via SSH (one login per poll). Also denied
  were the `file read` fallback for the WAN counters, the bridge port numbers,
  the `nf_conntrack` table and the DDNS runtime status. ACL v8 only adds read paths (`/proc/*/net/arp`,
  `/proc/*/net/nf_conntrack`, `/sys/devices/*/net/*`, `/tmp/run/ddns`), none
  new rights, no `exec`. The next time the integration is started, the ACL
  rewritten and restarted rpcd once per router; the file
  `scripts/ha-openwrt-router.json` for the manual route is updated.

## [1.38.6] - 2026-10-27

### Fixed

- **Topology: an LLDP chain remains a chain.** One AP hangs behind one
  other AP (Gateway → AP A → AP B, occupied via LLDP), added the
  DHCP/ARP heuristics still add a second edge Gateway → AP B because
  the gateway is also the DHCP server for AP B and it is in the bridge FDB
  behind the same port as AP A. The switch detection caught both
  then combined into an invented switch, the LLDP edge Gateway → AP A
  disappeared and AP B was hanging in the panel on the switch instead of on AP A. Now gets it
  a router whose uplink already knows LLDP does not have a second uplink edge
  another router more, and the switch discovery misses APs that
  stuck behind another router. Two APs, both directly on the same thing
  Gateway port hangs still result in a switch. Limitations: This
  only applies to routers with an occupied direction of the LLDP edge (gateway role,
  LLDP distance to the gateway or a WAN port on exactly one side, the new
  counts as a directional indication); a couple without such proof remains as before
  its gateway edges. A gateway port with one LLDP occupied and one
  AP only found via DHCP/ARP (e.g. without lldpd) no longer results in a switch,
  both edges remain direct. The second section of a chain does not carry any
  `gateway_port` more; the panel showed LED and speed of the
  Gateway ports with the same name.

## [1.38.5] - 2026-10-27

### Fixed

- **WLANs that were switched on later now appear.** The list of
  hostapd interfaces were determined during the first poll and until the reload
  entry even if it was empty. A switched on afterwards
  WLAN (such as the guest WLAN via the switch) delivered no clients, none
  AP sensors and was missing from the channel plan. The list is now being redetermined,
  when a radio reports an unknown interface, after every WLAN switch
  or reload via the integration and otherwise every 10 minutes. The trigger
  understands the mode names of all sources (netifd `ap`/`sta`/`mesh`,
  iwinfo `Master`/`Client`/`Mesh Point`); an interface that never changes
  can be determined, the re-determination is only triggered once. A new investigation,
  that ends with an error keeps the previous list; a rightly empty one
  (all WLANs off) replaces them. The SSH WiFi path identifies its
  UCI section names now as such, and an ACL deploy discards the list.

## [1.38.4] - 2026-10-27

### Fixed

- **Incorrect password resulted in a reauth loop.** The connection check
  of setting up and logging in again ignored a rejected one
  Login (“Continue with standard session”) and turned it into a denied login
  Board query default values. A wrong password was therefore assumed,
  loading the entry failed with “authentication failed”.
  and opened the next reauth dialog without ever seeing the new password
  was checked. Now the following applies: If rpcd rejects the login, the facility reports it
  “Invalid login details” and the reauth dialog asks for the password.
  Default values for model and hostname only exist when logging in
  succeeds, but `system/board` is not in the rpcd ACL.
- **No reauth dialog for a sick router.** He replied
  ubus endpoint not as rpcd (HTTP 5xx, HTML instead of JSON, rpcd after
  OOM kill), this was treated like an incorrect password. Such mistakes
  now lead to “Repeat” (`ConfigEntryNotReady`) or to
  rpcd setup help of the Reauth dialog, not for password query.
- **Connection check no longer leaves rpcd session.** Every check
  (Setup, Reauth, every “Try Again” click) left a session with
  600 s runtime on the router returned; it will now be terminated immediately.
- Related: The re-login after an ACL deployment also repeats with an
  HTTP error response (rpcd is currently restarting) instead of the setup
  to cancel; In the Reauth dialog, such an answer leads to the new password
  to “No connection” or to the rpcd setup help instead of “Unknown
  Error". The message that `system/board` cannot be read only appears
  again per router.

## [1.38.3] - 2026-10-27

### Fixed

- **No more SSH logins in the normal poll.** Since switching to the
  SSH fallback, the integration reported five to six times for each poll
  via SSH to every router via password, although ubus and the rpcd ACL are everything
  deliver. The dropbear lines filled the routers' log buffer and
  displaced the router log that the “Router Log” sensor reads. Causes and
  Remedy:
  - **WAN Download/Upload:** The response from `file read` was misread
    (Dict instead of text), so every poll fell back to SSH. The counters are coming
    now from `network.device status` for the WAN device (`l3_device`, so e.g.
    `wan`, `pppoe-wan` or `wwan0`; previously the logical name), as a replacement
    `file read` with the answer read correctly. SSH only if the ACL is both
    Paths blocked. With PPPoE, the PPP device counts instead of the physical port;
    This may cause the rates to shift slightly. As long as that
    WAN interface is not active (forced disconnection, cable pulled).
    no counters read, so no phantom peak from the device change
    arises; the throughput sensors are then “unknown”.
  - **Storage space and temporary storage:** Both sensors were connected to the
    BusyBox-`df` (default on OpenWrt) to 0.0 because the SSH path `df` with
    a GNU option that BusyBox doesn't recognize. The values are coming now
    from `system info` (`root` and `tmp`, tested on OpenWrt 24.10 and 25.x)
    without additional call. Routers without these fields use `df -Pk`
    SSH, at most every 10 minutes. The sensors therefore jump from 0.0
    real values; The mount list only contains `/` or `/tmp` on new routers.
  - **Bridge FDB (topology port assignment):** `file read`
    `brforward` queried the binary without `base64` and got nothing back,
    This was followed by two SSH logins per poll. Now with `base64`; an empty one,
    but valid ubus response no longer triggers an SSH attempt (same with the
    ARP table). SSH remains fallback if locked or failed
    ubus access.
  - **SSH connection per poll:** All SSH commands of a poll (fallback, LLDP)
    share an asyncssh connection at the end of the poll and at
    unloading is closed; So far, each command has set up its own. In the
    SSH fallback (ubus blocked) is one registration per poll instead of five
    eight. LLDP remains the only regular SSH reader (every 10 minutes, only
    with lldpd).
  No ACL change, no rpcd restart: ACL v6 and v7 allow this
  ubus calls already used. A test now checks that two complete
  Polls with working ubus do not open an SSH connection.

## [1.38.2] - 2026-10-27

### Changed

- **WAN sensors disabled by default on non-WAN routers.** On
  Dumb APs stood for “WAN IP Address”, “WAN Download” and “WAN Upload”
  permanently on “unknown”, “WAN status” and the binary sensor
  “WAN connection” showed the status of any LAN interface. Has one
  Router in `network.interface dump` no interface with WAN name (`wan`,
  `wan6`, `pppoe-wan`, `wwan` or a name that begins like this) sets the
  Integration of these five entities is now disabled. **This only applies to
  newly created entities** (new router, new installation). Existing
  Entities remain unchanged; if you don't need them on an AP,
  deactivates it in the entity settings. A gateway with a pulled
  WAN cable retains its WAN sensors, the `wan` interface is then there
  anyway. Likewise, a dumb AP on which the standard interfaces remains
  `wan`/`wan6` are still configured, its WAN sensors. When setting up it is unclear whether there is a WAN (WAN query
  blocked, SSH fallback), they remain active. A gateway whose WAN
  otherwise called (e.g. `lte`), it is also deactivated; there
  They showed the first active interface instead of the WAN.
- **Release texts now contain the changes.** The release workflow
  adopts the section of the version from `CHANGELOG.md` as the text of the
  GitHub release. Until now it only said “see CHANGELOG.md”. That's missing
  Section, the previous text remains.

### Fixed

- **Panel: no OUI maker on random MACs, not even from the server.**
  Since 1.37.4, the panel for private MACs does not remove any manufacturer from its panel
  own OUI table. An OUI manufacturer that the server provides
  (`vendor`), but continued to display it; it relied on that
  Server leaves it empty for such MACs (that's how it has been since 1.37.0). Now
  the panel discards it itself, in list, name and detailed view. A
  Manufacturer from the HA device register (device with a different integration
  same MAC) remains because it comes from the device itself. The entry
  `d2:4e:4f` (locally managed area) was only from the since 1.37.0
  Removed the server's OUI table and is now also missing from the panel's.

## [1.38.1] - 2026-10-27

### Fixed

- **Channel of the WLAN radios was empty.** `network.wireless status` provides the
  Channel only in the `config` block of the radio (as text, e.g. `"36"`), not on
  top level. Integration read the top level and always got
  nothing. Now the channel comes from the `config` block and is a number like
  at iwinfo and UCI; `auto`, `0` (also automatic dial) and missing
  Values remain empty. This fills the attribute `channel` of the radios
  (Diagnostics, topology and panel if iwinfo has no value). From the same
  Block `htmode` (previously always empty) and the older one are now also available
  `hwmode`. Note: The AP sensor “Channel” of routers whose WLAN is via UCI
  is read, `channel '0'` now shows “unknown” instead of 0.
- **Routers in SSH fallback were missing from the channel plan.** Without iwinfo via rpcd
  The list of AP interfaces remained empty as soon as the integration was carried out via WLAN
  SSH (`uci show wireless`) read. Now she is building the AP interfaces from this
  Output, just like with routers whose WLAN reads it via UCI (channel,
  Band, htmode and radio per SSID). These routers appear in the
  Channel plan. You also get the AP sensors per SSID (“Channel”,
  “Mode”, “HT Mode”, “HW Mode”, “AP Clients”), as standard everywhere
  disabled as long as the extended WiFi sensors are off. There are none
  additional SSH connection, the output of the ongoing query will be
  reused. The integration only keeps this until the next query
  the AP interfaces, no WLAN keys, SAE passwords or
  RADIUS secrets. This does not change the sticky check: usteer calls
  the nodes of other routers `<host>#hostapd.<Interface>`, the AP interfaces
  from the UCI configuration but are named after their section
  (`default_radio0`, `@wifi-iface[0]`) because the kernel name (`phy0-ap0`)
  is not there. Such nodes remain unknown and count as before
  without matching band and SSID as an alternative.
- **AP interfaces from the UCI configuration** (WLAN via UCI via rpcd or
  in SSH fallback):
  - In the SSH fallback, an AP interface is called the `ifname` option
    `wifi-iface` if it is set. Then clients fit, usteer nodes
    (the sticky check matches band and SSID) and DFS events,
    and “AP Clients” counts correctly. For routers whose WLAN is via UCI via
    rpcd is read, the section name remains, so existing
    AP sensors retain their ID.
  - If the AP interface is called after the section, “AP Clients” now shows
    “unknown” instead of always 0: The
    Clients report the kernel name, the section name never matches it.
  - Switched off radios and SSIDs (`disabled '1'` to `wifi-device` or
    `wifi-iface`) are no longer included in the channel plan. Your AP sensors
    stay.
- **SSIDs with apostrophe and anonymous UCI sections in SSH fallback.** One
  SSID like `Peter's WLAN` was truncated after `Peter` (`uci show`
  writes it as `'Peter'\''s WLAN'`). WLANs in anonymous sections
  (`wireless.@wifi-iface[0]`, e.g. after some initial installations).
  not recognized at all. Both are now read correctly; anonymous sections
  are called as in `uci show`, i.e. `@wifi-iface[0]`. The WiFi switch
  passes the option path to `uci set` now quoted, otherwise `[0]` would be for
  the router's shell creates a search pattern. Notes:
  - These names depend on the order in `/etc/config/wireless`. Who
    inserts, deletes or rearranges an anonymous section in front of it,
    shifts the assignment of entities (WLAN switches and AP sensors).
  - If such a router later switches from SSH fallback to ubus (e.g. if
    the ACL v7 is rolled out), rpcd reports anonymous sections as
    `cfgXXXXXX`. HA sets the WiFi switches of these SSIDs (and the AP sensors)
    then log on again under a new ID; the old ones remain unavailable.

## [1.38.0] - 2026-10-27

### Changed

- **CPU load now per core.** `system info` provides the load average (number
  of the processes that are ready to run), not the utilization. So far it has only been done with
  Multiplied by 100: A load average of 1.22 showed on a 2-core router
  122% even though the cores were 61% occupied. The three sensors
  “CPU load” (1, 5 and 15 minutes) now divide by the core number and
  show the share of the total CPU performance. **On 2 core routers
  the values are halved, the long-term statistics jump once.** This
  also applies to the panel and its “CPU load increased” event (from 80%).
  The integration reads the core number from `/proc/cpuinfo` once per setup.
  The “CPU load” sensor has the new attributes `cpu_cores` as well
  `load_average_1min`, `load_average_5min` and `load_average_15min` (the
  raw load means). Without readable `/proc/cpuinfo` (older ACL) and in
  SSH fallback remains the previous value, `cpu_cores` is then empty; a
  A failed attempt is repeated at most every hour (after one
  Timeout or server response error after 5 minutes, after a
  ACL deploy immediately). The previous attribute `load_1min` is also halved;
  Please adapt automations with fixed thresholds to these sensors. The
  old history is not converted.
- **rpcd-ACL version 7:** additionally reading `/proc/cpuinfo` (core number) and
  writing `network reload`. When you start it for the first time after the update, it writes
  Integrate the ACL again and restart rpcd **once per router**
  (a few seconds without an answer). `scripts/ha-openwrt-router.json` is
  adapted.

### Fixed

- **Poll throttling even under moderate load.** The throttling doubles this
  Polling interval from over 100% CPU load and takes it back below 80%.
  She calculated on the undivided value and therefore used 2-core routers
  even with a load medium above 1.0. The thresholds remain, but apply
  now per core: throttling only occurs when more processes want to run,
  as cores are there. The log line states the core number and load average.
- **Reload WiFi button now actually triggers `network reload`.** The
  ACL v6 didn't allow the method, the button just reported
  “network.reload not available” and applied nothing. It loads with ACL v7
  the network and WLAN configuration new. Even after a WiFi switch
  `network reload` is now running through (previously only that worked there
  reload trigger from procd).

## [1.37.5] - 2026-10-27

### Fixed

- **Warning “Using 'root' as rpcd user” as continuous noise.** It came once
  per API instance and even before login. Every setup retry one not
  accessible router builds a new instance and warns again (up to
  15 messages in one minute, then every few minutes). Appears now
  the warning at most once per router and HA start and only after one
  successful login; unreachable routers and rejected logins
  they no longer produce.
- **“network.reload not available” on every WLAN switch.** The rpcd ACL
  does not allow `network reload`, the change still takes effect: After
  `uci commit` reports rpcd `config.change`, and procd loads the
  Re-configure the WLAN yourself. After a successful commit the is available
  Message therefore only in the debug log. The “Reload WiFi” button warns
  continue if `network reload` is missing because nothing else is applied there
  will. `network reload` fails after a successful commit
  (timeout, connection lost), the switch does not report anything
  Error more: The change has already been applied at this point.
- **HA-Deprecation `device_registry.async_get_device`.** Home Assistant 2026.10
  alerted on WiFi, DHCP and DFS (router device ID) events and
  in the topology snapshot (HA names of the clients); the old method is no longer applicable
  with HA 2027.8. The integration now uses `async_get_device_by_identifier`
  or `async_get_devices` and falls on older HA versions (from 2026.2)
  back to the previous method. Have multiple integrations on one device
  registered with the same MAC, the user wins in the panel
  renamed.

### Changed

- **Tidy, without behavior change:** The band helpers (frequency,
  UCI-`band`, `hwmode`, channel → band) are in the new module `wifi_band.py`;
  Channel plan and client stability do not import private helper from
  `api.py` more. The WiFi switches know the band codes that were never delivered
  `2g`/`60g` no longer.

## [1.37.4] - 2026-10-27

### Fixed

- **Footer of the topology panel covered the HA sidebar and the
  Map.** It was fixed to the browser window and was therefore above the
  Home Assistant sidebar; its height variable was set to `:root`,
  which does not work in the HA shadow DOM, so maps and minimap are behind
  disappeared from the footer. The footer is now located below the in the layout
  Drawing area, the panel is exactly one window height high (the
  Comparison tab now scrolls in itself). The upheavals depend on the
  Panel width, not according to the window: below 860 px this is not applicable
  Client diagram, under 560 px also the top talker list (remains in
  Traffic tab).
- **WAN traffic was 8x too low and partly incorrect.** The backend delivered
  Byte/s under the name `downstream_bps`, footer, traffic tab and
  Inspector showed this as Mbit/s; only the edge tooltip converted.
  In addition, it was always divided by 60 s, even with a 120 s poll (CPU load)
  or 300s poll (SSH fallback), and after a failed
  Reading the meter resulted in an outlier across the entire meter reading.
  `wan_traffic` now contains real bit/s over the measured time between
  two meter readings, plus `interval_s` and `sampled_at`; without a valid one
  Pre-value, after a counter reset, after a change of the
  WAN interfaces or after a gap of more than 15 minutes it remains empty. The
  Footer shows averaging duration and measurement time. Follow the right one
  Unit: The panel warning “High WAN traffic” (from 900 Mbit/s) compared
  previously against byte/s and practically never triggered - at gigabit load
  it appears now.
- **Top Talker “(last 24 h)” was labeled incorrectly.** The counters are from
  from the WLAN driver and have been running since the last login to the AP; the
  Heading now reads “since connection”.

### Changed

- **Device names from Home Assistant in the panel.** The topology snapshot reads
  (read only) Device and entity registers: names assigned by the user
  (device or tracker renamed) and device names of other integrations
  the same MAC (ESPHome, Shelly, ...) including manufacturer and model
  (`ha_name`, `ha_name_source`, `ha_manufacturer`, `ha_model`). The panel
  names clients everywhere using the same rule: HA name → DHCP hostname →
  Manufacturer + MAC end → “Private MAC…” → MAC. The panel is now evaluating this
  also `random_mac` and does not exclude any manufacturer for private MACs
  its own OUI table. Top talkers are clickable and choose the
  Client in the map.
- **Internet node in latency color with pulse.** Ball and edge to the gateway
  are colored by the Internet latency that Home Assistant measures
  (TCP connection to 8.8.8.8:53: green/amber/orange, red without response), two
  Pulse rings and a data flow on the edge indicate an active connection;
  Both stand still offline. When “reduce motion” in the operating system
  the animations are omitted. After a restart the node shows up to
  first measurement “no measurement yet” instead of “offline” (new snapshot field
  `ping_pending`).

## [1.37.3] - 2026-10-27

### Fixed

- **Raw UCI band during SSH fallback.** Was the WLAN status above the
  SSH fallback (`uci show wireless` if neither `network.wireless`, iwinfo
  UCI still responds via rpcd), the raw UCI value (`2g`) or
  `unknown` without `band` option. The `band` attribute of the SSID switches and
  The radio modules in the topology snapshot therefore had `2g` instead of `2.4g`
  (the panel still showed 2.4 GHz). The tape will now be like
  in all other ways determined: `band` option, unique `hwmode`,
  Channel number, name. As a result, radio modules without a `band` option often get a
  Tape and show it in the name of the SSID switch. `band='60g'` applies as
  as unknown everywhere, the switch name no longer ends with
  “(60GHz)”. Entity IDs remain the same.
- **60 GHz counted as 6 GHz in the channel plan and for sticky clients.**
  Channel plan and client stability now use the same frequency limit as
  Band detection: Frequencies above 7125 MHz (802.11ad) do not count as
  6GHz. A frequency reported as text is now available for sticky clients
  also evaluated.

## [1.37.2] - 2026-10-27

### Fixed

- **Lower 6 GHz channels detected as 5 GHz.** The band limit was at
  6000 MHz instead of 5925 MHz, which is why 6 GHz radio modules were valid at 5935
  5995 MHz (channels 1, 2, 5 and 9) as 5 GHz. Frequencies above 7125 MHz
  (60 GHz) are no longer considered 6 GHz, but rather unknown.
- **Band by radio module name instead of by configuration.** Without frequency
  (WLAN status via `network.wireless` or UCI) the band was removed from the
  Names suggested (`radio0` = 2.4 GHz, `radio1` = 5 GHz). Now that counts
  UCI option `band` (replaces `hwmode` in newer OpenWrt versions), after that
  a clear old `hwmode` (11a/11b/11g/11ac), then the
  Channel number, and lastly the name. 11n, 11ax, 11be and `auto`
  no band is fixed anymore, 11ad (60 GHz) is considered unknown. Ambiguous
  Channel numbers (1-13 and 149-177 are also available at 6 GHz) are considered 2.4
  or 5 GHz. For routers whose `radio0` is a 5 GHz module changes
  thereby the band displayed: in the name of the SSID switches, in attributes,
  in the topology and in the channel plan. Entity IDs remain the same.
- **`async_reload_entry` skipped cleanup steps** (internal, currently
  not called anywhere). The function called Unload and Setup directly, so
  the `on_unload` recalls (failure tracker, channel plan, RAM notice) are not
  ran. She now reloads the entry via Home Assistant.

## [1.37.1] - 2026-10-27

### Fixed

- **rpcd grew on the routers by around 6MB per day (110MB after 17 days).**
  The service status (`dnsmasq`, `firewall` ...) was checked for each poll via rpcd
  `rc/list` fetched. rpcd before May 31, 2026 gives his on this call
  Request context never free (upstream fix `d06d2a8`, “rc: fix memory leak of
  list request context”). This affects, among other things: OpenWrt 25.12.1 with rpcd
  2025.12.03. Measured on a Cudy WR3000: 500 views of `rc/list`
  resulted in +2320 kB RSS, i.e. around 4.7 KB per view. Other poll calls
  (`file/read`, `iwinfo`, `luci-rpc`, `uci`, `session`) came to 0 kB. A
  freshly flashed gateway with rpcd 2026.10.04 does not leak.
  - Whether a service is running now comes from procd with every poll
    `service/list`. The object is owned by procd, not rpcd, and does not leak
    (300 views: 0 kB for rpcd and procd).
  - `rc/list` only returns the attribute `enabled`. At most everything works
    6 hours (`RC_LIST_REFRESH_INTERVAL`) and after `enable`/`disable`.
  - `rc/list` now runs with `skip_running_check`. So far everyone has started
    Call a separate “running” check for each init script (~40 processes,
    ~1.3 s per poll).
  - If `service/list` (ACL) is missing, every poll will be full as before
    `rc/list` made.

  An already bloated rpcd will not release the memory until a restart
  (`/etc/init.d/rpcd restart`). An rpcd update permanently fixes the leak
  to a status as of 2026-05-31.

## [1.37.0] - 2026-10-27

### Added

- **Attribute `random_mac` on WLAN clients** (device tracker and
  Topology snapshot client data): true for a locally managed,
  random MAC (“private WLAN address” of cell phones, tablets, laptops).
  The topology panel does not yet evaluate the attribute.

### Fixed

- **Incorrect manufacturers for random MACs.** A locally managed MAC has
  no manufacturer; the OUI matching is skipped for them (`vendor`
  remains empty) instead of randomly hitting a manufacturer. The entry
  `d2:4e:4f` (locally managed area, cannot be a manufacturer) is off
  removed from the OUI table. Clients from the SSH fallback now also get it
  `vendor`, `random_mac` and the remaining client metadata.

## [1.36.0] - 2026-10-27

### Added

- **Binary sensor “Sticky WLAN clients”** (`sticky_clients`) per router:
  as long as clients are connected to this router, even though there is a better AP
  is.
  - With usteer (detected per router; query `usteer get_clients` all
    2 polls, never in the same poll as the log retrieval): another router listens
    the client has been at least 8 dB stronger for at least 10 minutes, in
    same band and with the same SSID (as far as the router address
    assignable). Other radio modules on the same router do not count.
  - Without usteer: Signal at −75 dBm or weaker for 10 minutes, and on
    other router offers a radio module in the same band.
  - Attributes `method` (`usteer`/`signal`) and `clients` (MAC, hostname,
    signal, since; with usteer additionally better nodes and distance in dB,
    without usteer the tape).
- **Sensor “Unstable WLAN clients”** (`unstable_clients`) per router:
  Clients with at least 3 reconnects in 24 hours (registration within
  5 minutes after logging out on the same interface; roaming and
  Band steering does not count). Attribute `top` with the 10 most noticeable
  clients. Unknown as long as the router log is not readable.
- **Tracker attributes `associations_24h` and `reconnects_24h`**, summed
  across all routers, from the router log.

## [1.35.0] - 2026-10-27

### Added

- **Sensor “DHCP pool…” per active DHCP pool** (e.g. `lan`, `guest`):
  Portion of the address range (network + `start` … `start + limit − 1`), which
  is occupied by leases, in %. Attributes `interface`, `leases`, `size`.
  The pools come from `uci get dhcp` (in the second poll, then all
  10 polls, only as long as the router serves a pool; Dumb APs with
  `ignore` are asked once).
- **Attribute `dhcp_status` on WLAN clients** (device tracker):
  - `ok`: Lease or ARP entry on any router,
  - `pending`: not yet connected for 180 s,
  - `dhcp_missing`: connected for at least 180 s, but not on any router
    a lease and in no ARP table (client hangs in one, for example
    DHCP DISCOVER loop),
  - `static_no_lease`: registered as a static host, but has no lease.
  No router knows about a lease (no DHCP server visible) or is a
  If the router with DHCP pool is not currently accessible, the attribute remains empty.

Notes: DHCP problems from router log (`nak`, `decline`, `no_address`)
come since 1.33.0 as `openwrt_router_dhcp_event`. Pool sensors and
static hosts need read rights to the uci config `dhcp`; the login
`root` has it via the LuCI ACLs, without LuCI there is no pool sensor.
A stopped dnsmasq hides the pools, an anonymous pool section
is named after its interface.

## [1.34.0] - 2026-10-27

### Added

- **DFS events and channel changes.** Event `openwrt_router_dfs_event`:
  - from the router log (hostapd): `radar_detected`, `cac_start`,
    `cac_completed`, `cac_failed`, `nop_finished`, `new_channel`,
    `pre_cac_expired` with `radio`, `interface`, `frequency`, `channel`;
  - `channel_change`, if the channel or channel width of a radio module
    changes between two queries (`old_channel`/`new_channel`,
    `old_width_mhz`/`new_width_mhz`). A channel change gets the router log
    immediately so that the appropriate DFS line is already known.
  - `dfs_related` is only true if there is a matching DFS line
    (`radar_detected`, `new_channel`, `cac_failed`) of the same 5 GHz radio module
    from the last 15 minutes (`evidence` calls it). A
    Channel change without such a line (manual, ACS) is `dfs_related: false`.
    `backhaul: true` identifies radio modules with WLAN uplink that belong to the channel
    follow the partner.
  - Radar reports have priority in the event budget; the events are in
    Router logbook.
- **Diagnostic sensor “DFS events (24 h)”** (`dfs_events_24h`): number
  of these events in the last 24 hours, attributes `by_type` and
  `last_event`.

## [1.33.0] - 2026-10-27

### Added

- **Router log is evaluated** (all 2 queries via `ubus call log read`).
  New lines are recognized by their sequential `id`. What the first one
  Retrieval (and after restarting logd) is already in the buffer, only
  counted. The number of lines retrieved depends on the volume
  (100-700, first 250); If lines were missing last time, the next one will pick them up
  Fetch the entire buffer.
- **Events for your own automations:**
  - `openwrt_router_wifi_event` with `type` `psk_mismatch` (wrong
    WiFi password), `inactivity_timeout` (client disconnected due to inactivity)
    or `handshake_failed`,
  - `openwrt_router_dhcp_event` with `type` `nak`, `decline` or
    `no_address` (Pool exhausted).
  - Fields: `entry_id`, `router`, `type`, `mac`, `hostname`, `interface`,
    `time`, `message`, with DHCP additionally `ip`.
  - Maximum of 10 events per retrieval and one per type and MAC in 5 minutes.
    Incorrect password and DHCP problems take priority
    Inactivity breakups. Normal logins/logouts and DHCPACK are only
    counted.
  - The events appear legibly in the logbook, also on the device page
    Router (`device_id`).
- **Diagnostic sensor “Router Log”** (`log_status`): `ok`, `pending`,
  `not_permitted` (rpcd-ACL does not yet allow `log read` or no logd)
  or `error`.
  Attributes: counters of the last 24 hours per type (`counts_24h`), processed,
  missed and baseline rows, triggered and suppressed events. A
  lack of access never causes the query to fail.

### Changed

- **rpcd-ACL version 6:** additionally reading `log read` and
  `usteer get_clients` (for client stability in a later
  release). When you start it for the first time after the update, the integration writes the
  ACL new and restarts rpcd **once per router** (a few seconds without
  answer). `scripts/ha-openwrt-router.json` is customized.

## [1.32.0] - 2026-10-27

### Added

- **Diagnostic sensor “Channel plan findings”** (`channel_plan`) per router. He
  compares the radio modules of all accessible routers with each other and counts
  the findings involving a radio module of this router. This
  Attribute `findings` lists them, `radios` shows its own radio modules
  (channel, width):
  - `same_channel`: two radio modules in the same band on the same main channel,
  - `overlap`: occupied channel widths overlap, e.g. B. 40 MHz on 44 and 48
    or 160 MHz on 36 (occupies 36-64),
  - `non_standard_24`: 2.4 GHz outside channels 1, 6 and 11,
  - `dfs`: 5 GHz radio module with at least one sub-channel in 52-144.
  Multiple SSIDs on the same radio module count as one radio module. routers,
  whose last query failed are left out. A radio module with
  WiFi uplink (repeater, mesh) must use its partner's channel and
  therefore never results in `same_channel`/`overlap` (attribute `backhaul`).
- **Repair note “WLAN channel conflicts between OpenWrt routers”**
  (`channel_plan_conflict`) as soon as a router sends two queries in a row
  involved in a conflict. DFS alone doesn't trigger it. He
  disappears after two conflict-free evaluations in a row; a
  failed poll changes nothing. Occasion: At the
  Live diagnosis, one DFS channel was occupied twice and 160 MHz everywhere
  set without Home Assistant showing it.
- No additional router call: `phy` and `center_chan1` come from the
  already requested `iwinfo info` answer.

## [1.31.0] - 2026-10-27

### Added

- **Repair note for memory pressure on a router** (`ram_high_<entry_id>`).
  Storage pressure = 1 − available/total (`available` from `system info`). He lies
  Above 85% or less than 16 MB available for 15 minutes appears
  “High RAM usage on OpenWrt router…”. It will disappear on its own as soon as
  the pressure falls below 80% and at least 16 MB are free again, and at
  Unloading the entry. A single normal reading sets the hold time
  back, queries without memory values change nothing. Reason: The rpcd leak
  a dumb AP (110 MB, approx. 93% pressure) remained invisible in Home Assistant.
  If `available` (older firmware, SSH fallback) is missing, it will be disabled
  free + buffer + cache − shared estimated.
- **Attributes `available_mb` and `pressure_pct`** on the “Memory Usage” sensor
  (`memory_usage`). The status of the sensor remains unchanged
  (total − free)/total, so existing processes and automations are the same
  stay.

## [1.30.0] - 2026-10-27

### Added

- **Switch “Advanced WLAN sensors (radio, AP, port)”** in the options
  (Settings → Devices & Services → OpenWrt Router → Configure). The
  Sensors per radio module, per SSID (AP) and per port are off by default,
  because they multiply with every radio, every SSID and every port.
  Instead of around 40 individual clicks, the switch now switches them all together:
  - **On:** activates all these sensors by integration
    are deactivated. Sensors that will be added later (new SSID, newer
    Port) are then also active.
  - **Off:** only disables what the switch turned on. sensors,
    those that were already on before remain on.
  - Even deactivated sensors (`disabled_by: user`) are never touched.
  - The registry is only changed when switching, never during setup. New
    Sensors appear after automatic reloading (approx. 30 s).

### Fixed

- **Saving options deleted other options.** The options flow
  replaced all options with the form's inputs. Now they will
  merged.

## [1.29.0] - 2026-10-27

### Added

- **Failures as repair notice, simultaneous failures bundled.** A
  Router is considered down after 3 failed queries. Instead of one
  `persistent_notification` there are now repair issues for each router:
  - If all loaded routers (at least two) are not accessible at the same time,
    **a** message appears: “No OpenWrt router accessible”
    (`lan_unreachable`). The cause is almost always between Home
    Assistant and the LAN, not in the routers (example: October 20, 10:05–10:31,
    all routers gone at the same time).
  - Otherwise one note per router (`router_unreachable_<entry_id>`).
  - Before classification, the integration waits for the longest poll interval plus
    30 s so that the staggered polling routers can all report. Recover
    If the router moves after a LAN failure, there are no problems
    Individual notes. Auth errors are never pooled.
  - Notices disappear automatically as soon as the router responds again.
- **Event `openwrt_router_outage_event`** at the start and end of a failure,
  with `scope` (`fleet`/`router`), `state` (`down`/`up`), `entry_ids`,
  `routers`, `since`, `duration_s` and `error_type`. For your own
  Automations, e.g. B. Push message only in the event of a LAN-wide failure.

### Fixed

- **The failure message never disappeared after recovery.** The flag
  “Message sent” was on `coordinator.data`, which means every successful query
  replaced by a new object. Therefore, when recovering it was always `False`. The
  The error counter is now on the coordinator himself and counts even if
  no data is available yet.

## [1.28.3] - 2026-10-27

### Fixed

- **Self-activated wireless, AP, port and interface sensors were added
  deactivated again every time it is loaded.** `_disable_legacy_dynamic_sensors()` was
  intended as a one-off cleanup for v1.17.4, but ran in every one
  `async_setup_entry`. Any active entity with `_ap_`/`_radio_`/`_iface_`/
  `_port_`/`_rate` in the unique ID was again after a restart or reload
  on `disabled_by: integration` (observed: 41 sensors). The clean-up operation
  is now a one-time config entry migration (minor version 1 → 2). New
  Entries start directly with minor version 2. An entry that has already been
  with ≥ v1.17.4, you can tell from at least one of the integrations
  deactivated dynamic sensor. The migration will no longer work for him
  deactivated, so even sensors that are switched on remain on even during the update.

## [1.28.2] - 2026-09-09

### Fixed

- **VLAN mapping per port was always empty.** `get_port_vlan_map()` read the
  DSA-`bridge-vlan` sections incorrect: `device` was used as the port name
  interpreted (it is the bridge) and the VLAN IDs in a field `vids`
  expected, which this section type does not have. As a result, the map always came up empty
  back and the VLAN column in the panel remained permanently `—`. Now correct
  `vlan` + `ports` (`lan1:u*`, `lan3:t`) read.
- **Cable devices behind an AP were called "Unknown".** The port mapping solved
  Names and IPs only from the DHCP leases and the ARP table *the same*
  router. Only the gateway runs a DHCP server, so stayed up
  every dumb AP every cable device nameless. `build_port_connections()` takes
  now optionally a fleet-wide identity source
  (`identity_leases` / `identity_arp`), which is the mesh aggregator from all
  Compiles config entries. Expressly **only** for name resolution for
  MACs that the router sees in its own FDB anyway — third-party leases
  do not create any devices or unassigned entries. Borrowed identity
  is recognizable as `fleet-dhcp` / `fleet-arp` in the source.

## [1.28.1] - 2026-09-09

### Fixed

- **Edge orientation in a chain.** Hangs one AP behind another AP
  (Gateway → AP1 → AP2), the LLDP edge between the two APs pointed into the
  wrong direction: without a gateway endpoint decided the alphabetical one
  Router ID. Consumers index uplinks over the edge target, thereby
  the twisted edge overwrote the uplink of the upper AP and the lower one
  didn't get one at all - in the "Cable" panel with no ports and no status. The
  Orientation now follows the hop distance to the gateway
  (`_lldp_hop_depths`); only in the case of a real tie does the score remain stable
  ID sorting.
- **Cabling view always showed the gateway as source.** `WiringView`
  set `fromName` to the gateway name and ignored `uplinkTo`. One
  As a result, chain was basically represented as a star, no matter how correct
  the LLDP data was. Frontend bundle rebuilt.

## [1.28.0] - 2026-09-09

> **Better device & topology discovery via LLDP.** Router-to-router cabling
> is now preferably recognized via **LLDP** (real neighbors + physical ports),
> instead of just guessing them from DHCP/ARP/FDB. Optional — works without lldpd
> everything as before, just with less security and clear labeling.

### Added

- **LLDP as the preferred source for router/AP adjacencies.** New collection via
  `lldpcli show neighbors -f json` over the existing asyncssh transport (ubus will
  best-effort tested first). Provides local/remote physical port, chassis ID,
  Management IP and capabilities. Runs as **Method 0** (highest priority) in
  Topology merge and overwrite heuristic edges for the same router pair.
- **Bidirectional detection & conflict handling.** Two routers see each other
  → `confidence: high`, both port sides. One-sided → marked as such. Give way
  LLDP port from bridge FDB port, **wins LLDP**; the conflict is in Diagnostics
  visible.
- **Dynamic router detection from ConfigEntries.** Known routers are shown from the
  existing `openwrt_router` entries (IP/MAC/Hostname/Chassis ID). A
  Known router is never shown as a normal client anymore. No assumption about
  IP order, no fixed router number (1/2/3/N).
- **Richer device data model.** Clients now carry `vendor` (server-side OUI),
  `connection_type` (wired/wireless/router_uplink/unknown), `confidence`, `source`,
  `web_url` (`http://<ip>`) and `last_seen`.
- **Optional Capability `lldp_neighbors`** in the Config Flow Checklist (green/yellow), incl.
  Installation recommendation for `lldpd`. **No** cancellation of the add flow without LLDP.
- **Panel extension.** Router uplinks are included as their own, verified LLDP link
  Port badges shown at both ends; Detail/hover views show neighbor,
  Management IP (web link), ports, VLAN, source, confidence, RX/TX and others.

### Fixed

- **Medium comes from LLDP, not heuristics.** LLDP edges now carry
  `link_type: lan|wifi`, derived from the LLDP interface names. A repeater that
  lldpd operates, will be displayed as a **WLAN repeater** instead of as
  “cable”; conversely, an LLDP-verified copper route wins against that
  STA interface heuristics — just like a WAN port with carrier.
- **Switch detection takes LLDP into account.** Two APs behind an unmanaged switch
  were no longer recognized as switch nodes once lldpd was running because the inference
  only grouped `lan_uplink` edges.
- **Client enrichment reaches the panel.** `vendor`, `connection_type`,
  `confidence`, `source`, `web_url` and `last_seen` are added to the client nodes
  taken over; previously the frontend has silent access to its own OUI table
  resorted to this and the server-side lookup was ineffective.
- **Optional LLDP no longer distorts the ACL deployment result.** Just missing
  `lldp_neighbors`, a successful deploy incorrectly reported "no change".
- **LLDP is no longer queried per poll via SSH.** Neighbors become all
  10 minutes refreshed; an "unavailable" is displayed every 30 minutes (and after every
  ACL redeploy) checked again so that a subsequently installed `lldpd` without
  Reload of the config entry takes effect.

### Notes

- LLDP is **optional** and does not change existing ACL rights (`ACL_VERSION` remains unchanged at 5).
  The LLDP query **does not** trigger the "SSH fallback/degraded" warning.
- **Recommendation** for reliable router-to-router detection on **all** OpenWrt routers:
  `opkg update && opkg install lldpd && /etc/init.d/lldpd enable && /etc/init.d/lldpd start`
- After the update **Restart Home Assistant** (new coordinator fields + frontend bundle).

## [1.27.0] - 2026-09-06

> **Router restart from Home Assistant.** So far only individual ones could be used
> Restart services — you had to do a full device restart
> switch to LuCI or SSH.

### Added

- **Reboot button per router** (`button.<router>_router_neu_starten`)
  Triggers `system/reboot` via ubus. The rpcd ACL blocks the method
  (or if it is not available), the button falls on a remote one
  SSH-`reboot` — the same credentials as the rest of the SSH fallback.
  A timeout of the ubus call is not considered a failure: the router cuts it off
  Connection when shutting down, so the decision is made in this case
  SSH fallback. There is deliberately no coordinator refresh after printing
  triggered - the next regular poll picks up the router again.
  New: `OpenWrtAPI.reboot()`.

## [1.26.6] - 2026-08-23

> **Laggards to the SSH fallback fix from 1.26.4.** Shown on the prod instance
> after the ACL redeploy: 10.10.30.50 continued to fall despite the correct v5 ACL
> into the SSH fallback — the cause was the ACL block cache, not the ACL.

### Fixed

- **ACL block cache: uci denial of a config blocked ALL configs**
  rpcd enforces uci ACLs per config file, keying `_acl_blocked` cache
  but only on `("uci", "get")`. The (refused) ddns sample was poisoned
  thus the uci-wireless fallback for the rest of the session - every subsequent one
  Poll ran into the SSH fallback including “SSH fallback active” notification and
  300s interval. Analogous to the file path fix from 1.26.3, the cache key contains
  for `uci` now the config name.

## [1.26.5] - 2026-08-23

> **Fixed blocking call warning during setup.** The SSL context is not
> built more synchronously in the event loop — HA Core warned with every setup
> “Detected blocking call to set_default_verify_paths … inside the event loop”.

### Fixed

- **`ssl.create_default_context()` blocked the event loop**
  `OpenWrtAPI.__init__` built the SSL context synchronously (the CA bundle will
  loaded from the disk). All HA callers — `async_setup_entry` and
  the three config flow locations — now inject Home Assistants process-wide
  cached contexts (`homeassistant.util.ssl.client_context()` or
  `client_context_no_verify()`) via the new constructor parameter
  `ssl_context`. The protocol selection encapsulates the new HA-side module
  `ssl_util.py`; `api.py` intentionally remains HA-free. The synchronous structure
  only exists as a fallback for standalone/CLI use outside
  an event loop.

## [1.26.4] - 2026-08-23

> **Log hygiene on multi-router setups.** Three perennial favorites eliminated: the
> minute root alert, the unique_id collision when multiple APs share the same
> See the WLAN client and the eternal SSH fallback (including recurring
> HA notification) on routers with a pre-v5 ACL.

### Fixed

- **Routers with old ACL remained in SSH fallback forever**
  `ensure_acl()` could not read the deployed ACL file (from old ACLs
  blocked), even though `file/stat` showed their existence, it left them
  "unverifiable - as-is" - the router remained permanently in SSH fallback
  with 300s polling, and the notification "SSH fallback active" came after each
  HA restart again. Since every ACL since v5 reads its own path
  allowed, an unreadable deployed ACL is by definition obsolete → it becomes
  now deployed again (transient read errors such as timeouts continue to deploy
  NOT to avoid rpcd restarts in case of network blips).

- **root warning spammed ~66×/hour instead of once**
  `reset_ssh_fallback_flag()` runs at the beginning of each poll cycle and sets
  The `_root_warning_logged` latch is also returned - the warning
  "Using 'root' as rpcd user grants full router access" chimed in
  every re-login (~1×/minute per router). The latch now stays for
  the lifetime of the API instance set (once per router and startup);
  the message also names the router host.

- **“Platform openwrt_router does not generate unique IDs” for mesh clients**
  HA-Core necessarily outputs the unique_id of `ScannerEntity`
  `mac_address` (the previous entry-scoped `_attr_unique_id` was
  thereby ignored). Seeing multiple routers/APs see the same client, tried
  Each entry creates an entity with the same MAC unique_id — HA
  discarded the duplicates with an ERROR per client and restart. clients
  are now deduplicated across APs: A hass.data claim register
  ensures that exactly ONE config entry creates the entity per MAC
  (Claims are released again upon unloading).

### Changed

- **Roaming-enabled device trackers**: The (one) tracker entity per client
  The MAC now looks for ALL loaded routers - a client that is between
  Mesh APs roam, remains `home` and reports in the new attribute `connected_ap`
  the hostname of the AP it is currently connected to. He reported previously
  Tracker `not_home` as soon as the client enters the router of the owning entry
  left.

## [1.26.3] - 2026-08-16

> **ACL deployment fixed.** The automatic rpcd ACL deployment was up
> ACL-restricted routers are completely ineffective - affected routers remain
> permanently in SSH fallback with reduced poll interval and increased load.

### Fixed

- **ACL auto-deploy: `NameError` made every deploy attempt ineffective**
  `acl_provisioning.py` used `OpenWrtAuthError`/`OpenWrtResponseError` in
  except clauses without importing them. Once the router `file/read` or
  `file/write` blocked via ACL (exactly the case that the deployment solves
  should), flew a `NameError`, which `async_setup_entry` quietly called “provisioning
  skipped" swallowed. The ACL was never written, the SSH fallback remained
  permanently active. The exceptions are now imported at the module level;
  7 existing tests that cover exactly these paths are running green again.

- **ACL Deploy: SSH fallback was never achieved when `file/write` was blocked**
  An ACL blocked `file/write` comes out of `_call` as
  `OpenWrtMethodNotFoundError` on (conversion after confirmed re-login) —
  But `_deploy_acl` only caught `OpenWrtAuthError`/`OpenWrtResponseError`.
  The error propagated instead of triggering the SSH fallback deployment. Same
  applied to the (non-fatal) rpcd restart via `file/exec`.

- **ACL block cache blocked all `file` paths instead of just the forbidden one**
  The `_acl_blocked` cache worked per `(Objekt, Methode)`. rpcd forces
  `file` ACLs but per path: A single non-released path (e.g.
  `/proc/net/nf_conntrack` with old ACL) sent **all** `file/read`-
  Calls the session into the SSH fallback — the main driver of the increased
  Router load. For the `file` object, the cache key now contains the path
  (or the `command` for `file/exec`).

### Changed

- **rpcd-ACL v5** (`RPCD_ACL_CONTENT`, will be automatic on next boot
  deployed):
  - `/sys/class/net` → `list` — the capability check tests `file/list` on the
    directory itself; the existing glob `/sys/class/net/*` does not cover this.
  - `/usr/share/rpcd/acl.d/ha-openwrt-router.json` → `read` — `ensure_acl()`
    can now verify the deployed ACL via ubus instead of at every start
    rewrite via SSH. Consciously only `read`: `write` on `acl.d` would
    Allow each rpcd HTTP session to extend its own rights.
  - `/etc/init.d/rpcd` → `exec` (write scope) — rpcd restart after a
    ACL deployment also works via ubus.

- **`scripts/ha-openwrt-router.json` synchronized with `RPCD_ACL_CONTENT`**
  The file for the manual scp deployment was on an old version (without
  `file/stat`, `file/exec`, conntrack/sysfs paths) — a manual deployment
  following instructions therefore did not resolve the SSH fallback issue. A new one
  Test prevents future divergence.

- **SSH fallback notification clarified** — now refers to the
  Authorization check in the options flow (automatic deployment) and names it
  correct repo path `scripts/ha-openwrt-router.json` for the manual route.

### Fixed (CI / other bugs revealed by Lint-Gate)

- **Update buttons: `NameError` instead of error handling** — `button.py` caught in
  the check/perform updates handlers four exception classes that were never imported
  (same bug class as in ACL deploy). A button press is never allowed in HA
  hit up: the handlers now start wide and log with traceback.
  The two associated tests that were previously red are running green again.

- **Coordinator: ACL block after first poll threw raw exception** —
  `OpenWrtMethodNotFoundError` was created contrary to the documented intent of
  `_first_poll_optional` not wrapped in `UpdateFailed`; HA logged this as
  "unexpected error". Own except branch added (test green again).

- **Topology: Router ID with trailing underscore without MAC** — without MAC and without
  `host_ip`, the node ID was built as `"<hostname>_"`; the four
  `TestRouterIdFallback` tests are running green again.

- **CI-lint gate fixed** — `ruff check` (current ruff 0.16) found 57
  violations and aborted the test job before the test run: import sorting,
  deprecated `noqa`, `ClassVar` annotations for class dicts, `startswith`-
  Tuple, `dict.values()`, targeted `noqa` for conscious best-effort exceptions.
  `ruff check` and `ruff format --check` now run smoothly.

- **Topology: Repeater override ignored the WAN carrier** — the of
  v1.26.x created helper `_has_wan_carrier()` was never called; the
  Override continued to use the old `gateway_port` exception. Consequences: A
  Wired AP with configured STA interface was used as a "WLAN repeater"
  drawn, and an 802.11s mesh AP behind a trunk port remained as
  “Cable” stand (FDB visibility is not cable proof — mesh APs stand
  same in the FDB). Now the link carrier of the WAN port decides;
  the three associated tests that were previously red are running green again.

- **Topology: “Gateway” role despite WAN IP == own LAN IP** — a dumb AP,
  whose bridged "WAN" reports its own host IP is now called an AP
  classified instead of as a gateway.

## [1.26.0] - 2026-08-15

> **Stability and bug fix release.** Over 30 fixes in 12 files —
> Topology representation, API reliability, exception handling and ACL deployment.

### Fixed

- **Topology: Duplicate connections on switch detection**
  If multiple APs were connected to the same gateway port, the direct ones were
  Gateway→AP Edges not removed even though a switch node was inserted.
  The topology then showed both Gateway→AP and Gateway→Switch→AP.
  `_detect_switch_nodes` now returns `replaced_edge_ids`, which is in
  `build_mesh_snapshot` must be removed before adding the switch edges.

- **Topology: Incorrect WiFi uplink direction in mesh setups**
  If an AP saw the gateway in its client list (possible with Mesh),
  The Edge was incorrectly identified as `AP → Gateway` instead of `Gateway → AP`
  created. The direction is now determined based on the router role (gateway/ap)
  correctly determined.

- **Topology: Gateways with private WAN IP classified as AP**
  Routers behind ISP modems/FritzBoxes often have private WAN IPs (e.g.
  192.168.178.2). `_detect_router_role` incorrectly checked for
  “public IP” and marked it as “ap”. Now any router is considered working
  WAN connection (dhcp/pppoe/static) as gateway.

- **Topology: Crash with missing gateway in `_detect_switch_nodes`**
  If the gateway was missing, the function only returned 2 instead of 3 values,
  which triggered a `ValueError`. The return value is now always
  `(switch_nodes, switch_edges, replaced_ids)`.

- **Topology: FDB key normalization prevents duplicate devices**
  `build_port_connections` mixed normalized and non-normalized
  MAC addresses. Devices with hyphenated MACs (e.g. "AA-BB-CC-DD-EE-FF")
  were added as "unassigned" even though they were already in the FDB.
  FDB keys are now normalized once.

- **Topology: Router ID collisions with identical hostname**
  If two routers had no MAC and the same hostname (e.g. "OpenWrt")
  used, their IDs collided. The ID now includes the host IP as
  Fallback: `{hostname}_{host_ip}`.

- **API: `_call_file_read_shell` was a stub**
  The method always returned `{}`, which means `get_disk_space()` and
  `get_tmpfs_stats()` never provided real data. Now the SSH fallback
  used to execute shell commands.

- **API: Race Condition at `async_close`**
  During the shutdown, parallel `_call()` tasks could still run,
  which resulted in "session expired" errors. A `_closing` flag blocks
  now new calls during the shutdown.

- **API: Double UTF-8 decoding in SSH fallbacks**
  `_asyncssh_run` with `binary=False` already decodes into `str`. The
  SSH fallback methods decoded the return value a second time.
  Redundant decoding has been removed.

- **API: Incorrect `enabled=True` at procd Services**
  `service/list` does not provide `enabled` info, but the code sets
  hardcoded `True`. Now `None` is used (unknown).

- **ACL: `file/exec` was missing from the ACL**
  After ACL deployment, `file/exec` is called to restart rpcd —
  but `exec` was not allowed in the ACL. The restart always failed.
  `file` Permissions now: `["read", "stat", "list", "exec"]`.

- **Exception handler: `asyncio.CancelledError` was swallowed**
  In `coordinator.py`, `topology_panel.py` and `button.py` caught
  `except Exception` blocks also `asyncio.CancelledError`, what
  HA shutdown could block. The handlers were specific
  Exception types restricted.

- **Sensor: 0 dBm classified as "unknown"**
  `_signal_quality` treated `0 dBm` as "unknown". 0 dBm is on
  extremely strong signal (right next to the antenna) and will now
  correctly rated as “good”.

- **Sensor: ISO timestamp with `Z` suffix**
  `_seconds_since` could not parse `2026-08-15T18:00:00Z`
  (Python < 3.11). Das `Z`-Suffix wird jetzt in `+00:00` umgewandelt.

### Changed

- `manifest.json`: Version 1.25.0 -> 1.26.0
- `acl_provisioning.py`: ACL_VERSION 3 -> 4
- `topology_panel.py`: Panel version updated to 20260815-v1.26.0

## [1.25.0] - 2026-07-04

> **Focusing on OpenWrt.** The optional additional features **Fritz!Box (TR-064/DSL)**
> and **Managed Switch** have been completely removed. The integration is now pure
> OpenWrt router functionality.

### Removed

- **Fritz!Box (TR-064/DSL modem):** SOAP/TR-064 client (`fritzbox.py`), coordinator polling,
  Config/Options flow fields as well as the DSL key figures (sync/max rate, SNR margin,
  Line loss) and the DSL curve graph. DSL values come from the upstream
  DSL modem and cannot be derived from OpenWrt data.
- **Managed Switch (external device):** the `switch_dev` config flow step and the
  `switch_*` configuration fields. This branch was an unused setup stub (never was
  polled or evaluated as an entity).

### Changed

- **WAN throughput now always native:** Download/upload rate (`wan_traffic`) becomes
  exclusively from the OpenWrt WAN interface counters (rx/tx byte delta per poll)
  calculated. The previous Fritz!Box path is no longer applicable; Live values in “WAN activity”,
  Footer and edge tooltip remain.
- **Config flow shortened:** `user → checklist` (the intermediate step “Additional devices”
  omitted). Options now only contain the topology debug flag.

> **Note:** After the update, a **restart of Home Assistant** is recommended (remote
> Platform/Frontend Assets). Existing router entries remain unchanged; orphaned
> `fritzbox_*`/`switch_*` keys in the options are ignored.

## [1.24.1] - 2026-07-03

> **Topology fix.** A **Mesh AP** connected via WLAN (e.g. 10.10.30.50 in VLAN 30)
> was incorrectly displayed as **“cable”** in the topology.

### Fixed

- **Mesh AP as a “cable” instead of WLAN:** The repeater/WLAN detection
  (`topology_mesh._has_active_sta_interface`) required a client STA association
  (BSSID **and** signal). An 802.11s **Mesh Point** backhaul does not deliver either
  classic STA client - this means that the "repeater override" did not work and the
  Gateway Bridge FDB learned AP remained a `lan_uplink` (“cable”). A mesh point interface
  is now considered a WLAN uplink solely due to its (active) presence.
- **Cross-subnet mesh without edge:** A mesh AP in a **different** subnet/VLAN (VLAN 30
  under a VLAN-10 gateway) was not detected by any detection method (subnet fallback
  only works in the same /24) and fell back to the frontend default “cable”. A
  Unconnected AP with active mesh/STA interface now gets a verified one
  `wifi_uplink` to the gateway - even across VLAN boundaries.
- **Hardening:** `get_sta_interface_details` (UCI fallback) now skips **disabled**
  wifi-ifaces so that a disabled Mesh/STA entry does not have a wired AP
  incorrectly switches to WLAN.

> Note: The Mesh AP then appears as a **“WLAN repeater”** (the UI currently differentiates
> `wired` / `mesh` / `repeater`; a verified WiFi uplink is `repeater`). What is important is:
> no longer “cable”.

### Tests

- `test_topology_mesh.py`: Mesh AP (mode=mesh point, without bssid/signal) → `wifi_uplink`;
  wired mesh-capable AP (WAN carrier) remains `lan_uplink`; Cross-subnet mesh AP gets
  `wifi_uplink` fallback; Router without STA/Mesh in foreign subnet still doesn't get anything
  Edge. `_has_active_sta_interface` unit tests. `test_api.py`: UCI fallback skipped
  disabled ifaces. Total suite: 597 green.

## [1.24.0] - 2026-07-03

> **Multi-router release.** Multiple OpenWrt routers (e.g. 10.10.10.1, .2, .4 — identical
> Cudy WR3000) could not be reliably added in parallel: Router 1 worked
> second/third broke off or didn't come up cleanly after the green checklist. were the cause
> the `unique_id` derivation and the order of ACL deployment in the setup — both are now
> fixed. New multi-router smoke test proves: .1/.2/.4 then exist as their own
> Entries/devices, without incorrect `already_configured` termination.

### Fixed

- **Second/third router was rejected as "already configured":** The `unique_id`
  was formed from the router MAC (`config_flow.py`). But OpenWrts `system board` delivers
  usually no top-level `mac` field at all, and identical devices can use the same placeholder field.
  or report empty MAC — then all routers collided on one `unique_id` and the second
  aborted with `already_configured`. The `unique_id` is now **host-based**
  (`host:port`, see new helper `_compute_unique_id`): different (fixed) IPs are
  always separate entries, a real re-add of the same host will continue
  correctly prevented.
- **Router did not come up cleanly after the green checklist / only after reload:** The ACL deploy
  ran in `async_setup_entry` **after** the first data fetch. The API client caches the
  before deployment, ACL-blocked ubus methods permanently (`_acl_blocked`) and switched
  it continued briefly even after deployment - the router ran degraded until the next reload.
  Now the ACL is deployed **before** the first refresh, then logged in again and the
  Block cache emptied (new method `api.reset_acl_blocked()`), so that the first poll is already
  uses the newly released methods.

### Changed

- **First-refresh hardening:** Will be a core ubus method at the very first poll (setup).
  blocked by the ACL that has just been deployed (`OpenWrtMethodNotFoundError`), the
  Coordinator returns to empty defaults instead of throwing `ConfigEntryNotReady` — the router
  comes up instead of hanging in "Will repeat." True Connection/Timeout/Auth/
  Response errors propagate unchanged; In continuous operation, the strict fail-fast remains.
- **`network_wireless`-Capability** is now also considered fulfilled when wireless via
  hostapd **or** UCI is reachable (not just `network.wireless/status` or `iwinfo`).
  No more false "Critical" alarms on stock Cudy firmware designed for
  `network.wireless/status` rc 2 delivers and has no iwinfo.

### Tests

- New multi-router smoke test (`test_config_flow.py`): adds .1/.2/.4 in sequence
  same domain, drives the real `_abort_if_unique_id_configured()` and proves three
  separate entries without interruption; adding the same host again breaks correctly.
- `_compute_unique_id` unit tests (distinct hosts, shared/empty/all-zero MAC → anyway
  unique), setup order test (ACL before first-refresh + `reset_acl_blocked`),
  First-poll hardening tests, `network_wireless`-via-UCI test. Total suite: 587 green.

## [1.23.0] - 2026-07-03

> **Checklist release.** After a successful ACL deployment, "File read access" and
> “Wi-Fi status” is still red (mistakenly as “Critical permissions missing”), even though the
> Integration works. Verified on the real Cudy WR3000 (10.10.10.1): now all 9 points green.

### Fixed

- **File read access remained red:** The rpcd-`file` object checks read access PER PATH. The ACL
  under `read.file` only granted ddns paths — `/etc/openwrt_release`, `/sys/class/net/*` (Bridge-FDB,
  Interface statistics, port numbers), `/proc/net/arp` and conntrack were blocked and stood out
  SSH back. These read-only system paths are now in the ACL → file/read runs directly via ubus
  (faster, no SSH required). `ACL_VERSION` 2→3 triggers an automatic redeploy at the next start.
- **WLAN status remained red:** Some firmware (Cudy Stock) provides for `network.wireless/status`
  ubus INVALID_ARGUMENT. The WLAN data comes via iwinfo/hostapd anyway - the capability applies
  now considered fulfilled if `network.wireless` OR `iwinfo` works. No more false “Critical” alarms.
- **Manual instructions fixed:** The checklist note showed `scp ha-openwrt-router.json root@…`,
  which points to a file that the user does not have. Now: Reference to the auto-deploy checkbox
  (including the dropbear-`PasswordAuth` commands that the SSH fallback needs) plus a working one
  manual `cat > acl.d/… <<'EOF'` block dynamically generated from the real ACL content.

### Notes

- Auto-deploy the ACL (checkbox) requires active SSH password login on the router
  (dropbear `PasswordAuth on`, on some devices additionally `RootPasswordAuth on`).

## [1.22.0] - 2026-07-03

> **Transport release.** The SSH fallback now runs pure-Python via **asyncssh** —
> `sshpass`/`ssh` binary no longer necessary on the HA host. On HAOS and typical
> Containers previously had the fallback effectively dead (sshpass not installed). All
> Wrapper signatures and return contracts remain unchanged.

### Fixed

- **SSH fallback dead on hosts without `sshpass`:** The entire SSH fallback layer
  (hostapd clients, WLAN status, bridge FDB, ARP, WAN statistics, opkg update,
  ACL-Deploy) silently failed on HAOS/containers because `sshpass` is not there
  exists (spawn error). Transport is now in-process asyncssh — the password
  only ends up as an asyncssh-`password` argument, never in argv/env/Log.
  Verified on the real Cudy WR3000 (6/6 data sources including SSH fallbacks).

### Changed

- `manifest.json`: `requirements: ["asyncssh>=2.22.0"]` (HA installs the dependency
  automatically when updating), `loggers: ["asyncssh"]`.
- The key auth retry (if password is rejected → `~/.ssh`-Keys/Agent) now also applies
  for the six direct call sites and detached commands, not just the wrappers.
- `_safe_subprocess_exec` remains (regression tested) but has no productive ones
  callers more.

### Tests

- `test_sshpass_security_v1179.py` → `test_ssh_transport.py` (11 tests, asyncssh mocked);
  the detached wrapping tests from `test_subprocess_lifecycle.py` were ported there.

### Docs / Security

- README/SSH_SETUP: sshpass → asyncssh. **Plain text router password from `SSH_SETUP.md`
  removed** (was there on line 73 — remains in the Git history; password rotation recommended).

> **Router Note:** SSH fallback requires `dropbear` with `PasswordAuth` active
> (on some devices additionally `RootPasswordAuth`). If it's out, it reports it
> Checklist step since v1.20.1 has a clear error instead of silently failing.

## [1.21.0] - 2026-07-03

> **Port Mapping Release.** Topology showed devices on wrong physical ports —
> The cause was incorrect binary parsing of the Bridge FDB (8 instead of 16 bytes per entry,
> `is_local` ignored) plus a case mismatch in the DHCP lease lookup. Now there is one
> real port→device data model with confidence levels — and the port tiles show what
> attached.

### Fixed

- **brforward parsing corrected:** `/sys/class/net/br-lan/brforward` consists of
  16-byte `struct __fdb_entry` records — the old 8-byte parser read every second
  Entry as garbage and ignored `is_local`, causing **Router's own MACs as
  connected devices on ports appeared**. Multicast/Broadcast/Null MACs will be
  filtered, `port_hi` is taken into account, VLAN subinterface member (`lan1.10`)
  count towards the physical port.
- **Lease lookup case-normalized:** DHCP leases are UPPERCASE keyed, FDB MACs
  lowercase — the hostname lookup always came to nothing and ports showed
  raw MACs instead of device names.
- **Deterministic device selection:** `connected_device` followed the random one
  FDB order and could change with each poll. Devices are now following
  Confidence → Name → MAC sorted.

### Added

- **Port→Device Data Model** (`topology_ports.py`): per port `connected_devices[]`
  with Name/IP/MAC/Source (`fdb+dhcp+arp`) and Confidence (`high`/`medium`/`low`/
  `none`), `primary_device`, `device_count`, `has_downstream_switch`, `web_url`.
  No fake assignments: Identities without a reliable FDB port end up in the
  `unassigned` bucket (`unknown_port`), pure lease ghosts are discarded,
  WLAN clients never appear on LAN ports, the WAN port never gets FDB devices.
- **ARP table as data source:** `get_arp_table()` (MAC→IPv4) via ubus
  `file/read /proc/net/arp` with SSH fallback — resolves devices with static IP without
  DHCP lease on; `get_trunk_port_map()` uses the prefetched maps (no duplicate
  FDB read more per cycle).
- **Topology UI — Port tiles:** second line with device name/IP, `n Geräte`,
  `Switch/AP`, `Internet` (WAN) or `Unbekannt`; Hover tooltip lists up to
  6 devices with confidence point; **Click opens a port detail panel**
  Status/Speed/VLANs and all devices including clickable `http://<ip>` link
  (new tab, `rel="noopener noreferrer"`, IP is validated on the client side).
- **Device icons per port:** The wired ones appear under the port bar
  Devices as grouped dots per LAN port (max. 4 + overflow) — Mesh APs on
  Trunk port with router icon and "To Access Point" jump.
- **Mesh: Nearest switch rule:** Devices that have an AP itself on its
  Access page looks are attributed to the AP and no longer flat on the
  Gateway trunk port placed; the AP itself appears there as the primary device.
- **Debug option** (`topology_port_debug`, options dialog): returns in
  auth-protected snapshot per port the raw mapping (FDB MACs, DHCP/ARP hits,
  filtered MACs, final status, justification). HA-Diagnostics contain instead
  a **PII-free `port_mapping` summary** (counts, confidence, sources);
  the new `arp_table` is redacted there as a count like the DHCP leases.

### Changed

- The panel renders old snapshots without the new fields unchanged as before
  (all new fields optional; legacy `connected_device` string is retained
  and continues to show the AP hostname on the trunk port).

## [1.20.1] - 2026-07-03

> **Checklist fix release.** “Set up permissions automatically” in the setup showed at
> Failed without comment using the same form again — and could on ACL-restrictive routers
> (e.g. Cudy WR3000) never work due to their principle.

### Fixed

- **Feedback on ACL deployment:** The checklist step now shows the result —
  `acl_deploy_failed` (ubus **and** SSH rejected), `acl_already_current` (ACL was already
  current - cause lies somewhere else), `acl_deploy_no_change` (written, but rights according to
  Re-Check unchanged) and a green success line. Before the re-check: 2 s waiting period +
  a login retry (rpcd restart race).
- **Phantom line removed:** "File Execution (Bridge FDB, ARP)" was never tested and was
  Permanently red on EVERY router - this meant that the overall green status was unattainable and the
  Deploy checkbox always appeared. `file/exec` is no longer used at runtime since 1.15.6.
- **rpcd session leak in checklist step:** The throwaway API instances (Deploy + Re-Check)
  are now closed via `async_close()`.

### Added

- **SSH fallback for the ACL deployment:** Does the router block ubus `file/write` (chicken-egg:
  the deployment needs exactly the file rights that the ACL would grant in the first place), the ACL
  written via SSH with the same credentials and restarted rpcd (sshpass -e —
  Password never in argv). *SemVer note: strictly speaking a minor feature; as a patch
  published because the auto-deploy that has been advertised since 1.15.4 is only available across the board
  makes it functional.*

### Changed

- `ensure_acl`/`check_and_deploy_acl` throw now if deploy fails but is necessary
  `AclDeployError` instead of silent `False` (setup remains untouched - `async_setup_entry` catches
  continue to deal with all errors in a best-effort manner).

## [1.20.0] - 2026-07-03

> **HA compatibility release.** Review against HA core standards as of July 2026
> (current HA 2026.7): fixed a hard deadline, made CI honest, translations
> completed. No behavior change on HA ≥ 2026.2.

### Fixed

- **HA-2026.8-Deadline:** `DataUpdateCoordinator` now explicitly receives `config_entry=` —
  implicit ContextVar passing is removed in HA 2026.8; without the fix, among other things,
  the reauth start from the coordinator.
- **Dead code removed:** Sync fallback `hass.http.register_static_path` in the topology panel
  (unreachable anyway due to the module import from `StaticPathConfig`; obsolete since HA 2024.6).

### Changed

- **Minimum HA version honestly declared:** hacs.json floor from 2024.1.0 to **2026.2.0**
  (the code actually required ≥ 2024.11 — options/reauth flow crashed on older cores).
- `manifest.json`: `integration_type: "hub"` added.
- README: dynamic version/test badges (badge was frozen at 1.15.6),
  explicit minimum HA specification.

### Added

- **German translation** (`translations/de.json`, 109 keys). The EN source
  (strings.json/en.json) is now consistently English — checklist step and some
  Entity names were previously German in the EN master.
- Router Failure Notification Blueprint: modern plural syntax
  (`triggers:`/`actions:`, `action:` instead of `service:`), `source_url`, `min_version`.
- CHANGELOG: missing [1.19.0] entry added (release appeared without changelog).

### CI

- **Release Gate:** `release.yaml` only creates releases according to green `test` and
  `hassfest` jobs.
- **Test Matrix 3.13/3.14** (previously 3.12/3.13): Under Python 3.12, pip only solved HA 2024.x
  on, under 3.13 maximum HA 2026.2 — HA 2026.3+ requires Python ≥ 3.14. The weekly
  ha-compat-Check now pins the actual latest HA version instead of silently pinning it against one
  to test older ones.

### Notes / Open

- Planned (see TODO.md): Migration of SSH fallback/outage notifications to the
  Repairs system (`issue_registry`) including i18n of the previously hard German message texts.
- Not affected by current deprecations (verified): Device tracker changes
  2026.6 (`battery_level`/`location_name`), `show_advanced_options`,
  Update listener+reload pattern.

## [1.19.0] - 2026-05-28

> **Stability release after rpcd OOM forensics.** Addresses those in the 24h production diagnosis
> proven residual cause: rpcd session leak on the router due to re-login churn.

### Fixed

- **rpcd session leak:** Upon re-login, the previous ubus session now becomes active via
  `session.destroy` destroyed instead of being orphaned on the router (cause of rpcd OOM on
  productive hardware).
- **Re-login churn stopped:** ACL blocked ubus methods are cached per session and not
  tried again with every poll - previously every poll provoked new login cycles.
- **ACL re-validation:** The rpcd ACL is checked against the target content every time it is started and
  Drift updated (previously only deployed during initial installation).
- **Setup robustness:** Optional `topology_card` import is guarded — setup survives this
  Missing WIP module.

### CI / Tests

- `ruff format` via the codebase (CI format check).
- Sync sensor tests use `asyncio.run` (Fix for CI on Python 3.12+).

### Docs/Diagnostics

- v1.19 scope document after v1.17.9 crash forensics (`docs/v1.19-scope.md`).
- 24h production baseline as JSONL (`diagnostics/prod-24h-baseline.jsonl`).

## [1.18.0] - 2026-04-29

> **Hardening release.** No guaranteed fix for the sporadic HA crashes under load — the proof comes from the 24-hour production diagnostics running in parallel. v1.18.0 closes detectable leaks in the subprocess and panel lifecycle and provides the measurement tooling that allows v1.19 to address the residual cause.

### Hardening — Subprocess Lifecycle (F4)

- **Central helper `_safe_subprocess_exec`** in `api.py`. All 11 previously direct `asyncio.create_subprocess_exec` calls have been replaced by `_run_ssh` / `_run_ssh_binary` / `_run_ssh_detached`; all three helpers run on the same leak-free spawn path. Guaranteed cleanup sequence `terminate → shielded wait(2s) → kill → shielded wait(2s)` on EVERY exit path: success, non-zero rc, timeout, spawn-fail (`OSError`/`ValueError`), generic exception, `CancelledError` mid-flight AND `CancelledError` mid-cleanup.
- **6 previously leak-prone positions** migrated to `api.py`: `get_wan_status` rx/tx fallback, `_set_wifi_state_ssh`, `_get_wifi_status_ssh`, `_get_network_interfaces_ssh`, `get_bridge_fdb` (binary, NUL-safe), `perform_system_update` (opkg, detached).
- **Double Cancel Hardness (Release Gate Fix)**: both `proc.wait()` in the finally block are now `asyncio.shield` wrapped; a cancel during the cleanup marks `cleanup_cancelled=True` internally, but still escalates until SIGKILL + final reap and only re-raises `CancelledError` afterwards. Result: no more zombies and no more pipe FDs open, even under HA shutdown pressure.
- **Sentinels** for non-OS return codes: `SUBPROCESS_RC_TIMEOUT=-1`, `SUBPROCESS_RC_FAILED_TO_SPAWN=-2`, `SUBPROCESS_RC_CANCELLED=-3`. Callers distinguish themselves without `None` optional dance.

### Hardening — Panel Lifecycle (F3)

- **Reference counting** in `topology_panel.py`: every `async_setup_entry` bumps `_PANEL_REFCOUNT_KEY`, every `async_unload_entry` decrements. During last unload, the sidebar is removed via `async_remove_panel` and the snapshot view **soft-disabled** — `OpenWrtMeshSnapshotView.get()` then responds with `HTTP 410 Gone` until a new entry resets the flag. Accepted trade-off: the static frontend path remains registered (HA aiohttp router is append-only, byte-constant, no leak).
- **Setup-Failure-Recovery (Release-Gate-Fix)**: per-stage flags `_PANEL_STATIC_BOUND_KEY` / `_PANEL_VIEW_BOUND_KEY` allow a retry after partial failure to add the missing stage without registering already bound resources twice. Master flag `_PANEL_REGISTERED_KEY` is only set after complete success; Refcount is rolled back in case of failure. `asyncio.Lock` (`_PANEL_SETUP_LOCK_KEY`) serializes concurrent setup calls during HA boot with multiple config entries.
- **`async_unload_entry`** now also calls `async_teardown_topology_panel(hass)` and `entry.runtime_data.api.async_close()` (defensive try/except, both non-blocking on router failure — no RPC).

### Fixed

- **opkg update quote bug (pre-existing, now fixed).** The filter command `grep -v -E '^addon-|^luci-' | cut -d' ' -f1` contained single quotes that broke the old naive wrapping `nohup sh -c '<cmd>' &` — the remote bash interpreted pipe tokens instead of regex OR. `_run_ssh_detached` quoted `remote_cmd` now POSIX compliant via `shlex.quote()`. Verified with `shlex.split(remote, posix=True)` round-trip test.

### Added

- **F5 aggregator skeleton (disabled).** Method `_call_aggregator()` and schema version validator `_parse_aggregator_response()` in `api.py`; `CONF_USE_AGGREGATOR` / `DEFAULT_USE_AGGREGATOR=False` / `AGGREGATOR_SCHEMA_VERSION="1.18.0"` / `AGGREGATOR_REMOTE_SCRIPT_PATH="/root/ha-collect.sh"` in `const.py`. `_call_aggregator()` raises `NotImplementedError` until the remote script is deployed in v1.19+. Activation only takes place after a 24-hour diagnostic evaluation.
- **24h production sampler** `scripts/_prod_24h_sample.sh`. Read-only, pure `/proc` + `ps` + `find` (no `lsof` needed — works in containers). 60s interval, JSONL output with RSS / VmSize / Threads / FD-Total / FD-by-Type (socket / pipe / file) / Subprocess-Count / Zombie-Count. Evaluation decision rules documented in the script header.
- **API**: new `OpenWrtAPI.async_close()` method dropped session tokens + caches without RPC. Called from `async_unload_entry`.

### Tests

- **484 green** (+36 new ones compared to v1.17.9):
  - `tests/test_subprocess_lifecycle.py` — 11 tests including cancel-during-cleanup escalation, NUL bytes round trip, quote round trip via `shlex.split`.
  - `tests/test_panel_lifecycle.py` — 13 tests including refcount idempotence, re-arm after load unload, setup failure rollback (both static-path and panel-register), retry-skips-already-bound-stages.
  - `tests/test_aggregator_skeleton.py` — 11 tests for feature flag defaults, schema version drift, JSON parse validation.

### Notes & Disclaimers

- **This is not a crash fix release in the strict sense.** We have closed real leaks in 6 subprocess paths and hardened the panel lifecycle, but whether the sporadic HA crashes under load will disappear will only be proven by the 24-hour production diagnostics running in parallel. If FD trend continues to increase monotonically after v1.18.0, v1.19 continues with the aggregator path (F5).
- **Backward-compatible**: no migration steps necessary, no config entry schema change, no entity break.
- **F5 Aggregator** is disabled (default-off) — skeleton code only, raises `NotImplementedError` when enabled.

## [1.17.9] - 2026-04-29

### Security

- **🔴 sshpass password was exposed via command line.** Until v1.17.8, all SSH fallback calls in `api.py` were executed as `sshpass -p <password> ssh ...`. The plaintext password ended up in `/proc/<pid>/cmdline` and was visible to every process on the same system (HA container, WSL2, Docker host) via `ps aux`. Fix: all 12 SSH call points in `api.py` changed to `sshpass -e`; the password is now passed to the subprocess via `SSHPASS` env variable (new helper `_ssh_env()` + extended `_build_ssh_cmd`). Affected paths: WAN status, RX/TX bytes, hostapd clients, iw station dump, WiFi control, UCI show, network interfaces, bridge FDB, opkg update.
- 4 new regression tests (`tests/test_sshpass_security_v1179.py`): source code scan for `-p <pw>` pattern, `_ssh_env()` helper compatibility, `_build_ssh_cmd` verification for password and key auth path.

### Changed

- **`manifest.json`: `requirements` is now empty.** The entry `aiohttp>=3.9.0` was redundant — `aiohttp` is always supplied by Home Assistant as a core dependency. External pip entry could slow down the HACS resolver and theoretically lead to version conflicts with the HA internal aiohttp version. HA convention: `requirements` only lists libraries that do NOT come with HA.

### Tests

- 448 green (+4 new, +3 from v1.17.8 memory suite).

## [1.17.8] - 2026-04-29

### Fixed

- **Wiring view: Medium mapping was semantically inverted.** In `WiringView.tsx`, `uplinkType='mesh'` (backend `mesh_member`, unverified subnet fallback) was shown as "WLAN" and `uplinkType='repeater'` (backend `wifi_uplink`, verified via STA-MAC) as "Mesh?" Correct mapping: `wired→Kabel`, `repeater→WLAN`, `mesh→Mesh?`.
- **Wiring view: "-60 dBm" default simulated real signal.** `api.ts` replaced `backhaulSignal: number` with `?? -60` — `mesh_member` edges (no signal attribute) thus reproducibly showed "-60 dBm" as if it were a measured value. New flag `backhaulSignalKnown` marks real RSSI values; Wiring status otherwise shows `verbunden` (WLAN) or `vermutet · <ip>` (Mesh?).
- **Wiring View: Default hostname "OpenWrt" → unconfigured router.** Freshly flashed routers (hostname `openwrt`/`lede`) are now displayed as an italicized "`<ip>` (unconfigured)" instead of an equivalent wiring line.
- **Wiring view: STA port for WLAN repeaters.** Backend sets `ap_port=null` at `wifi_uplink` edges (no physical port). WiringView now shows `STA` for Medium=WLAN, instead of empty `—`.

### Tests

- 441 tests green (unchanged — bugs are only in the frontend adapter and the view component; backend edge schema is correct).

## [1.17.7] - 2026-04-29

### Fixed

- **Topology: AP3 was incorrectly displayed as "WLAN Repeater" even though it was connected via cable.** The v1.17.5 repeater override in `topology_mesh._detect_inter_router_edges()` was already triggered as soon as *any* `sta_interfaces` entry for a router was present. UCI fallback in `api.get_sta_interface_details()` also lists deactivated/deregistered wireless sections - without `bssid` and without `signal`. Such stale entries labeled cable APs as repeaters. Fix: two helpers `_has_active_sta_interface(data)` (requires `bssid`+`signal`) and `_has_wan_carrier(data)` (checks `port_stats[wan].up`); The override now only applies if the STA-Iface is actively associated *and* the WAN port does not have a link carrier. Real WLAN repeaters (e.g. OpenWrt) remain unchanged on `wifi_uplink`.

### Added

- **New sidebar view "Cabling"** — structured table of all inter-router connections: source/port → destination/port, medium (cable/WLAN/mesh?), VLAN tags and status (speed or dBm). Sorted by medium (cable first). Clicking on a line opens the DetailPanel of the target AP.
- **Colored VLAN Badges in Gateway and AP Cards** — each VLAN ID now has a consistent color (same 7-color palette as port chips and edge labels). VLAN 30 looks identical everywhere.
- **Minimap header with title "Overview"** — the minimap container looked like an orphan fragment at the bottom right without a label. Now clearly visible as an overview window.

### Changed

- **Active/inactive contrast of the LAN port chips significantly increased.** Down ports receive dashed frame, opacity 0.45 and no LED glow. The VLAN coloring only applies to up ports - the link status is therefore the dominant visual signal, regardless of the configured VLAN.
- **Shared VLAN Color Utility:** `VLAN_COLORS` + `vlanColor()` extracted from `PortStrip.tsx` to `utils/vlanColor.ts`. Now shared by PortStrip, GatewayNode, APNode and WiringView — guarantees deterministic consistency per VLAN ID.

### Tests

- `tests/test_topology_mesh.py` added 3 new cases:
  - `test_repeater_override_skipped_when_wan_carrier_up` — the actual AP3 case
  - `test_repeater_override_skipped_when_sta_inactive` — UCI stale entry is ignored
  - `test_repeater_override_active_when_sta_assoc_and_wan_down` — Regression protection for real repeaters
- Total: 441 tests green (+3).

## [1.17.6] - 2026-04-29

### Fixed

- **Hotfix for v1.17.5: Browser cache bust for topology panel.** `_PANEL_VERSION` in `topology_panel.py` has not been incremented for 9 days (stuck on `"20260420d"`). The `?v=…` query parameter at the bundle URL was therefore constant - browsers continued to load the cached old bundle and the WLAN repeater badge / port inline label from v1.17.5 was not visible. Bump on `"20260429a"`. If you still see the old UI after an update, do a hard reload (Ctrl+F5) in the topology panel.

## [1.17.5] - 2026-04-29

### Fixed

- **Topology: WLAN repeaters were incorrectly displayed as "cable".** Method 2 (WiFi client cross-reference) in `topology_mesh.py` failed because the STA-MAC of a repeater router did not end up in the lookup — `router_macs` only contained LAN-MAC + AP-mode BSSIDs. Method 1 (DHCP lease) then intercepted the Edge as `lan_uplink` → Frontend mapped it to `'wired'` → Badge “Cable”. Fix: new method `OpenWrtAPI.get_sta_interface_details()` (iwinfo + UCI fallback) collects STA interface MACs; `topology_mesh._detect_inter_router_edges()` writes it into the `router_macs` lookup. Additionally: Repeater override upgrades existing `lan_uplink` edges to `wifi_uplink` as soon as `sta_interfaces` is available for the target router (covers the case that the gateway also issues a DHCP lease).

### Changed

- **Topology edges now carry port information between routers.** Inter-router edges (`lan_uplink`) also provide `ap_port` (`"wan"`) and `vlan_tags` (list of VLAN IDs on the gateway port via `port_vlan_map`) in the attributes. The front end draws a label such as `LAN3 · V30 · 1G` (Untagged) or `T:10,20,30` (Trunk) inline on the connection, plus `WAN` on the AP side. Tooltip shows VLAN structured (`Trunk 10, 20, 30` or single ID).
- **New UplinkType `'repeater'`** — Badge “WLAN Repeater” (amber) instead of “Mesh”; `'mesh'` is now explicitly subnet fallback ("Mesh?", unverified). MobileView and EdgeTooltip were updated synchronously.

### Added

- `OpenWrtCoordinatorData.sta_interfaces` — List of STA mode wireless interfaces (for WLAN repeater detection).
- 4 new tests in `tests/test_topology_mesh.py` (STA-MAC lookup, repeater override, VLAN tag enrichment, port info in subnet fallback) + 1 in `test_coordinator.py` (`as_dict` exports `sta_interfaces`). Total: 438 tests green.

## [1.17.4] - 2026-04-29

### Changed

- **Sensor explosion rolled back:** With the fix in v1.17.3, ~180 entities per router suddenly appeared — many of which (per-VLAN, per-switch-port, per-radio-detail, per-AP-metric) are unnecessary for most setups and have therefore been switched to default disabled:
  - `OpenWrtInterfaceSensor`, `OpenWrtInterfaceRateSensor`: Per interface RX/TX/Rate
  - `OpenWrtPortSensor`: Per switch port status/speed/RX/TX
  - `OpenWrtRadioSensor`: Per-Radio Signal/Noise (dBm)
  - `OpenWrtAPInterfaceSensor`: Per-AP-Interface Channel/Frequency/TX-Power/Bitrate/HW-Mode/HT-Mode/Mode/Quality/Clients
- **VLAN bridge interfaces** (`br-lan.40`, `eth0.30` etc. — everything with `.` in the name) are no longer created as sensors. Per-VLAN status provides `gateway.vlans` as an attribute anyway.

### Fixed

- **One-shot migration for existing installations:** Anyone migrating from v1.17.3 or earlier already had all dynamic sensors enabled in the registry. During the first setup after the update, these are now automatically deactivated via `RegistryEntryDisabler.INTEGRATION` (Patterns: `_iface_`, `_rate`, `_radio_`, `_ap_`, `_port_`). Idempotent — sensors that have been manually reactivated remain activated.

## [1.17.3] - 2026-04-29

### Fixed

- **True reason for the "disappeared" entities** (episode to v1.17.1/v1.17.2): The diagnosis across two releases was incorrect — there were no duplicate devices. The real error: all entities with `device_info.configuration_url` returned `https-insecure://host:port`, which HA's `_validate_configuration_url` with `ValueError: invalid configuration_url` rejects. Result: 25+ sensors failed to add, only the 3 entities without `configuration_url` (Connectivity, WAN Connectivity, Router Status) got through. Fix: new helper `url_scheme_for()` in `const.py` which collapses the internal marker `https-insecure` for URL generation to `https`; all 18 `configuration_url` designs converted to `sensor.py`, `switch.py`, `button.py`, `device_tracker.py`, `topology_entities.py`.

## [1.17.2] - 2026-04-29

### Fixed

- **Duplicate devices in HA registry after v1.17.0** (follow-up fix to v1.17.1): v1.17.1 restored the correct device identifier, but HA does not automatically move existing entity↔device associations — users continued to see two OpenWrt devices (one with 3 entities, one with the remaining ~30). A device registry migration now runs automatically during setup: Orphan MAC devices are recognized, their entities are transferred to the canonical `entry_id` device, and the orphan device is deleted. Idempotent — nothing happens on newly installed systems.

## [1.17.1] - 2026-04-28

### Fixed

- **Entities disappear after update to v1.17.0** (`device_info` inconsistency): The new `RouterStatusSensor` and both `binary_sensor` entities used `(DOMAIN, mac)` as the device identifier instead of `(DOMAIN, entry.entry_id)` like all other platforms. Consequence: HA created a second device in the registry that only had the 3 new entities - the ~30 old sensors were still attached to the original device, but in the UI they looked as if they had disappeared. Fix: all entities now use `entry.entry_id` uniformly.
- **Topology: Repeater backhaul detection improved** (`topology_mesh.py`): Inter-router edges now additionally use all interface IPs (`network_interfaces`) and AP BSSIDs (`ap_interfaces`) as match candidates. This means that APs are recognized as a WiFi uplink even if they log on to the gateway via a secondary IP/MAC (e.g. STA backhaul).
- **Topology: Client nodes provide `is_wifi_client` flag** (`topology_diagnostic.py`): Clients from hostapd now explicitly receive `is_wifi_client: true` so that the frontend can reliably distinguish between WLAN and cable connections.
- **Topology Panel: False "Unregistered Router" warnings** (`useAlerts.ts`): Severity reduced from `warning` to `info`, patterns narrowed (no more generic `/router/i` and `/gateway/i` — these match smart home hubs like *BresserGateway*). Manufacturer match alone no longer triggers a warning. Added persistent whitelist via `localStorage.openwrt_topology_ignored_routers`.

## [1.17.0] - 2026-04-28

### Added

- **Router Connectivity Binary Sensor** (`binary_sensor.*_connectivity`): Shows `ON` if the router is reachable, `OFF` if not. Always available — even when the router is offline. Attributes: `last_seen`, `consecutive_failures`, `error_type`.
- **WAN Connectivity Binary Sensor** (`binary_sensor.*_wan_connectivity`): Shows `ON` when the Internet is available, `OFF` when the router is reachable but WAN is down.
- **Router Status Sensor** (`sensor.*_router_status`): Enum sensor with states `online`, `offline`, `auth_error`, `timeout`, `response_error` — shows the exact error type in the event of failures.
- **Persistent HA Notification**: After 3 consecutive failed polls, a warning appears in the HA Notification Center. Will be deleted automatically when the router is accessible again.
- **Automation Blueprint** (`blueprints/automation/openwrt_router_outage_notify.yaml`): Ready blueprint for push notifications in case of router failure. Configurable: waiting time, notify service, message body, optional recovery message.

## [1.16.2] - 2026-04-28

### Added

- **Set up ACL automatically**: In the checklist step of the setup, a checkbox “Set up permissions automatically” appears if ubus permissions are missing. One click writes the rpcd ACL file directly to the router via ubus and restarts rpcd — no SSH, no manual `scp` necessary. The permissions are then immediately rechecked and the updated list is displayed.

## [1.16.1] - 2026-04-28

### Fixed

- **Login crash during setup** (`AttributeError: _root_warning_logged`): `_root_warning_logged`, `_auth_failure_count` and `_auth_backoff_until` were initialized in `api.py` only in `reset_ssh_fallback_flag()`, not in `__init__`. Every first `login()` call on a fresh API instance failed with a `AttributeError` — the setup wizard showed a generic error with no indication of the cause.
- **Existing integrations → HTTPS error after update** (Migration v1→v2): `DEFAULT_PROTOCOL` was changed from `"http"` to `"https-insecure"` in v1.16.0. Old config entries without a saved `protocol` field reverted to the new default and tried HTTPS/443 instead of HTTP/80 — connection error when loading existing integrations. Fix: `async_migrate_entry` automatically adds `protocol: http` to old entries.

## [1.16.0] - 2026-04-28

### Fixed

- **Default port 443 / HTTPS Self-Signed**: Default port was incorrectly 80 (HTTP). Since most OpenWrt routers use HTTPS on port 443, the new standard is 443 + HTTPS Self-Signed.
- **Login bug with HTTPS**: The protocol selection was previously only displayed *after* the connection test — the test therefore always used HTTP, which inevitably failed with port 443. Protocol is now part of the first step.

### Added

- **Device selection in setup**: After the router connection, checkboxes for additional devices appear:
  - ☐ **Fritz!Box DSL modem** — DSL statistics, 24h speed chart, ping
  - ☐ **Managed Switch (OpenWrt)** — Port statistics of a separate switch
- **Package Installation Notes**: If ubus permissions are missing, the checklist step displays ready-made `opkg` commands to copy.

## [1.15.6] - 2026-04-22

### Fixed

- **rpcd Memory Leak (critical)**: `file/exec` was removed from the ACL and from `get_bridge_fdb` — rpcd accumulated memory per poll cycle due to large stdout output from `bridge fdb show` command (136 MB instead of <5 MB). Bridge FDB wird nun via `file/read` auf `/sys/class/net/br-lan/brforward` gelesen (kein Shell-Exec nötig).
- **ACL**: `file/exec` → `file/list` ersetzt; alle Router aktualisiert

## [1.15.5] - 2026-04-22

### Fixed

- **Topology: Polling bei abgelaufener Sitzung** — bei HTTP 401 wird der Refresh-Timer gestoppt statt weiter zu pollen; stattdessen erscheint eine "Sitzung abgelaufen — Seite neu laden"-Meldung. Sobald HA ein neues `hass`-Objekt liefert, wird das Polling automatisch wiederaufgenommen.

## [1.15.4] - 2026-04-21

### Added

- **Config-Flow-Checklist**: Nach Protokollauswahl werden alle ubus-Berechtigungen geprüft (system/info, network/wireless, file/read, file/exec, hostapd/clients, iwinfo, luci-rpc, UCI). Fehlende kritische Caps → rote Warnung mit Anleitung. Fehlende optionale Caps → Info-Hinweis. Setup ist trotzdem möglich.

## [1.15.3] - 2026-04-21

### Added

- **SSH-Fallback-Erkennung**: Wenn ein Router ubus-Calls via SSH auflöst (fehlende ACL-Berechtigungen), erscheint eine persistente HA-Benachrichtigung mit Anleitung + Poll-Intervall wird auf 5 Minuten reduziert bis das Problem behoben ist
- **rpcd-ACL erweitert**: `file/exec`, `file/stat`, `rc/list`, `service/list`, `network.device/status` hinzugefügt — eliminiert SSH-Fallbacks auf korrekt konfigurierten Routern

## [1.15.2] - 2026-04-21

### Changed

- **Polling-Intervall** erhöht von 30s auf 60s — reduziert Router-Last bei mehreren Instanzen
- **Gestaffeltes Polling** — mehrere Coordinatoren verteilen sich automatisch gleichmäßig über das Intervall (0/15/30/45s Offset), keine simultanen Bursts mehr

### Added

- **Adaptives Polling** — bei CPU-Last >100% (Linux Load Average), the interval becomes automatic doubled to 120s; returning below 80% restores 60s

### Fixed

- **CPU Display** — Value >100% is labeled as "Load" instead of "CPU" and highlighted in pulsating red (Linux Load Average can exceed 100% on single-core systems)

## [1.15.1] - 2026-04-21

### Fixed

- **Topology: Memory Leak** — `nodeRefs` Map now removes entries upon node unmount instead of growing indefinitely
- **Topology: CPU spike on multiple routers** — `recomputeEdges` (DOM layout reflow) is no longer triggered on every coordinator update; stabilized by `dataRef` + AP ID fingerprint as a dependency instead of the entire `data` object
- **Topology: Merge Conflict Artifact** — duplicate CPU history block was incorrectly embedded in `zoomToNode` callback; `zoomFlyTimerRef` is now correctly used for animation cleanup

## [1.13.0] - 2026-04-19

### Fixed

- **Topology: VLAN badges on offline router** — `network_interfaces` and `port_vlan_map` are now cached; If the router is not accessible, the VLAN badges remain visible (dimmed + dashed + ⚠ icon instead of empty)
- **Coordinator**: `_last_known_network_interfaces` + `_last_known_port_vlan_map` as stale cache; `vlans_stale: bool` Flag in `OpenWrtCoordinatorData`
- **Frontend**: `vlansStale` prop in `Gateway` type; `vlan-badge--stale` + `vlan-stale-hint` CSS; Tooltip explains cached state

## [1.12.3] - 2026-04-19

### Fixed

- **Topology: VLAN Badges** — `OpenWrtAuthError` (ACL block, code -32002) is now correctly caught in the SSH fallback of `get_network_interfaces()`

## [1.12.2] - 2026-04-19

### Fixed

- **Topology: VLAN Badges** — SSH fallback for `get_network_interfaces()` if ubus is ACL restricted; reads VLANs directly via `ip -o addr show`

## [1.12.1] - 2026-04-19

### Fixed

- **Topology: SSID badges** now only show the number (`📶 N`) instead of full names — hover tooltip lists all SSIDs with band and channel
- **Topology: VLAN badges in the AP node** added (were completely missing)
- **Topology: Uplink Type** — WiFi client discovery takes precedence over DHCP discovery; WiFi repeaters are correctly displayed as "Mesh" instead of "Cable".

## [1.12.0] - 2026-04-19

### Added

- **Minimap** — 160×100 canvas overview (bottom-right corner of topology). Shows all nodes as colored status dots and the current viewport as a dashed blue rectangle. Click to pan the canvas. Only visible in Topology tab.
- **Right-click context menu** on Gateway and AP nodes — items: Focus, Zoom to node, Clients, VLAN overlay, Alerts tab.
- **AP client expansion** — click the client-count button on any AP card to reveal an inline list of connected clients with signal bars, band, and IP.
- **Health mode** (♥ toggle) — colors every node by system health: `ok` (green) → `caution` (amber) → `warning` (orange) → `critical` (red). Scoring based on CPU load, RAM usage, and backhaul signal.
- **Status-change flash animation** — when a node transitions between online/warning/offline states a 650 ms color-flash plays on the card. The status dot cross-fades via `transition: background-color 300ms`.
- **Layout transition** — AP columns animate out (`max-width: 0, opacity: 0`) when hidden by a filter change, and animate back in when revealed.
- **Gruppen-Modus** (group selector in toolbar) — organise APs into visual groups: by uplink type, by primary VLAN, or by online status.
- **Double-click to zoom** — double-click any node to zoom to 2× centered on that node. Double-click again (or when zoom ≥ 1.75) to reset to fit-view. Transition uses `cubic-bezier(0.4, 0, 0.2, 1)`.
- **Firmware version** — shown in hover tooltip and Inspector "Allgemein" section for Gateway and APs. Backend already computed `release.version`; now surfaced to the frontend.
- **Mini traffic & resource bars in Inspector** — compact horizontal bars for WAN downstream/upstream (Mbps), CPU%, RAM%, and client session RX/TX bytes.
- **Context actions in Inspector** — action bar at the bottom of the Inspector panel: Focus, Clients, Alerts (Gateway adds VLANs button).
- **Event timeline per device** — chronological list of status changes in the Inspector panel. Backend tracks WAN connect/disconnect, CPU ≥ 80% spike, RAM ≥ 90% spike in a ring-buffer (`deque(maxlen=30)`); events survive between polls but reset on HA restart.

### Changed

- `TopologyView`: AP render replaced with `groupAPs()` IIFE supporting flat and grouped layouts.
- `StatusBar`: added Health toggle, VLAN toggle, Group selector.
- `DetailPanel`: added `EventTimeline`, `ResourceBars`, `WanTrafficBars`, `BytesBars`, `MiniBar`, `ActionBtn` components; `DetailPanelActions` interface exported.

### Technical

- New files: `Minimap.tsx`, `ContextMenu.tsx`, `APClientList.tsx`, `useStatusFlash.ts`
- `coordinator.py`: `events` field on `OpenWrtCoordinatorData`, `_record_events()` method, `_event_history` deque, WAN/CPU/RAM state tracking
- `topology_diagnostic.py`: `events` included in router node attributes
- `types.ts`: `RouterEvent`, `firmwareVersion?` on `Gateway`/`AccessPoint`, `events?` on both

---

## [1.11.2] - 2026-04-17

### Added

- **Topology canvas dot-grid**: `.topo-scroll` background uses `radial-gradient` dot pattern (28 px spacing) — scrolls fixed, does not move with pan/zoom
- **Edge glow on hover**: CSS `drop-shadow` per edge type (`gateway-wired` / `ap-mesh` / `internet`) applied via child class — no SVG filter needed
- **Internet node pulse animation**: `internet-pulse` keyframe (3.5s ease-in-out infinite) on the internet node
- **Edge tooltip accent line**: 2px colored `border-top` per edge type in `EdgeTooltip`

### Changed

- Edge background opacity increased: wired `0.12 → 0.18`, mesh `0.10 → 0.16`
- Panel version bump: `20260416d`

### Fixed

- Removed stale `.edge-highlighted .edge-mesh-bg { drop-shadow(...blue...) }` — was applying wrong color on mesh edge hover

---

## [1.11.1] - 2026-04-16

### Fixed

- **fritz1750e frequent re-logins**: `login()` now requests a 24-hour session timeout from rpcd (`"timeout": 86400`). Previously, rpcd used its firmware default (often 30–300 s), causing a new login on nearly every poll cycle.
- **DDNS log spam on devices without DDNS**: `get_ddns_status()` now tracks per-device availability. After the first failed attempt (both `file/read` and `uci/get` paths fail), subsequent poll cycles skip DDNS entirely instead of logging `"DDNS: config unavailable"` every 30 s.
- **Defensive `ipv4-address` parsing**: Added `isinstance` guard when reading the first entry of the `ipv4-address` list from `network.interface.wan/status` — prevents `AttributeError` if the router returns an unexpected non-dict entry.

### Technical

- 30 unused imports removed across 9 files (ruff F401) — CI `ruff check` would have failed on every push
- `topology_diagnostic.py`: misplaced module-level import moved to top of file (ruff E402)
- `topology_mesh.py`: removed dead `router_ids` assignment (ruff F841)
- `__init__.py`: explicit re-export `DOMAIN as DOMAIN` for ruff F401 compliance

### Tests

- 396 passing (no regressions)

---

## [1.11.0] - 2026-04-15

### Added

- **Client Detail Panel — new fields**:
  - **IP address** now shown prominently at the top of the device section
  - **Band** (2.4 GHz / 5 GHz / 6 GHz) — derived from `wifi_radios` via `topology_diagnostic.py`
  - **Connected since** — connection duration from `hostapd connected_time` (e.g. "2h 34m")
  - **Lease until** — DHCP lease expiry formatted as "22:15 (3h 12m left)" or "Expired"
  - **Status badge** — dot + text label (● Online / ● Warning / ● Offline)
  - **“Show in HA →”** link — navigates to the device_tracker entity in HA

- **Mobile connector line animation** — animated light-dot flowing through the vertical connector bars in MobileView

### Fixed

- **Topology dark theme not rendering on HA light theme** (critical): CSS custom properties were defined on `:root {}` which does not work when HA renders the panel in a shadow-DOM context. All variables moved to `.topo-app {}` (component root) so they cascade to all descendants regardless of outer DOM context. Literal color fallbacks added before each `var()` reference.
- **StatusDot invisible in detail panel**: `<span class="status-dot">` had no `display: inline-block` — browsers ignore `width`/`height` on inline elements. Fixed in CSS; all status rows now use the new `StatusBadge` component (dot + text).
- **SVG connection lines and animations invisible**: Caused by the same `:root` CSS variable scoping bug — strokes using `var(--blue)` resolved to `undefined`. Fixed by the `.topo-app` variable move.

### Technical

- `topology_diagnostic.py`: Added `_radio_band_map` built from `data.wifi_radios`; `band` field added to client node attributes
- `api.py`: Extracts `connected_time` from `hostapd/get_clients` `sta_data`; stored as `CLIENT_KEY_CONNECTED_SINCE`
- `api.ts`: Added `formatBand()`, `formatConnectedSince()`, `formatLeaseExpiry()` helpers; `Client` type extended with `connectedSince?` and `dhcpExpires?`
- `topology_panel.py`: Version bumped to `20260415e` for cache-busting

## [1.10.1] - 2026-04-14

### Added

- **Panel integrated into openwrt_router**: The topology panel is now part of the `openwrt_router` integration — no separate `openwrt_topology` component needed. The panel registers automatically when the first router entry is set up.
  - `topology_panel.py` — registers sidebar panel, static frontend path, and `/api/openwrt_topology/snapshot` endpoint
  - Moved `frontend/topology-panel.js` into `openwrt_router/frontend/`
  - `manifest.json` updated with `"dependencies": ["frontend", "http", "panel_custom"]`

- **Auto-ACL provisioning**: When a new router is added, the integration automatically checks for the rpcd ACL file (`/usr/share/rpcd/acl.d/ha-openwrt-router.json`). If missing, it deploys it via SSH and restarts rpcd — fixing the common "Authentication failed" error when adding AP clients that have no ACL file.
  - `acl_provisioning.py` — SSH check + deploy + rpcd restart (best-effort, graceful skip if SSH unavailable)
  - Called from `async_setup_entry()` after first coordinator refresh

- **Multi-Router Mesh Topology**: `topology_mesh.py` aggregates per-router snapshots from all configured OpenWrt entries into a single unified mesh view (1 gateway + N AP clients).
  - Automatic role detection: `gateway` (WAN uplink, non-private IP) vs `ap`
  - Inter-router edge detection via DHCP lease cross-reference, WiFi client MAC, or subnet fallback
  - Client deduplication: roaming clients (same MAC on multiple APs) appear once — strongest signal wins

- **FritzBox-style panel redesign**: Topology panel now uses card-style nodes with iOS-inspired dark palette:
  - Card nodes with band-specific border colors (gateway: blue, AP: purple, 2.4 GHz: green, 5 GHz: purple, 6 GHz: magenta)
  - Status dots (green/red/grey) per card
  - Signal quality pills for WiFi clients: `gut` (>-65 dBm) / `mittel` / `schwach` (<-75 dBm)
  - WAN badge (✓/✗) on gateway card
  - Bezier SVG connector lines with per-type styling (dashed WLAN, solid LAN, thick uplinks)
  - CSS variable palette (`--cg`, `--cr`, `--cl`, `--good`, `--fair`, `--poor`)
  - Multi-router group labels + separator lines

### Removed

- **`openwrt_topology/` component**: Entire separate component deleted. Panel functionality moved into `openwrt_router`.

### Technical

- `topology_panel.py` (NEW): Panel registration, API view, idempotent setup
- `acl_provisioning.py` (NEW): `check_and_deploy_acl()`, `_check_acl_exists()`, `_deploy_acl()`, `_ssh_exec()`
- `topology_mesh.py` (NEW): `build_mesh_snapshot()`, `_detect_router_role()`, `_detect_inter_router_edges()`, `_deduplicate_clients()`
- `topology_diagnostic.py`: `build_topology_snapshot()` gains optional `role` and `host_ip` parameters. Router node attributes now include `host_ip`, `wan_proto`, `wan_connected`. Interface labels prefer SSID+band over raw ifname.
- `coordinator.py`: `get_wifi_status()` wrapped in try/except to prevent `ConfigEntryAuthFailed` on ACL-restricted AP routers.
- `api.py`: Post-relogin `-32002` raised as `OpenWrtMethodNotFoundError` (genuine ACL block), not `OpenWrtAuthError`.

### Tests

- 353 passing (+37 new: ACL provisioning, mesh aggregation, role detection, inter-router edges, client deduplication, topology role/host_ip parameters)

---

## [1.9.3] - 2026-04-09

### Fixed

- **DHCP leases empty on OpenWrt 25** (`dhcp_leases` key): `luci-rpc/getDHCPLeases` returns `{"dhcp_leases": [...]}` on OpenWrt 25 instead of `{"leases": [...]}`. All 33 clients now have correct IPs and hostnames. Older OpenWrt versions using `"leases"` or a direct list still work.
- **rpcd -32002 treated as permanent ACL block**: Error code `-32002` from rpcd was raised as `OpenWrtMethodNotFoundError`, which bypassed the re-login retry logic in `_call()`. In practice, `-32002` can also mean a stale session token (e.g. after an rpcd restart). Changing it to `OpenWrtAuthError` triggers the existing re-login-and-retry mechanism. If the retry also returns `-32002` it's a genuine ACL restriction and propagates to the caller.
- **Topology: Router-ID empty string when MAC unavailable**: OpenWrt 25 / Cudy WR3000 v1 does not return a `mac` field in `system board`. Router-ID fell back to `""` (empty string), causing all topology edges to have `"from": ""` and breaking the panel. Now falls back to `hostname`, then to `"router"` literal.
- **Duplicate sensor entity IDs for `wan_rx` / `wan_tx`** (HA log: _"Platform openwrt_router does not generate unique IDs. ID …_wan_rx already exists"_): The static WAN byte-count sensors (`SUFFIX_WAN_RX` / `SUFFIX_WAN_TX`) and the dynamically-created `OpenWrtInterfaceSensor` for the `wan` interface produced identical `unique_id` values. Fixed by adding an `_iface_` disambiguator to the dynamic sensor: `entry_id_iface_wan_rx` / `entry_id_iface_wan_tx`.

### Technical

- `api.py`: `_get_dhcp_leases_luci_rpc()` — try `dhcp_leases` key first, fall back to `leases`, then direct list.
- `api.py`: `_raw_call()` — error code `-32002` raises `OpenWrtAuthError` (was `OpenWrtMethodNotFoundError`).
- `topology_diagnostic.py`: `build_topology_snapshot()` — router_id uses `mac or hostname or "router"` (was `mac` only with literal `"router"` fallback, which didn't handle empty-string MAC).
- `sensor.py`: `OpenWrtInterfaceSensor._attr_unique_id` — changed to `entry_id_iface_{interface}_{direction}`.

### Tests

- 316 passing (+20 new tests: Fix 3, Fix 4, Fix B coverage; new `test_topology_diagnostic.py`)

---

## [1.9.3-patch1] - 2026-04-10

### Fixed

- **Topology sensor attributes exceed HA Recorder 16 KB limit** (WARNING: _"State attributes for sensor.secureap_gateway_network_topology exceed maximum size of 16384 bytes"_): Topology snapshots with 40+ nodes and 33+ clients regularly exceed the recorder limit. The sensor _state_ (node count / active interface count) is still recorded. Attributes are excluded via `_unrecorded_attributes = frozenset({MATCH_ALL})` — they remain available in-memory at all times and the topology panel continues to read them from the live state object.

### Technical

- `topology_entities.py`: `_TopologyEntityBase._unrecorded_attributes = frozenset({MATCH_ALL})` — excludes all topology attributes from SQLite recorder without affecting in-memory availability.

---

## [1.9.2] - 2026-04-07

### Added
- **WiFi switch client list attribute**: Each WiFi switch now exposes a `clients` attribute containing a list of all connected clients on that SSID. Each entry shows:
  - `name` — hostname (falls back to MAC if no hostname)
  - `mac` — MAC address
  - `ip` — IP address (from DHCP lease enrichment)
  - `signal_dbm` — WiFi signal strength in dBm
  - `connected_since` — ISO-8601 timestamp of when the client first appeared
  - `dhcp_expires` — Remaining DHCP lease time (e.g. `"2h 14m"`, `"45m"`, `"<1m"`, `"expired"`)
- **DHCP lease expiry tracking**: `_parse_dhcp_leases()` and `luci-rpc/getDHCPLeases` now store the `expires` Unix timestamp. Expiry is propagated to connected client dicts and displayed as remaining time in switch attributes.

### Technical
- `const.py`: Added `CLIENT_KEY_DHCP_EXPIRES = "dhcp_expires"`.
- `api.py`: DHCP lease dicts now include `"expires"` (Unix timestamp). `_enrich_clients_with_ip()` propagates `CLIENT_KEY_DHCP_EXPIRES` to client dicts.
- `switch.py`: Replaced `_count_clients_for_ssid()` with `_get_clients_for_ssid()` returning full enriched list. Added `_format_dhcp_expires()` helper (converts epoch to human-readable remaining time).

### Tests
- 296 passing (no regressions)

---

## [1.9.1] - 2026-04-06

### Fixed
- **WiFi toggle: `uci/apply` fallback completely skipped**: `uci/commit` blocked via rpcd ACL → throws `OpenWrtAuthError` → was NOT in the except clause → `uci/apply` was never tried. Fix: Added `OpenWrtAuthError` to both except clauses.
- **Connected Clients = 0 with read-only SSH**: SSH fallback ran `ubus call hostapd.*/get_clients` — requires ubus socket access, fails with read-only SSH users. New fallback: `iw dev {iface} station dump` (kernel nl80211, read-only, no ubus required).

### Technical
- `api.py`: `OpenWrtAuthError` in `set_wifi_state()` except clauses added (commit + apply).
- `api.py`: New method `_get_clients_via_iw_ssh()` — parses `iw station dump` output, called automatically if ubus SSH fallback fails.

### Tests
- 294 passing (no regressions)

---

## [1.9.0] - 2026-04-06

### Fixed
- **WiFi switch shows only `(5 GHz)` instead of `OpenWrt (5 GHz)`**: Switch names were set statically at init time when the SSID was not yet available (UCI-method routers like Cudy WR3000 on OpenWrt 25). Replaced static `_attr_name` with a dynamic `name` property that always reads the current SSID and band from coordinator data.
- **2.4 GHz switch shows no band label**: `_detect_band()` returns `"2.4g"` for 2.4 GHz radios, but `_format_band()` only mapped `"2g"`. Added `"2.4g"` as an alias so 2.4 GHz switches correctly show `OpenWrt (2.4 GHz)`.
- **WiFi toggle fails with "uci/commit access denied"**: Replaced `network.wireless/up|down` with `uci/apply` as fallback when `uci/commit` is blocked by rpcd ACL. Staged UCI changes are reverted if both primary and fallback fail.
- **Connected Clients always 0**: rpcd ACL blocks `hostapd.*/get_clients` on Cudy WR3000 / OpenWrt 25. Added SSH fallback (`_get_clients_via_ssh()`) — connects once, runs `ubus call hostapd.<iface> get_clients` per interface.
- **DHCP enrichment disabled**: `file/read /tmp/dhcp.leases` blocked by rpcd ACL. Added `luci-rpc/getDHCPLeases` as automatic fallback. DHCP enrichment now works on ACL-restricted routers.
- **Client SSID empty**: `hostapd.*/get_status` blocked by rpcd ACL. Added `luci-rpc/getWirelessDevices` as cached fallback (fetched once per poll cycle).

### Technical
- `switch.py`: Dynamic `name` property with `_format_band()` alias for `"2.4g"`.
- `api.py`: `set_wifi_state()` → `uci/apply` fallback; `get_connected_clients()` SSH fallback; `get_dhcp_leases()` → `luci-rpc` fallback; SSID via `luci-rpc/getWirelessDevices`.

### Tests
- 294 passing (no regressions)

---

## [1.8.0] - 2026-04-06

### Added
- **AP Interface Sensors**: Per-radio channel, mode, HT mode, HW mode, and connected client count sensors.
  - `sensor.<section>_channel` — active WiFi channel (e.g. 1, 36)
  - `sensor.<section>_mode` — AP mode (`ap`, `client`, `monitor`)
  - `sensor.<section>_ap_clients` — number of currently associated clients
  - `sensor.<section>_ht_mode` — HT/VHT/HE mode (e.g. HE20, HE80, VHT80)
  - `sensor.<section>_hw_mode` — hardware mode or device type (e.g. mt7986, 11ax)
  - Optional (iwinfo only): `frequency` (MHz), `tx_power` (dBm), `bitrate` (Mbps), `signal_quality` (%)
- **UCI fallback** for AP interface discovery: Routers without `iwinfo` access via rpcd (e.g. Cudy WR3000 on OpenWrt 25) now expose AP sensors via UCI wireless config. UCI section names (e.g. `default_radio0`) are used as stable entity identifiers.

### Technical
- `const.py`: Added `RADIO_KEY_CHANNEL`, `RADIO_KEY_FREQUENCY`, `RADIO_KEY_TXPOWER`, `RADIO_KEY_BITRATE`, `RADIO_KEY_HWMODE`, `RADIO_KEY_HTMODE`, `RADIO_KEY_MODE`, `RADIO_KEY_BSSID`.
- `api.py`: New `get_ap_interface_details()` method — iwinfo primary path, UCI fallback. Extends `_parse_iwinfo_info()` and `_parse_wireless_status()` with new fields.
- `coordinator.py`: Added `data.ap_interfaces` field; fetched after clients each poll.
- `sensor.py`: New `OpenWrtAPInterfaceSensor` class; `_add_dynamic_sensors()` extended to iterate `ap_interfaces`.

### Tests
- 294 passing (no regressions)

---

## [1.7.0] - 2026-04-06

### Added
- **Service Management**: Monitor and control procd/rc system services directly from Home Assistant.
  - **Service Switches** (`switch.service_<name>`): Start/stop individual services — `dnsmasq`, `dropbear`, `firewall`, `network`, `uhttpd`, `wpad`. State reflects real-time running status.
  - **Service Restart Buttons** (`button.restart_<name>`): One-click restart per service with dedicated icons.
  - Auto-discovery: Uses `rc/list` (OpenWrt 19+) with `service/list` (procd) as fallback. Only services present on the router appear as entities.
  - Feature-gated: Service entities are only created when `rc/list` or `service/list` is accessible.

### Fixed
- **Active Connections = 0**: Now reads `/proc/sys/net/netfilter/nf_conntrack_count` (fast single-int file) with `/proc/net/nf_conntrack` as fallback.
- **WiFi Switch Access Denied**: Added `network.wireless/up` (or `/down`) as fallback when `uci/commit` is blocked by rpcd ACL.
- **Connected Clients = 0** (OpenWrt 25): Fixed hostapd interface name discovery — probes `phy{N}-ap{M}` naming used since OpenWrt 21+/25, caches result to avoid repeated probing.
- **SSID via hostapd**: Uses `hostapd.*/get_status` to retrieve SSID even when `iwinfo/info` is blocked by rpcd ACL.

### Technical
- `api.py`: Added `get_services()` (rc/list → service/list fallback) and `control_service(name, action)`.
- `const.py`: Added `UBUS_RC_OBJECT`, `UBUS_RC_INIT`, `UBUS_SERVICE_OBJECT`, `DEFAULT_SERVICES`, `KEY_SERVICES`, `FEATURE_HAS_SERVICES`.
- `coordinator.py`: Added `data.services` field; fetches service status each poll when `has_services` feature detected; service probed during feature detection.
- `switch.py`: Added `OpenWrtServiceSwitch` — start/stop toggle per service with per-service icons.
- `button.py`: Added `OpenWrtServiceRestartButton` — restart per service.

### Tests
- 275 passing (no regressions from new service management code)

---

## [1.6.0] - 2026-04-06

### Added
- **Bandwidth Rate Sensors**: Dynamic `sensor.<iface>_rx_rate` / `sensor.<iface>_tx_rate` entities (bytes/s) per network interface — created alongside existing byte-total sensors. Returns `unavailable` on the first poll (two data points needed); `0` on counter wraparound/reset.
- **Traffic Charts/History**: The existing cumulative byte sensors (`state_class: TOTAL_INCREASING`) already enable HA Long-Term Statistics — add them to a Statistics card or Energy Dashboard for per-interface traffic history.

### Technical
- `coordinator.py`: Added `_prev_interface_bytes` dict and `_prev_poll_time` timestamp; injects `rx_rate`/`tx_rate` (B/s) into each interface dict on every poll after the first.
- `sensor.py`: Added `OpenWrtInterfaceRateSensor` class (`DATA_RATE`, `MEASUREMENT`, `B/s`); registered in `_add_dynamic_sensors()` alongside byte-total sensors.

### Tests
- T-R1–R4: Rate is `None` on first poll, correctly calculated on second poll, `0` on counter wraparound, sensor returns `None` before rate is available
- T-S7–S9: `OpenWrtInterfaceRateSensor` unique_id format, device_class/unit, native_value
- **275 tests passing** (was 268)

---

## [1.5.0] - 2026-04-06

### Added
- **QA Strategy Document** (`Anweisungs.md`): Comprehensive 4-level test strategy covering static checks, unit tests, HA-environment integration tests, and manual E2E checklist
- **Test Fixtures** (`tests/fixtures/`): 5 versioned JSON router state fixtures — `router_healthy`, `router_wan_down`, `router_minimal`, `router_broken`, `router_high_traffic`
- **Regression Tests** (`tests/test_regressions.py`): REG-01–REG-05 covering WAN-down interface handling, string rx_bytes robustness, connected_since cleanup, unique_id stability, duplicate entity prevention
- **CI: Ruff Lint + Format Check**: Added `ruff check` and `ruff format --check` step to GitHub Actions workflow before pytest

### Tests
- Extended `test_sensor.py`: dynamic interface sensor creation, WAN-down edge case, None rx_bytes robustness, unique_id stability, radio sensor noise guard
- Extended `test_coordinator.py`: `_client_first_seen` tracking, stability on re-poll, cleanup on disconnect, connected_since propagation, missing MAC skip
- Extended `test_device_tracker.py`: `connected_since` in `extra_state_attributes`, offline state, ISO format validation
- **268 tests passing** (was 247)

---

## [1.4.0] - 2026-04-06

### Added
- **Per-Interface Bandwidth Sensors**: Dynamic `sensor.<iface>_rx` / `sensor.<iface>_tx` entities for every network interface (wan, loopback, br-lan, etc.) using existing `network.interface/dump` data
- **Per-Client Online Time**: `connected_since` ISO timestamp attribute in device tracker entities — tracks when each WiFi client first connected (resets on HA restart)
- **Radio Signal/Noise Sensors**: Dynamic `sensor.<iface>_signal` / `sensor.<iface>_noise` entities per WiFi radio (requires iwinfo support; only created when noise data available)

### Technical
- `coordinator.py`: Added `_client_first_seen` dict tracking UTC connection timestamps per MAC
- `api.py`: Extended `_parse_iwinfo_info()` to extract noise/signal/quality/quality_max from iwinfo response
- `const.py`: Added `CLIENT_KEY_CONNECTED_SINCE`

---

## [1.3.0] - 2026-04-05

### Fixed
- **Entity ID naming**: Sensors no longer include the config entry hash in their entity IDs (e.g. `sensor.openwrt_firmware_version` instead of `sensor.openwrt_router_01knfp2yyvf5j20wwpdze0sp99_firmware`)
- **P1**: `perform_update()` — replaced non-existent `file/write` ubus call with SSH subprocess
- **P2**: `get_network_interfaces()` now reads from `network.interface/dump`; `get_active_connections()` reads `/proc/net/nf_conntrack`
- **P3**: Button entity no longer mutates coordinator data directly (race condition)
- **P4**: `configuration_url` now uses the configured protocol (HTTP/HTTPS) in all entity platforms
- **P5**: Removed unreachable dead code in `get_wan_status()`
- **P6**: Exponential backoff on repeated auth failures (3 strikes → 30 s → 300 s max)
- **P7**: SSH JSON parse calls wrapped in `try/except ValueError`
- **P8**: Logging uses `%s` pattern instead of f-strings
- **WiFi SSH fallback**: Uses direct UCI commands instead of a helper script that may not be present on all routers

### Added
- **Memory Total sensor**: Expose total RAM as a standalone sensor (`memory_total`)
- **Memory Used sensor**: Expose used RAM as a standalone sensor (`memory_used`)

---

## [1.2.0] - 2026-03-24

### Added
- **Comprehensive Test Suite**: 247 tests across 11 files covering all modules
  - API parsing, error handling, session management (63 tests)
  - Coordinator polling, feature detection, error wrapping (33 tests)
  - Config flow host validation and setup steps (25 tests)
  - All entity platforms: sensor, switch, button, device_tracker, diagnostics
  - Integration setup/unload/reload lifecycle tests
- **CI/CD Pipelines**: GitHub Actions for automated quality checks
  - `hassfest.yaml`: Home Assistant manifest validation
  - `hacs.yaml`: HACS repository validation
  - `tests.yaml`: Pytest on Python 3.12 and 3.13
- **Brand Icon**: 256x256 PNG icon for HACS store listing
- **Translations**: English translation file (`translations/en.json`)

### Fixed
- Removed non-existent `entity.py` reference from documentation

---

## [1.1.0] - 2026-03-23

### Added
- **Extended System Monitoring**: Comprehensive metrics for advanced system oversight
  - **System Information**: Platform architecture, OpenWrt version, hostname, model detection
  - **CPU Metrics**: Extended load averages - 1-minute, 5-minute, and 15-minute load as percentage
  - **Memory Details**: Separate sensors for cached, shared, and buffered memory in addition to total/free
  - **Disk Space Monitoring**: Total, used, free capacity and usage percentage for all mounted filesystems
  - **Temporary Storage (tmpfs)**: Dedicated monitoring for /tmp, /run, /dev/shm with usage metrics
  - **Network Connection Tracking**: Active network connection count via nf_conntrack integration
  - **15+ New Sensors**: All metrics exposed as individual sensors for dashboards and automations

### Technical
- Enhanced API methods with graceful fallback for unsupported features
- Improved platform architecture detection from multiple sources
- Comprehensive error handling for missing system features
- Support for systems with/without nf_conntrack module

---

## [1.0.8] - 2026-03-20

### Added
- **Update Management Feature**: Check and perform system/addon package updates
  - "Check for Updates" button: Detects available system packages and addons
  - "Perform Updates" button: Triggers package updates on the router
  - "Update Status" sensor: Shows if updates are available with package counts as attributes
  - Support for selective updates: system packages, addons, or both
  - Proper categorization of updates by type (system vs addon/LuCI packages)

---

## [1.0.7] - 2026-03-20

### Added
- **SSL/HTTPS Support**: Secure connections to OpenWrt routers
  - Config Flow with Protocol Dropdown: HTTP, HTTPS, HTTPS Self-Signed
  - Automatic port adjustment (80 for HTTP, 443 for HTTPS)
  - Self-signed certificate support for private/lab networks
  - Proper SSL context with certificate validation for production use
  - Token transmission now protected over HTTPS when enabled

---

## [1.0.6] - 2026-03-20

### Changed
- **Sensor Visibility**: Move sensors from "Diagnosis" to main "Sensors" section
  - Uptime, Memory Free, WAN IP, Firmware now appear in Sensors (not Diagnostics)
  - Better UX: All important metrics visible without expanding diagnostics
  - Devices in Home Assistant now show sub-entities under Sensors

---

## [1.0.5] - 2026-03-20

### Changed
- **WiFi Switch Display Enhanced**: Switches now show band information and connected client count
  - Switch names now display: "secure-IoT (2.4 GHz)" instead of just "secure-IoT"
  - Band information (2.4 GHz, 5 GHz, 6 GHz) automatically appended
  - Connected client count visible in switch attributes: "connected_clients"
  - Better UX for managing multiple WiFi networks

---

## [1.0.4] - 2026-03-19

### Fixed
- **Sensor Display Names**: Sensors now show their actual names instead of device hostname
  - Changed `_attr_has_entity_name` from True to False in sensor.py
  - Sensors now display: "WAN Status", "CPU Load", "Memory Usage", "Connected Clients" etc.
  - Previously all sensors showed "sECUREaP-gATEWAy" (the device name)

---

## [1.0.3] - 2026-03-19

### Fixed
- **WAN RX/TX Bytes Now Show Actual Data**: Fixed issue where WAN Download/Upload sensors showed "unavailable"
  - Changed from reading `network.interface/dump` to directly reading `/sys/class/net/{interface}/statistics/`
  - Uses kernel filesystem as source of truth for interface statistics
  - Works on routers like Cudy WR3000 where stats may not be included in network interface dump
  - Example: Now shows actual 93.9 GB RX / 1.9 GB TX instead of unavailable

---

## [1.0.2] - 2026-03-19

### Fixed
- **WAN Statistics Handling**: Show "unavailable" instead of "0 B" when router doesn't provide WAN statistics
  - WAN Download and WAN Upload sensors now properly display unavailable state
  - Added debug logging to identify routers without statistics support

---

## [1.0.1] - 2026-03-19

### Fixed
- **Entity Display Names**: WiFi switch entities now display only the SSID name (e.g., "secure-IoT") instead of the device prefix + SSID. This provides a cleaner, more intuitive UI experience in Home Assistant.
  - Changed `_attr_has_entity_name=False` to remove redundant device name repetition in entity display names
  - Entity IDs remain unchanged (e.g., `switch.secureap_gateway_secure_iot`)

### Changed
- Improved entity naming consistency with Home Assistant best practices

---

## [1.0.0] - 2026-03-11

### Added
- Initial release: Home Assistant custom integration for OpenWrt Router management
- **WiFi Switches**: One switch per detected WiFi SSID (2.4GHz, 5GHz, Guest networks)
- **Sensors**: Uptime, WAN status, connected client count
- **Device Tracker**: Track connected WiFi clients by MAC address
- **Button**: WiFi reload/reboot control
- **Security**: SSRF, token leak, and input validation hardening
- Configuration via Home Assistant UI setup wizard
- Automatic token refresh and retry logic for JSON-RPC API
- Diagnostics with redacted sensitive data

### Architecture
- Async-only design with proper error handling
- Polling coordinator with 30-second update intervals
- ubus/rpcd JSON-RPC communication via HTTP
- Per-SSID controls with UCI configuration backend
