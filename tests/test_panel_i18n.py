"""Setup text respects the flow language without changing commands or data."""

from types import SimpleNamespace

from custom_components.openwrt_router.panel_i18n import flow_text


def flow(language="en", context=None):
    return SimpleNamespace(
        context=context or {},
        hass=SimpleNamespace(config=SimpleNamespace(language=language)),
    )


def test_flow_language_overrides_instance_language():
    assert flow_text(flow("en", {"language": "de-CH"}), "setup.permissions_ok") == (
        "✅ Alle Berechtigungen vorhanden — optimale Konfiguration."
    )
    assert flow_text(flow("de", {"language": "en"}), "setup.permissions_ok") == (
        "✅ All permissions available — optimal configuration."
    )


def test_unknown_languages_fall_back_to_english():
    assert "All permissions" in flow_text(flow("fr"), "setup.permissions_ok")


def test_shell_commands_and_interpolated_data_are_preserved():
    acl = '{"read": {"ubus": {"system": ["info"]}}}'
    for language in ("de", "en"):
        text = flow_text(
            flow(language),
            "setup.install_hint",
            {"ACL_FILE_PATH": "/usr/share/rpcd/acl.d/example.json", "acl_json": acl},
        )
        assert acl in text
        assert "cat > /usr/share/rpcd/acl.d/example.json <<'EOF'" in text
        assert "uci commit dropbear && /etc/init.d/dropbear restart" in text
        assert "/etc/init.d/rpcd restart" in text


def test_unknown_values_are_never_translated_or_interpolated():
    name = "router_123.{host}.example"
    assert flow_text(flow(), name, {"host": "changed"}) == name
