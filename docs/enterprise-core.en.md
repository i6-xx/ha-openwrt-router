[English](enterprise-core.en.md) · [Deutsch](enterprise-core.md)

# Enterprise Core

<!-- Nutzerdoku ab 1.44.0. Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens.
     Vertrag für Entwickler: docs/dev/configuration-api-v1.md; ACL: docs/dev/acl-tiers.md. -->

## What it is

The Enterprise Core is an internal substructure of the integration, from version 1.44.0. He gives
Each router has a fixed identifier, remembers what a router can do, and checks critical actions
about releases and writes an audit log. Later modules build on this: this
Configuration backup (`config-manager`), the Security Center, the network diagnostics and
WiFi RF.

**What changes for existing installations:** Core events
(`openwrt_router_core_event`) appear in the logbook once at the first start
`router.registered` per router and in the recorder. Otherwise:

- no new entity, no changed `unique_id`, no changed device or entity ID,
  no new version of the config entries, nothing to migrate;
- **0 additional router calls per poll.** The core only reads what the poll fetches anyway;
- an error in the core does not cause a poll or the setup of a router to fail; he
  is in the log;
- Nothing is written to the router unless an admin explicitly approves it.

The core creates these files under `.storage/`: `openwrt_router.router_registry`,
`openwrt_router.audit`, `openwrt_router.config_catalog`, `openwrt_router.ssh_host_keys`
and, only when a backup module needs it, `openwrt_router.installation_key`.

## Router identity

Each config entry gets a router ID of the form `rtr_` plus 32 hex characters. She's going out
the `entry_id` derived without asking the router; the same entry has after a
Reboot, after a lost store or after restoring an HA backup
same ID. To do this, the core remembers a fingerprint from the poll data (MAC addresses,
model, board, firmware).

| case | What happens | Status |
|---|---|---|
| Newly set up, no poll yet | ID available immediately | `unverified` |
| **IP change** (same entry, new host) | ID remains, event `router.identity_changed` (info) | `confirmed` |
| **Hostname change** | ID remains, event `router.identity_changed` (info) | `confirmed` |
| **Factory reset** (hostname “OpenWrt” again, same MACs and same board) | ID remains, event (info) | `confirmed` |
| **Hardware replacement** (different board or no shared MAC) | ID remains at entry, event `router.identity_changed` (warning) | `changed` |
| **duplicate** (two entries share MACs) | both are marked, event `router.duplicate_suspected`; **never** auto-collapsed | `duplicate_suspected` |
| **Entry deleted and recreated** | the new entry gets a new ID; the old one becomes `orphaned` and is a candidate for **adoption** | – |
| **Adoption** | only one admin user, on explicit command: the new entry takes over the old ID; is in the audit log | `confirmed` |

Several doubts can apply at the same time; The most important one is displayed (`changed` in front
`duplicate_suspected` before `unverified`).

## Capabilities

For each router, the core maintains a list of capabilities with status (`available`, `unavailable`,
`unknown`), reason and time. They will only be re-evaluated when the poll data changes
changes that affect them.

| prefix | Where | Examples |
|---|---|---|
| `transport.`, `data.`, `stream.`, `pkg.` | Core, from the poll data | `transport.ubus`, `data.wireless`, `pkg.apk` |
| `config.` | Backup module (provider) | `config.backup`, `config.restore` |
| `rf.` | Core for `rf.txpowerlist`, `rf.survey`, `rf.scan` (from the distributed rpcd ACL); otherwise module WiFi RF | `rf.scan` |
| `security.` | Security Center module | `security.firewall_audit` |
| `diag.` | Network diagnostics module | `diag.traceroute` |
| `log.` | together for several modules | – |

- **`config.*` without backup module:** No backup module is installed. All `config.*`
  are `unavailable` until one is installed; the core never calls the router for this.
- **Option `config_backup_enabled`** (default **off**, in the router options):
  off means `config.*` = `disabled`, the backup module is never called for this router,
  and ACL level `config_backup_read` is not offered. The switch only appears
  when a backup module is installed (or while it is on). It works immediately, without
  Reload. Attention: a configuration backup contains **all** router secrets,
  including `/etc/shadow` (password hashes of all router logins) and private keys
  (SSH host keys, VPN and TLS keys).
- **`rf.*` from the ACL:** With the normal ACL (v8) `rf.scan` is available;
  `rf.txpowerlist` and `rf.survey` are `unavailable` with reason `permission_denied` and the
  List of missing rights. If the ACL is unknown (not yet read, not readable),
  All three are on `unknown` with reasons.
- The capability view of the registry can run until the next poll (for example
  immediately after a reboot or an ACL distribution).

## Releases

Critical actions take place in two steps: application, then approval by one
Admin user, then exactly **one** execution by the applicant. The release applies
15 minutes and is tied to router and checksum (another ACL, another
Host key or another router does not fit). Automations are not allowed to perform critical actions
trigger, non-admins don't write anything at all. An admin is allowed to submit his own application
release (conscious confirmation, no four-eyes principle). Open applications do not survive
Restart Home Assistant.

| Action | What she does |
|---|---|
| `export` | Download saved backup file |
| `delete` | Delete backup versions |
| `acl_deploy` | write staged rpcd ACL to the router |
| `ssh_pin_confirm` | Confirm first seen SSH host key of a router |
| `ssh_pin_reset` | Forgot a router's saved SSH host key |
| `installation_key_reset` | recreate lost installation key |

Today, these requests are only available through the Python interface for modules; a surface
for this comes with the first module that she needs.

### Tiered ACL (Offer only)

The integration writes its rpcd-ACL v8 at startup as before. Additional rights (for
Example of radio channel measurements) is only available as an **offer**: an admin applies for it
Levels, sees difference and risks, releases. Then the core saves the old file,
writes the new one, restarts rpcd once, checks the capabilities again and writes
Command and return path (`rollback_command`) into the safety log. An ACL distributed in this way remains
preserved on every HA restart; it will no longer be reset to v8. Must do that
Write via SSH, then only via the pinned path (below); without confirmed
Host key is rejected.

### SSH host key pinning

For backup and ACL writing via SSH, the core remembers the host key for each router.

- **First contact:** the key is saved *pending*, the command is **not running**.
  Event `security.ssh_pin_pending`. Until an admin confirms the key (`ssh_pin_confirm`),
  Any further attempt without contacting the router will be rejected. The first contact
  only reads the host key over a connection without access data and ends before the
  registration; Password or key only goes to a confirmed key.
- **Different key:** always rejected before registration, event
  `security.ssh_pin_mismatch` (critical). No fallback to unchecked SSH.
- **Router reinstalled:** Forgot key with `ssh_pin_reset`, new at next contact
  confirm.
- The poll's previous SSH fallback remains unchanged.

## Audit log

Two rings in the store `openwrt_router.audit`: general (maximum 1200 entries since 1.59.1,
`AUDIT_MAX_EVENTS`; 1100 since 1.53.0, before 1000) and security (500 core entries, everything included
`security.`, plus a maximum of 800 security-relevant module entries since 1.59.1, previously 500;
100 per module), a maximum of 90 days each. Every entry works
also as a HA event on the bus. Entries only contain IDs, counters and fingerprints, none
IP addresses, hostnames or secrets. Repeated errors will last for 24 hours only
counted, not reported again; Mandatory entries (releases, export, deletion, ACL,
SSH pins) are always written individually.

## Version storage (for a later backup module)

- Store under the HA configuration folder, never under `www`; maximum 50 MB per router,
  250 MB total.
- Storage GFS: 7 days, 4 weeks, 6 months. Manual versions and versions before one
  Change (`pre_*`) are never thinned; the size limit has to remove them, calls that
  Score them individually.
- A planned version that is the same as the last one will only not be saved again if
  if the files are byte equal.
- If a router is removed from HA, the core moves its versions later
  `removed/<router_id>/` and logs it.

## Limits

- The core itself does not contain a backup module; This is what the Configuration Manager provides
  (since 1.45.0, see [configuration-manager.md](configuration-manager.en.md)). Is he out,
  all `config.*` are not available.
- Shares and SSH pins are served by the “Enterprise → Configuration” panel of the Configuration
  Managers (see [configuration-manager.md](configuration-manager.en.md)); the core itself
  does not come with its own interface.
- `rf.*` only sees the integration's ACL file, no other files in
  `/usr/share/rpcd/acl.d/`.
- Plain text backups on the HA disk: Protection only via file rights and the
  HA backup encryption.
- After an adoption, the core does not fetch archived versions from `removed/`
  back automatically.
