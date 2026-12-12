import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * SettingsView — Integration info, links to HA config, and about section.
 */

import { getPreference, setLanguagePreference, type LanguagePreference } from '../i18n/index.ts';

export function SettingsView() {
  useLanguage();
  return (
    <div className="topo-view">
      <div className="view-header">
        <span className="view-title">{tr("m_f5750a5d7231")}</span>
      </div>

      <div className="settings-card">
        <label className="settings-card__heading" htmlFor="openwrt-panel-language">{tr('settings.language')}</label>
        <select id="openwrt-panel-language" value={getPreference()}
          onChange={event => setLanguagePreference(event.target.value as LanguagePreference)}>
          <option value="auto">{tr('settings.language_auto')}</option>
          <option value="en">{tr("m_ba118bf7fc9c")}</option>
          <option value="de">{tr("m_801cfe0fa118")}</option>
        </select>
        <p className="settings-info">{tr('settings.language_help')}</p>
      </div>

      {/* Integration */}
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_9a42d40a3f31")}</div>
        <a
          className="settings-link"
          href="/config/integrations"
          title={tr("m_6ed1a041a7d9")}
        >
          {tr("m_ceb1c21534a9")}</a>
        <a
          className="settings-link"
          href="/config/entities?domain=sensor&search=openwrt"
          title={tr("m_cd6cbe5af740")}
        >
          {tr("m_a0964d207101")}</a>
        <a
          className="settings-link"
          href="/config/devices"
          title={tr("m_a550efbc08d0")}
        >
          {tr("m_0b31ff5ccc51")}</a>
      </div>

      {/* Data */}
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_07b88cac4e53")}</div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_d9a737d75ffb")}</span>
          <span className="settings-row__value">{tr("m_1422c6b064e0")}</span>
        </div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_d8bebd68cacd")}</span>
          <span className="settings-row__value settings-row__value--mono">{tr("m_12349a944320")}</span>
        </div>
        <div className="settings-info">
          {tr("m_722683a35233")}</div>
      </div>

      {/* About */}
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_32b332a3e90d")}</div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_9a42d40a3f31")}</span>
          <span className="settings-row__value">{tr("m_63dcdd635745")}</span>
        </div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_79fa33618d8e")}</span>
          <span className="settings-row__value settings-row__value--mono">{tr("m_017119bfd4f5")}</span>
        </div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_f911e414cf6b")}</span>
          <span className="settings-row__value">
            <a
              className="settings-link settings-link--inline"
              href="https://github.com/magicx78/ha-openwrt-router"
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr("m_333d4a1ea24f")}</a>
          </span>
        </div>
        <div className="settings-row">
          <span className="settings-row__label">{tr("m_07b091a3fdc4")}</span>
          <span className="settings-row__value settings-row__value--mono">{tr("m_fa8b919c909d")}</span>
        </div>
      </div>
    </div>
  );
}
