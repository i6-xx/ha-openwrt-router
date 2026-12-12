import { getLocale, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * DiagnosticsView — Enterprise sub-tab "Netzwerkdiagnose" (Network Diagnostics).
 *
 * Sections: Übersicht (score, coverage, findings, chain per point), Verlauf
 * (windows per series), and for administrators only Manuelle Diagnose and
 * Einstellungen. Non-admins get neither the sections nor their controls.
 *
 * Data is loaded when the tab opens, after every action and on
 * "Aktualisieren"; there is no polling. Nothing is stored in the browser.
 * Off (module state "off" / 409) shows an explanation, never an empty healthy
 * page; only an administrator gets the switch. Unknown values are shown as
 * unknown, never as healthy.
 */

import { useMemo, useState } from 'react';
import configCSS from '../config/config.css?inline';
import { DiagHistory } from './DiagHistory';
import diagnosticsCSS from './diagnostics.css?inline';
import { TAB_TITLE, controlsFor, errorInfo, moduleView, type SectionId } from './diagnosticsLogic.ts';
import type { DiagApi } from './diagnosticsTypes';
import { DiagOverview } from './DiagOverview';
import { DiagRun } from './DiagRun';
import { DiagSettings } from './DiagSettings';
import { ErrorBox, Notice, Skeleton, ToneBadge, useAction, useResource } from './diagUi';

// ── Off state ────────────────────────────────────────────────────────────

function OffState({ admin, api, onEnabled }: { admin: boolean; api: DiagApi; onEnabled: () => void }) {
  useLanguage();
  const action = useAction();
  const enable = async () => {
    const ok = await action.run(async () => { await api.updateSettings({ enabled: true }); });
    if (ok) onEnabled();
  };
  return (
    <section className="cfg-section" aria-labelledby="dg-off-title">
      <div className="cfg-section__title" id="dg-off-title">{tr("m_0451d386f441")}</div>
      <p className="dg-p">
        {tr("m_01e677e2e0ac")}</p>
      {admin ? (
        <>
          <div className="dg-actions">
            <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={action.busy} onClick={() => void enable()}>
              {action.busy ? tr("m_0543950daad3") : tr("m_4643c68fcb80")}
            </button>
          </div>
          {action.error !== null && <ErrorBox error={action.error} />}
          <div className="cfg-hint">{tr("m_4a410ac92bd2")}</div>
        </>
      ) : (
        <Notice tone="info">{tr("m_1867e7a30497")}</Notice>
      )}
    </section>
  );
}

// ── Root ─────────────────────────────────────────────────────────────────

export function DiagnosticsView({ api, isAdmin }: { api: DiagApi; isAdmin: () => boolean }) {
  useLanguage();
  const controls = controlsFor(isAdmin());
  const admin = controls.run;
  const [rev, setRev] = useState(0);
  const [requested, setRequested] = useState<SectionId>('overview');
  const base = useResource(() => api.overview(), true, rev);
  const overview = base.data;
  const nowMs = useMemo(() => Date.now(), [base.data, getLocale()]);
  const refresh = () => setRev(r => r + 1);

  // a section the user may not see (e.g. admin rights ended) falls back to the overview
  const section: SectionId = controls.sections.some(s => s.id === requested) ? requested : 'overview';
  const kind = base.error !== null ? errorInfo(base.error).kind : null;
  const off = (overview !== null && overview.state === 'off') || (overview === null && kind === 'disabled');
  const module = overview ? moduleView(overview.state, overview.reasons) : null;

  const body = (() => {
    if (overview === null) {
      if (base.error === null) return <Skeleton rows={5} />;
      if (kind === 'disabled') return <OffState admin={admin} api={api} onEnabled={refresh} />;
      if (kind === 'forbidden') {
        return (
          <Notice tone="warn">
            <strong>{tr("m_a8e485552ef3")}</strong>{tr("m_7effdd85deb8")}</Notice>
        );
      }
      return <ErrorBox error={base.error} onRetry={refresh} />;
    }
    if (off) return <OffState admin={admin} api={api} onEnabled={refresh} />;
    return (
      <>
        {overview.state === 'not_ready' && module && (
          <Notice tone="warn">
            <strong>{tr("m_677f36d49dae")}</strong>{' '}
            {module.reasons.length > 0 ? module.reasons.join(' · ') : tr("m_f55f15101033")}{tr("m_f45bad849922")}</Notice>
        )}
        {overview.state === null && (
          <Notice tone="warn">{tr("m_39e5d2dbd96a")}</Notice>
        )}
        {section === 'overview' && <DiagOverview overview={overview} nowMs={nowMs} />}
        {section === 'history' && <DiagHistory api={api} rev={rev} />}
        {section === 'run' && controls.run && <DiagRun api={api} rev={rev} onDone={refresh} />}
        {section === 'settings' && controls.settings && <DiagSettings api={api} rev={rev} onChanged={refresh} />}
      </>
    );
  })();

  return (
    <div className="cfg dg">
      <style>{configCSS}</style>
      <style>{diagnosticsCSS}</style>
      <div className="cfg-header">
        <span className="view-title">{TAB_TITLE}</span>
        {module && <ToneBadge tone={module.tone}>{module.label}</ToneBadge>}
        <button type="button" className="diag-btn cfg-btn cfg-header__refresh" disabled={base.loading}
          onClick={refresh}>
          {tr("m_96bf0098166f")}</button>
      </div>
      <div className="cfg-hint">
        {tr("m_8f06c60d6f55")}</div>

      {overview !== null && base.error !== null && <ErrorBox error={base.error} onRetry={refresh} />}

      {translateMessage(overview !== null && !off && (
        <nav className="dg-nav" aria-label={tr("m_5ecfc2bd970c")}>
          {translateMessage(controls.sections.map(s => (
            <button key={s.id} type="button" className={`dg-nav__btn${section === s.id ? ' active' : ''}`}
              aria-current={section === s.id ? 'page' : undefined} onClick={() => setRequested(s.id)}>
              {translateMessage(s.title)}
            </button>
          )))}
        </nav>
      ))}

      {body}
    </div>
  );
}
