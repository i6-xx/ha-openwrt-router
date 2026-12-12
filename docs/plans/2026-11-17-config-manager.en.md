[English](2026-11-17-config-manager.en.md) · [Deutsch](2026-11-17-config-manager.md)

# Plan: Configuration Manager (Enterprise, Phase 1)

<!-- Ablage: docs/plans/2026-11-17-config-manager.md. Keine IPs, MACs, Hostnamen echter Geräte,
     Passwörter oder Tokens. Reiner Architektur-Plan: kein Produktivcode in diesem Commit. -->

## Status

- **As of:** 2026-11-17 · **Phase:** Draft (for release)
- **Branch/PR:** `claude/config-manager-d9fdac` · PR — · Base: v1.42.0 (`0dc20cd`)
- **Target release:** expected to be 1.44.0. Order: 1.43.0 → Enterprise Core → Configuration Manager.
- **Completed:** Analysis and plan · **Open:** G1–G9 (Work packages, Section 17)
- **Blocker:** Group Ia is waiting for contract `configuration_api_version = 1` from enterprise-core
  (`docs/dev/configuration-api-v1.md`, not yet published). Group II is also waiting for the
  Merge 1.43.0 and Enterprise Core.
- **Next step:** User answers the QUESTION points (Section 20), then Group I (G1-G5).

Marking in this document:
- **[Repo]**: occupied in the source code of this repo, with `datei:zeile` (as of `0dc20cd`).
- **[Source]**: located in a public OpenWrt or HA source, with URL.
- **[Assumption]**: not proven. Checked before the code that relies on it (Section 21).
- **DECIDED**: small decision of this planning session. Master or user can tilt it.
- **QUESTION**: only the user (or the master) can decide this. With options and recommendation.

With this planning there was no contact with routers, home assistant, host, VM or printer.
All statements about routers come from the OpenWrt source code, not from measurements.

---

## Problem and target behavior

Today, integration doesn't know how a router is configured and whether that changes. A wrong one
Clicking in LuCI (VLAN, firewall, management IP) is only noticeable when something fails. There is only one backup,
if the user drags it into LuCI themselves.

After phase 1:
- Recoverable archives (`sysupgrade -b`), normalized UCI snapshots and
  a package and system inventory, versioned and stored according to rules.
- Changes to the configuration are detected (drift), classified according to area and risk and
  displayed masked. The user can confirm them or mark them as known. Nothing becomes automatic
  turned back.
- A restore is checked (dry run, compatibility, preview) and as a checked export with instructions
  offered. The user carries out the restore themselves.
- In the event of an error (router gone, rights missing, archive broken), there is a clear error class on the router
  normal monitoring continues unchanged.

**Non-targets (Phase 1):**
- Automatic restore (see QUESTION Q4).
- Firmware update from within HA (the integration does not have such a path, section 1).
- Own data model, own router ID, own event schema, own release logic: that's what delivers
  enterprise core (Section 12).
- Change configuration on the router.

## Differentiation from enterprise core

| Topic | Owner | How we use it |
|---|---|---|
| Stable router ID, router registry | enterprise core | comes as parameter `router_id: str` in every function |
| Capability detection | enterprise core | we report our needs (Section 12.6) |
| Contract `configuration_api_version = 1` (operations, error classes, return objects) | enterprise core | We deliver our own slim result objects, an adapter maps them |
| Backup/version data model, metadata format, storage reference | enterprise core | List of requirements in Section 12 |
| Release mechanism for writing actions | enterprise core | Trigger backup, set protection, export, later restore can only be done via this |
| Event and Audit Scheme | enterprise core | List of requirements in Section 12.4 |
| Migrations | enterprise core | no own |
| Provider interface | enterprise core | our engine registers there |
| Collector, archive check, UCI snapshot and normalization, masking, drift, diff, retention logic, panel, restore-dry-run, documentation | **we** | this plan |

---

## Acceptance criteria

- [ ] AK1 Daily backup of an accessible router creates archive, UCI snapshot and inventory. Archive
  and snapshot have been checked; an identical configuration does not produce a new version.
- [ ] AK2 router not accessible or rights missing: exactly one error class per router
  (`unreachable`, `timeout`, `auth`, `permission`, `not_available`, `too_large`, `incomplete`,
  `invalid`). No retry storm, no impact on the poll.
- [ ] AK3 A WLAN, VLAN or firewall change on the router appears at the latest after
  next fingerprint hit plus debounce time as drift with area and risk. Management IP, VLAN,
  Firewall, SSH access and uplinks are `critical`.
- [ ] AK4 No secret in plain text in frontend responses, logs, diagnostics or events. Test over all
  Key from section 14.
- [ ] AK5 Retention 7/4/6 (configurable), protected versions are never automatically deleted,
  Size limit applies.
- [ ] AK6 Restore-Dry-Run shows diff, compatibility and instructions without touching the router.
  Incompatible archive (different board, swconfig vs DSA) is reported as `block`.
- [ ] AK7 Manipulated archives (path traversal, absolute paths, outward links, device files,
  Gzip bomb) are rejected without HA unzipping anything to disk.
- [ ] AK8 Multiple routers: at most one backup at the same time in the entire fleet. HA restart in the middle
  Backup doesn't leave half a version behind.
- [ ] AK9 Existing detection unchanged: all previous tests green, no new incident type in
  `net_rules`, no extraneous alarm suppressed (regression test, section 16).

---

## 1. What is available today (Question 1)

**Backup, Snapshot, Drift:** nothing. No module reads or saves router configuration as a whole.

**Building blocks we rely on:**
- ACL: `acl_provisioning.py:32` `ACL_FILE_PATH`, `:45` `ACL_VERSION = 8`, `:61` `RPCD_ACL_CONTENT`.
  - Group is called `"root"` (`acl_provisioning.py:62`).
  - Read part: individual readable paths under `file`, ubus `file: read/stat/list/exec`, `uci: ["get"]`,
    `system: ["board","info"]`, `service`, `log`, `luci-rpc`, `iwinfo`, `hostapd.*`, `usteer`
    (`acl_provisioning.py:100-128`) **[Repo]**.
  - Write part: only `/etc/init.d/rpcd` exec, `network.wireless up/down`, `network reload`
    (`acl_provisioning.py:130-143`) **[Repo]**.
  - **Missing:** `cgi-io`, `rpc-sys`, a `uci` read scope with config name, any `sysupgrade` right.
    A non-root user can neither fetch an archive nor read it via ubus UCI today; ubus `uci get`
    only works for root via its `read '*'` (Docstring `api.py:3944-3953`) **[Repo]**.
- UCI read: `api.py:3944` `get_dhcp_config`, `api.py:3958` `get_uci_wireless` (ubus `uci get`),
  SSH parser `api.py:550` `_parse_uci_show(text, config)` that uses the ubus form with `@type[n]` keys
  recreates **[Repo]**.
- Board and release: `api.py:1681` `get_router_info` (ubus `system board`) **[Repo]**.
- Packages: `api.py:213` `_UPDATE_CHECK_SCRIPT` (apk/opkg only via SSH, comment there: ubus `file exec`
  is only released for rpcd), parser `api.py:426` `parse_apk_upgradable`, `api.py:4894`
  `check_package_updates` (SSH, 180s) **[Repo]**.
- SSH: `api.py:3016` `_asyncssh_get_connection` with `known_hosts=None` (`api.py:3036`, no
  host key check), `api.py:3106` `_asyncssh_run` buffers the entire output without an upper limit,
  `api.py:3184` `_run_ssh_binary` gets NUL bytes **[Repo]**.
- ubus core: `api.py:5170` `_call` (re-login, ACL block cache), `api.py:5272` `_acl_cache_key`,
  `api.py:5324` `_raw_call` (Status 6 → AuthError, 3/4 → MethodNotFound) **[Repo]**.
- Large Answer Streaming Pattern: `api.py:5913` (`self._session.get` with `ssl=self._ssl_context`,
  `resp.content.iter_any()`), Base URL `api.py:1166` `self._ubus_url` **[Repo]**.
- No firmware path: `button.py` only knows reload_wifi, check_updates, reboot; `const.py:243`
  `SUFFIX_FIRMWARE` is just an entity suffix. **“Backup before firmware update” has no checkmark today.**
- Events: `net_engine.py:1885` `_fire` fires `EVENT_INCIDENT` (`const.py:598`);
  `net_events.py:342` Incidents deduplicated via (`type`, `scope_key`); `net_events.py:27-28`
  30 days / 3000 events **[Repo]**.
- Alarm correlation: `net_rules.py:834` `AlarmMachine.correlate`, `net_rules.py:4727` `ROOT_TIERS`
  (`system_reboot`, `router_unreachable` etc.). Any non-root incident in a root's window will
  child and does not fire its own bus event **[Repo]**. Consequence in Section 9.
- Poll observer: `net_engine.py:268` `PollFacts`, `net_engine.py:308` `PollObserver`,
  `net_engine.py:881` `add_poll_observer`. `PollFacts` does not contain any configuration data
  (only clients, log, findings) **[Repo]**.
- Maintenance: `net_engine.py:1369` `in_maintenance(router)` **[Repo]**.
- Memory pattern: `net_engine.py:723` `async_delay_save`, `net_engine.py:2525` `_backup_file` in
  Executor (`net_engine.py:556`) **[Repo]**.
- Panel: `topology_panel.py:202` `_IntelView` (Auth, Admin for writing, 503 without engine),
  `topology_panel.py:454` `_api_views()` collects all views including `client_api_views()`
  (`topology_panel.py:457,466`) – this is the mount point for our views **[Repo]**.
- Options flow: `config_flow.py:97` `async_step_init`, Entry `VERSION = 2`, `MINOR_VERSION = 2`
  (`config_flow.py:179,182`) **[Repo]**.
- Coordinator delivers at no additional cost: `router_info` (all `BOARD_REFRESH_CYCLES` polls,
  `coordinator.py:697-702`), radios, AP interfaces, network interfaces, port VLAN map, WAN status,
  Services, DHCP Config (`coordinator.py:1699` `_fetch_dhcp_config`) **[Repo]**. Poll every 60 s
  (`const.py:61`).
- Setup: `__init__.py:69` `PLATFORMS`, `__init__.py:232` `_stagger_offset`, `__init__.py:352`
  `poll_offset`, `__init__.py:483` `async_unload_entry`, `__init__.py:566` `async_remove_entry` **[Repo]**.
- Diagnostics editorial team: `const.py:254` `DIAGNOSTICS_REDACT_KEYS`, `const.py:265`
  `DIAGNOSTICS_TO_REDACT` **[Repo]**.
- Frontend: `frontend/topology/src/components/Sidebar.tsx:16` `SidebarTab`; `DiagnoseView.tsx` with
  Untertabs as a role model; `api.ts` `intelRequest`/`createIntelApi` **[Repo]**.
- ACL copy for manual import: `scripts/ha-openwrt-router.json` (must be done with every ACL change
  be included) **[Repo]**.

---

## 2. Get archive from router (question 2)

### 2.1 Paths in comparison

| | (b) `cgi-backup` (uhttpd + cgi-io) | (c) SSH `sysupgrade -b -` | (a) ubus `file exec` + `file read` |
|---|---|---|---|
| Process | POST `…/cgi-bin/cgi-backup`, form field `sessionid=<ubus-Session>`, response `application/x-targz` as stream | `sysupgrade --create-backup -` writes the archive to stdout | `sysupgrade -b /tmp/x.tar.gz` via exec, then `file read` with `base64:true`, then clean up |
| Size limit on router side | none, no content length | none | **256 KiB** (`RPC_FILE_MAX_SIZE`) |
| Temp file on the router | no | no | yes, probably 0644 in `/tmp` **[Assumption]** |
| Requires | Package `cgi-io` (comes with LuCI), session right `cgi-io: backup` (read) | SSH access **as root** (reads `/etc/shadow`, host keys) | Right exec on exactly this command, read on the file, `remove` to clean up |
| Root needed? | no (only the ACL right) | yes | no, but exec runs as root in the rpcd process |
| receipt | [cgi-io main.c](https://github.com/openwrt/luci/blob/master/libs/cgi-io/main.c) `main_backup`: checks `session_access(sid,"cgi-io","backup","read")`, starts `/sbin/sysupgrade --create-backup -`; [luci-mod-system.json](https://github.com/openwrt/luci/blob/master/modules/luci-mod-system/root/usr/share/rpcd/acl.d/luci-mod-system.json) Group `luci-mod-system-flash`: `"cgi-io": ["backup","download"]`; [flash.js](https://github.com/openwrt/luci/blob/master/modules/luci-mod-system/htdocs/luci-static/resources/view/system/flash.js) uses exactly this way | [sysupgrade](https://github.com/openwrt/openwrt/blob/main/package/base-files/files/sbin/sysupgrade): `-b`/`--create-backup <file\|->`, `-` = stdout | [rpcd file.c](https://github.com/openwrt/rpcd/blob/master/file.c): `RPC_FILE_MAX_SIZE`, `base64`; exec first checks the path, then the string "cmd arg1 arg2"; [exec.h](https://github.com/openwrt/rpcd/blob/master/include/rpcd/exec.h) `RPC_EXEC_DEFAULT_TIMEOUT 120*1000`, `RPC_EXEC_MAX_SIZE 4096*64` |

Further evidence:
- `luci-base` depends on `+cgi-io +rpcd-mod-file +rpcd-mod-luci`
  ([luci-base Makefile](https://github.com/openwrt/luci/blob/master/modules/luci-base/Makefile)).
  So without LuCI there is no `cgi-backup` **[Source]**.
- The path `/www/cgi-bin/cgi-backup` as a link to `cgi-io` (used on 2026-11-18 on four devices with OpenWrt 25.12, see section 21): `main.c` selects the mode via
  `argv[0]`, LuCI calls `cgi_base + '/cgi-backup'`. The collector treats HTTP 404 as
  `not_available` and goes to the next path.
- The response if the right is missing **[Assumption]**: HTTP 403 or an error text instead
  `application/x-targz`. The collector therefore checks Content-Type **and** Gzip-Magic `1f 8b` instead of itself
  to rely on the status code.
- The archive contains **all secrets** of the router (`/etc/shadow`, Dropbear host keys, WLAN keys,
  WireGuard keys). Anyone who has the right `cgi-io: backup` can read them. This is the core of QUESTION Q1.

### 2.2 ACL snippets

For a non-root user, path (b), in `RPCD_ACL_CONTENT["root"]["read"]` (ACL version 9):

```json
"cgi-io": ["backup"]
```

For the UCI snapshot via ubus, a non-root user also needs a `uci` scope with the
Config name (rpcd checks `access("uci", config, "read")`,
[rpcd uci.c](https://github.com/openwrt/rpcd/blob/master/uci.c)):

```json
"uci": ["network", "wireless", "firewall", "dhcp", "system", "dropbear",
        "uhttpd", "rpcd", "ddns", "sqm", "usteer", "mwan3", "upnpd", "openvpn"]
```

For inventory via ubus (only if `rpcd-mod-rpcsys` is installed):

```json
"ubus": { "rpc-sys": ["packagelist"] }
```

For comparison, path (a), **not recommended**:

```json
"read":  { "file": { "/sbin/sysupgrade -b /tmp/ha-openwrt-router-cfg.tar.gz": ["exec"],
                     "/tmp/ha-openwrt-router-cfg.tar.gz": ["read"] } },
"write": { "file": { "/tmp/ha-openwrt-router-cfg.tar.gz": ["write"] },
           "ubus": { "file": ["remove"] } }
```

That `file remove` checks the right `write` on the path is **[assumption]**.

### 2.3 Fallback chain

**DECIDED (D1):** Chain `cgi-backup` → SSH `sysupgrade -b -` (only if the SSH user is `root`) → Abort
with error class. Way (a) is not built in phase 1 — it needs more rights than (b) (root-exec
a command, write permission, cleanup), has a temp file with secrets in `/tmp` and fails
256 KiB.

Rules of the chain:
- A path that delivers `not_available` (404, no LuCI) or `permission` is per router for 24 h
  noted and skipped. This is the same idea as the ACL block cache in `api.py:5170`. A
  manual backup resets the flag.
- `unreachable`/`timeout` break off the chain immediately. The next path would be the same dead router
  ask.
- Non-root without ACL v9: only SSH remains, and that fails without root. Result `permission` with note
  in the panel on the ACL extension or Q1.
- No router without LuCI and without root SSH gets an archive. But he gets UCI snapshot and inventory,
  if they go (partial success, status `partial`).

### 2.4 New methods in `api.py` (Group I, additive)

At the end of the class `OpenWrtAPI` (before the RT2 block `api.py:6032`) in its own, marked block
`# --- Configuration Manager (config_*) ---`; Exceptions at the end of the file in a second marked block.
Nothing existing will be rebuilt.

```python
async def config_fetch_backup_cgi(self, *, max_bytes: int, timeout: float) -> bytes: ...
async def config_fetch_backup_ssh(self, *, max_bytes: int, timeout: float) -> bytes: ...
async def config_uci_get(self, config: str) -> dict[str, Any]: ...          # ubus, sonst SSH `uci show`
async def config_packagelist(self) -> dict[str, str] | None: ...            # rpc-sys, sonst SSH apk/opkg
```

- `config_fetch_backup_cgi`: URL from `self._ubus_url` (`api.py:1166`) with `/cgi-bin/cgi-backup` instead
  `/ubus`; POST `multipart/form-data` or `x-www-form-urlencoded` with `sessionid`; `ssl=self._ssl_context`;
  `iter_chunked(65536)` with hard cap `max_bytes`; Token renewal when session expires
  via the existing login. The token is only in the body, never in the URL or in the log.
- `config_fetch_backup_ssh`: new read function with upper limit based on asyncssh
  `create_process` instead of `conn.run` because `_asyncssh_run` (`api.py:3106`) buffers indefinitely. Exit code
  ≠ 0 → `incomplete`; stderr at most 4 KiB, only for the error class, never in the log.
- Exceptions: `OpenWrtConfigFetchError(OpenWrtResponseError)` with subclasses
  `…PermissionError`, `…NotAvailableError`, `…TooLargeError`, `…IncompleteError`. Connection and timeout
  use the existing `OpenWrtConnectionError`/`OpenWrtTimeoutError`.

---

## 3. UCI snapshot (Question 3)

### 3.1 Source

| | ubus `uci get {config}` | SSH `uci show <config>` | SSH `uci export` | `etc/config/*` from the archive |
|---|---|---|---|---|
| shape | JSON, sections with `.type`, `.name`, `.anonymous`, lists as arrays | Lines of text, parser `_parse_uci_show` (`api.py:550`) returns ubus form with `@type[n]` | UCI file format | UCI file format |
| Rights | `uci` read scope per config (root has it) | SSH login | SSH login | Archive |
| Cost | 1 call per config | 1 SSH command per config (or one for all) | 1 command | 0 additional views |

Evidence: rpcd `uci get` checks `access("uci", config, "read")`, returns meta key `.anonymous`,
`.type`, `.name` and for packet dumps `.index`; `configs` is not ACL filtered
([rpcd uci.c](https://github.com/openwrt/rpcd/blob/master/uci.c)) **[Source]**.

**DECIDED (D6):** Snapshot from ubus `uci get` per config from a fixed list (Section 2.2), at
`MethodNotFound`/ACL block SSH `uci show` via the existing parser. No `uci configs` because that's a
further ubus law would be needed; Unknown configs are then missing from the drift, but are in the archive. Lies in
fresh archive, the snapshot is **additionally** built from `etc/config/*` of the archive. Both
must result in the same content hash (cross-check against incomplete archives, Section 7).

### 3.2 Normalization (`config_snapshot.normalize_uci`)

Input: one of the three forms (ubus JSON, `_parse_uci_show` output, own UCI file parser).
Output: canonical dict from which a SHA-256 via canonical JSON (`sort_keys`, `separators=(",",":")`,
UTF-8) is formed.

1. **Meta key:** `.name`, `.anonymous`, `.index` fly out; `.type` remains as `type`.
2. **Anonymous sections (D7):** Key `@<type>[n]`, n = position among sections of the same type
   (same convention as `_parse_uci_show`). Random names `cfgXXXXXX` never appear.
   Additionally an **identity key** for known types, so that re-sorting does not occur as
   “everything changed” appears: `firewall.rule/redirect/zone` → `name`; `dhcp.host` → `mac` or `name`;
   `wireless.wifi-iface` → `device` + `mode` + `ssid`; `network.bridge-vlan` → `device` + `vlan`;
   `network.device` → `name`. Diff mates first through identity, then through position.
3. **Named Sections:** Key is the name.
4. **Values ​​(D8):** no conversion. `"1"` and `"on"` remain different. What the router stores
   is the truth; a change from `1` to `on` is a real change (risk `low`).
5. **Lists:** The order remains (for `list network`, `list server`, `list ports` it is
   significant or at least visible). Pure rearrangement is included in the diff as `reordered`
   Risk `low` marked.
6. **Secrets (D5):** Values of Secret options (Section 14) are replaced by **before** saving
   `{"secret": "<hmac16>"}`, `hmac16` = the first 16 hex characters of HMAC-SHA256 (installation key,
   `config/section/option/wert`). In this way, the drift recognizes “key changed” without the plain text being in the
   Snapshot is located. Enterprise-core holds the installation key (Section 12.3).
7. **Runtime values:** `uci get` provides the saved configuration, not the runtime status
   (`uci state` would be the other one). Filter nothing out.

### 3.3 Cost and cheap fingerprint

- Full snapshot: 1 call per config, i.e. 10-14 ubus calls with an estimated total of 20-80 KB JSON
  **[Assumption]** (wireless and firewall largest).
- **Fingerprint without additional call (D3):** `fingerprint_from_coordinator(data)` overlays SHA-256
  selected, configuration-related fields from `coordinator.data`, which the poll fetches anyway:
  SSIDs, encryption type and radio assignment of the AP interfaces; radio on/off; interface names,
  protocol and static addresses; port vlan map; DHCP pools (every 10 polls); List of
  activated services; `release.version`/`revision` from `router_info`. **Excluded**
  Runtime values (current channel on auto, uptime, DHCP WAN address, counters, clients).
- The fingerprint is just a **trigger**: If it changes, a full one follows after 300 s of rest
  UCI snapshot, maximum once per hour per router. False positives cost a snapshot, nothing more.
  What the fingerprint doesn't see (e.g. a firewall rule), the daily snapshot catches.
- Mount via `coordinator.async_add_listener` (like the NI in the setup), **not** via
  `PollObserver` because `PollFacts` does not contain any configuration data (`net_engine.py:268-305`).

---

## 4. Inventory (Question 4)

| Source | Content | Law | receipt |
|---|---|---|---|
| `system board` (already in the coordinator, `api.py:1681`) | `model`, `board_name`, `release.version/revision/target/distribution`, `kernel` | available | [repo] |
| ubus `rpc-sys packagelist` | `{packages: {name: version}}` | `rpc-sys: ["packagelist"]`, package `rpcd-mod-rpcsys` (README calls it, `README.md:435`) | [rpcd sys.c](https://github.com/openwrt/rpcd/blob/master/sys.c): reads `/lib/apk/db/installed` and `/etc/apk/world` since commit cc9a471 (2024-12-02, "rework packagelist call for apk"), previously the opkg status |
| SSH `apk list --installed` / `opkg list-installed` | Name and Version | SSH | Pattern `_UPDATE_CHECK_SCRIPT` (`api.py:213`) |
| `etc/backup/installed_packages.txt` in the archive | Name + rom/overlay | only with `sysupgrade -k` | [sysupgrade](https://github.com/openwrt/openwrt/blob/main/package/base-files/files/sbin/sysupgrade); `cgi-backup` calls `--create-backup -` **without** `-k` → not available via path (b) |
| Archive members list | changed config files | Archive | Section 7 |

**DECIDED (D17):** `rpc-sys packagelist`, for `MethodNotFound` SSH package list, otherwise only board and
Release with status `inventory: partial`. Which rpcd version 24.10 delivers (opkg or apk reading),
is **[assumption]**; the parser can handle both because the answer form remains the same.

Result object `Inventory(board_name, model, release_version, release_revision, target, kernel,
packages: Mapping[str, str] | None, package_source: "rpc-sys"|"ssh-apk"|"ssh-opkg"|None,
archive_members: tuple[str, ...])`.

---

## 5. Storage in HA (Question 5) → Requirement for enterprise core

The data model belongs to enterprise-core. These findings are included as requirements in Section 12.

- **Location:** `hass.config.path("openwrt_router", "config_backups", <router_id>)`, **not** under `www`
  and not under `.storage` (binary files do not belong in the store).
- **Rights:** Folder 0700, files 0600. `write_utf8_file_atomic(filename, data, private=True,
  mode="wb")` aus `homeassistant/util/file.py` writes atomically via a temp file (0600 through
  `tempfile`) and allows binary mode ([HA util/file.py](https://github.com/home-assistant/core/blob/dev/homeassistant/util/file.py))
  **[Source]**. Folder with `os.makedirs(mode=0o700)` plus `os.chmod` because `makedirs` respects the umask.
- **All file operations in the executor** (`hass.async_add_executor_job`), like `net_engine.py:556`.
- **Sequence for a new version:** Archive → `<id>.tar.gz.partial` write, check, `fsync`,
  rename; Snapshot and inventory as well; **last** write the index entry. Without index entry
  the version does not exist.
- **HA restart mid-backup:** delete `*.partial` at startup; Files without an index entry, older than
  1 h, move to `orphaned/` (do not delete, check by user); Index entries without file
  mark as `missing`. The aborted run counts as `incomplete`, the next schedule runs normally.
- **Included in HA backups:** yes. `EXCLUDE_FROM_BACKUP` in
  [backup/const.py](https://github.com/home-assistant/core/blob/dev/homeassistant/components/backup/const.py)
  only includes `__pycache__`, `*.log*`, `backups/*.tar`, `tmp_backups/*.tar`, `tts/*`, `.cache/*` and others.
  from **[source]**. The router secrets end up in every HA backup. This is intentional (an HA restore
  brings back the router backups) and is mentioned in the documentation. That automatic HA backups since
  2025.1 encrypted by default is **[Assumption]**.
- **Size:** Limit per router (suggestion 50 MB) and total (suggestion 250 MB). exceedance controls
  the retention logic (Section 11.6).
- **Removing a router** (`async_remove_entry`, `__init__.py:566`): Backups **not** automatically
  delete, but move to `removed/<router_id>/`; Delete only via a release. That's one
  Lifecycle requirements in enterprise-core.

---

## 6. Encryption (Question 6)

| option | Protection against | Cost | Review |
|---|---|---|---|
| A None of your own; 0700/0600; HA backup encryption | Foreign users on the host, reading over HTTP (`www`) | 0 | Same level of protection as the router passwords that are now in plain text in `.storage/core.config_entries` (`entry.data`) |
| B Fernet (`cryptography`), key in `.storage` | Copy only the backup folder | small amount; `cryptography` is HA Core Dependency (2026.2.0: `cryptography==46.0.2`) | The key is on the same disk, so it does not protect against a thief of the entire config folder
| C User passphrase (scrypt + AES-GCM) | Thief of the whole config folder | medium | Unattended daily backup needs the key → it should be saved; Restore impossible without passphrase |
| D `securetar` (HA proprietary AES format) | like B | small amount; HA core dependency (2026.2.0: `securetar==2025.2.1`) | Format is tied to HA versions, export for router restore must first be decrypted |

Evidence for the versions: HA-Core `pyproject.toml` on day 2026.2.0
([home-assistant/core](https://github.com/home-assistant/core/blob/2026.2.0/pyproject.toml)) **[Source]**.
No option needs a new dependency in `manifest.json`.

Recommendation: A in phase 1 → **QUESTION Q3**.

---

## 7. Archive check (Question 7)

`config_archive.validate_archive(data: bytes, limits: ArchiveLimits) -> ArchiveReport`, pure,
synchronous, runs in the executor. **It is never unpacked to disk (D9).**

Tests in this order:
1. Size compressed ≤ `max_compressed` (16 MiB). Gzip Magic `1f 8b`. Otherwise `invalid`.
2. Open with `tarfile.open(fileobj=BytesIO(data), mode="r:gz")`. Gzip CRC and trailer are provided at
   full reading checked; Abort in midstream (`EOFError`, `tarfile.ReadError`,
   `zlib.error`) → `incomplete`.
3. Per member:
   - Number ≤ 5000, sum unpacked ≤ 64 MiB, individual member ≤ 16 MiB, ratio unpacked to
     packed ≤ 200 → otherwise `invalid` (Gzip bomb).
   - Name: no leading `/`, no `..` segment, no NUL, no `\`, length ≤ 255 → otherwise `invalid`.
   - Type: regular file, directory, symlink only. Hardlink, device file, FIFO → `invalid`.
   - Symlink target: relative and after resolution within the archive root tree, or absolutely below
     `/etc/`, `/usr/`, `/lib/` (OpenWrt creates time zone links, for example) → otherwise `invalid`.
   - Same logic as `tarfile.data_filter` from Python 3.12+, but without unpacking.
4. Content:
   - `etc/config/` present, including at least `network` and `system`, otherwise `incomplete`.
   - Members outside of `etc/` (user entries in `/etc/sysupgrade.conf`, e.g. `root/`)
     are allowed, but are listed in the report as `extra_paths`.
   - Cross-check: Amount of configs in the archive against the simultaneous UCI snapshot. If a config is missing,
     which exists via ubus, → Warning `config_missing_in_archive` (no abort, conffiles without
     Changes compared to `/rom` are missing from `-u`; `cgi-backup` does not use `-u`).
5. Hashes:
   - `archive_sha256`: about the packed bytes, integrity of the saved file. Before every export
     and recalculated for every dry run; Deviation → `checksum_mismatch`.
   - `content_hash` (D2): SHA-256 via the sorted list `(name, type, mode, sha256(content) or
     linktarget)`. **Ohne** mtime, uid/gid, uname/gname und Gzip-Header. Grund: `sysupgrade` comes with it
     `tar c -C / -T conffiles | gzip` without `-n` and without mtime normalization
     ([sysupgrade](https://github.com/openwrt/openwrt/blob/main/package/base-files/files/sbin/sysupgrade))
     **[Source]**, so the archive hash changes with each run. Dedup runs over `content_hash`.

`ArchiveReport(ok, error: str | None, members: tuple[MemberInfo, ...], configs: frozenset[str],
extra_paths: tuple[str, ...], archive_sha256, content_hash, uncompressed_size, warnings)`.
`MemberInfo` contains name, type, size and content hash, **never the content**.

Additionally `extract_uci_texts(data, limits) -> dict[str, str]`: only `etc/config/*`, only in memory,
for the snapshot from the archive and the dry run.

---

## 8. Restore per OpenWrt version (Question 8)

### 8.1 What OpenWrt offers

- `sysupgrade -r`/`--restore-backup <file>` unpacked with `tar -C / -xzf` (or
  `platform_restore_backup`), **without** restart and no return path
  ([sysupgrade](https://github.com/openwrt/openwrt/blob/main/package/base-files/files/sbin/sysupgrade))
  **[Source]**.
- LuCI (`flash.js`): Upload to `/tmp/backup.tar.gz` → `tar -tzf` → confirm file list →
  `sysupgrade --restore-backup` → `/sbin/reboot` → wait for return. **No rollback.**
  ([flash.js](https://github.com/openwrt/luci/blob/master/modules/luci-mod-system/htdocs/luci-static/resources/view/system/flash.js))
  **[Source]**.
- UCI level with return path: rpcd `uci apply {rollback: true, timeout}` saves the configs, commits and
  rolls back after expiration if no `confirm` comes from **the same session**
  ([rpcd uci.c](https://github.com/openwrt/rpcd/blob/master/uci.c),
  [LuCI uci.js](https://github.com/openwrt/luci/blob/master/modules/luci-base/htdocs/luci-static/resources/uci.js):
  `confirm` every 250 ms until the deadline, default 10 s) **[Source]**. The rollback state is in RAM
  and is lost upon reboot **[assumption]**. It only covers UCI configs, not files like
  Host keys or `/etc/shadow`.

### 8.2 Version Matrix

| Version | Package management | Firewall | Switch model | Restore way | Note in Dry Run |
|---|---|---|---|---|---|
| 22.03 | opkg | fw4 (nftables) | DSA on many targets, swconfig on older | LuCI or `sysupgrade -r` **[Assumption: Option available]** | EOL; Archive from 21.02 (fw3, swconfig) → `warn` |
| 23.05 | opkg | fw4 | like 22.03 | like 22.03 | EOL Notice |
| 10/24 | opkg | fw4 | DSA | like 22.03 | rpcd-packagelist reads opkg **[assumption]** |
| 12/25 | apk | fw4 | DSA | like 22.03 | Archive from 10/24: Package name hint, conffile detection via apk |

### 8.3 Compatibility Check (`config_restore.check_compatibility`)

- `block`:
  - `board_name` different.
  - Archive uses `switch`/`switch_vlan`, target uses DSA (`device`/`bridge-vlan`), or vice versa.
  - Archive check not `ok`.
  - Checksum differs.
- `warn`:
  - Target release older than archive release (downgrade).
  - Major change (22.03 → 24.10 etc.).
  - Configs for uninstalled packages (inventory).
  - Changes to management IP, VLAN, firewall, dropbear or uhttpd/rpcd (risk of lockout).
- `ok`: otherwise.

### 8.4 Phase 1: no automatic restore

**DECIDED (D15):** Dry Run + Compatibility + Preview (Diff archive UCI against current snapshot,
masked) + verified export + instructions. The dry run does not call the router, but uses it
last snapshot. If it is older than 24 hours, this is there as an indication.

Instructions (text modules per version, translatable):
1. Have console or failsafe ready in case management IP, VLAN or firewall changes.
2. LuCI → System → Backup/Firmware → “Restore backup”, select file, check file list.
3. Or via CLI: Copy file to `/tmp/`, `sysupgrade -r /tmp/<datei>` and then `reboot`.
4. Check in HA after reboot: router accessible, drift against the restored version = empty.
5. Note: The archive also recovers passwords and SSH host keys. An archive of one
   another device assumes its identity.

Automatic restore → **QUESTION Q4**.

---

## 9. Events, Incidents, Sensors, Schedule, Options Flow (Question 9)

### 9.1 Events

- **DECIDED (D4):** Config events **do not** pass through `net_rules`/`AlarmMachine` and are
  **not** written to the NI stores. Reason: `AlarmMachine.correlate` (`net_rules.py:834`) does
  every non-root incident in the window of a root to the child without its own bus event. A drift after
  `system_reboot` (Tier 2, `net_rules.py:4727`) would be so swallowed. Conversely, we are not allowed to
  Suppress external alarms. A new type in `DEFAULT_SETTINGS["thresholds"]` (`net_rules.py:130`)
  would change the rules. Two reviews have already found exactly this error class.
- Connection to the NI is **read only**:
  - `engine.in_maintenance(router)` (`net_engine.py:1369`) marks a drift as
    "during maintenance" (risk unchanged, just note).
  - Phase 2 (optional): RCA reads "Configuration changed at T" as a context via a reading
    query, without affecting the correlation.
- Event types (names and schema determined by enterprise-core, Section 12.4):
  `config_backup_succeeded`, `config_backup_failed`, `config_backup_recovered`,
  `config_drift_detected`, `config_drift_acknowledged`, `config_restore_checked`.
- **Dedup:**
  - Drift over (`router_id`, `drift_id`); `drift_id` = SHA-256 via the sorted change keys
    plus the new `content_hash`. The same drift fires once. If it changes, it's a new one.
  - Error over (`router_id`, `error_class`): once when transitioning to error, then after at the earliest
    24 hours again, once `recovered` for the first success.
  - Achievements only fire for new versions, not for Dedup hits.
- Payload without secrets: router ID, type, area and risk counter, `drift_id`, error class. Never values.

### 9.2 Sensors (per router, group Ia/II, because the `unique_id` needs the router ID)

| Entity | Type | Value |
|---|---|---|
| `sensor.<router>_config_last_backup` | timestamp | Time of the last successful version |
| `sensor.<router>_config_backup_status` | enum | `ok`, `partial`, `failed`, `running`, `disabled` (+ attribute `error_class`) |
| `binary_sensor.<router>_config_drift` | problem | as long as an unconfirmed drift with risk ≥ `medium` is open (attributes: number per risk) |
| `sensor.<router>_config_versions` | measurement, diagnosis | Number of saved versions |

Integration according to the existing pattern: `config_entities.async_setup_sensors(...)` becomes
`sensor.py` or `binary_sensor.py`, as `client_entities`/`net_entities` do today.

### 9.3 Schedule

- `async_track_time_change(hass, cb, hour=H, minute=M, second=0)` daily at the set time
  (Standard 03:30) plus offset per router: `_stagger_offset` principle (`__init__.py:232`) via
  60 minutes so that not all routers start at the same time.
- **DECIDED (D10):** A `asyncio.Semaphore(1)` for the whole integration (in `hass.data`) limited
  to an ongoing backup across the entire fleet. Time limits: `cgi-backup` 60s, SSH 120s,
  Total job 180 s. For `unreachable`/`timeout` a retry after 15 minutes, then error event.
- Weekly/Monthly are **retention classes**, not dedicated jobs.
- Drift snapshot: fingerprint trigger (section 3.3), 300 s debounce, max. 1/h per router.
- Release change in `router_info` (firmware update detected from outside): immediate snapshot and
  Comparison against the last version before. This is the replacement for “Backup before firmware update”
  (see **QUESTION Q5**).
- After a router failure (`router_unreachable` → back), do not back up immediately, but instead
  Wait for the normal schedule (spares the router after startup).

### 9.4 Option Flow Fields (Group II, `config_flow.py:97` `async_step_init`)

| field | Type | Default |
|---|---|---|
| `config_backup_enabled` | bool | **off** (D11) |
| `config_backup_interval` | select `daily`/`weekly`/`off` | `daily` |
| `config_backup_time` | time | `03:30` |
| `config_retention_daily` / `_weekly` / `_monthly` | int 0-60 | 7 / 4 / 6 |
| `config_storage_limit_mb` | int 5-1000 | 50 |
| `config_drift_enabled` | bool | on when backup on |
| `config_fetch_method` | select `auto`/`cgi`/`ssh` | `auto` |

**DECIDED (D11):** opt-in. The function copies all router secrets to HA and needs for non-root
an ACL extension. Nobody should get this automatically through an update. The options flow has
no update listener (conflict with Reauth); the manager settings are loaded when the entry is loaded
read like the other options.

---

## 10. Panel and HTTP routes (Question 10)

### 10.1 Routes (`config_views.py`, Group Ia/II)

Basis: own class `_ConfigView(HomeAssistantView)` with `requires_auth = True`, same
Admin check like `topology_panel.py:233` `_is_admin`, but **(D12) always only for admins**, even if
`topology_panel_all_users` is set. Error responses only state the error class (such as `_failed`
in `_IntelView`). Mounted above `topology_panel.py:454` `_api_views()` (one line, group II).

| Method | path | Purpose | Release required |
|---|---|---|---|
| GET | `/api/openwrt_topology/config/overview` | Status per router | no |
| GET | `/api/openwrt_topology/config/{router_id}/versions` | Version list with metadata | no |
| GET | `/api/openwrt_topology/config/{router_id}/versions/{version_id}` | Metadata, masked snapshot, inventory, archive report (without content) | no |
| GET | `/api/openwrt_topology/config/{router_id}/diff?from=&to=` | textured, masked diff | no |
| GET | `/api/openwrt_topology/config/{router_id}/drift` | open and confirmed drifts | no |
| POST | `/api/openwrt_topology/config/{router_id}/drift/{drift_id}` | `{state: "acknowledged"\|"known", note}` | yes |
| POST | `/api/openwrt_topology/config/{router_id}/backup` | manual backup | yes |
| POST | `/api/openwrt_topology/config/{router_id}/versions/{version_id}/protect` | `{protected: bool}` | yes |
| POST | `/api/openwrt_topology/config/{router_id}/versions/{version_id}/restore-check` | Dry Run | no (read only), but will be audited |
| GET | `/api/openwrt_topology/config/{router_id}/versions/{version_id}/export` | Archive Download (Plain Text Secrets) | yes, see **QUESTION Q9** |

- `router_id` and `version_id` are checked against the register, never used as a path
  (no path traversal via URL).
- “Release required” means: The call goes through the enterprise-core release mechanism. We build
  no additional examination of your own. Auth and Admin stay on route.
- Export: `Content-Type: application/gzip`, `Content-Disposition: attachment`,
  `Cache-Control: no-store`. Checksum recalculated before sending.

### 10.2 Panel Structure (Group II)

- Sidebar: entry “Enterprise” → subtab “Configuration Manager”. Whoever has the “Enterprise” container
  creates, clarifies **QUESTION Q10**.
- Components (new):
  - `ConfigManagerView.tsx`: Router list with status, latest version, open drifts.
  - `ConfigVersionList.tsx`: Versions, protection switches, class daily/weekly/monthly/manual.
  - `ConfigDiffView.tsx`: grouped by area, color by risk, secrets as "changed" without value.
  - `ConfigDriftList.tsx`: Confirm / mark as known.
  - `ConfigRestoreCheck.tsx`: Compatibility, Diff, Instructions, Export button.
- **DECIDED (D14):** own types in `configTypes.ts` and own client `createConfigApi(getHass)` in
  `configApi.ts` according to the pattern `createIntelApi` (Bearer, 401-Refresh). `types.ts` and `api.ts`
  not touched, except for the import into `main.tsx`/Sidebar (Group II).

---

## 11. Module design group I (now buildable)

Rules for all Group I modules:
- `from __future__ import annotations`, `_LOGGER = logging.getLogger(__name__)`, Type Hints.
- No HA imports except in the collector. No assumption about router key or metadata format.
  `router_id: str` and metadata come as parameters.
- Own lean result objects (`@dataclass(frozen=True, slots=True)`). An adapter in group Ia
  maps it to the contract.
- Constants in `config_const.py`, not in `const.py`.

### 11.1 `config_const.py`

`ArchiveLimits` (16 MiB / 64 MiB / 16 MiB / 5000 / Ratio 200), `UCI_CONFIGS` (Section 2.2),
`SECRET_OPTIONS`, `SECRET_OPTION_PATTERNS`, `SECRET_ARCHIVE_PATHS` (Section 14),
`AREA_RULES`, `RISK_RULES`, `FETCH_TIMEOUTS`, `DRIFT_DEBOUNCE_S = 300`, `DRIFT_MIN_INTERVAL_S = 3600`,
`FAILURE_EVENT_COOLDOWN_S = 86400`, `ERROR_CLASSES`.

### 11.2 `config_collector.py`

```python
@dataclass(frozen=True, slots=True)
class FetchAttempt:
    method: Literal["cgi", "ssh"]
    error_class: str | None          # None = Erfolg
    duration_s: float

@dataclass(frozen=True, slots=True)
class ArchiveFetch:
    data: bytes | None               # nie geloggt, nie in repr (field(repr=False))
    method: Literal["cgi", "ssh"] | None
    error_class: str | None
    attempts: tuple[FetchAttempt, ...]

async def collect_archive(api: OpenWrtAPI, *, order: Sequence[str], is_root: bool,
                          skip: Collection[str], limits: ArchiveLimits) -> ArchiveFetch
async def collect_uci(api: OpenWrtAPI, configs: Sequence[str]) -> UciFetch
async def collect_inventory(api: OpenWrtAPI, router_info: Mapping[str, Any]) -> Inventory
def classify_error(err: BaseException) -> str
```

Calls only the new `api.py` methods (architecture rule: HTTP only in `api.py`). No retries
within, the manager decides (Ia).

### 11.3 `config_archive.py`

```python
def validate_archive(data: bytes, limits: ArchiveLimits) -> ArchiveReport
def content_hash(members: Iterable[MemberInfo]) -> str
def verify_checksum(data: bytes, expected_sha256: str) -> bool
def extract_uci_texts(data: bytes, limits: ArchiveLimits) -> dict[str, str]
```

### 11.4 `config_snapshot.py`

```python
def parse_uci_file(text: str) -> dict[str, dict[str, Any]]     # UCI-Dateiformat → ubus-Form
def normalize_uci(config: str, raw: Mapping[str, Any],
                  secret_digest: Callable[[str], str]) -> dict[str, Any]
def build_snapshot(raw_configs: Mapping[str, Mapping[str, Any]],
                   secret_digest: Callable[[str], str]) -> UciSnapshot
def fingerprint_from_coordinator(data: Mapping[str, Any]) -> str

@dataclass(frozen=True, slots=True)
class UciSnapshot:
    configs: Mapping[str, Mapping[str, Any]]   # normalisiert, Secrets schon als Digest
    content_hash: str
    missing: frozenset[str]                    # Configs ohne Leserecht
```

`parse_uci_file` understands `config`, `option`, `list`, single and double quotes,
Backslash continuation and comments. It is for reading only.

### 11.5 `config_mask.py`

```python
def is_secret_option(config: str, section_type: str, option: str) -> bool
def is_secret_path(path: str) -> bool
def secret_digest_factory(key: bytes) -> Callable[[str], str]
def mask_for_output(obj: Any) -> Any            # letzte Schranke vor JSON-Antwort/Log/Event
def redact_text(text: str) -> str               # für Fehlermeldungen und stderr
```

`mask_for_output` replaces every `{"secret": …}` value with `"***"` and also overflows
Key names (Section 14). Twice is better: digest in memory, mask at the output.

### 11.6 `config_diff.py` (Diff and Drift)

```python
class Area(StrEnum): VLAN, INTERFACE, MGMT_IP, FIREWALL, DHCP, DNS, WLAN, ROUTING, SERVICES, SSH, SYSTEM, OTHER
class Risk(StrEnum): CRITICAL, HIGH, MEDIUM, LOW

@dataclass(frozen=True, slots=True)
class Change:
    kind: Literal["added", "removed", "changed", "reordered"]
    config: str; section: str; option: str | None
    area: Area; risk: Risk
    old: Any; new: Any            # schon maskiert (Digest), Klartext nie

def diff_snapshots(old: UciSnapshot, new: UciSnapshot, *, mgmt_host: str | None) -> tuple[Change, ...]
def classify(config: str, section_type: str, option: str | None, *, mgmt_host: str | None) -> tuple[Area, Risk]
def evaluate_drift(baseline: UciSnapshot, current: UciSnapshot, acks: Iterable[DriftAck],
                   *, mgmt_host: str | None) -> DriftReport
def drift_id(changes: Sequence[Change], content_hash: str) -> str
```

Classification (excerpt, complete table in `config_const.RISK_RULES`):

| Area | Detection | Risk |
|---|---|---|
| MGMT_IP | `network.interface` with `ipaddr`/`netmask`/`proto`/`device` which carries the host address used by HA (`mgmt_host` as parameter) | critical |
| VLAN | `network.bridge-vlan`, `network.switch_vlan`, `network.device` (`ports`, `type 8021q`) | critical |
| FIREWALL | each section in `firewall` | critical (zone/forwarding/rule with target `input`), otherwise high |
| SSH | `dropbear.*`, firewall rule with port 22, `uhttpd`/`rpcd` lists and logins | critical |
| Uplink | Interface `wan`/`wan6`/`wwan` or `is_wan_interface` (`api.py:940`) | critical |
| WiFi | `wireless.wifi-iface` `ssid`/`encryption`/`key`/`disabled`, `wifi-device` `channel`/`htmode`/`country` | high (key, encryption), medium (channel) |
| DHCP | `dhcp.dhcp`, `dhcp.host` | medium |
| DNS | `dhcp.dnsmasq` (`server`, `address`), `network.*.dns` | medium |
| ROUTING | `network.route`, `network.rule` | high |
| SERVICES | Configs of services (`sqm`, `ddns`, `upnpd`, `usteer`, `mwan3`, `openvpn`) | low–medium |
| SYSTEM | `system.system` (hostname, timezone, log) | low |
| reordered | pure rearrangement | low |

`DriftAck(drift_id, state: "acknowledged"|"known", by_user, at)` is read only. It is saved
in Ia. `known` means: the same `drift_id` is considered a new base; `acknowledged` means: seen, base
remains old.

### 11.7 `config_retention.py`

```python
@dataclass(frozen=True, slots=True)
class RetentionItem:
    version_id: str; created: datetime; size_bytes: int
    protected: bool; ok: bool; kind: Literal["scheduled", "manual", "drift", "release_change"]

@dataclass(frozen=True, slots=True)
class RetentionPolicy:
    daily: int = 7; weekly: int = 4; monthly: int = 6; max_bytes: int = 50 * 1024 * 1024

def select_for_deletion(items: Sequence[RetentionItem], policy: RetentionPolicy,
                        now: datetime) -> RetentionDecision
```

**DECIDED (D18):** GFS. The association from the latest successful version is retained
of the last `daily` days, `weekly` ISO weeks and `monthly` months, plus all `protected` and the
newest successful ever. If the size limit is then exceeded, the oldest one does not fall
protected, not latest version until it fits. If it still doesn't fit, `over_limit` is reported
and nothing protected was deleted. Days and weeks in the local HA time zone. `now` comes as a parameter
(testable, clock jump-safe).

### 11.8 `config_restore.py`

```python
def check_compatibility(source: Inventory, target: Inventory, archive: ArchiveReport,
                        archive_snapshot: UciSnapshot, current: UciSnapshot) -> Compatibility
def dry_run(archive: ArchiveReport, archive_snapshot: UciSnapshot, current: UciSnapshot,
            source: Inventory, target: Inventory, *, mgmt_host: str | None,
            snapshot_age_s: float) -> RestorePlan
def instructions(target: Inventory, compat: Compatibility) -> tuple[str, ...]   # i18n-Schlüssel
```

`RestorePlan(compatibility, changes, critical_count, instructions, archive_sha256, warnings)`.
No code path in this module is allowed to see `api`. The test checks this (Section 16, Case 15).

### 11.9 Data Flow

```mermaid
flowchart LR
  T["Zeitplan / Fingerprint / manuell (Freigabe)"] --> M["config_manager (Ia)"]
  M -->|"Semaphore(1)"| C["config_collector"] --> A["api.py: config_* (cgi-backup, ssh, uci get, packagelist)"]
  C --> V["config_archive.validate (Executor)"]
  C --> S["config_snapshot.build"] --> K["config_mask (Digest)"]
  V --> M
  S --> D["config_diff.evaluate_drift"] --> M
  M --> R["config_retention.select"] --> P["Provider/Store von enterprise-core (Ia)"]
  M --> E["Events/Audit nach Schema enterprise-core (Ia)"]
  P --> W["config_views (admin) → Panel"]
```

---

## 12. Requirements for enterprise core (Group Ia)

We do not design our own data model. This is the list that the contract contains
`configuration_api_version = 1` must cover for Group Ia to join.

### 12.1 Fields of a version

`router_id`, `version_id` (stable, cannot be guessed from time), `created_at` (UTC),
`last_seen_at` (Dedup hits update only that), `kind` (`scheduled`/`manual`/`drift`/
`release_change`), `status` (`ok`/`partial`/`failed`), `error_class`, `fetch_method`,
`archive_sha256`, `content_hash` (Dedup fingerprint, section 7), `uci_hash`
(`UciSnapshot.content_hash`), `size_bytes` per artifact, `protected` (bool, can only be changed via release),
`release_version`, `board_name`, `storage_ref` per artifact (`archive`, `uci`, `inventory`),
`note` (user text, length limited).

### 12.2 Operations and error classes

- Operations: `put_version(router_id, artifacts, meta) -> version_id` (atomic, dedup via
  `content_hash`/`uci_hash`: Hit → `last_seen_at` instead of new version), `list_versions`,
  `get_version`, `read_artifact(storage_ref) -> bytes` (Executor), `delete_versions(ids)` (only from the
  retention or by release), `set_protected`, `put_drift_ack`/`list_drift_acks`, Startup-`sweep()`
  (Section 5).
- Error classes: at least `unreachable`, `timeout`, `auth`, `permission`, `not_available`,
  `too_large`, `incomplete`, `invalid`, `checksum_mismatch`, `storage_full`, `storage_error`.

### 12.3 Storage properties

0700/0600, atomic, not under `www`, all file I/O in executor, `.partial` pattern with index last,
Orphan sweep at startup, size limits per router and overall, behavior when router is removed
(`removed/`). An **Installation Key** (32 bytes, random, in `.storage`) for the
Secret digests in snapshots (section 3.2 point 6). Encryption according to Q3.

### 12.4 Events and Audit

Event types from Section 9.1 with Dedup key `(router_id, drift_id)` or
`(router_id, error_class)` and cooldown. Payload without values. Audit entry for: manual backup,
Protection on/off, drift confirmed/known, dry run, export (who, when, which version). Own bus event name
**outside** of `EVENT_INCIDENT` so that `net_rules` and `logbook.py` remain unchanged (logbook
Description for the new event comes in Group II).

### 12.5 Release

Writing actions (`backup`, `protect`, `drift ack`, `export`, later `restore`) run through the
central release mechanism. We need from him: synchronous response “approved / rejected /
waiting" and an identifier for the audit.

### 12.6 Capabilities we report

`config.cgi_backup` (HTTP 200 with Gzip-Magic or 403/404), `config.ssh_root`, `config.uci_read`
(per config), `config.packagelist`. We deliver the detection functions (collector), enterprise core
decides when they run. Suggestion: once during setup and after every ACL redistribution, never in the poll.

---

## 13. Group II (only after merging 1.43.0 and Enterprise Core)

Shared files, each additive, separate marked block at the end of the file, where possible:
- `__init__.py`: Start/Stop Manager (Setup best effort in try/except like NI and client stability,
  Unload, Remove).
- `const.py`: only what needs to be HA options key; everything else in `config_const.py`.
- `config_flow.py`: Option fields (Section 9.4), `strings.json`, `translations/*.json`.
- `sensor.py`, `binary_sensor.py`: one call each `config_entities.async_setup_*`.
- `topology_panel.py:454` `_api_views()`: `*config_api_views()`.
- Frontend: sidebar entry, container, new components, `main.tsx`, bundle, `_PANEL_VERSION`.
- `acl_provisioning.py` + `scripts/ha-openwrt-router.json`: ACL v9 (if Q1 = yes; ownership according to Q2).
- `logbook.py`, `diagnostics.py` (counters and status only, never snapshots), `manifest.json` (version),
  `CHANGELOG.md`, `README.md`, `TODO.md`, `docs/config-manager.md`.

---

## 14. Secrets that are masked

### 14.1 UCI options (in Snapshot, Diff, Log, Event, Diagnostics)

Exact names (regardless of the config):
`key`, `key1`, `key2`, `key3`, `key4`, `password`, `passwd`, `psk`, `sae_password`, `auth_secret`,
`acct_secret`, `dae_secret`, `priv_key_pwd`, `private_key`, `preshared_key`, `secret`, `token`,
`api_key`, `apikey`, `auth_key`, `shared_secret`, `pre_shared_key`, `pin`, `pincode`, `wps_pin`,
`r0kh`, `r1kh` (include key), `mesh_psk`, `nas_secret`.

Context dependent:
- `ddns.service`: `password`, `param_enc`, `param_opt`, `update_url` (may contain login details).
- `rpcd.login`: `password` (hash or `$p$` reference).
- `network.interface` with `proto` `pppoe`/`pptp`/`l2tp`/`3g`/`qmi`: `password`, `pincode`.
- `network.wireguard_*`: `private_key`, `preshared_key`.
- `openvpn.*`: `auth_user_pass`, `askpass`, `secret` (path but hidden), `key`.

Pattern as a safety net (hits are masked, misses are harmless):
`(?i)(pass|secret|token|psk|private|credential|_key$|^key\d*$|pin$)`. Exceptions that have no value
The following would be unusable: `ft_psk_generate_local`, `keepalive`, `key_mgmt` and similar in a whitelist.

### 14.2 Files in the archive (never content in the frontend, only path + “existing/changed”)

`etc/shadow`, `etc/passwd` (for safety), `etc/dropbear/dropbear_rsa_host_key`,
`etc/dropbear/dropbear_ed25519_host_key`, `etc/dropbear/dropbear_ecdsa_host_key` (general
`etc/dropbear/*host_key*`), `etc/dropbear/authorized_keys`, `root/.ssh/*`, `etc/uhttpd.key`,
`etc/config/rpcd`, `etc/config/wireless`, `etc/config/network`, `etc/config/ddns`, `etc/wireguard/*`,
`etc/openvpn/*` (`*.key`, `*.pem`, `*.p12`, `*.auth`), `etc/acme/*`, `etc/ssl/private/*`,
`etc/luci-uploads/*`, `etc/ipsec.secrets`, `etc/swanctl/*`, `etc/ppp/chap-secrets`,
`etc/ppp/pap-secrets`, `etc/crontabs/*` (may contain tokens), all files `*.psk`.

### 14.3 Other positions

- The ubus session token in the `cgi-backup` body: never log, never in URL.
- stderr from `sysupgrade` via SSH: through `redact_text`.
- Diagnostics: `DIAGNOSTICS_REDACT_KEYS` (`const.py:254`) remains, Config Manager only delivers there
  Counters, status and error classes.

---

## 15. Costs per router and day

| Post | Views | Bytes (estimate, [assumption]) |
|---|---|---|
| Archive (1× daily, `cgi-backup`) | 1 HTTP POST | 10-60KB |
| UCI snapshot (daily) | 10-14 ubus `uci get` | 20-80KB |
| Inventory (daily) | 1 `rpc-sys packagelist` | 5-20KB |
| Board/Release | 0 (coordinator) | 0 |
| fingerprint | 0 (coordinator) | 0 |
| Drift Snapshots | typically 0–2 × 14, at most 24 × 14 | typically 0-160 KB, maximum ~2 MB |
| **Total typical** | **~15-45** | **~40-300KB** |
| **Total upper limit** | **~360** | **~2MB** |

For comparison: the normal poll does 1440 polls per day with several each at a 60 s interval
Views, well over 10,000 views. The Config Manager is typically less than 0.5%.
On the router: `sysupgrade -b` packs a few hundred KB config files with gzip, running time a few seconds
**[Assumption]**; only runs once a day and never on two routers in parallel.
SSH fallback: one session per backup, the existing connection is reused.
HA disk: maximum 7+4+6 = 17 versions plus protected ones, about 50-150 KB each → less than 3 MB per router;
Dedup lowers that a lot.

---

## 16. Test cases → test files

Group I (immediate):

| # | case | File::Test |
|---|---|---|
| 1 | Successful backup | `tests/test_config_collector.py::test_collect_archive_cgi_success`, `tests/test_config_archive.py::test_validate_sysupgrade_shaped_archive` |
| 2 | Router not reachable | `tests/test_config_collector.py::test_unreachable_stops_chain_with_error_class` |
| 3 | SSH/ubus permissions error | `tests/test_config_collector.py::test_cgi_permission_falls_back_to_ssh_root`, `::test_non_root_without_acl_reports_permission`, `::test_uci_acl_block_uses_ssh_uci_show` |
| 4 | Incomplete backup | `tests/test_config_archive.py::test_truncated_gzip_is_incomplete`, `::test_missing_network_config_is_incomplete`, `tests/test_config_collector.py::test_ssh_nonzero_exit_is_incomplete`, `::test_size_cap_aborts_stream` |
| 5 | Incorrect checksum | `tests/test_config_archive.py::test_verify_checksum_detects_mismatch`, `tests/test_config_restore.py::test_checksum_mismatch_blocks_dry_run` |
| 6 | Identical configs | `tests/test_config_archive.py::test_content_hash_ignores_mtime_owner_and_gzip_header`, `tests/test_config_snapshot.py::test_identical_configs_same_hash_across_sources` |
| 7 | WiFi change | `tests/test_config_diff.py::test_wlan_ssid_change_is_wlan_high`, `::test_wlan_key_change_detected_via_digest_without_plaintext` |
| 8 | VLAN change | `tests/test_config_diff.py::test_bridge_vlan_change_is_critical`, `::test_switch_vlan_change_is_critical` |
| 9 | Firewall change | `tests/test_config_diff.py::test_firewall_zone_input_policy_is_critical`, `::test_reordered_rules_matched_by_name` |
| 10 | Masking | `tests/test_config_mask.py::test_all_secret_options_masked` (parameterized via Section 14.1), `::test_secret_paths_never_expose_content`, `::test_mask_for_output_json_contains_no_plaintext`, `::test_logs_contain_no_secret` (caplog) |
| 11 | Storage | `tests/test_config_retention.py::test_gfs_7_4_6`, `::test_protected_never_deleted`, `::test_newest_ok_always_kept`, `::test_size_limit_evicts_oldest_unprotected`, `::test_over_limit_reported_not_forced` |
| 13 | Restore Dry Run | `tests/test_config_restore.py::test_dry_run_reports_diff_and_instructions`, `::test_stale_snapshot_warning` |
| 14 | Incompatible restore | `tests/test_config_restore.py::test_board_mismatch_blocks`, `::test_swconfig_vs_dsa_blocks`, `::test_downgrade_warns`, `::test_missing_package_warns` |
| 15 | Aborted restore | `tests/test_config_restore.py::test_restore_module_has_no_router_access` (import and call check: no `api`, no write method). Real termination test only with Q4 (Phase 2) |
| 16 | Loss of connection after restore | `tests/test_config_restore.py::test_instructions_cover_lockout_risk` (critical changes → console/failsafe notice). Rollback test only with Q4 (Phase 2, `uci apply` without `confirm`) |
| 17 | Manipulated archives | `tests/test_config_archive.py::test_rejects_malicious` parameterized: `../`, absolute path, symlink to outside, hardlink, device file, FIFO, NUL in name, gzip bomb, too many members, no gzip, tar without `etc/config` |
| 20 | Regressions | `tests/test_config_regressions.py::test_net_rules_thresholds_unchanged` (key set `DEFAULT_SETTINGS["thresholds"]` as in v1.42.0), `::test_root_tiers_unchanged`, `::test_api_additions_only_in_marked_block`; plus full suite including `tests/test_poll_no_ssh.py` and `tests/test_ssh_transport.py` |

Group Ia (according to the contract):

| # | case | File::Test |
|---|---|---|
| 12 | Versioning | `tests/test_config_manager.py::test_new_version_only_on_content_change`, `::test_dedup_updates_last_seen` |
| 18 | Parallel backups of multiple routers | `tests/test_config_manager.py::test_fleet_semaphore_one_backup_at_a_time`, `::test_stagger_per_router` |
| 19 | HA restart during backup | `tests/test_config_manager.py::test_partial_files_swept_on_start`, `::test_index_written_last` |
| 20 | Regressions (continued) | `tests/test_config_regressions.py::test_config_events_bypass_alarm_machine`, `::test_foreign_incident_still_fires_during_drift` (a root incident and a drift at the same time, both bus events coming), `::test_drift_not_suppressed_by_maintenance` |

Group II: `tests/test_config_views.py` (Admin-only despite `topology_panel_all_users`,
401/403, unknown IDs, export headers, no plain text in JSON), `tests/test_config_entities.py`,
`tests/test_config_flow.py` extended, `tests/test_acl_provisioning.py` extended (ACL v9 if Q1).

---

## 17. Work packages

| ID | Group | Content | Files | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|
| G1 | I | Constants, Masking | `config_const.py`, `config_mask.py`, `tests/test_config_mask.py` | – | S | Case 10 green |
| G2 | I | Archive review | `config_archive.py`, `tests/test_config_archive.py` | G1 | M | Cases 1, 4, 5, 6, 17 green |
| G3 | I | UCI parser, normalization, fingerprint | `config_snapshot.py`, `tests/test_config_snapshot.py` | G1 | M | Case 6, cross-match ubus/`uci show`/file same |
| G4 | I | Diff, Drift, Retention, Restore-Dry-Run | `config_diff.py`, `config_retention.py`, `config_restore.py`, Tests | G3 | M | Cases 7-9, 11, 13-16 green |
| G5 | I | `api.py` methods + Collector | `api.py` (marked block), `config_collector.py`, `tests/test_config_collector.py`, `tests/test_config_regressions.py` | G2, G3 | M | cases 1–4, 20 green; `ruff`, full suite |
| G6 | Ia | Manager, Schedule, Semaphore, Adapter to Contract, Store, Events, Audit | `config_manager.py`, tests | Contract v1, G5 | L | Cases 12, 18, 19, 20 (rest) green |
| G7 | II | Views + Entities + Options Flow + Setup Wiring | `config_views.py`, `config_entities.py`, shared files (Section 13) | G6, Merge 1.43.0 + Core | M | Views/Entity/Flow tests green |
| G8 | II | Panel | Frontend (Section 10.2), Bundle | G7 | M | `npm run build`, panel local vs mock router |
| G9 | II | ACL v9 (if Q1), documentation, release | `acl_provisioning.py`, `scripts/ha-openwrt-router.json`, documentation files | G7, Q1, Q2 | S | ACL tests green, documentation complete |

---

## 18. Risks and Compatibility

- **Secrets in HA:** Archive contains router password hashes and host keys. Countermeasures:
  - opt in
  - 0700/0600
  - Export only with approval and audit
  - Double masking
  - Documentation note on HA backups
- **SSH without host key check** (`api.py:3036`): An attacker on the LAN could impersonate a router
  and provide a prepared archive. The archive check prevents damage in HA (nothing will
  unpacked). However, the restore export would pass on the prepared archive. → **QUESTION Q6**.
- **ACL extension:** each redistribution restarts rpcd (`acl_provisioning.py`, `ensure_acl`); short
  ubus calls fail. One version (v9) for everything we need. Coordination with
  enterprise-core (Q2) so that there are not two restarts in a row.
- **Router without LuCI:** no `cgi-backup`. Only SSH as root, otherwise UCI and inventory without archive
  (`partial`).
- **Low memory APs:** `sysupgrade -b` in `/tmp` is omitted in (b) and (c) (stream). The risk is small.
- **HA-Floor 2026.2.0:** `write_utf8_file_atomic`, `async_track_time_change`, `cryptography`/`securetar`
  are available there **[Source]** (HA-Core 2026.2.0 `pyproject.toml`).
- **Multiple config entries for the same router:** The enterprise-core router ID must catch this.
  Otherwise there will be duplicate backups.
- **`unique_id`/Registry:** new entities only with router ID from enterprise core (Ia/II).
- **Migration/Return:** Not relevant in Group I without saved status. When downgrading it stays
  Backup folder lies and is ignored. The ACL v9 remains on the router until `ensure_acl` the old one
  version restores; `ensure_acl` already does that today because it compares the content.

---

## 19. Decisions (DECIDED)

- D1 – poll chain `cgi-backup` → SSH `sysupgrade -b -` (root only); Way (a) ubus exec+read not built – (a) needs more rights, has a secret temp file and 256 KiB limit.
- D2 – Dedup via `content_hash` of archive members without mtime/Owner/Gzip header – `sysupgrade` packs not reproducibly.
- D3 – Drift trigger is a fingerprint from existing Coordinator data, plus daily snapshot; Debounce 300 s, max. 1/h – zero additional calls normally.
- D4 - Config events outside of `AlarmMachine`/`net_rules`, NI read only - correlation would swallow them and we are not allowed to influence external alarms.
- D5 – Secrets in the snapshot only as HMAC digest, additional mask at the output – Drift detects key changes without plain text.
- D6 – Fixed config list instead of `uci configs` – no additional ubus rights required.
- D7 - Anonymous sections as `@type[n]` plus identity keys of known types - stable keys across all three sources.
- D8 – No value conversion during normalization – the stored value is the truth.
- D9 – archive check only in memory with fixed limits, never unpack – excludes traversal and bombs.
- D10 – One semaphore for the entire fleet, offset per router, fixed time limits – protects routers and HA.
- D11 – opt-in, default off – copies secrets and may need an ACL extension.
- D12 – All config routes for admins only, independent of `topology_panel_all_users` – Configuration details are more sensitive than topology.
- D13 – `api.py` methods at end of class in marked block, exceptions at end of file, constants in `config_const.py` – parallel work of two sessions without conflicts.
- D14 – Own `configTypes.ts`/`configApi.ts` – `types.ts` and `api.ts` are currently owned by 1.43.0.
- D15 – Restore Phase 1 only dry run, export, instructions – archive restore has no return path in OpenWrt.
- D16 – Fetch archive in memory with upper limit, write in executor – no I/O in event loop.
- D17 – inventory via `rpc-sys packagelist`, otherwise SSH, otherwise only board (`partial`).
- D18 – Retention GFS association, protected and latest successful never delete, size limit only via unprotected.

## 20. Open questions (QUESTION)

- **Q1** ACL v9 for non-root (`cgi-io: backup`, `uci`-Read-Scope, `rpc-sys: packagelist`)? That gives
  The HA-rpcd user actually has read access to all router secrets.
  Options: Extend ACL (only if backup is activated) / only root or root-SSH / no archive, only
  UCI snapshot. **Recommendation:** Expand ACL, coupled to `config_backup_enabled`.
- **Q2** Who delivers ACL v9 and modifies `acl_provisioning.py`? Options: enterprise-core (together with
  the capability detection, an rpcd restart) / we in group II. **Recommendation:** enterprise-core.
- **Q3** Encryption of backups in HA? Options: none of your own (0700/0600 + HA backup encryption)
  / Fernet with key in `.storage` / User's passphrase. **Recommendation:** no own in phase 1.
- **Q4** Automatic restore? Options: never / Phase 2 only UCI level with `uci apply` + rollback +
  Release / full archive. **Recommendation:** Phase 2 only UCI level with rollback.
- **Q5** “Backup before firmware update” even though there is no firmware path? Options: Release change
  recognize and then compare + service `create_config_backup` for your own automations / own
  Build/omit firmware path. **Recommendation:** Detect release changes + service.
- **Q6** SSH host key for backup route? Options: like today without exam / TOFU pinning only for the
  Leave out the config path/SSH backup completely. **Recommendation:** TOFU pinning only for the config path
  (Change in shared SSH transport → Group II or enterprise-core).
- **Q7** (Pain Point Split) Drift confirmations and the HMAC installation key are loud
  Division in the contract of enterprise-core. Without them, Group I cannot provide visible drift.
  Options: include in the core contract / own small store `openwrt_router.config_manager`.
  **Recommendation:** Core contract.
- **Q8** (Pain point division) Dedup needs `content_hash` and `uci_hash` as metadata fields and
  an atomic operation “Create version or set `last_seen_at`”. Options: Core takes care of this
  Fields and the operation / we keep our own hash index next to the core store.
  **Recommendation:** Core does both.
- **Q9** Export of the plain text archive via the panel? Options: allow (admin + release + audit) /
  no export, just reference to the folder / not at all. **Recommendation:** allow with approval and audit.
- **Q10** Who creates the sidebar container “Enterprise”? Options: enterprise-core / us.
  **Recommendation:** enterprise-core, we add a subtab.

## 21. Assumptions (not proven) and untested

Assumptions to check before each package:
- `/www/cgi-bin/cgi-backup` exists everywhere where LuCI is installed (link to `cgi-io`).
  **Occupied on 2026-11-18** (reading test, four devices: 2× WR3000 25.12.1, FRITZ!Repeater 3000 25.12.6,
  1750E 12/25/2): `/www/cgi-bin/` contains `cgi-backup` everywhere as a link to `/usr/libexec/cgi-io`
  (next to `cgi-download`, `cgi-exec`, `cgi-upload`); `cgi-io` and `luci-base` are installed everywhere.
  Also not documented: Router without LuCI (none checked) and an actual retrieval via `cgi-backup`.
- `cgi-backup` responds with 403 or non-Gzip if permission is missing. Caught via Gzip Magic.
- rpcd `file remove` checks the right `write` (only relevant for the rejected path a).
- The temp file of `sysupgrade -b <datei>` is 0644 (way a only).
- rpcd in 24.10 reads the opkg status for `packagelist`, 25.12 reads the apk database.
  Partially occupied on 2026-11-18: on all four 25.12 devices `apk` is the package manager (`apk list -I`
  delivers the packages, no `opkg` traces). Further not proven: that rpcd `packagelist` from the
  apk database reads (no call made) and the 24.10 behavior (no 24.10 device checked).
  Findings for D17: `rpcd-mod-rpcsys` and the ubus object `rpc-sys` are present on 3 of 4 devices
  (gateway, FRITZ!Repeater 3000, 1750E), both are missing on a WR3000 (ap2). This confirms the fallback
  from D17 (SSH package list, otherwise just board); the decision remains unchanged.
- The rollback state of `uci apply` is lost on reboot.
- `sysupgrade -r` is available in March 22nd.
- Automatic HA backups are encrypted by default.
- Sizes of archive and `uci get` answers and runtime of `sysupgrade -b` (Section 15).
- The ACL group is named `"root"` (`acl_provisioning.py:62`). Like a dedicated non-root login them
  referenced (`list read`), is not checked. Seen on 2026-11-18 (no evidence of group name):
  the root login is available on all four devices with `read '*'` and `write '*'`; a second login with
  own group only exists on one device.
- ACL file of the integration: on 2026-11-18 is under `ha-openwrt-router.json` on all four devices
  `/usr/share/rpcd/acl.d/` (same size everywhere, with the LuCI files next to it). Your content has not been
  issued; Whether it says `cgi-io: backup` (read) is **not proven**. The plan goes from “missing” for the code in `acl_provisioning.py`
  from (Section 1, `Fehlt:`), this has neither been confirmed nor refuted.

Not checked:
- No router, no HA, no network access (default). No live values except those on 2026-11-18
  with read release (see above, four devices). Expressly not checked: a retrieval via
  `cgi-backup`, archive size, runtime of `sysupgrade -b`, `uci get` runtimes.
- The enterprise-core contract does not yet exist. Section 12 is a requirement, not a reconciliation.
- Frontend not built. No tests carried out (pure plan).
- Behavior of `cgi-backup` over HTTPS with self-signed certificate (should be `self._ssl_context`
  cover).
- 1.43.0 changes to shared files (not visible in this worktree).

## 22. Documentation drift (found, not fixed)

- `CLAUDE.md` calls `tests/test_sshpass_security_v1179.py`. The file no longer exists; the exams
  are now in `tests/test_ssh_transport.py` (e.g. `test_password_only_in_connect_kwarg_never_in_command`,
  `test_no_sshpass_left_in_source`).
- `CLAUDE.md` states "448 tests total" and Python 3.12/3.13. In fact: around 2300 test functions,
  CI Matrix 3.13/3.14 (`.github/workflows/tests.yaml:16`).
- The plan template names `scripts/checks.py`. The script doesn't exist in this repo; apply locally
  `ruff check`, `ruff format --check`, `pytest`.

## Validation plan

- **Local (per package):** `ruff check`, `ruff format --check`, `pytest tests/test_config_*.py`, then
  full suite.
- **CI:** tests (3.13/3.14), hateproof, hacs after PR.
- **Hardware (reading, only with release):**
  - Check on a router with and one without LuCI whether `/www/cgi-bin/cgi-backup` is present.
  - Get a backup via `cgi-backup` as root, measure the size.
  - Measure runtime of `uci get` per config.
  - No writing action.
- **Review:** independent, focus on secrets and suppression of external alarms.

## Test protocol

- 2026-11-17 `claude/config-manager-d9fdac@0dc20cd` – Plan created. Local: no tests (only documentation).
  CI: –. Hardware: none (default). Review: open.

---

## 23. Answers to Section 20 (as of 2026-11-17)

All ten questions have been answered, each according to recommendations. The master has Q2, Q5, Q6, Q7, Q8, Q10
decided; Q1, Q3, Q4, Q9 of the user (transmitted by the master).

| Question | Answer |
|---|---|
| Q1 ACL for non-root | ACL is extended, linked to `config_backup_enabled`: the right is only offered if the backup function is switched on. Real routers are only written to after individual approval from the user, nothing is done automatically. |
| Q2 Who builds the ACL | `enterprise-core` delivers the next ACL version and modifies `acl_provisioning.py`. This module does not touch the file. |
| Q3 encryption | No own encryption in phase 1. Sealed folder, 0700/0600, document protection limits. Storage format allows for later encryption. |
| Q4 Automatic Restore | Not in phase 1. Later only at UCI level with `uci apply`, rollback and release. Phase 1: Review, Preview, Validated Export, Documented Manual Restore. |
| Q5 backup before firmware update | Detect release changes and compare them afterwards, plus service `create_config_backup`. No own firmware path. |
| Q6 SSH hostkey | TOFU pinning for config path only; the change to the split SSH transport makes `enterprise-core`. |
| Q7 Drift Acknowledgments, HMAC Keys | In the core contract. No own store. |
| Q8 Dedup | `content_hash`, `uci_hash` and the atomic operation “Create version or set `last_seen_at`” is carried out by the core. |
| Q9 Export of the plain text archive | Allowed: Admin only, explicit confirmation per download via the central release mechanism, audit entry. |
| Q10 Container “Enterprise” | Creates `enterprise-core`; this module mounts a subtab. |

Deviations from G1 compared to Section 11: Area and risk are simple in `config_const`
Strings (`AREA_*`, `RISK_*`); the StrEnums in `config_diff` carry exactly these values.
`lookup_risk_rule(config, section_type, option, *, section_name="")` replaces the pure table;
`config_diff` makes value-dependent upgrades (management IP, firewall input, SSH port, uplink).

Switching to Core (2026-11-18): Retention now uses `core_models.plan_retention`
`RetentionPolicy.gfs`; `config_retention.py` is deleted, the old cases run unchanged as
`tests/test_config_retention_acceptance.py` against the core (all 14 runs and 4000 random cases the same).
The masking remains `config_mask` for the time being: In the acceptance against `core_masking`, plain text secrets remained
left (16 names in the snapshot without digest, `ikey`/`okey`/`form_entry` also in the output, text after a
closed quotes, bytes key with archive path); the case list goes through the master
`enterprise-core`.

Addendum (2026-11-18, against Core v1.44.0): `config_mask.py` is deleted; Snapshot, Diff, Archive and
Providers only use `core_masking`, their own name lists in `config_const` have been removed. The
Gaps that the core still has (16 option names, text after a closed quotation mark,
bytes key with archive path, namedtuple change sets), closes a thin bridge in
`config_const` (`is_config_secret_option`, `config_mask_for_output`, `config_redact_text`) which only on
sets up the core; The old masking tests continue as acceptance against core plus bridge
Snapshot hash is the same with old and new detection in all 2098 test runs. The
Retention decrease intentionally remains unchanged red: The new core rule (manual versions will be
last repressed) also deletes a planned version under the size limit that is next to the latest one
would still have room; the case goes via the master to `enterprise-core`.
