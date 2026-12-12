[English](INSTALL.en.md) · [Deutsch](INSTALL.md)

# Installation — OpenWrt Router Integration

## Installing this bilingual fork

This fork has no separate release. Download [the fork’s main branch](https://github.com/i6-xx/ha-openwrt-router/archive/refs/heads/main.zip), extract it, and copy `custom_components/openwrt_router` into your Home Assistant configuration’s `custom_components` directory. Keep a copy of the previously installed component, then restart Home Assistant. Existing integration entries and router settings remain in place. In the panel’s Settings view, choose **Auto**, **English**, or **Deutsch**.

The HACS and release instructions below describe the upstream project. Upstream updates can replace this fork, so keep automatic updates for this component disabled while using the bilingual build.

## Requirements

**Home Assistant:** Version **2026.2.0** or newer.

**OpenWrt router** (19.07+, tested up to 25.x) with `rpcd` and `uhttpd` running:

**OpenWrt 24.10 and older:**

```sh
opkg update && opkg install rpcd rpcd-mod-rpcsys
```

**OpenWrt 25.12 and newer:**

```sh
apk update && apk add rpcd rpcd-mod-rpcsys
```

Then for both versions:

```sh
uci set rpcd.@rpcd[0].socket='/var/run/ubus/ubus.sock'
uci set rpcd.@rpcd[0].timeout=30
uci commit rpcd && service rpcd restart
```

The required rpcd ACL (`/usr/share/rpcd/acl.d/ha-openwrt-router.json`) can
Integration during setup **automatically deploy** (checkbox in the setup wizard,
no SSH required) — Details about the fallback in the [technical reference](docs/REFERENZ.en.md#acl-fallback-support).

## Installation via HACS (recommended)

The integration is not (yet) in the HACS Default Store - Installation as Custom Repository:

1. HACS → top right ⋮ → **Custom repositories**
2. Repository: `https://github.com/magicx78/ha-openwrt-router` · Type: **Integration** → Add
3. HACS → Search “OpenWrt Router” → **Download**
4. Restart Home Assistant

Updates then appear automatically in HACS as soon as a new release is tagged.

## Manual installation

1. Load current release: https://github.com/magicx78/ha-openwrt-router/releases/latest
2. Copy folder `custom_components/openwrt_router/` to `<ha-config>/custom_components/`
3. Restart Home Assistant

## Setup

**Settings → Devices & Services → Add Integration → “OpenWrt Router”**

1. Host/IP, Port, Protocol (HTTPS Self-Signed for most routers), User
   (usually `root`) and enter the password — the connection will be established before
   Save tested.
2. Check capability checklist; missing ubus authorizations on request
   set up automatically.

Multiple routers/APs: simply create additional entries of the same integration —
the Topology panel (“Network Topology” sidebar) aggregates them all automatically.

## Troubleshooting

- **Debug logging:**
  ```yaml
  logger:
    logs:
      custom_components.openwrt_router: debug
  ```
- Router side diagnostics: [ROUTER_DIAGNOSTICS.md](ROUTER_DIAGNOSTICS.md)
- SSH fallback/key: [SSH_SETUP.md](SSH_SETUP.en.md)
- Known limitations: [PROGRESS.md](PROGRESS.en.md) § Known limitations

---

*Note: The previous version of this file described the Claude code development setup —
now at [docs/CLAUDE_CODE_SETUP.md](docs/CLAUDE_CODE_SETUP.en.md).*
