import { getLocale, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecurityTimeline — event timeline with filters (period, router, category,
 * severity, optional device). Without a filter the base overview's timeline
 * is used; with a filter the overview is requested again with the backend's
 * own query (the KPI numbers stay on the unfiltered base).
 */

import { useMemo } from 'react';
import {
	CATEGORIES,
	CATEGORY_LABEL,
	DEFAULT_FILTERS,
	RANGE_OPTIONS,
	SEVERITY_FILTER_LABEL,
	SEVERITY_LABEL,
	SEVERITY_TONE,
	TIMELINE_KIND_LABEL,
	filtersAreDefault,
	formatRelativeTs,
	formatTs,
	label,
	shortId,
	toOverviewFilters,
	type TimelineFilters,
} from './securityLogic.ts';
import type { Overview, SecurityApi, TimelineEntry } from './securityTypes';
import { ErrorBox, Skeleton, ToneBadge, useResource } from './securityUi';

const LIMIT = 200;

function who(e: TimelineEntry): string | null {
  if (e.client) return e.client; // administrators: the plain MAC the server sent
  if (e.clientRef) return e.clientRef; // pseudonym or mask, as sent
  return e.hasClient ? tr("m_08be29fdf99f") : null;
}

export function SecurityTimeline({ api, base, filters, onFilters, routers, now, rev, onOpenIncident }: {
  api: SecurityApi;
  base: Overview;
  filters: TimelineFilters;
  onFilters: (f: TimelineFilters) => void;
  routers: string[];
  now: number;
  /** Changes on every global refresh, so the filtered request is made again. */
  rev: number;
  onOpenIncident: (id: string) => void;
}) {
  useLanguage();
  const isDefault = filtersAreDefault(filters);
  // The period is resolved when the filter changes, not on every render.
  const request = useMemo(() => toOverviewFilters(filters, Math.floor(Date.now() / 1000)), [filters, rev, getLocale()]);
  const filtered = useResource(
    () => api.overview({ ...request, limit: LIMIT }),
    !isDefault,
    `${rev}|${JSON.stringify(filters)}`,
  );

  const entries = isDefault ? base.timeline : (filtered.data?.timeline ?? []);
  const loading = !isDefault && filtered.loading && filtered.data === null;
  const set = (patch: Partial<TimelineFilters>) => onFilters({ ...filters, ...patch });

  return (
    <div className="cfg-stack">
      <div className="sec-filters" role="group" aria-label={tr("m_638e249f4a15")}>
        <label className="sec-field">
          <span>{tr("m_ab0f2fd5b250")}</span>
          <select value={filters.range} onChange={e => set({ range: e.target.value })}>
            {RANGE_OPTIONS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
        <label className="sec-field">
          <span>{tr("m_065d8e6c0bf7")}</span>
          <select value={filters.routerId} onChange={e => set({ routerId: e.target.value })}>
            <option value="">{tr("m_cdb4175b952c")}</option>
            {routers.map(r => <option key={r} value={r}>{shortId(r)}</option>)}
          </select>
        </label>
        <label className="sec-field">
          <span>{tr("m_52f2a87a419c")}</span>
          <select value={filters.category} onChange={e => set({ category: e.target.value })}>
            <option value="">{tr("m_5ed9ab4be78f")}</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{label(CATEGORY_LABEL, c)}</option>)}
          </select>
        </label>
        <label className="sec-field">
          <span>{tr("m_cf94f168064a")}</span>
          <select value={filters.severity} onChange={e => set({ severity: e.target.value })}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {Object.entries(SEVERITY_FILTER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="sec-filters__state">
        {filters.client && (
          <span className="sec-chip-btn">
            {tr("m_846c843b33a6")}<button type="button" className="diag-btn cfg-btn" onClick={() => set({ client: '' })}>{tr("m_2fb0556b006f")}</button>
          </span>
        )}
        {!isDefault && (
          <button type="button" className="diag-btn cfg-btn" onClick={() => onFilters(DEFAULT_FILTERS)}>
            {tr("m_d4d7a906388a")}</button>
        )}
      </div>

      {!isDefault && filtered.error !== null && (
        <ErrorBox error={filtered.error} onRetry={filtered.reload} />
      )}
      {loading && <Skeleton rows={4} />}

      {!loading && entries.length === 0 && (
        <div className="cfg-empty">
          {isDefault
            ? tr("m_3afa669d8d84")
            : tr("m_8601bb53d6f2")}
        </div>
      )}

      {entries.length > 0 && (
        <ul className="sec-rows" aria-label={tr("m_39ad234261d7")}>
          {translateMessage(entries.map((e, idx) => {
            const person = who(e);
            return (
              <li key={`${e.ts ?? 'x'}-${idx}`} className="sec-row">
                <div className="sec-row__main">
                  <ToneBadge tone={SEVERITY_TONE[e.severity ?? ''] ?? 'muted'}>{label(SEVERITY_LABEL, e.severity)}</ToneBadge>
                  <span className="sec-row__title">{translateMessage(e.text ?? label(TIMELINE_KIND_LABEL, e.kind))}</span>
                </div>
                <div className="sec-row__meta">
                  <span title={formatTs(e.ts)}>{formatRelativeTs(e.ts, now)}</span>
                  <span>{label(TIMELINE_KIND_LABEL, e.kind)}</span>
                  <span>{label(CATEGORY_LABEL, e.category)}</span>
                  {e.routerId && <span className="diag-mono">{shortId(e.routerId)}</span>}
                  {person && <span className="diag-mono sec-ident">{person}</span>}
                </div>
                {e.incidentId && (
                  <button type="button" className="diag-btn cfg-btn sec-row__action" onClick={() => onOpenIncident(e.incidentId!)}>
                    {tr("m_45989de49fb7")}</button>
                )}
              </li>
            );
          }))}
        </ul>
      )}
      {entries.length >= LIMIT && <div className="cfg-hint">{tr("m_e480cfaf0be5")}{LIMIT}{tr("m_7dec7fe52458")}</div>}
      <div className="cfg-hint">
        {tr("m_7dc6a39a24fa")}</div>
    </div>
  );
}
