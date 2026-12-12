[English](2026-12-07-llm-connector-v1.en.md) · [Deutsch](2026-12-07-llm-connector-v1.md)

# Plan: LLM connector version 1 (read only)

As of 2026-12-07, branch `feature/llm-connector-v1` from `origin/main` (1.59.5).
Concept: Variant (c) with the decisions of 2026-12-06 (MAC only as
Pseudonym, hostname and IP in plain text, no control in v1, capability gate,
Minimum integration version remains 2026.2).

## Tested HA interface (2026-12-07)

On the source code HA 2026.12.0 (test environment py314) and on the documentation
(contributors.home-assistant.io/core/internals/llm-api,
home-assistant.io/integrations/mcp_server) checked:

- `llm.async_register_api(hass, api)` returns a logout function and throws
  `HomeAssistantError` if the ID is already registered.
- `llm.API` has `requires_admin` **since 2026.11**. `llm.async_get_api` checks it at
  every retrieval of an API instance (no context, no `user_id`, no admin →
  `Unauthorized`).
- `llm.ToolResult` and `llm.ToolAnnotations` exist **since 2026.10**; a dict as
  Return is obsolete (end of 2027.11). `Tool.integration` must be set
  (Warning, mandatory from 2027.10).
- `Tool.parameters` is a **probatio** scheme since 2026.9; the MCP server
  translates it as `probatio.to_openapi`. A voluptuous scheme fails there
  (`TypeError`, checked locally). Because the gate only takes effect from 2026.11, use it
  `llm_api.py` always probatio.
- The MCP server serves every registered API under `/api/mcp/<api_id>`, there
  only for admins and never read-only. `/api/mcp` with “Expose all AI tools” (default
  on) also records them. That's why the connector is off by default.
- Local default test environment is HA 2026.2.3 (no `requires_admin`, no
  `ToolResult`): nothing is registered there. Adapter tests are in progress
  `HA_OPENWRT_TEST_PY=3.14` (HA 2026.12.0) and in the CI column 3.14.

## Skill Gate

It is only registered if `llm.ToolResult`, `llm.ToolAnnotations` and the field
`requires_admin` is present in `llm.API` and `probatio` is importable.
`llm_api.py` will only be imported afterwards.

## Modules

| Module | Task |
|---|---|
| `llm_output.py` | Output layer: Shell `{as_of, sources, gaps, truncated, items}`, `device_ref` (own module key, type `client`), foreign text shortened (64 characters, without control characters) and additionally under `untrusted`, size ≤ 6 KB, finally `mask_for_output(..., macs=True)` and check “no MAC left”. |
| `llm_tools.py` | Pure logic without `homeassistant.helpers.llm`: one function per tool, own parameter check with hard limits, fixed error codes, fields only via positive lists. |
| `llm_audit.py` | Counter per tool, user and hour → `llm_connector.usage_hourly`; Individual entries only for rejections and errors; Rate limit 30 views/minute/user. |
| `llm_api.py` | Thin HA adapter behind the gate: `llm.API` with `id="openwrt_router"`, `requires_admin=True`; `llm.Tool` classes with `integration=DOMAIN` and `ToolAnnotations(read_only=True, destructive=False, idempotent=True, open_world=False)`; second admin check per call; Error only as code. |
| `llm_setup.py` | Fleet switch `llm_connector_enabled` (default off), register/logout, never throws. |

## Tools v1

| Tool | Source (memory only, no router call) |
|---|---|
| `network_overview` | `coordinator.data` of all loaded router entries, router ID/role from the core registry, uplinks from `topology_mesh.build_mesh_snapshot`, totals from NI (`net_query.router_badges`), diagnostics (`overview()`), security (`overview()`) |
| `router_detail` | `coordinator.data` (router_info, port_stats, ap_interfaces, services, wan_status without IP), firmware from the registry |
| `find_device` | `clients`, `dhcp_leases`, `arp_table`; Search by name (substring), IP (exact) or **full** MAC |
| `list_clients` | `clients` with band over `ap_interfaces` |
| `radio_plan` | `fleet.collect_radios` + `channel_plan.analyze` |
| `incidents` | `net_query.incidents_page`, `security_center.overview`, `diag_runtime.overview` |
| `self_healing_status` | `heal_views.overview_body` (read only) |

`device_path`, `device_wifi_history`, `changes_since` and `incident_detail` follow
in stage 2 (topology edges are currently being revised).

## Shared files (additive only)

`const.py` (option, key), `config_flow.py` (field only if gate is passed,
Write through to all routers, apply directly), `__init__.py` (wrapper block,
Switch wrapper remains outside), `diagnostics.py` (block with counters),
`strings.json`, `translations/en.json`, `translations/de.json`.
Not touched: `api.py`, `net_*`, `heal_*`, `core_models.py`, `manifest.json`,
`CHANGELOG.md`, unique_ids, ACL.

## Tests

- `test_llm_output.py`: Cover, shortened to 6 KB, foreign text, pseudonym ≠ `tmc_`, no MAC.
- `test_llm_tools.py`: Limits, wrong arguments, unknown router, switched off
  Modules as `gaps`, **no router calls** (call list from `tests/full_router_kit.py`
  remains empty), no refresh, import list without writing functions.
- `test_llm_audit.py`: Hour summary, rejections, rate limit.
- `test_llm_api.py`: nothing registered under 2026.2; under 2026.12 option off → nothing,
  Option on → registered with annotations; Non-admin and missing user rejected;
  `probatio.to_openapi` for all tools.
- Option: write through to all routers; Diagnostic block.

## Done if

`scripts/test.sh` and `HA_OPENWRT_TEST_PY=3.14 scripts/test.sh` green, review and
Security review without open P0/P1, documentation `docs/llm-connector.md` and README section.
Acceptance of the real instance only after approval by the user.
