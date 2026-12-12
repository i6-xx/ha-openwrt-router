[English](CLAUDE.en.md) · [Deutsch](CLAUDE.md)

# ha-openwrt-router — Claude Code Context

## Project

Home Assistant custom integration for OpenWrt Router via ubus/rpcd JSON-RPC.
GitHub: https://github.com/magicx78/ha-openwrt-router
Domain: `openwrt_router`
HACS: Custom Repository (Target: Default Store)
Status: Version 1.59.10 (2026-12-08)

## Project structure

```
ha-openwrt-router/
├── custom_components/openwrt_router/
│   ├── __init__.py             # async_setup_entry, async_unload_entry, runtime_data
│   ├── manifest.json           # domain, version, codeowners (alphabetisch sortiert für hassfest)
│   ├── const.py                # DOMAIN, Defaults, Konfig-Keys
│   ├── api.py                  # ALLE HTTP/SSH-Aufrufe — OpenWrtAPI Klasse + SSH-Fallback; ab 1.59.0 restart_service_typed/async_session_access (Self-Healing C2-A, noch ohne Aufrufer)
│   ├── snmp_api.py             # ALLE SNMP-Aufrufe — SNMP v2c Client (nur lesend) für den Managed Switch
│   ├── switch_*.py             # Managed Switch (docs/managed-switch.md): Setup/Dispatch (switch_setup), Entitäten (switch_entities), Modell + Coordinator (switch_model, switch_coordinator), ab 1.55.0 Sturm-Erkennung (switch_storm), Schutz-Status (switch_protection), Ereignis + Reparaturhinweise R1–R3 (switch_alerts), ab 1.57.0 Port-Belegung aus der privaten MAC-Tabelle (switch_fdb)
│   ├── topology_switch.py      # Switch-Knoten + Kanten mit provenance/conflict (reine Logik, von topology_mesh aufgerufen)
│   ├── coordinator.py          # OpenWrtCoordinator (DataUpdateCoordinator)
│   ├── config_flow.py          # UI Setup Wizard
│   ├── sensor.py               # Uptime, WAN Status, Client Count, RX/TX, etc.
│   ├── switch.py               # WiFi Radios (2.4/5/6 GHz, Guest)
│   ├── binary_sensor.py        # Connectivity, WAN-Connectivity
│   ├── device_tracker.py       # WiFi Clients per MAC
│   ├── button.py               # WiFi Reload, Update, etc.
│   ├── diagnostics.py           # Redacted diagnostics
│   ├── acl_provisioning.py     # Auto-Setup rpcd ACL via SSH
│   ├── topology.py             # Per-Router topology snapshot (legacy)
│   ├── topology_diagnostic.py  # Snapshot builder per router
│   ├── topology_mesh.py        # Multi-router mesh aggregator + edge detection
│   ├── topology_entities.py    # Topology-related entities
│   ├── topology_panel.py       # Sidebar panel registration + API view (_PANEL_VERSION)
│   │   # Enterprise-Module (je Option ein/aus):
│   ├── enterprise_core.py, core_*.py     # Core: Router-Identität, Registry, Audit, Guard, Maskierung (core_masking)
│   ├── config_*.py             # Config Manager: Backups, Diff, Restore (config_manager, config_provider, config_views)
│   ├── security_*.py           # Security Center (security_center, security_model, security_rules, security_views)
│   ├── diag_*.py               # Netzwerkdiagnose (diag_runtime, diag_core, diag_chain, diag_views)
│   ├── rf_*.py, wifi_rf_entities.py  # WiFi RF Intelligence (rf_center, rf_collector, rf_privacy, rf_views)
│   ├── traffic_*.py            # Traffic Analytics (traffic_engine, traffic_output, traffic_views)
│   ├── net_*.py                # Network Intelligence (net_engine, net_rules, net_query)
│   ├── tm_*.py                 # Network Time Machine: Phase A (tm_sources, tm_query, tm_views), eigener Verlauf B/C (tm_marks, tm_store, tm_engine, tm_clients); Tab „Zeitreise“ in frontend/…/enterprise/timemachine
│   ├── heal_*.py               # Self-Healing (Phase 7, docs/self-healing.md): Modell + Speicher (heal_model, heal_store; ab 1.59.0 Minor 3), Engine nur Observe + lesende Routen (heal_engine mit MemoryFactsProvider, heal_views; Schalter self_healing_enabled); ab 1.59.2 heal_executor (einziger Aufrufer von restart_service_typed), Nachprüfung und schreibende Admin-Routen, gesperrt durch heal_engine.WRITE_PATH_RELEASED = False; ab 1.59.3 Tab mit Bedienung (nur bei offenem Riegel), Admin-Schritte, blocked_by, Gesamtüberblick docs/self-healing.md Abschnitt 18; Schreibweg-Plan docs/plans/2026-12-06-self-healing-c2-schreibweg.md
│   ├── follow_*.py             # Master-Router (docs/plans/2026-12-01-master-router.md): reine Logik (follow_model), Laufzeit-Controller + Schalter-Hook (follow_engine); Option follow_master_enabled
│   ├── discovery_*.py          # Automatische Router-Erkennung (docs/plans/2026-12-01-discovery.md): Modell (discovery_model), Kandidaten aus DHCP/LLDP (discovery_candidates), anonyme Prüfung + Flow-Start (discovery_scout); Option discovery_suggest
│   ├── llm_*.py                # LLM-Konnektor v1, nur lesend (docs/llm-connector.md, Plan docs/plans/2026-12-07-llm-connector-v1.md): Ausgabe + Maskierung (llm_output), Audit + Ratenlimit (llm_audit), sieben Werkzeuge ohne Router-Aufruf (llm_tools), Schalter + Registrierung (llm_setup), einziger Nutzer von helpers.llm/probatio (llm_api, erst nach dem Gate); Option llm_connector_enabled
│   ├── device_lookup.py        # Gemeinsamer Helfer: Router-Gerät in der Device-Registry suchen (async_get_device_by_identifier, Fallback für ältere Kerne)
│   ├── strings.json            # UI Strings
│   ├── translations/en.json
│   ├── brand/                  # icon.png + icon.svg (für HACS Validation)
│   └── frontend/               # React/TS Topology Panel
│       ├── dist/topology-bundle.js   # Built bundle (~813 kB), eingecheckt
│       └── topology/src/             # Vite project (App, components/, utils/, enterprise/, switch/ = Switch-Karte + Adapter, routercard/ = Router-Karte + verschiebbare Positionen ab 1.59.0)
├── tests/
│   ├── conftest.py
│   ├── test_api.py             # ubus + SSH-Fallback
│   ├── test_button.py
│   ├── test_config_flow.py
│   ├── test_coordinator.py
│   ├── test_dhcp_leases.py
│   ├── test_diagnostics.py
│   ├── test_sensor.py
│   ├── test_switch.py
│   ├── test_topology_mesh.py   # Mesh aggregator (inter-router edges)
│   ├── test_memory_leak_v1178.py    # Heap + RSS regression checks
│   ├── test_sshpass_security_v1179.py  # No '-p <pw>' in argv
│   ├── test_wifi_switch_ids_v1492.py   # rpcd-getreues Router-Modell + Aufrufliste 1.47.1
│   ├── test_unique_ids_snapshot_v1494.py  # 130 unique_ids eines Gateways (Grenzen im Docstring)
│   ├── full_router_kit.py      # Gateway-Modell: volle ubus-Poll-Daten + rpcd-getreues WLAN
│   └── …                       # 14 162 Tests (1.59.5)
├── scripts/                    # mock_router.py, dev_start.py, _dev_rss_sample.sh, …
├── .github/workflows/
│   ├── hassfest.yaml           # HA manifest validation
│   ├── hacs.yaml               # HACS validation
│   ├── tests.yaml              # ruff check + ruff format + pytest (3.13, 3.14)
│   ├── ha-compat.yaml          # HA version compatibility matrix
│   └── release.yaml            # Auto release on main push (gated: tests + hassfest)
├── brand/                      # Repo-Root brand assets (Original)
│   ├── icon.png                # 256x256px
│   └── icon.svg
├── hacs.json                   # name, homeassistant min, render_readme
├── README.md
└── CHANGELOG.md
```

## Architecture — Iron Rules

```
api.py          ← ALLE HTTP/SSH-Calls. Nie woanders.
snmp_api.py     ← ALLE SNMP-Calls. Nie woanders.
coordinator.py  ← Polling (60s, adaptiv: 120s bei CPU-Last, 300s bei SSH-Fallback)
sensor.py       ← Lesen aus coordinator.data — kein Netzwerk
switch.py       ← Lesen + Schreiben über api.py — kein direktes HTTP
config_flow.py  ← Ruft api.async_test_connection() auf
__init__.py     ← Verkabelt alles, sonst nichts
```

**Entities never call HTTP directly.**
**coordinator.py does not recognize entity types.**

## OpenWrt API — Communication

All calls via HTTP POST `http://{host}:{port}/ubus` as JSON-RPC:

```python
payload = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "call",
    "params": [auth_token, namespace, method, params]
}
```

Auth token: 32-character session token from `session.login`.
Error Code 6 = Token expired → log in again and retry.

Important ubus calls:
- `system / info / {}` → uptime, memory
- `network.interface.wan / status / {}` → WAN up/down, IP
- `hostapd.{iface} / get_clients / {}` → connected WiFi clients
- `network.wireless / status / {}` → Radio status
- `network.wireless / up|down / {}` → Radio on/off
- `luci-rpc / getDHCPLeases / {}` → DHCP leases (MAC → IP → hostname)

## Python standards

- `from __future__ import annotations` on each file
- Type Hints everywhere
- `_LOGGER = logging.getLogger(__name__)` in each module
- `async_get_clientsession(hass)` — never own aiohttp session
- Throw `UpdateFailed` into `_async_update_data`, never swallow
- `@dataclass(frozen=True)` for EntityDescription
- Defensive: `data.get("key")` instead of `data["key"]` in entity properties
- Receivers on `async_dispatcher_connect` are `@callback` functions or
  Coroutines, never a lambda.

## How to test (sessions and worktrees)

A common test environment for all worktrees, built by `scripts/test-env.sh`
under `~/.cache/ha-openwrt-router/` (outside the worktrees, not in `.claude/`).
No own venv, no `pip install` and no `npm ci` in the worktree.

```bash
scripts/test.sh                        # ruff check + ruff format --check + volle pytest-Suite (-n auto)
scripts/test.sh tests/test_api.py -k x # gezielt, Argumente gehen an pytest
scripts/test.sh lint                   # nur ruff (wie CI)
scripts/test.sh frontend               # tsc --noEmit + npm test, node_modules geteilt (Symlink)
scripts/test.sh info                   # Pfade, Versionen, Alter der Umgebung
HA_OPENWRT_TEST_PY=3.14 scripts/test.sh  # gegen Python 3.14 (CI prüft 3.13 und 3.14)
HA_OPENWRT_TEST_WORKERS=8 scripts/test.sh  # weniger xdist-Worker, wenn mehrere Sitzungen testen
```

- Versions come from the same line as in the CI (`pip install homeassistant …` in
  `.github/workflows/tests.yaml`) plus `pytest-xdist`. If the line changes, it builds
  Script automatically creates a new environment next to it; a new building is blocked with `flock`.
- The code of the worktree in which `scripts/test.sh` is located is always tested
  (`tests/test_worktree_isolation.py` checks this). `.pytest_cache` remains per worktree.
- The CI installs the latest versions; locally behind → `scripts/test-env.sh rebuild`.
  Removed builds that are no longer pointed to by a worktree and that no process uses
  `scripts/test-env.sh prune`.
- **The GitHub CI remains authoritative.** The local run does not replace it.

## Lessons from 1.49.x

- Changes to router calls in `api.py` or to unique_ids need one
  Test against the recorded call list or the unique_ids of the previous one
  Release statuses (`tests/test_wifi_switch_ids_v1492.py`,
  `tests/test_unique_ids_snapshot_v1494.py`).
- `tests/test_unique_ids_snapshot_v1494.py` records 130 unique_ids of a gateway
  (Model `tests/full_router_kit.py`, two polls without SSH): 109 with switched off
  Enterprise modules (static, WAN, interface, port, AP and DHCP pool sensors,
  WLAN and service switches, device trackers, buttons, binary sensors), 12 WLAN-unique_ids
  the iwinfo way (switch according to ifname, noise/signal sensors), 9 with traffic. Not
  Covered: WiFi RF, Network Diagnostics, Security Center, Configuration Manager, Network
  Intelligence, client stability, traffic client sensors, `…_hwmode`, WiFi via
  `network.wireless`/SSH. Add new entity types there.
- The test router model behaves like real rpcd: `iwinfo info {}` without
  `device` → Status 2 (Invalid argument), no `network.wireless`.
- Frontend rebuilt → `_PANEL_VERSION` to a value that was never delivered
  otherwise browsers will keep the old bundle.

## Planned features

See [TODO.md](TODO.en.md) — Bandwidth/Traffic, DHCP Enrichment and HTTPS are
now delivered; are open, among other things: Repairs Migration, Notification-i18n,
Per-client online time, link quality, parental control.

## HACS status (as of v1.20.0, 2026-07)

### Custom Repository — fully functional ✅
- [x] `hacs.json` exists (cleaned: `category` + `iot_class` out, belong in manifest.json)
- [x] `custom_components/openwrt_router/` correct structure
- [x] `README.md` present
- [x] `brand/icon.png` (256×256, 16 KB) in the repo root AND in `custom_components/openwrt_router/brand/`
- [x] GitHub Releases published (v1.17.5, v1.17.6, v1.17.8, v1.17.9; v1.17.7 day only)
- [x] `hassfest` + `hacs/action` CI workflows all green
- [x] `manifest.json` with `issue_tracker` + sorted alphabetically (hassfest compliant)
- [x] GitHub Topics set: home-assistant, hacs, openwrt, custom-component, ubus, rpcd, …

### HACS Default Store — first attempt closed
- [x] PR submitted to `hacs/default` (#6421, 2026-03-20) — **2026-03-21 unmerged
      closed**; Restart see HACS_REGISTRATION.md
- [ ] PR to `home-assistant/brands` repo (necessary for default store listing)
- [ ] New submission according to current HACS process (hacs.xyz/docs/publish)

## Commit conventions

```
feat(sensor): add bandwidth RX/TX sensors
fix(api): handle token expiry with automatic retry
chore(ci): add hassfest GitHub Actions workflow
docs(readme): add DHCP enrichment to roadmap
```

## Branch strategy

```
main    → stabile Releases (getaggt)
dev     → aktive Entwicklung
feature/* → neue Features
fix/*   → Bugfixes
```
