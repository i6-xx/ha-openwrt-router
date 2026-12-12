import { localized, t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * TrafficCapacity — "Kapazität": average, peak and P95 per direction
 * against the link speed, a cautious trend (an estimate, never a forecast)
 * and the possible bottlenecks with their measurements, possible causes and
 * what to check. Nothing here changes a router.
 */

import {
	CAUSE_TEXT, DASH, INDICATOR_TEXT, RECOMMENDATION_TEXT, VERDICT_TEXT, assessmentView, capacityStateView, codeText,
	durationText, fmtCount, fmtNum, fmtPct, fmtRate, fmtShare, pointLabel, reasonText, reasonsText, routerName, trendText, unitSuffix,
} from './trafficLogic.ts';
import type { CapacityList, CapacityRow, Finding, Recommendations, TrafficApi } from './trafficTypes';
import { Fact, Loaded, SectionBox, ShownBadge, SourceList, Unknown, V, usePolled } from './trafficUi';

const DIR_NAME: Record<string, string> = localized({ download: 'Download', upload: 'Upload' });

function CapacityCard({ r }: { r: CapacityRow }) {
  useLanguage();
  return (
    <li className="wifi-card">
      <div className="wifi-card__head">
        <span className="wifi-card__title">{routerName(r.routerId)} · {pointLabel(r)}</span>
        <ShownBadge shown={capacityStateView(r.state)} />
      </div>
      <Fact name="Link">{r.linkMbps === null ? <Unknown text={`${DASH} ${reasonText('link_speed_unknown')}`} /> : `${fmtCount(r.linkMbps)} Mbit/s${r.duplex ? ` · ${r.duplex === 'full' ? tr("m_69cd0188a01b") : r.duplex === 'half' ? tr("m_d88faeaf46ad") : r.duplex}` : ''}`}</Fact>
      {r.directions.map(d => {
        const name = (d.meaning && DIR_NAME[d.meaning]) || (d.counter === 'rx' ? 'Empfangen (rx)' : 'Gesendet (tx)');
        const why = (f: string) => d.unavailable.find(u => u.field === f)?.reason ?? null;
        return (
          <Fact key={d.counter} name={name}>
            Ø <V text={fmtRate(d.avgBps)} known={d.avgBps !== null} reason={why('avg_bps')} />
            {' · '}{tr("m_86736dffbea2")}<V text={fmtRate(d.peakBps)} known={d.peakBps !== null} />
            {' · '}{tr("m_aa11fab1ffbc")}<V text={fmtPct(d.p95Pct, 1)} known={d.p95Pct !== null} reason={why('p95_pct')} />
          </Fact>
        );
      })}
      {r.sharedP95Pct !== null && <Fact name="P95 geteilt (Halbduplex)">{fmtPct(r.sharedP95Pct, 1)}</Fact>}
      <Fact name="Tage nahe der Kapazität">{fmtCount(r.nearCapacityDays)}</Fact>
      <Fact name="Trend (Schätzung)">{trendText(r.trend)}</Fact>
      <Fact name="Zeitraum">{durationText(r.windowS)}{tr("m_43f843635c1d")}{fmtShare(r.timeCoverage)}{r.p95Estimated ? tr("m_1ffb1f86e89f") : ''}</Fact>
      {r.reasons.length > 0 && <div className="wifi-muted">{reasonsText(r.reasons)}</div>}
    </li>
  );
}

export function CapacityCards({ list }: { list: CapacityList }) {
  useLanguage();
  if (!list.rows.length) return <Unknown text="— kein Messpunkt mit Kapazitätsdaten" />;
  return <ul className="wifi-cards">{list.rows.map(r => <CapacityCard key={r.pointId} r={r} />)}</ul>;
}

function FindingCard({ f }: { f: Finding }) {
  useLanguage();
  const a = assessmentView(f.assessment);
  return (
    <li className="wifi-card">
      <div className="wifi-card__head">
        <span className="wifi-card__title">{a.label}</span>
        <ShownBadge shown={{ label: `Sicherheit ${fmtShare(f.confidence)}`, tone: 'info' }} />
      </div>
      <Fact name="Wo">{routerName(f.routerId)}{f.scope ? ` · ${pointLabel({ scope: f.scope, device: null, vlanId: null })}` : ''}</Fact>
      <Fact name="Zeitraum">{durationText(f.windowS)}</Fact>
      {f.observations.length > 0 && (
        <ul className="wifi-rows">
          {f.observations.map((o, i) => (
            <li key={`${o.indicator}-${i}`} className="wifi-row">
              <span className="wifi-row__title">{codeText(INDICATOR_TEXT, o.indicator)}</span>
              <span>{o.value === null ? <Unknown text={DASH} /> : fmtNum(o.value, 1)}{unitSuffix(o.unit)}</span>
              {o.threshold !== null && <span className="wifi-muted">{tr("m_15840533be09")}{fmtNum(o.threshold, 1)}{unitSuffix(o.unit)}</span>}
              {o.elevated && <ShownBadge shown={{ label: tr("m_4262c6896c82"), tone: 'warn' }} />}
            </li>
          ))}
        </ul>
      )}
      {f.possibleCauses.length > 0 && <Fact name="Mögliche Ursachen">{f.possibleCauses.map(c => codeText(CAUSE_TEXT, c)).join(' · ')}</Fact>}
      {f.recommendations.length > 0
        ? <Fact name="Prüfen">{f.recommendations.map(c => codeText(RECOMMENDATION_TEXT, c)).join(' · ')}</Fact>
        : f.recommendationWithheld && <Fact name="Prüfen"><Unknown text={`${DASH} ${reasonText(f.recommendationWithheld)}`} /></Fact>}
      {f.unmeasured.length > 0 && <div className="wifi-muted">{tr("m_2245e9389f54")}{f.unmeasured.map(u => reasonText(u.reason || u.field)).join(' · ')}</div>}
    </li>
  );
}

export function RecommendationsView({ data }: { data: Recommendations }) {
  useLanguage();
  const verdict = (data.verdict && VERDICT_TEXT[data.verdict]) || { label: tr("m_a418e69e9fbe"), tone: 'muted' as const };
  return (
    <>
      <div className="wifi-card__head">
        <ShownBadge shown={verdict} />
        <span className="wifi-muted">{fmtCount(data.pointsEvaluated)}{tr("m_1ff4455aefce")}{fmtCount(data.pointsInsufficient)}{tr("m_0c20485e11af")}</span>
      </div>
      <div className="cfg-hint">{tr("m_c10f3e513f4d")}</div>
      {data.findings.length > 0 && <ul className="wifi-cards">{data.findings.map(f => <FindingCard key={f.findingId} f={f} />)}</ul>}
      <SectionBox title={tr("m_862d4f6f77ef")}><SourceList sources={data.sources} /></SectionBox>
    </>
  );
}

export function TrafficCapacity({ api, rev }: { api: TrafficApi; rev: number }) {
  useLanguage();
  const cap = usePolled(() => api.capacity(), rev);
  const rec = usePolled(() => api.recommendations(), rev);
  return (
    <>
      <SectionBox title={tr("m_24d072057b6a")} hint={tr("m_d6c857a5a8a2")}>
        <Loaded res={cap}>{l => <CapacityCards list={l} />}</Loaded>
      </SectionBox>
      <SectionBox title={tr("m_a0f76ac049da")}>
        <Loaded res={rec}>{d => <RecommendationsView data={d} />}</Loaded>
      </SectionBox>
    </>
  );
}
