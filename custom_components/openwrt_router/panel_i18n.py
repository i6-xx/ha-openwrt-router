"""Localize integration-owned setup prose without touching router data."""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

_LOCALES = Path(__file__).parent / "frontend" / "locales"
_PARAMETER = re.compile(r"\{([A-Za-z_]\w*)\}")
# HA imports config-flow modules through its import executor. Load the assets
# here so synchronous form builders never read files on the event loop.
_CATALOGS = {
    language: json.loads((_LOCALES / f"{language}.json").read_text(encoding="utf-8"))
    for language in ("de", "en")
}


def _catalog(language: str) -> dict[str, str]:
    return _CATALOGS[language]


@lru_cache(maxsize=1)
def _source_keys() -> dict[str, str]:
    return {value: key for key, value in _catalog("de").items()}


def flow_text(flow: Any, key: str, parameters: dict[str, str] | None = None) -> str:
    """Use the flow language, falling back to the instance language.

    Only explicitly marked integration prose passes through this function.
    Interpolation leaves router names, addresses and shell commands verbatim.
    """
    context = getattr(flow, "context", {}) or {}
    language = context.get("language")
    if not isinstance(language, str) or not language:
        config = getattr(getattr(flow, "hass", None), "config", None)
        language = getattr(config, "language", "en")
    locale = "de" if str(language).lower().split("-")[0] == "de" else "en"
    source_key = key if key in _catalog("de") else _source_keys().get(key)
    if source_key is None:
        return key
    template = _catalog(locale).get(source_key, _catalog("en").get(source_key, key))
    values = parameters or {}
    return _PARAMETER.sub(lambda match: values.get(match[1], match[0]), template)
