import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * DiagSettings — module on/off and the settings the backend accepts that are
 * safe to edit here: periodic measurement, its interval, and whether the HA
 * resolver counts as internal. Administrators only (DiagnosticsView renders
 * it for admins only).
 *
 * Only changed fields are sent. The target list, the scope lists and the DNS /
 * HTTP probe settings are shown read-only: they hold hosts or addresses, which
 * this panel never lets a user type in (they are changed outside the panel).
 */

import { useEffect, useState } from 'react';
import {
	INTERVAL_MAX_S, INTERVAL_MIN_S, buildSettingsUpdate, draftFromSettings, formatCount, formatWait, moduleView,
	targetReasonText,
} from './diagnosticsLogic.ts';
import type { DiagApi, SettingsDraft, SettingsView } from './diagnosticsTypes';
import { ErrorBox, Fact, Notice, SectionBox, Skeleton, ToneBadge, Unknown, useAction, useResource } from './diagUi';

export function DiagSettings({ api, rev, onChanged }: { api: DiagApi; rev: number; onChanged: () => void }) {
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

  const s = view.settings;
  const built = buildSettingsUpdate(s, draft);
  const dirty = Object.keys(built.update).length > 0;
  const module = moduleView(view.state, view.reasons);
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

  return (
    <div className="cfg-stack">
      {res.error !== null && <ErrorBox error={res.error} onRetry={res.reload} />}
      <form className="cfg-stack" onSubmit={e => { e.preventDefault(); void save(); }}>
        <SectionBox title={tr("m_e5ca67c53d16")}>
          <label className="diag-check cfg-confirm">
            <input type="checkbox" checked={draft.enabled} disabled={action.busy}
              onChange={e => patch({ enabled: e.target.checked })} />
            <span>
              {tr("m_040c46de0873")}</span>
          </label>
          <Fact name="Zustand"><ToneBadge tone={module.tone}>{module.label}</ToneBadge>{module.reasons.length > 0 ? ` ${module.reasons.join(' · ')}` : ''}</Fact>
        </SectionBox>

        <SectionBox title={tr("m_f0171e16d7d3")}>
          <label className="diag-check cfg-confirm">
            <input type="checkbox" checked={draft.periodic} disabled={action.busy}
              onChange={e => patch({ periodic: e.target.checked })} />
            <span>{tr("m_098eb6ecc555")}</span>
          </label>
          <label className="dg-field">
            <span>{tr("m_4c8f46d4baab")}{INTERVAL_MIN_S}{tr("m_cffcbd9e175f")}{INTERVAL_MAX_S})</span>
            <input type="text" inputMode="numeric" autoComplete="off" value={draft.intervalS}
              disabled={action.busy || !draft.periodic} onChange={e => patch({ intervalS: e.target.value })} />
          </label>
          <label className="diag-check cfg-confirm">
            <input type="checkbox" checked={draft.haResolverInternal} disabled={action.busy}
              onChange={e => patch({ haResolverInternal: e.target.checked })} />
            <span>{tr("m_c1e0a4fd5ae8")}</span>
          </label>
          {view.load && (
            <div className="cfg-hint">
              {tr("m_d7e6ea5d1c3e")}{view.load.roundsPerDay === null ? <Unknown /> : `etwa ${formatCount(view.load.roundsPerDay)} Runden`}
{tr("m_23cc156deffb")}{view.load.packetsPerDay === null ? <Unknown /> : `etwa ${formatCount(view.load.packetsPerDay)} Pakete`}{tr("m_d12194955545")}{view.load.runLimitMax !== null && view.load.runLimitWindowS !== null
                && tr("m_3e1e7cd60b95", { p0: view.load.runLimitMax, p1: formatWait(view.load.runLimitWindowS) })}
            </div>
          )}
        </SectionBox>

        <div className="dg-actions">
          <button type="submit" className="diag-btn diag-btn--primary cfg-btn" disabled={action.busy || !dirty}>
            {action.busy ? 'Speichert…' : tr("m_f6b2ff39f540")}
          </button>
          {saved && !dirty && <span className="dg-muted" role="status">{tr("m_7f0867944b56")}</span>}
        </div>
        {formError !== null && <Notice tone="warn">{formError}</Notice>}
        {action.error !== null && <ErrorBox error={action.error} />}
      </form>

      <SectionBox title={tr("m_bc1572108618")}
        hint={tr("m_b0564a1741c9")}>
        <Fact name="Messziele">{s.targets.length === 0 ? <Unknown text="keine eingerichtet" /> : s.targets.length}</Fact>
        {view.targets.length > 0 && (
          <ul className="dg-rows">
            {view.targets.map(t => (
              <li key={t.id} className="dg-row">
                <span className="dg-row__title">{t.id}</span>
                <span className="dg-muted">{[t.kind, t.scope].filter(Boolean).join(' · ')}</span>
                <ToneBadge tone={t.usable ? 'ok' : 'muted'}>{t.usable ? 'nutzbar' : targetReasonText(t.reason)}</ToneBadge>
              </li>
            ))}
          </ul>
        )}
        <Fact name="Interne Netze">{formatCount(s.internalNetworkCount)}</Fact>
        <Fact name="Lokale Domains">{formatCount(s.localDomainCount)}</Fact>
        <Fact name="DNS-Testname">{s.dnsQueryName ?? <Unknown text="nicht gesetzt" />}</Fact>
        <Fact name="HTTP-Pfad">{s.httpPath ?? <Unknown />}</Fact>
      </SectionBox>
    </div>
  );
}
