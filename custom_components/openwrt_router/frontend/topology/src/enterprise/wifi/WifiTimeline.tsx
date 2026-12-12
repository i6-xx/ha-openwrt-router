import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiTimeline — stored RF history per radio: window (1 h / 24 h / 7 d /
 * 30 d), series and an optional radio filter, drawn as a plain SVG line (no
 * chart library). A gap is a break in the line, never 0; a series without
 * any value says so.
 */

import { useState } from 'react';
import {
	DASH, SERIES_IDS, SERIES_INFO, WINDOWS, WINDOW_LABEL, fmtShare, fmtValue, formatTs, isRadioId, isRouterId,
	linePath, radioLabel, reasonText,
} from './wifiLogic.ts';
import { NotReadyNotice, OffNotice } from './WifiOverview';
import type { Timeline, TimelineRadio, WifiApi } from './wifiTypes';
import { Loaded, Unknown, usePolled } from './wifiUi';

const W = 300;
const H = 100;

function Chart({ radio, series }: { radio: TimelineRadio; series: string }) {
  useLanguage();
  const s = radio.series[series];
  const info = SERIES_INFO[series] ?? { label: series, kind: 'count' as const };
  const name = `${info.label} ${radioLabel(radio)}`;
  if (!s || s.points.length === 0) {
    return <li className="wifi-chart"><div className="wifi-chart__title">{radioLabel(radio)}</div><Unknown text={tr("m_5fec486baddb", { p0: DASH })} /></li>;
  }
  const line = linePath(s.points, W, H);
  const first = s.points[0].ts;
  const last = s.points[s.points.length - 1].ts;
  return (
    <li className="wifi-chart">
      <div className="wifi-chart__title">
        {radioLabel(radio)}
        <span className="wifi-muted">{tr("m_e5b8dfb281a6")}{fmtShare(s.coverage)}</span>
      </div>
      {!line.known ? (
        <Unknown text={tr("m_5fec486baddb", { p0: DASH })} />
      ) : (
        <>
          {/* max. above the line's top edge, min. below its bottom edge (the scale is min..max). */}
          <div className="wifi-chart__axis">
            <span>{tr("m_f2eebf51e9bc")}{line.max === null ? DASH : fmtValue(line.max, info.kind)}</span>
          </div>
          <svg className="wifi-chart__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={name}>
            <rect x="0" y="0" width={W} height={H} className="wifi-chart__bg" />
            {line.segments.map((pts, i) => (
              <polyline key={i} points={pts} className="wifi-chart__line" fill="none" vectorEffect="non-scaling-stroke" />
            ))}
            {line.dots.map((d, i) => <circle key={`d${i}`} cx={d.x} cy={d.y} r="1.8" className="wifi-chart__dot" />)}
          </svg>
          <div className="wifi-chart__axis wifi-chart__axis--min">
            <span>{tr("m_c306fb8b9917")}{line.min === null ? DASH : fmtValue(line.min, info.kind)}</span>
          </div>
          <div className="wifi-chart__axis">
            <span>{formatTs(first)}</span>
            <span>{formatTs(last)}</span>
          </div>
        </>
      )}
    </li>
  );
}

export function WifiTimelineChart({ timeline, series }: { timeline: Timeline; series: string }) {
  useLanguage();
  if (timeline.status === 'off') return <OffNotice />;
  return (
    <div className="cfg-stack">
      {timeline.status === 'not_ready' && <NotReadyNotice reasons={timeline.reasons.map(reasonText)} />}
      {timeline.radios.length === 0
        ? <Unknown text={tr("m_cd858e139280", { p0: DASH })} />
        : <ul className="wifi-charts">{timeline.radios.map(r => <Chart key={`${r.routerId}/${r.radioId}`} radio={r} series={series} />)}</ul>}
    </div>
  );
}

/** Radio filter value "router|radio"; anything that is not a valid id pair is "all". */
function splitFilter(v: string): { routerId: string; radioId: string } | null {
  const [routerId, radioId] = v.split('|');
  return isRouterId(routerId) && isRadioId(radioId) ? { routerId, radioId } : null;
}

export function WifiTimeline({ api, rev }: { api: WifiApi; rev: number }) {
  useLanguage();
  const [win, setWin] = useState('24h');
  const [series, setSeries] = useState('utilization');
  const [filter, setFilter] = useState('');
  const [known, setKnown] = useState<{ value: string; label: string }[]>([]);
  const ref = splitFilter(filter);
  const res = usePolled(async () => {
    const t = await api.timeline({ window: win, series, radioId: ref?.radioId ?? null, routerId: ref?.routerId ?? null });
    if (!ref) setKnown(t.radios.map(r => ({ value: `${r.routerId}|${r.radioId}`, label: radioLabel(r) })));
    return t;
  }, `${win}|${series}|${filter}|${rev}`);
  return (
    <div className="cfg-stack">
      <div className="wifi-filters">
        <label className="wifi-field">{tr("m_22c9783f5077")}<select value={win} onChange={e => setWin(e.target.value)}>
            {WINDOWS.map(w => <option key={w} value={w}>{WINDOW_LABEL[w]}</option>)}
          </select>
        </label>
        <label className="wifi-field">{tr("m_af7b439bd1d7")}<select value={series} onChange={e => setSeries(e.target.value)}>
            {SERIES_IDS.map(s => <option key={s} value={s}>{SERIES_INFO[s].label}</option>)}
          </select>
        </label>
        <label className="wifi-field">{tr("m_2a7dfeb2f2b0")}<select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">{tr("m_2146a029ad5e")}</option>
            {known.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </label>
      </div>
      <Loaded res={res}>{t => <WifiTimelineChart timeline={t} series={series} />}</Loaded>
    </div>
  );
}
