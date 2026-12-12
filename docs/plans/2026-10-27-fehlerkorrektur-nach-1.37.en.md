[English](2026-10-27-fehlerkorrektur-nach-1.37.en.md) · [Deutsch](2026-10-27-fehlerkorrektur-nach-1.37.md)

# Plan: Bug fix after v1.37.4

## Status

- **Status:** 2026-10-27 · **Phase:** released, in implementation
- **Branch/PR:** `fix/post-1.37-findings` · PR #33 (A) · `fix/acl-v7-cpu-per-core` · PR #34 (B) · `fix/wireless-channel-ssh-fallback` · PR #35 (C) · `fix/wan-sensors-panel-release` · PR #36 (D) · Base: v1.37.4 (`c5a25f9`)
- **Completed:** B1, P1, P2, P6 (PR #33, 1.37.5), P3 (PR #34, 1.38.0), P4 (PR #35, 1.38.1), P5 + B2 (PR #36, 1.38.2) · **Open:** B3
- **Blocker:** –
- **Next step:** Merge release #33 → #34 → #35 → PR D by user; After installing ACL v7 check on the routers

## Problem and target behavior

v1.37.4 has been running in HA since 2026-10-27. Gateway (`openwrt`) and both Dumb APs (`ap2`, `ap4`) are
loaded, which provide new sensors (router log, DHCP pools, channel plan, DFS, client stability).
Values, there is no repairs message from the integration and no entity is `unavailable`.
But the check has log noise, an HA deprecation with an expiration date, and incorrectly scaled CPU values
and several minor errors shown. The HA log of the integration should then be in normal operation
be quiet, the CPU load per core is correct and nothing is running on deprecation.

**Non-goals:** new features, rebuilding the panel, changes to the router configuration,
the LED wall (radio range, no code problem).

## Acceptance criteria

- [ ] AK1 The warning “Using 'root' as rpcd user” appears per router at most once per HA start and only after successful login; They do not create unreachable routers.
- [ ] AK2 A WLAN switch does not generate a warning “network.reload not available” if the change takes effect via `network.wireless up/down`.
- [ ] AK3 Under HA 2026.10, `homeassistant.helpers.frame` no longer reports deprecation for `openwrt_router`; the HA floor from `hacs.json` (2026.2.0) continues to work.
- [ ] AK4 The CPU load is standardized to the number of cores (load average 1.22 on 2 cores = 61%), and poll throttling only takes effect in the event of real overload (depending on E2).
- [ ] AK5 `_parse_wireless_status` provides the channel from the `config` block, tests cover both forms.
- [ ] AK6 routers without WAN (dumb AP) no longer have permanent `unknown` WAN sensors (depending on E3).
- [ ] AK7 SSH fallback routers appear in channel plan (sticky check unchanged, usteer nodes remain unknown without `ifname` option); anonymous UCI sections and SSIDs with `'` are read correctly.
- [ ] AK8 The panel does not show OUI manufacturer on random MACs.
- [ ] AK9 `scripts/checks.py --ruff-ci` green, CI green, independent review without open P0/P1 per PR.

## Findings (verified on 2026-10-27, v1.37.4)

1. **Root warning as continuous noise.** `api.py:930-933` Warns “once per API instance”, *before* the login. Each setup retry generates a new instance → since HA start 15 alerts in around 60 seconds, then again every few minutes. **Verified** in the HA log.
2. **Three config entries without a router.** Three entries are permanently on `setup_retry`. Routers do not respond to Ping and do not have an ARP record on the gateway. They are the main source of Finding 1. **Verified** (gateway, reading).
3. **HA-Deprecation `device_registry.async_get_device`** in `topology_mesh.py:1130` and `coordinator.py:1155`. HA mentions 2027.8.0 as the end. **Verified** in the HA log.
4. **CPU load not per core.** `api.py:1294-1299` counted `load/65536*100`. On the 2-core routers, the sensor showed 122% after the HA start at a load average of 1.22, the throttling in `coordinator.py` (`cpu > 100` → 120 s) grabbed, although the cores were only 61% occupied. The ACL does not permit `/proc/cpuinfo` still `/proc/stat`. **Verified** (HA-Log), `nproc`/`loadavg` Reading.
5. **“network.reload not available”** for each WLAN switch ()`api.py:2851`). ACL v6 does not have any `network: reload`. The change is still applicable: Guest Wi-Fi is available/on at 14:18/14:19, hostapd `AP-DISABLED` FIG. Reconstruction in the router log. **Verified**.
6. ** Channel from `network.wireless status`.** Netifd provides `channel` only in `config`-Block ()`radio1.channel` empty, `radio1.config.channel` = 36), the parser reads `radio_data.get("channel")` (`api.py` in `_parse_wireless_status`, from line 4576. **Verified** (gateway, reading).
7. **WAN sensors on Dumb APs** (WAN-IP, WAN download, WAN upload) `ap2`/`ap4` permanently on `unknown`. **Verified** (template on all 238 entities).
8. **SSH fallback:** `ap_interfaces` It remains empty because `get_ap_interface_details` The UCI branch only in `_wifi_method == "uci"` Takes; the regex in `_get_wifi_status_ssh` Detection `@wifi-iface[n]` Not cut and cut `'\''` in SSIDs. **Verified in code** (note of session to #31); no SSH fallback hardware → validation gap.
9. **Panel knows `random_mac` not** (*)`frontend/topology/src/api.ts`OUI table. **Verified in code** (note of the session on P1–P7).
10. **Cleaning up:** `switch._format_band` with dead entries `2g`/`60g`; `channel_plan`/`client_stability` Import the private helper `api._band_from_frequency`. **Verified in the code**.
11. **Release/document:** Release texts contain only "see CHANGELOG.md"; `PROGRESS.md`/`TODO.md` are on 1.28.0; the GitHub repo description (shown by HACS) is called "v1.4.0". **Verified**.
12. **rpcd storage with ACL v6:** Measurement runs until about 5:15 p.m. So far APs flat (`ap2` 2972→3000 kB in 15 min), gateway fluctuates 2400-2860 kB. **Assumption:** no new leak; Evaluation after the end of the measurement.
14. **`uci_section` in path `network.wireless status`:** `_parse_wireless_status` reads `section` from `config`, netifd delivers it next to `ifname`; deactivated interfaces are completely missing there. Only affects routers with WLAN method `network.wireless` - the three routers here use the UCI path (live: `uci_section` set, `ifname` empty). A fix changes the `unique_id` of the WLAN switches of such routers (registry) and requires its own decision. **Verified in code and live attributes**, not changed.
13. **Restored device trackers with old AP names:** two `device_tracker.secureap_ap3_*` now belong to the entries of Gateway and `ap4`, respectively, and are located on `unavailable` (`restored: true`). Cosmetic, probably caused by the claim change in the device tracker. **Verified** (Template), low priority.

## Reanalysis after 1.38.2 (2026-10-27, independent agent, status of PRs #33-#36)

Not part of this plan; Basis for a follow-up plan (release pending).

- **N1 (P1) Reauth loop for incorrect password.** `test_connection()` ignores the failed login (`api.py` ~1132-1144) and makes the denied board query default values ​​(~1285-1296); `config_flow.py` ~474–489 considers old access data to be valid, setup throws `ConfigEntryAuthFailed`, new reauth. Initial setup with an incorrect password is also accepted; temporary API in `_validate_input` (~650) leaves an rpcd session behind. **Verified** (script).
- **N2 (P1) SSH logins in every poll despite functioning ubus.** WAN counter: `_call` returns `{"data": …}`, the code expects a string (`api.py` ~1596–1606) → always SSH; Disk/tmpfs (`~3454`, `~3533`, `~3633`) and Bridge-FDB (`~4018–4071`) also via SSH. **Verified on hardware (reading):** HA logs in via password around 6×/min to the gateway and 5×/min to `ap2`; dropbear lines occupy 269 of 605 or 510 of 634 lines in the log buffer and displace the router log that P3 (log ingest) reads. Host keys are not checked (`known_hosts=None`).
- **N3 (P1) hostapd interface list permanently cached, also empty** (`api.py` ~2060, ~2129): later activated SSIDs are missing (clients, AP sensors, channel plan) until reload. **Verified in code.**
- **N4 (P2)** Device trackers depend on the availability of the owning router (`device_tracker.py` ~134): AP restart also makes clients of other APs `unavailable`.
- **N5 (P2)** Trackers are not restored from the registry after HA restart (`device_tracker.py` ~83-131): absent clients `unavailable`, people `unknown` (see finding 13).
- **N6 (P2)** Update function ineffective: `updates_available` never filled (`coordinator.py` ~281), check button rejects the result (`button.py` ~248), “Install updates” calls `opkg` on apk-based 12/25 (`api.py` ~4317).
- **N7 (P2)** Diagnostics export client data (MAC, IP, hostname, sticky/weak/unstable lists, WAN IPv4, event details) unredacted (`diagnostics.py` ~56-66).
- **N8 (P3)** interface byte/rate sensors always 0 (`network.interface dump` has no `statistics`, `api.py` ~3684); by default.
- **N9 (P3)** Recorder writes new attribute lines every minute (WLAN switch `dhcp_expires`, client list on client counter) → ~10 KB/min, MACs/IPs in the database; Remedy `_unrecorded_attributes`.
- **N10 (P3)** Poll offset identical for all entries (`__init__.py` ~324): all routers poll at the same time.
- **N11 (P3)** 300s SSH fallback interval lost after a CPU throttling cycle (`coordinator.py` ~1038 vs ~1062).
- Open after PR #36 review: Gateway with WAN names like `lte`/`modem` is considered “without WAN” (`api.py` ~1570, `get_wan_status`).

## Decisions

- 2026-10-27 - **E1:** The three config entries without routers are removed - the devices are not in the network and only generate retries and log noise - users. Implemented (B1), no automation, no script, no scene and no helper referred to it.
- 2026-10-27 - **E2:** Core count via ACL v7 (read `/proc/cpuinfo`, once per setup), bundled with `network: reload` - fixes findings 4 and 5 at root; rpcd restarts once per router during deployment, CPU values ​​are halved on 2-core routers - users.
- 2026-10-27 - **E3:** Create WAN sensors on routers without WAN disabled by default, existing entities remain (no registry intervention) - User.

## Work packages

| ID | role | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| P1 | HA | Root warning once per host and only after successful login; “network.reload” warning on debug when `network.wireless up/down` hits | `api.py`, `tests/test_api.py` | – | S | AK1, AK2, tests for retry instances |
| P2 | HA | `async_get_device` → `async_get_device_by_connection` with fallback for older HA versions | `topology_mesh.py`, `coordinator.py`, Tests | – | S | AK3; check beforehand which HA version the new API exists from |
| P3 | OpenWrt/HA | CPU load per core + throttle threshold; at E2=A ACL v7 (`/proc/cpuinfo`, `network: reload`) | `api.py`, `coordinator.py`, `acl_provisioning.py`, `scripts/ha-openwrt-router.json`, Tests | E2 | M | AK4 (+AK2 at the root); Risk trigger ACL → Review mandatory |
| P4 | OpenWrt | Channel from `config` block; SSH fallback fills `ap_interfaces`; UCI regex for anonymous sections and `'\''` | `api.py`, `tests/test_api.py` | – | M | AK5, AK7; SSH part only with test data (gap named) |
| P5 | HA/Frontend | WAN sensors only on routers with WAN (E3 each); Panel hides manufacturer at `random_mac`; Rebuild Bundle | `sensor.py`, `frontend/topology/src/api.ts`, `frontend/dist/*` | E3 | M | AK6, AK8; Panel visually checked |
| P6 | Clean up | Clean up `switch._format_band`; Band helper in separate module `wifi_band.py`; Clarify the cause of finding 13 (analysis only, registry intervention only with OK) | `switch.py`, `wifi_band.py`, `api.py`, `channel_plan.py`, `client_stability.py` | P4 | S | no change in behavior, tests green |
| B1 | Operation | Implement E1 (remove or deactivate config entries) | HA | E1 | S | no more `setup_retry` entries |
| B2 | Documentary/Release | Release workflow handles the CHANGELOG section; Tighten `PROGRESS.md`/`TODO.md`; Repo description without version number (only with OK) | `.github/workflows/release.yaml`, `PROGRESS.md`, `TODO.md` | – | S | next release will show the changes in HACS |
| B3 | Validation | Evaluate rpcd measurement after 5:15 p.m. | – | – | S | Result in the test report |

**PR cut (suggestion, every merge = one release):** PR A = P1+P2+P6 (1.37.5) · PR B = P3 (1.38.0 with ACL v7, otherwise 1.37.6) · PR C = P4 · PR D = P5 · B2 without a version jump or with the next PR.

## Risks and Compatibility

- HA-Floor 2026.2.0: P2 needs a fallback if `async_get_device_by_connection` is missing there.
- ACL v7 (P3, E2=A): Deploy restarts rpcd once on every accessible router, like today with v6.
- CPU sensor: values ​​halved after P3, long-term statistics jump; in the CHANGELOG.
- P5 with registry intervention (E3 “remove”) would be a risk trigger; Recommendation avoid it.
- No config entry version change planned.

## Validation plan

- **Local:** `scripts/checks.py --ruff-ci` (ruff 0.17.3), new tests per AK; for P5 additionally `--frontend`.
- **CI:** tests (Py 3.13/3.14), hateproof, hacs per PR.
- **Hardware (reading):** `ubus call network.wireless status` (profile `openwrt`, channel in the `config` block), `cat /proc/loadavg` + `nproc` against the CPU sensor, HA log free of AK1/AK2/AK3 messages after a restart.
- **Review:** independent per PR (fresh agent with diff and AK).

## Test protocol

- 2026-10-27 v1.37.4 in HA – integration loaded (3/3 reachable routers), 238 entities, 0 `unavailable`, no repairs of the integration; ACL v6 active on `openwrt`/`ap2`/`ap4`; Findings 1–13 as above.
- 2026-10-27 `fix/post-1.37-findings` (PR A) - local: ruff 0.17.3 clean, 1174 tests green (previously 1136; new tests for P1/P2 before the fix red) · Hardware: not necessary · Review: to follow.
- 2026-10-27 PR #33 Review (independent): no P0/P1; P2 (failing `network.reload` after commit was considered a commit error) and P3 points fixed (`0f8985f`), 1179 tests green.
- 2026-10-27 `fix/acl-v7-cpu-per-core` (PR B) - local: ruff 0.17.3 clean, 1214 tests green (35 new, 32 of them red before the change) · Hardware: ACL v7 not distributed (gap: sensor = loadavg/nproc, switch configures the radio only once, rpcd restart per router) · Review: follows.
- 2026-10-27 PR #34 Review (independent): none P0–P2; P3 fixed (`6d9aa96`: Retry despite cached ACL lock, 5xx short-term, 4 KiB notice, CHANGELOG), 1216 tests green.
- 2026-10-27 `fix/wireless-channel-ssh-fallback` (PR C) - local: 23 new tests (13 red before the change), green after merge of #34 · Hardware: SSH fallback not available (gap) · Review: to follow.
- 2026-10-27 PR #35 Review (independent): no P0/P1; P2 (sticky claim, switched off radios in the channel plan) and P3 (quoting, no WiFi secrets in memory, CHANGELOG notices) fixed; `option ifname` only in the SSH path so that existing AP sensors retain their ID; 1263 tests green.
- 2026-10-27 `fix/wan-sensors-panel-release` (PR #36) - local: 34 new tests (20 red before change), `tsc` green, bundle rebuilt; “No WAN” signal checked live (gateway `wan`, APs `guest`) · Panel not visually checked in the real HA (gap) · Review (independent): no P0–P2, documentation points fixed; open for later: Gateway with WAN name like `lte` is considered “without WAN”. Finding 9 was largely already resolved with 1.37.4.
- 2026-10-27 Reanalysis (independent) according to PR #36: 11 findings N1–N11, N2 confirmed on hardware (SSH logins ~5–6/min per router, dropbear dominates the log buffer). rpcd with ACL v6 until 15:52: APs second half +8/+1 kB/h, gateway falling - no new leak (final evaluation open after 17:15).
- 2026-10-27 B1 – three config entries removed; then 3 entries, all `loaded`. Backup before: HA backup from same day, 1:46 p.m.
