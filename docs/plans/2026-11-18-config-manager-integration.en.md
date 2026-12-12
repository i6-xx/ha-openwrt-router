[English](2026-11-18-config-manager-integration.en.md) · [Deutsch](2026-11-18-config-manager-integration.md)

# Plan: Connect Configuration Manager to the Enterprise Core (1.45.0)

<!-- Keine IPs, MACs, Hostnamen, Passwörter oder Tokens. Belege als Datei:Zeile auf Stand 47b05a9.
     Kern-Dateien (enterprise_core.py, config_api.py, core_*.py, router_registry.py, version_store.py,
     acl_provisioning.py) werden NICHT geändert. -->

## Status

| field | Value |
|---|---|
| Stand | 2026-11-18, Branch `claude/config-manager-d9fdac` (`47b05a9`) |
| predecessor | `docs/plans/2026-11-17-config-manager.md` (Phase 1, Group I/Ia finished), `docs/plans/2026-11-17-enterprise-core.md` |
| contract | `docs/dev/configuration-api-v1.md` (API v1), `docs/dev/acl-tiers.md` |
| Target version | `manifest.json` 1.44.0 → **1.45.0** |
| Packages | BACKEND, FRONTEND, DOCU/RELEASE (Section 13), excluding shared files |

## Target

The finished provider `ConfigManagerProvider` (`config_provider.py:905`) is registered with the core and
gets schedule, service, sensors, HTTP routes and a panel subtab. Everything the Core already has
can (storage, dedup, retention, events, audit, releases, masking), is only called and not
recreated. **GAP** marks what the core does not offer; The solution then always lies within us
new files.

Fixed rules for all packages:

- Network calls only via the provider → `api.py` (existing `config_*` methods, `api.py:6037–6394`).
  Entities only read runtime memory. `coordinator.py` remains unchanged.
- `net_engine.py`, `net_rules.py`, `net_events.py` are neither changed nor suppressed; Config events
  only run via the core bus (`core_models.py:106` `EVENT_CORE`).
- User IDs never go out raw: `core_masking.pseudonymise_user_ids` (`core_masking.py:1202`), after that
  `mask_for_output` (`core_masking.py:1173`).
- Only import masking from `core_masking`, never from `config_mask` (conversion runs in parallel).
- `UpdateFailed` is not swallowed anywhere; the Config Manager does not hang in `_async_update_data`.

---

## 1. Register and log out of your provider

**GAP L1 (lifetime):** The core exists once per HA instance and is unloaded when the last one is unloaded
Entry closed (`enterprise_core.py:190–212`, `close()` `:221–237` → `manager.close`
`config_api.py:2462–2478` drops the provider). There can only be one provider
(`config_api.py:503–551`, second → `ProviderConflictError`). The example `entry.async_on_unload(unregister)`
(`configuration-api-v1.md:942–945`) would unload the **first** entry and set the provider for all
remove another router.

Solution in `config_manager.py`: one runtime per domain with reference counting.

| step | Where | What |
|---|---|---|
| Setup per entry | `__init__.py` after core hook (`__init__.py:528–540`), before `async_forward_entry_setups` (`:552`) | `await config_manager.async_setup_entry(hass, entry)` in `try/except Exception` with warning, like `:530–539`; Setup never fails because of this |
| Get API | `config_manager.py` | `async_get_configuration_api(hass, version=1)` (`config_api.py:2909–2933`); `ConfigApiError` `core_not_running` → Log, no module for this entry |
| Duration | `hass.data["openwrt_router_config_manager"]` → `ConfigManagerRuntime` | new if there is none **or** `runtime.core is not async_get_core(hass)` (`enterprise_core.py:283–289`; new core after core restart) |
| Login | Runtime, once | `if api.provider_id is None: self._unregister = api.register_provider(factory(hass))` (`config_api.py:2565`, `:2574`); `factory` Standard `ConfigManagerProvider` (`config_provider.py:905`), interchangeable in tests |
| Third-party provider | Duration | `api.provider_id not in (None, PROVIDER_ID)` (`config_provider.py:178`) → Log warning, module remains passive (no timers, routes respond `503 provider_conflict`) |
| Count Entry | Duration | `runtime.entries.add(entry_id)`; Log out per entry via `entry.async_on_unload(partial(runtime.release, entry_id))` |
| Log out | `__init__.py` `async_unload_entry` in block `unload_ok`, **before** `async_unload_entry_core` (`__init__.py:603–693`) | `runtime.release(entry_id)`; at last entry: stop timer, `api.subscribe` logout, `self._unregister()` (idempotent, `config_api.py:546–551`), empty `hass.data` |
| Remove | `async_remove_entry` (`__init__.py:696–723`) | nothing of your own; The core does the archiving (`enterprise_core.py:329–356`) |

Retention: The core starts with `DEFAULT_RETENTION_POLICY = RetentionPolicy.gfs()` = 7/4/6
(`core_models.py:2512–2548`, `config_api.py:426`). **DECIDED:** no call to `set_retention_policy`.

## 2. Options and translations

The option `config_backup_enabled` already exists (`core_models.py:171–172`, options flow
`config_flow.py:114–198`, Apply without reloading `:155–161`, `:222–257`). There are three new fields in the
**same** block that only appears if `_offer_config_backup_option` is true (`config_flow.py:186–219`).

| Key (`const.py`) | Selector | Default | Effect |
|---|---|---|---|
| `config_backup_enabled` (available) | bool | from | as before, core hook remains |
| `config_backup_schedule` | select `daily` / `off` | `daily` | `off` = only service, panel and release change |
| `config_backup_time` | `TimeSelector` (`HH:MM:SS`) | `03:30:00` | Start time, plus offset per router |
| `config_drift_check` | bool | to | Drift check via fingerprint |

- Constants `OPTION_CONFIG_BACKUP_SCHEDULE`, `OPTION_CONFIG_BACKUP_TIME`, `OPTION_CONFIG_DRIFT_CHECK` and
  Default values in `const.py` (end, marked block). Not in `config_const.py`.
- No update listener (conflict with Reauth, comment `config_flow.py:135–137`): the schedule reads
  `entry.options` new every bar (section 3).
- **GAP L6:** Retention and storage limits apply to the entire installation
  (`config_api.py:2002–2015`, `enterprise-core.md:141–149`). **DECIDED:** no storage or
  Size fields per router.
- Translations in `strings.json`, `translations/en.json`, `translations/de.json`:
  - `options.step.init.data` and `data_description` for the three fields;
  - `selector.config_backup_schedule.options.{daily,off}`;
  - `entity.sensor.config_last_backup|config_backup_status|config_versions.name`;
  - `entity.sensor.config_backup_status.state.{ok,partial,failed,running,disabled,never}`;
  - `entity.binary_sensor.config_drift.name`;
  - `services.create_config_backup` with `name`, `description` and `fields.device_id|note`;
  - `exceptions.config_backup_*` (Section 4).

## 3. Schedule

No scheduler in core (**GAP L2**). `config_manager.py` has **one** clock for all routers:
`async_track_time_interval(hass, self._tick, timedelta(minutes=5))`. The clock only calculates in memory
and doesn't call any router.

| trigger | Condition | Call | border |
|---|---|---|---|
| Daily | Option on, `schedule == daily`, `now ≥ heute(time) + versatz(router_id)`, no planned run today | `api.async_create_backup(rid, reason=BackupReason.SCHEDULED, actor=modul)` (`config_api.py:1585–1604`) | 1 per day; Catch up after HA start on the same day |
| Follow-up test | last run with `retryable` (`RouterUnavailableError`, `OperationTimeoutError`, `core_errors.py:129–156`) | like daily | once after `FETCH_RETRY_DELAY_S` = 900 s (`config_const.py:568`) |
| Release change | `registry.get(rid).firmware.version` ≠ `openwrt_version` of the latest OK version (`core_models.py:2125`), both set, option on | `async_create_backup(..., reason=BackupReason.RELEASE_CHANGE)` (`core_models.py:869–870`) | 1 each (router, version), 300 s after the first observation |
| Drift | Option on, `config_drift_check` on, `fingerprint_from_coordinator(data)` (`config_snapshot.py:816`) has changed from the last value | `api.async_detect_drift(rid, actor=modul)` (`config_api.py:1312–1375`) | 300 s debounce (`DRIFT_DEBOUNCE_S`, `config_const.py:590`), maximum 1 per hour (`DRIFT_MIN_INTERVAL_S`, `:591`) |
| Drift version | Drift report `drifted` with new `drift_id` (`core_models.py:3313–3327`) | `async_create_backup(..., reason=BackupReason.DRIFT, backup_type=BackupType.UCI_SNAPSHOT)` | a maximum of 4 per router per day |

- Offset: `int(sha256(router_id).hexdigest(), 16) % 3600` seconds; stable and independent of the time.
- Module actuator: `Actor(kind=ActorKind.MODULE, module="config_manager")` above
  `async_actor_from_context(hass, None, module="config_manager")` (`core_models.py:1253–1286`).
- Fingerprint: via `coordinator.async_add_listener` per entry (pattern `__init__.py:501–526`), only
  Hash comparison The first value after the start is only a reference value and does not trigger a check.
  `BackupNotFoundError` with `no_baseline` → no test, wait for the daily run.
- **GAP L3:** The register's probe listener (`router_registry.py:1683`, reason `firmware_changed`
  `:124–129`) is occupied by the core itself (`config_api.py:768`). That's why we compare the firmware version
  as above. This survives restarts because the version is on the record.
- Queue: The core runs a backup fleet-wide at the same time (`FLEET_BACKUP_CONCURRENCY = 1`,
  `core_models.py:210`, `config_api.py:1620–1679`). `OperationInProgressError` (`core_errors.py`, Code
  `operation_in_progress`) does not count as an error, but rather as a new attempt at the next cycle.
- Runs are `hass.async_create_background_task` tasks that are canceled at the last logout.
- Flags in memory: `last_scheduled_day`, `retry_at`, `last_fp`, `fp_changed_at`, `last_drift_at`,
  `drift_versions_today`, `release_seen`. At startup, `last_scheduled_day` and `release_seen` are off
  `api.async_list_backups(rid, limit=20)` (`config_api.py:1207`, store only, no router) filled.
- Option off: the clock skips the router; the core blocks anyway (`config_api.py:705–723`).

### Costs per router and day

| Post | Router calls | Data (estimate) |
|---|---|---|
| Daily run (archive, UCI, package list) | ~16 (1 + 14 `UCI_CONFIGS` `config_const.py:66` + 1) | 40-300KB |
| Fingerprint, release comparison, clock | 0 | 0 |
| Drift test | ~14 per exam, typically 0-2, maximum 24 | typically < 160 KB, höchstens ~2 MB |
| Drift-Version | ~14 je Version, höchstens 4 | höchstens ~300 KB |
| Release-Wechsel | ~16, selten | 40–300 KB |
| **Typisch / Obergrenze** | **~16–45 / ~420** | **~40–500 KB / ~3 MB** |

Mit ausgeschalteter Option: **0** zusätzliche Aufrufe. Zum Vergleich: der Poll macht > 10,000 views per day.

## 4. Service `openwrt_router.create_config_backup`

| point | Determination |
|---|---|
| Registration | `async_setup(hass, config)` in `__init__.py` (not yet available) with `CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)`; Handlers in `config_manager.py` |
| `services.yaml` (new) | `device_id`: `device` with `integration: openwrt_router`, `multiple: true`, mandatory; `note`: `text`, optional, ≤ 200 characters |
| Answer | `supports_response=SupportsResponse.OPTIONAL` |
| Actuator | `async_actor_from_context(hass, call.context)`: User → `is_admin` from `hass.auth`; with `parent_id` → Automation; otherwise system |
| Rights | The Core Guard decides (`backup` is writing: Admin, Automation, Module, System; Non-Admin rejected, `configuration-api-v1.md:310–336`) |
| Process | Device → Config Entry → `registry.router_id_for_entry` (`router_registry.py:1755`) → `async_create_backup(reason=MANUAL, note=…)`, router one after the other |
| Error | `ServiceValidationError` with `translation_key`: `config_backup_unknown_device`, `config_backup_disabled`, `config_backup_not_ready`, `config_backup_denied`; Router or memory error → `HomeAssistantError` `config_backup_failed` with wildcard `error_class` |

Response when `return_response` is set:

```json
{"results": [{"router_id": "rtr_<32hex>", "backup_id": "bkp_<32hex>", "created": true,
              "status": "ok", "error_class": null}]}
```

`created: false` means: same content, only `last_seen_at` moved (`PutVersionResult`,
`core_models.py:2431–2435`). With `MANUAL`, the core always creates a new version; Dedup only applies to
`scheduled` and `drift` (`configuration-api-v1.md:608–634`).

## 5. Events

**DECIDED:** The Config Manager does **not** send its own events. All types come from the core
(`core_models.py:1038–1091`): `configuration.backup_created` (only for new version),
`backup_failed` (Dedup `error_class`, 24 h, `config_api.py:1813–1850`), `backup_recovered`,
`backup_validated`, `backup_protection_changed`, `backup_exported`, `retention_applied`,
`drift_detected` (`dedup_key = drift_id`, `configuration-api-v1.md:1173–1179`), `drift_acknowledged`,
`change_critical`, `change_unknown`, `drift_incomplete`, `restore_checked`, `storage_*`, `router_archived`.

The manager logs in with `api.subscribe(listener)` (`config_api.py:2870`). The listener just checks
`router_id` and type prefix `configuration.` / `router.adopted` / `security.config_option_changed` and gets
`async_dispatcher_send(hass, SIGNAL_CONFIG_MANAGER, router_id)`. The runtime then rereads the list
from the store (no router). There is no need for a prefix over `register_event_prefix`.

## 6. Sensors (`config_entities.py`, new)

Pattern: `net_entities._RouterIntelEntity` (`_attr_should_poll = False`, `has_entity_name`, Dispatcher in
`async_added_to_hass`, `DeviceInfo(identifiers={(DOMAIN, entry_id)})`, see `sensor.py:727`).
Integrated with one line each: `sensor.py` to `:538` →
`async_setup_config_sensors(hass, entry, async_add_entities)`, `binary_sensor.py` to `:112` →
`async_setup_config_binary_sensors(hass, entry, async_add_entities)`.

| Entity | `unique_id` | Type | Value / Attributes |
|---|---|---|---|
| `sensor` Last Backup | `{router_id}_config_last_backup` | `timestamp` | `created_at` (or `last_seen_at`) of the latest OK version |
| `sensor` Backup Status | `{router_id}_config_backup_status` | `enum` | `ok`, `partial`, `failed`, `running`, `disabled`, `never`; Attributes `error_class`, `last_attempt_at`, `next_run_at` |
| `sensor` Versions | `{router_id}_config_versions` | `measurement`, `EntityCategory.DIAGNOSTIC` | Number of saved versions |
| `binary_sensor` Drift | `{router_id}_config_drift` | `problem` | on at `drifted` and without confirmation; Attributes `drift_id`, `critical_count`, `unknown_count`, `comparison`, `checked_at` |

- `router_id` from `core.registry.router_id_for_entry(entry.entry_id)`; if it is missing, there will be no entities
  created (log). Existing `unique_id`s (`f"{entry.entry_id}_{key}"`, `sensor.py:714`) remain unchanged.
- The entities are created for each router, even with the option switched off (status `disabled`),
  see QUESTION Q1.
- **GAP L7:** The core does not save the last drift report. At startup the runtime fills the
  Drift state from `api.events(router_id=rid, types=[DRIFT_DETECTED, DRIFT_ACKNOWLEDGED])`
  (`config_api.py:2856`). Without an entry, the status is `unknown`.
- Adoption (`router.adopted`, `core_models.py:1034`) changes the `router_id` of the entry. Then removed
  the runtime the entries `{alte_id}_config_*` of this entry from the entity registry and plans
  `hass.config_entries.async_schedule_reload(entry_id)`.

## 7. HTTP routes (`config_views.py`, new)

### 7.1 Base

- `_ConfigView(HomeAssistantView)`: `requires_auth = True`. Without admin → `403`, **always**, even if that
  Panel is open to everyone (unlike `_IntelView._check`, `topology_panel.py:211–228`).
  `hass.data[_PANEL_VIEW_DISABLED_KEY]` (`topology_panel.py:80`, set `:692`) → `410`. Without term → `503`.
  The constant is only imported.
- **DECIDED:** The routes register themselves, once per HA session, with their own flag
  `hass.data["openwrt_router_config_views_bound"]`, in the first `async_setup_entry` of the manager
  (`hass.http.register_view`, pattern `topology_panel.py:574–582`). `topology_panel.py` and `_api_views()`
  (`:454–467`) remain taboo for BACKEND.
- prefix `/api/openwrt_topology/config`; `name = "api:openwrt_topology:config:<x>"`.
- Actor of each request: `Actor(kind=USER, user_id=request[KEY_HASS_USER].id, is_admin=…)` above
  `async_actor_from_context(hass, Context(user_id=user.id))`. The core checks again (`VerifiedActor`).

### 7.2 Checking the entries

| Input | Rule | Error |
|---|---|---|
| `router_id` | `is_valid_id(v, "rtr_")` (`core_models.py:244`) and `registry.find` (`router_registry.py:1751`) | 400 / 404 |
| `backup_id` | `is_valid_id(v, "bkp_")`, record belongs to `router_id` in path | 400 / 404 |
| `approval_id` | `is_valid_id(v, "apr_")` | 400 |
| `drift_id` | String, 1-128 characters from `[A-Za-z0-9_-]` (format not checked, see section 15) | 400 |
| JSON body | at most 4 KB (`request.content_length`), object, unknown keys → error | 400 / 413 |
| `note` | Maximum 200 characters, no control characters | 400 |
| `limit` | Integer 1-200, default 50 | 400 |
| `since`, `from`, `to` | ISO-8601 or `backup_id` or `live` | 400 |

IDs are never used as file paths. Only the core builds paths.

### 7.3 Error illustration

Always answer `{"message": str, "code": str, "error_class": str, "retryable": bool}`
`mask_for_output(err.to_dict())` (`core_errors.py:52–85`). Unknown exceptions → `500`, `code: "internal"`,
only the type name in the log (like `topology_panel.py:250–255`).

| Core Error (`code`) | HTTP |
|---|---|
| `router_not_found`, `backup_not_found` | 404 |
| `authorization_denied` | 403 |
| `approval_required`, `approval_invalid`, `operation_in_progress` (+ `Retry-After: 30`), `version_protected`, `provider_conflict` | 409 |
| `capability_unavailable` (option off, not checked, no rights) | 409 with `details.state`, `details.reason` |
| `backup_integrity_failed`, `backup_incomplete`, `restore_incompatible`, `storage_ref_invalid` | 422 |
| `router_unavailable`, `provider_unavailable`, `core_not_running` | 503 |
| `operation_timeout` | 504 |
| `router_auth_failed`, `router_permission_denied`, `provider_error`, `artifact_too_large` | 502 |
| `storage_full` | 507 |
| `storage_error`, everything else | 500 |

### 7.4 Output and Masking

Each JSON response goes like this: Object → `to_dict()` → Actor fields (`created_by`, `requested_by`,
Replace `decided_by`) with `{"kind": …, "mine": bool}` → `pseudonymise_user_ids(…, runtime.salt)` →
`mask_for_output`. `runtime.salt = secrets.token_bytes(16)` per term. **GAP L11:** The bus salt is
private (`core_audit.py:115`). `Cache-Control: no-store` on every answer.

### 7.5 Routes

| # | Method | path | Core call | Answer |
|---|---|---|---|---|
| R1 | GET | `/overview` | `registry.list()`, `api.capability`, Runtime Memory | `Overview` |
| R2 | GET | `/routers/{router_id}` | `capability(rid, c)` for all `config.*` (`configuration-api-v1.md:189–244`), `ssh_pin_status` (`config_api.py:2801`), `DEFAULT_TIER_REGISTRY.offerable(entry.options)` (`acl_provisioning.py:879`) | `RouterDetail` |
| R3 | GET | `/routers/{router_id}/versions?limit=&since=` | `async_list_backups` (`config_api.py:2616`) | `{"versions": [Version]}` |
| R4 | GET | `/versions/{backup_id}` | `async_get_backup` (`:2626`) | `Version` with `artifacts` (Type, Size, `sha256`) |
| R5 | POST | `/routers/{router_id}/backup` | `async_create_backup(reason=MANUAL, note)` | `{"backup_id", "created", "status"}` |
| R6 | POST | `/versions/{backup_id}/validate` | `async_validate_backup` (`:2630`) | `Version` |
| R7 | POST | `/versions/{backup_id}/protect` | `async_set_protected(id, protected, actor)` (`:2697`) | `Version` |
| R8 | GET | `/routers/{router_id}/diff?from=&to=` | `async_compare(ConfigRef.backup(a), ConfigRef.backup(b) \| ConfigRef.live(rid), actor)` (`core_models.py:3070–3100`, `config_api.py:1259–1310`) | `Diff` |
| R9 | GET | `/routers/{router_id}/drift` | Runtime memory + `async_list_drift_acks` (`config_api.py:2717`) | `DriftState` |
| R10 | POST | `/routers/{router_id}/drift/check` | `async_detect_drift(rid, actor)` (does not respect the hour limit, admin request) | `DriftState` |
| R11 | POST | `/routers/{router_id}/drift/{drift_id}/ack` | `async_acknowledge_drift(rid, drift_id, state, actor, note)` (`config_api.py:1931–1998`) | `DriftState` |
| R12 | POST | `/versions/{backup_id}/restore-check` | `async_prepare_restore` (`config_api.py:1517–1581`) | `RestorePlan` |
| R13 | POST | `/versions/{backup_id}/export` | `async_request_export(id, actor, artifact)` (`config_api.py:2105–2126`) | `Approval` |
| R14 | GET | `/approvals?router_id=` | `pending_approvals(rid)` (`config_api.py:2850`), only actions `export`, `acl_deploy`, `ssh_pin_confirm`, `ssh_pin_reset` | `{"approvals": [Approval]}` |
| R15 | POST | `/approvals/{approval_id}/approve` | `async_approve` (`config_api.py:2399`) | `Approval` |
| R16 | POST | `/approvals/{approval_id}/reject` | `async_reject(id, actor, reason)` | `Approval` |
| R17 | POST | `/approvals/{approval_id}/download` | `async_export_backup(id, actor)` → `ExportHandle` (`config_api.py:2128–2196`, `core_models.py:3597`) | File (7.6) |
| R18 | POST | `/routers/{router_id}/acl-offer` | `async_request_acl_deploy(rid, ["config_backup_read"], actor)` + `acl_offer(approval_id)` (`config_api.py:2781–2793`) | `Approval` + `offer` |
| R19 | POST | `/routers/{router_id}/ssh-pin/{op}` (`confirm` \| `reset`) | `async_request_ssh_pin_confirm` / `_reset` (`config_api.py:2805`, `:2819`) | `Approval` |
| R20 | POST | `/approvals/{approval_id}/execute` | each `approval.action` (`get_approval` `:2846`): `acl_deploy` → `async_deploy_acl_offer`, `ssh_pin_confirm` → `async_confirm_ssh_pin`, `ssh_pin_reset` → `async_reset_ssh_pin`; `export` → 409 (for R17) | `{"done": true, "result": {…}}` |

**GAP L5:** `async_validate_backup` (`config_api.py:1225`) does not take an actuator;
`async_detect_drift` (`:1312–1323`) and `async_prepare_restore` (`:1517`) do not check admin rights, although
they provide content or differences. We check the routes (always admin) and the schedule (module) beforehand.
**GAP L4:** There is no surface and no route for shares, SSH pins and the ACL offer
(`enterprise-core.md:101–102`, `:154`; `configuration-api-v1.md:1428–1430`). R13-R20 only cover that
Actions that the Config Manager needs.

Answer forms (abbreviated; times in ISO-8601 UTC):

```json
// Overview (R1)
{"provider": "config_manager", "pending_approvals": 1,
 "routers": [{"router_id": "rtr_<32hex>", "name": "<Eintragstitel>", "enabled": true,
   "status": "ok", "error_class": null, "running": false,
   "last_backup_at": "2026-11-18T03:41:12+00:00", "versions": 12,
   "capability": {"state": "available", "reason": null},
   "schedule": {"mode": "daily", "time": "03:30", "next_run_at": "2026-11-19T03:52:00+00:00"},
   "drift": {"state": "open", "drift_id": "<id>", "critical_count": 1, "unknown_count": 0,
             "checked_at": "2026-11-18T09:10:00+00:00"}}]}

// RouterDetail (R2)
{"router_id": "rtr_<32hex>", "enabled": true,
 "capabilities": {"config.backup": {"state": "available", "reason": null},
                  "config.cgi_backup": {"state": "unavailable", "reason": "permission_denied"}},
 "ssh_pin": {"state": "pending", "fingerprint": "SHA256:<base64>"},
 "acl": {"offerable": ["config_backup_read"], "deployed_version": 8}}

// Version (R3/R4/R6/R7)
{"backup_id": "bkp_<32hex>", "router_id": "rtr_<32hex>", "created_at": "…", "last_seen_at": "…",
 "reason": "scheduled", "backup_type": "full_archive", "status": "ok", "protected": false,
 "created_by": {"kind": "module", "mine": false}, "openwrt_version": "24.10.0",
 "validation": {"state": "ok", "checked_at": "…"}, "warnings": [], "note": null,
 "artifacts": [{"kind": "archive", "size_bytes": 41234, "sha256": "<64hex>"}]}

// Diff (R8) – Werte maskiert, Geheimnisse nur „geändert“
{"from": "bkp_<32hex>", "to": "live", "complete": true,
 "changes": [{"area": "wlan", "risk": "high", "config": "wireless", "section": "default_radio0",
              "option": "key", "op": "changed", "old": "***", "new": "***"}]}

// DriftState (R9–R11)
{"state": "open", "report": {"drift_id": "<id>", "checked_at": "…", "baseline_backup_id": "bkp_<32hex>",
 "critical_count": 1, "unknown_count": 0, "comparison": "complete"}, "acks": []}

// RestorePlan (R12)
{"backup_id": "bkp_<32hex>", "compatible": true, "findings": [{"code": "release_downgrade", "level": "warning"}],
 "steps": [{"order": 1, "action": "archive_restore", "instructions": "config.restore.manual_upload"}],
 "expires_at": "…"}

// Approval (R13–R19)
{"approval_id": "apr_<32hex>", "action": "export", "router_id": "rtr_<32hex>", "subject_id": "bkp_<32hex>",
 "status": "pending", "requested_by": {"kind": "user", "mine": true}, "expires_at": "…"}
```

Bodys of the POST routes: R5 `{"note"?: str}`, R7 `{"protected": bool}`, R11
`{"state": "acknowledged" | "known", "note"?: str}`, R13 `{"artifact"?: "archive" | "uci" | "inventory"}`,
R16 `{"reason"?: str}`, all others `{}`.

### 7.6 Export process and download

1. R13 creates the application (critical action, bound to `binding_checksum(version_id, artifact)`,
   `configuration-api-v1.md:310–324`).
2. R15 releases (your own application may be released, `enterprise-core.md:84–90`).
3. R17 redeems the release once. `handle.reader()` reads once; `sha256` is recalculated. Give way
   it from `handle.sha256` → `422 backup_integrity_failed`, no byte goes out.

File headers:

| Headers | Value |
|---|---|
| `Content-Type` | `handle.content_type` (`application/gzip` or `application/json`) |
| `Content-Disposition` | `attachment; filename="<handle.filename>"`; the name is previously shortened to `[A-Za-z0-9._-]` |
| `Content-Length` | `handle.size_bytes` |
| `Cache-Control` / `Pragma` | `no-store` / `no-cache` |
| `X-Content-Type-Options` | `nosniff` |
| `Content-Security-Policy` | `default-src 'none'; sandbox` |
| `Referrer-Policy` | `no-referrer` |
| `X-Checksum-SHA256` | `handle.sha256` |

A second redemption → `409 approval_invalid`. Open requests do not survive HA restarts
(`configuration-api-v1.md:447–449`); the panel then restarts.

### 7.7 Manual recovery

Automatic restore is off in phase 1: `async_request_restore` throws `CapabilityUnavailableError`
(`configuration-api-v1.md:1355–1376`). There is **no** route for `async_request_restore` or
`async_execute_restore`. R12 provides findings and steps. The step texts are i18n keys and
come from `_restore_steps` (`config_provider.py:709–735`). The panel shows:

1. View the result of the exam; Cancel at `incompatible`.
2. Download archive via R13/R15/R17 (contains all router secrets in plain text).
3. Upload to LuCI under “System → Backup/Update → Restore Backup” or by hand
   Run `sysupgrade -r <datei>`. This is irreversible.
4. The router restarts. If the finding changes access, management IP or firewall input, it stands
   Reference to console or failsafe there.
5. After the restart, trigger R10 in HA and check the drift.

## 8. Panel subtab

Registration via `registerEnterpriseTab` (`frontend/topology/src/enterprise/registry.ts:55–69`), display
via `EnterpriseView.tsx:7–24`, navigation `Sidebar.tsx:52`, `TopologyView.tsx:566`.

**GAP L8:** A tab component gets no props and no `hass` (`registry.ts:33–42`). solution in
our files: `bindConfigHass(getHass)` stores the getter in the module. `main.tsx` calls it once in
Constructor of the panel on, next to `createIntelApi(() => this._hass)` (`main.tsx:42`).
**GAP L9:** `refreshToken` in `api.ts:972` is not exported. `configApi.ts` has its own small one
Copy (401 → renew once, pattern `api.ts:1103–1158`). `api.ts` and `types.ts` remain unchanged.

| File (new, `frontend/topology/src/enterprise/config/`) | Content |
|---|---|
| `register.ts` | `bindConfigHass`, `registerEnterpriseTab({ id: 'config', title: 'Konfiguration', order: 10, component: ConfigManagerView, isAvailable: () => getHass()?.user?.is_admin === true })` |
| `configApi.ts` | `createConfigApi(getHass)`: all routes R1–R20, bearer fetch on `/api/openwrt_topology/config/…`, R17 as `blob` → `URL.createObjectURL` → `<a download>` → `revokeObjectURL` |
| `configTypes.ts` | Types to 7.5 |
| `configLogic.ts` | pure functions: status per router, error text per `code`, text per restore key, time format, risk color |
| `configMock.ts` | Dev Mode Mock Client (`?configmock`), All States |
| `ConfigManagerView.tsx` | router list + detail; Sections Versions, Drift, Comparison, Access, Releases |
| `ConfigVersionList.tsx` | Versions, protection switches, checking, export, restore checking |
| `ConfigDiffView.tsx` | grouped by area, color by risk, secrets as “changed” |
| `ConfigDriftPanel.tsx` | Drift Report, Check Now, Confirm / As Known |
| `ConfigRestoreCheck.tsx` | Findings + steps (7.7) |
| `ConfigApprovalDialog.tsx` | two-stage: request → check mark “contains all secrets in plain text” → release → execute; Expiry time visible |
| `ConfigAccessPanel.tsx` | SSH Pin (View, Confirm, Reset Fingerprint), ACL Offer (Difference and Risks from `offer`) |
| `config.css` | own style sheet, via `?inline` as `<style>` in the view (shadow root like `main.tsx:266–274`); `topology.css` remains |
| `configLogic.test.mjs` | Tests with `node:test` (Node 24 removes types itself), importing `./configLogic.ts` |

Changed files: `main.tsx` (import `register.ts`, `bindConfigHass` in constructor, dev mock at
`?configmock` next to `:276`), `package.json` (only script `"test": "node --test src/enterprise/config/"`, none
new dependency), `dist/topology-bundle.js` (Build), `topology_panel.py:73` `_PANEL_VERSION` →
`"20261118-config-manager"`.

States that each view shows:

| Condition | trigger | Advertisement |
|---|---|---|
| Load | first request | Placeholder lines |
| No Admin | `403` | Note, no buttons (tab is off for non-admins anyway) |
| Not loaded / Core off | `410` / `503` | Note and “Try again” |
| Third-party provider | `409 provider_conflict` | Note, read only |
| Option off | `enabled: false` | Note on router options |
| Not yet checked / no rights | `capability.state` + `reason` | Button Confirm ACL Offer or SSH Pin |
| SSH pin pending / different | `ssh_pin.state` | Fingerprint + Confirm; red warning in case of deviation |
| No versions | List empty | “Secure now” |
| Running | `running` / `409 operation_in_progress` | Spinner, query every 5 s, maximum 5 min |
| Error | `status: failed` | `error_class` as text, `retryable` → “Try again” |
| Drift open/confirmed | `drift.state` | Counter, Confirm |
| Release expired | `409 approval_invalid` | “Reapply” |

Small screens: under 600 px one column; List → Detail with back button; Tables become maps;
Buttons at least 40 px high; Diff lines with `overflow-wrap: anywhere`; no horizontal scrolling.

Exam: `npm run build` (tsc strict + vite), `npm test` green, dev page with `?configmock` at 375 px and
1280 px in all states of the table.

## 9.ACL

The core builds and distributes the tiered ACL v9 (answer Q2 in the previous plan, `2026-11-17-config-manager.md:1141`).
The Config Manager **does not** touch `acl_provisioning.py` and `scripts/ha-openwrt-router.json`.

| point | receipt | With us |
|---|---|---|
| Level `config_backup_read` (cgi-io backup, rpc-sys packagelist, uci read of the 14 configs) | `acl-tiers.md:33` | only this animal is offered |
| Offer only with option on | `acl-tiers.md:102` (`option_disabled`) | R2 shows `offerable` from `offerable(entry.options)` |
| Process | `acl-tiers.md:179–180` | R18 → R15 → R20 (`acl_deploy`) |
| After writing | Core reassesses capabilities | Panel reloads R2 |

Nothing is automatically written to a router; every step requires the click of an admin.

## 10. Diagnosis

`diagnostics.py`: new key `"config_manager": _config_manager_summary(hass, entry.entry_id)` next
`"enterprise_core"` (`diagnostics.py:139`), pattern `_enterprise_core_summary` (`:187–227`) with `mask_for_output`.
Contents: Provider registered (bool), option and schedule, number of versions, last status, `error_class`,
`last_attempt_at`, `next_run_at`, drift state with counters, schedule markers (times and counters),
`drift_versions_today`. Never snapshots, diffs, notes, fingerprints, user IDs.

## 11. Documentation and release

| File | Change |
|---|---|
| `manifest.json` | `"version": "1.45.0"` |
| `CHANGELOG.md` | Section 1.45.0: Backup module, schedule, service, 4 entities per router, panel tab, reference to secrets in export |
| `README.md` | Feature list + Configuration Backup section (short form, reference to the new documentation) |
| `TODO.md` | done: backup phase 1; open: automatic restore (UCI, phase 2), deletion in the interface, release UI for other modules |
| `docs/configuration-manager.md` (new) | Power On, Options, Schedule and Cost, Sensors, Service with Example, Panel, Export and Manual Restore (7.7), Limits, Privacy |
| `docs/enterprise-core.md` | Adapt “No backup module included” (`:153`) and “No interface for sharing” (`:154`, `:101–102`) to 1.45.0 |

`CLAUDE.md` is **not** changed. Suggestions for the user: in the project structure `config_manager.py`,
`config_entities.py`, `config_views.py`, `services.yaml` and `frontend/topology/src/enterprise/config/`
to name; update test number; HACS version is 1.45.0.

## 12. Tests

Tools: `tests/core_testkit.py` (`make_hass` `:181`, `FakeEntry` `:271`, `FakeCoordinator` `:313`,
`router_data` `:349`, `setup_router` `:469`, `core_of` `:485`, `bus_events` `:518`) and
`tests/core_test_provider.py` (`FakeConfigProvider` `:168`, `start_env` `:485`, `approve_as` `:544`,
`restart` `:563`). The running time gets `FakeConfigProvider` over `provider_factory`.

| # | case | File::Test |
|---|---|---|
| 12 | Versioning | `tests/test_config_manager.py::test_scheduled_run_once_per_day`, `::test_identical_scheduled_run_is_deduplicated` (`created: false`, sensor versions same), `::test_release_change_backup_once_per_version`, `::test_drift_version_capped_per_day` |
| 18 | Parallel backups | `tests/test_config_manager.py::test_six_routers_run_one_at_a_time` (faked goal, maximum value 1), `::test_stagger_stable_within_hour`, `::test_operation_in_progress_retried_next_tick` |
| 19 | HA restart during backup | `tests/test_config_manager.py::test_restart_mid_backup_reruns_same_day` (with `restart`), `::test_unload_cancels_timers_and_tasks`, `::test_last_entry_unload_unregisters_provider`, `::test_first_entry_unload_keeps_provider` |
| 15 | Aborted restore | `tests/test_config_views.py::test_no_route_executes_restore`, `tests/test_config_manager_regressions.py::test_no_restore_execution_call` (AST search for `async_request_restore`/`async_execute_restore` in the new modules) |
| 16 | Loss of connection after restore | `tests/test_config_views.py::test_restore_check_lists_lockout_step`; Frontend `configLogic.test.mjs` → “every restore key has a text” |
| 20 | Regressions | `tests/test_config_manager_regressions.py::test_option_off_zero_router_calls`, `::test_existing_unique_ids_unchanged`, `::test_no_net_imports` (no `net_engine`/`net_rules`/`net_events`), `::test_entities_import_no_http`, `::test_bus_payloads_have_no_raw_user_id`; plus full suite |
| – | Routes | `tests/test_config_views.py`: 403 for non-admin despite open panel, 410 after last unload, 400/404 for IDs, error mapping parameterized via 7.3, export header, second redeem 409, checksum error 422 without bytes, no secret marker of the fake in a JSON response |
| – | Entities | `tests/test_config_entities.py`: `unique_id` schema, states incl. `disabled`/`never`, dispatcher update, drift from `api.events` after restart, adoption cleans up |
| – | Options Flow | `tests/test_config_options.py`: Fields only with provider or option on, default values, time format, save without reload, schedule reads the new value on the next clock |
| – | service | `tests/test_config_service.py`: Admin ok, non-admin `ServiceValidationError`, automation ok, option off, unknown device, response form, multiple devices one after the other |
| – | Diagnosis | `tests/test_diagnostics.py` expanded: Block `config_manager` without secret marker and without user ID |

New test files are given names that do not yet exist; existing `tests/test_config_*` remain unaffected.
CI: `ruff check`, `ruff format --check`, `pytest` (`.github/workflows/tests.yaml`), hateproof for `services.yaml`.

## 13. Packages

| Package | Owns (only this package modifies them) | Done when |
|---|---|---|
| **BACKEND** ​​| new: `config_manager.py`, `config_entities.py`, `config_views.py`, `services.yaml`, `tests/test_config_manager.py`, `tests/test_config_views.py`, `tests/test_config_entities.py`, `tests/test_config_options.py`, `tests/test_config_service.py`, `tests/test_config_manager_regressions.py`; changed: `__init__.py`, `sensor.py`, `binary_sensor.py`, `config_flow.py`, `const.py`, `strings.json`, `translations/en.json`, `translations/de.json`, `diagnostics.py`, `tests/test_diagnostics.py` | Sections 1–7, 10 and 12 implemented; `ruff` and full suite green; Routes answer like 7.5 |
| **FRONT END** ​​| new: `frontend/topology/src/enterprise/config/*`; changed: `frontend/topology/src/main.tsx`, `frontend/topology/package.json`, `frontend/dist/topology-bundle.js`, **`topology_panel.py` only line `_PANEL_VERSION`** | Section 8; `npm run build` and `npm test` green; Dev page checked with `?configmock` in all states at 375 px and 1280 px |
| **DOCUMENTARY/RELEASE** | `manifest.json`, `CHANGELOG.md`, `README.md`, `TODO.md`, `docs/configuration-manager.md`, `docs/enterprise-core.md` | Section 11; Version 1.45.0; no IPs, MACs or hostnames in the documentation |

Order: BACKEND and FRONTEND in parallel against this contract (FRONTEND first with `configMock.ts`).
DOCU/RELEASE afterwards. Finally, the master checks the panel against the real backend
`scripts/mock_router.py`. BACKEND only changes `config_flow.py` when the masking builder (`config_*.py`,
`tests/test_config_*`) has been merged.

## 14. Gaps in the core (summary)

| ID | gap | receipt | Solution with us |
|---|---|---|---|
| L1 | Provider lifetime without counter per entry | `enterprise_core.py:190–237`, `config_api.py:503–566` | Domain runtime with counter (1) |
| L2 | no scheduler | `configuration-api-v1.md` §8 (`:702–779`) | a 5-minute cycle (3) |
| L3 | no firmware hook for modules | `router_registry.py:1683`, `config_api.py:768` | Version comparison register ↔ latest version (3) |
| L4 | no route/UI for shares, SSH pin, ACL offer | `enterprise-core.md:101–102`, `:154` | R13-R20 (7) |
| L5 | no admin check for validate, detect_drift, prepare_restore | `config_api.py:1225`, `:1312–1323`, `:1517` | Admin check in the routes (7) |
| L6 | Retention/size global only | `config_api.py:2002–2015` | no fields per router (2) |
| L7 | no saved drift report | `config_api.py:1312–1375` (Events, Acks only) | restore from `api.events` (6) |
| L8 | Tab without props/hate | `registry.ts:33–42` | `bindConfigHass` (8) |
| L9 | `refreshToken` not exported | `api.ts:972` | Copy in `configApi.ts` (8) |
| L10 | Shares are lost when rebooting | `configuration-api-v1.md:447–449` | Panel applies for new (7.6) |
| L11 | Bus salt private | `core_audit.py:115` | own salt + `mine` (7.4) |

## 15. Assumptions and untested things

- `api.subscribe` listeners run in the event loop and are allowed to call `async_dispatcher_send` (not read:
  Call point in `config_api.py` to `:2870`).
- `async_list_backups` sorts newest first; `since` filters to `created_at` (not checked).
- Format of `drift_id` not checked; hence the loose rule in 7.2.
- Fields of `CapabilityStatus`, `ssh_pin_status()` and `acl_offer()` are only taken from the documentation;
  BACKEND matches the response forms in 7.5 to the code and only changes field names, not routes.
- `security.config_option_changed` arrives via `api.subscribe` (Audit → Bus, `config_api.py:736`); otherwise
  the clock notices the change after a maximum of 5 minutes.
- Node 24 (`node --version` local v24.22.1) removes TypeScript types without flag; There is no frontend test running in CI.
- Costs in Section 3 are estimates from the previous plan (`2026-11-17-config-manager.md:905–925`).
- Not tested: behavior with real routers, HA runtime, hassfest run for `services.yaml`.

## 16. Decisions and open questions

| Type | Content |
|---|---|
| DECIDED | one provider per installation with counter, logout at the last entry before the core unload |
| DECIDED | no `set_retention_policy`; the core standard 7/4/6 applies |
| DECIDED | a 5-minute cycle instead of a time trigger per router; reads options live, catches up on missed runs |
| DECIDED | no own events; Update via `api.subscribe` + Dispatcher |
| DECIDED | Routes self-register; `topology_panel.py` belongs to FRONTEND only for `_PANEL_VERSION` |
| DECIDED | Routes are always only for admins |
| DECIDED | no restore execution, no delete route in 1.45.0 |
| DECIDED | Frontend testing with `node:test` without new dependency |
| QUESTION Q1 | Entities when the option is switched off: always create (status `disabled`) / only when switched on — recommendation: always create |
| QUESTION Q2 | After a new drift, a UCI version automatically (maximum 4/day): yes / no — recommendation: yes |
| QUESTION Q3 | Service Target: `device_id` / `config_entry_id` — Recommendation: `device_id` |
| QUESTION Q4 | Deleting versions in the panel already in 1.45.0: no / yes — recommendation: no |
