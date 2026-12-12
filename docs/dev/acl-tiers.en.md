[English](acl-tiers.en.md) · [Deutsch](acl-tiers.md)

# Tiered rpcd ACL (ACL v9, offering only) and SSH host key pinning

As of: 2026-11-18. Code: `custom_components/openwrt_router/acl_provisioning.py`
(Block “Tiered ACL” at the end of the file) and `api.py` (Block “Config/backup path: SSH with
TOFU host-key pinning" at the end of the file), since 1.44.0 `core_security.py` (pins per router,
ACL distribution across the core). Tests: `tests/test_acl_tiers.py`,
`tests/test_ssh_hostkey_pinning.py`, `tests/test_enterprise_core_v144.py`. Contract:
`docs/dev/configuration-api-v1.md` Sections 5, 6.3, 12.3 and 17.1.

## 1. Principle

- The **automatic path remains unchanged**: `ensure_acl()` continues writing at startup
  exactly ACL v8 (`RPCD_ACL_CONTENT`, `ACL_VERSION = 8`). The tests check this byte by byte
  (sha256 of the written file = status `62cd6c8`).
- Tiered ACL v9 is **an offering only**. No code writes it by itself.
  Only `async_deploy_acl_offer()` can write, and only with one
  `WriteAuthorization` for the action `acl_deploy`, bound to this router and to
  the checksum of exactly this ACL file.
- Whether and to what extent the ACL reaches the router is decided by the user for each router.
- One ACL file, one write and **at most one rpcd reboot per router** for
  all modules together. That's what the steps are for.

## 2. Stages

A stage (`AclTier`) has: `tier_id`, `title`, `capabilities` (names they
served), `rights` (exact rpcd rights as `AclRight(section, scope, object, method)`),
`risk` (Note for the UI), `module`, `mandatory`, `option` (Switch in the options flow,
which must be on).

| stage | duty | option | Rights it adds | Capabilities |
|---|---|---|---|---|
| `read` (Base) | yes | – | everything from ACL v8 (read **and** write part) **without** `ubus iwinfo scan`, **plus** `ubus iwinfo txpowerlist` | `data.system_board`, `data.wireless`, `data.hostapd_clients`, `data.dhcp_leases`, `data.logs`, `data.iwinfo`, `data.services`, `data.uci`, `rf.txpowerlist` |
| `config_backup_read` | no | `config_backup_enabled` | `read cgi-io: backup`; `read ubus rpc-sys: packagelist`; `read uci: network, wireless, firewall, dhcp, system, dropbear, uhttpd, rpcd, ddns, sqm, usteer, mwan3, upnpd, openvpn` | `config.cgi_backup`, `config.packagelist`, `config.uci_read` |
| `rf_survey` | no | – | `read ubus iwinfo: survey` | `rf.survey` |
| `rf_scan` | no | – | `read ubus iwinfo: scan` | `rf.scan` |

Deliberately **not** included: `iwinfo countrylist`, `iwinfo phyname`, each additional
`file exec`, each `iw`.

The base contains the write part of v8 unchanged (`network.wireless up/down`,
`network reload`, `file exec /etc/init.d/rpcd`). Without it, WLAN switches,
“Reload WLAN” and the rpcd restart no longer work after an ACL distribution.
The base is derived from `RPCD_ACL_CONTENT`; a test shows that the
Difference to v8 is exactly `-scan +txpowerlist`.

### Risks (text for the UI, in the code in English in `AclTier.risk`)

- **`read`**: same rights as v8, without radio scan, plus just reading the
  Transmission power levels. No access to secrets.
- **`config_backup_read`**: **Gives read access to the Home Assistant rpcd user
  all secrets of the router.** The backup archive contains `/etc/shadow` (password hashes
  all router logins, including root) and private keys (SSH host keys, VPN and
  TLS key), plus the WLAN key; The UCI configs contain WLAN, VPN and
  DDNS passwords. Anyone who can use this HA-rpcd login can read it.
- **`rf_survey`**: reads channel statistics (occupied/noise per channel) from the driver,
  does not change the channel. Not yet measured on the user's hardware.
- **`rf_scan`**: a scan can briefly take the radio module off the channel (clients see a
  short gap) and blocks rpcd as long as it is running. Only on request, never in the poll.

### Label on the router

The group description has a mark that rpcd ignores:
`Home Assistant openwrt_router integration, tiered ACL v9; tiers: read,rf_scan`.
`parse_tiered_acl()` reads it, `classify_deployed_acl()` delivers `missing`,
`legacy_current` (exactly v8), `tiered_current`, `tiered_other` or `foreign`.

## 3. Show, share, distribute offer

```python
from .acl_provisioning import DEFAULT_TIER_REGISTRY, describe_offer, async_deploy_acl_offer

# 1. Was darf angeboten werden (Option config_backup_enabled beachten)
tiers = DEFAULT_TIER_REGISTRY.offerable(entry.options)

# 2. Unterschied zur Datei auf dem Router (nur lesen: file/read, dann json.loads)
offer = describe_offer(current_acl_or_None, ["rf_survey"], options=entry.options)
offer.to_dict()   # added / removed (z. B. "read ubus:iwinfo.scan"), risks, acl_checksum

# 3. Freigabe (kritisch, nur Admin-Benutzer; Vertrag 6.3)
decision = guard.authorize(GuardedAction.ACL_DEPLOY, router_id, actor,
                           checksum=offer.binding_checksum(router_id))
# -> pending; Admin gibt frei; zweiter authorize(..., approval_id=...) -> WriteAuthorization

# 4. Verteilen
result = await async_deploy_acl_offer(
    api, offer.tiers, router_id=router_id,
    authorization=decision.authorization, guard_consume=guard.consume,
    options=entry.options,
)
result.to_dict()  # command, backup_path, rollback_command, rpcd_restarted
```

Binding: `binding_checksum(router_id, acl_checksum)`, `acl_checksum` = sha256 from
`render_acl(acl)` (exactly the bytes that are written; key sorted,
Indentation 2). The same set of steps in a different order results in the same checksum.

`async_deploy_acl_offer` rejects (`AclOfferRefusedError`, subclass of
`AuthorizationError`, `reason` in `details`), **before** anything goes to the router:

| reason | When |
|---|---|
| `option_disabled` | a stage needs an option that is off (`options=None` counts as “all off”); Authorization remains unused |
| `no_authorization` | no `WriteAuthorization` passed |
| Reason of the Guard | `consume` fails: `unknown_authorization`, `already_used`, `expired`, `action_mismatch`, `router_mismatch`, `checksum_mismatch` |
| `consume_failed` | the guard throws something else |
| `not_consumed` / `*_mismatch` | Verification after `consume`: the authorization must then be used up and match the action, router and checksum (protection against a `guard_consume` that does nothing) |

Process after successful `consume`:

1. Read ACL file via `file/read`. Is it the same as the new one in terms of content: **nothing
   write, no restart** (`changed=False`).
2. Save existing file
   `/usr/share/rpcd/ha-openwrt-router.json.bak-<JJJJMMTTThhmmssZ>-<8 hex>` (outside
   from `acl.d` so that rpcd doesn't load them; the random addition prevents two
   distributions overwrite the same backup in the same second).
   The read file is parsed defensively (`parse_acl_text`): via
   `MAX_ACL_TEXT_BYTES` (64 KiB) not at all, nesting too deep and invalid
   JSON is considered “unreadable” (counted, logged), never an exception. The
   Brand version number has a maximum of 6 digits.
3. Write new file, then `/etc/init.d/rpcd restart` once.
4. If ubus `file/write` is rejected or the old file cannot be read via ubus, it works
   all in **one** SSH command: `[ ! -e ACL ] || cp -p ACL BACKUP`, then into one
   Write and rename the temp file, then restart rpcd once. Without successful ones
   Backup is not written. Per ubus is never written if the old file
   could not be read (ubus reports “missing” and “locked” at the same time).

### Way back

`AclDeployResult.rollback_command` (also in `AclOfferDeployError` once a backup
exists):

- with fuse: `cp -p <backup> /usr/share/rpcd/acl.d/ha-openwrt-router.json && /etc/init.d/rpcd restart`
- without previous file: `rm -f /usr/share/rpcd/acl.d/ha-openwrt-router.json && /etc/init.d/rpcd restart`
  (at the next HA start, `ensure_acl` writes v8 again)

`previous_content` and `previous_checksum` of the old file are in the result, so HA
has a copy. The command and return path belong in the changelog.

## 4. Interaction with `ensure_acl` (important before activation)

`ensure_acl()` compares the file with v8 at startup and **overwrites everything else**,
also a released tiered ACL (test
`test_ensure_acl_still_replaces_a_tiered_acl_with_v8`). That's why there is
`ensure_acl_respecting_offer(api, *, observe=None)`: leaves any file with the mark in
Quiet (`reason = tiered_kept`) and behaves exactly like `ensure_acl()` for everyone else.

**Changed since 1.44.0:** `__init__.py` (setup of each entry) and the repair step
in the config flow (checklist) call `ensure_acl_respecting_offer`. It uses the same one
`file/read`, which `ensure_acl` does anyway (`ensure_acl_outcome`): **no additional
Router call.** Without a staged ACL, calls and bytes written are the same as
`ensure_acl` (Test `test_respecting_offer_makes_exactly_the_calls_of_ensure_acl` for v8,
missing, old, broken, unavailable, writing blocked). Since the exam from
2026-11-18 the test compares both variants with literal expectations from 1.43
(path, checksum of v8 bytes, SSH command and timeout), not just with each other.

**Keep, but visible (Review PR #55, point 5):** Keep silent is a tiered one
ACL only if it grants all basic read rights (`rights_from_acl(acl) >=
_base_read_rights()`). If any are missing, it still remains untouched (only one
released offer changes it), but `ensure_acl_outcome` writes a warning to the log
and reports the missing rights in `AclEnsureOutcome.missing_base_rights`
(`missing_base_read_rights(acl)`, sorted `describe()` texts). The setup opens from there
the repair note `acl_base_rights_missing_<entry_id>` (warning, not persistent,
Texts de/en, placeholders `router`, `count`, `rights`, `path`; without `config_entry_id`,
so that it runs under HA 2026.2.3). It will disappear in the next setup with full
right and when unloading; if the ACL is not readable (result unknown), it remains
unchanged. On this path the text is read with `parse_acl_text`, so apply
`MAX_ACL_TEXT_BYTES` and `MAX_ACL_NESTING_DEPTH`: too big or too deep = `corrupted`, it
v8 is imported (as with broken JSON). The path without offering (pure v8) is
unchanged, the literal call test from above runs unchanged.

In the config flow the error states the reason if nothing was written:
`acl_tiered_kept` (keep staged ACL), `acl_check_transient` (ACL not readable,
nothing changed), otherwise as before `acl_already_current`.

`observe` gets the `AclEnsureOutcome` (content read, whether known, reason); the core
turns it into `observe_deployed_acl(...)` and then `rf.*` (Section 5). An error in
Observer is logged and does not change the result.

Distribute via the core (instead of directly `async_deploy_acl_offer`): `ConfigurationApi`
`async_request_acl_deploy` → Release → `async_deploy_acl_offer`; Process, errors and
Events in the contract, sections 6.3 and 12.3.

## 5. Consequences of missing `iwinfo scan` in the base

- Today **no** code calls `iwinfo scan`. `const.py:105` defined
  `UBUS_IWINFO_SCAN = "scan"`, the constant is not used anywhere (checked with grep in
  `api.py`, `coordinator.py` and the entire integration folder).
- Anyone who distributes the base without `rf_scan` loses nothing today. Affected first
  the future module `wifi-rf` with `rf.scan`.
- **Since 1.44.0** `capabilities.py` reports `rf.txpowerlist`, `rf.survey` and `rf.scan`
  from the observed ACL: Right present ⇒ `available`; is missing ⇒ `unavailable` /
  `permission_denied` with `required_permissions` from `missing_permissions(acl, name)`;
  ACL unknown (not yet read, not readable, transport error) ⇒ `unknown` with
  reason. With plain v8: `rf.scan` available, the other two `permission_denied`.
  Only the integration file is seen, no other files in `acl.d`.

## 6. Later stages (`security.`, `diag.`)

Stages are in a registry (`AclTierRegistry`), not in an if chain.

**Rules (since the security check on 2026-11-18: Allowlist instead of blocked list).**
rpcd compares ACL entries with `fnmatch`; a blacklist can therefore never be done
be complete (`fil?`, `f*`, `*` or `[w]rite` grant what they mean by name
prohibits). An optional stage may only contain:

| Area | allowed |
|---|---|
| Section | only `read` |
| pattern characters | none: `* ? [ ] { } \` in object or method are always rejected |
| `ubus`, `uci`, `cgi-io` and any other range except `file` | only an exact triple `(Bereich, Objekt, Methode)` from `OPTIONAL_TIER_ALLOWLIST` (what the built-in stages need: `cgi-io backup`, `rpc-sys packagelist`, the mentioned UCI configs, `iwinfo survey`, `iwinfo scan`) or from the extension table `OPTIONAL_TIER_EXTENSIONS`; `rpc-sys`, `system`, `luci`, `uci`, `cgi-io` otherwise never |
| `file` | only method `read`, absolute path that remains unchanged after `posixpath.normpath` (no `..`, no `//`), under `/proc/net/`, `/sys/class/net/` or `/sys/class/ieee80211/` |

The base level `read` is fixed: it is derived from ACL v8 and can be accessed via the
Do not expand registry (`base_tier_fixed`). It is rejected with
`AclTierRightRefusedError` (subclass of `AclTierError`): `tier_id`, the rejected one
`right` and `reason` (`write_section`, `pattern`, `not_allowlisted`, `file_method`,
`file_path`, `base_tier_fixed`); plus a warning log. Further rejected: duplicate IDs and
a second compulsory level.

**New law for a later module.** First, a checked change carries the exact
Triple in `OPTIONAL_TIER_EXTENSIONS` in `acl_provisioning.py`, with a comment,
why it only reads. Example Network Diagnostics:

```python
OPTIONAL_TIER_EXTENSIONS: Final[frozenset[tuple[str, str, str]]] = frozenset(
    {
        # net-diagnostics: luci getTraceroute startet nur traceroute zu einem
        # Ziel und liefert die Ausgabe; keine Konfiguration, kein Schreiben.
        ("ubus", "luci", "getTraceroute"),
    }
)
```

Only then does the module register its level:

```python
DEFAULT_TIER_REGISTRY.register(AclTier(
    tier_id="diag_traceroute", title="Traceroute", module="net_diagnostics",
    capabilities=("diag.traceroute",),
    rights=frozenset({AclRight("read", "ubus", "luci", "getTraceroute")}),
    risk="...",
))
```

Without the entry, `register()` rejects with `not_allowlisted` (test
`test_f01_allowlisted_and_extension_rights_are_accepted`). The table is empty today.

**What the admin releases.** `describe_offer(...)` provides checksum and difference
each right of the proposed file: `AclOffer.rights`, each level `tier_rights` and
`rights_text()` (readable list, grouped by level, with added/removed
opposite the router); `to_dict()` includes `rights`, `tier_rights` and `rights_text`.
This releases rights, not just a checksum.

Capability prefix mapping: `config.` Configuration Manager, `rf.` WiFi RF,
`diag.` Network Diagnostics, `security.` Security Center.

## 7. SSH host key pinning, config/backup path only (since 1.44.0 with confirmation)

Today: the common SSH path connects to `asyncssh.connect(..., known_hosts=None)`
(`api.py:3036`, `OpenWrtAPI._asyncssh_get_connection`), so it even checks the host key
not. `sshpass` no longer exists since v1.22.0. This remains the case for all existing ones
caller.

New (at the end of `api.py`): `async_ssh_run_pinned(api, cmd, *, pin_store, timeout=60,
binary=False, max_output_bytes=None) -> PinnedSshResult`.

- Own connection per call, never the shared unchecked one.
- `known_hosts=([gepinnter_key] oder [], [], [])` and its own `SSHClient`: asyncssh
  checks the key in the handshake, **before** login. He only accepts with a pin
  this key and only its key type.
- First use (since the security check on 2026-11-18): a dedicated connection
  **without credentials** (no password, no keys, no agent, no GSS) reads the
  host key in handshake; the `SSHClient` remembers it and rejects it, asyncssh breaks
  So **before** you register. Then `pin_store.async_save_pin(HostKeyPin)`. He throws
  Store (`pin_pending` at `confirm`), the call ends there: no registration, no
  Command. If the store confirms immediately (only `tofu`, not standard), a **second** follows
  Connection that only accepts this key and only then logs in. Fails
  saving: `OpenWrtHostKeyError("pin_save_failed")`, no login, no command.
- You can only log in on a connection whose key is the same as a saved one
  Pin is.
- Output limited: the command runs through `create_process`; stdout is written up piecemeal
  `max_output_bytes` read (default `PINNED_SSH_DEFAULT_MAX_OUTPUT_BYTES` =
  Artifact limit + 1 MiB). Above: close process,
  `OpenWrtSshOutputTooLargeError` (`error_class` `too_large`, `limit_bytes`,
  `received_bytes`); in core `ArtifactTooLargeError` `ssh_output_too_large`, counter
  `output_too_large`. stderr remains at most 4 KiB (`stderr_truncated`), the rest will
  read and discarded. ACL distribution via SSH uses 64 KiB. Total timeout
  unchanged.
- Deviation: `OpenWrtHostKeyMismatchError` (`mismatch` or `algorithm_unavailable`).
  **No** reverting to the unpinned path. The error class does not inherit from
  `OpenWrtConnectionError` so that “router not reachable, come back later” branches them
  don't swallow.
- Registration (only on the pinned connection) as with the shared route (first
  password, then key) without changing its state `_ssh_use_key`.
- `HostKeyPin`: `algorithm`, `fingerprint` (`SHA256:…`), `public_key` (OpenSSH line),
  `host` (just FYI, the pin follows `router_id`), `pinned_at` (ISO UTC);
  `to_dict()`/`from_dict()`.
- `HostKeyPinStore`: two coroutines `async_load_pin()` / `async_save_pin(pin)`. Throws
  one of them `OpenWrtHostKeyError`, `async_ssh_run_pinned` passes it through unchanged
  (since 1.44.0; `async_load_pin` refuses like this **before** connecting).

**Since 1.44.0: Memory per router and no silent TOFU** (`core_security.py`):

- `SshPinRegistry` (Store `openwrt_router.ssh_host_keys`, `private`, `atomic_writes`,
  `migrate_pin_store`) gives one `RouterPinStore` for each `router_id`. It's just writing
  for pin events (first contact, confirmation, reset), never ever poll.
- Rule is a constant: `SSH_PIN_FIRST_USE_POLICY = SSH_PIN_POLICY_CONFIRM`. The first
  Contact saves the key as **pending**, sends `security.ssh_pin_pending` and
  aborts with `OpenWrtHostKeyError("pin_pending")` **without** executing the command.
  After that, every call before connecting is rejected until an admin `ssh_pin_confirm`
  (critical, tied to router and fingerprint) releases and redeems.
- Different key: always `OpenWrtHostKeyMismatchError`, event
  `security.ssh_pin_mismatch` (critical, expected and shown fingerprint), the pin
  remains unchanged.
- New router key (new installation): `ssh_pin_reset` (critical, admin only), event
  `security.ssh_pin_reset`; the next contact is “pending” again.
- Modules only get pinned SSH via `ProviderContext.async_ssh_run_pinned(router_id,
  command, timeout=…, binary=…)`; Distributing ACLs via SSH uses the same way.
- First contact without password (fixed, security check 2026-11-18, before
  “known limit”): at the very first contact there is **no** password and no key
  to the router before an admin has confirmed the key. An attacker on the internet
  first contact only sees a connection being established without registration; the admin compares
  the fingerprint from `security.ssh_pin_pending` with the router before confirming.
  Tests: `test_f02_first_contact_sends_no_credentials`,
  `test_first_use_is_pending_not_trusted`.
