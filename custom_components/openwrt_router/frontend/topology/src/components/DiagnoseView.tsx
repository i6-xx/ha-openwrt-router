import { getLocale, localized, t as tr, translateMessage } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * DiagnoseView — network intelligence tab (P7).
 *
 * Overview, incidents (roots with expandable follow-up incidents), timeline
 * with filters, WLAN, client stability, infrastructure, incident detail and
 * settings. All data comes from /api/openwrt_topology/intelligence/* (engine
 * memory, no router calls). Refresh: whenever the panel's snapshot refreshes
 * (`refreshKey`, every 30 s; the stability tab at most every 60 s) — no own
 * timer.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { IntelApi } from '../api';
import type {
	IncidentCounts,
	IntelEvent,
	IntelIncident,
	IntelIncidentDetail,
	IntelSummary,
	Severity,
} from '../types';
import {
	AREA_LABEL,
	CATEGORY_LABEL,
	CAUSE_LEVEL_LABEL,
	SCOPE_LABEL,
	SEVERITY_LABEL,
	STATUS_LABEL,
	causeLabel,
	errorMessage,
	formatDuration,
	formatTs,
	isWifiIncident,
	kindLabel,
	logLabel,
	recommendation,
	typeLabel,
} from '../utils/intel';
import { IntelSettingsView } from './IntelSettingsView';
import { StabilityView } from './StabilityView';

type SubTab = 'overview' | 'incidents' | 'timeline' | 'wifi' | 'stability' | 'infra' | 'settings';

const SUB_TABS: Array<{ id: SubTab; label: string }> = localized([
  { id: 'overview', label: 'Übersicht' },
  { id: 'incidents', label: 'Incidents' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'wifi', label: 'WLAN' },
  { id: 'stability', label: 'Stabilität' },
  { id: 'infra', label: 'Infrastruktur' },
  { id: 'settings', label: 'Einstellungen' },
]);

const PERIODS: Array<{ id: string; label: string; seconds: number | null }> = localized([
  { id: '1h', label: '1 Stunde', seconds: 3600 },
  { id: '24h', label: '24 Stunden', seconds: 86400 },
  { id: '7d', label: '7 Tage', seconds: 7 * 86400 },
  { id: '30d', label: '30 Tage', seconds: 30 * 86400 },
  { id: 'all', label: 'Alles', seconds: null },
]);

const PAGE = 100;

interface Props {
  api?: IntelApi;
  /** Changes on every snapshot refresh; triggers a reload of the open view. */
  refreshKey: string;
  /** Router (config entry id) preselected from a warning symbol, or null. */
  routerFilter: string | null;
  onRouterFilterChange: (router: string | null) => void;
  onBack: () => void;
}

function SeverityDot({ severity }: { severity: Severity }) {
  useLanguage();
  return <span className={`diag-dot diag-dot--${severity}`} title={SEVERITY_LABEL[severity]} />;
}

function CountPills({ counts }: { counts: IncidentCounts }) {
  useLanguage();
  return (
    <span className="diag-pills">
      {(['critical', 'warning', 'info'] as const).map(s => (
        <span key={s} className={`diag-pill diag-pill--${s}${counts[s] ? '' : ' diag-pill--zero'}`}>
          {counts[s]} {SEVERITY_LABEL[s]}
        </span>
      ))}
    </span>
  );
}

/** "bestätigt" or "Hypothese · 60 % (möglich)" — cause status, confidence, level. */
export function CauseBadge({ inc }: { inc: IntelIncident }) {
  useLanguage();
  const pct = `${Math.round(inc.confidence * 100)} %`;
  if (inc.cause_status === 'confirmed') {
    return <span className="diag-cause diag-cause--confirmed" title={`Konfidenz ${pct}`}>{tr("m_26bfc33c9084")}</span>;
  }
  if (inc.cause_status === 'hypothesis') {
    return (
      <span className={`diag-cause diag-cause--${inc.cause_level}`} title={tr("m_27488916d16c")}>
        {tr("m_f8e44dcbc8a6")}{pct} ({CAUSE_LEVEL_LABEL[inc.cause_level]})
      </span>
    );
  }
  return <span className="diag-cause diag-cause--unknown">{CAUSE_LEVEL_LABEL.unknown}</span>;
}

function ScoreValue({ score }: { score: number | null }) {
  useLanguage();
  if (score == null) return <span className="diag-score diag-score--unknown" title={tr("m_7dbead35418c")}>–</span>;
  const cls = score >= 80 ? 'good' : score >= 50 ? 'fair' : 'poor';
  return <span className={`diag-score diag-score--${cls}`}>{score}</span>;
}

// ── Incident list with expandable follow-ups ─────────────────────────────

function IncidentRow({
  inc,
  childCount,
  expanded,
  onToggle,
  onOpen,
  nested,
}: {
  inc: IntelIncident;
  childCount: number;
  expanded: boolean;
  onToggle?: () => void;
  onOpen: () => void;
  nested?: boolean;
}) {
  useLanguage();
  return (
    <div className={`diag-inc diag-inc--${inc.severity} diag-inc--st-${inc.status}${nested ? ' diag-inc--nested' : ''}`}>
      <button type="button" className="diag-inc__main" onClick={onOpen}>
        <SeverityDot severity={inc.severity} />
        <span className="diag-inc__text">
          <span className="diag-inc__title">{typeLabel(inc.type)}</span>
          <span className="diag-inc__sub">
            {inc.router_names.join(', ') || SCOPE_LABEL[inc.scope] || inc.scope}
            {inc.scope === 'client' || inc.scope === 'port' || inc.scope === 'radio'
              ? ` · ${SCOPE_LABEL[inc.scope]} ${inc.scope_key.split(':').pop()}`
              : ''}
            {' · '}
            {formatDuration(inc.duration_s)}
            {inc.occurrences > 1 ? ` · ${inc.occurrences}×` : ''}
          </span>
          <span className="diag-inc__cause">
            {tr("m_ec9c8b407993")}{causeLabel(inc.cause)} <CauseBadge inc={inc} />
          </span>
        </span>
        <span className={`diag-status diag-status--${inc.status}`}>{STATUS_LABEL[inc.status]}</span>
      </button>
      {childCount > 0 && onToggle && (
        <button type="button" className="diag-inc__children" onClick={onToggle} aria-expanded={expanded}>
          {expanded ? '▾' : '▸'} {childCount}{tr("m_553147910885")}{childCount === 1 ? '' : 'e'}
        </button>
      )}
    </div>
  );
}

function IncidentTree({
  incidents,
  onOpen,
  empty,
}: {
  incidents: IntelIncident[];
  onOpen: (id: string) => void;
  empty: string;
}) {
  useLanguage();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { roots, children } = useMemo(() => {
    const ids = new Set(incidents.map(i => i.id));
    const kids = new Map<string, IntelIncident[]>();
    const top: IntelIncident[] = [];
    for (const inc of incidents) {
      // indented only while it is a silent child; a child that counts on
      // its own again (E8/E12) is a root of the list, parent_id is history
      if (inc.child && inc.parent_id && ids.has(inc.parent_id)) {
        const list = kids.get(inc.parent_id) ?? [];
        list.push(inc);
        kids.set(inc.parent_id, list);
      } else {
        top.push(inc);
      }
    }
    return { roots: top, children: kids };
  }, [incidents]);

  if (roots.length === 0) return <div className="view-empty">{empty}</div>;
  const toggle = (id: string) =>
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  return (
    <div className="diag-list">
      {roots.map(inc => {
        const kids = children.get(inc.id) ?? [];
        const open = expanded.has(inc.id);
        return (
          <React.Fragment key={inc.id}>
            <IncidentRow
              inc={inc}
              childCount={kids.length}
              expanded={open}
              onToggle={() => toggle(inc.id)}
              onOpen={() => onOpen(inc.id)}
            />
            {open && kids.map(kid => (
              <IncidentRow key={kid.id} inc={kid} childCount={0} expanded={false} onOpen={() => onOpen(kid.id)} nested />
            ))}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ── Event rows ────────────────────────────────────────────────────────────

function EventRow({ ev, onOpenIncident }: { ev: IntelEvent; onOpenIncident?: (id: string) => void }) {
  useLanguage();
  const mac = typeof ev.subject?.mac === 'string' ? (ev.subject.mac as string) : null;
  const port = typeof ev.subject?.port === 'string' ? (ev.subject.port as string) : null;
  return (
    <div className={`diag-ev diag-ev--${ev.severity}`}>
      <span className="diag-ev__time">{formatTs(ev.ts)}</span>
      <SeverityDot severity={ev.severity} />
      <span className="diag-ev__body">
        <span className="diag-ev__kind">
          {CATEGORY_LABEL[ev.category] ?? ev.category} · {kindLabel(ev.kind)}
          {ev.count > 1 ? ` ×${ev.count}` : ''}
        </span>
        <span className="diag-ev__sub">
          {ev.router_name}
          {mac ? ` · ${mac}` : ''}
          {port ? ` · ${port}` : ''}
          {ev.origin === 'inferred' ? ' · abgeleitet' : ''}
          {ev.maintenance ? ' · Wartung' : ''}
          {ev.role === 'follow_up' ? ' · Folge' : ev.role === 'evidence' ? ' · Beleg' : ''}
        </span>
      </span>
      {ev.parent_id && onOpenIncident && (
        <button type="button" className="diag-link" onClick={() => onOpenIncident(ev.parent_id!)}>
          {tr("m_36a606d48865")}</button>
      )}
    </div>
  );
}

// ── Incident detail ───────────────────────────────────────────────────────

function IncidentDetailView({
  api,
  id,
  refreshKey,
  onOpen,
  onClose,
  onChanged,
}: {
  api: IntelApi;
  id: string;
  refreshKey: string;
  onOpen: (id: string) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  useLanguage();
  const [detail, setDetail] = useState<IntelIncidentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.incident(id).then(
      d => { if (alive) { setDetail(d); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
  }, [api, id, refreshKey]);

  const act = async (status: 'acknowledged' | 'ignored' | 'active', days?: number) => {
    setBusy(true);
    try {
      setDetail(await api.setIncidentStatus(id, status, days));
      setError(null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const inc = detail?.incident;
  const rec = inc ? recommendation(inc.type, inc.recommendation_key) : undefined;
  const admin = api.isAdmin();
  return (
    <div className="diag-detail">
      <div className="diag-detail__bar">
        <button type="button" className="diag-btn" onClick={onClose}>{tr("m_10eefef364ea")}</button>
        {inc && <span className={`diag-status diag-status--${inc.status}`}>{STATUS_LABEL[inc.status]}</span>}
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {!inc && !error && <div className="view-empty">{tr("m_76ed7d813566")}</div>}
      {inc && (
        <>
          <div className="diag-detail__head">
            <SeverityDot severity={inc.severity} />
            <span className="diag-detail__title">{typeLabel(inc.type)}</span>
            <span className={`diag-pill diag-pill--${inc.severity}`}>{SEVERITY_LABEL[inc.severity]}</span>
          </div>

          <div className="diag-facts">
            <Fact label={tr("m_4c3c364a4c79")} value={`${SCOPE_LABEL[inc.scope] ?? inc.scope} ${inc.scope === 'router' || inc.scope === 'fleet' ? '' : inc.scope_key.split(':').pop()}`} />
            <Fact label={tr("m_065d8e6c0bf7")} value={inc.router_names.join(', ') || '–'} />
            <Fact label={tr("m_b00312aa1d91")} value={formatTs(inc.reopened_at ?? inc.first_seen)} />
            <Fact label={tr("m_9d4655937cc7")} value={formatTs(inc.last_seen)} />
            <Fact label={tr("m_668cbe316167")} value={formatDuration(inc.duration_s)} />
            {inc.resolved_at != null && <Fact label={tr("m_d37fb0e2a05b")} value={formatTs(inc.resolved_at)} />}
            {inc.ignore_until != null && <Fact label={tr("m_98486e85c51b")} value={formatTs(inc.ignore_until)} />}
            <Fact label={tr("m_02c20f03a229")} value={String(inc.occurrences)} />
            {inc.reopen_count > 0 && <Fact label={tr("m_de2d63a113ad")} value={`${inc.reopen_count}×`} />}
            {inc.affected > 0 && <Fact label={tr("m_77c3ce5eb747")} value={String(inc.affected)} />}
            {inc.area && <Fact label={tr("m_14d5fc54b22c")} value={AREA_LABEL[inc.area] ?? inc.area} />}
            <Fact label={tr("m_514fce97d257")} value={inc.origin === 'inferred' ? tr("m_daede5c39d50") : tr("m_0f238436a571")} />
          </div>

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_4a8d05174e2b")}</div>
            <div className="diag-cause-line">
              {causeLabel(inc.cause)} <CauseBadge inc={inc} />
            </div>
            <div className="settings-info">
              {tr("m_4b2aa012be61")}{CAUSE_LEVEL_LABEL[inc.cause_level]}{tr("m_e73c98ff2876")}</div>
          </div>

          {rec && (
            <div className="settings-card">
              <div className="settings-card__heading">{tr("m_d2393a5d4cc3")}</div>
              <div className="diag-rec">{rec}</div>
            </div>
          )}

          {admin ? (
            <div className="diag-actions">
              {inc.status === 'active' && (
                <button type="button" className="diag-btn" disabled={busy} onClick={() => act('acknowledged')}>
                  {tr("m_b1cd956dbc7d")}</button>
              )}
              {inc.status !== 'resolved' && inc.status !== 'ignored' && (
                <>
                  <button type="button" className="diag-btn" disabled={busy} onClick={() => act('ignored', 1)}>{tr("m_f81fb4017db0")}</button>
                  <button type="button" className="diag-btn" disabled={busy} onClick={() => act('ignored', 7)}>{tr("m_384f6169ab9e")}</button>
                </>
              )}
              {(inc.status === 'acknowledged' || inc.status === 'ignored') && (
                <button type="button" className="diag-btn" disabled={busy} onClick={() => act('active')}>
                  {tr("m_ec30735c4c6f")}</button>
              )}
            </div>
          ) : (
            <div className="settings-info">{tr("m_d73a99c8d99e")}</div>
          )}

          {detail.parent && (
            <div className="settings-card">
              <div className="settings-card__heading">{tr("m_a3606840c403")}</div>
              <IncidentRow inc={detail.parent} childCount={0} expanded={false} onOpen={() => onOpen(detail.parent!.id)} />
            </div>
          )}

          {detail.children.length > 0 && (
            <div className="settings-card">
              <div className="settings-card__heading">{tr("m_cfea32e42ebc")}{detail.children.length})</div>
              <div className="diag-list">
                {detail.children.map(c => (
                  <IncidentRow key={c.id} inc={c} childCount={0} expanded={false} onOpen={() => onOpen(c.id)} nested />
                ))}
              </div>
            </div>
          )}

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_cb3f8c65147a")}{detail.chain.length})</div>
            {detail.chain.length === 0 ? (
              <div className="settings-info">{tr("m_5e3f3f635c1d")}</div>
            ) : (
              <div className="diag-list">
                {detail.chain.map(ev => <EventRow key={ev.id} ev={ev} />)}
              </div>
            )}
          </div>

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_af6794b64fb9")}{inc.evidence_count})</div>
            <div className="diag-list">
              {(inc.evidence ?? []).slice().reverse().map((e, i) => (
                <div key={`${e.id ?? 'm'}-${i}`} className="diag-ev">
                  <span className="diag-ev__time">{formatTs(e.ts)}</span>
                  <span className="diag-ev__body">
                    <span className="diag-ev__kind">{kindLabel(e.kind)}</span>
                    <span className="diag-ev__sub">{e.event ? tr("m_171f74926252") : tr("m_af7b439bd1d7")}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  useLanguage();
  return (
    <div className="diag-fact">
      <span className="diag-fact__label">{translateMessage(label)}</span>
      <span className="diag-fact__value">{value}</span>
    </div>
  );
}

// ── Timeline ──────────────────────────────────────────────────────────────

function Timeline({
  api,
  summary,
  refreshKey,
  routerFilter,
  onRouterFilterChange,
  onOpenIncident,
}: {
  api: IntelApi;
  summary: IntelSummary | null;
  refreshKey: string;
  routerFilter: string | null;
  onRouterFilterChange: (r: string | null) => void;
  onOpenIncident: (id: string) => void;
}) {
  useLanguage();
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [period, setPeriod] = useState('24h');
  const [mac, setMac] = useState('');
  const [events, setEvents] = useState<IntelEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const query = useMemo(() => {
    const seconds = PERIODS.find(p => p.id === period)?.seconds ?? null;
    const now = summary?.generated_at ?? Date.now() / 1000;
    return {
      router: routerFilter ?? undefined,
      category: category || undefined,
      severity: severity || undefined,
      since: seconds != null ? Math.floor(now - seconds) : undefined,
      mac: mac.trim() || undefined,
      limit: PAGE,
    };
    // summary.generated_at moves with every refresh; the window follows it
  }, [routerFilter, category, severity, period, mac, summary?.generated_at, getLocale()]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.events(query).then(
      page => { if (alive) { setEvents(page.events); setNext(page.next_before); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    ).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api, query, refreshKey]);

  const more = async () => {
    if (!next) return;
    try {
      const page = await api.events({ ...query, before: next });
      setEvents(prev => [...prev, ...page.events]);
      setNext(page.next_before);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <div className="diag-filters">
        <label>
          {tr("m_065d8e6c0bf7")}<select value={routerFilter ?? ''} onChange={e => onRouterFilterChange(e.target.value || null)}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {(summary?.routers ?? []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label>
          {tr("m_52f2a87a419c")}<select value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>
          {tr("m_ff3601201e1f")}<select value={severity} onChange={e => setSeverity(e.target.value)}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {(['critical', 'warning', 'info'] as const).map(s => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
          </select>
        </label>
        <label>
          {tr("m_ab0f2fd5b250")}<select value={period} onChange={e => setPeriod(e.target.value)}>
            {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label>
          {tr("m_1f6368e6ecc0")}<input value={mac} onChange={e => setMac(e.target.value)} placeholder="optional" spellCheck={false} />
        </label>
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {!error && events.length === 0 && !loading && <div className="view-empty">{tr("m_8601bb53d6f2")}</div>}
      <div className="diag-list">
        {events.map(ev => <EventRow key={ev.id} ev={ev} onOpenIncident={onOpenIncident} />)}
      </div>
      {next && (
        <button type="button" className="diag-btn diag-btn--wide" onClick={more}>{tr("m_b477f11241b3")}</button>
      )}
    </>
  );
}

// ── Main view ─────────────────────────────────────────────────────────────

export function DiagnoseView({ api, refreshKey, routerFilter, onRouterFilterChange, onBack }: Props) {
  useLanguage();
  const [tab, setTab] = useState<SubTab>('overview');
  const [summary, setSummary] = useState<IntelSummary | null>(null);
  const [incidents, setIncidents] = useState<IntelIncident[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [bump, setBump] = useState(0);

  const reload = useCallback(() => setBump(b => b + 1), []);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    Promise.all([api.summary(), api.incidents({ limit: 200 })]).then(
      ([s, list]) => {
        if (!alive) return;
        setSummary(s);
        setIncidents(list.incidents);
        setError(null);
      },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
  }, [api, refreshKey, bump]);

  const header = (
    <div className="view-header">
      <span className="diag-header-left">
        <button type="button" className="diag-btn diag-btn--back" onClick={onBack} title={tr("m_fca755e4c054")}>←</button>
        <span className="view-title">{tr("m_64dd65edfeaa")}</span>
      </span>
      {summary && (
        <span className="view-count">
          {tr("m_44898246875b")}<ScoreValue score={summary.fleet.score} />{tr("m_e5b8dfb281a6")}{Math.round(summary.fleet.coverage * 100)} %
        </span>
      )}
    </div>
  );

  if (!api) {
    return (
      <div className="topo-view diag">
        {header}
        <div className="view-empty">{tr("m_0a7109dfd444")}</div>
      </div>
    );
  }

  const routerName = summary?.routers.find(r => r.id === routerFilter)?.name;
  const filtered = incidents.filter(i =>
    (showResolved || i.status !== 'resolved') && (!routerFilter || i.routers.includes(routerFilter)),
  );
  const wifi = filtered.filter(i => isWifiIncident(i.type, i.area));
  const infra = filtered.filter(i => !isWifiIncident(i.type, i.area));
  const open = (id: string) => setOpenId(id);

  return (
    <div className="topo-view diag">
      {header}
      <div className="diag-tabs" role="tablist">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`diag-tab${tab === t.id ? ' active' : ''}`}
            onClick={() => { setTab(t.id); setOpenId(null); }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {routerFilter && tab !== 'settings' && tab !== 'stability' && (
        <div className="diag-filterchip">
          {tr("m_7d4b4f1f36bb")}{routerName ?? routerFilter}
          <button type="button" className="diag-link" onClick={() => onRouterFilterChange(null)}>{tr("m_318f2caec693")}</button>
        </div>
      )}

      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {summary?.load_failed && (
        <div className="diag-error">{tr("m_d9b646b7f6ff")}</div>
      )}

      {openId ? (
        <IncidentDetailView
          api={api}
          id={openId}
          refreshKey={refreshKey}
          onOpen={open}
          onClose={() => setOpenId(null)}
          onChanged={reload}
        />
      ) : (
        <>
          {tab === 'overview' && summary && (
            <Overview summary={summary} incidents={filtered} routerFilter={routerFilter} onOpen={open} onPickRouter={onRouterFilterChange} />
          )}
          {(tab === 'incidents' || tab === 'wifi' || tab === 'infra') && (
            <label className="diag-check">
              <input type="checkbox" checked={showResolved} onChange={e => setShowResolved(e.target.checked)} />
              {tr("m_c376b01c8a81")}</label>
          )}
          {tab === 'incidents' && (
            <IncidentTree incidents={filtered} onOpen={open} empty="Keine offenen Incidents." />
          )}
          {tab === 'timeline' && (
            <Timeline
              api={api}
              summary={summary}
              refreshKey={refreshKey}
              routerFilter={routerFilter}
              onRouterFilterChange={onRouterFilterChange}
              onOpenIncident={open}
            />
          )}
          {tab === 'wifi' && summary && (
            <WifiPanel summary={summary} incidents={wifi} routerFilter={routerFilter} onOpen={open} />
          )}
          {tab === 'infra' && summary && (
            <InfraPanel summary={summary} incidents={infra} routerFilter={routerFilter} onOpen={open} />
          )}
          {tab === 'stability' && (
            <StabilityView api={api} refreshKey={refreshKey} routers={summary?.routers ?? []} onOpenIncident={open} />
          )}
          {tab === 'settings' && <IntelSettingsView api={api} onSaved={reload} />}
        </>
      )}
    </div>
  );
}

function Overview({
  summary,
  incidents,
  routerFilter,
  onOpen,
  onPickRouter,
}: {
  summary: IntelSummary;
  incidents: IntelIncident[];
  routerFilter: string | null;
  onOpen: (id: string) => void;
  onPickRouter: (id: string | null) => void;
}) {
  useLanguage();
  const f = summary.fleet;
  const routers = summary.routers.filter(r => !routerFilter || r.id === routerFilter);
  const top = incidents.filter(i => !i.child && i.status !== 'resolved').slice(0, 5);
  return (
    <>
      <div className="diag-cards">
        <div className="settings-card">
          <div className="settings-card__heading">{tr("m_2b4816c6070b")}</div>
          <div className="diag-big"><ScoreValue score={f.score} /></div>
          <div className="settings-info">
            {tr("m_57a4458c647b")}{Math.round(f.coverage * 100)} % · {f.routers}{tr("m_5ffd0419f729")}{f.maintenance > 0 ? tr("m_7dee90aecb5c", { p0: f.maintenance }) : ''}
            {f.maintenance_until ? tr("m_4b2238819085", { p0: formatTs(f.maintenance_until) }) : ''}
          </div>
        </div>
        <div className="settings-card">
          <div className="settings-card__heading">{tr("m_1b9c5e9e5e1f")}</div>
          <CountPills counts={summary.incidents} />
          <div className="settings-info">
            {summary.incidents_open_total}{tr("m_a6e8a36dcf43")}{summary.incidents_ignored}{tr("m_699024a1e5dc")}</div>
        </div>
        <div className="settings-card">
          <div className="settings-card__heading">{tr("m_eee0f53b5837")}</div>
          <div className="diag-kv">
            {Object.keys(summary.events_24h).length === 0 && <span className="settings-info">{tr("m_db028eeb570f")}</span>}
            {Object.entries(summary.events_24h).map(([k, v]) => (
              <span key={k}>{CATEGORY_LABEL[k] ?? k}: <b>{v}</b></span>
            ))}
          </div>
          <div className="settings-info">{summary.events_stored}{tr("m_6847fde5cf0b")}</div>
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_065d8e6c0bf7")}</div>
        <div className="diag-table">
          {routers.map(r => (
            <button key={r.id} type="button" className="diag-table__row" onClick={() => onPickRouter(r.id === routerFilter ? null : r.id)}>
              <span className="diag-table__name">{r.name}</span>
              <span><ScoreValue score={r.score} /></span>
              <span className="diag-table__meta">
                {r.offline ? 'offline' : tr("m_efe34e64350d", { p0: Math.round(r.coverage * 100) })}
                {r.maintenance ? ' · Wartung' : ''}
                {r.log ? ` · ${logLabel(r.log)}` : ''}
              </span>
              <CountPills counts={r.incidents} />
            </button>
          ))}
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_e3d5ef443bd1")}</div>
        <IncidentTree incidents={top} onOpen={onOpen} empty="Keine offenen Incidents – alles in Ordnung." />
      </div>
    </>
  );
}

function WifiPanel({
  summary,
  incidents,
  routerFilter,
  onOpen,
}: {
  summary: IntelSummary;
  incidents: IntelIncident[];
  routerFilter: string | null;
  onOpen: (id: string) => void;
}) {
  useLanguage();
  const routers = summary.routers.filter(r => !routerFilter || r.id === routerFilter);
  const clients = summary.wifi.top_clients.filter(c => !routerFilter || c.router === routerFilter);
  return (
    <>
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_98611d1d12db")}</div>
        <div className="diag-table">
          {routers.map(r => (
            <div key={r.id} className="diag-table__row">
              <span className="diag-table__name">{r.name}</span>
              <span><ScoreValue score={r.areas.wifi?.score ?? null} /></span>
              <span className="diag-table__meta">{r.reconnects_1h}{tr("m_199aeca5e549")}{r.auth_errors_1h}{tr("m_ad0b0d70fa59")}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_27926c4c3535")}</div>
        {clients.length === 0 ? (
          <div className="settings-info">{tr("m_ea45e7ca3cf2")}</div>
        ) : (
          <div className="diag-table">
            {clients.map(c => (
              <div key={c.mac} className="diag-table__row">
                <span className="diag-table__name diag-mono">{c.mac}</span>
                <span className="diag-table__meta">{c.router_name}</span>
                <span className="diag-table__meta">
                  {c.events}{tr("m_a45101f9f7fa")}{c.reconnects}{tr("m_199aeca5e549")}{c.auth_errors}{tr("m_ad0b0d70fa59")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_ff26d2f0b97c")}</div>
        <IncidentTree incidents={incidents} onOpen={onOpen} empty="Keine WLAN-Incidents." />
      </div>
    </>
  );
}

function InfraPanel({
  summary,
  incidents,
  routerFilter,
  onOpen,
}: {
  summary: IntelSummary;
  incidents: IntelIncident[];
  routerFilter: string | null;
  onOpen: (id: string) => void;
}) {
  useLanguage();
  const routers = summary.routers.filter(r => !routerFilter || r.id === routerFilter);
  const areas = ['system', 'lan', 'wan', 'dhcp_dns'];
  return (
    <>
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_10752cf29ce0")}</div>
        <div className="diag-table">
          {routers.map(r => (
            <div key={r.id} className="diag-table__row diag-table__row--areas">
              <span className="diag-table__name">{r.name}</span>
              {areas.map(a => (
                <span key={a} className="diag-area" title={r.areas[a] ? `Abdeckung ${Math.round(r.areas[a].coverage * 100)} %` : tr("m_b687f86048c7")}>
                  {AREA_LABEL[a]} {r.areas[a] ? <ScoreValue score={r.areas[a].score} /> : '–'}
                </span>
              ))}
              <span className="diag-table__meta">{r.wan_reconnects_24h}{tr("m_e4e6a13b8665")}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="settings-card">
        <div className="settings-card__heading">{tr("m_0028ee8fad7b")}</div>
        <IncidentTree incidents={incidents} onOpen={onOpen} empty="Keine Infrastruktur-Incidents." />
      </div>
    </>
  );
}
