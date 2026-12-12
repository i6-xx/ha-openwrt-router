[English](2026-11-17-enterprise-core.en.md) · [Deutsch](2026-11-17-enterprise-core.md)

# Plan: Enterprise Core (Router Identity, Capabilities, Configuration API v1)

<!-- Ablage: docs/plans/2026-11-17-enterprise-core.md · Branch claude/enterprise-core-49ade2
     (Basis main @ 0dc20cd). Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens.
     Rollen statt Namen. -->

Marking as in the other plans: **verified** (with `datei:zeile`, status `0dc20cd`),
**Decision** (specified by the master, here only reasons), **Addendum A–H / 1–4** (two
Contract addendums from the master after comparison with the plan from `config-manager`),
**[Architect]** (small decision during development, can be overruled by the master), **open**
(Section 10).

The contract itself (signatures, fields, error table, examples, comparison with
`config-manager`) is in [`docs/dev/configuration-api-v1.md`](../dev/configuration-api-v1.en.md).
This plan explains why it looks like it does and how to install it.

## Status

- **As of:** 2026-11-18 · **Version 1.44.0** (Branch `claude/enterprise-core-49ade2`,
  not merged, no tag). Steps 1-6 from Section 8 are built and wired,
  on this from step 8: tiered ACL v9 as an offer (distributed via the core with release),
  SSH host key pinning per router with confirmation instead of silent TOFU
  (`core_security.py`), option `config_backup_enabled` (standard off), `rf.*` from the
  Distributed ACL, Docking Security Center / Network Diagnostics / WiFi RF
  (Event prefixes, capability detectors, guard actions, `subscribe`) and the
  Panel container “Enterprise”. The open questions Q3-Q6 of the contract have been decided
  (Contract 19.4). User documentation: `docs/enterprise-core.md`.
- **Not yet built:** Step 7 (real provider from `config-manager`), Restore,
  Interface for shares and SSH pins (Python API only).
- **Parallel:** The session `config-manager` builds the provider (collector, UCI snapshots,
  Masking, Drift, Diff, Restore-Dry-Run) against this contract.
- **Last:** 0 additional router calls per poll and during setup (the tiered ACL is
  detected at startup with the same `file/read` that `ensure_acl` does anyway). routers
  only on admin action: ACL request 1× `file/read`, distribute `file/read` + backup +
  Write + rpcd reboot (or an SSH command via the pin).
- **Rules:** 0 new router calls per poll, no router changes, no version bump
  Config entries, never automatic merging.

---

## 1. Inventory

### 1.1 Identity of a router today (verified)

| Location | Key | Location |
|---|---|---|
| Device in the Device Registry | `identifiers={(DOMAIN, entry.entry_id)}` | `binary_sensor.py:135`, `button.py:157`, `device_tracker.py:464` and others. |
| Entity-`unique_id` | `f"{entry_id}_<suffix>"` | all platforms, e.g. E.g. `{entry_id}_unstable_clients` |
| `entry.unique_id` | `f"{host}_{port}"` (not aware of the MAC, which is often empty) | `config_flow.py:647-670` |
| `configuration_url` | from host/port | `button.py:162`, `button.py:308` |
| Topology nodes | `mac or f"{hostname}_{host_ip}"` | `topology_diagnostic.py:276-286` |
| Net Engine, Fleet, Client Engine | Key `entry_id` | `fleet.py:131-136`, `client_engine.py:452-617` |
| Config entry version | `VERSION = 2`, `MINOR_VERSION = 2` | `config_flow.py:179-182` |

**De facto the `entry_id` is the router identity.** The IP is only in `entry.unique_id`,
`configuration_url` and (if MAC is empty) in the topology node ID.

### 1.2 What breaks today when changing IP (verified)

- There is **no reconfigure flow** (`config_flow.py`: only `user`, `checklist`, `reauth*`,
  Options flow without host). A new host can only be created via “Delete entry, create new”.
- New entry ⇒ new `entry_id` ⇒ new device, new entities (recorder history depends on
  old `unique_id`), new keys in Net Engine, Fleet and Client Engine (event history
  separately), break automations with old entity IDs.
- The topology node ID changes if `system board` does not provide MAC (the normal case).
- A backup catalog attached to Host or `entry_id` would lose the association.

### 1.3 Identity data that is already polled (verified, no new query necessary)

- `coordinator.data.router_info`: model, hostname, release (version, revision, target),
  mac (usually empty), board_name, kernel, platform_architecture. First poll and everyone
  `BOARD_REFRESH_CYCLES = 10`. Poll (`coordinator.py:695-705`, `const.py:71`).
- `ap_interfaces` / `sta_interfaces` (bssid, mac), `network_interfaces`, `wifi_radios`.
- `features` (`FEATURE_*`, `const.py:155-163`, `FEATURE_HAS_SERVICES` `const.py:564`),
  determined once during the first refresh via `api.detect_features()`.
- `api.uses_ssh_fallback` (`api.py:1312`), `lldp_status`, `log_status`.
- `updates_available["package_manager"]` (apk/opkg), **only after an update check**.
- **No serial number** is requested.

### 1.4 What doesn't exist

No backup manager, no HA services, no websocket commands. HTTP views check admin over
`request[KEY_HASS_USER].is_admin` (`topology_panel.py:150`, `:216-233`).

### 1.5 Reused patterns

| Pattern | Location | Usage |
|---|---|---|
| Fleet-wide object, lazy getter, isolated setup | `client_engine.py:452-617` (`hass.data[f"{DOMAIN}_client_stability"]`) | `hass.data[DATA_ENTERPRISE_CORE]` |
| Store + `asyncio.Lock` + delayed save + flush on last unload | `client_engine.py`, `net_engine.py:425-601` | Registry, catalog, audit store |
| Events with `Severity` info/warning/critical, ring, retention | `net_events.py:79-90`, `EventRing` | `CoreEvent.severity` uses **same** `Severity` |
| Bus event names `f"{DOMAIN}_<thing>_event"` | `const.py:194`, `:527-532`, `:598` | `openwrt_router_core_event` |
| Logbook | `logbook.py:26` | later: describe core events |
| Editorial | `diagnostics.py`, `DIAGNOSTICS_REDACT_KEYS` / `DIAGNOSTICS_TO_REDACT` (`const.py:253-283`) | `core_masking` uses `DIAGNOSTICS_REDACT_KEYS` with |
| MAC helper | `mac_utils.is_mac`, `is_locally_administered` | `normalize_mac`, fingerprint |

---

## 2. Architectural decisions (with justification)

1. **Router ID** `rtr_<32 hex>`, default value `uuid5(ROUTER_ID_NAMESPACE, entry_id).hex`.
   Reason: does not need router contact, is repeatable, can survive a half-finished one
   Migration and even loss of the registry store. She is an **additional**
   Key: `entry.unique_id`, device identifier, entity-`unique_id`s and the
   Stay in the config entry version. The store depicts `entry_id → router_id` and differs from the
   Standard only after an explicit adoption (point 3).
   Namespace fixed: `5fc97c09-217a-4ccb-af32-d954b049fecf` (test pins it).
2. **Identity record** `RouterIdentity` with `HardwareFingerprint` (board_name, model,
   universally managed unicast MACs) and `IdentityStatus`:
   `unverified` (no data yet, e.g. entry in setup_retry), `confirmed`,
   `changed` (board/model different or no MAC overlap ⇒ hardware replacement suspected),
   `duplicate_suspected` (two entries share fingerprint MACs ⇒ cloned config or
   same device twice). Hostname or IP changes never change the router ID. Factory reset
   (Hostname again “OpenWrt”, same MACs/board) keeps ID and `confirmed`, generated
   `router.identity_changed` (info). Nothing is automatically merged.
   Reason: Identity should never depend on changing network data; Become doubtful
   made visible, not quietly dissolved.
3. **Remove ⇒ `orphaned`.** History and versions remain (folder moves to
   `removed/<router_id>/`, never automatically deleted). A new entry gets a new one
   router ID; `adoption_candidates(entry_id)` lists orphans with matching fingerprint,
   `async_adopt(entry_id, orphan_router_id, actor=…)` binds the old ID to the new entry
   (Admin user, audited). Reason: Reinvesting is the only way to get a new one today
   host; Adoption saves history without guesswork.
4. **Registry** (`RouterRegistryProtocol`): Lookup in both directions, capabilities,
   Accessibility from `coordinator.last_update_success`, connection data (without
   Access data), firmware, diagnostic sources, required rights. The core gives providers one
   `RouterConnection` with the **existing** `OpenWrtAPI` and the entry coordinator.
   Reason: Providers never speak to the router themselves; all router I/O remains in `api.py`.
5. **Capabilities** as `Capability`-StrEnum with point names, `CapabilityStatus` with status,
   Reason code, source, rights, time and (Addendum F) `detail` mapping. investigation
   `coordinator.data` and API flags, reevaluated when a cheap signature changes
   (Firmware version, `features`, transport, package manager, log/LLDP status). `FEATURE_*`
   is displayed 1:1 (`FEATURE_CAPABILITIES`); **[Architect]** `data.uci` new because
   `FEATURE_UCI_AVAILABLE` exists.
   **Addendum F:** The router-side `config.*` samples (`config.cgi_backup`,
   `config.ssh_root`, `config.uci_read` with `detail` per config, `config.packagelist`)
   The provider delivers via `async_probe(conn)`. The core calls you during setup, for one
   ACL redistribution and after a firmware change, **never in the poll**. Without provider
   `unavailable`/`no_provider`; with `config_backup_enabled = false` `unavailable`/`disabled`.
   Namespaces `security.*`, `diag.*`, `log.*` are reserved; Modules register their own
   Capability and event names under a prefix.
6. **Configuration API** versioned (`CONFIGURATION_API_VERSION = 1`,
   `CONFIGURATION_API_MIN_VERSION = 1`), accessed via `async_get_configuration_api(hass,
   version=1)`. Within v1 only additive changes. Reading operations run in parallel,
   writes are serialized per router. Reason: several modules (firmware, self-healing, time
   Machine) call at the same time; a router should never see two writes at the same time.
7. **Version metadata** `BackupRecord` (= version, alias `VersionRecord`) with
   `BACKUP_METADATA_VERSION = 1` and migration chain (`METADATA_MIGRATIONS`); newer version
   ⇒ `BackupMetadataError`. **Addendum A/B:** The core has **index and bytes**
   (`VersionStore`); the provider only creates and analyzes artifacts. New fields:
   `last_seen_at`, `status`, `error_class`, `fetch_method`, `content_hash`, `uci_hash`,
   `protected`, `note` (≤ 500 characters, replaces `label`), `artifacts`
   {`archive`|`uci`|`inventory`: `ArtifactRef`}. `sha256` (archive) and `size_bytes`
   (Sum) are derived properties. New reason `release_change`.
8. **Provider interface** `ConfigBackupProvider` (Protocol, runtime_checkable), exactly one
   Provider, second ⇒ `ProviderConflictError`. No dummy provider in production code.
   Methods: `supported`, `async_probe`, `async_capture`, `async_collect`, `async_validate`,
   `async_compare`, `async_detect_drift`, `async_prepare_restore`, `async_execute_restore`.
   Each method gets a `ProviderContext` (area bound reader
   `read(version_id, kind)`, registry read access, installation key). No export,
   no deletion, no events in the provider.
9. **Central Guard** `ActionGuard` is the only place that has a `WriteAuthorization`
   (one-time, bound to router + action + binding checksum, with expiration). Who
   (version storage, provider), calls `guard.consume(authorization, ...)` beforehand
   (Ledger, synchronous). The guard only accepts a `VerifiedActor` (new against `hass.auth`
   checked, threat model in the contract, section 6.1).
   **Addendum D:** synchronous decision `authorize(action, router_id, actor, …) ->
   AuthorizationDecision(state approved|denied|pending, audit_id, authorization |
   approval_request, reason)`. Aktionen: `backup`, `protect`, `drift_ack`, `export`,
   `delete`, `prune`, `restore`, `adopt`, `acl_deploy`, plus `<modul>.<aktion>` above
   `register_action`, `installation_key_reset`.
10. **Events and Audit** `CoreEvent`, two rings (general 1000, security 500, 90 each
    days), persisted, queryable on the bus as `openwrt_router_core_event` (masked).
    by router, type, time slot, correlation ID, ring. A central masking
    (`core_masking`) for audit, bus and diagnostics. Only the core sends core types, including the
    from provider results.
    **Addendum G:** Types from `config-manager` 9.1 (assignment in the contract, Section 15),
    Dedup area `(router_id, type, dedup_key)` with repeat counter, cooldown for
    Error 24 hours, payload without values. Types that require auditing are always written.
11. **Fault classes** under `ConfigApiError(HomeAssistantError)` with stable `code`.
    **Addendum C:** each carries a `error_class` (`ErrorClass`, contains the eleven classes
    from `config-manager` 12.2).
12. **Stores** (later step): `openwrt_router.router_registry`,
    `openwrt_router.config_catalog` (version index + drift confirmations),
    `openwrt_router.audit`, `openwrt_router.installation_key`, each version 1 with
    Migrate function from day one.
13. **Expansion points** for Security Intelligence, Network Intelligence, Network Time
    Machine, Firmware Lifecycle, Self-Healing (examples in contract, section 17).
14. **Version storage (Addendum A).** `hass.config.path("openwrt_router",
    "config_backups", <router_id>)`, Ordner 0700, Dateien 0600, atomar über `.partial` +
    Rename, index entry last, all file I/O in executor. `sweep()` at startup:
    Delete `*.partial`, indexless files older than 1 hour after `orphaned/`, index entries without
    Mark file as `missing`. Limits 50 MB per router, 250 MB total. Dedup only for
    `scheduled`/`drift` against the latest usable version of the same `backup_type` and
    Status (Contract 7.4): Hit only sets `last_seen_at`, result `created=False`.
    Modules only see the read view `VersionReadView`; Only the core does retention
    (`RetentionPolicy` from module).
15. **Drift confirmation and installation key (Addendum E).** `DriftAck(router_id,
    drift_id, state acknowledged|known, actor, ts, note, version_id)` in the catalog store;
    Base: explicit > latest `known` confirmation > latest usable version. 32 random
    Bytes in `.storage`, read via `async_get_installation_key()`, never in audit, bus or
    Diagnosis. Never quietly recreated: State `lost` ⇒ Error, Event, Repair Issue; newer
    Key only via `installation_key_reset`, then re-baseline.
16. **Export is critical (Addendum 2.1).** Critical does not mean “application + admin approval”.
    “writes”: Export only reads, but discloses all router secrets in plain text. Just
    Admin user, one release per download, audited. Process `async_request_export` ⇒
    `async_approve` ⇒ `async_export_backup(approval_id, actor=…)`.
17. **No proprietary encryption in phase 1 (Addendum 2.2).** `StorageRef.storage_format`
    (`plain-v1`) plus `encrypted: bool`. An unknown format ⇒
    `UnsupportedStorageFormatError`. Protection: 0700/0600 and HA backup encryption.
18. **Restore in phase 1 only check (Addendum 2.3).** Dry Run, Compatibility, Preview and
    Export. `async_request_restore` / `async_execute_restore` remain in the contract, but throw
    `CapabilityUnavailableError(config.restore)`, as long as the provider `config.restore` is not
    reports. Later: Restore at UCI level with rollback.
19. **Option `config_backup_enabled` (Addendum 2.4).** Switches the `config.*` capabilities
    and the ACL level. The tiered ACL is **only offered** per capability; on the router
    is only written after the user has given individual approval (`acl_deploy`, critical).
    Just documented in this step.

### 2.1 Small decisions when designing [architect]

- All data classes `frozen=True, kw_only=True, slots=True`: new fields never move
  Positional arguments (additive change remains compatible).
- “Backup” and “Version” are the same. Identification remains `backup_id` (`bkp_…`),
  `BackupRecord.version_id` is an alias, `VersionRecord = BackupRecord`.
- The protocols are at the end of `core_models.py` (the order mentions exactly three
  type modules).
- Binding checksums (`binding_checksum(...)`) per action: `protect` (version_id,
  protected), `drift_ack` (router_id, drift_id, state), `export` (version_id, artifact),
  `delete` and `prune` (sorted IDs), `restore` (`plan.checksum`), `adopt` (entry_id,
  orphan_router_id), `acl_deploy` (router_id, ACL checksum), `installation_key_reset`
  (last `installation_key_id`), `backup` unbound. Each `consume` attempt consumed
  the authorization, even a failed one.
- `RestorePlan.checksum` is a calculated property over the **unmasked** content
  (otherwise two plans that only differ in the WiFi key would have the same amount).
- `async_actor_from_context` is `async` (the user comes from `hass.auth.async_get_user`).
  Sequence: `user_id` ⇒ user, otherwise `module` ⇒ module, otherwise `parent_id` ⇒ automation,
  otherwise system. Only an active, non-system-generated admin user is `is_admin`;
  Guard and API check this again with every call (`async_verify_actor`).
- Deletion by users/modules is **critical** (two-stage); protected versions ⇒
  `VersionProtectedError`. Retention runs as a separate action `prune` (mutating, only the
  Core as a system, according to `plan_retention`; protected and the latest usable version
  always remain). This solves the earlier question F1.
- Admin users only (`ADMIN_USER_ONLY_ACTIONS`): `protect`, `drift_ack`, `export`,
  `adopt`, `acl_deploy`, `installation_key_reset`. `backup` may admin users,
  Automations, modules and system; a user without an admin is not allowed to mutating or
  critical action.
- `CoreEvent.type`, `CapabilityStatus.capability`, `WriteAuthorization.action` are `str`
  (values from the enums or module names under a registered prefix) so that a Store
  Types from a newer minor version can be loaded.
- `CapabilityStatus.reason` is `str`: standard codes from `CapabilityReason` (new:
  `disabled`, `not_probed`), providers are allowed to add `provider:<code>`.
- `ChangeKind.MODIFIED` is called `changed` for `config-manager`; `REORDERED` new.
  `ConfigChange.area`/`risk` are strings (classification of the provider).
- `async_validate_backup` returns the updated `BackupRecord`.
- `mask_secrets` leaves `None` and `bool` standing (absence is no secret) and masked
  everything else, including empty strings. `contains_secrets` is exempt from masking.
- Deadlines: `APPROVAL_TTL` 15 min, `WRITE_AUTHORIZATION_TTL` 5 min, `ROUTER_LOCK_TIMEOUT`
  5 min, `ACTOR_VERIFICATION_TTL` 60 s, `FAILURE_EVENT_COOLDOWN` 24 h,
  `ORPHAN_SWEEP_MIN_AGE` 1 h.

### 2.2 Revision after review and comparison with `config-manager`

The complete list (breaking/additive, field and signature level) and the decision
Each of the 14 points of `config-manager` are in the contract, section 19. The most important ones
Lines:

- **Actors:** `VerifiedActor` instead of familiar `Actor.is_admin`; Threat model in
  Contract 6.1. Redeeming a release only by the applicant.
- **Bytes:** Modules only see `VersionReadView`; Providers read about you
  area-bound `ArtifactReader(version_id, kind)`; Locators are simple
  File names with `realpath` check.
- **Dedup, Retention, Delete:** pure functions `dedup_candidate`,
  `should_deduplicate`, `plan_retention`, `validate_deletion` are already laying down the rules today
  fixed.
- **Events:** two rings, range `(router_id, type, dedup_key)`, repeat counter,
  Audit mandatory types, core-only namespaces.
- **Drift and Key:** Basic Rules, `DriftAck.version_id`, States of the
  Installation key, `installation_key_reset`, Re-Baseline, `not_comparable`.
- **Provider:** `ProviderContext` in each method; Snapshot format `uci_normalized` v1 from
  `config-manager`; Hashes only from the provider.
- **Queue:** Place → Router Lock → authorize → fetch → put down.
- **Masking:** an implementation (`core_masking`), superset of Core and
  `config_mask`/`config_const`.

---

## 3. Module division and dependencies

| Module | Content | Status | depends on |
|---|---|---|---|
| `core_masking.py` | which has masking: names, context rules, archive paths, HMAC digest, free text, `mask_secrets`, `mask_for_output` (pure, without HA) | **built** | `const` |
| `core_errors.py` | `ErrorClass`, `ConfigApiError` + 27 subclasses | **built** | `core_masking`, `homeassistant.exceptions` |
| `core_models.py` | Constants, Enums, Dataclasses, `VerifiedActor`, `WriteAuthorization`, pure helpers (policy, redeem, dedup, retention, base), Protocols | **built** | `const`, `core_errors`, `core_masking`, `mac_utils`, `net_events.Severity` |
| `router_identity.py` | Build identity and fingerprint from `coordinator.data`, determine status | **built** (part 1) | `core_models` |
| `capabilities.py` | Capability derivation from `coordinator.data`/API flags, signature, sample occasion; `rf.*` from the distributed ACL (1.44) | **built** | `core_models` |
| `router_registry.py` | `RouterRegistry` (Store `router_registry`, Lookup, Adoption, Option, Observed ACL, Module Detectors) | **built** | `router_identity`, `capabilities`, `core_audit`, `core_guard` |
| `core_guard.py` | `ActionGuard` (check actor, policy, approvals in memory, minting the `WriteAuthorization`, ledger, `consume`) | **built** (part 2) | `core_models`, `core_audit` |
| `core_audit.py` | two audit rings, store `audit`, dedup/cooldown/repeat counter, bus event, `events()`, `subscribe()` | **built** (part 1) | `core_models`, `core_masking` |
| `core_store.py` | Store store with `.bak`/reconstruction, `private`/`atomic_writes` | **built** | `homeassistant.helpers.storage` |
| `version_store.py` (previously `core_versions.py`) | `VersionStore` (index in store `config_catalog`, files, locator check, sweep, limits, drift acks, archive for `removed/`) | **built** | `core_models`, `core_audit` |
| `core_security.py` | `SshPinRegistry` (Store `ssh_host_keys`, per router), `SecurityActions` (ACL Distribute, `ssh_pin_confirm`, `ssh_pin_reset`) | **built** (1.44) | `core_models`, `core_guard`, `acl_provisioning`, `api` |
| `config_api.py` | `ConfigurationManager` (fleet queue, locks, provider calls with `ProviderContext`, storage, installation key and repair issue) | **built** (part 2) | all of the above |
| `enterprise_core.py` | Lifecycle: lazy getter, setup/unload per entry, flush, archive on remove | **built** | all of the above |

Direction: only from bottom to top; `core_models` does not import any service. `api.py` and
`coordinator.py` are only referenced under `TYPE_CHECKING`. No core module calls
the router; Providers get `RouterConnection.api`.

---

## 4. Splitting with `config-manager`

| Topic | Core (this series) | `config-manager` (Provider) |
|---|---|---|
| Router ID, Identity, Registry, Adoption | yes | no, only reads `RouterRecord` |
| `config.*` Capabilities | decides **when** to rehearse; Option `config_backup_enabled` | delivers `async_probe(conn, ctx)` with all `config.*`, even unavailable |
| Index (`BackupRecord`, History, Links, Validation, Protection, Note, Warnings) | **owns** | supplies `VersionMeta` (with `warnings`), `ValidationInfo` |
| Bytes (file, limits, sweep, `removed/`, export, delete) | **owns** (`VersionStore`) | delivers `ArtifactPayload`s, reads about `ctx.read(version_id, kind)` |
| Dedup | Rules and execution atomically when discarding | calculates `content_hash`/`uci_hash` (he only) |
| Drift Confirmations, Base, Installation Key | **owns** (including loss and reset) | read about `ProviderContext` |
| UCI Snapshot (`uci_normalized` v1), Diff, Drift, Restore Plan | calls, checks, audits | implemented |
| Restore execution | Phase 1 locked | only when he reports `config.restore` |
| Retention | runs `prune` after `plan_retention`, keeps protected and latest usable version | supplies `RetentionPolicy` |
| Write permissions | coins `WriteAuthorization`, Ledger | calls `guard.consume()` before router write |
| Events, Audit, Bus | generates all `CoreEvent`s (also from provider results), Dedup and Cooldown | reports results, not events; own types only under their own prefix |
| Masking | `core_masking`, which is an implementation | imported `core_masking`; Secret digests with the installation key |
| Router I/O | none | only via `conn.api`; new ubus/SSH calls come as methods in `api.py` (iron rule) |
| Locks, queue | Fleet queue and lock per router for each write operation | no need for your own router locks |
| Tiered ACL, SSH pinning (with confirmation), panel container "Enterprise" | **built** (1.44, Section 8) | attaches subtab; SSH only via `ctx.async_ssh_run_pinned` |

---

## 5. Migration path

- **Lazy:** When setting up an entry, the registry asks `router_id_for_entry`. Missing one
  Entry in the store, `default_router_id(entry_id)` is entered; Status `unverified`
  until the first successful poll.
- **Deterministic, without router contact:** The ID only depends on the `entry_id`. He goes
  Store lost, the same IDs are created again (except adopted ones; the adoption is in the
  Audit log and can be repeated).
- **Idempotent:** Multiple setup, reboot, canceled migration result in the same ID.
- **Never merge:** Duplicate fingerprints ⇒ `duplicate_suspected` + event, none
  automatic merging. Adoption only upon express order.
- **No config entry version bump**, no change to device or entity IDs.
- Existing entries do not need a step; an entry in `setup_retry` gets its ID
  immediately, the identity remains `unverified`.
- Version storage: new, there is nothing to migrate. `StorageRef` without `storage_format`
  reads as `plain-v1`.

---

## 6. Performance budget

- **0 new router calls per poll.** Identity and capabilities only read `coordinator.data`.
  Samples (`async_probe`) only during setup, after ACL redistribution and firmware change.
- Per poll: create a signature (a hash over a few fields, O(Interfaces)); Reassessment only
  Change. Identity comparison during the first poll and when `router_info` was re-fetched
  (every 10th poll).
- Stores: delayed saving (Registry 30 s, Audit 60 s), catalog immediately after each
  Write operation (index last), flush at last unload.
- File I/O only in the executor; Sweep once at startup, O(files).
- Memory: maximum 50 MB per router, 250 MB total; Exceeding ⇒
  `ArtifactTooLargeError` or `StorageFullError`, nothing is written.
- Audit rings maximum 1000 (general) + 500 (security) entries; Bus events only for
  Core events, not ever poll; Repeated errors are not fired for 24 hours, only counted.
- Backups fleet-wide one after the other (`FLEET_BACKUP_CONCURRENCY` = 1).
- Backups, Drift, Diff only run on request or according to a schedule, never in the poll path.

---

## 7. Test plan (16 cases)

| # | case | Checks | File | Stand |
|---|---|---|---|---|
| 1 | Stable ID when changing IP | same entry, new host ⇒ same `router_id`; newly created entry ⇒ new ID + adoption candidate | `test_router_registry.py` | later (based on `default_router_id` tested) |
| 2 | Hostname change | ID remains, status `confirmed`, no event except `identity_changed` info | `test_router_identity.py` | later |
| 3 | Dual Identities | two entries with the same MACs ⇒ both `duplicate_suspected`, event, no merge | `test_router_identity.py` | later |
| 4 | Factory reset | Host name “OpenWrt”, same MACs/board ⇒ ID remains, `confirmed`, Event info | `test_router_identity.py` | later |
| 5 | Migration of existing entries | Entry without store line ⇒ standard ID, idempotent, without router call | `test_router_registry.py` | later |
| 6 | Backup via central API | `async_create_backup` ⇒ Guard ⇒ `async_collect` ⇒ `async_put_version` with valid authorization; Dedup hits ⇒ `created=False`, only `last_seen_at` | `test_config_api.py`, `test_core_versions.py` | later |
| 7 | Version history | List newest first, `since`/`limit`; Metadata migration chain | `test_core_models.py` (chain), `test_core_versions.py` | **partially built** |
| 8 | Backup Integrity | checksum/size, `corrupt`/`missing`, sweep; invalid metadata ⇒ `BackupMetadataError`; unknown format ⇒ `UnsupportedStorageFormatError` | `test_core_models.py`, `test_core_versions.py` | **partially built** |
| 9 | API versioning | v1 ok, v2/bool ⇒ `ApiVersionError` with supported versions | `test_core_models.py` | **built** |
| 10 | Missing Capabilities | without provider `no_provider`; Option off ⇒ `disabled`; `require_capability` ⇒ `CapabilityUnavailableError`; Restore locked in phase 1 | `test_capabilities.py`, `test_config_api.py` | later |
| 11 | Unauthorized Restore/Export | Module/Automation may not approve and may not export; fake `is_admin` ineffective; only the applicant redeems; without approval ⇒ `ApprovalRequiredError`; Authorization one-time/bound/expiring | `test_core_models.py`, `test_core_contract_hardening.py` (Policy, Redeem, Ledger), `test_core_guard.py` | **partially built** |
| 12 | Router offline during backup | `RouterUnavailableError` (retryable), event `backup_failed` once every 24 hours, then `backup_recovered` | `test_config_api.py` | later |
| 13 | Parallel access | Read in parallel, write serialized per router, second write process ⇒ `OperationInProgressError` | `test_config_api.py` | later |
| 14 | Event/Audit Capture | each operation creates a masked event; Dedup area, rings, audit requirement; Query by time window/correlation | `test_core_models.py`, `test_core_contract_hardening.py`, `test_core_masking.py`, `test_core_audit.py` | **partially built** |
| 15 | Unload/Restart | Flush on last unload, load after reboot, sweep, orphan, remove ⇒ `removed/` | `test_enterprise_core.py`, `test_core_versions.py` | later |
| 16 | Backwards compatibility | Device/entity IDs, `entry.unique_id`, config entry version unchanged; old metadata can be migrated | `test_enterprise_core.py`, `test_core_models.py` | later |

Built in this step (429 tests, one skipped on Windows):

- `tests/test_core_models.py` (110): Round trips `BackupRecord` (full and
  minimal)/`Actor`/`CoreEvent`/`DriftAck`/`StorageRef`/`ArtifactRef`, derived fields,
  Note length, metadata version rejection and migration chain, invalid fields, unique
  Error codes with `error_class`, the eleven error classes from `config-manager`, storage format,
  `WriteAuthorization` (unique, deviation, process, not directly constructible),
  Policy tables, `binding_checksum`, `AuthorizationDecision`, router ID pinned,
  Capability name, plan checksum, protocols `runtime_checkable`.
- `tests/test_core_masking.py` (166): the 14 names reported by `config-manager`
  both masking functions, each `SECRET_OPTION`, context names, CamelCase and
  Additions, readable names, archive paths, digest, free text (secrets gone, IDs remain),
  Data classes, `bytes`, exceptions, markers, cycles, no import from `config_*`.
- `tests/test_core_contract_hardening.py` (153): Review findings 1-3, 4, 6, 9, 10, 12, 13,
  15, 16 and the coordinator's points (queue, `VersionMeta` rules, base,
  Installation keys, drift events, provider signatures, snapshot format).
  The symlink breakout test only runs on POSIX.

---

## 8. Order of next steps

1. `core_audit.py` + `core_guard.py` (no router dependency, easy to test).
2. `core_versions.py` (`VersionStore`, file system only, testable with `tmp_path`).
3. `router_identity.py` + `capabilities.py` (pure, from Fixture-`coordinator.data`).
4. `router_registry.py` + Store `router_registry`.
5. `config_api.py` (`ConfigurationManager`, Locks, Installation Key) for one
   **Test** provider.
6. `enterprise_core.py` + wiring in `__init__.py` (isolated try/except setup like
   Client Engine), Diagnostics section, option `config_backup_enabled` in the options flow.
7. Integration with the real provider from `config-manager`.
8. Later, depending on your own plan (Addendum H):
   - Tiered rpcd ACL in `acl_provisioning.py`, rights per capability, only offered, never
     automatically written: `"cgi-io": ["backup"]`; `uci` reading area for network,
     wireless, firewall, dhcp, system, dropbear, uhttpd, rpcd, ddns, sqm, usteer, mwan3,
     upnpd, openvpn; `"ubus": {"rpc-sys": ["packagelist"]}`. Write only after approval
     (`acl_deploy`), then new samples.
   - TOFU pinning of SSH host key for config path only.
   - Empty panel navigation container “Enterprise” with subtab hook, only after merge
     from 1.43.0.
   - Restore at UCI level with rollback (own plan, own release).

---

## 9. Risks

- Two sessions on the same files: `config-manager` needs new methods in `api.py`;
  this plan does not touch on `api.py`. Coordinate the order via the master.
- `uuid5` via `entry_id`: A user who restores entries from HA via backup restore,
  gets the same `entry_id`s and therefore the same router IDs (wanted).
- Masking is name and pattern based: A secret under a neutral key in
  an unknown format will not be recognized. Providers deliver structured data
  (`uci_normalized` v1, secrets as HMAC markers only), diff values are via
  `is_secret_option` checked, events only carry IDs and counters.
- Private Sentinels and the Ledger protect against errors and foreign actors, not against one
  Module that intentionally imports private helpers (Threat Model, Contract 6.1).
- Plain text archives on the HA disk (phase 1 without own encryption): Protection only via
  File permissions and HA backup encryption. Anyone who reads the HA record reads this
  Router Secrets Therefore export critical and folder not under `www`.
- `.storage` installation key ends up in HA backups. It only protects digests, not them
  Archives.

---

## 10. Open questions

- **F1** ~~Delete critical or mutating?~~ Solved: `delete` critical, `prune` for the
  Retention (Section 2.1).
- **Q2** Is a `pre_restore` backup mandatory before every restore? Recommendation: yes; it fails,
  the restore is aborted. (Only affects the later restore phase.)
- **F3** ~~Storing the bytes at the provider?~~ Solved by Addendum A (Core).
- **F4** Serial number: not requested today. Only possible with an existing call
  she delivers; otherwise `serial=None` remains.
- **F5** Are automations allowed to create backups (mutating, logged as `automation`)?
  Implemented: yes. They are never allowed to approve, export, protect and confirm drift.
- **Q6** ~~Does a `failed` version (without artifacts) count in the index?~~ Decided: yes, with that
  There are errors in history; Size 0. She never participates in the Dedup.
- **F7** ~~Can a module call `async_put_version` directly?~~ Decided: yes, with its own
  `backup` authorization (get first, then authorize).
- **Q8** Are token-based clients allowed to share? A HA-`Context` only carries `user_id`; the
  Refresh token type (`normal`, `system`, `long_lived_access_token`) is only over HTTP/WS
  known, but not for service calls. Status: every active, not system-generated
  Admin user is allowed to share.
