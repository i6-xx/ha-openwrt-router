[English](configuration-manager.en.md) · [Deutsch](configuration-manager.md)

# Configuration Manager

<!-- Nutzerdoku ab 1.45.0. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens;
     Beispiele nutzen 192.0.2.x und neutrale Namen. Jede Aussage ist am Code geprüft
     (config_manager.py, config_provider.py, config_collector.py, config_archive.py,
     config_snapshot.py, config_diff.py, config_restore.py, config_views.py, config_entities.py,
     config_const.py, api.py). Aufbau und Zusagen des Cores: docs/enterprise-core.md;
     Vertrag für Entwickler: docs/dev/configuration-api-v1.md; ACL: docs/dev/acl-tiers.md. -->

## Content

1. [What it does and doesn't do](#1-what-it-does-and-doesnt-do)
2. [The Three Artifacts](#2-the-three-artifacts)
3. [Shutter](#3-trigger)
4. [Versions, Dedup and Retention](#4-versions-dedup-and-retention)
5. [Drift Detection](#5-drift-detection)
6. [Diff View](#6-diff-view)
7. [Enterprise → Configuration Panel](#7-panel-enterprise--configuration)
8. [Sensors and Events](#8-sensors-and-events)
9. [Permissions on the router](#9-permissions-on-the-router)
10. [Backup and Restore (Guide)](#10-backup-and-restore-guide)
11. [Safety instructions and protection limits](#11-safety-instructions-and-protection-limits)
12. [Router and Home Assistant Load](#12-load-for-router-and-home-assistant)
13. [Known Limitations](#13-known-limitations)
14. [Error Classes](#14-error-classes)

## 1. What it does and doesn't do

The Configuration Manager saves the configuration of your OpenWrt routers in Home Assistant,
maintains several versions, shows differences between versions and the current status and
detects changes to the router configuration (“drift”). It is built on the Enterprise Core
(from 1.44.0) on: Storage, storage, releases, audit log and masking come from the core,
not from the manager.

**What it doesn't do in Phase 1 (1.45.0):**

- It never **plays anything back** to a router, neither an archive nor individual UCI values.
  There is no route, no service and no button for it. The panel examines one
  Recovery only and explains the manual steps ([Section 10](#10-backup-and-restore-guide)).
- It never automatically resets Drift. You see the difference and decide.
- It does not have its own update path for the router firmware and does not trigger a firmware update.
- It does not encrypt the stored archives itself ([Section 11](#11-safety-instructions-and-protection-limits)).
- It doesn't send anything to external services.

**Off by default.** As long as the switch is not set, the manager will not call
Router, doesn't put anything on the disk and just shows "switched off" in the panel. The sensors
still exists (status `disabled`). Each acting route of the panel (backup, checking,
Protect, check or confirm drift, restore check, request export, release and
download, ACL offer, SSH pin, run) then responds with `disabled` before the core
does something. Only the overview, router view, saved versions and the comparison remain readable
two saved versions, the latest drift status and open requests; can be rejected
an open request remains.

### Turn on

Settings → Devices & Services → OpenWrt Router → the router → **Configure**. The
Fields are in the options **per router**. The fields appear as soon as the backup provider
is logged in to the core (the integration logs it in itself) or as long as the switch is on.

| Option (key) | Selection | Default | Effect |
|---|---|---|---|
| `config_backup_enabled` | Switch | **off** | Overall switch for this router. Off: no backup, no sample, no comparison, no schedule; saved versions remain. Works immediately, without reloading. |
| `config_backup_schedule` | `daily` / `off` | `daily` | `daily`: one backup per day. `off`: service, panel, release change and drift versions only. Only works when backup is turned on. |
| `config_backup_time` | Time (`HH:MM:SS`, Home Assistant local time) | `03:30:00` | Start time of the daily run. Each router gets a fixed offset of 0 to 59 minutes and 59 seconds. |
| `config_drift_check` | Switch | to | Drift check if the poll data shows a configuration-related change. Only works when backup is turned on. |

The manager rereads the options at every beat; there is no update listener and no
Reload. Current schedule changes therefore apply to the next one at the latest
5 minute intervals.

> **Warning before turning on:** An archive contains **all** router secrets in plain text
> (`/etc/shadow`, WiFi, VPN and TLS keys, SSH host keys). Read
> [Section 9](#9-permissions-on-the-router) and [Section 11](#11-safety-instructions-and-protection-limits),
> before you turn it on.

## 2. The three artifacts

A version consists of up to three files:

| Artifact | Content | For what |
|---|---|---|
| `archive` | The archive as supplied by the router (`sysupgrade -b` format, `tar.gz`), unchanged. Contains secrets in plain text. | Manual recovery ([Section 10](#10-backup-and-restore-guide)). |
| `uci` | Normalized UCI snapshot (JSON) of the 14 configs `network`, `wireless`, `firewall`, `dhcp`, `system`, `dropbear`, `uhttpd`, `rpcd`, `ddns`, `sqm`, `usteer`, `mwan3`, `upnpd`, `openvpn`. Secret values ​​are only included as salted HMAC test values, not in plain text. | Compare, diff, drift. |
| `inventory` | Package and system inventory (JSON): board, model, OpenWrt release, kernel, package manager, installed packages, archive file list. | Check before a restore, display. |

The manager gets the archive in the first way that works:

1. **LuCI backup endpoint** `cgi-backup` (package `cgi-io`) over the same host and same
   Protocol like the ubus connection, **only for HTTPS**. He needs the rpcd right
   `cgi-io: backup` (read). For an HTTP entry, the manager doesn't even ask about this path
   first (capability `config.cgi_backup` “not available”, reason `insecure_transport`).
2. **SSH as root**, fixed command `/sbin/sysupgrade --create-backup -`. The SSH user
   the integration must be `root`; with another user the path is rejected without
   to connect.

If a path reports “not available” or “no rights” (`not_available`, `permission`), it works
it to the next; Router not reachable or timeout ends the attempt immediately,
also an archive that is too large (`too_large`). A login error, an aborted transfer or
An invalid archive on the first path, however, leads to the second path.

**Routers without an archive path** (neither `cgi-io` nor root-SSH) only get the snapshot: The
Version then has the type `uci_snapshot` and is considered complete (status `ok`), but contains
**not** archive. The panel shows “UCI Snapshot Only”; a restore via LuCI or
`sysupgrade -r` is therefore not possible. This only applies to HTTPS entries: An **HTTP entry**
requests the archive for every backup without a fixed type; without root SSH the backup fails
(Status `failed`, Reason `insecure_transport`) instead of just backing up the snapshot.

If the archive path delivers a real error (e.g. timeout), but the snapshot succeeds, version `partial` is with the
Error class of the archive and does not count as a reference basis.

**The first backup clears the archive path.** The check never retrieves an archive (that would be on
the router `sysupgrade`). Whether SSH as root delivers an archive remains to be seen
at the first backup; likewise the cgi way if rpcd doesn't give a clear answer or the package list
is unreadable. If a path remains “unchecked” (`not_probed`), a run without a fixed type is required
also with HTTPS the archive. If it doesn't work, the UCI snapshot: `uci_snapshot` remains
Status `ok` if each path reports “not present” or “no rights”, otherwise `partial`.
If a run requests the archive and doesn't receive one, there is a reason for each attempt
Version: `archive_unavailable:<Weg>.<Fehlerklasse>`, for example `archive_unavailable:cgi.permission`
or `archive_unavailable:ssh.auth`; for an HTTP entry additionally
`archive_unavailable:cgi.insecure_transport`. If the archive as a whole runs out of time,
before the chain responds, each path in the chain gets `<Weg>.timeout`.

**SSH port closed.** For a root entry via HTTPS without `cgi-io`, this is SSH port 22 from Home
Assistant is not available, every run `partial` ends with `unreachable` or `timeout`,
until the next test runs. The panel then names the SSH path (which the router itself has
answered) and the next step: enable SSH for Home Assistant or `cgi-io`
install.

The manager first reads the snapshot via ubus (`uci get`); the rpcd ACL denies this,
it reads with `uci show` via SSH. However, if ubus reports “not found”, that is final: The
Config is missing on the router, an SSH attempt does not take place.

**Missing optional configs** (for example `sqm`, `mwan3`, `upnpd`, `openvpn`, `ddns`,
`usteer`, if the package is not installed, on an access point without radio or without
own services (also `wireless`, `firewall` and `dhcp`) are considered “not available”, not as
Read error: You neither make a version `partial` nor create a version `uci_failed`. That applies
since 1.46.1 even if the SSH route is blocked due to a host key that has not yet been confirmed
is. **`network` and `system`** are available on every OpenWrt router; if they are missing, the run is over
`partial` (error class `incomplete`). Real read errors (rpcd refuses the config,
aborted answer) errors remain; an unclear result never becomes “ok”.

**Whether the cgi route works** shows the ability `config.cgi_backup`: “available” only with that
rpcd right `cgi-io: backup` and `cgi-io` in the package list, "not available" without the right
or if the readable package list does not contain `cgi-io`. The law is there, but the package list is
unreadable, it remains “not yet checked” until a real cgi archive run occupies it (archive
received: available; rejected: its reason; visible from the next test, i.e. after
Integration, firmware change, switching on the option or ACL redistribution). An archive about
SSH does not use the cgi path. Regardless of the display, in this case the run asks that
Archive (see above), even after a noted rejection: If `cgi-io` is subsequently installed,
the next run takes the archive without restarting the HA. rpcd confirms this when checked
Right, a noted rights rejection no longer applies.

**Run without archive attempt.** If a run does not request an archive, the version contains one for each path
Reason: `archive_not_attempted:cgi.<Ursache>` and `archive_not_attempted:ssh.<Ursache>`
(for example `cgi.not_probed`, `ssh.pin_pending`), or `archive_not_attempted:requested`,
if only a UCI snapshot was required. The reason for host key pinning
(`ssh_host_key:pin_pending`, `mismatch`, …) show answers and panel as fixed code; the
Fingerprint itself is never in the warnings.

## 3. Trigger

There is **one** clock rate for all routers, every 5 minutes. It only calculates in memory and
won't call a router unless something is due. Runs go through one one at a time
Queue: **Concurrency 1** for the entire fleet, regardless of the number of routers.
One run hitting another does not count as a mistake, but will on the next one
Cycle tried again.

| trigger | Condition | Version |
|---|---|---|
| **Daily** | Option on, schedule `daily`, time plus router offset reached, no scheduled run today | Reason `scheduled`, Archive + Snapshot + Inventory |
| **Retest** | The daily run failed with a repeatable error (router not reachable, timeout) | once after 15 minutes |
| **Release/Firmware Change** | The firmware version on the router record differs from the latest usable version; 300 s after the first observation | Reason `release_change`, once per router and version |
| **Drift** | The poll data changes close to the configuration ([Section 5](#5-drift-detection)) | first a drift test; for new, unconfirmed drift a version of type `uci_snapshot`, reason `drift` |
| **Manual** | Back Up Now Panel or Service | Reason `manual`, always a new version |

**Daily run and staggering.** The offset is fixed for each router (derived from the router ID,
0 to 3599 seconds) and does not change with the time. Does Home Assistant miss the
time (off, restart), the run will be rescheduled on the same day. The manager remembers that
Tag from the saved versions; So a restart doesn't lead to a second one
Daily run if one was already running today.

**Release change.** The firmware version of the router (from the core register) is compared.
with the OpenWrt version of the latest usable version. If one of the two pieces of information is missing,
nothing happens. The archive after the change shows the status **after** the update; one
Backup **before** the update must be created beforehand (see below).

### Manual: Service `openwrt_router.create_config_backup`

| field | duty | Description |
|---|---|---|
| `device_id` | yes | One or more OpenWrt router devices in this integration (device selection). |
| `note` | no | Description, maximum 200 characters, no control characters. Never enter passwords. |

The routers run one after the other. Each router comes with `response_variable`
`{"router_id", "backup_id", "created", "status", "error_class"}` back (`created` is
here always `true`, because a manual backup always creates a new version). If only some of the routers fail, the error is in the result;
If all of them fail, the call ends with an error. The service needs an admin user
or an automation; Non-admins will be rejected. If the option is off on the router, it will
canceled every run.

```yaml
actions:
  - action: openwrt_router.create_config_backup
    data:
      device_id: 0123456789abcdef0123456789abcdef   # Router-Gerät
      note: "Vor dem VLAN-Umbau"
    response_variable: result
  - action: persistent_notification.create
    data:
      title: "Router-Backup"
      message: >-
        Erstellt: {{ result.results[0].created }},
        Status: {{ result.results[0].status }}
```

### “Before a firmware update”

The integration has **no own update path**: it does not start a firmware update and can
Therefore, do not secure yourself “beforehand”. Recommended: Call the service as a step before
Update on, in a script or by hand, and check the version in the sensors
is there before you update.

```yaml
script:
  router_update_vorbereiten:
    sequence:
      - action: openwrt_router.create_config_backup
        data:
          device_id: 0123456789abcdef0123456789abcdef
          note: "Vor Firmware-Update"
        response_variable: result
      - condition: template
        value_template: "{{ result.results[0].status == 'ok' }}"
      # erst hier das Update über Ihren üblichen Weg (LuCI, attended sysupgrade, …)
```

In addition, the manager saves 300 seconds after a detected release change (as of
the update).

## 4. Versions, Dedup and Retention

**Metadata per version:** Time (`created_at`) and last same finding
(`last_seen_at`), Reason (`manual`, `scheduled`, `release_change`, `drift`), Type
(`full_archive`, `uci_snapshot`, `partial`), status (`ok`, `partial`, `failed`), whether protected,
who created them (user, automation, module, system; user IDs never go in raw
Answers), OpenWrt version, test state (`unverified`, `valid`, `invalid`, `corrupt`,
`missing`), warnings, description and each artifact type, size and SHA-256.

**Dedup.** Scheduled and Drift versions are not resaved if they are only the last
repeat; then only `last_seen_at` is moved (`created: false`). Manual versions
Always create a new one so that no description is lost. Why not just that one?
Archive checksum? Two `sysupgrade -b` runs over the same files do not have to be the same
Bytes result (time stamp and header in the tar), so the checksum of the file would almost always be
differ. That's why the provider compares a **content hash** across file names, types,
Rights and contents of the archive members (without times, owners and order); without archive
the hash of the UCI snapshot. **Additionally** since 1.44.0 the core requires that for every type
the stored files are **byte-equal** (SHA-256 of the core). Same content hash at
Different bytes create a new version (the core counts this as `dedup_refused_sha256`).
Whether real routers deliver archives equal to bytes has not been measured; if not, it will grow
Save one archive each day until retention thins out.

**Retention (Core, GFS):** the latest usable version of **7 days, 4
weeks and 6 months**. Retention runs after each new version is saved. There is
no fields for this per router; the values ​​apply to the entire installation.

- **Protected versions** and the latest usable version are never removed. Protect
  and canceling is possible in the panel (“Protect” button).
- **Manual versions** and `pre_*` versions are never affected by GFS thinning.
- **Size limit (core):** 50 MiB per router and 250 MiB total (default values). An archive
  Compressed over 16 MiB is not even accepted (`too_large`). If the limit is reached,
  retention runs once and retention repeats once; that's not enough,
  it fails with `storage_full`. An event `configuration.storage_limit_exceeded` reports it.
  **Known limitation in Core:** If the version limit has to be removed, it clears manual ones
  Versions only after everyone else is gone. A good planned version can thereby
  fall sooner than necessary, although removing a single manual version is enough
  would have. The case is recorded as an expected failure
  (`tests/test_config_retention_acceptance.py`, `xfail` strict); it depends on the core.

There is no deletion in the panel (see [Section 13](#13-known-limitations)). Becomes a
Router entry removed from Home Assistant, the core moves its versions later
`removed/<router_id>/` and logs it.

## 5. Drift detection

Drift means: The configuration on the router differs from the reference version. The manager
compare the **current UCI status** (14 configs, read live from the router) with the
Base version, by default the latest usable version, or the version that you
most recently marked as “known”.

**When is checked.**

- **Automatic** (Option `config_drift_check`): The manager compares one after each poll
  Fingerprint from configuration-related poll data, without additional router calls: board and
  Release, host name, WAN interface and protocol, UCI section for each radio interface, SSID,
  Band, active flag and mode, interface name with IPv4 address and prefix (not for uplinks),
  VLAN mapping of ports, DHCP pools and the active status of services. counter, uptime,
  Clients, signal, channel and link status do not count. If the fingerprint changes, it waits
  Manager **5 minutes (debounce)** and then checks, **at most once per hour** (i.e
  a maximum of 24 tests per router per day). The first value after start is just reference and
  doesn't trigger anything. If there is no reference version yet, it waits for the daily run.
- **Manual:** “Check drift now” in the panel, without hour limit.

> **Limit:** Changes that the fingerprint does not reflect (for example a
> Firewall rule or a Dropbear port) does not trigger the automatic check. You
> appear during manual checking or in comparison with the current status.

**New Drift → new version.** Is the drift new (`drift_id` not seen yet) and not
confirmed, the manager creates a version of type `uci_snapshot`, reason `drift`: **maximum
4 per router and day**, counted per attempt.

**Areas.** Each change gets an area: `vlan`, `interface`, `mgmt_ip`, `firewall`,
`dhcp`, `dns`, `wlan`, `routing`, `services`, `ssh`, `system`, `other` (not classified).

**Risk Levels:** `critical`, `high`, `medium`, `low`. A pure re-sorting is considered `low`.
**Considers critical:**

- the **Management IP**: address, netmask, protocol, device and gateway options of the
  Interfaces through which Home Assistant reaches the router;
- **VLAN** (`bridge-vlan`, switch sections, `ports`/`type`/`vid` on devices);
- **Firewall**: `defaults`, zone options `input`/`network`/`device`/`subnet`, each
  Inbound rule without `dest`, any rule and forwarding on port 22 or 80/443;
- **SSH access and web management**: any change in `dropbear`, `uhttpd` and `rpcd`;
- **Uplinks** (`wan`, `wan6`, `wwan` and the detected WAN interface);
- adding or removing entire zones, bridge VLANs, devices and interfaces.

If the management interface is not known for sure (host is a name or assigned via DHCP),
**every address change** on non-uplink interfaces is considered critical.

**Confirm or mark as known.**

- **Confirm** (`acknowledged`): “seen”. The reference version remains; the drift does not apply
  more than open.
- **Mark as known** (`known`): The current status becomes the new reference basis. For that
  The core first records a version of the current status (another reading pass).
  A note (maximum 200 characters) is possible.

The manager **never resets automatically**; You have to change the router yourself.

**“Not comparable” is its own state.** Could only create a config on one page
can be read, or secret values cannot be compared (different installation key),
The findings are not comparable, never as “everything is fine”. A drift with not
comparable proportions is counted as `unknown_count` and can be confirmed, but not
accept as known. If the installation key is missing, a repair message appears
(Details in core).

## 6. Diff view

The comparison shows each change area, config, section, option and an operation:

- **added**, **removed** or **changed**;
- grouped by area, colored by risk, critical areas first and expanded;
- **Secret values are never in plain text**: For passwords, keys and the like, just say
  “Secret value changed (contents not displayed)”. The masking happens on the
  Server (core and addition to the manager), not in the browser. The detection is slowing down
  option names; an unusually named secret may miss them.

Comparing **two versions of the same router** or one version with the **current one
Status** (“Current status (router)”). The latter reads the configuration once from the router
(14 views) and needs backup turned on. A list that is too long is considered truncated
marked as incomplete a comparison with missing configs.

## 7. Panel “Enterprise → Configuration”

The entry appears in the sidebar under **Enterprise**, subtab **Configuration**,
Title “Configuration Manager”, and **for administrators only**. All routes behind it
Non-admins always reply with 403, even if the topology panel is open to all users
is open. The panel is German.

**Overview.** One line per router: backup status, last backup, versions, drift
(with number of critical changes), OpenWrt version and risk. At the top the number is more open
Releases. If a backup is running, the view asks every 5 seconds, maximum 5 minutes.

**Router detail.** Metrics (last backup, versions, OpenWrt, schedule, next run,
Archive path: full archive, UCI snapshot only, none), then the sections. There aren't any yet
usable version, but an incomplete run, is listed under “Last backup”
“last attempt: incomplete, <Zeit>”. If “Incomplete”, a note states the type of error,
the reasons for the latest version in plain text (including any failed archive route, such as “Archive via
SSH failed: Login failed”) and the next step (for example
“Confirm SSH Host Key”; for an untested path, “Secure now” because this run is that
archive requests).

- **Backup now**: Description (maximum 200 characters) and “Back up now”.
- **Access**: Capabilities, confirm or reset SSH host key, offer for the
  Router right (only visible if something is necessary, [Section 9](#9-permissions-on-the-router)).
  “The router lacks read rights for the backup” is only stated if they are really missing (backup
  failed because of the law, UCI not readable or no archive path anymore); the archive runs, for example
  SSH as root, the offer is described as optional.
- **Drift**: Status, counter (critical, not classifiable), “Check drift now”,
  “See Differences”, “Confirm”, “Mark as Known”.
- **Open releases**: continue exports that have been started.
- **Versions**: Timeline of the last 30 days, table with time, type/reason, size,
  Checksum of the stored content (archive, otherwise UCI snapshot, otherwise “–”; never that of the
  inventory; shortened, full value when displayed), test condition, description and the
  Actions **Check** (bytes against checksum and structure), **Protect**, **Export**,
  **Check Recovery**, **Compare**.
- **Comparison**: [Section 6](#6-diff-view).

**States** (every view shows them): Loading; no admin (403); Integration not loaded
or Core off (410/503) with “Try again”; external backup module at the core (read only);
Option off (note the router options); missing rights or not yet checked
(reference to “access”); SSH pin pending or mismatched (red warning if mismatched);
no versions (“Save now” button); backup running; Error with error type and “Again
try”; Drift open or confirmed; Release has expired (“Reapply”).

## 8. Sensors and events

Per router, on the router device, even with backup turned off. `unique_id` is
`<Router-ID>_<Schlüssel>`. The entities only read the integration's memory and never call
a router.

| Key (`translation_key`) | Type | Value |
|---|---|---|
| `config_last_backup` | Sensor, timestamp | Time of the latest usable version |
| `config_backup_status` | sensor, enumeration | `ok`, `partial`, `failed`, `running`, `disabled`, `never`; Attributes `error_class`, `error_reason` (reason at `failed`, e.g. `insecure_transport`; empty after a HA restart), `last_attempt_at`, `next_run_at` |
| `config_versions` | Sensor, counter, category “Diagnostics” | Number of saved versions |
| `config_drift` | Binary sensor, problem | on with open, unconfirmed drift; unknown, never tested; Attributes `drift_id`, `critical_count`, `unknown_count`, `comparison`, `checked_at` |

The names are “Last configuration backup”, “Configuration backup status”, “Configuration
versions” and “Configuration drift” (German equivalent). Status values: `failed` means that
last attempt failed after the last success (even after a HA restart, from which
audit of the core); If the router does not have backup rights, a planned run also shows this
`failed` with `error_class` `permission` or `not_available` instead of silent `ok`; `partial` means the latest version is incomplete
(for example only the snapshot after an archive error); `never` is not yet a version; `disabled` Backup off.

**Events.** The manager sends its own event: `config_manager.backup_blocked`
(no more than once per router and day, `data.error_class` `permission` or `not_available`),
if a planned run fails due to a lack of backup rights. He listens to events
of the core (bus event `openwrt_router_core_event`, type in the field `type`) with the prefix
`configuration.`, `router.adopted` and `security.config_option_changed` to sensors
to keep current. The core types it triggers or reads:

| Type | When |
|---|---|
| `configuration.backup_created` | only with **new** version |
| `configuration.backup_failed` | Errors, only counted for 24 hours per error class |
| `configuration.backup_recovered` | first success after mistakes |
| `configuration.backup_validated` | Checking a version |
| `configuration.backup_protection_changed` | Protect / Cancel |
| `configuration.backup_exported` | an export was redeemed |
| `configuration.retention_applied` | Retention has removed versions |
| `configuration.drift_detected` | new drift |
| `configuration.drift_acknowledged` | Drift confirmed or marked as known |
| `configuration.change_critical` | Drift with critical change |
| `configuration.change_unknown` | Drift with unclassifiable change |
| `configuration.drift_incomplete` | Exam couldn't compare everything |
| `configuration.restore_checked` | Recovery Exam |
| `configuration.integrity_failed` | saved file corrupted or missing |
| `configuration.storage_swept`, `…storage_limit_exceeded`, `…router_archived` | filing |

Events only carry IDs, counters and fingerprints. Example: Critical notification
Drift.

```yaml
triggers:
  - trigger: event
    event_type: openwrt_router_core_event
    event_data:
      type: configuration.change_critical
actions:
  - action: notify.notify
    data:
      message: "Kritische Konfigurationsänderung an einem OpenWrt-Router."
```

## 9. Permissions on the router

The default ACL of the integration (v8) **does not** include the rights for the archive. The backup
needs the ACL level `config_backup_read` with these rpcd rights (all **read only**):

- `cgi-io: backup` (the archive about `cgi-backup`);
- `uci`: the 14 configs from [Section 2](#2-the-three-artifacts);
- `rpc-sys: packagelist` (package list).

> **This right gives Home Assistant read access to ALL router secrets**:
> Password hashes of all logins (including root), SSH host keys, VPN and TLS keys, WLAN,
> VPN and DDNS passwords. Anyone who can use Home Assistant's rpcd login can read it.

**Only on offer, never automatically.** The level is only offered if `config_backup_enabled`
is on on the router. It will only be sent to the router after an explicit individual release
written. **Not for HTTP entries:** `cgi-io: backup` is of no use there and belongs to it
a session whose token runs unencrypted. The panel then does not offer the level;
Offer and execution are rejected (`capability_unavailable`, reason `insecure_transport`),
also for a release that was still granted under HTTPS. The process in the panel, “Access” section:

1. Apply for an offer. The panel shows new and lost rights as well as the risks.
2. Check the box (“understood”) and release. An admin is allowed to release his own application;
   The release is valid for 15 minutes and is tied to the router and content.
3. Execute. The core saves the old ACL file, writes the new one, starts rpcd once
   new, checks the capabilities again and writes the command and return path (`rollback_command`) into the
   Security log. An ACL distributed in this way is retained during HA restarts.

Writing via SSH only works via the core's pinned path ([Section 11](#11-safety-instructions-and-protection-limits)).

**What happens without the law.**

| case | Result |
|---|---|
| Right `cgi-io: backup` is missing, SSH user is `root` | Archive via SSH |
| Right missing, no root SSH | only UCI snapshot (if `uci` is readable) |
| nothing readable | Error class `permission` |
| `cgi-io` not installed | like “right is missing”, error class `not_available` |
| Entry uses HTTP, SSH user is `root` (pinned) | Archive via SSH |
| Entry uses HTTP, no root SSH | Archive backup rejected: status `failed`, error class `not_available`, reason `insecure_transport` |

**Packets.** For the cgi route you need **`cgi-io`** and **LuCI** (the
`cgi-backup` link creates LuCI). The package list reads `rpc-sys packagelist`
(`rpcd-mod-rpcsys`); **`rpc-sys` is missing on some devices**. Then the manager reads the list
via SSH: `apk list -I` for OpenWrt 25.12 and newer, `opkg list-installed` for older ones. Without
The package list is the inventory `partial`, the backup itself still works.

## 10. Backup and Restore (Guide)

> **In Phase 1, the integration does NOT perform a restore.** Do everything below
> even on the router. **Any recovery is not automatically reversible**: This
> Importing overwrites the configuration, including passwords, SSH and TLS keys;
> `sysupgrade -r` has no return path. Make a current backup beforehand.

### Export (Admin only)

Downloading an archive is a critical action with sharing because it contains all the secrets
contains. In the panel for the “Export” version:

1. **Application**: Select artifact (archive, UCI snapshot or inventory).
2. **Confirmation**: Check mark “I understand that the file contains all passwords and keys
   in plain text”, then release it.
3. **Download**: **exactly one** download per release. A second redemption fails.

The release is valid for 15 minutes and is lost when the HA is restarted (then reapply).
Every export is in the audit log (`configuration.backup_exported`). The file is called
`<Router-ID>-<Versions-ID>-archive.tar.gz`. Before delivery, the server calculates the
SHA-256 new; if it deviates, no byte is sent out (`backup_integrity_failed`).

### Check checksum

The SHA-256 is in the version list (full value when displayed) and in the response header
`X-Checksum-SHA256` of the download. Check the file before importing:

```sh
sha256sum rtr_xxxxxxxx-bkp_xxxxxxxx-archive.tar.gz
```

The value must match. The checksum only shows that the file has been saved since
is unchanged; it says nothing about whether the router was trustworthy when backed up.

### Restore check in the panel

“Check recovery” (only for versions with archive) checks the version against the router,
where it comes from and reads the current configuration and inventory from the router
(about 15 views). The result:

- **Blocking** (cancel restore): archive invalid, checksum incorrect, other
  Board, different switch model (swconfig instead of DSA or vice versa).
- **Warnings**: Board or release unknown, older release (downgrade), changing the
  Major version, firewall change fw3 → fw4, different package manager (opkg/apk), missing packages,
  unknown package list, incomplete inventory, **lockout risk** (changes to
  Management IP, VLAN, Firewall or SSH/uhttpd/rpcd), password, SSH and TLS files in
  Archive (the login can change), not comparable configs.
- **Preview**: the differences “current status → archive” (masked), affected areas,
  whether a restart is necessary and whether the connection can be lost.

### Manual recovery, step by step

1. View restore check. If “Not compatible” **cancel**.
2. Create and export a **current backup** of the current status.
3. Changes the check access, management IP or firewall input: **Console or
   Have failsafe mode ready** (below).
4. Install missing packages on the router beforehand (`apk add …` for OpenWrt 25.12,
   `opkg install …` for older ones; Package names may vary).
5. Export archive, check checksum.
6. Play in, **one** of the options:
   - **LuCI:** System → Backup/Update (Backup / Flash Firmware) → Backup
     restore (Restore backup), upload archive. On English interface:
     System → Backup/Flash Firmware.
   - **Command line:** Copy archive to the router via `scp`, then
     `sysupgrade -r /tmp/backup.tar.gz` and then `reboot`.
7. The router restarts. WiFi and network fail briefly.

### Checklist afterwards

- The router responds (ping, LuCI login).
- Management IP and access (SSH, LuCI) are as expected; Password and key can be different
  changed because the archive overwrites them.
- Interfaces and uplink: WAN connected, Internet accessible.
- Services: WiFi transmits, clients connect, DHCP and DNS work.
- VLANs and firewall zones behave as before.
- Home Assistant integration is reconnected.
- **Configuration is as expected:** in the “Check Drift Now” panel. The router must
  match the recorded version (without differences or just the ones you expect). A
  Host key change after recovery is possible (reconfirm SSH pin).

### When you're locked out

The router can no longer be reached via the network:

1. **Failsafe mode:** Restart the router and press the reset button (or the one for the.) when starting
   Press the button documented on the device until the LED flashes quickly. The router comes with it
   Default address and no password high; connect a computer directly via cable.
   Then correct `mount_root` and the configuration under `/etc/config/` manually.
2. **Serial Console:** If you have one, it is the safest way: Error in `/etc/config/`
   fix it or control the failsafe mode from there.
3. **Factory reset as a last resort:** in failsafe mode `firstboot` and `reboot`. That deletes
   the entire configuration; then import the archive again or set it up again.

The exact key, default address and behavior are device specific; the
OpenWrt page on failsafe and factory reset and the device page are relevant. This is here
a reminder, not a guide for your device.

## 11. Safety instructions and protection limits

- **Archives contain secrets in plain text**: WiFi passwords, keys, password hashes.
- **No own encryption in phase 1.** The protection consists of file rights, the
  Sealed folders and encryption of your HA backups.
- **File:** `<HA-Konfigurationsordner>/openwrt_router/config_backups/<Router-ID>/`, folder
  with mode `0700`, files with `0600` (where the file system knows Unix rights), atomic
  written. **Not** under `www`; the folder is never delivered over HTTP.
- **Anyone who has access to the HA file system or HA backups can read the archives.**
  Home Assistant backups typically include the configuration folder with: **encrypt
  Make HA backups** and treat them like a password.
- **Admins only.** All manager routes require login and admin rights (403 otherwise),
  Answers carry `Cache-Control: no-store`. User IDs only leave the integration as
  Pseudonym.
- **Masking on the server**, never in the browser: responses, logs, events and diagnostics
  show no secret values.
- **Nothing goes to external services.** The manager only talks to your routers.
- **Archive check without unpacking.** An archive is never unpacked onto the disk. It will be in
  Memory checked: relative paths without `..`, NUL, control characters and backslashes; just
  regular files, directories and symlinks; Symlinks only within the archive or on
  Router runtime paths (`/etc/`, `/usr/`, `/lib/`, `/tmp/`, `/var/`, `/proc/mounts`),
  no member below a symlink; Sizes: maximum 16 MiB compressed, 64 MiB
  unpacked, 16 MiB per file, 5000 members, ratio maximum 200:1 (from 1 MiB unpacked),
  Names maximum 255 characters. There must be `network` and `system` in it, otherwise
  `incomplete`.
- **SSH host key pinning:** Any SSH access from the manager (archive via `sysupgrade`,
  `uci show` and package list) runs over the pinned path of the core, as does writing the
  ACL. There is no longer an unchecked SSH path of the manager.
  - **First contact:** The core only reads the host key (without login) and stores it as
    *pending* from. The run aborts with error class `denied` (reason
    `ssh_pin_pending`); The router does not receive a password. An admin confirms the key
    Panel under “Access” (release, then execute); only then does the manager read via SSH.
  - **Different key:** is always rejected (`denied`, reason `ssh_mismatch`), the core
    logs this. A key change (e.g. after a restore or a
    Reset) is only carried out by explicitly resetting in the panel.
  - **Without core pin memory** there is no SSH way (`denied`, reason
    `ssh_pin_unavailable`); then only the cgi route remains.
  - After the first rejection, a run will not attempt further SSH connections. `denied`
    does not count as “path missing”: the manager therefore does not quietly move on to another
    SSH way.
  - Still prefer the cgi way with **HTTPS**: The SSH fallback of the poll (not the
    Manager) still does not check the host key.
- **HTTP entries don't fetch archive via `cgi-backup`.** Archive and session token went
  otherwise unencrypted through the network; the manager switches to the pinned SSH route and refuses
  the archive backup without it (reason `insecure_transport` in sensor and overview). The
  UCI snapshots and the package list, on the other hand, run over the same ubus channel as the rest
  Poll, also unencrypted with HTTP. **HTTPS is recommended.**
- **Masking by field name:** Secret values are attached to their field or option name
  detected (e.g. `key`, `password`). Whoever enters a secret literally also as an SSID, hostname or
  If the description is used, it will still appear there in plain text.
- **Installation key:** The HMAC check values of the secret values in the snapshot are hanging on
  Key `.storage/openwrt_router.installation_key`. If it is lost, secret values can be lost
  Do not compare old and new versions (repair note, new version only
  an admin with approval).

## 12. Load for router and home assistant

Numbers from the code counted (router calls per router; registration does not count):

| Post | Router calls |
|---|---|
| **Powered off** (`config_backup_enabled` off) | **0** |
| Clock, fingerprint comparison, release comparison | 0 |
| **Daily run** (archive + 14 UCI configs + package list) | **about 16** |
| Drift test (14 UCI configs) | about 14 |
| Drift version (14 UCI configs + package list, no archive) | about 15 |
| Release change run | about 16 |
| Restore check in the panel (14 UCI configs + package list) | about 15 |
| Comparison version ↔ current status, “Mark as known” | about 14 and a backup run |
| Sample of capabilities (setup, ACL distribution, firmware change; never in the poll) | about 16 |
| **Reading Panel Routes** (Overview, Detail, Versions, Drift Status, Releases, Check, Protect, Confirm) | **0** |

- Upper limits per router and day: **maximum 24 automatic drift checks** (maximum
  one per hour) and **maximum 4 drift versions**. This means the upper limit is around
  430 calls per router per day (16 + 24 × 14 + 4 × 15 + 16 for a release change);
  In everyday life, one run plus zero to two tests, so roughly 16 to 45.
- If the `uci` rights are missing in the ubus, the manager reads every config via SSH (one channel per
  Config instead of a ubus call).
- Runs always take place individually; an operation has at most 180 s total time (cgi 60 s,
  SSH 120 s per archive).
- **One lock per router:** Each router access by the manager (schedule, release change,
  automatic drift check, service, backup route, drift check, comparison with the current one
  Status and restore check) holds the lock on his router and then the one running place of the
  entire fleet (parallelism 1). If the router or space is occupied, the routes respond
  immediately with **409** `operation_in_progress` (`details.reason` = `router_busy`) and
  `Retry-After: 30`; Service and schedule wait or take the next cycle.
- **Minimum interval 60 s per router:** between two manual backups (route and service) and
  between two manual live tests (drift test, comparison with the current status,
  restore check; they share a distance). There used to be **429** `rate_limited`
  `details.reason` = `min_gap_backup` or `min_gap_live_check` and `Retry-After` = remaining
  seconds; the service reports the router as failed (`error_class` `rate_limited`).
  Rejected calls do not count towards the distance.
- **Home Assistant:** An archive (maximum 16 MiB) and its check are in the near future
  RAM; the check runs in the executor, not in the event loop. On the record
  Each router needs up to 50 MiB (250 MiB in total).

**Not measured:** The running time and size of a real `sysupgrade -b` were **not measured
devices**; neither is the load on a router during the archive. The time-
and size information above are limits from the code, not measurements.

## 13. Known limitations

**Not supported in Phase 1:**

- **No automatic recovery**, neither of the archive nor at the UCI level. None
  Rollback. (Planned as a later phase, see `TODO.md`.)
- **Restore only to the router from which the version comes.** The panel always checks
  your own router; is a restore to a different model or hardware
  not provided. The check **blocks** with a different board, different switch model
  (swconfig/DSA), invalid archive and incorrect checksum; it **warns** if the board is unknown
  or release, downgrade, change of major version, fw3 → fw4, different package manager, missing
  Packages, unknown package list, incomplete inventory and lockout risk.
- **No archive without LuCI (`cgi-io`) and without root SSH**; then just the UCI snapshot.
- **No configuration comparison between different routers.** The panel only compares
  Versions of the same router (and your own current version); a stranger
  Version in path is rejected with “not found”.
- **Configs too large:** A UCI text over 1 MiB (`uci show` or `etc/config/<name>` in
  Archive) is not evaluated and reported as too large. Multi-line values will be
  supported as long as the border lasts.
- **Description only when creating:** It cannot be changed later.
- **No deletion in the panel.** Versions only disappear through storage (or the
  Core).
- **Shares are lost during an HA restart;** the panel then restarts.
- **Management interface via DHCP or hostname** is strictly evaluated: Every address change
  on a non-uplink interface is considered critical (can result in many critical messages).
- **Free space on the router:** The “not enough space” warning is in the restore check
  intended, but the manager does not read the free space; it is currently not appearing.
- **Retention Size Limit (Core):** A good planned release may drop sooner than
  necessary ([Section 4](#4-versions-dedup-and-retention); recorded as a test).
- **Manager's SSH only with confirmed host key:** Until an admin has confirmed the key,
  there is no archive and no UCI data via SSH
  ([Section 11](#11-safety-instructions-and-protection-limits)).
- **Secret as SSID or hostname** remains visible (masking by field name,
  [Section 11](#11-safety-instructions-and-protection-limits)).
- **Automatic drift check** only for changes shown by the fingerprint
  ([Section 5](#5-drift-detection)).
- **Dedup needs byte-equal files** ([Section 4](#4-versions-dedup-and-retention)).
- **Not measured on real routers** and not seen the panel in the real Home Assistant
  (Development mock and tests only): `sysupgrade -b` runtime and size, behavior
  on real hardware.

## 14. Error classes

The panel and sensor `config_backup_status` name the class as `error_class`.

| class | Meaning | What to do |
|---|---|---|
| `unreachable` | Router not reachable | Check network, power and `uhttpd`/`rpcd`; a follow-up attempt occurs automatically after 15 minutes. |
| `timeout` | Router timed out | Allow the router to saturate and try again later; If the archive is large, check `sysupgrade` on the router. |
| `auth` | Login to router failed | Check user and password of the integration (re-registration of the integration). |
| `permission` | Right missing (rpcd ACL or SSH user not root) | Release offer `config_backup_read` in the panel (“Access”) or set up root SSH ([Section 9](#9-permissions-on-the-router)). |
| `not_available` | Path or function does not exist (for example no `cgi-io`) | Install `cgi-io` and LuCI, otherwise the UCI snapshot is sufficient. |
| `too_large` | Archive over 16 MiB or UCI text over 1 MiB | Remove unnecessary files from backup (`/etc/sysupgrade.conf`) or shrink configuration. |
| `incomplete` | Answer incomplete or archive without mandatory configs | Try again; If it occurs again, check the router memory and `sysupgrade -b` manually. |
| `invalid` | Archive or document invalid (paths, symlinks, sizes) | do not use version; Check router and archive, create new version. |
| `checksum_mismatch` | Saved file no longer matches its checksum | Do not use version, check data carrier, create new version. |
| `storage_full` | Version storage limit reached | Remove protection markings that are no longer required, wait for storage or observe the limit for the core. |
| `storage_error` | Saving to disk failed | Check the location and rights of the configuration folder. |
| `busy` | A run is already running (Panel: 409, repeat after 30 s) | Wait; the beat tries again. |
| `denied` | The core rejected the action (no admin) | Repeat with an admin user. |
| `approval` | Release is missing, expired or already redeemed | Reapply. |
| `incompatible` | Version does not match router (restore check blocked) | Do not restore; View findings. |

Other classes (`not_found`, `conflict`, `unsupported_version`, `internal`) come from the core
and are located in `docs/dev/configuration-api-v1.md`.
