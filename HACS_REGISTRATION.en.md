[English](HACS_REGISTRATION.en.md) · [Deutsch](HACS_REGISTRATION.md)

# HACS Default Store Registration

As of: 2026-07-03 · Integration version: v1.20.0

## Status: ❌ First submission closed - new start open

- **PR [hacs/default#6421](https://github.com/hacs/default/pull/6421)** (submitted
  2026-03-20 with v1.0.8) was closed unmerged on **2026-03-21**.
- The integration is therefore **not** in the HACS default store. Installation works
  continues to be unrestricted as a **Custom Repository** (see [INSTALL.md](INSTALL.en.md)).

## Requirements - current status of fulfillment

| Requirement | Status |
|---|---|
| `hacs.json` (name, homeassistant ≥ 2026.2.0, render_readme) | ✅ |
| `manifest.json` (domain, version, issue_tracker, integration_type, alphabetical) | ✅ |
| GitHub Releases (currently up to v1.19.0, v1.20.0 follows automatically) | ✅ |
| README + CHANGELOG maintained | ✅ |
| `brand/icon.png` 256×256 in repo | ✅ |
| CI: hateproof + HACS action green | ✅ |
| GitHub Topics set | ✅ |
| **PR to [home-assistant/brands](https://github.com/home-assistant/brands)** | ❌ open — requirement for default listing |

## Next steps for the restart

1. Check current submission process: https://hacs.xyz/docs/publish/integration
   (Process has changed since initial submission — reason for closure
   of #6421 before resubmitting).
2. Provide Brands PR (`custom_integrations/openwrt_router/` with icon/logo).
3. Submit again and enter the PR link here.

Tracking: see [TODO.md](TODO.en.md) § HACS / Release.
