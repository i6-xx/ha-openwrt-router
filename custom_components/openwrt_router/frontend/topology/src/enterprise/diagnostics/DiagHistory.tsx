import { localized, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * DiagHistory — per measurement series the windows 1h / 24h / 7d / 30d
 * (latency, jitter, loss, gaps, coverage) as a compact table. No chart
 * library. A window without data shows "k. A.", never 0.
 */

import { NO_VALUE, groupByPoint, historyRows, label, moduleView, pointName } from './diagnosticsLogic.ts';
import type { DiagApi, HistorySeries, HistoryView } from './diagnosticsTypes';
import { ErrorBox, Notice, SectionBox, Skeleton, Unknown, useResource } from './diagUi';

const WINDOW_LABEL: Record<string, string> = localized({ '1h': '1 Std.', '24h': '24 Std.', '7d': '7 Tage', '30d': '30 Tage' });
const KIND_LABEL: Record<string, string> = localized({ icmp: 'Ping', dns: 'DNS', tcp: 'TCP', http: 'HTTP', fact: 'Routerdaten' });

function seriesTitle(s: HistorySeries): string {
  return [s.targetId, s.kind ? label(KIND_LABEL, s.kind) : null, s.family ? s.family.replace('ipv', 'IPv') : null]
    .filter(Boolean).join(' · ');
}

/** Value columns; each cell carries its name for the narrow card layout (1.49.3). */
const COLUMNS = localized(['Latenz (Mittel)', 'Jitter', 'Verlust', 'Lücken', 'Abdeckung'] as const);

function SeriesTable({ series, windows }: { series: HistorySeries; windows: string[] }) {
  useLanguage();
  const title = seriesTitle(series);
  return (
    <div className="dg-series">
      <div className="dg-series__title">{title}</div>
      <div className="dg-table-wrap">
        <table className="dg-table" aria-label={tr("m_088cc90fc111", { p0: title })}>
          <thead>
            <tr>
              <th scope="col">{tr("m_ab0f2fd5b250")}</th>
              {COLUMNS.map(c => <th key={c} scope="col">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {historyRows(series, windows).map(r => (
              <tr key={r.window}>
                <th scope="row">{label(WINDOW_LABEL, r.window)}</th>
                {[r.latency, r.jitter, r.loss, r.gaps, r.coverage].map((v, i) => (
                  <td key={i} data-label={COLUMNS[i]}>{v === NO_VALUE ? <span className="dg-unknown" title={tr("m_bcdb52253b66")}>{translateMessage(v)}</span> : v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DiagHistory({ api, rev }: { api: DiagApi; rev: number }) {
  useLanguage();
  const res = useResource<HistoryView>(() => api.history(), true, rev);
  const view = res.data;

  if (view === null) return res.error !== null ? <ErrorBox error={res.error} onRetry={res.reload} /> : <Skeleton rows={4} />;
  if (view.series === null) {
    const m = moduleView(view.state, view.reasons);
    return <Notice tone="info">{tr("m_668a537f8ff7")}{m.label === 'Aus' ? 'ausgeschaltet' : tr("m_994e0d0f7651", { p0: m.label.toLowerCase() })}.</Notice>;
  }
  const groups = groupByPoint(view.series);
  return (
    <div className="cfg-stack">
      {res.error !== null && <ErrorBox error={res.error} onRetry={res.reload} />}
      <SectionBox title={tr("m_7b817954ae2f")} hint={tr("m_43c6288e2c68")}>
        {groups.length === 0 && <Unknown text="Noch keine Messreihen vorhanden" />}
        {groups.map((g, i) => (
          <details key={g.point} className="dg-details" open={i === 0}>
            <summary>{pointName(g.point)} ({g.series.length})</summary>
            {g.series.map(s => <SeriesTable key={`${s.targetId}|${s.kind}|${s.family}`} series={s} windows={view.windows} />)}
          </details>
        ))}
        {view.gaps !== null && view.gaps > 0 && (
          <div className="cfg-hint">{tr("m_59014882969f")}{view.gaps}{tr("m_af083c82640e")}</div>
        )}
      </SectionBox>
    </div>
  );
}
