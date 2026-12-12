[English](PROGRESS.en.md) · [Deutsch](PROGRESS.md)

# PROGRESS — OpenWrt HA integration

Development log · Last session: 2026-10-28 · Current: **v1.39.0**

> Detailed session logs up to v1.13.0 are in the Git history of this file;
> full release details in [CHANGELOG.md](CHANGELOG.en.md).

---

## Status: v1.38.3 – v1.39.0 — SSH turned off in poll and audit (2026-10-27/28)

Plan, findings, reviews and test protocol:
[docs/plans/2026-10-28-ssh-polling-and-audit.md](docs/plans/2026-10-28-ssh-polling-und-audit.en.md).

- **v1.38.3 – v1.38.9 (PRs #37–#43, released individually):** no SSH login
  more per poll (N2), login errors and hostapd cache (A1, A2), LLDP edges (A11),
  rpcd-ACL v8 with resolved symlink paths (A16), port mapping (A17),
  WAN detection without “first up interface” (A4). Hardware evidence in the plan.
- **v1.39.0 (collective release, PR #45):** Diagnostics according to HA convention
  redacted (A5), topology panel and snapshot API only for admins with option
  (A13), device tracker available across routers and from the registry
  restored (A3), gateway role on WAN failure, `stale` data and
  LLDP fixes (A12), topology snapshot once per update (A14), “After updates
  search" with apk/opkg, install button removed (A6), poll offset/interval/
  Catch-all (A7), recorder attributes (A8), interface counters and
  Sensor metadata (A9), login lock and ARP via `getHostHints` (A10).
  Each package with pre-fix testing, risk packages with independent review.

Open: Installation of 1.39.0 and the collected hardware tests (see
TODO), panel visual inspection in the browser.

---

## Status: v1.38.2 — Bug fix after 1.37 (2026-10-27)

v1.37.4 ran from October 27th. in HA (gateway + two dumb APs). The test showed
Log noise, an HA deprecation with an expiration date, incorrectly scaled CPU values and
minor errors. Plan, findings and test report:
[docs/plans/2026-10-27-error-correction-after-1.37.md](docs/plans/2026-10-27-fehlerkorrektur-nach-1.37.en.md).
Implemented as stacked PRs, each merge a release:

- **v1.37.5 (PR #33):** Root rpcd warning once per router and only after
  successful login; “network.reload not available” after successful
  Commit only in the debug log; `device_registry.async_get_device` replaced
  (Ends in HA 2027.8, falls back to floor 2026.2); Band helper in
  `wifi_band.py`.
- **v1.38.0 (PR #34):** CPU load per core (core number from `/proc/cpuinfo`),
  poll throttling per core; **rpcd-ACL v7** (`/proc/cpuinfo`, `network reload`),
  This makes Reload WiFi really apply something.
- **v1.38.1 (PR C):** Channel, `htmode` and `hwmode` from the `config` block of
  `network.wireless status`; SSH fallback fills the AP interfaces (channel plan,
  sticky test); `uci show` with anonymous sections and `'\''` in SSIDs.
- **v1.38.2 (#36):** WAN sensors (status, IP, download, upload,
  Binary sensor WAN connection) are used on routers without a WAN interface
  created deactivated - only new entities, no registry intervention
  (Decision E3). The panel also rejects that for private MACs
  OUI manufacturer of the server; the panel's OUI table is back
  synchronous with `oui.py`. The release workflow handles the CHANGELOG section
  as release text.
- **Operation:** Removed three config entries without an accessible router
  (Main source of retry warnings).

Open: Evaluation of the rpcd memory measurement with ACL v6 (B3), hardware check
of ACL v7 and channel fix, panel visual inspection, findings 13 and 14 (see
[TODO.md](TODO.en.md)). Local 1297 tests green, ruff 0.17.3 clean.

---

## Status: v1.29 - v1.37 — WLAN Diagnostics (2026-10-27)

Remaining program from plan
[docs/plans/2026-10-27-wlan-diagnose-features.md](docs/plans/2026-10-27-wlan-diagnose-features.en.md):
Failures as repairs (bundled at the same time), option switch for the
extended WLAN sensors, RAM pressure warning, channel plan with conflict repair,
Router log evaluation (ACL v6) with WLAN/DHCP/DFS events, DHCP pool sensors
and `dhcp_status`, sticky and unstable WiFi clients, `random_mac`.
Incidentally found and fixed: rpcd leak caused by `rc/list` (v1.37.1, approx. 6 MB
per day), band limits 6 GHz/60 GHz and band detection via UCI `band`
(v1.37.2/3), panel footer, WAN rate in bit/s and HA device names in the panel
(v1.37.4).

---

## Status: v1.28.0 — LLDP topology (2026-09-09)

The two-month-old feature branch `feature/lldp-topology` (PR #14) has been updated
`main` moved and merged. Router-to-router cabling is coming now
preferably from **LLDP** (real neighbors + physical ports) instead of from
DHCP/ARP/FDB heuristics; without `lldpd` everything remains as before, only with
lower confidence.

Points found and fixed during the merge review:

- LLDP edges derive their medium from the LLDP interface names
  (`link_type: lan|wifi`). Previously it said `"lldp"`, which means the
  Repeater override (`lan_uplink`/`mesh_member`) LLDP edges skipped — on
  Repeater with `lldpd` was rendered as “Cable”. Vice versa strikes one
  LLDP verified copper route now uses STA heuristics, like a WAN carrier.
- Switch inference only grouped `lan_uplink`; LLDP suppresses exactly that.
  As a result, two APs behind an unmanaged switch lost their switch node,
  as soon as `lldpd` was running. Grouping now runs via `_is_wired_uplink_edge()`.
- `topology_diagnostic.py` rejected `vendor`/`connection_type`/`confidence`/
  `source`/`web_url`/`last_seen` from its attribute whitelist — the frontend
  silently fell back to its own OUI table, `oui.py` was dead code.
- `missing_before`/`missing_after` in the config flow counted the optional ones
  `lldp_neighbors` capability reported with → successful ACL deployment
  “no change”.
- LLDP attached an SSH connect to each poll and cached it
  “unavailable” for the entire session. Now refresh every 600 s, retry every
  1800 s and after each `reset_acl_blocked()` — a subsequently installed one
  `lldpd` works without entry reload.

By the way: the CI pulls `ruff` unpinned and has arrived at 0.16.6, the I001
and PERF102 in the default rule set. The affected import blocks were
sorted.

---

## Status: v1.26.4 — Log-Hygiene Multi-Router (2026-08-23)

Fixed three prod long-running issues:

- root rpcd warning fired ~66×/h: `reset_ssh_fallback_flag()` (runs every
  Poll) reset the warning latch. Now once per router and start, with host
  in the message.
- `does not generate unique IDs`-ERROR per mesh client: Forces new HA core
  at `ScannerEntity` unique_id = MAC (entry-scoped `_attr_unique_id` is
  ignored). Fix: Cross-AP Dedup via claim register in hass.data —
  one entity per client that searches all loaded routers (roaming remains
  `home`, new attribute `connected_ap`).
- Perpetual SSH fallback to 10.10.30.50 ("OpenWrt" entry): `ensure_acl` left
  an existing but unreadable (= pre-v5) ACL "as-is" → now Redeploy
  with permission-blocked file/read (timeouts still not).
- **v1.26.5** (parallel session): SSL context no longer synchronous
  Event loop — HA contexts injected via `ssl_util.py`.
- **v1.26.6 (latecomer)**: ACL redeploy alone wasn't enough to .50 - the
  `_acl_blocked` cache keyed uci only on `("uci","get")`; who refused
  ddns sample poisoned the uci-wireless path → SSH fallback every poll.
  Cache key for uci now via config (like file via path since 1.26.3).
  Debug insight: .50 is a tenant repeater (SSID Tenant-Klee, STA-Uplink)
  without LuCI superuser ACL; network.wireless/iwinfo-info is partly not available there.

Open/Observation: HA (Prod) started on August 22nd/23rd. several times new
(home-assistant.log.fault 05:03), cause unclear.

---

## Status: v1.20.0 — HA Compatibility Modernization (Branch `fix/ha-2026-8-modernization`)

Review of the integration against HA core standards as of July 2026 (current: HA 2026.7):

- **Critically fixed:** `DataUpdateCoordinator` gets `config_entry=` explicitly —
  The implicit ContextVar transfer is omitted in HA 2026.8.
- Removed dead sync fallback `register_static_path` in the panel (obsolete since HA 2024.6).
- `manifest.json`: `integration_type: hub`; HACS floor honestly on **2026.2.0**
  (Code actually needed ≥2024.11).
- **de.json** new; strings.json/en.json now consistently English (were mixed).
- Blueprint on plural syntax (`triggers:`/`actions:`/`action:`) + `source_url` + `min_version`.
- CI: Release workflow gated (test + hateproof), test matrix 3.13/3.14
  (Py 3.12 only resolved HA 2024.x; HA 2026.3+ needs Py ≥3.14),
  ha-compat now actually tests the reported latest HA (version pinned).
- CHANGELOG gap [1.19.0] added; README badges dynamic.

Not affected (verified): Device Tracker Deprecations 2026.6
(battery_level/location_name), `show_advanced_options`, update listener+reload pattern.

---

## Milestones

| Version | Period | Content |
|---------|----------|--------|
| **v1.38.x** | 2026-10 | CPU load per core + ACL v7, channel from the `config` block, AP interfaces in SSH fallback, WAN sensors on APs off by default, release texts from CHANGELOG |
| **v1.37.x** | 2026-10 | `random_mac`, rpcd-`rc/list` leak bypassed, tape detection, panel fixes, log hygiene, device registry deprecation |
| **v1.29–v1.36** | 2026-10 | Repairs (failure, RAM, channel conflict), channel plan, router log + ACL v6, DFS events, DHCP pools, client stability |
| **v1.28.x** | 2026-09/10 | LLDP topology (router-to-router + ports), richer client model |
| **v1.27.0** | 2026-09 | Reboot button per router (ubus with SSH fallback) |
| **v1.26.x** | 2026-08 | Log hygiene multi-router, ScannerEntity dedup, ACL v5, SSL context |
| **v1.20.0** | 2026-07 | HA Compatibility 2026.8, de.json, CI Modernization |
| **v1.19.0** | 2026-05 | rpcd session leak fix (cause of router OOM), ACL re-validation |
| **v1.18.0** | 2026-04 | Subprocess + Panel Lifecycle Hardening, 24h Prod Sampler |
| **v1.17.x** | 2026-04 | Error sensor, outage notifications, sshpass security fix, dynamic sensors default-off |
| **v1.16.0** | 2026-04 | HTTPS support (http / https / https-insecure) |
| **v1.15.x** | 2026-04 | rpcd memory leak fix (file/exec out), capability checklist in the config flow, SSH fallback detection, adaptive polling |
| **v1.14.x** | 2026-04 | Wiring view, traffic view, mobile view |
| **v1.10-1.13** | 2026-04 | Topology panel expansion: 5 views, minimap, context menu, event timeline, VLAN badges (+stale cache), CPU history |
| **v1.0.x** | 2026-03 | First release: sensors, switches, buttons, device tracker, update management |

---

## Architecture quick reference

- `api.py` — all HTTP/SSH calls (ubus JSON-RPC, `_safe_subprocess_exec` for SSH fallback)
  · LLDP via `lldpcli` via `_run_ssh` (deliberately **does not** flip the degraded status),
  time-based cached (`LLDP_REFRESH_INTERVAL` / `LLDP_UNAVAILABLE_RETRY_INTERVAL`)
- `coordinator.py` — 60s poll (adaptive: 120s at CPU load >100% per core, 300s at
  SSH fallback), event/CPU history, feature detection on the first refresh
- `acl_provisioning.py` — rpcd-ACL **v7** via SSH (`scripts/ha-openwrt-router.json`
  is the template); a version jump rewrites the ACL and starts rpcd
  once per router
- `topology_mesh.py` / `topology_panel.py` — Multi-router aggregation + sidebar panel
  · Edge priority: Method 0 LLDP → DHCP → ARP/Trunk → WiFi → Subnet fallback,
  then repeater override and switch inference
- Entities only read from `coordinator.data`; runtime_data (typed) at Entry

## Known limitations

| Limitation | Cause | Impact |
|---|---|---|
| Event history does not survive HA restart | `deque` in-memory | Events are lost on reboot |
| `signal=null` for some clients | `iw station dump` bracket format | Signal value missing, no error |
| Ghost mode does not accumulate over restarts | no persistence | freshly started instance shows no ghost devices |
| Panel static path remains bound until HA restart | aiohttp router is append-only | dead endpoint after last unload (view responds 410) |
| WAN sensors of existing AP entries remain active | `enabled_default` only works on new entities, no registry intervention (E3) | on old dumb AP entries continue `unknown`, deactivate manually if necessary |
| Gateway with WAN under a foreign name (e.g. `lte`) | WAN discovery via `WAN_INTERFACE_NAMES` | WAN sensors newly created deactivated, show the first active interface |
| SSH fallback paths checked with test data only | no SSH fallback hardware on testnet | Deviations from real `uci show` outputs possible |

---

## Deployment

```bash
git pull   # main
git push
```

Panel URL: `http://10.10.10.165:8123/openwrt-topology`
Router ACL: `/usr/share/rpcd/acl.d/ha-openwrt-router.json` on Gateway + APs
Open work: see [TODO.md](TODO.en.md)
