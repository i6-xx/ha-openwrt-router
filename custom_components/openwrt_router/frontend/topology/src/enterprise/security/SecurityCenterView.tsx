import { getLocale, localized, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecurityCenterView — Enterprise sub-tab "Security Center".
 *
 * Observes only: no blocking, no scans. Sections: Übersicht, Zeitleiste,
 * Geräte, Erkennungen, Einstellungen; one finding opens as a detail view.
 *
 * Data is loaded when the tab opens, after every action and on
 * "Aktualisieren"; there is no polling. Nothing is stored in the browser.
 * Off (409 / enabled = false) shows an explanation; only an administrator
 * gets the switch. Unknown values are shown as unknown, never as healthy.
 */

import { useEffect, useMemo, useState } from 'react';
import configCSS from '../config/config.css?inline';
import { clearEnterpriseEntry, peekEnterpriseEntry, type EnterpriseEntry } from '../registry';
import securityCSS from './security.css?inline';
import { SecurityDetections } from './SecurityDetections';
import { SecurityDevices } from './SecurityDevices';
import { SecurityIncident } from './SecurityIncident';
import { DEFAULT_FILTERS, errorInfo, notReadyText, routerIds, type TimelineFilters } from './securityLogic.ts';
import { SecurityOverview } from './SecurityOverview';
import { SecuritySettings } from './SecuritySettings';
import { SecurityTimeline } from './SecurityTimeline';
import type { SecurityApi } from './securityTypes';
import { ErrorBox, Notice, Skeleton, useAction, useResource } from './securityUi';

type Section = 'overview' | 'timeline' | 'devices' | 'detections' | 'settings';

const SECTIONS: Array<{ id: Section; title: string }> = localized([
  { id: 'overview', title: 'Übersicht' },
  { id: 'timeline', title: 'Zeitleiste' },
  { id: 'devices', title: 'Geräte' },
  { id: 'detections', title: 'Erkennungen' },
  { id: 'settings', title: 'Einstellungen' },
]);

// ── Off state ────────────────────────────────────────────────────────────

function OffState({ admin, api, onEnabled }: { admin: boolean; api: SecurityApi; onEnabled: () => void }) {
  useLanguage();
  const action = useAction();
  const enable = async () => {
    const ok = await action.run(async () => { await api.updateSettings({ enabled: true }); });
    if (ok) onEnabled();
  };
  return (
    <section className="cfg-section sec-off" aria-labelledby="sec-off-title">
      <div className="cfg-section__title" id="sec-off-title">{tr("m_e808ce83dcd6")}</div>
      <p>
        {tr("m_be5bd9c3756c")}</p>
      <p>
        {tr("m_8edddbf9740f")}</p>
      {admin ? (
        <>
          <div className="sec-actions">
            <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={action.busy} onClick={() => void enable()}>
              {action.busy ? tr("m_0543950daad3") : tr("m_2a0c9be64778")}
            </button>
          </div>
          {action.error !== null && <ErrorBox error={action.error} />}
          <div className="cfg-hint">{tr("m_89a5cb97756f")}</div>
        </>
      ) : (
        <Notice tone="info">{tr("m_37f5aad492b8")}</Notice>
      )}
    </section>
  );
}

// ── Root ─────────────────────────────────────────────────────────────────

/** The incident an entry from another tab names (1.52.0), else null. */
export function entryIncident(entry: EnterpriseEntry | null): string | null {
  return entry && entry.objectType === 'incident' && entry.objectId ? entry.objectId : null;
}

export function SecurityCenterView({ api, isAdmin }: { api: SecurityApi; isAdmin: () => boolean }) {
  useLanguage();
  const admin = isAdmin();
  const [rev, setRev] = useState(0);
  const [section, setSection] = useState<Section>('overview');
  // an entry from another tab (the Time Machine) may name an incident; without one: as always
  const [incidentId, setIncidentId] = useState<string | null>(() => entryIncident(peekEnterpriseEntry('security')));
  useEffect(() => clearEnterpriseEntry('security'), []);
  const [filters, setFilters] = useState<TimelineFilters>(DEFAULT_FILTERS);
  const base = useResource(() => api.overview(), true, rev);
  const overview = base.data;
  const now = useMemo(() => Date.now(), [base.data, getLocale()]);
  const refresh = () => setRev(r => r + 1);

  const kind = base.error !== null ? errorInfo(base.error).kind : null;
  const off = (overview !== null && !overview.enabled) || (overview === null && kind === 'disabled');
  const routers = overview ? routerIds(overview, null) : [];

  const body = (() => {
    if (overview === null) {
      if (base.error === null) return <Skeleton rows={5} />;
      if (kind === 'disabled') return <OffState admin={admin} api={api} onEnabled={refresh} />;
      if (kind === 'forbidden') {
        return (
          <Notice tone="warn">
            <strong>{tr("m_a8e485552ef3")}</strong>{tr("m_21122bab77b1")}</Notice>
        );
      }
      return <ErrorBox error={base.error} onRetry={refresh} />;
    }
    if (off) return <OffState admin={admin} api={api} onEnabled={refresh} />;
    if (incidentId !== null) {
      return (
        <SecurityIncident key={`${incidentId}-${rev}`} api={api} id={incidentId} isAdmin={admin} now={now}
          onBack={() => setIncidentId(null)} onChanged={refresh} />
      );
    }
    return (
      <>
        {!overview.active && (
          <Notice tone="warn">
            {tr("m_7ce4ac6b8c4d")}</Notice>
        )}
        {overview.active && !overview.ready && (
          <Notice tone="warn">
            <strong>{tr("m_677f36d49dae")}</strong> {notReadyText(overview.notReadyReason)}
          </Notice>
        )}
        {section === 'overview' && <SecurityOverview overview={overview} now={now} onOpenIncident={setIncidentId} />}
        {section === 'timeline' && (
          <SecurityTimeline api={api} base={overview} filters={filters} onFilters={setFilters} routers={routers}
            now={now} rev={rev} onOpenIncident={setIncidentId} />
        )}
        {section === 'devices' && (
          <SecurityDevices api={api} overview={overview} isAdmin={admin} now={now} onChanged={refresh}
            onShowEvents={client => { setFilters({ ...DEFAULT_FILTERS, client }); setSection('timeline'); }} />
        )}
        {section === 'detections' && <SecurityDetections api={api} now={now} rev={rev} />}
        {section === 'settings' && <SecuritySettings api={api} rev={rev} onChanged={refresh} />}
      </>
    );
  })();

  return (
    <div className="cfg sec">
      <style>{configCSS}</style>
      <style>{securityCSS}</style>
      <div className="cfg-header">
        <span className="view-title">{tr("m_10d6e2392b1c")}</span>
        <button type="button" className="diag-btn cfg-btn cfg-header__refresh" disabled={base.loading}
          onClick={refresh}>
          {tr("m_96bf0098166f")}</button>
      </div>
      <div className="cfg-hint">
        {tr("m_becfa2a25034")}</div>

      {overview !== null && base.error !== null && <ErrorBox error={base.error} onRetry={refresh} />}

      {translateMessage(overview !== null && !off && incidentId === null && (
        <nav className="sec-nav" aria-label={tr("m_ebeada8040f3")}>
          {translateMessage(SECTIONS.map(s => (
            <button
              key={s.id}
              type="button"
              className={`sec-nav__btn${section === s.id ? ' active' : ''}`}
              aria-current={section === s.id ? 'page' : undefined}
              onClick={() => setSection(s.id)}
            >
              {translateMessage(s.title)}
            </button>
          )))}
        </nav>
      ))}

      {body}
    </div>
  );
}
