import { localized, t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecuritySettings — on/off, log path, syslog port (administrators edit;
 * everyone else sees the values read-only).
 *
 * Only changed fields are sent. The collector is shown but cannot be chosen
 * ("noch nicht verfügbar"). Thresholds and subnet zones are not edited here.
 */

import { useEffect, useState } from 'react';
import {
	LOG_PATH_LABEL,
	PORT_MAX,
	PORT_MIN,
	buildSettingsUpdate,
	draftFromSettings,
	reasonText,
	type SettingsDraft
} from './securityLogic.ts';
import type { SecurityApi, SettingsView } from './securityTypes';
import { ErrorBox, Fact, Notice, SectionBox, Skeleton, ToneBadge, Unknown, useAction, useResource } from './securityUi';

const PATHS: Array<{ id: string; label: string; help: string; available: boolean }> = localized([
  { id: 'off', label: LOG_PATH_LABEL.off, help: 'Firewall- und DNS-Erkennungen bleiben dann nicht verfügbar.', available: true },
  {
    id: 'syslog', label: LOG_PATH_LABEL.syslog,
    help: 'Home Assistant nimmt Syslog-Zeilen der Router entgegen. Die Router werden dabei nicht verändert; die Weiterleitung auf den Routern richten Sie selbst ein.',
    available: true,
  },
  { id: 'collector', label: LOG_PATH_LABEL.collector, help: 'Ein separater Log-Sammler.', available: false },
]);

export function SecuritySettings({ api, rev, onChanged }: { api: SecurityApi; rev: number; onChanged: () => void }) {
  useLanguage();
  const res = useResource<SettingsView>(() => api.settings(), true, rev);
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const action = useAction();
  const view = res.data;

  useEffect(() => {
    if (view) setDraft(draftFromSettings(view.settings));
  }, [view]);

  if (view === null || draft === null) {
    return res.error !== null ? <ErrorBox error={res.error} onRetry={res.reload} /> : <Skeleton rows={4} />;
  }

  const canEdit = view.canEdit;
  const built = buildSettingsUpdate(view.settings, draft);
  const dirty = Object.keys(built.update).length > 0;
  const patch = (p: Partial<SettingsDraft>) => { setDraft({ ...draft, ...p }); setSaved(false); setFormError(null); action.clear(); };

  const save = async () => {
    if (built.error) { setFormError(built.error); return; }
    if (!dirty) return;
    const ok = await action.run(async () => { await api.updateSettings(built.update); });
    if (ok) {
      setSaved(true);
      res.reload();
      onChanged();
    }
  };

  const receiver = view.receiver;

  return (
    <div className="cfg-stack">
      {!canEdit && <Notice tone="info">{tr("m_ebe7e5beb0ca")}</Notice>}
      {res.error !== null && <ErrorBox error={res.error} onRetry={res.reload} />}

      <form className="cfg-stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <SectionBox title={tr("m_10d6e2392b1c")}>
          <label className="diag-check cfg-confirm">
            <input
              type="checkbox"
              checked={draft.enabled}
              disabled={!canEdit || action.busy}
              onChange={e => patch({ enabled: e.target.checked })}
            />
            <span>
              {tr("m_ffbf90c04966")}</span>
          </label>
          {draft.enabled && !view.active && view.settings.enabled && (
            <Notice tone="warn">{tr("m_f064e1c4dce5")}</Notice>
          )}
        </SectionBox>

        <SectionBox title="Log-Pfad">
          <fieldset className="sec-fieldset" disabled={!canEdit || action.busy}>
            <legend className="sr-only">{tr("m_9a6b581a0b6e")}</legend>
            {PATHS.map(p => (
              <label key={p.id} className={`diag-check cfg-radio sec-radio${p.available ? '' : ' sec-radio--off'}`}>
                <input
                  type="radio"
                  name="sec-log-path"
                  value={p.id}
                  checked={draft.logPath === p.id}
                  disabled={!p.available}
                  onChange={() => patch({ logPath: p.id })}
                />
                <span>
                  <span className="sec-radio__title">{p.label}</span>
                  {!p.available && <> <ToneBadge tone="muted">{tr("m_097f93ba5f6b")}</ToneBadge></>}
                  <span className="cfg-hint sec-radio__help">{p.help}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {view.settings.logPath === 'collector' && (
            <Notice tone="warn">{tr("m_08586f12799c")}</Notice>
          )}
          {draft.logPath === 'syslog' && (
            <label className="sec-field">
              <span>{tr("m_db2efbc1d694")}{PORT_MIN}{tr("m_cffcbd9e175f")}{PORT_MAX})</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={draft.syslogPort}
                disabled={!canEdit || action.busy}
                onChange={e => patch({ syslogPort: e.target.value })}
              />
            </label>
          )}
          {view.settings.logPath === 'syslog' && (
            <Fact name="Empfänger">
              {receiver === null || receiver.listening === null
                ? <Unknown />
                : receiver.listening
                  ? tr("m_73e9aee88ed3", { p0: receiver.port ?? '?' })
                  : tr("m_5d40b936b7d0", { p0: receiver.reason ? `: ${reasonText([receiver.reason])}` : '' })}
            </Fact>
          )}
        </SectionBox>

        <SectionBox title={tr("m_d20696aefe11")}>
          <Fact name="Eigene Schwellwerte">{view.settings.thresholdCount === 0 ? tr("m_52fa40a9bb17") : view.settings.thresholdCount}</Fact>
          <Fact name="Subnetz-Zuordnungen">{view.subnetZoneCount === null ? <Unknown /> : view.subnetZoneCount}</Fact>
          <div className="cfg-hint">{tr("m_aa5826ea8595")}</div>
        </SectionBox>

        {formError && <div className="cfg-notice cfg-notice--error" role="alert">{formError}</div>}
        {action.error !== null && <ErrorBox error={action.error} />}
        {saved && !dirty && <Notice tone="ok">{tr("m_7f0867944b56")}</Notice>}
        {canEdit && (
          <div className="sec-actions">
            <button type="submit" className="diag-btn diag-btn--primary cfg-btn" disabled={!dirty || action.busy}>
              {action.busy ? 'Speichert…' : tr("m_f6b2ff39f540")}
            </button>
            <button type="button" className="diag-btn cfg-btn" disabled={!dirty || action.busy}
              onClick={() => { setDraft(draftFromSettings(view.settings)); setFormError(null); action.clear(); }}>
              {tr("m_1ba0463c46e6")}</button>
          </div>
        )}
      </form>
    </div>
  );
}
