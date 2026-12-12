[English](localization.en.md) · [Deutsch](localization.md)

# Panel languages

The panel supports English and German. Open **Settings → Language** to choose **Auto**, **English**, or **Deutsch**. Auto follows your Home Assistant profile language. Other languages use English. In standalone development, Auto follows the browser language.

The choice is stored in this browser and applies immediately. Switching languages keeps the active panel and its state. This does not change your Home Assistant profile language; other browsers keep their own choice. Home Assistant’s own setup and options screens use its normal translation system.

## Maintaining translations

Panel catalogs live in `custom_components/openwrt_router/frontend/locales/en.json` and `de.json`. Keep their keys and named placeholders identical. Add descriptive keys for new messages and use `t(key, parameters)` from the panel’s `i18n/index.ts`. Use `useLanguage()` in React components so memoized views update as well. Module-level label tables use `localized(...)` to resolve labels at access time.

Use complete messages with named placeholders rather than assembling sentences. Use the shared plural and locale helpers for counts, dates, numbers and durations. Render translated values as text, never as HTML. Keep device names, addresses, IDs, stored state codes, CSS classes and URLs outside translation calls.

`translateMessage` handles integration-owned backend prose, including recognized older messages. Unknown text passes through. Only apply it to integration-owned message fields; user names and notes must remain unchanged. Setup prose uses `panel_i18n.flow_text`, with the flow language taking precedence over the instance language. Shell commands and interpolated router data remain verbatim.

Run the frontend suite on Node 24 or newer, then `npm run build`. Commit the regenerated `frontend/dist/topology-bundle.js` with the source changes. Catalog parity and placeholder tests are included in `npm test`; setup-language tests are in `tests/test_panel_i18n.py`.

English documentation uses `.en.md` siblings alongside the original German files. `README.md` is the English entry point and `README.de.md` contains German. Keep reciprocal language links and translated section anchors current. Repository-owned graphics with text use paired assets such as `readme-banner.en.svg`.
