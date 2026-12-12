[English](configuration-api-v1.en.md) · [Deutsch](configuration-api-v1.md)

# Configuration API v1 – Contract

<!-- Ablage: docs/dev/configuration-api-v1.md · Plan: docs/plans/2026-11-17-enterprise-core.md
     Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens in diesem Dokument. -->

This contract describes how modules (first `config-manager`, later Security
Intelligence, Network Intelligence, Time Machine, Firmware Lifecycle, Self-Healing) with the
Speak Enterprise Core. Code, docstrings and identifiers are in English, this text is in German.

Status: 1.44.0 (2026-11-18). Revised after review (Critic) and comparison with
`config-manager`. All changes from commit `5c9d248` are in section 19, published by
1.44.0 from #65.

## 0. Status: what exists as code and what comes later

| part | Module | Stand |
|---|---|---|
| Constants, Enums, Dataclasses, Pure Helpers (Policy, Dedup, Retention, Base), `VerifiedActor`, `WriteAuthorization`, Protocols | `core_models.py` | **Code, tested** |
| `ErrorClass`, `ConfigApiError` + 27 subclasses | `core_errors.py` | **Code, tested** |
| The one masking: `mask_secrets`, `mask_for_output`, `redact_text`, `is_secret_key`, `is_secret_option`, `is_secret_path`, `secret_digest_factory` | `core_masking.py` | **Code, tested** |
| `async_get_configuration_api(hass, version=1)`, `ConfigurationManager` (Queue, Locks, Drift, Export, Delete, Retention, Samples) | `config_api.py` | **Code, Tested** (Part 2) |
| `ActionGuard` (implementation of `ActionGuardProtocol`, with ledger) | `core_guard.py` | **Code, Tested** (Part 2) |
| `VersionStore` (implementation of `VersionStoreProtocol`) incl. installation key and GFS storage | `version_store.py` | **Code, Tested** (Part 2) |
| Test provider (only for tests, no router call) | `tests/core_test_provider.py` | only under `tests/` |
| `RouterRegistry`, Identity, Capability Derivation | `router_registry.py`, `router_identity.py`, `capabilities.py` | **Code, Tested** (Part 1) |
| Two Audit Rings, Bus Event, Dedup | `core_audit.py` | **Code, Tested** (Part 1) |
| Store store with `.bak` and reconstruction (common helper for registry and audit) | `core_store.py` | **Code, Tested** (Part 1) |
| Life cycle, wiring in `__init__.py` (Setup, Unload, Remove; each hook in its own try/except) | `enterprise_core.py` | **Code, Tested** (Part 1) |
| Option `config_backup_enabled` (default off, section 5), installation key repair issue | `config_flow.py`, `router_registry.py`, `config_api.py` | **Code, tested** (1.44.0) |
| Tiered ACL v9 as Offering, Distribute Across Core (`acl_deploy`), Get ACL at Startup (`ensure_acl_respecting_offer`) | `acl_provisioning.py`, `core_security.py` | **Code, tested** (1.44.0) |
| SSH host key pins per router (Store `ssh_host_keys`), `ssh_pin_confirm`, `ssh_pin_reset`, `ProviderContext.async_ssh_run_pinned` | `core_security.py`, `api.py` | **Code, tested** (1.44.0) |
| `rf.*` from the distributed ACL; Capability detectors of the modules (section 17.1) | `capabilities.py`, `router_registry.py` | **Code, tested** (1.44.0) |
| Panel container “Enterprise” | Frontend | **Code** (1.44.0; Register subtabs modules) |
| Backup engine (provider) | `config-manager` | not included: all `config.*` are `unavailable` until a provider is installed |

Everything that is “later” is here as a **signature**. The signatures are in protocols
`core_models.py` committed; A provider or module can already do this today
program and test with your own test doubles. The pure rules (who is allowed to do what, which ones
Version is deduplicated, which deletes the retention, which basis applies) are already today
as functions in code; the later implementation calls exactly these functions.

Import for modules:

```python
from custom_components.openwrt_router.core_models import (
    Actor, BackupReason, Capability, ConfigRef, GuardedAction, ProviderContext, ...
)
from custom_components.openwrt_router.core_errors import (
    ConfigApiError, ErrorClass, CapabilityUnavailableError, ...
)
from custom_components.openwrt_router.core_masking import mask_for_output, is_secret_key
```

## 1. Terms

| term | Meaning |
|---|---|
| version = backup | A secured configuration of a router. Identifier `backup_id` (`bkp_<32 hex>`), alias `version_id`. Type `BackupRecord`, alias `VersionRecord`. |
| Artifact | A file of one version: `archive` (sysupgrade archive), `uci` (normalized UCI snapshot), `inventory` (package list, board data). |
| Index | Metadata of all versions in the store `openwrt_router.config_catalog`. Belongs to the core. |
| Providers | The one module that fetches and analyzes artifacts from the router (`config-manager`). |
| Critical Action | Requires application + approval by an admin user. **Critical does not mean “writes”**: Export reads only, but is critical because it outputs all secrets in plain text. |
| Binding checksum | Checksum to which a release/authorization is tied (Section 6.6). |
| `VerifiedActor` | A `Actor` that the core has just checked against `hass.auth` (Section 6.2). The guard only accepts him. |
| Ledgers | List of `WriteAuthorization` IDs issued by the guard; `consume` only accepts IDs from it. |
| base | The version against which drift is measured (Section 11.2). |

## 2. Versioning and access

```python
CONFIGURATION_API_VERSION = 1
CONFIGURATION_API_MIN_VERSION = 1
SUPPORTED_API_VERSIONS = (1,)
PROVIDER_API_VERSION = 1
SUPPORTED_PROVIDER_API_VERSIONS = (1,)
BACKUP_METADATA_VERSION = 1

async def async_get_configuration_api(
    hass: HomeAssistant, version: int = 1
) -> ConfigurationApiProtocol: ...          # später, config_api.py

def ensure_supported_api_version(version: int) -> int: ...   # Code
```

- `SUPPORTED_API_VERSIONS` applies to consumers of the API, `SUPPORTED_PROVIDER_API_VERSIONS`
  for `ConfigBackupProvider.provider_api_version`. A provider with a different version will
  at `register_provider` rejected with `ApiVersionError`.
- Within v1 only **additive** changes: new optional fields with default value, new
  Enum values in **non-persisted** enums, new event types, new capability names, new
  Methods. All data classes are `kw_only`, so new fields do not move any
  Positional arguments.
- **New value in a persisted enum is not additive.** Persisted (via
  `from_dict` read) are `ActorKind`, `BackupType`, `BackupReason`, `VersionStatus`,
  `ErrorClass`, `ValidationStatus`, `DriftAckState`, `Severity`, `EventResult` and the
  Artifact Key (`ArtifactKind`). An older core would have a new value as
  `BackupMetadataError` reject. A new value therefore increases `BACKUP_METADATA_VERSION`
  (or `CORE_STORE_VERSION` for audit and drift confirmations) and brings in a migration
  `METADATA_MIGRATIONS` with.
- A consumer must enter unknown values in `str` fields (`CoreEvent.type`,
  `CapabilityStatus.capability`/`reason`, `ApprovalRequest.action`).
- Unknown version (also `True`, `0`, `"1"`) ⇒ `ApiVersionError` with
  `details["supported_versions"]`.

```python
try:
    api = await async_get_configuration_api(hass, version=1)
except ApiVersionError as err:
    _LOGGER.warning("Configuration API unavailable: %s", err.to_dict())
    return
```

## 3. Identifiers

| prefix | Meaning | Generation |
|---|---|---|
| `rtr_` | Routers | `default_router_id(entry_id)` = `"rtr_" + uuid5(ROUTER_ID_NAMESPACE, entry_id).hex`; after adoption the old ID |
| `bkp_` | Version | `new_id(BACKUP_ID_PREFIX)` (random, cannot be derived from time) |
| `evt_` | Audit entry | `new_id` |
| `apr_` | Release request | `new_id` |
| `pln_` | Restore plan | `new_id` |
| `wau_` | WriteAuthorization | only the guard |
| `vac_` | Audit of an actor (`VerifiedActor.verification_id`) | only `async_verify_actor` |
| `cor_` | Correlation ID | `new_id`, free from caller |

`ROUTER_ID_NAMESPACE = 5fc97c09-217a-4ccb-af32-d954b049fecf` never changes.
`is_valid_id(value, prefix)` checks the format (`<prefix><32 hex klein>`).
`installation_key_id(key)` (16 hex) is the public, non-secret identifier of a
Installation key (Section 11.3).

### 3.1 Reserved prefixes and namespaces

A test (`test_core_followup_b7_contract.py`) checks that every constant is here.

| Prefix/Value | Type | Who owns it | constant | Rule |
|---|---|---|---|---|
| `rtr_`, `bkp_`, `evt_`, `apr_`, `pln_`, `wau_`, `vac_`, `cor_` | Identifiers (§3) | Core | `*_ID_PREFIX` | only assigned by the core (`cor_` also by the caller) |
| `-` | Fleet identifier (§4.1) | Core | `FLEET_ROUTER_ID` | never a router ID |
| `usr_` | User pseudonym in the bus event (§12.1) | Core | `ACTOR_PSEUDONYM_PREFIX` | only in the bus payload and in the diagnostics |
| `mac_`, `ipa_`, `hst_`, `ssd_`, `bss_`, `cli_` | Identification pseudonyms (§13) | Module (with its own key) | `IDENTIFIER_PSEUDONYM_PREFIXES` | `pseudonymise_identifier` |
| `router.`, `configuration.`, `security.`, `core.` | Event namespaces (§12.3) | Core | `CORE_EVENT_NAMESPACES` | `emit` of a module ⇒ `ValueError` |
| `security_center.`, `net_diagnostics.`, `wifi_rf.`, `self_healing.` | Event prefixes of known modules (§17.1) | the named module | `MODULE_EVENT_PREFIXES` | no other module registered under it |
| `transport.`, `data.`, `stream.`, `pkg.` | Capability namespaces of the core (§5) | Core | `CORE_CAPABILITY_NAMESPACES` | no detector is allowed to report them |
| `config.` | Capability namespace of the provider (§5) | Providers | `CONFIG_CAPABILITY_NAMESPACE` | only via `async_probe` |
| `security.`, `diag.`, `rf.` | Capability namespaces of the modules (§17.1) | `security_center`, `net_diagnostics`, `wifi_rf` | `MODULE_CAPABILITY_NAMESPACES`, `RESERVED_NAMESPACES` | Core doesn't award anything there except `rf.txpowerlist`, `rf.survey`, `rf.scan` (`CORE_OWNED_MODULE_CAPABILITIES`) |
| `log.` | shared capability namespace | each module (as its of a prefix) | `RESERVED_NAMESPACES` | Core doesn't award anything there
| `<modul>.` | Action names (§6.3) | the module | `register_action` | Name must start with `<modul>.`; no core namespace, no `GuardedAction` |
| `core` | Key owner (§11.5) | Core | `CORE_KEY_OWNER` | no module is called that |
| `rebaseline:` | Prefix of a `drift_id` when re-baselining is permitted (§11.3) | Core | `REBASELINE_DRIFT_PREFIX` | only from the Core |

## 4. Identity and Registry

```python
class RouterRegistryProtocol(Protocol):
    def get(self, router_id: str) -> RouterRecord: ...            # RouterNotFoundError
    def get_by_entry(self, entry_id: str) -> RouterRecord: ...    # RouterNotFoundError
    def find(self, router_id: str) -> RouterRecord | None: ...
    def list(self, *, include_orphaned: bool = False) -> tuple[RouterRecord, ...]: ...
    def capabilities(self, router_id: str) -> Mapping[str, CapabilityStatus]: ...
    def has_capability(self, router_id: str, capability: str) -> bool: ...
    def require_capability(self, router_id: str, capability: str) -> None: ...
    def adoption_candidates(self, entry_id: str) -> tuple[AdoptionCandidate, ...]: ...
    async def async_adopt(self, entry_id: str, orphan_router_id: str, *, actor: Actor) -> RouterRecord: ...
```

`async_adopt` rechecks `actor` against `hass.auth` (Section 6.2); just an admin user
is allowed to adopt.

`RouterRecord`:

| field | Type | Meaning |
|---|---|---|
| `identity` | `RouterIdentity` | ID, Entry, Hostname, Host/Port, MACs, Model, Board, Firmware, Role, APs, Interfaces, `fingerprint`, `identity_flags`, derived `status` |
| `state` | `RecordState` | `active` / `orphaned` |
| `connection` | `ConnectionInfo` | host, port, protocol, transport (`ubus`/`ssh_fallback`/`unknown`), never access data |
| `reachability` | `RouterReachability` | `online`/`offline`/`unknown`, last success/attempt time |
| `firmware` | `FirmwareInfo` | distribution, version, revision, target, kernel, architecture, board_name, package_manager |
| `capabilities` | `Mapping[str, CapabilityStatus]` | Section 5, read-only (`MappingProxyType`) |
| `registered_at`, `orphaned_at`, `adopted_at` | `datetime \| None` | UTC |
| `previous_entry_ids` | `tuple[str, ...]` | Entries before an adoption |
| `router_id`, `entry_id` | Properties | `entry_id` is `None` while orphaned |

Identity: `RouterIdentity.identity_flags: frozenset[IdentityFlag]` holds **all** doubts
at the same time (`unverified`, `changed` = hardware replacement suspected, `duplicate_suspected`). The
Property `status: IdentityStatus` is derived from this
(`primary_identity_status`): `changed` before `duplicate_suspected` before `unverified`; none
Flag = `confirmed`. IP or hostname change never changes the ID; nothing becomes automatic
merged.

Orphaned records remain for adoption and history, but not indefinitely (Review PR
#55, point 6). With every core load, only if entries AND version storage are known
(`RouterRegistry.prune_orphans`): without versions after `ORPHAN_RETENTION_DAYS` (90) days
forget; forget; via `MAX_ORPHANED_RECORDS` (64) the oldest, those without versions go first.
A record whose entry (or previous entry) still exists is never deleted.
Every delete counts (`orphans_forgotten_aged`/`_capped`), logs and audits
`router.forgotten`; missed runs count `orphan_prune_skipped`. Falls when unloading
the runtime state of the entry is gone (`release_entry`, counter `runtimes_released`).

```python
record = api.registry.get_by_entry(entry.entry_id)
if IdentityFlag.DUPLICATE_SUSPECTED in record.identity.identity_flags:
    return  # nichts automatisch tun, auch wenn status "changed" zeigt

for cand in api.registry.adoption_candidates(new_entry_id):
    _LOGGER.debug("candidate %s, %d shared MACs", cand.router_id, len(cand.matched_macs))
# nur auf ausdrücklichen Befehl eines Admin-Benutzers:
await api.registry.async_adopt(new_entry_id, cand.router_id, actor=admin_actor)
```

### 4.1 Fleet ID `-` (`FLEET_ROUTER_ID`)

`FLEET_ROUTER_ID = "-"` (`core_models`, re-exported from `core_guard`;
`is_fleet_router_id(value)`) stands for “the entire fleet” or “no known router”:
`installation_key_reset` is authorized with `router_id = "-"`, and a rejection for one
unknown router or version ID is audited under `-` (the unknown ID is not
reproduced). `-` is **never** a router ID:

- `registry.get("-")` ⇒ `RouterNotFoundError` with `details = {"reason":
  "invalid_router_id", "fleet": true}` (ab B7; `fleet` is missing for other invalid IDs),
  `router_id = None`. `registry.capabilities("-")` as well.
- `registry.find("-")` ⇒ `None`; `registry.has_capability("-", …)` ⇒ `False`.
- `AuditLog.events(router_id="-")` (`events(router_id="-")`) provides exactly the entries that
  with `router_id = "-"`, **not** those without router (`router_id = None`, for example
  `core.store_recovered` or module events without router). Only the Dedup area
  (`dedup_scope`, §12.4) summarizes `None` and `-`.

## 5. Capabilities

`CapabilityStatus`:

| field | Type | Meaning |
|---|---|---|
| `capability` | `str` | Value from `Capability` or module name under registered prefix |
| `state` | `CapabilityState` | `available` / `unavailable` / `unknown` |
| `reason` | `str` | `CapabilityReason` (`ok`, `no_data_yet`, `not_checked`, `not_probed`, `not_detected`, `permission_denied`, `transport_unsupported`, `unsupported_firmware`, `router_offline`, `entry_not_loaded`, `disabled`, `no_provider`, `provider_declined`) or `provider:<code>` |
| `source` | `str` | e.g. E.g. `features.has_iwinfo`, `api.uses_ssh_fallback`, `probe:config_manager` |
| `detected_at` | `datetime` | UTC |
| `reason_text` | `str \| None` | plain text for the UI; never configuration values, scrubbed in `to_dict()` |
| `required_permissions` | `tuple[str, ...]` | missing rpcd rights, e.g. E.g. `cgi-io:backup` |
| `detail` | `Mapping[str, Any]` | Individual results, e.g. B. `{"wireless": True, "firewall": False}` for `config.uci_read`; read-only, masked in `to_dict()` |
| `available` | Property | `state is AVAILABLE` |

Names (all with a period):

| Group | names | Source |
|---|---|---|
| Transportation | `transport.ubus`, `transport.ssh` | `api.uses_ssh_fallback` |
| data | `data.system_board`, `data.wireless`, `data.hostapd_clients`, `data.dhcp_leases`, `data.lldp`, `data.logs`, `data.iwinfo`, `data.services`, `data.uci` | `coordinator.data`, `FEATURE_CAPABILITIES` |
| Stream, packets | `stream.ubus`, `pkg.apk`, `pkg.opkg` | `coordinator.data` |
| Configuration (Provider) | `config.capture`, `config.backup`, `config.validate`, `config.diff`, `config.drift`, `config.restore_dry_run`, `config.restore`, `config.export` | `provider.supported(router)` + `async_probe` |
| Configuration (Router Sample) | `config.cgi_backup`, `config.ssh_root`, `config.uci_read`, `config.packagelist` | `provider.async_probe(conn, ctx)` |

Rules:

- Samples (`PROBED_CAPABILITIES`) run during setup, after an ACL reallocation and after
  a firmware change. **Never in the poll.** Before the first sample: `unknown`/`not_probed`.
- `provider.supported(router)` is the rough yes/no preliminary check without a router call.
  `async_probe` reports **every** `config.*` capability that the provider decides on,
  also unavailable ones (e.g. `config.restore` = `unavailable` in phase 1, while all
  available to others). Unreported `config.*` names remain `unknown`/`not_probed`.
- A sample checks **only rights and metadata** (e.g. ACL entries, package list, whether a
  endpoint exists). It never takes a backup or reads any configuration just to
  see if it works. The provider reports anything that cannot be clarified in this way
  `unknown`/`determined_on_first_use` (`CapabilityReason.DETERMINED_ON_FIRST_USE`).
- A `config.*` in the state `unknown`/`determined_on_first_use` **may be tried**
  (`require_capability` lets it through). The result of the first use sets the status:
  Success ⇒ `available`; `ErrorClass.PERMISSION` ⇒ `unavailable`/`permission_denied`;
  `ErrorClass.NOT_AVAILABLE` ⇒ `unavailable`/`not_detected`; any other mistake leaves him
  `unknown`. `detail.settled_by` names the operation; Counter `first_use_settled`. The
  Registry view follows with the next coordinator poll.
- New samples: when attaching a router, after a firmware change and on request
  (`request_probe`, e.g. after ACL rebalancing). Ongoing samples are summarized:
  at most one is running and one is waiting per router (counter `probes_coalesced`).
- Without provider: all `config.*` `unavailable`/`no_provider`.
- Option `config_backup_enabled` off (`OPTION_CONFIG_BACKUP_ENABLED`): all `config.*`
  `unavailable`/`disabled`, there is no rehearsal.
- `config.restore` is in phase 1 `unavailable` until the provider reports it (Section 16).
- Reserved capability namespaces `security.`, `diag.`, `rf.`, `log.`
  (`RESERVED_NAMESPACES`, table §3.1): the core does not assign any capability there,
  except `rf.txpowerlist`, `rf.survey`, `rf.scan` (from the ACL). Modules report their own below
  Capability names via **a** detector with **a** prefix
  (`register_capability_detector`, Section 17.1). A different one applies to **event types**
  Rule (Section 12.3).

```python
if not api.registry.has_capability(router_id, Capability.CONFIG_UCI_READ):
    return
status = api.registry.capabilities(router_id)[Capability.CONFIG_UCI_READ]
readable = [name for name, ok in status.detail.items() if ok]
```

```python
# Provider-Seite: Probe (nur lesend, nur über conn.api)
async def async_probe(
    self, conn: RouterConnection, ctx: ProviderContext
) -> Mapping[str, CapabilityStatus]:
    now = utcnow()
    ok = await conn.api.async_probe_cgi_backup()   # neue Methode in api.py (config-manager)
    return {
        Capability.CONFIG_CGI_BACKUP: CapabilityStatus(
            capability=Capability.CONFIG_CGI_BACKUP,
            state=CapabilityState.AVAILABLE if ok else CapabilityState.UNAVAILABLE,
            reason=CapabilityReason.OK if ok else CapabilityReason.PERMISSION_DENIED,
            source="probe:config_manager",
            detected_at=now,
            required_permissions=() if ok else ("cgi-io:backup",),
        ),
        Capability.CONFIG_RESTORE: CapabilityStatus(
            capability=Capability.CONFIG_RESTORE,
            state=CapabilityState.UNAVAILABLE,
            reason="provider:phase1",
            source="probe:config_manager",
            detected_at=now,
        ),
    }
```

## 6. Guard: threat model, actors, decision, authorization

### 6.1 Threat Model

| | |
|---|---|
| **Familiar** | Code in the HA process: core and modules. Python cannot enforce private sentinels (`_mint_write_authorization`, `_VERIFY_SENTINEL`). |
| **Averted** | Non-admin users and automations that trigger write or critical actions; a module that passes (by mistake or error) `Actor(is_admin=True)`; Reuse of a share by another actor; a version A release that exports version B or another artifact; double use of a `WriteAuthorization`; an authorization that the Guard did not issue; Deleting foreign versions via a share from another router; Path breakout via `StorageRef.locator`; Secrets in free text, events and errors. |
| **Not blocked** | A module that intentionally imports private helpers or reads store files directly; a compromised HA admin; root on the host; HA backups containing `.storage` (installation key) and plain text archives. |
| **Source of Truth** | `hass.auth`. Any API method with `actor` and the guard resolves the user **renew** with each call. A `Actor.is_admin` set by the caller is ignored. |

### 6.2 Actors and testing

- `Actor` is a record, not a credential. `async_actor_from_context(hate,
  context, module=None)` baut ihn aus einem HA-`Context` (Reihenfolge: `user_id` ⇒ `user`,
  otherwise `module` ⇒ `module`, otherwise `parent_id` ⇒ `automation`, otherwise `system`).
- `async_verify_actor(hass, actor) -> VerifiedActor` rechecks: User exists and is
  active (otherwise `AuthorizationError`, `reason=unknown_user`); `is_admin` only if the
  User active, admin and **not** system generated. Module, automation and
  System actors can get through without admin rights.
- `async_resolve_actor(hass, context, module=None)` = both in one step. The Guard
  offers the same methods (`guard.async_verify_actor`, `guard.async_resolve_actor`).
- `VerifiedActor` can only build `async_verify_actor` (Sentinel, otherwise `TypeError`). It applies
  `ACTOR_VERIFICATION_TTL` (60s); then the guard leans along
  `actor_verification_expired`.

```python
actor = await api.guard.async_resolve_actor(call.context, module="config_manager")
```

### 6.3 Actions

| Action (`GuardedAction`) | class | Who can | Binding (`checksum`) |
|---|---|---|---|
| `backup` | mutating | Admin User, Automation, Module, System | none |
| `protect` | mutating | admin users only | `binding_checksum(version_id, protected)` |
| `drift_ack` | mutating | admin users only | `binding_checksum(router_id, drift_id, state)` |
| `export` | **critical** | Admin users only (application and approval) | `binding_checksum(version_id, artifact)` |
| `delete` | **critical** | Application: Admin User, Module, System; Release: Admin user | `binding_checksum(*sorted(version_ids))` |
| `prune` | mutating | only system (the storage of the core) | `binding_checksum(*sorted(version_ids))` |
| `restore` | **critical** | Application: Admin User, Module; Release: Admin user | `plan.checksum` |
| `adopt` | mutating | admin users only | `binding_checksum(entry_id, orphan_router_id)` |
| `acl_deploy` | **critical** | admin users only | `binding_checksum(router_id, acl_checksum)` |
| `installation_key_reset` | **critical** | admin users only | `router_id = "-"` (fleet-wide), `binding_checksum(last_key_id)` with the latest version `installation_key_id` |
| `ssh_pin_confirm` | **critical** | admin users only | `binding_checksum(router_id, pending_fingerprint)` |
| `ssh_pin_reset` | **critical** | admin users only | `binding_checksum(router_id, fingerprint, "reset")` (`fingerprint` = pinned, otherwise pending key) |
| `<modul>.<aktion>` | at `register_action` | at `register_action` | free |

**Register module actions (from B5):**
`api.guard.register_action(name, action_class, *, module, admin_user_only=False,
sensitive_read=False, rate_limit=None)`.

| class | Who can | Release | Audit upon issuance |
|---|---|---|---|
| `read` | every verified actor | no | `security.authorization_granted` (Safety ring) |
| `read` + `sensitive_read=True` | Admin User, Module, System, Automation; User without admin ⇒ `not_admin` | no | like `read` |
| `active` (from B5) | Admin User, Module, System, Automation; User without admin ⇒ `not_admin` | no | `core.active_action_granted` (**general** ring, subject to audit) |
| `mutating` | Admin User, Module, System, Automation | no | `security.authorization_granted` |
| `critical` | Application: Admin User, Module, System | yes | `security.approval_*`, when redeeming `security.authorization_granted` |

- `active` means “acts on the router or in the network, does not change any configuration” (scan, ping,
  Survey). Rejections remain `security.authorization_denied` (safety ring).
- `admin_user_only=True` still means “only a verified admin **user**” (also
  Modules and system are rejected). For sensitive reading, the modules are allowed to continue
  `sensitive_read=True` is intended (only with `read`, otherwise `ValueError`).
- `rate_limit=RateLimit(max_calls=…, per=timedelta(…))` (only with `active`, otherwise
  `ValueError`; `max_calls` 1..100000, `per` > 0 and ≤ 1 day): at most `max_calls`
  Grants per `(aktion, router_id)` in the sliding window `per`; only grants count.
  Above: `DENIED`, `reason` `rate_limited` (`REASON_RATE_LIMITED`),
  `AuthorizationDecision.retry_after` (seconds), `error_for_decision` ⇒
  `RateLimitedError` (§14). Audited as `core.action_rate_limited` (general ring,
  Warning, `dedup_key` = Action, Cooldown = `per`: one entry per router, action and
  Window, repetitions in `repeat_count`), counter `rate_limited`. At most
  `MAX_RATE_WINDOWS` = 1024 open windows; above this the oldest one is omitted (counter
  `rate_windows_dropped`, debug log).
- Windows are only available for routers that the core knows (from Review L4 of PR #56): the
  Registry (`registry.find`, also orphaned entries) or the fleet identifier `-`. One
  rate-limited `active` promotion for another `router_id` ⇒ `DENIED`, `reason`
  `unknown_router` (`REASON_UNKNOWN_ROUTER`), `error_for_decision` ⇒ `AuthorizationError`;
  audited as `security.authorization_denied` on the security ring under `-` (the
  unknown identifier is neither in the audit nor in the decision, whose `router_id` is
  `-`), counter `rate_unknown_router`, no window. So no one can use something invented
  Identifiers crowd out the windows of real routers. The guard gets it
  `ActionGuard(..., router_known=...)`; without this parameter it only knows `-`
  (closed). Actions without `rate_limit` are unchanged.
- Same registration again is a no-op; a different (or just different limit)
  ⇒ `ValueError`.

Tables in code: `ACTION_CLASSES`, `ADMIN_USER_ONLY_ACTIONS`, `SYSTEM_ONLY_ACTIONS`. The
Rule itself is `policy_denial_reason(action, actor)`:

1. no `VerifiedActor` ⇒ `unverified_actor`; expired ⇒ `actor_verification_expired`
2. unknown action ⇒ `unknown_action`
3. `SYSTEM_ONLY_ACTIONS` and no system ⇒ `system_only`
4. `ADMIN_USER_ONLY_ACTIONS` and not a verified admin user ⇒ `not_admin`
5. `read` ⇒ allowed (except `sensitive_reads`, from B5: continue with 6)
6. **Users without admin ⇒ `not_admin` for any mutating, active or
   critical action**, also `backup`, and for a `sensitive_read`
7. critical and automation ⇒ `automation_not_allowed`

- **read:** the read operations of the core (lists, capture, comparison, validation,
  Drift, Dry Run) **do not** call `authorize`; they check the actor himself (see
  next point). Only rejections and dry runs/compatibility checks are audited
  (`restore_checked`); successful reading not (too often). Calls a module `authorize`
  for a `read` action (own module action), then the same applies as for `mutating`:
  the guard coins a `WriteAuthorization` (in the ledger, `consume` possible, but not
  necessary) and audits the grant as `security.authorization_granted`
  (Security ring, subject to audit). For frequent module read access, use `authorize`
  only use for sensitive read access (`sensitive_read=True`).
- **read from configuration content** (`async_capture`, `async_compare`; secrets
  included): a user must be a verified admin, otherwise `AuthorizationError`
  `not_admin`, audited as `security.authorization_denied` (safety ring, `action`
  `config_capture` or `config_compare`), before each provider call and before the lookup
  of versions. Module, system and automation actors read without admin rights (like
  `backup`, which reads and stores the same content). The test lies in the methods themselves,
  not in a panel. Successful read accesses are no longer audited.
- **mutating:** immediate decision `approved` or `denied`.
- **critical:** first call ⇒ `pending` + `ApprovalRequest`; an admin user releases
  (`approve`) or rejects (`reject`); only a second `authorize(..., approval_id=…)`
  **the same applicant** delivers `approved` + `WriteAuthorization`. Application applies
  `APPROVAL_TTL` (15 min), one release allows **exactly one** execution (when exporting:
  a download).
- Self-release is allowed: An admin is allowed to release his own application
  (One admin household). The second stage is a conscious confirmation, not one
  Four-eyes principle.

**Expiry `acl_deploy` (1.44.0, `core_security.SecurityActions`):**

```python
req = await api.async_request_acl_deploy(router_id, ["rf_survey"], actor=admin)
#   Stufen prüfen (unbekannt => ConfigApiError invalid/unknown_tier; Stufe braucht eine
#   Option, die aus ist => AclOfferRefusedError option_disabled, auditiert), dann EIN
#   file/read der aktuellen ACL, describe_offer, Antrag gebunden an
#   binding_checksum(router_id, acl_checksum)
offer = api.acl_offer(req.approval_id)       # added/removed/risks für die Anzeige
await api.async_approve(req.approval_id, actor=admin)
result = await api.async_deploy_acl_offer(req.approval_id, actor=admin)
#   Lock je Router -> Autorisierung -> acl_provisioning.async_deploy_acl_offer(guard_consume)
#   -> rpcd-Neustart abwarten, neu anmelden, ACL-Sperr-Cache leeren, beobachtete ACL
#   setzen, Capabilities neu bewerten, Proben anstoßen (jeder Schritt einzeln, Fehler in
#   post_step_errors) -> security.acl_deployed mit command und rollback_command
```

- SSH path only pinned: If `file/write` doesn't work via ubus, the one SSH command overflows
  `SshPinRegistry.async_run`. Without confirmed pin ⇒ `AuthorizationError` with
  `reason = ssh_pin_pending` (general `ssh_<grund>`), event `security.acl_deploy_failed`,
  nothing written. Without runner (direct call from
  `acl_provisioning.async_deploy_acl_offer` without `ssh_runner`) ⇒ `AclOfferRefusedError`
  `ssh_pin_unavailable`; the common untested SSH path never writes an offered one
  ACL.
- Error writing ⇒ `ConfigApiError` with `details.reason`, `written`,
  `rollback_command`; Transport error ⇒ `RouterUnavailableError`. Both with
  `security.acl_deploy_failed`.

**SSH pin expiration (1.44.0):** `SSH_PIN_FIRST_USE_POLICY = "confirm"` (a constant). The
first contact saves the key as *pending* and cancels
(`OpenWrtHostKeyError("pin_pending")`, event `security.ssh_pin_pending`); each additional one
Call rejects **before** connecting. `api.ssh_pin_status(router_id)` shows the status
(`none`/`pending`/`pinned`) and fingerprints. `async_request_ssh_pin_confirm` (without
pending key ⇒ `conflict`/`no_pending_pin`) → release → `async_confirm_ssh_pin`;
`async_request_ssh_pin_reset` (without key ⇒ `conflict`/`no_pin`) → Release →
`async_reset_ssh_pin`. Has the key changed between application and redemption ⇒
`AuthorizationError` `pin_changed` (audited). A different key is always
`OpenWrtHostKeyMismatchError` and exactly one `security.ssh_pin_mismatch` per attempt.

### 6.4 Decision, approval, redemption

```python
class ActionGuardProtocol(Protocol):
    async def async_verify_actor(self, actor: Actor) -> VerifiedActor: ...
    async def async_resolve_actor(self, context: Context | None, *,
                                  module: str | None = None) -> VerifiedActor: ...
    def authorize(
        self, action: str, router_id: str, actor: VerifiedActor, *,
        subject_id: str | None = None, checksum: str | None = None,
        approval_id: str | None = None, correlation_id: str | None = None,
    ) -> AuthorizationDecision: ...
    def consume(self, authorization: WriteAuthorization, *, action: str,
                router_id: str, checksum: str | None = None) -> None: ...
    def approve(self, approval_id: str, *, actor: VerifiedActor) -> ApprovalRequest: ...
    def reject(self, approval_id: str, *, actor: VerifiedActor,
               reason: str | None = None) -> ApprovalRequest: ...
    def get_approval(self, approval_id: str) -> ApprovalRequest: ...
    def pending_approvals(self, router_id: str | None = None) -> tuple[ApprovalRequest, ...]: ...
    def register_action(self, name: str, action_class: ActionClass, *, module: str,
                        admin_user_only: bool = False) -> None: ...
```

`authorize` is **synchronous** and always writes exactly one audit entry.

`AuthorizationDecision`:

| field | Type | Meaning |
|---|---|---|
| `state` | `DecisionState` | `approved` / `denied` / `pending` |
| `action`, `router_id` | `str` | what it's about |
| `audit_id` | `str` | `event_id` of the audit entry |
| `authorization` | `WriteAuthorization \| None` | only with `approved` (not in `repr`) |
| `approval_request` | `ApprovalRequest \| None` | only for `pending` |
| `reason` | `str \| None` | for `denied`: a reason from 6.3, plus `approval_rejected` |
| `approved` | Property | `state is APPROVED` |

`ApprovalRequest`: `approval_id`, `action`, `router_id`, `subject_id` (plan, version or
List key), `checksum`, `requested_by`, `requested_at`, `expires_at`, `status`
(`pending`/`approved`/`rejected`/`expired`/`used`), `decided_by`, `decided_at`, `reason`
(Free text, scrubbed into `to_dict()`), `correlation_id`.

- **Approve/Reject** (`approver_denial_reason`): only a fresh `VerifiedActor` that
  Admin user is; Application must be `pending` and not expired. Reasons:
  `unverified_actor`, `actor_verification_expired`, `not_admin`, `not_pending`, `expired`.
- **Redeem** (`check_redeem`): only the applicant (`Actor.same_principal`: same
  `user_id`, same module, or both systems), newly tested; a user still has to be an admin
  be. Action, router and binding checksum must match. Error:
  `AuthorizationError` (actor not checked), `ApprovalRequiredError` (still `pending`),
  otherwise `ApprovalInvalidError` with `details["reason"]` ∈ `rejected`, `expired`, `used`,
  `action_mismatch`, `router_mismatch`, `checksum_mismatch`, `not_requester`, `not_admin`.
- **Open applications do not survive a restart.** They are only stored in memory; after one
  A restart request is unknown (`ApprovalInvalidError`) and must be submitted again.
  The audit record of the application remains.

### 6.5 WriteAuthorization, Ledger and `consume`

- Only the Guard imprints them (`_mint_write_authorization`, private Sentinel) and carries their ID
  into the **Ledger**. Direct call from `WriteAuthorization(...)` ⇒ `TypeError`.
- Tied to `action`, `router_id` and (optional) `checksum`; valid
  `WRITE_AUTHORIZATION_TTL` (5 mins). `authorization.actor` is the verified actor; the
  Store uses this as `created_by`.
- Whoever acts (store, provider before the router write), calls **immediately**
  `guard.consume(authorization, action=…, router_id=…, checksum=…)`. The former public one
  Method `WriteAuthorization.consume` is now called `_consume` and is Guard-internal.
- `consume` checks: ID in the ledger (otherwise `unknown_authorization`), unique (`already_used`),
  Expiry (`expired`), Binding (`action_mismatch`, `router_mismatch`, `checksum_mismatch`).
  Every attempt consumes it, even a failed one (fail closed). success and
  Failures are audited (`security.authorization_consumed` /
  `security.authorization_denied`).
- `consume` is **synchronous** and runs on the event loop, never in an executor job; like that
  there is no race between testing and consuming.

### 6.6 Binding checksum

`binding_checksum(*parts)` = sha256 via the canonical JSON list of parts. Order
counts. A release for version A can never export version B, a release for that
Never archive the UCI snapshot, never “unprotect” a share.

```python
# Modul: Backup vor einer eigenen Aktion (mutating)
actor = await api.guard.async_verify_actor(Actor.for_module("firmware"))
decision = api.guard.authorize(GuardedAction.BACKUP, router_id, actor)
if not decision.approved:
    raise AuthorizationError(decision.reason or "denied", router_id=router_id)

# Erweiterungsaktion registrieren (einmal beim Setup des Moduls)
api.guard.register_action("self_healing.restart_service", ActionClass.CRITICAL,
                          module="self_healing")
```

## 7. Version storage

### 7.1 Storage

| Property | Value |
|---|---|
| root | `hass.config.path(*CONFIG_BACKUP_PATH, <router_id>)` = `<config>/openwrt_router/config_backups/<router_id>/` (not under `www`) |
| Rights | Folder `0o700`, files `0o600` (`STORAGE_DIR_MODE`, `STORAGE_FILE_MODE`) |
| Write | to `<name>.partial` (newly created with `O_CREAT \| O_EXCL \| O_NOFOLLOW`, `0o600`; without `O_NOFOLLOW` on the platform only `O_EXCL`), `fsync`, rename; **Index entry last**. If there is a link, junction or folder on the `.partial` path: `StorageError` `reason=partial_not_regular` (`found`), never followed, counter `partial_refused`; a regular file with the same name (aborted write operation of the same locator) is removed and the creation is repeated once |
| I/O | every file operation in the executor |
| Format | `StorageRef.storage_format = "plain-v1"` (plain text, no proprietary encryption), `encrypted = False` |
| Boundaries | 50 MiB per router, 250 MiB total (`DEFAULT_*_STORAGE_LIMIT_BYTES`) |
| Router removed | Folder after `removed/<router_id>/`; never automatically deleted |

**Locator Rules:** `StorageRef.locator` is **a** filename
(`STORAGE_LOCATOR_PATTERN` = `[A-Za-z0-9._-]+`), without `..`, without leading point, without
separator. `validate_locator` checks this when building every `StorageRef`
(`InvalidStorageRefError`, `reason=bad_locator`). `resolve_artifact_path(router_dir,
locator)` löst Symlinks auf (`realpath`, in the executor) and rejects everything outside of the
Router folder (`reason=path_escape`). When reading from the index, an invalid
Locator to `BackupMetadataError`.

### 7.2 Sweep at startup (`async_sweep() -> SweepReport`)

1. Delete `*.partial` (`partial_deleted`).
2. Files without an index entry, older than `ORPHAN_SWEEP_MIN_AGE` (1 h), after `orphaned/`
   move (`orphaned_moved`).
3. Index entries without file: `validation.status = missing` (`marked_missing`).
4. Event `configuration.storage_swept`, only if a counter is > 0.

### 7.3 Reading view and store (separate)

Modules only get the **read view** without bytes via `api.versions`. The store itself is
core-internal; no module gets it.

```python
class VersionReadView(Protocol):                       # api.versions
    async def async_list_versions(self, router_id: str | None = None, *,
        since: datetime | None = None, limit: int = 50) -> tuple[BackupRecord, ...]: ...
    async def async_get_version(self, version_id: str) -> BackupRecord: ...
    async def async_list_drift_acks(self, router_id: str) -> tuple[DriftAck, ...]: ...
    def usage_bytes(self, router_id: str | None = None) -> int: ...

class VersionStoreProtocol(VersionReadView, Protocol):  # nur der Core
    async def async_put_version(self, router_id: str,
        artifacts: Mapping[str, ArtifactPayload], meta: VersionMeta, *,
        authorization: WriteAuthorization) -> PutVersionResult: ...
    async def async_read_artifact(self, version_id: str, kind: str) -> bytes: ...
    async def async_delete_versions(self, version_ids: Sequence[str], *,
        authorization: WriteAuthorization) -> tuple[str, ...]: ...
    async def async_set_protected(self, version_id: str, protected: bool, *,
        authorization: WriteAuthorization) -> BackupRecord: ...
    async def async_set_validation(self, version_id: str,
        validation: ValidationInfo) -> BackupRecord: ...
    async def async_put_drift_ack(self, ack: DriftAck, *,
        authorization: WriteAuthorization) -> DriftAck: ...
    async def async_sweep(self) -> SweepReport: ...
    async def async_archive_router(self, router_id: str) -> None: ...
```

A provider only gets bytes via the **area-bound reader**
`ProviderContext.read(version_id, kind)` (Section 10): It only serves the versions of
respective call and checks sha256 against the index. There is a `read_artifact` for modules
not; The export runs via the critical action `export`.

| Operation | Authorization | behavior | Error |
|---|---|---|---|
| `async_put_version` | `backup` | `consume`, checks sha256 each `ArtifactPayload`, limits, writes atomically; `created_by = authorization.actor`; **Dedup** after 7.4. A `failed` version without artifacts still gets an index entry (history). | `AuthorizationError`, `BackupIntegrityError`, `ArtifactTooLargeError`, `StorageFullError`, `StorageError` |
| `async_list_versions` | – | newest first, `limit` ≤ `MAX_LIST_LIMIT` (500) | – |
| `async_get_version` | – | | `BackupNotFoundError` |
| `async_read_artifact` | – (core-internal) | checks locator, `storage_format` and sha256 | `InvalidStorageRefError`, `UnsupportedStorageFormatError`, `BackupIntegrityError`, `StorageError` |
| `async_delete_versions` | `delete` or `prune` | `delete`: previously `validate_deletion` (foreign IDs ⇒ `AuthorizationError` `router_mismatch`; protected ⇒ `VersionProtectedError`, nothing deleted). `prune`: only IDs from `plan_retention`. Return: deleted IDs | `BackupNotFoundError`, `VersionProtectedError`, `StorageError` |
| `async_set_protected` | `protect` | | `BackupNotFoundError` |
| `async_set_validation` | – (core-internal) | saves test result; `invalid`/`corrupt`/`missing` ⇒ Event `configuration.integrity_failed` | `BackupNotFoundError` |
| `async_put_drift_ack` | `drift_ack` | replaces an earlier confirmation of the same `drift_id` | – |
| `async_archive_router` | – (life cycle) | moves to `removed/` | `StorageError` |

Locking: The API holds the router lock for every write operation (Section 8); the
Store additionally has its own internal lock for its index (write multiple routers
in the same store).

**Provider output is unchecked input.** The core checks when dropping (forced in
`config_api.py` and `version_store.py`, tests `tests/test_config_untrusted_input.py`):

1. `async_collect` must supply a `CollectedVersion` with `VersionMeta`; otherwise
   `ProviderError(error_class=invalid)` with `reason` `not_a_collected_version` or
   `meta_not_version_meta`.
2. Artifact types are a **closed set** (`ArtifactKind`); any other type ⇒
   `invalid`/`unknown_artifact_kind`; a value that is not `ArtifactPayload` ⇒
   `artifact_not_a_payload`. The store checks the same again (`BackupMetadataError`,
   counter `refused_input`).
3. The size limit (`router_limit`) applies **before** hashing: an artifact that is too large ⇒
   `ArtifactTooLargeError` without hashing or writing it.
4. sha256 calculates **the core**. A supplied `ArtifactPayload.sha256` must fit,
   otherwise `BackupIntegrityError`; `ArtifactRef.sha256` always contains the core value.
5. Locator creates **only the core** (`<backup_id>.<kind>`). A provider cannot provide a path
   pretend; an invalid locator in a `ArtifactRef` ⇒ `InvalidStorageRefError`.
6. Metadata is limited (length of `note`, warning codes after `WARNING_CODE_PATTERN`,
   `MAX_WARNINGS`); IDs (`drift_id`, `not_compared` entries, links) are tokens without
   path separator; `installation_key_id` is `None` or exactly 16 lowercase hex
   (`check_key_id`).
7. Invalid router or version IDs will be rejected, **without** the ID in the error
   to return (`RouterNotFoundError` `invalid_router_id`, `BackupNotFoundError`
   `invalid_version_id`; `async_read_artifact` with unknown species ⇒
   `BackupNotFoundError` `unknown_artifact_kind`).

```python
# Modul (z. B. config-manager außerhalb der Warteschlange) legt eine selbst geholte Version ab.
# Erst holen (nur lesend), DANN autorisieren: die Autorisierung gilt nur 5 min.
collected = await provider.async_collect(conn, request, ctx)
actor = await api.guard.async_verify_actor(Actor.for_module("config_manager"))
decision = api.guard.authorize(GuardedAction.BACKUP, router_id, actor)
if not decision.approved:
    raise AuthorizationError(decision.reason or "denied", router_id=router_id)
result = await api.async_put_version(
    router_id, collected.artifacts, collected.meta, authorization=decision.authorization
)
if not result.created:
    _LOGGER.debug("unchanged since %s", result.record.created_at)
```

### 7.4 Dedup on drop

`dedup_candidate(records, backup_type)` + `should_deduplicate(candidate, meta,
artifact_kinds)`:

1. Candidate is the latest version of **the same** `backup_type` with status `ok` or
   `partial` whose `validation` is not `invalid`, `corrupt` or `missing`. `failed`
   never takes part.
2. Only reasons `scheduled` and `drift` (`DEDUP_REASONS`) can be a dedup hit.
   `manual`, all `pre_*`, `incident`, `migration`, `import` and every version with
   `links.incident_id` **always** create a new version (no note, no reason works
   lost).
3. The new status must be the same as the candidate (`partial` never deduplicates against `ok`
   and vice versa), a new `failed` never.
4. Same artifact types; with archive same `content_hash`, without archive same
   `uci_hash`. Both hashes **always come from the provider**; the core never calculates them.
5. Same `installation_key_id` as the candidate. After a key change, it sets
   Core always offers a new version; otherwise the base would remain on the old key and
   every drift test would be a re-baseline (loop).
   **(1.44.0, judgment Q6)** In addition, the sha256 that the **Core** has over the new
   Artifacts are calculated depending on the type of stored sha256 of the candidate
   (`should_deduplicate(..., artifact_sha256=...)`). Same provider hashes for others
   Bytes ⇒ new version, counter `dedup_refused_sha256`. A provider whose archive
   contains changing timestamps, it is never deduplicated (desired: rather one
   Version too much than a suppressed one).
6. Hit ⇒ only `last_seen_at` is set, `PutVersionResult(created=False)`, none
   files, no `backup_created` event.

### 7.5 Storage

Only the core deletes as part of the retention (action `prune`, system only). A module
delivers the rule, the core executes it.

```python
@dataclass(frozen=True, kw_only=True, slots=True)
class RetentionPolicy:
    max_versions: int | None = None
    max_age: timedelta | None = None
    max_bytes_per_router: int | None = None

api.set_retention_policy(RetentionPolicy(max_versions=30, max_age=timedelta(days=90)),
                         module="config_manager")
results = await api.async_apply_retention()      # tuple[RetentionResult, ...], je Router
```

**GFS (default).** `RetentionPolicy` has two sets of rules that cannot be mixed
(both together ⇒ `ValueError`): GFS with `daily`/`weekly`/`monthly` or number/age with
`max_versions`/`max_age`. `max_bytes_per_router` applies to both. As long as there is no module
Rule sets, `DEFAULT_RETENTION_POLICY = RetentionPolicy.gfs()` = 7 days / 4
ISO weeks / 6 calendar months. The storage runs **after each deposit** for the
affected router (as system, action `prune`).

```python
api.set_retention_policy(RetentionPolicy.gfs(daily=14, weekly=8, monthly=12),
                         module="config_manager")
```

Consequence of the standard: Multiple planned versions of the same day are immediately updated
latest usable thinned out (visible as `configuration.retention_applied`).
**(1.44.0, Verdict Q3)** GFS never thins out `manual` and all `pre_*`
(`KeepReason.MANUAL`); they remain until the size limit or a delete removes them.
The size limit removes them only after all others and names them individually
`RetentionResult.limit_deleted_manual` (all those away from the limit are in
`limit_deleted`).

`plan_retention(router_id, records, policy, *, now=None, max_bytes=None)`:

- **Always keep**: protected versions (`KeepReason.PROTECTED`) and the latest
  usable version (`usable` = status `ok` and validation `unverified`/`valid`,
  `KeepReason.NEWEST_VALID`). They count against the boundaries first.
- GFS: the latest usable version per day/week/month in the window
  (`KeepReason.DAILY`/`WEEKLY`/`MONTHLY`), counted in the time zone of `now`. Not
  usable versions never represent a time period; they just stay within the
  Day window (`KeepReason.RECENT_FAILED`).
- Number/Age, newest first: older than `max_age` or beyond `max_versions` ⇒
  delete; otherwise `KeepReason.WITHIN_POLICY`. Usable ones count before unusable ones,
  a `failed` version never displaces a usable one.
- Above the size limit (the smaller of `max_bytes_per_router` and the router limit of the
  Store): first remove unusable ones, then the oldest ones, never protected ones or the
  latest usable. Isn't that enough, `RetentionResult.over_limit = True` and event
  `configuration.storage_limit_exceeded`; nothing is forced.
- `RetentionResult(router_id, evaluated_at, deleted, kept)`: **every** rated version
  is in `deleted` or with reason in `kept`; nothing happens silently. event
  `configuration.retention_applied` (audit mandatory).
- `StorageFullError` when storing: the core applies storage to **this** router first
  and tries again exactly once; it fails again, `configuration.backup_failed`
  with `error_class=storage_full`. It is never deleted across routers.

## 8. Configuration API Operations

`ConfigurationApiProtocol` (object from `async_get_configuration_api`). All methods with
Router reference throw `RouterNotFoundError` if ID is unknown. Any method with
`actor: Actor` rechecks the actor against `hass.auth` (Section 6.2).

| Method | class | Return | Important errors |
|---|---|---|---|
| `api_version`, `registry`, `guard`, `versions` (`VersionReadView`), `provider_id` | – | Properties | – |
| `register_provider(provider)` | – | Logout callback | `ProviderConflictError`, `ApiVersionError` (Provider version) |
| `async_get_installation_key()` | – | `bytes` (32) | `InstallationKeyLostError` |
| `installation_key_state` | – | `InstallationKeyState` | – |
| `async_request_installation_key_reset(*, actor)` | critical, Admin | `ApprovalRequest` | `AuthorizationError` |
| `async_reset_installation_key(approval_id, *, actor)` | critical | `None` | `ApprovalInvalidError` |
| `async_get_baseline(router_id, *, baseline_backup_id=None)` | read | `Baseline \| None` | `BackupNotFoundError` |
| `async_capture(router_id, *, actor, configs=None)` | read, content (user: admin only) | `ConfigSnapshot` | `AuthorizationError` (`not_admin`, audited), `CapabilityUnavailableError`, `RouterUnavailableError`, `ProviderError` |
| `async_list_backups(router_id=None, *, since=None, limit=50)` | read | `tuple[BackupRecord, ...]` | – |
| `async_get_backup(backup_id)` | read | `BackupRecord` | `BackupNotFoundError` |
| `async_validate_backup(backup_id, *, actor)` | read (`actor` mandatory, from review L2 of PR #56; without `Actor` ⇒ `actor_required`, audited, counter `validate_refused_no_actor`; user only admin) | `BackupRecord` (with new `validation`) | `AuthorizationError` (`actor_required`, `not_admin`, audited), `BackupNotFoundError` |
| `async_compare(base, other, *, actor)` | read, content (user: admin only) | `ConfigDiff` | `AuthorizationError` (`not_admin`, audited), `BackupNotFoundError`, `CapabilityUnavailableError` |
| `async_detect_drift(router_id, *, actor, baseline_backup_id=None)` | read, content (user: admin only) | `DriftReport` | `AuthorizationError` (`not_admin`, audited), `BackupNotFoundError` (no basis), `RouterUnavailableError`, `InstallationKeyLostError` |
| `async_check_restore_compatibility(backup_id, target_router_id, *, actor)` | read, audited (User: Admin only) | `CompatibilityCheck` | `AuthorizationError` (`not_admin`), `BackupNotFoundError` |
| `async_prepare_restore(backup_id, target_router_id, *, actor)` | read, audited (Dry Run; User: Admin only) | `RestorePlan` | `AuthorizationError` (`not_admin`, audited), `CapabilityUnavailableError` (`config.restore_dry_run`) |
| `async_create_backup(router_id, *, reason, actor, backup_type=None, note=None, links=None)` | mutating | `PutVersionResult` | `AuthorizationError`, `OperationInProgressError`, `RouterUnavailableError`, `OperationTimeoutError`, `StorageFullError`, … |
| `async_put_version(router_id, artifacts, meta, *, authorization)` | mutating (`backup`) | `PutVersionResult` | like `VersionStoreProtocol.async_put_version` |
| `async_set_protected(backup_id, protected, *, actor)` | mutating, Admin | `BackupRecord` | `AuthorizationError` |
| `async_acknowledge_drift(router_id, drift_id, *, state, actor, note=None)` | mutating, Admin | `DriftAck` | `AuthorizationError` |
| `async_list_drift_acks(router_id)` | read | `tuple[DriftAck, ...]` | – |
| `set_retention_policy(policy, *, module)` | – | `None` | – |
| `async_apply_retention(router_id=None)` | mutating (`prune`, as a system) | `tuple[RetentionResult, ...]` | `StorageError` |
| `async_request_export(backup_id, *, actor, artifact="archive")` | critical, Admin | `ApprovalRequest` | `AuthorizationError` |
| `async_export_backup(approval_id, *, actor)` | critical, applicant only | `ExportHandle` | `ApprovalRequiredError`, `ApprovalInvalidError` |
| `async_request_deletion(backup_ids, *, actor)` | critical | `ApprovalRequest` | `BackupNotFoundError`, `VersionProtectedError`, `AuthorizationError` (`router_mismatch`) |
| `async_delete_backups(approval_id, *, actor)` | critical, applicant only | deleted IDs | `ApprovalInvalidError` |
| `async_request_restore(plan, *, actor)` | critical | `ApprovalRequest` | **Phase 1:** `CapabilityUnavailableError` |
| `async_approve(approval_id, *, actor)` / `async_reject(...)` | Admin | `ApprovalRequest` | `AuthorizationError`, `ApprovalInvalidError` |
| `async_execute_restore(approval_id, *, actor)` | critical | `RestoreResult` | **Phase 1:** `CapabilityUnavailableError` |
| `get_approval`, `pending_approvals` | read | | `ApprovalInvalidError` |
| `events(..., ring=None)`, `subscribe(listener)`, `register_event_prefix(prefix, *, module)`, `emit(..., entry_id=None) -> EmitResult` | – | Section 12 | `ValueError` (Core type of a module) |

**Concurrency.** Reading runs in parallel. Every mutating/critical operation takes **first**
the lock of the router and **authorized afterwards**; an authorization cannot expire,
while she waits for the lock. Anyone who does not have the lock within `ROUTER_LOCK_TIMEOUT`
gets ⇒ `OperationInProgressError` (retryable).

**Fleet-wide queue.** Backups run via a core queue
`FLEET_BACKUP_CONCURRENCY` (Standard 1) places. Order, fixed:

1st place in the fleet queue
2. Lock the router
3. Check actor, `guard.authorize(backup, …)` (audit; rejection ⇒ `AuthorizationError`)
4. `provider.async_collect(conn, CollectRequest(...), ctx)`
5. Dedup (7.4), `guard.consume`, Drop (`created_by = authorization.actor`)
6. Events: `configuration.backup_created` only for `created=True`; in case of error
   `configuration.backup_failed` (`dedup_key = error_class`, 24 h cooldown); first success
   then `configuration.backup_recovered`
7. Lock and release space

This means that no issued authorization waits in the queue (6 routers × up to 180 s
would otherwise exceed 5 minutes).

```python
actor = await async_actor_from_context(hass, call.context, module="config_manager")
result = await api.async_create_backup(router_id, reason=BackupReason.MANUAL, actor=actor,
                                       note="before VLAN change")
```

Export (critical, read only, tied to version **and** artifact):

```python
req = await api.async_request_export(backup_id, actor=admin, artifact=ArtifactKind.ARCHIVE)
await api.async_approve(req.approval_id, actor=admin)              # Admin bestätigt
handle = await api.async_export_backup(req.approval_id, actor=admin)   # nur der Antragsteller
data = await handle.reader()       # ein Download; zweiter Aufruf von async_export_backup
                                   # mit derselben approval_id ⇒ ApprovalInvalidError
```

Delete (all IDs of a router; release protected ones beforehand):

```python
req = await api.async_request_deletion([bkp_a, bkp_b], actor=admin)
await api.async_approve(req.approval_id, actor=other_admin)
deleted = await api.async_delete_backups(req.approval_id, actor=admin)   # Antragsteller
```

## 9. Data model

All types are `frozen`, `kw_only`, `slots`. Mapping fields become deep during construction
readonly (`MappingProxyType`, lists as tuples); Write ⇒ `TypeError`. Enum fields
also take the `str` value and are converted; an invalid value ⇒ `ValueError`.
`from_dict` checks types strictly (e.g. `protected: "yes"`, `note: 5`, timestamp without
Time zone ⇒ Error, never silently corrected).

### 9.1 `BackupRecord` (= `VersionRecord`, metadata format 1)

| field | Type | duty | Meaning |
|---|---|---|---|
| `metadata_version` | `int` | yes (=1) | Format of this metadata |
| `backup_id` | `str` | yes | `bkp_<32 hex>`; Alias ​​property `version_id` |
| `router_id` | `str` | yes | `rtr_<32 hex>` |
| `created_at` | `datetime` (UTC) | yes | Creation time |
| `last_seen_at` | `datetime \| None` | | last Dedup hit |
| `backup_type` | `BackupType` | yes | `full_archive` / `uci_snapshot` / `partial` |
| `reason` | `BackupReason` | yes | `manual`, `scheduled`, `pre_firmware_update`, `release_change`, `pre_restore`, `pre_change`, `drift`, `incident`, `migration`, `import` |
| `status` | `VersionStatus` | | `ok` / `partial` / `failed` |
| `error_class` | `ErrorClass \| None` | | why `partial`/`failed` |
| `fetch_method` | `str \| None` | | e.g. E.g. `cgi`, `ssh` (Provider) |
| `content_hash` | `str \| None` (64 hex) | | Dedup fingerprint of archive content (provider) |
| `uci_hash` | `str \| None` (64 hex) | | UCI snapshot content hash (provider) |
| `openwrt_version`, `hardware_model`, `board_name` | `str \| None` | | Origin |
| `compatibility` | `CompatibilityInfo \| None` | | Format, Version, Target, Board, Model, Architecture, Package Manager |
| `artifacts` | `Mapping[str, ArtifactRef]` | | Key `archive` / `uci` / `inventory` (`ArtifactKind` only) |
| `validation` | `ValidationInfo` | | `unverified`/`valid`/`invalid`/`corrupt`/`missing`, Time, Text |
| `links` | `BackupLinks` | | `incident_id`, `change_id`, `correlation_id`, `parent_backup_id` |
| `created_by` | `Actor` | yes | from the authorization, never from the caller |
| `contains_secrets` | `bool` | | Standard `True` |
| `protected` | `bool` | | protected from storage and `delete` |
| `note` | `str \| None` | | ≤ `NOTE_MAX_LENGTH` (500) |
| `warnings` | `tuple[str, ...]` | | Machine codes from `VersionMeta.warnings` |
| `installation_key_id` | `str \| None` | | Key used to form the secret digests |
| `sha256` | Property | | sha256 of the archive or `None` |
| `size_bytes` | Property | | Sum of all artifacts |
| `usable` | Property | | Status `ok` and validation `unverified`/`valid` |

`to_dict()` additionally contains `sha256` and `size_bytes`; `from_dict()` ignores them and
throws `BackupMetadataError` for every error (older formats run through
`migrate_backup_metadata`, newer ones are rejected).

### 9.2 Artifacts and Dropping

| Type | fields |
|---|---|
| `StorageRef` | `locator` (a filename, section 7.1; opaque for modules), `kind="file"`, `storage_format="plain-v1"`, `encrypted=False` |
| `ArtifactRef` | `storage`, `sha256` (64 hex), `size_bytes` (≥ 0), `content_type` |
| `ArtifactPayload` | `data: bytes` (not in `repr`), `sha256`, `content_type`; Property `size_bytes` |
| `VersionMeta` | `backup_type`, `reason`, `status`, `error_class`, `fetch_method`, `content_hash`, `uci_hash`, `openwrt_version`, `hardware_model`, `board_name`, `compatibility`, `contains_secrets`, `note`, `links`, `correlation_id`, `warnings`, `installation_key_id`. **No `created_by`.** |
| `PutVersionResult` | `record`, `created` |
| `SweepReport` | `checked_at`, `partial_deleted`, `orphaned_moved`, `marked_missing` |
| `CollectRequest` | `router_id`, `backup_type`, `reason`, `actor`, `correlation_id`, `note`, `links`, `fetch_method` |
| `CollectedVersion` | `artifacts: Mapping[str, ArtifactPayload]`, `meta: VersionMeta` (Warnings in `meta.warnings`) |
| `RetentionPolicy`, `RetentionResult` | Section 7.5 |

Rules for `VersionMeta`:

- `error_class` is mandatory for `partial` and `failed` and prohibited for `ok`
  (`ValueError`).
- Partial success “Archive failed, UCI ok”: `backup_type=partial`, `status=partial`,
  `error_class` = Archive error.
- `warnings`: Machine codes according to `WARNING_CODE_PATTERN` (`code` or `code:detail`, e.g.
  `uci_missing:sqm`, `config_missing_in_archive:firewall`), at most `MAX_WARNINGS` (50).
  No free text, no values.

### 9.3 Analysis

| Type | fields |
|---|---|
| `ConfigSnapshot` | `router_id`, `captured_at`, `configs` (opaque, section 10.3), `openwrt_version`, `board_name`, `format` (standard `uci_normalized`), `format_version` (1), `contains_secrets`, `uci_hash` (Provider), `installation_key_id`; Property `checksum` = core binding checksum, **not** comparable to `uci_hash` |
| `ConfigRef` | exactly one of `backup_id` / `router_id` (live); `ConfigRef.backup(id)`, `ConfigRef.live(router_id)` |
| `ConfigChange` | `kind` (`added`/`removed`/`modified`/`reordered`/`not_comparable`), `config`, `section`, `option`, `section_type`, `before`, `after`, `area`, `risk`; Property `secret` (via `is_secret_option`, context dependent) |
| `ConfigDiff` | `base`, `other`, `compared_at`, `changes`, `truncated`; Features `has_changes`, `comparable_changes` (without `not_comparable`); `to_dict()` with `counts` |
| `DriftReport` | `router_id`, `baseline_backup_id`, `checked_at`, `drifted`, `diff`, `drift_id`, `ack_state`, `ignored_paths`, `baseline_rule`, `critical_count`, `unknown_count`, `secrets_comparable`, `rebaseline` (Section 11) |
| `Baseline` | `router_id`, `version_id`, `rule` (`BaselineRule`), `drift_id`, `decided_at` |
| `CompatibilityCheck` | `compatible`, `issues` (`code`, `message`, `blocking`; `message` scrubbed into `to_dict()`) |
| `RestorePlan` | `plan_id`, `backup_id`, Source/Destination Router, `provider_id`, `created_at`, `compatibility`, `steps`, `diff`, `live_checksum`, `requires_reboot`, `warnings`, `instructions`; Property `checksum` (unmasked) |
| `RestoreResult` | `approval_id`, `plan_id`, `router_id`, `status`, times, `pre_restore_backup_id`, `applied_steps`, `failed_step`, `message` (scrubbed), `reboot_required`, `rolled_back`, `correlation_id` |
| `ExportHandle` | `backup_id`, `artifact` (`ArtifactKind`), `filename`, `content_type`, `size_bytes`, `sha256`, `contains_secrets`, `reader()`, `expires_at` |

### 9.4 `Actor` and `VerifiedActor`

`Actor`: `kind` (`user`/`automation`/`system`/`module`), `user_id`, `context_id`,
`parent_context_id`, `module`, `is_admin` (only `user` can be admin; otherwise on `False`
set; never taken from caller information by the core). `Actor.system()`,
`Actor.for_module(name)`, `actor.same_principal(other)`,
`await async_actor_from_context(hass, context, module=None)`.

`VerifiedActor` (Section 6.2): `actor`, `is_admin`, `verified_at`, `verification_id`,
`is_fresh(now)`, `to_dict()`.

## 10. Provider interface (`ConfigBackupProvider`)

### 10.1 Signatures

```python
@runtime_checkable
class ConfigBackupProvider(Protocol):
    provider_id: str                      # Eigenschaft, z. B. "config_manager"
    provider_api_version: int             # in SUPPORTED_PROVIDER_API_VERSIONS
    def supported(self, router: RouterRecord) -> bool: ...
    async def async_probe(self, conn: RouterConnection,
                          ctx: ProviderContext) -> Mapping[str, CapabilityStatus]: ...
    async def async_capture(self, conn: RouterConnection, request: CaptureRequest,
                            ctx: ProviderContext) -> ConfigSnapshot: ...
    async def async_collect(self, conn: RouterConnection, request: CollectRequest,
                            ctx: ProviderContext) -> CollectedVersion: ...
    async def async_validate(self, record: BackupRecord,
                             ctx: ProviderContext) -> ValidationInfo: ...
    async def async_compare(self, base: ConfigSource, other: ConfigSource,
                            ctx: ProviderContext, *, base_router: RouterRecord,
                            other_router: RouterRecord) -> ConfigDiff: ...
    async def async_detect_drift(self, conn: RouterConnection, baseline: BackupRecord,
                                 acks: Sequence[DriftAck], ctx: ProviderContext, *,
                                 router: RouterRecord) -> DriftReport: ...
    async def async_prepare_restore(self, conn: RouterConnection, record: BackupRecord,
                                    target: RouterRecord,
                                    ctx: ProviderContext) -> RestorePlan: ...
    async def async_execute_restore(self, conn: RouterConnection, plan: RestorePlan,
                                    authorization: WriteAuthorization,
                                    ctx: ProviderContext) -> RestoreResult: ...
```

### 10.2 `ProviderContext`

Each call has its own context:

| field | Type | Meaning |
|---|---|---|
| `registry` | `RouterRegistryProtocol` | Read access to the registry |
| `read` | `ArtifactReader` = `Callable[[str, str], Awaitable[bytes]]` | `await ctx.read(version_id, kind)`; only the versions of this call, sha256 checked (`BackupIntegrityError`) |
| `installation_key` | `Callable[[], Awaitable[bytes]]` | internal; Modules call `await ctx.async_get_installation_key()` |
| `installation_key_state` | `InstallationKeyState` | `ok` / `lost` / `uninitialised` |
| `correlation_id` | `str \| None` | of the operation |

The key is retrieved each time it is used and is never held;
`async_get_installation_key()` throws `InstallationKeyLostError` while he is lost.

Other rules:

- `ConfigSource = BackupRecord | ConfigSnapshot`.
- `async_compare` gets the `RouterRecord` of both sides (e.g. management host for the
  Classification “Management IP critical”).
- `RouterConnection(router_id, entry_id, api, coordinator, transport)`: `api` is the
  **existing** `OpenWrtAPI` of the entry. New router calls come in as methods
  `api.py`, never as a separate HTTP/SSH in the provider.
- The provider saves, exports and deletes **nothing**; he puts bytes in
  `CollectedVersion` back.
- The provider **does not fire events**. It returns results; the core generates from it
  the events (section 12.3).
- Before each write to the router, the provider calls `api.guard.consume(authorization,
  ...)`.
- Error: Provider throws `ConfigApiError` subclasses (`RouterUnavailableError`,
  `RouterPermissionError`, `OperationTimeoutError`, `BackupIncompleteError`,
  `ArtifactTooLargeError`, …) or `ProviderError(cause=…, error_class=…)`. For
  “Data invalid” `ProviderError(error_class=ErrorClass.INVALID)` is the intended path.
  The core handles unexpected exceptions in `ProviderError`.
- Exactly one provider; a second `register_provider` ⇒ `ProviderConflictError`.

```python
unregister = api.register_provider(ConfigManagerProvider(hass))
entry.async_on_unload(unregister)
```

### 10.3 Snapshot format `uci_normalized` v1

`ConfigSnapshot.configs` is **opaque** for the core: defined by the provider, JSON-capable,
described by `format` + `format_version`. For v1 the form of `config-manager` applies:

```text
configs[<config>] = {
    "sections": {
        <section_key>: {
            "type": <section_type>,
            "options": { <option>: <wert> | [<wert>, ...] | {"secret": "<hmac16>"} },
        },
    },
    "order": [<section_key>, ...],          # Reihenfolge der Sections
}
```

- `order` keeps the order because otherwise an option `type` collides with the section type.
- Secret values are only available as marker `{"secret": "<16 hex>"}`
  (`secret_digest_factory(installation_key)`, `SECRET_MARKER_KEY`, `SECRET_DIGEST_LENGTH`).
  `installation_key_id` of the snapshot names the key.
- Another format needs a new `format` name or a higher `format_version`.

**Hash rule.** `uci_hash` and `content_hash` **always come from the provider** (its canonical
shape). The Core never calculates them and only compares them for equality.
`ConfigSnapshot.checksum` (`canonical_checksum`, `ensure_ascii=True`) is just one
Binding checksum of the core (e.g. `RestorePlan.live_checksum`) and with `uci_hash` not
comparable.

## 11. Drift, base and installation key

### 11.1 Confirmation (`DriftAck`)

| field | Type | Meaning |
|---|---|---|
| `router_id` | `str` | |
| `drift_id` | `str` | stable identifier of the drift (provider) |
| `state` | `DriftAckState` | `acknowledged` (seen, base remains) / `known` (new base) |
| `actor` | `Actor` | Admin user |
| `ts` | `datetime` (UTC) | |
| `note` | `str \| None` | ≤ 500 characters |
| `version_id` | `str \| None` | for `known` **Mandatory**: the version of the confirmed live status; forbidden at `acknowledged` |

With `known`, the core fetches a version of the live status before saving the confirmation
`reason=drift` (or gets the existing one via Dedup) and enters its ID in `version_id`.
The provider receives the confirmations in `async_detect_drift(..., acks, ctx, router=...)`
and sets `DriftReport.ack_state`.

```python
ack = await api.async_acknowledge_drift(router_id, report.drift_id,
                                        state=DriftAckState.KNOWN, actor=admin)
assert ack.version_id is not None
```

### 11.2 Base

`select_baseline(router_id, records, acks, *, explicit_backup_id=None)` and
`api.async_get_baseline(router_id, *, baseline_backup_id=None) -> Baseline | None`:

1. `explicit` – the caller names `baseline_backup_id`; it must be a usable version
   of this router (otherwise error).
2. `known_ack` – the latest `known` confirmation, the version of which is still usable
   (otherwise it will be skipped).
3. `newest_valid` – the latest usable version.

`Baseline.rule` and `DriftReport.baseline_rule` say which rule applied. None
Result ⇒ `None` (the API then throws `BackupNotFoundError` into `async_detect_drift`).

### 11.3 Installation Key

32 random bytes (`INSTALLATION_KEY_BYTES`) in store `openwrt_router.installation_key`. Just
for HMAC digests of secrets in snapshots. **Never** in audit, bus event, diagnosis, log.
The store is created with `private=True` (file rights 0600) and `atomic_writes=True` and
written only once (when creating or after a reset).
`installation_key_id(key)` (16 hex) is public and is attached to versions and snapshots
stamped.

Condition (`installation_key_state(key_readable=, has_versions=, has_acks=)`):

| Condition | When | behavior |
|---|---|---|
| `ok` | Key readable | normal |
| `uninitialised` | first launch, no versions, no confirmations | **only here** does the core generate a key |
| `lost` | Store is missing or unreadable, but versions or confirmations exist | no silent creation; `InstallationKeyLostError`; once event `core.installation_key_lost` (safety ring); Repair issue `ISSUE_INSTALLATION_KEY_LOST`; Digests are considered `not_comparable` |

New key after loss only via the critical action `installation_key_reset`
(`async_request_installation_key_reset` ⇒ Admin approval ⇒
`async_reset_installation_key`, applicant only). Event `core.installation_key_reset`.
The provider then reports `DriftReport.rebaseline for each router during the next drift check
= True` (“Key changed”). This can come **together** with real changes
(`drifted = True` or comparable changes in diff); then the report is a drift
and the core sends the drift events as usual (plus a log entry and counter
`rebaseline_refused`). The core only displays the live status if there is an **all clear**
new base from (`DriftReport.rebaseline_allowed`: `rebaseline`, no drift, none
comparable change, comparison `complete`) **and** only if he has one himself
Knows key change (open re-baseline note according to `installation_key_reset`). A
`rebaseline` without such a note is discarded (counter `rebaseline_unconfirmed`). A
`drifted = False` with comparable changes is considered a drift (counter
`drift_inconsistent`). A `known` confirmation deletes the open note because it itself
sets a new basis.

### 11.4 Completeness of the comparison

`DriftReport.comparison` (`DriftComparison`): `complete`, `partial` (then calls
`not_compared` the configs that could not be read or compared; mandatory) or
`unknown` (the comparison as a whole is not reliable). `complete` with
`not_compared` ⇒ `ValueError`.

- **All clear** (`DriftReport.all_clear`) only for `complete` without drift. Only then sets
  the core returns the drift dedup state.
- Incomplete ⇒ Event `configuration.drift_incomplete` (`data`: `comparison`,
  `not_compared` shortened, `not_compared_count`), the dedup state of a running drift
  remains, a re-baseline does not take place. The condition is stated in the result and in the audit.

Comparability: Was the basis formed with a different key
(`installation_key_id` different) or if the key is lost, the provider reports
secret options as `ChangeKind.NOT_COMPARABLE` and `secrets_comparable=False`. Such
Changes are **not drift** (`ConfigDiff.comparable_changes` omits them).

```python
key = await ctx.async_get_installation_key()      # im Provider
digest = secret_digest_factory(key)               # core_masking
marker = {"secret": digest(f"{config}/{section}/{option}/{value}")}
```

### 11.5 Module key (from follow-up order B1)

`await api.async_get_module_key(module, purpose="") -> bytes` returns 32 bytes, derived
from the installation key with HKDF-SHA256 (RFC 5869, only `hmac`/`hashlib`):

| part | Value |
|---|---|
| salt | `MODULE_KEY_SALT = b"openwrt_router/hkdf-salt/v1"` |
| `info` | `MODULE_KEY_INFO_PREFIX` (`b"openwrt_router/module-key/v1"`), NUL, module name, NUL, `purpose` |
| Length | `MODULE_KEY_BYTES = 32` |
| helper | `hkdf_sha256(...)`, `derive_module_key(installation_key, module, purpose)` (pure, `core_models`) |

- Only a module that registered its event prefix in this core run
  (`register_event_prefix`), gets a key, and only his own (the name is
  part of the derivation). `core` is not a module (`reserved_module`). errors are
  `ConfigApiError` with `reason` `invalid_module` / `reserved_module` /
  `module_not_registered` / `invalid_purpose`; counted in `module_keys_refused`, expenses in
  `module_keys_issued`. In a Python process, this is name checking, not isolation:
  anyone who has code in the same process can specify any name. Module keys separate modules
  So against oversight (wrong name, reversed purpose), not against enemy code in
  same process (Review L3 of PR #56).
- `purpose`: maximum 64 characters `[a-z0-9_.:-]`, excluding `..`. Other purposes ⇒ independent
  key.
- `lost` ⇒ `InstallationKeyLostError`, no replacement. `uninitialised` ⇒ the first use sets
  the real installation key, just like the provider (Log, `keys_created`).
- After `installation_key_reset` all module keys change; Modules recognize this
  `installation_key_id`-Stamping your own data.
- The key is never in Diagnosis, Log, Event or `repr`.

## 12. Events and Audit

### 12.1 `CoreEvent`

| field | Type | Meaning |
|---|---|---|
| `event_id` | `str` | `evt_…` |
| `ts` | `datetime` (UTC) | |
| `type` | `str` | `CoreEventType` value or module type under registered prefix |
| `source` | `str` | e.g. E.g. `core`, `config_manager` |
| `severity` | `Severity` | `info`/`warning`/`critical` (from `net_events`) |
| `result` | `EventResult` | `success`/`failure`/`denied`/`pending`/`info` |
| `router_id`, `entry_id` | `str \| None` | |
| `actor` | `Actor \| None` | |
| `correlation_id` | `str \| None` | |
| `dedup_key` | `str \| None` | only the distinguisher, e.g. E.g. `drift_id` or `error_class` |
| `repeat_count` | `int` | Repeats in cooldown |
| `last_repeat_at` | `datetime \| None` | last repeat |
| `data` | `Mapping` | **only IDs and counters, never configuration values**; read-only, additionally masked on output |
| `security_relevant` | `bool` (default `False`) | from B3: set by the module (`emit(..., security_relevant=True)`) ⇒ Safety ring |
| `audit_mandatory` | `bool` (default `False`) | from B3: set by the audit log if the module has registered the type as requiring an audit ⇒ no Dedup |
| `client_ref` | `str \| None` | from B8: Client as pseudonym `cli_<16 hex>` (`CLIENT_REF_PATTERN`, from `pseudonymise_identifier("client", …)` with the module key); a raw MAC or another pseudonym ⇒ `ValueError` |
| `confidence` | `float \| None` | from B8: certainty of a finding, finally, 0..1 (`int` becomes `float`; `bool`, text ⇒ error) |
| `classification` | `str \| None` | from B8: Machine code of the report, `EVENT_CLASSIFICATION_PATTERN` = `[a-z0-9][a-z0-9_.:-]{0,63}` (e.g. `port_scan`, `rogue_ap.suspected`) |
| `incident_ref` | `str \| None` | from B8: Identification of an incident of the module (`check_token`: 1-128 characters `[A-Za-z0-9._:@-]`, no `..`) |
| `radio_id` | `str \| None` | from B8: radio interface, e.g. E.g. `radio1` (`check_token`) |
| `dedup_scope` | Property | `(router_id or "-", type, dedup_key)` or `None` |
| `audit_ring` | Property | `general` / `security` |

`EmitResult(event, published, deduplicated)` is the return of `emit`.

A module sets the B8 fields (`EVENT_REF_FIELDS`) via `emit(..., client_ref=…,
confidence=…, classification=…, incident_ref=…, radio_id=…)` (audit log and API). All
Standard `None`; They are in `to_dict()`/`from_dict()`, in the store and in the bus payload
**not** part of the Dedup area and are not masked (they only take pseudonyms and
codes). Old entries read unchanged; an older core ignores the new ones
Key (`from_dict` only reads named keys), hence no store version.

Bus event `EVENT_CORE = "openwrt_router_core_event"` with `CoreEvent.to_dict()`; consciously
separated from `EVENT_INCIDENT`, `net_rules` remains unchanged. The event ends up in the recorder
and in the logbook (`logbook.py` shows `<type>: <result>` under the entry title, never one
user). Each `user_id` in the bus payload (`actor.user_id` and nested) is a
Pseudonym `usr_<12 hex>` (`core_masking.pseudonymise_user_ids`, the same helper as in the
diagnosis). Audit store, `api.events(...)` and `subscribe` listeners keep the real ID.

Salt of the bus pseudonym (from follow-up order B1): Is the installation key when loading
of the core (`ok`), the salt is `derive_core_key(key, "bus_pseudonym")` (HKDF like
§11.5, owner `core`): **same user, same pseudonym across restarts**,
up to a `installation_key_reset`. Without key (first start, `lost`, store not
loaded) the salt remains random for this run; that counts `bus_salt_ephemeral` and stands
once in the log. Sending never fails because of this; the core does not create a key for this.
Consideration: A stable pseudonym leaves recorder and logbook entries for a user
Link restarts (wanted for evaluations), but also by everyone who
Recorder reads. It doesn't reveal the user himself: without the installation key
the pseudonym is not reversible and cannot be recalculated. The diagnosis continues to progress
Download a fresh salt so that two downloads cannot be linked.

### 12.2 Two Audit Rings

| Ring | Size | Storage | Content |
|---|---|---|---|
| `general` | `AUDIT_MAX_EVENTS` = 1100 (since 1.53.0, before 1000): Share `AUDIT_CORE_SHARE` = 400 for the core, `AUDIT_MODULE_SHARE` = 100 for each of the `AUDIT_SHARED_MODULES` = 7 modules | `AUDIT_RETENTION_DAYS` = 90 | everything else |
| `security` | Core entries `SECURITY_AUDIT_MAX_EVENTS` = 500; plus module entries with their own quota (from Review M2): `SECURITY_MODULE_QUOTA` = 100 per module, `SECURITY_MODULE_MAX_EVENTS` = 500 for all modules | 90 days | each `security.*` type and `SECURITY_EVENT_TYPES` (export, delete, adoption, restore steps, installation key lost/new); safety-relevant module events |

Displacement in the security ring (from Review M2 of PR #56): Who owns an entry decides
the type (`security_owner`: core type ⇒ core, otherwise `source`), not a freely set field;
`register_event_prefix(..., module="core")` ⇒ `ValueError`. A core entry only displaces
the oldest core entry (counter `evicted_security`). A module entry is displaced at the
Quota of its module whose oldest entry; If all module entries are full, it works
the oldest entry of the module with the most entries. A core entry never gives way to one
Module entry, and a flooding module does not displace another module as long as it itself
is at his quota. Repressed module entries include `module_security_evicted` and
`summary()["security_module_evicted"]` (per module), plus one per module and run
Warning in log; `summary()` calls `security_core_entries`, `security_module_entries` (each
module) and `security_module_total`. A list `security` is saved as before; a
Older store loads unchanged, the same quotas apply when loading (no store version).
An older core reads a newer store with its old rule (the 500 most recent
Entries of the ring).

`audit_ring_for(type)` decides, from B3 additionally `CoreEvent.security_relevant`: a
Module marks its own event as safety-relevant, then it is in the safety ring
(Default: general; counter `security_relevant_module_events`). Core types keep theirs
ring. A Dedup window only counts in the same ring: a security-relevant event increases
never the `repeat_count` of a general entry in the same area. This is how many people suppress things
Backup events never leave the security trail. Persists in store `openwrt_router.audit`. `api.events(..., ring=None)`
reads both rings, `ring=AuditRing.SECURITY` only one.

### 12.3 Types and who sends them

`router.registered`, `router.identity_changed`, `router.duplicate_suspected`,
`router.capabilities_changed`, `router.orphaned`, `router.adopted`,
`configuration.backup_created`, `configuration.backup_failed`,
`configuration.backup_recovered`, `configuration.backup_validated`,
`configuration.backup_protection_changed`, `configuration.backup_exported`,
`configuration.backup_deleted`, `configuration.retention_applied`,
`configuration.drift_detected`, `configuration.drift_acknowledged`,
`configuration.change_critical`, `configuration.change_unknown`,
`configuration.drift_incomplete`,
`configuration.integrity_failed`, `configuration.restore_checked`,
`configuration.restore_requested`, `configuration.restore_approved`,
`configuration.restore_rejected`, `configuration.restore_completed`,
`configuration.restore_failed`, `configuration.storage_swept`,
`configuration.storage_limit_exceeded`,
`security.authorization_denied`, `security.authorization_consumed`,
`security.authorization_granted`,
`security.approval_requested`, `security.approval_approved`, `security.approval_rejected`,
`security.approval_expired`, `core.installation_key_lost`, `core.installation_key_reset`,
`core.store_recovered`;
new in 1.44.0: `security.acl_deployed`, `security.acl_deploy_failed`,
`security.ssh_pin_pending`, `security.ssh_pin_confirmed`, `security.ssh_pin_mismatch`,
`security.ssh_pin_reset`, `configuration.router_archived`;
new (Review PR #55): `router.forgotten`;
new (follow-up order B5): `core.active_action_granted`, `core.action_rate_limited`.

- `core.active_action_granted` (Ring `general`, auditable): a `active` action
  was granted. `data` like `security.authorization_granted` (`action`,
  `authorization_id`, `approval_id` = `null`, `verification_id`, `bound`).
- `core.action_rate_limited` (Ring `general`, warning, not subject to audit,
  `dedup_key` = Action, Cooldown = Limit Window): `action`, `reason`
  (`rate_limited`), `retry_after`, `max_calls`, `per` (seconds).

- `router.forgotten` (Ring `security`, audit-required): an orphaned data record was created
  deleted. `data`: `reason` (`aged`/`capped`), `orphaned_at`, `has_versions`,
  `last_entry_id`, `retention_days`, `max_orphans`.

- 1.44.0, all in the ring `security` and, except `ssh_pin_pending`, audit-required:
  - `security.acl_deployed` (Warning): `AclDeployResult.to_dict()` (including `command`,
    `rollback_command`, `backup_path`, `transport`, `changed`, `rpcd_restarted`, steps,
    checksums), plus `approval_id` and `post_step_errors`.
  - `security.acl_deploy_failed`: `reason`, in case of typographical errors `written` and
    `rollback_command`.
  - `security.ssh_pin_pending` (Warning, `dedup_key` = Fingerprint): `fingerprint`,
    `algorithm`, `first_seen`, `action = ssh_pin_confirm`.
  - `security.ssh_pin_confirmed` (Warning): `fingerprint`, `algorithm`, `policy`.
  - `security.ssh_pin_mismatch` (critical): `reason`, `expected_fingerprint`,
    `presented_fingerprint`.
  - `security.ssh_pin_reset` (Warning): `previous_state`, `previous_fingerprint`.
  - `configuration.router_archived` (ring `security`, judgment Q5): `moved`, `target`
    (`removed/<router_id>` or `null`), `versions`; for error `moved = false`, `cause`.

- `core.store_recovered` (Ring `general`, audit-required, heavy `warning`): a
  Core store (`openwrt_router.router_registry` or `openwrt_router.audit`) was unreadable or
  had an unknown major version; the file was saved as `.bak` and new
  constructed. `data`: `store`, `backup_written`, additionally in the registry
  `adoption_links_lost` and `lost_router_ids` (router IDs whose adoption was remade
  must be; determined from the audit log, not automatically restored).
  If only individual entries in an otherwise readable registry store are unreadable, they become
  skipped over; the event then comes with `backup_written = false` and
  `records_skipped` (number).
- **Only the core** sends types in `CORE_EVENT_NAMESPACES` (`router.`, `configuration.`,
  `security.`, `core.`; `is_core_event_type`). `emit` of a module with such a type ⇒
  `ValueError`.
- The core generates from provider results: from a `DriftReport`
  (`drift_event_types(report)`) `drift_detected` (at `drifted`), `change_critical` (at
  `critical_count > 0`), `change_unknown` (for `unknown_count > 0`), each with
  `dedup_key = drift_id`, plus `drift_incomplete` when comparing `partial`/`unknown`;
  nothing only with a permitted re-baseline (`rebaseline_allowed`, Section 11.3). From a `ValidationInfo`
  (`integrity_failed(validation)`, Status `invalid`/`corrupt`/`missing`)
  `integrity_failed`.
- Modules only send their own types under their own registered prefix, which is **not** in
  lies in a core namespace, e.g. E.g. `security_center.` or `self_healing.`. (For
  Capabilities remain `security.<modul>.` permitted, Section 5.)
- `security.approval_*` apply to critical actions other than restore (export, delete,
  ACL distribution, key reset, module actions); Restore keeps its `restore_*` types.

### 12.4 Dedup and cooldown

- Range: `(router_id or "-", type, dedup_key)` (`CoreEvent.dedup_scope`).
- Repeat in fixed cooldown window: **not** on the bus; the saved entry
  gets `repeat_count + 1` and `last_repeat_at`; `EmitResult(published=False,
  deduplicated=True)`.
- **Audit-required types** (`AUDIT_MANDATORY_EVENT_TYPES`) ignore `dedup_key`: everyone
  is written as a separate entry.
- Error: `dedup_key = error_class`, cooldown `FAILURE_EVENT_COOLDOWN` (24 h); the first
  Success after that fires `backup_recovered` and resets the area.
- Drift: `dedup_key = drift_id`; the same drift fires once. The `drift_id` is new
  awarded when the drift disappears (`drifted=False`) or the base changes; a
  So recurring drift fires again.
- Achievements (`backup_created`) only with new version, never with Dedup hits.

### 12.5 Audit requirement and module events

Every guard decision and every `consume`, plus: manual backup, protection on/off, drift
confirmed/known, dry run and compatibility check (`restore_checked`), export (who, when,
which version, which artifact), deletion, retention, adoption, loss and reset of the
Installation key, rebuilding a core store (`core.store_recovered`).

**Module's own mandatory types (from B3).** `api.register_audit_mandatory_types(types, *,
module) -> remover`: each type must be under a prefix that registers this module
has (not the naked prefix); Core types, reserved namespaces, types of other modules
and `module="core"` ⇒ `ValueError` (then nothing will be registered). Consequence: no dedup
(`CoreEvent.audit_mandatory = True`, `dedup_scope = None`), each occurrence will
saved and sent; Open Dedup windows of these types end immediately. Counter
`module_mandatory_types`. Undo: the return value, deregistering the prefix
(`register_event_prefix` now provides a remover; ignoring it behaves like
in 1.44) and the end of the core (the next core starts without registrations). The
No module can change core types in `AUDIT_MANDATORY_EVENT_TYPES`.

```python
remove_prefix = api.register_event_prefix("security_center.", module="security_center")
api.register_audit_mandatory_types(["security_center.login_failed"], module="security_center")
api.emit("security_center.login_failed", source="security_center", router_id=router_id,
         security_relevant=True, result=EventResult.FAILURE, data={"attempts": 3})
res = api.emit("security_center.port_scan", source="security_center", router_id=router_id,
               entry_id=entry.entry_id, severity=Severity.WARNING,
               result=EventResult.INFO, dedup_key="port_scan", data={"count": 12})
if res.deduplicated:
    _LOGGER.debug("repeat %d", res.event.repeat_count)

def _on_event(event: CoreEvent) -> None:
    if event.type == CoreEventType.DRIFT_DETECTED:
        hass.async_create_task(refresh_drift_view(event.router_id))

unsubscribe = api.subscribe(_on_event)   # Listener sind synchron und kurz
recent = api.events(router_id=router_id, types=[CoreEventType.BACKUP_FAILED], since=t0)
denials = api.events(ring=AuditRing.SECURITY, types=[CoreEventType.AUTHORIZATION_DENIED])
```

## 13. Masking

There is **exactly one** implementation: `core_masking.py`. It is the superset of the
previous core masking and `config_mask`/`config_const` of the `config-manager` branch.
`config-manager` imports them and does not keep its own list; `core_masking` does not import
`config_*` module.

| Function | Purpose |
|---|---|
| `is_secret_key(name, extra_keys=())` (= `is_secret_name`) | Name sounds like a mystery. Order: exact name (also normalized: periods, quotes, `--`) ⇒ `SAFE_KEYS`/`SAFE_SUFFIXES` ⇒ substrings ⇒ pattern `_key$`, `^key\d*$`, `pin$` ⇒ words (also CamelCase) |
| `is_secret_option(config, section_type, option)` | the same plus context rules (`SECRET_CONTEXT_OPTIONS`, e.g. `ddns`, `rpcd`, `wireguard_*`, `openvpn`) |
| `is_secret_path(path)` | Archive path with secrets (`SECRET_ARCHIVE_PATHS`, 28 patterns, e.g. `etc/shadow`, `etc/config/wireless`, host keys) |
| `secret_digest_factory(key)` | HMAC-SHA256, 16 hex, key ≥ 16 bytes |
| `redact_text(text)`, `scrub_text(text \| None)` | Free text: PEM blocks, URL credentials, `Bearer`/`Basic`/`Digest`, UCI/assignment/flag forms (`option key '…'`, `password=…`, `--password …`), crypt hashes, WireGuard keys, long tokens. IDs (`bkp_…`, `rtr_…`) and sha256 remain. |
| `mask_secrets(data, *, extra_keys=())` | Key mode for `to_dict()`: secret keys ⇒ `**REDACTED**`, dataclasses ⇒ masked dicts, `bytes` ⇒ `**REDACTED**`, markers ⇒ `**REDACTED**`; Strings remain under normal keys |
| `mask_for_output(data, *, extra_keys=())` | Output barrier (log, diagnosis, UI): as above, additionally each string scrubbed by `redact_text` (except under `SAFE_KEYS`/`SAFE_SUFFIXES`) and exceptions |
| `mask_value(value)` | a value; `None` and `bool` remain |

Name lists: `SECRET_OPTIONS` (UCI options, including `key`, `key1`–`key4`, `psk`, `sae_password`,
`r0kh`, `r1kh`, `pincode`, `wps_pin`, `private_key`, `preshared_key`, `password`, …),
`SECRET_EXTRA_NAMES` (`authorization`, `cookie`, `set_cookie`, `proxy_authorization`,
`session`, `session_id`, `sessionid`, `sid`, `sysauth`, `ubus_rpc_session`),
`SECRET_SUBSTRINGS` (`apikey`, `credential`, `pass`, `private`, `psk`, `pwd`, `secret`,
`token`), `SECRET_WORDS` (including `auth`, `privkey`, `session`, `bearer`, `community`), in addition
`DIAGNOSTICS_REDACT_KEYS`. Remain readable `SAFE_KEYS` (`key_mgmt`, `auth_server`,
`auth_port`, `keepalive`, `persistent_keepalive`, `ft_psk_generate_local`, `dedup_key`,
`contains_secrets`, `sha256`) and names on `_count`, `_hash`, `_sha256`, `_id`, `_ids`.

- Mask all `to_dict()` of the types with configuration content; Free text fields
  (`ConfigApiError.message`, `CompatibilityIssue.message`, `RestoreStep.description`,
  `RestoreResult.message`, `ApprovalRequest.reason`, `CapabilityStatus.reason_text`).
  scrubbed. Checksums (`ConfigSnapshot.checksum`, `RestorePlan.checksum`) run via the
  **unmasked** content.
- Cycles ⇒ `**REDACTED**`, depth > `MAX_DEPTH` (64) ⇒ `**TRUNCATED**`. The input will never
  changed.
- Border: name and pattern based. A secret under a neutral key in one
  Format that does not match a pattern will not be recognized; that's why events only carry IDs and
  Counter.

```python
_LOGGER.debug("snapshot %s", mask_for_output(snapshot.configs))
```

**Value-dependent exceptions (from follow-up order B4).** Only the broad output rule changes;
`is_snapshot_secret` remains the same (a UCI option `radio_key` remains masked in the diff).

| Rule | names | Value remains readable | Value is masked |
|---|---|---|---|
| Identifiers (`is_identifier_name`, from Review M1 of PR #56) | `IDENTIFIER_KEY_NAMES`: `finding_key`, `incident_key`, `recommendation_key`, `rule_key`, `scope_key`, `sort_key`, `translation_key` (words with `_` connected, digits remain: `ruleKey`, `RULE-KEY` yes, `rule_key2` no). They remain **secret names** for `is_secret_key`; only the Walker and `redact_text` show a value. | only a string after `is_identifier_value`: Core ID (`xxx_<32 hex>`, `xxx_<16 hex>`) or slug `[a-z0-9][a-z0-9_.:-]*` with at most `IDENTIFIER_VALUE_MAX_LENGTH` = 64 characters, which does not look like key material; in the free text exactly such a token, then end, `,`/`;` or the next `name=` | everything else: dict, list, tuple (never entered), number (a PIN is a number), mixed case, spaces, special characters, PEM, base64 from 22, hex from 32; in free text, a phrase up to the end of the line; in escaped JSON always; applies to keys, `{"key": "rule_key", "value": …}` records and free text |
| Counter (`is_counter_name`) | Ending `COUNTER_SUFFIXES` (`_failures`, `_failed`, `_fail`, `_errors`, `_attempts`, `_retries`, `_total`), not exactly secret, no match for the precision pattern, no secret substring and (from review L1 of PR #56) **no word from `SECRET_WORDS`** (`pin`, `pincode`, `otp`, `psk`, `auth`, `key`, `session`, `sae` …, also written together) | Numbers (`int`/`float`, a stand-alone number in free text) | any other value; any value under `pin_total`, `wps_pin_attempts`, `otp_total`, `auth_failures` (a PIN or one-time password is a number) |

Deliberately not listed: real key names such as `group_key`, `wpa_key`, `public_key`.
Not since Review M1 because they have a secret elsewhere: `client_key`
(TLS/MQTT client key; clients are named `client_ref`), `device_key` (IoT device key),
`message_key`/`msg_key` (message key in Signal/MTProto), `router_key`
(Tor router key), `entry_key` (key entry of a keystore),
`cache_key`/`lookup_key` (often built from credentials), `event_key` (webhook/event service
key), `radio_key` (no certain meaning; modules have `radio_id`). They are back
as masked on `main`.
Limit: a password of lowercase letters and numbers without spaces (`hunter2`) below
an identifier name remains readable; Identifier names never belong to module data
Configuration values. In
masked, nested JSON, the old rule still applies (under a secret name
masked).
Consequence of L1: the counter rule no longer overrides secret names; she remains as
Interface exists and only affects names that are not secret anyway
(`wan_failures`). `auth_failures`, `auth_errors`, `wifi_auth_failures` are back to normal
`main` masked; a module that wants to output such counters in a readable manner calls them without
secret word (e.g. `wifi_login_failures`).

**Network identifiers.** Core masking masks MAC, IP, hostname, SSID and BSSID
**not**. If you have to hide it, take your module key (§11.5) and

- `pseudonymise_identifier(kind, value, key) -> str` (pure, no I/O, deterministic):
  `kind` ∈ `mac`, `ip`, `hostname`, `ssid`, `bssid`, `client` (client = its MAC);
  Result `<Präfix><16 hex>` (`IDENTIFIER_PSEUDONYM_HEX_LENGTH`, total 20 characters),
  Prefixes `IDENTIFIER_PSEUDONYM_PREFIXES`: `mac_`, `ipa_`, `hst_`, `ssd_`, `bss_`, `cli_`.
  HMAC-SHA256 over `b"openwrt_router/identifier/v1"`, NUL, type, NUL, normalized value;
  the type belongs to the input (the same MAC as `mac` and as `client` is not
  linkable). Normalization: MAC/BSSID/Client small with `:` (`AA-BB-…`,
  `aabb.ccdd.eeff`, mere 12 hex), IPv4/IPv6 canonically compressed, hostname small without
  final point, SSID unchanged (large/small counts, 1-32 bytes). `ValueError`
  unknown type, wrong value or key less than 16 bytes, `TypeError` for one
  Non-string.
- `pseudonymise_fields(data, key, fields)`: Copy in which strings (also in lists) under the
  Field names are replaced by `fields` (`{"mac": "mac", "ip": "ip"}`); become invalid values
  `IDENTIFIER_INVALID` (`**INVALID_IDENTIFIER**`, never the raw value), `None` remains.

## 14. Error

All errors inherit from `ConfigApiError(HomeAssistantError)` and have `code`,
`error_class`, `message`, `router_id`, `retryable`, `details` and `to_dict()` (Details
masked, message scrubbed). `code` and `error_class` never change within v1.

| class | `code` | `error_class` | When | Retryable |
|---|---|---|---|---|
| `ConfigApiError` | `config_api_error` | `internal` | Base class | no |
| `ApiVersionError` | `api_version_unsupported` | `unsupported_version` | API or provider version not supported | no |
| `RouterNotFoundError` | `router_not_found` | `not_found` | unknown router or entry ID | no |
| `RouterIdentityError` | `router_identity_error` | `conflict` | Adoption rejected, orphan record used as active | no |
| `RouterUnavailableError` | `router_unavailable` | `unreachable` | Entry not loaded or router offline | yes |
| `RouterAuthError` | `router_auth_failed` | `auth` | Login refused on router | no |
| `RouterPermissionError` | `router_permission_denied` | `permission` | rpcd ACL/SSH user without permission | no |
| `OperationTimeoutError` | `operation_timeout` | `timeout` | Router call or operation too slow | yes |
| `CapabilityUnavailableError` | `capability_unavailable` | `not_available` | Capability is missing (also restore in phase 1) | no |
| `ProviderUnavailableError` | `provider_unavailable` | `not_available` | no provider registered | no |
| `ProviderConflictError` | `provider_conflict` | `conflict` | second provider | no |
| `AuthorizationError` | `authorization_denied` | `denied` | Guard rejects, actor unknown/unverified, or `consume` fails (`details.reason`: `not_admin`, `unverified_actor`, `unknown_user`, `unknown_authorization`, `already_used`, `expired`, `action_mismatch`, `router_mismatch`, `checksum_mismatch`, `actor_required` (#111), `unknown_router` (#113), …) | no |
| `ApprovalRequiredError` | `approval_required` | `approval` | critical action without a released application (still `pending`) | no |
| `ApprovalInvalidError` | `approval_invalid` | `approval` | Application unknown, expired, used, rejected, bound differently, not redeemed by applicant | no |
| `BackupNotFoundError` | `backup_not_found` | `not_found` | Version unknown | no |
| `BackupIntegrityError` | `backup_integrity_failed` | `checksum_mismatch` | sha256/Size does not fit | no |
| `BackupMetadataError` | `backup_metadata_invalid` | `invalid` | Metadata broken or newer than supported | no |
| `BackupIncompleteError` | `backup_incomplete` | `incomplete` | no usable artifact retrieved | no |
| `ArtifactTooLargeError` | `artifact_too_large` | `too_large` | Artifact or router quota too large | no |
| `StorageFullError` | `storage_full` | `storage_full` | Total limit reached, nothing written | no |
| `StorageError` | `storage_error` | `storage_error` | File system error | no |
| `UnsupportedStorageFormatError` | `storage_format_unsupported` | `invalid` | unknown `storage_format` | no |
| `InvalidStorageRefError` | `storage_ref_invalid` | `invalid` | Locator not a simple filename or outside the router folder (`details.reason`: `bad_locator`, `path_escape`) | no |
| `VersionProtectedError` | `version_protected` | `conflict` | `delete` with protected versions (`details.version_ids`), nothing deleted | no |
| `InstallationKeyLostError` | `installation_key_lost` | `not_available` | Installation key lost while versions or confirmations exist | no |
| `RestoreIncompatibleError` | `restore_incompatible` | `incompatible` | Version does not match the target router | no |
| `OperationInProgressError` | `operation_in_progress` | `busy` | Router lock occupied | yes |
| `ProviderError` | `provider_error` | `internal` (overwritable) | unexpected provider error, cause chained, only type name in `details.cause` | no (overwritable) |
| `RateLimitedError` | `rate_limited` | `rate_limited` | too many calls for an action (per router); nothing done. `retry_after` (seconds, finite, ≥ 0) as an attribute, in `details.retry_after` and above in `to_dict()` (from B6); the Guard supplies it for `active` actions over their `RateLimit` (`details.reason` `rate_limited`, `action`, `audit_id`; from B5) | yes (firm) |
| `SafetyRefusedError` | `safety_refused` | `safety_refused` | Core or module rejects because the action is unsafe (e.g., disconnects management connection); no question of rights. `reason` (attribute and `details.reason`, pattern `SAFETY_REASON_PATTERN` = `[a-z0-9][a-z0-9_.:-]{0,63}`) (from B6) | no (firm) |

`ErrorClass` also contains the eleven classes from `config-manager` 12.2 (`unreachable`,
`timeout`, `auth`, `permission`, `not_available`, `too_large`, `incomplete`, `invalid`,
`checksum_mismatch`, `storage_full`, `storage_error`) and is also available in
`BackupRecord.error_class` and used as `dedup_key` by `backup_failed`.

`rate_limited` and `safety_refused` (from B6) are **call classes**
(`NON_PERSISTED_ERROR_CLASSES`): they describe a rejected call and never land
in a saved data set. `VersionMeta` and `BackupRecord` support them
`ValueError` from; `version_error_class` maps it to `busy` or `denied`. An older one
Therefore, Core never reads an unknown value; the new value is additive, without
`BACKUP_METADATA_VERSION` increase (exception to the rule in §2 because it never persists).

```python
try:
    await api.async_create_backup(router_id, reason=BackupReason.SCHEDULED, actor=Actor.system())
except ConfigApiError as err:
    if err.retryable:
        schedule_retry()
    _LOGGER.warning("backup failed: %s", err.to_dict())
```

## 15. Alignment with config-manager section 12

Any remaining deviation between the requirements in `config-manager` (Plan,
Sections 5, 9.1, 12, 20) and this Agreement. The 14 points of contract comparison
`5c9d248` can be found in Section 19.2.

| `config-manager` | This contract | Reason/what to do |
|---|---|---|
| 12.1 `version_id` | `backup_id` + alias property `version_id`, type alias `VersionRecord` | a name in the index, alias for both ways of speaking |
| 12.1 `kind` (`scheduled`/`manual`/`drift`/`release_change`) | `reason: BackupReason` (all four values ​​present, plus more) | For us, `kind` is the type of artifacts (`backup_type`) |
| 12.1 `archive_sha256` | `artifacts["archive"].sha256`, derived as `record.sha256` | one sha256 per artifact, no double truth |
| 12.1 `size_bytes` per artifact | `ArtifactRef.size_bytes`; `record.size_bytes` = Sum | – |
| 12.1 `storage_ref` per artifact | `artifacts[kind].storage: StorageRef` | – |
| 12.1 `release_version` | `openwrt_version` (+`compatibility.openwrt_version`) | existing name in core |
| 12.1 `protected` “only via release” | Action `protect`: mutating, admin users only, instant decision (no two-step approval) | Protection does not reduce risk; two-stage would only be friction |
| 12.2 `put_version(...) -> version_id` | `async_put_version(..., *, authorization) -> PutVersionResult(record, created)` | Dedup hit must be detectable; Writing requires authorization (`backup`) |
| 12.2 `delete_versions(ids)` “retention or release only” | `async_delete_versions(ids, *, authorization)` with `prune` (core only, after `plan_retention`) or `delete` (critical, protected ⇒ `VersionProtectedError`) | Retention rule comes from module (`RetentionPolicy`), execution from Core |
| 12.2 `set_protected`, `put_drift_ack` | with `authorization` (`protect` / `drift_ack`) | – |
| 12.2 Operations without `async_` | all with `async_` prefix | HA Convention |
| 12.3 Encryption “according to Q3” | none of your own; `storage_format="plain-v1"`, `encrypted=False` | Addendum 2.2 |
| 12.4 / 9.1 Event Names | `config_backup_succeeded` → `configuration.backup_created`; `config_backup_failed` → `configuration.backup_failed`; `config_backup_recovered` → `configuration.backup_recovered`; `config_drift_detected` → `configuration.drift_detected`; `config_drift_acknowledged` → `configuration.drift_acknowledged`; `config_restore_checked` → `configuration.restore_checked` | Core schema with dot namespace; a bus event `openwrt_router_core_event`, type in field `type`; sent only from Core |
| 12.4 Dedup and Cooldown | `CoreEvent.dedup_key` + `dedup_scope`, `FAILURE_EVENT_COOLDOWN` 24 ​​h, implementation in the core (`emit`) | – |
| 12.4 Audit for export “who, when, which version” | yes, plus artifact and application/release as `security.approval_*` in the security ring | – |
| 12.5 Release “synchronously released/rejected/waiting + identifier” | `authorize()` ⇒ `AuthorizationDecision(state, audit_id, …)` | – |
| 12.5 `export` as a write action | `export` is **critical**: application ⇒ admin approval ⇒ a download by the applicant | Addendum 2.1; first `authorize` returns `pending`, not `approved` |
| 12.5 `restore` “later” | in the contract, phase 1 `CapabilityUnavailableError` | Addendum 2.3 |
| 12.6 Samples “once during setup and after ACL redistribution” | additionally after a firmware change | new firmware can change rpcd ACL and CGI |
| 12.6 `config.uci_read` “per config” | `CapabilityStatus.detail = {config_name: bool}` | – |
| 11.6 Diff `changed` | `ChangeKind.MODIFIED` (`"modified"`) | existing value; Provider maps |
| 11.6 Area/Risk as Enums | `ConfigChange.area`/`risk` as `str`; Counter `critical_count`/`unknown_count` in `DriftReport` | Classification belongs to the provider |
| 9.2 Sensors per router | not in the core contract | Entities builds `config-manager` (Group II) with `router_id` from the registry |
| Q2 Owned ACL v9 | Core, later: tiered ACL, offered only, action `acl_deploy` (critical, admin users only) | Addendum H/2.4 |
| Q6 SSH Host Key | TOFU only for the config path, later | Addendum H |
| Q10 panel container | Core creates “Enterprise” after merging 1.43.0 | Addendum H |
| Masking `config_mask`/`config_const` | merged into `core_masking` (Section 13) | an implementation |

## 16. Restore in phase 1

Available: Dry Run (`async_prepare_restore`), compatibility
(`async_check_restore_compatibility`), Preview (`RestorePlan.diff`, `instructions` as
i18n key for instructions) and export. Both are considered
`configuration.restore_checked` audited.

Not available: Throw `async_request_restore` and `async_execute_restore`
`CapabilityUnavailableError(capability="config.restore")`, as long as the provider
`config.restore` does not report as available. A later phase brings up Restore
UCI level with rollback (own plan). Whether a `pre_restore` backup before a restore
is mandatory is open (Section 19.4).

```python
plan = await api.async_prepare_restore(backup_id, router_id, actor=admin)
if not plan.compatibility.compatible:
    show(plan.compatibility.issues)
try:
    await api.async_request_restore(plan, actor=admin)
except CapabilityUnavailableError:
    show(plan.instructions)   # Phase 1: Anleitung statt Ausführung
```

## 17. Expansion points

| Module | Uses | Example |
|---|---|---|
| Security Intelligence (`security_center`) | Event Prefix `security_center.`, Capability Prefix `security.`, `subscribe`, Read Safety Ring | `register_event_prefix("security_center.", module="security_center")`; responds to `security.authorization_denied` |
| Network Intelligence | `links.incident_id`, `BackupReason.INCIDENT`, Drift as context (read only) | Critical Incident Backup: `async_create_backup(..., reason=INCIDENT, links=BackupLinks(incident_id=…))` (never deduplicated) |
| Network Time Machine | `async_list_backups(since=…)`, `async_compare(ConfigRef.backup(a), ConfigRef.backup(b))`, `events(since=…)` | Timeline of versions and events |
| Firmware Lifecycle | `BackupReason.PRE_FIRMWARE_UPDATE`/`RELEASE_CHANGE`, `FirmwareInfo`, `CompatibilityInfo` | before update `async_create_backup`, after update samples new |
| Self Healing | `register_action("self_healing.<aktion>", CRITICAL, …)`, `BackupReason.PRE_CHANGE`, correlation ID | Backup + release before each procedure, all with a `correlation_id` |
| Diagnosis (`net_diagnostics`) | Event prefix `net_diagnostics.`, capability prefix `diag.` **or** `log.` (one detector, one prefix), `active` actions with `RateLimit` (§6.3) | `register_capability_detector("net_diagnostics", detect, prefix="diag.")` reports `diag.traceroute`; a name outside the prefix (e.g. `log.syslog`) is discarded and counted |

### 17.1 Docking the modules (1.44.0)

| Module (`module=`) | Event Prefix (`MODULE_EVENT_PREFIXES`) | Capability Prefix (`MODULE_CAPABILITY_NAMESPACES`) | Core own names in it | ACL levels |
|---|---|---|---|---|
| `security_center` | `security_center.` | `security.` (or `log.`) | – | later (`security.`) |
| `net_diagnostics` | `net_diagnostics.` | `diag.` (or `log.`) | – | later (`diag.`) |
| `wifi_rf` | `wifi_rf.` | `rf.` (or `log.`) | `rf.txpowerlist`, `rf.survey`, `rf.scan` (`CORE_OWNED_MODULE_CAPABILITIES`, from the ACL) | `rf_scan`, `rf_survey` |
| `self_healing` (C2-H, K1-4) | `self_healing.` (the manual pressures write under the own module `self_healing_manual` with `self_healing_manual.`) | – | – | – (restart via the rpcd login, no own ACL level) |
| Provider (`config-manager`) | – (the core sends `configuration.*`) | `config.` (only above `async_probe`) | – | `config_backup_read` (only with option) |

```python
api.register_event_prefix("wifi_rf.", module="wifi_rf")        # nur das eigene Präfix
api.guard.register_action("wifi_rf.set_channel", ActionClass.CRITICAL,
                          module="wifi_rf", admin_user_only=True)
remove = api.register_capability_detector(
    "wifi_rf", detect, prefix="rf.", signature=lambda data: data.get("wifi_radios"))
unsubscribe = api.subscribe(on_event)
```

- `detect(record, data) -> Mapping[str, CapabilityStatus]` is synchronous and does **no**
  I/O; it only runs if the core's capability signature or its own
  `signature(data)` changes. A module has at most one detector and therefore **one**
  Prefix: its own namespace (or a prefix below it) **or** `log.`, not both.
  The module name is the one from `MODULE_EVENT_PREFIXES` (`net_diagnostics`, not
  `net-diagnostics`); an unknown name under a foreign namespace ⇒ `ValueError`.
- Register ⇒ `ValueError` at: prefix without a period at the end, core namespace
  (`transport.`, `data.`, `stream.`, `pkg.`, `config.`), foreign module namespace, second
  detector of the same module; `TypeError` for non-callables.
- Reported names outside of the prefix, Core's own names, values that are not
  `CapabilityStatus`, or whose `capability` does not match the key
  discarded and counted (`detector_entries_refused`, warning in the log). An exception in
  Detector counts `detector_errors`, logs a warning and leaves the poll untouched.
- The capability view of the registry can run until the next poll (ruling e):
  a new detector, option or ACL observation triggers the reassessment;
  It becomes visible the next time you read it after the poll or immediately where the core itself
  reevaluated (option, ACL distribution).

## 18. Later (only documented, no code)

Built in 1.44.0 (previously only documented here): staged rpcd ACL as an offering
(`docs/dev/acl-tiers.md`), SSH pinning with confirmation, panel container "Enterprise",
Option `config_backup_enabled`. Open:

- **Restore at UCI level** with rollback.
- **Sharing interface** (Panel/WebSocket) for export, deletion, `acl_deploy`,
  `ssh_pin_confirm`, `ssh_pin_reset`; today only Python API.

## 19. Contract changes since 5c9d248

B = breaking (existing caller must change), A = additive. “Behavior” means: the
The signature remains, the rule is new.

**Breaking changes since 1.44.0** (follow-up job, lines from #100; what a module changes
must):

- (#100) Bus pseudonyms are stable over restarts if the installation key is present
  instead of every new run. Anyone who relied on the change after a restart is allowed to do so
  no more.
- (#101) `async_detect_drift`, `async_prepare_restore`, `async_check_restore_compatibility`
  and `async_validate_backup(..., actor=...)`: a user without admin gets
  `AuthorizationError` `not_admin`. Modules that offer these calls for normal users,
  have to check for admin or call it as a module/system actor (and then yourself
  decide who to show the result to).
- (#111, aggravated #101) `async_validate_backup(backup_id, *, actor)`: `actor` is
  Duty. A call without `actor` fails with `TypeError`, `actor=None` or a
  Non-`Actor` with `AuthorizationError` `actor_required` (audited). Every caller
  passes a `Actor` (User: Admin; otherwise `Actor.for_module(...)` or
  `Actor.system()`); the counter `validate_without_actor` is omitted.
- (#102, restricted by #108 and #110) Output now shows values under identifier names
  (`rule_key`, `scope_key`, …), which were previously `**REDACTED**`, but only in stricter
  Identification form. A module that stores secrets under such names must rename them.
- (#108) Compared to the first version of this branch: `client_key`, `device_key`,
  `router_key`, `radio_key`, `entry_key`, `event_key`, `cache_key`, `lookup_key`,
  `message_key`, `msg_key` are no longer identifier names (masked as on `main`);
  `is_secret_key` is again `True` for identifier names; under an identifier name a
  dict/a list/a number masked instead of iterating through. A module that has a router,
  radio or client reference under one of the removed names takes `router_id`,
  `radio_id` or `client_ref`; an identifier under a remaining name must be one
  Core ID or a slug (lowercase letters, numbers, `_ . : -`, maximum 64 characters).
- (#109) A module keeps a maximum of `SECURITY_MODULE_QUOTA` = 100 of its own entries
  safety ring (then his oldest ones fall away, counted); If you need more track, you have to
  hold them yourself or, less frequently, write them on the safety ring. A module can
  do not name `core` (`register_event_prefix` ⇒ `ValueError`).
- (#110) Counter with a secret word in the name (`auth_failures`, `pin_total`,
  `otp_total`, …) no longer show a number. A module that makes such a counter readable
  wants to output, names it without a word `SECRET_WORDS` (e.g. `wifi_login_failures`
  instead of `wifi_auth_failures`).
- (#113) A rate-limited `active` action is only granted for routers that have the registry
  knows, or for the fleet `-`; otherwise `unknown_router`. A module that does such an action
  for a destination outside the registry needs, takes `-` (a shared window) or
  registers the action without `rate_limit` and limits itself.

### 19.1 Field and signature level changes

**Actors and Guard**

| # | Change | Type |
|---|---|---|
| 1 | `ActionGuardProtocol.authorize(..., actor: Actor)` → `actor: VerifiedActor`; also `approve(..., actor: VerifiedActor)`, `reject(..., actor: VerifiedActor)` | B |
| 2 | new: `VerifiedActor`, `async_verify_actor(hass, actor)`, `async_resolve_actor(hass, context, module=None)`, `ACTOR_VERIFICATION_TTL`, `VERIFICATION_ID_PREFIX` (`vac_`); Guard: `async_verify_actor`, `async_resolve_actor` | A |
| 3 | `is_admin` of a passed `Actor` is ignored; API and Guard resolving via `hass.auth`; system-generated users are never admin | B (behavior) |
| 4 | User without admin: every mutating/critical action ⇒ `not_admin`, also `backup` | B (behavior) |
| 5 | new: `policy_denial_reason`, `approver_denial_reason`, `check_redeem`, `Actor.same_principal` | A |
| 6 | Redeem clearance only by the applicant (`not_requester`) | B (behavior) |
| 7 | `WriteAuthorization.consume(...)` → `_consume(...)` (guard internal); new `ActionGuardProtocol.consume(authorization, *, action, router_id, checksum=None)` with ledger (`unknown_authorization`), synchronous on the event loop | B |
| 8 | new: `GuardedAction.INSTALLATION_KEY_RESET` (critical, admin users only) | A |
| 9 | Export binding `binding_checksum(version_id)` → `binding_checksum(version_id, artifact)`; `async_request_export(..., artifact=ArtifactKind.ARCHIVE)` | B (binding), A (parameter) |
| 10 | open applications do not survive a restart (documented) | behavior |

**Version storage**

| # | Change | Type |
|---|---|---|
| 11 | `ConfigurationApiProtocol.versions` → `VersionReadView` (previously `VersionStoreProtocol`); `VersionStoreProtocol(VersionReadView)` is core-internal | B |
| 12 | `VersionStoreProtocol.async_read_artifact(storage_ref: StorageRef)` → `async_read_artifact(version_id: str, kind: str)` | B |
| 13 | `ArtifactReader = Callable[[StorageRef], Awaitable[bytes]]` → `Callable[[str, str], Awaitable[bytes]]`, area-bound per call | B |
| 14 | `StorageRef.locator` is checked (`STORAGE_LOCATOR_PATTERN`); new `validate_locator`, `resolve_artifact_path`, `InvalidStorageRefError` | B (behavior), A (helper) |
| 15 | `VersionMeta.created_by` removed; the store sets `created_by = authorization.actor` | B |
| 16 | `VersionMeta.error_class` exactly at `partial`/`failed` Mandatory | B (behavior) |
| 17 | new: `VersionMeta.warnings`, `VersionMeta.installation_key_id`, `BackupRecord.warnings`, `BackupRecord.installation_key_id`, `BackupRecord.usable`, `WARNING_CODE_PATTERN`, `MAX_WARNINGS`, `USABLE_VALIDATION` | A |
| 18 | `CollectedVersion.warnings` removed (→ `meta.warnings`) | B |
| 19 | Dedup when storing: instead of “same hash as the latest version of the router” the rules from 7.4; new `dedup_candidate`, `should_deduplicate`, `DEDUP_REASONS` | B (behavior), A (helper) |
| 20 | `delete` with protected versions ⇒ `VersionProtectedError`; foreign IDs ⇒ `AuthorizationError` `router_mismatch`; new `validate_deletion` | B (behavior), A (helper) |
| 21 | new: `RetentionPolicy`, `RetentionResult`, `KeepReason`, `plan_retention`, API `set_retention_policy`, `async_apply_retention`, Event `configuration.retention_applied`; `prune` only system (previously system/module) | A, B (`prune` for modules) |
| 22 | new: API `async_put_version(router_id, artifacts, meta, *, authorization)` | A |

**Identity, Drift, Key**

| # | Change | Type |
|---|---|---|
| 23 | `RouterIdentity.status` (field) → `identity_flags: frozenset[IdentityFlag]` + derived property `status`; new `IdentityFlag`, `primary_identity_status` | B (constructor), A (reading `status` remains) |
| 24 | `DriftAck.version_id`: mandatory for `known`, otherwise prohibited | B |
| 25 | new: `Baseline`, `BaselineRule`, `select_baseline`, API `async_get_baseline` | A |
| 26 | `async_get_installation_key()` is no longer generated upon first access, but only in the `uninitialised` state; otherwise possibly `InstallationKeyLostError` | B (behavior) |
| 27 | new: `InstallationKeyState`, `installation_key_state()`, `installation_key_id()`, `INSTALLATION_KEY_ID_LENGTH`, `ISSUE_INSTALLATION_KEY_LOST`, API `installation_key_state`, `async_request_installation_key_reset`, `async_reset_installation_key`, `InstallationKeyLostError` | A |
| 28 | new: `ChangeKind.NOT_COMPARABLE`, `ConfigDiff.comparable_changes` | A |
| 29 | new: `DriftReport.baseline_rule`, `critical_count`, `unknown_count`, `secrets_comparable`, `rebaseline`; `drift_event_types`, `integrity_failed`. (The rule “`rebaseline` with `drifted` ⇒ `ValueError`” is replaced by #56.) | A |

**Providers**

| # | Change | Type |
|---|---|---|
| 30 | every `ConfigBackupProvider` method gets `ctx: ProviderContext`; Parameter `read` is omitted (in `async_validate`, `async_compare`, `async_detect_drift`, `async_prepare_restore`) | B |
| 31 | `async_compare(base, other, ctx, *, base_router, other_router)` | B |
| 32 | `async_detect_drift(conn, baseline, acks, ctx, *, router)` (previously `conn, baseline, read, acks`) | B |
| 33 | new: `ProviderContext` (`registry`, `read`, `installation_key`, `installation_key_state`, `correlation_id`, `async_get_installation_key()`) | A |
| 34 | `ConfigSnapshot.format` Default `"uci_json"` → `"uci_normalized"` (`SNAPSHOT_FORMAT_UCI_NORMALIZED`); `configs: Mapping[str, Mapping[str, Any]]` → `Mapping[str, Any]` (opaque) | B |
| 35 | new: `ConfigSnapshot.uci_hash`, `ConfigSnapshot.installation_key_id`; `checksum` explicitly only binding checksum | A |
| 36 | Provider does not fire events; the core creates them from results | behavior |

**Events**

| # | Change | Type |
|---|---|---|
| 37 | `dedup_key(router_id, discriminator)` removed; `CoreEvent.dedup_key` is just the differentiator, range `CoreEvent.dedup_scope` = `(router_id or "-", type, dedup_key)` | B |
| 38 | `emit(...) -> CoreEvent \| None` → `emit(...) -> EmitResult`; new parameter `entry_id` | B (return), A (parameter) |
| 39 | `emit` of a core type through a module ⇒ `ValueError`; Module prefixes not in `CORE_EVENT_NAMESPACES` (example `security.ids.` → `security_center.`) | B |
| 40 | new: `CoreEvent.repeat_count`, `last_repeat_at`, properties `dedup_scope`, `audit_ring`; `EmitResult` | A |
| 41 | new: `AuditRing`, `SECURITY_AUDIT_MAX_EVENTS` (500), `SECURITY_EVENT_TYPES`, `AUDIT_MANDATORY_EVENT_TYPES`, `audit_ring_for`, `CORE_EVENT_NAMESPACES`, `is_core_event_type`; `events(..., ring=None)` | A |
| 42 | new: event types `configuration.change_critical`, `configuration.change_unknown`, `configuration.integrity_failed`, `configuration.retention_applied`, `security.authorization_consumed`, `core.installation_key_lost`, `core.installation_key_reset` | A |
| 43 | Repeat in cooldown: Entry gets `repeat_count` instead of not being saved | B (behavior) |

**General**

| # | Change | Type |
|---|---|---|
| 44 | mapping fields deep read-only (`MappingProxyType`, tuple); Write ⇒ `TypeError` | B (behavior) |
| 45 | Enum fields are converted, invalid values ​​⇒ `ValueError` (previously unchecked) | B (behavior) |
| 46 | `from_dict` strictly checks types; Timestamps without a time zone are rejected (previously assumed to be UTC) | B (behavior) |
| 47 | `BackupRecord.artifacts` key `ArtifactKind` only; `ExportHandle.artifact` tested | B (behavior) |
| 48 | Free text scrubbed in `to_dict()` (`ConfigApiError.message`, `CompatibilityIssue.message`, `RestoreStep.description`, `RestoreResult.message`, `ApprovalRequest.reason`) | A |
| 49 | new: `FLEET_BACKUP_CONCURRENCY`, `STORAGE_LOCATOR_PATTERN`; `SUPPORTED_PROVIDER_API_VERSIONS` now documented | A |
| 50 | new in `core_errors`: `InvalidStorageRefError`, `VersionProtectedError`, `InstallationKeyLostError` | A |

**Masking (`core_masking`)**

| # | Change | Type |
|---|---|---|
| 51 | `mask_secrets` masks more names (superset), `bytes` ⇒ `**REDACTED**`, dataclasses ⇒ masked dicts, sets ⇒ sorted lists | B (behavior) |
| 52 | `MAX_DEPTH` 32 → 64; `SECRET_SUBSTRINGS` reassembled (`pass` instead of `password`/`passwd`/`passphrase`, plus `apikey`, `credential`, `private`, `psk`, `pwd`); `SAFE_KEYS` expanded | B (constants) |
| 53 | new: `mask_for_output`, `redact_text`, `scrub_text`, `is_secret_name`, `is_secret_option`, `is_secret_path`, `secret_digest_factory`, `SECRET_OPTIONS`, `SECRET_CONTEXT_OPTIONS`, `SECRET_EXTRA_NAMES`, `SECRET_ARCHIVE_PATHS`, `SAFE_SUFFIXES`, `SECRET_MARKER_KEY`, `SECRET_DIGEST_LENGTH` | A |

**Part 1 (Registry, Identity, Capabilities, Audit)**

| # | Change | Type |
|---|---|---|
| 54 | new: event type `CoreEventType.STORE_RECOVERED` = `core.store_recovered`, in `AUDIT_MANDATORY_EVENT_TYPES` (section 12.3). Reason: an unreadable core store is being rebuilt; Without your own event, the loss of adoptions would only be visible in the log. | A |

**Part 2 (Guard, Version Storage, Configuration API)**

| # | Change | Type |
|---|---|---|
| 55 | Implemented: `core_guard.py` (`ActionGuard`), `version_store.py` (`VersionStore`, Installation Key), `config_api.py` (`ConfigurationManager`, `async_get_configuration_api(hass, version=1)`), attached to `EnterpriseCore`. Module name `core_versions.py` → `version_store.py`. No router call without a provider. | A |
| 56 | `DriftReport(rebaseline=True, drifted=True)` is allowed (formerly `ValueError`, replaced #29): Key change and real change together are a drift. New `DriftReport.rebaseline_allowed`; Re-baseline only if the all-clear is given and the key change is known (11.3). | B (behavior) |
| 57 | new: `DriftComparison` (`complete`/`partial`/`unknown`), `DriftReport.comparison`, `DriftReport.not_compared`, `DriftReport.all_clear`, Event `configuration.drift_incomplete`. `partial` without `not_compared` or `complete` with `not_compared` ⇒ `ValueError`. No all-clear and no Dedup reset if the comparison is incomplete (11.4). | A (fields with default `complete`), B (behavior) |
| 58 | Samples only check rights/metadata; new `CapabilityReason.DETERMINED_ON_FIRST_USE`; `config.*` in `unknown`/`determined_on_first_use` may be attempted, the result sets the status (Section 5). | A, B (Behavior of `require_capability`) |
| 59 | Unverified provider input (7.3): size limit before hash, sha256 from core, closed artifact types, core locator only, limited metadata, `check_key_id`; new `reason` values ​​`not_a_collected_version`, `meta_not_version_meta`, `unknown_artifact_kind`, `artifact_not_a_payload`. | B (behavior), A (helper) |
| 60 | Dedup also requires the same `installation_key_id` (7.4, rule 5). | B (behavior) |
| 61 | `RouterRegistry.get` and `VersionStore.get` reject invalid IDs without returning them (`reason` `invalid_router_id` / `invalid_version_id`). | B (behavior) |
| 62 | Storage: `RetentionPolicy.daily`/`weekly`/`monthly`, `RetentionPolicy.gfs()`, `uses_gfs`, `DEFAULT_RETENTION_POLICY` (GFS 7/4/6), `KeepReason.DAILY`/`WEEKLY`/`MONTHLY`/`RECENT_FAILED`, `plan_retention(..., now=, max_bytes=)`, `RetentionResult.over_limit`; Storage after each deposit. | A, B (standard behavior: no storage beforehand without a module rule) |
| 63 | new: event types `configuration.storage_limit_exceeded`, `security.authorization_granted` (audit requirement: every guard decision writes an entry). | A |
| 64 | `core_store.create_store(..., private=False, atomic_writes=False)`: new optional parameters; the installation key store uses `private=True`, `atomic_writes=True`. | A |

**1.44.0 (ACL Offer, Option, SSH Pins, Verdicts, Docking)**

| # | Change | Type |
|---|---|---|
| 65 | `__init__.py` and config flow call `ensure_acl_respecting_offer(api, observe=…)` instead of `ensure_acl`/`check_and_deploy_acl`: a distributed staged ACL persists across reboots; without a staged ACL the same calls and bytes as before (test). New `AclEnsureOutcome`, `ensure_acl_outcome`, `observe_deployed_acl`. | A, B (Behaviour: staged ACL no longer reverts to v8) |
| 66 | new: API `async_request_acl_deploy`, `acl_offer`, `async_deploy_acl_offer` (section 6.3); `acl_provisioning.async_deploy_acl_offer(..., ssh_runner=None)`: SSH writing only via a pinned runner, otherwise `AclOfferRefusedError` `ssh_pin_unavailable` (previously shared unchecked SSH path). | A, B (Behavior of SSH path) |
| 67 | new: `Capability.RF_TXPOWERLIST`/`RF_SURVEY`/`RF_SCAN`, `ACL_CAPABILITIES`, `CORE_OWNED_MODULE_CAPABILITIES`, `STRICT_CAPABILITIES`, `DeployedAclObservation`; Registry `note_deployed_acl`, `deployed_acl`. `rf.*` from the distributed ACL; unknown ACL ⇒ `unknown` with reason. | A |
| 68 | Option `config_backup_enabled` (`OPTION_CONFIG_BACKUP_ENABLED`, `DEFAULT_CONFIG_BACKUP_ENABLED = False`): off ⇒ `config.*` `disabled` (before `no_provider`), no provider call (also no sample), `async_validate_backup` and `async_compare` with saved versions ⇒ `CapabilityUnavailableError` `disabled` (counter `refused_disabled`); ACL level `config_backup_read` rejected. Registry `set_config_enabled`, `config_enabled`; Manager `on_config_option_changed`. | B (Behavior: Default off) |
| 69 | new: `SshPinRegistry`/`RouterPinStore` (Store `openwrt_router.ssh_host_keys`, private, atomic, `migrate_pin_store`), `SSH_PIN_FIRST_USE_POLICY = "confirm"`, `GuardedAction.SSH_PIN_CONFIRM`/`SSH_PIN_RESET` (critical, admin only), API `ssh_pin_status`, `async_request_ssh_pin_confirm`, `async_confirm_ssh_pin`, `async_request_ssh_pin_reset`, `async_reset_ssh_pin`. | A |
| 70 | `ProviderContext.ssh` + `ctx.async_ssh_run_pinned(router_id, command, *, timeout, binary)`; without pin store ⇒ `AuthorizationError` `ssh_pin_unavailable`. `api.async_ssh_run_pinned` passes through `OpenWrtHostKeyError` unchanged from `async_save_pin` (previously always `pin_save_failed`). | A, B (behavior of the reasons for the error) |
| 71 | GFS does not thin out `manual`/`pre_*`: `KeepReason.MANUAL`, `GFS_KEEP_REASONS`; `RetentionResult.limit_deleted`, `limit_deleted_manual` (7.5). | B (behavior), A (fields) |
| 72 | Dedup also compares the sha256 of the core: `should_deduplicate(..., artifact_sha256=None)` (7.4); Counter `dedup_refused_sha256`. | B (behavior), A (parameter) |
| 73 | Removing an entry moves its versions to `removed/<router_id>/`: `VersionStore.async_archive_router`, Event `configuration.router_archived`. | B (behavior), A |
| 74 | `created_at` of new versions is strictly monotonic per store (+1 µs with the same or declining clock, counter `created_at_adjusted`); “Newest first” is therefore clear. | behavior |
| 75 | new: event types `security.acl_deployed`, `security.acl_deploy_failed`, `security.ssh_pin_pending`, `security.ssh_pin_confirmed`, `security.ssh_pin_mismatch`, `security.ssh_pin_reset`, `configuration.router_archived` (12.3). | A |
| 76 | new: `register_capability_detector(module, detector, *, prefix, signature=None)` (17.1); Counters `detector_runs`, `detector_errors`, `detector_entries_refused`. | A |

**1.44.0 — Security and correctness check from 2026-11-18 (Findings 1-18)**

| # | Change | Type |
|---|---|---|
| 77 | Optional ACL levels (Finding 1): Allowlist instead of blocklist. Only exact triples from `OPTIONAL_TIER_ALLOWLIST` or the checked table `OPTIONAL_TIER_EXTENSIONS` (empty), no pattern characters `* ? [ ] { } \` in object/method, files only `read` with normalized path under `OPTIONAL_TIER_FILE_READ_PREFIXES`; the base level is fixed (v8). Rejection: `AclTierRightRefusedError` (subclass of `AclTierError`) with `tier_id`, `right`, `reason` (`write_section`, `pattern`, `not_allowlisted`, `file_method`, `file_path`, `base_tier_fixed`), warning log. | B (behavior: previously assumed rights are rejected), A |
| 78 | `AclOffer.rights`, `tier_rights`, `rights_text()`; `to_dict()` additionally `rights`, `tier_rights`, `rights_text`: the admin releases rights, not just a checksum (finding 1). | A |
| 79 | `api.async_ssh_run_pinned`, initial contact (finding 2): a connection WITHOUT access data reads the host key and breaks off in the handshake before registration; Login is only possible on a connection that is set to a CONFIRMED pin. With `confirm`, the initial contact with `pin_pending` ends without registration; an immediately confirming store (tofu) logs in on a second connection. `_PinningSSHClient(None)` rejects every key. | B (Behaviour: one more connection, no registration before confirmation) |
| 80 | `api.async_ssh_run_pinned(..., max_output_bytes=None)` and `ctx.async_ssh_run_pinned(..., max_output_bytes=None)` (finding 3): stdout piece by piece up to the limit (standard `PINNED_SSH_DEFAULT_MAX_OUTPUT_BYTES` = artifact limit + 1 MiB), above that abort with `OpenWrtSshOutputTooLargeError` (`error_class` `too_large`, `limit_bytes`, `received_bytes`), in the core `ArtifactTooLargeError` `reason` `ssh_output_too_large`, counter `output_too_large`; stderr at most `PINNED_SSH_STDERR_MAX_BYTES` (4096), `PinnedSshResult.stderr_truncated`. ACL deployment via SSH: limit 64 KiB. Total timeout unchanged. | A, B (behavior: too large output stops) |
| 81 | Guard `add_approval_listener(listener(approval_id, reason)) -> remover`, `reason` `ttl`/`unload`/`rejected` (Finding 4); Managers and security actions discard their application data there (Counter `requests_dropped_on_expiry`, `requests_dropped_on_close`, Guard `listener_errors`). Dry run plans live `RESTORE_PLAN_TTL` (= `APPROVAL_TTL`), at most `MAX_RESTORE_PLANS` (50), counter `plans_expired`, `plans_evicted`. | A, B (behavior: expired plan unknown) |
| 82 | Open releases limited (finding 4): `MAX_OPEN_APPROVALS_PER_PRINCIPAL` (20), `MAX_OPEN_APPROVALS_TOTAL` (200); about this decision `DENIED` with `too_many_open_approvals` or `too_many_open_approvals_total` (audited, counter `approvals_capped`, warning log). | B (behavior) |
| 83 | new: Event `security.config_option_changed` (safety ring, mandatory audit), `data` `option`, `old`, `new`, `source` (`options_flow`), `actor_known`; Manager `on_config_option_changed(router_id, enabled, *, actor=None)`, `audit_config_option_changed(router_id, enabled, *, actor=None)` (Finding 5). HA's options flow usually does not return a user: then `actor` None, `actor_known` False. | A |
| 84 | `AuditLog.emit` masks `data` with `mask_for_output` BEFORE it is held, stored, or published (Finding 6). Strings under id/hash keys only remain in their strict form, otherwise `redact_text`; `pw` is secret; new text forms (escaped JSON, URL-encoded and swappable/zero-width names, `sshpass -p`, `name<TAB>wert`, `<name>wert</name>`, `root/PW`); Field records (`key`/`name`/`field`/… names a secret) mask their values. `value`/`keys` are NOT secret names (diffs remain readable). SSH fingerprints (`SHA256:`+43) and paths from core IDs (`removed/rtr_…`) remain readable in free text. | B (Behavior: saved audit data masked) |
| 85 | Audit Dedup windows (Finding 7): expired windows are removed when opening a new one, at most `MAX_DEDUP_SCOPES` (4096) open; Counter `dedup_scopes_pruned`, `dedup_scopes_dropped` (warning log), `summary()["dedup_scopes"]`. A discarded window just means: the next iteration will be published again. | behavior, A |
| 86 | Startup sweep does not follow symbolic links and Windows junctions (finding 8): never followed, moved or deleted, only counted: `SweepReport.symlinks_skipped`, counter `sweep_symlinks_skipped`, `configuration.storage_swept` also for links. | A, behavior |
| 87 | new: Event `core.installation_key_replaced` (security ring, mandatory) and repair notice `installation_key_replaced` (warning, non-persistent) if a key is created while an unusable key file existed (finding 9); `VersionStore.key_replaced_hook`, counter `keys_replaced`. | A |
| 88 | Hostile ACL JSON (Finding 10): `parse_acl_text(text) -> (parsed, why)` with `MAX_ACL_TEXT_BYTES` (64 KiB) BEFORE parsing, `why` `missing`/`too_large`/`too_deep`/`invalid_json`, never one exception (counter `acl_current_unparsable`); `ensure_acl` handles deep nesting as `corrupted`; Version number of the level marker maximum 6 digits; Backup name `….json.bak-<UTC-Sekunde>-<8 hex>` (random addition). | B (behavior: backup name), A |
| 89 | Diagnosis (Finding 11): `actor.user_id` in the audit entries becomes `usr_<12 hex>` (HMAC with random salt per download; same user same within one download). | B (behavior of diagnostic output) |
| 90 | setup_retry (Finding 12): a new core skips the startup sweep if the last sweep of this HA run was less than `SWEEP_MIN_INTERVAL_SECONDS` (600 s) ago AND no core has written, deleted or moved a version file since then (`VersionStore.file_activity`); Counter `sweeps_skipped`. The release only writes stores with open changes: `EnterpriseCore.async_flush(*, only_pending=False)`, `SshPinRegistry.dirty`, `VersionStore.has_pending_save`. | behavior, A |
| 91 | Broken store under real HA (Finding 13): HA renames invalid JSON to `<datei>.corrupt.<Zeit>` and returns None; this is now considered a failed load (`StoreLoad.corrupt_path`, recovery event as with an exception). Version index restored: `index_recovered_at` (persisted); the sweep leaves files without an index entry as long as the index is restored or empty (`SweepReport.unindexed_kept`, counter `sweep_unindexed_kept`, `core.store_recovered` with `index_state`, `unindexed_files_kept`). | B (behavior: nothing according to `orphaned/`), A |
| 92 | `backup_recovered` (Finding 14): deduplicated success also terminates error window; which error classes were open also comes from the saved audit (after a restart); The Dedup reset applies to all error classes of the router. | behavior |
| 93 | `capabilities.merge(..., *, last_known=None)` (finding 16); The registry keeps track of the last known state for each router: known → unknown → otherwise known `router_capabilities_changed` reports the last known state (previously silent initial detection). | A, behavior |
| 94 | Config flow (finding 17): if nothing was written, the error distinguishes between `acl_tiered_kept` (keep the stepped ACL), `acl_check_transient` (ACL not readable, nothing changed) and, as before, `acl_already_current`; constants `ERROR_ACL_TIERED_KEPT`, `ERROR_ACL_CHECK_TRANSIENT`; Texts en/de. | A, Behavior (UI Text) |
| 95 | `async_capture` and `async_compare` (Review PR #55, point 2): a user without admin ⇒ `AuthorizationError` `reason` `not_admin` (`details.action` `config_capture`/`config_compare`, `audit_id`), audited on the security ring, before each provider call; Module, system and automation actors unchanged. Constants `READ_CAPTURE`, `READ_COMPARE` (`config_api`). | B (behavior) |
| 96 | Version files (Review PR #55, point 3): `.partial` is created exclusively (`O_CREAT \| O_EXCL`, `O_NOFOLLOW` where available, `0o600`, rights per `fchmod` on the open descriptor). Link/junction/folder at `.partial` path ⇒ `StorageError` `reason` `partial_not_regular`, `found` (`symlink`/`folder`/`other`), warning log, counter `partial_refused` (also counts in `write_errors`); Regular file of the same name ⇒ removed, recreated once. | behavior, A |
| 97 | `ensure_acl_outcome(respect_offer=True)` (Review PR #55, point 5): a graded ACL without all basic read rights remains, but with warning log, `AclEnsureOutcome.missing_base_rights` (new, standard `()`) and repair note `acl_base_rights_missing_<entry_id>` (de/en, disappears with full rights and when unloading). New `missing_base_read_rights(acl)`, `issues.async_sync_acl_base_rights_issue`, `ISSUE_ACL_BASE_RIGHTS_MISSING`. On this path `parse_acl_text` instead of `json.loads`: too big/too deep ⇒ `corrupted`, v8 is imported. Path unchanged without offer. | A, behavior |
| 98 | Router Registry (Review PR #55, Item 6): Unload discards runtime state (`RouterRegistry.release_entry`, from `EnterpriseCore.forget_entry`). Orphan records limited: `prune_orphans(known_entry_ids, versioned_router_ids)` during core loading; without versions after `ORPHAN_RETENTION_DAYS` = 90 days, over `MAX_ORPHANED_RECORDS` = 64 the oldest (without versions first); Records of existing (including previous) entries never; without known entries or without a loaded version memory nothing. New event type `router.forgotten` (Ring `security`, requires audit); Counters `runtimes_released`, `orphans_forgotten_aged`, `orphans_forgotten_capped`, `orphan_prune_skipped`. | A, behavior |
| 99 | Bus event `openwrt_router_core_event` (Review PR #55, point 7): every `user_id` in the payload becomes `usr_<12 hex>` (HMAC-SHA256, random salt per audit log, in memory only). Common helper `core_masking.pseudonymise_user_id(s)`, `ACTOR_PSEUDONYM_PREFIX` now in `core_masking` (diagnosis re-exported); the diagnosis now also replaces nested `user_id`. Audit store and listener unchanged with real ID. | B (bus payload behavior) |

Findings 15 and 18 only change tests (not a contract): the guards “HA own data
unchanged” additionally check the calls `async_update_entry`, `async_remove`,
`async_reload`, `async_schedule_reload`, `async_forward_entry_setups(_setup)`
(`core_testkit.ha_entry_calls`), and the ACL call pin compares with literal
Expectations from 1.43 instead of both variants together.

**Follow-up order after 1.44.0 (Part B)**

| # | Change | Type |
|---|---|---|
| 100 | Module key (B1, §11.5): `api.async_get_module_key(module, purpose="")` (HKDF-SHA256, `MODULE_KEY_SALT`, `MODULE_KEY_INFO_PREFIX` `…/v1`, 32 bytes); only for modules with registered event prefix; `lost` ⇒ `InstallationKeyLostError`. Pure helpers `hkdf_sha256`, `derive_module_key`, `check_module_name`, `MODULE_NAME_PATTERN`, `MODULE_KEY_PURPOSE_PATTERN`, `CORE_KEY_OWNER`; `AuditLog.registered_modules()`; Counter `module_keys_issued`/`module_keys_refused`. Bus pseudonym (§12.1): Salt from `derive_core_key(key, "bus_pseudonym")`, stable over restarts; without key randomly per run, counter `bus_salt_ephemeral` + a log entry. `async_get_installation_key` for providers unchanged. | A; B (bus pseudonym behavior) |
| 101 | `async_validate_backup(backup_id, *, actor=None)` (new optional argument), `async_detect_drift`, `async_prepare_restore` and therefore `async_check_restore_compatibility` (B2): User without admin ⇒ `AuthorizationError` `not_admin` (`details.action` `config_validate`/`config_drift`/`config_restore_dry_run`, `audit_id`), audited on the security ring, before each lookup and provider call; Audit router is the known router or the router of a known version, otherwise `-` (unknown IDs are not reflected). Module, system and automation actors unchanged. `async_validate_backup` without `actor` remained permitted (old call, counter `validate_without_actor`); rejected since #111. Constants `READ_VALIDATE`, `READ_DRIFT`, `READ_RESTORE_DRY_RUN`. | A (signature); B (Behavior for non-admin users) |
| 102 | Masking (B4, §13): Identification names (`IDENTIFIER_KEY_NAMES`, `is_identifier_name`) are no longer secret names, their value is only masked for key material (`looks_like_key_material`); Meter names (`COUNTER_SUFFIXES`, `is_counter_name`) show numbers. `is_snapshot_secret` unchanged. New, pure: `pseudonymise_identifier(kind, value, key)`, `pseudonymise_fields(data, key, fields)`, `IDENTIFIER_PSEUDONYM_PREFIXES`, `IDENTIFIER_PSEUDONYM_HEX_LENGTH` (16), `IDENTIFIER_INVALID`. MAC/IP/Hostname/SSID/BSSID are never masked by the core (unchanged, now committed). | A; Behavior (less coverage) |
| 103 | Module events (B3, §12.1/§12.2/§12.5): `CoreEvent.security_relevant`, `CoreEvent.audit_mandatory` (both `bool`, standard `False`, in `to_dict`/`from_dict`; old entries read unchanged, no store version); `emit(..., security_relevant=False)` (Audit Log and API); `register_audit_mandatory_types(types, *, module) -> remover`; `register_event_prefix(...)` provides a remover instead of `None`; Dedup only in the same ring; Counter `security_relevant_module_events`, `module_mandatory_types`. Bus payload has two new keys. | A |
| 104 | Error (B6, §14): `RateLimitedError` (`code` `rate_limited`, `ErrorClass.RATE_LIMITED`, always retryable, `retry_after`) and `SafetyRefusedError` (`code` `safety_refused`, `ErrorClass.SAFETY_REFUSED`, never retryable, `reason`); `NON_PERSISTED_ERROR_CLASSES`, `SAFETY_REASON_PATTERN`. Both classes are call classes: `VersionMeta`/`BackupRecord` reject them, `version_error_class` maps them to `busy`/`denied`, no metadata version. A provider who wanted to set one of these as `error_class` of a data record gets `ValueError` (the values ​​did not exist before). | A |
| 105 | Guard (B5, §6.3, §12.3): `ActionClass.ACTIVE` ("active, not changing"; not persisted), policy like `mutating`, no release, issue as `core.active_action_granted` on the general ring (audit required), rejection as before on the security ring. `register_action(..., sensitive_read=False, rate_limit=None)` (Guard and `api.guard`); `RateLimit(max_calls, per)`, `RATE_LIMIT_MAX_CALLS`, `RATE_LIMIT_MAX_PERIOD`; Rejection `rate_limited` with `AuthorizationDecision.retry_after` (new optional field, also in `to_dict`), `core.action_rate_limited` (general ring, deduplicated per window), `error_for_decision` ⇒ `RateLimitedError`; `REASON_RATE_LIMITED`, `MAX_RATE_WINDOWS`. `policy_denial_reason(..., sensitive_reads=frozenset())`. Counter `active_granted`, `rate_limited`, `rate_windows_dropped`. B6 came before B5 because the limit needs `RateLimitedError`. | A |
| 106 | Contract aligned with code (B7): §6.3 describes that `authorize` also mints a `WriteAuthorization` for `read` and audits `security.authorization_granted` (the core read paths do not call `authorize`); §17/§17.1 Module names `security_center`/`net_diagnostics` and “one detector, one prefix” (`diag.` **or** `log.`); §5 names `rf.` as a reserved namespace; new table §3.1 (all reserved prefixes, complete by test); new §4.1. Code: `FLEET_ROUTER_ID` now in `core_models` (`core_guard.FLEET_ROUTER_ID` remains, same value), `is_fleet_router_id`; `registry.get("-")` supplements `details.fleet = true` (reason unchanged `invalid_router_id`). | A |
| 107 | `CoreEvent` (B8, §12.1): new optional fields `client_ref` (`cli_<16 hex>`, `CLIENT_REF_PATTERN`), `confidence` (0..1, `float`), `classification` (`EVENT_CLASSIFICATION_PATTERN`), `incident_ref`, `radio_id` (`check_token`); `EVENT_REF_FIELDS`; `emit(...)` (Audit Log, API, Protocol) takes them as keyword arguments. Standard `None`, in `to_dict`/`from_dict`, not in Dedup area, no store version. Bus payload has five new keys. | A |

**Review of PR #56 (M1, M2, L1-L4)**

| # | Change | Type |
|---|---|---|
| 108 | Masking (M1, §13): `IDENTIFIER_KEY_NAMES` on `finding_key`, `incident_key`, `recommendation_key`, `rule_key`, `scope_key`, `sort_key`, `translation_key` reduced in size (removed with reason in §13); `is_secret_key` is again `True` for identifier names; Recognition without digit truncation (`rule_key2` is not an identifier). Only one value after `is_identifier_value` (new) remains readable under an identifier name: core ID or slug up to `IDENTIFIER_VALUE_MAX_LENGTH` (64, new), no key material; dict, list, number and any other form ⇒ `**REDACTED**`, never iterate through; Free text just a token, escapes JSON always masked. `is_snapshot_secret` unchanged. Before (B4) we ran, among other things: `{"client_key": "hunter2"}` and `{"device_key": {"value": …}}` unmasked. | B (behavior compared to #102), A (`is_identifier_value`, `IDENTIFIER_VALUE_MAX_LENGTH`) |
| 109 | Security ring (M2, §12.2): Core and module entries limited separately; `SECURITY_AUDIT_MAX_EVENTS` (500) only applies to core entries, new `SECURITY_MODULE_QUOTA` (100 per module), `SECURITY_MODULE_MAX_EVENTS` (500 all modules), `core_audit.security_owner`; The ring therefore holds up to 1000 entries. A module event never displaces a core entry, only its own quota in its own quota. Counters `module_security_evicted`, `summary()` with `security_core_entries`, `security_module_entries`, `security_module_total`, `security_module_evicted`; Warning log once per module. `register_event_prefix(..., module="core")` ⇒ `ValueError`. Store layout unchanged. | A, B (Behaviour: a module with more than 100 security-relevant entries loses its oldest ones instead of foreign ones; module name `core` rejected) |
| 110 | Masking (L1, §13): `is_counter_name` is `False` as soon as a word of the name (or all words written together) is in `SECRET_WORDS`; `pin_total`, `wps_pin_attempts`, `otp_total`, `psk_retries`, `auth_failures`, `auth_errors`, `wifi_auth_failures` no longer show a number (`**REDACTED**`, structured and in free text). The counter rule no longer cancels a secret name; Signature and `COUNTER_SUFFIXES` unchanged. | B (Behavior compared to #102: less readable, like on `main`) |
| 111 | Backup check (L2, §8): `async_validate_backup(backup_id, *, actor: Actor)` in the manager, in the facade and in `ConfigurationApiProtocol`, `actor` without default value. `actor=None` or a non-`Actor` ⇒ `AuthorizationError` `actor_required` (new `REASON_ACTOR_REQUIRED`; `details.action` `config_validate`, `audit_id`), audited on the safety ring (Router of the known version, otherwise `-`), before every lookup and provider call; Counter `validate_refused_no_actor` instead of `validate_without_actor` (removed). This means there is no way around the admin exam from #101. Siblings checked, none have the same gap: `async_list_backups`, `async_get_backup`, `async_list_drift_acks`, `async_get_baseline`, `ssh_pin_status`, `acl_offer` only provide metadata without content; `async_apply_retention` runs as a system according to core policy; `on_config_option_changed`/`audit_config_option_changed` and `emit` only use `actor` for assignment in the audit, not as an access check. | B (Signature and Behavior) |
| 112 | Module key (L3, §11.5): a sentence about the limit; Module keys separate modules against oversight, not against hostile code in the same process. Only documentation, no code. | Documentary |
| 113 | Guard (L4, §6.3): `ActionGuard(..., router_known: Callable[[str], bool] \| None = None)`, the core passes the registry query; without it only `-` is known. Rate-limited `active` promotion for an unknown `router_id` (not `-`) ⇒ `DENIED` `unknown_router` (new `REASON_UNKNOWN_ROUTER`), security ring under `-`, decision with `router_id` `-`, counter `rate_unknown_router` (new), no rate window. A lookup function that throws counts as “unknown”. Previously, every invented identifier created a window and from 1024 onwards it replaced the windows of real routers (their limit started again). | A (parameter, constant, counter); B (Behavior: unknown routers are rejected for rate-limited actions) |
| 114 | Masking (N1, §13): A record can name its field in several name fields (`key`, `name`, `field`, `param`, `parameter`, `setting`). ALL name fields are now checked: If any of them has a secret name, the values ​​are masked, regardless of the order; the strict identifier value rule (#108) only applies if none is secret. Previously, a permitted identifier name (`sort_key`, `rule_key` ...) ended the check, and e.g. B. `{"key":"sort_key","field":"password","value":…}` showed the value. | A (restores the behavior of 1.44.0) |

### 19.2 The 14 points of `config-manager` (comparison with `5c9d248`)

| # | point | decision | reason |
|---|---|---|---|
| 1 | Dedup vs. “latest version” unclear; who blocks | **adopted** | Rules 7.4 (same `backup_type`, `ok`/`partial`, not `invalid`/`corrupt`/`missing`, `failed` never, only `scheduled`/`drift`). Locking: Router lock of the API plus internal index lock of the store. |
| 2 | Authorization expires in fleet queue | **adopted** | Core owns the queue: place → lock → authorize → fetch → put down (Section 8). |
| 3 | How does `known` become the new base | **adopted** | Core fetches (or deduplicates) a version with `reason=drift`; `DriftAck.version_id` holds them; Basic rule `known_ack`. |
| 4 | Missing event types; who sends `drift_detected`; Core types of modules | **changed** | Instead of `configuration.backup_integrity_failed`, the type is called `configuration.integrity_failed`; plus `change_critical`/`change_unknown` as separate types instead of counters to `drift_detected`. The core sends all out provider results; Modules are not allowed to send core types. No event for “Size limit despite retention” (see 10). |
| 5 | Installation key and router in the provider | **changed** | Instead of constructor callable and optional `router` in `async_compare`: `ProviderContext` (key, reader, registry) in each method, `base_router`/`other_router` as mandatory keyword arguments. |
| 6 | Format `ConfigSnapshot.configs` | **adopted** | `configs` is opaque; `uci_normalized` v1 with `sections`/`options`/`order` is the documented format (10.3). |
| 7 | Hash equality | **adopted** | `uci_hash` and `content_hash` always come from the provider; `ConfigSnapshot.checksum` is just binding checksum. |
| 8 | Partial success “Archive failed, UCI ok” | **adopted** | `backup_type=partial`, `status=partial`, `error_class` of the archive; the `error_class` rule is enforced. |
| 9 | `warnings` are lost | **changed** | `CollectedVersion.warnings` omitted; Warnings are machine codes in `VersionMeta.warnings` and end up in `BackupRecord.warnings` (not the `uci` artifact). |
| 10 | Who cleans up fleet-wide at `StorageFullError` | **changed** | Nobody deletes across routers. The core applies retention to the affected router and retries once, otherwise `backup_failed` with `error_class=storage_full`. Not a new event type. |
| 11 | Report `config.restore=unavailable` | **adopted** | `async_probe` reports all `config.*` that the provider decides, including unavailable ones. |
| 12 | Error class `invalid` without exception | **rejected** (not a new class) | `ProviderError(error_class=ErrorClass.INVALID)` is the intended route and is documented as such. |
| 13 | Guard `backup` does not require an admin | **changed** | The guard now rejects any non-admin user for any mutating/critical action, including `backup`; Your own admin check of the route is no longer necessary. Automations, modules and systems may continue `backup`. |
| 14 | Installation key is created quietly **adopted** | Condition `lost`, `InstallationKeyLostError`, once `core.installation_key_lost`, repair issue, digests `not_comparable`; new key only via `installation_key_reset`, then re-baseline. |
| – | Which masking remains / Import from `config_const` | **rejected** | There is an implementation in `core_masking` (superset of both). `config-manager` imports them; `core_masking` does not import a `config_*` module. |

Measured against `5c9d248` (test before change): out of the 14 reported names (`r0kh`, `r1kh`,
`pincode`, `param_enc`, `param_opt`, `update_url`, `askpass`, `sessionid`, `session_id`,
`authorization`, `proxy_authorization`, `cookie`, `set_cookie`, `auth_user_pass`).
**13** unmasked by; only `auth_user_pass` was recognized via the word `auth`. After
There were still 7 word list of the review (`r0kh`, `r1kh`, `pincode`, `param_enc`, `param_opt`,
`update_url`, `askpass`). Now all 14 are masked (`tests/test_core_masking.py`).

### 19.3 Decided

- `protect` works immediately, admin users only.
- A `failed` version without artifacts gets an index entry.
- A module may use `async_put_version` with its own `backup` authorization.
- `acl_deploy` is critical, admin user only, bound to `router_id` and
  ACL checksum.
- `installation_key_reset` is fleet wide (`router_id = "-"`) and to the
  `installation_key_id` bound to the latest version; a later second loss needs
  a new release.
- Self-approval by the same admin is permitted (no four-eye principle).
- Module event types lie under their own prefix outside of the core namespaces.
- The 14 points from 19.2.
- Part 2: `FLEET_BACKUP_CONCURRENCY = 1`; retention runs after each drop; the
  Default is GFS 7/4/6.
- Part 2: A failed attempt at authorization (wrong router, wrong
  Action) consumes it.
- Part 2: A key change with a simultaneous real change is a drift; a
  Re-baseline only occurs when there is a complete all-clear.
- 1.44.0: First SSH contact is not silent TOFU, but `pending` to
  `ssh_pin_confirm`; a deviation always rejects and is audited.
- 1.44.0: If `config_backup_enabled` is off, `config.*` reports `disabled`, even without it
  Provider (the option wins before `no_provider`).
- 1.44.0: The switch `config_backup_enabled` only appears in the options flow
  installed provider or as long as it is on; without a provider the form remains as in
  1.43. It is applied directly, without an update listener and without reloading (a listener
  collided with `async_update_reload_and_abort` of the Reauth Steps; HA blog
  2026-05-07, an error from 2026.12).
- 1.44.0: The capability view of the registry is allowed to run until the next poll.

### 19.4 Open questions for the user

1. **Is a `pre_restore` backup mandatory before every restore?** This only applies to
   restore phase; There is no restore in phase 1.
2. **Are token-based clients allowed to share?** A HA-`Context` only carries `user_id`. About
   HTTP/WebSocket the refresh token type is known (`normal`, `system`,
   `long_lived_access_token`); it is indistinguishable during service calls. Status of
   Contract: any active, non-system-generated admin user is allowed to share, regardless of
   which token. A restriction to `normal` would only work for HTTP/WS paths.
3. ~~Should GFS exempt manual and `pre_*` versions from thinning?~~ **Decided
   (1.44.0): yes**, GFS never thins them out; the size limit mentions them when it removes them
   (7.5, #71).
4. ~~Does the export need `config.export`?~~ **Decided (1.44.0): no**, the export
   remains only bound to the share (it reads stored bytes, not a router call).
5. ~~Should `async_archive_router` run automatically when removing an entry?~~
   **Decided (1.44.0): yes**, according to `removed/<router_id>/`, audited (#73). Open:
   subsequent adoption does not bring back the versions.
6. ~~Should the core also compare its own sha256 for the Dedup?~~
   **Decided (1.44.0): yes** (7.4, #72).

### 19.5 Marked follow-up steps (no code in this round)

1. **Guard rejections are never deduplicated (N2).** Each rejection (`security.authorization_denied`, also `unknown_router` from #113) writes its own core entry into the security ring. Code in the process that triggers rejections in a loop can thus displace older core entries. Follow-up step: count repeated rejections for each (actor, action, reason) (`repeat_count`) instead of rewriting them.
2. **Module events in the general ring.** The quota from #109 only applies to the safety ring. In the general ring (then 1000 entries, since 1.53.0 1100 entries) module events were able to displace older entries, including those from the core. **Now done:** the general ring guarantees each owner their share (core 400, 100 per module); if it is full, only an owner's oldest entry goes above his share.
3. **`auth` remains blocked for counters (decided).** Counters like `auth_failures` are masked (#110); Rename modules.
