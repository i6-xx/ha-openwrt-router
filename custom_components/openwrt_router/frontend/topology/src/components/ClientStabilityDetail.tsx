import { localized, t as tr, translateMessage } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * ClientStabilityDetail — one client of the stability tab (B6).
 *
 * Window 1 h / 24 h / 7 d / 30 d: score with its parts, live facts,
 * timeline (online/offline/gap, disconnects as markers linking to the NI
 * incident), online share, RSSI and score history, attribution, recurring
 * patterns and recommendations. Admins can create the HA sensors of the
 * client and mark it as a sleepy device. Reads engine memory only.
 *
 * 1.43: all window figures (observed time, gaps, disconnects per class,
 * signal range, rates, failures, session mean, notable events), the real
 * last 60 minutes, a coarse strip for 7 d / 30 d, disconnect/reconnect bars
 * and the AP/band strip with roam and flap marks.
 */

import React, { useEffect, useState } from 'react';
import type { IntelApi } from '../api';
import type { ClientStabilityDetail as Detail, StabilityWindow } from '../types';
import { errorMessage, formatDuration, formatTs } from '../utils/intel';
import {
	CLASS_LABEL,
	DISCONNECT_LABEL,
	PART_LABEL,
	STATE_LABEL,
	bandLabel,
	kindText,
	num,
	pct,
	rateText,
	recommendationText,
	scoreLevel,
} from '../utils/stability';
import { apLegend, apSpans, countPoints, roamMarks } from '../utils/stabilityCharts';
import type { Marker } from './StabilityCharts';
import { ApStrip, AvailabilityBars, CountBars, LineChart, StripBar, TimelineBar } from './StabilityCharts';

const WINDOWS: Array<{ id: StabilityWindow; label: string; seconds: number }> = localized([
  { id: '1h', label: '1 h', seconds: 3600 },
  { id: '24h', label: '24 h', seconds: 86400 },
  { id: '7d', label: '7 Tage', seconds: 7 * 86400 },
  { id: '30d', label: '30 Tage', seconds: 30 * 86400 },
]);

export function Score({ score }: { score: number | null }) {
  useLanguage();
  return (
    <span className={`diag-score diag-score--${scoreLevel(score)}`} title={score == null ? tr("m_7dbead35418c") : undefined}>
      {num(score)}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  useLanguage();
  return (
    <div className="diag-fact">
      <span className="diag-fact__label">{translateMessage(label)}</span>
      <span className="diag-fact__value">{value}</span>
    </div>
  );
}

interface Props {
  api: IntelApi;
  mac: string;
  tick: number;
  nameOf: (id: string) => string;
  canEdit: boolean;
  onToggle: (list: 'entity_macs' | 'sleepy_macs', on: boolean) => Promise<void>;
  onClose: () => void;
  onOpenIncident: (id: string) => void;
}

export function ClientStabilityDetail({ api, mac, tick, nameOf, canEdit, onToggle, onClose, onOpenIncident }: Props) {
  useLanguage();
  const [win, setWin] = useState<StabilityWindow>('24h');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.client(mac, win).then(
      d => { if (alive) { setDetail(d); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
  }, [api, mac, win, tick]);

  const toggle = async (list: 'entity_macs' | 'sleepy_macs', on: boolean) => {
    setBusy(true);
    try {
      await onToggle(list, on);
      setDetail(d => d && { ...d, [list === 'entity_macs' ? 'entity' : 'sleepy']: on });
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const d = detail && detail.window === win ? detail : null;
  const span = WINDOWS.find(w => w.id === win)!.seconds;
  const end = d?.now ?? Date.now() / 1000;
  const start = end - span;
  const step = win === '30d' ? 86400 : 3600;
  const markers: Marker[] = (d?.transitions ?? [])
    .filter(t => t.kind === 'end')
    .map(t => ({
      t: t.ts,
      label: `${formatTs(t.ts)} · Abbruch (${DISCONNECT_LABEL[t.class ?? ''] ?? t.reason ?? tr("m_a418e69e9fbe")})`
        + `${t.router_name ? ` · ${t.router_name}` : ''}${t.incident_id ? tr("m_2acbc5888a6b") : ''}`,
      incidentId: t.incident_id,
    }));
  const rssi = win === '1h'
    ? (d?.rssi ?? []).map(p => ({ t: p.t, y: p.rssi }))
    : (d?.series ?? []).map(p => ({ t: p.t + step / 2, y: p.rssi_mean, lo: p.rssi_min, hi: p.rssi_max }));
  const live = d?.live;
  const st = d?.stats;
  const spans = d ? apSpans(d, win, step) : [];
  const exact = win === '1h' || win === '24h';
  const dcText = st
    ? Object.entries(DISCONNECT_LABEL).map(([k, label]) => `${label} ${num(st.disconnects[k] ?? 0)}`).join(' · ')
    : '';
  const lastDc = live?.last_disconnect;

  return (
    <div className="diag-detail">
      <div className="diag-detail__bar">
        <button type="button" className="diag-btn" onClick={onClose}>{tr("m_10eefef364ea")}</button>
        <div className="stab-windows" role="group" aria-label={tr("m_ab0f2fd5b250")}>
          {WINDOWS.map(w => (
            <button key={w.id} type="button" className={`diag-btn${w.id === win ? ' diag-btn--primary' : ''}`}
              onClick={() => setWin(w.id)} aria-pressed={w.id === win}>
              {w.label}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {!d && !error && <div className="view-empty">{tr("m_dc6b9d9c4474")}</div>}
      {d && live && (
        <>
          <div className="diag-detail__head">
            <span className={`stab-state stab-state--${live.state}`}>{STATE_LABEL[live.state] ?? live.state}</span>
            <span className="diag-detail__title">{live.hostname ?? d.mac}</span>
            <span className="stab-head-score">
              <Score score={d.score.score} /> <span className="diag-table__meta">{CLASS_LABEL[d.score.class]}</span>
            </span>
          </div>

          <div className="diag-facts">
            <Fact label="MAC" value={<span className="diag-mono">{d.mac}{live.private_mac ? ' (privat)' : ''}</span>} />
            <Fact label="IP" value={live.ip ?? '–'} />
            <Fact label={tr("m_99e40d179a41")} value={live.router_name ?? '–'} />
            <Fact label="Band · SSID" value={`${bandLabel(live.band)} · ${live.ssid ?? '–'}`} />
            <Fact label={tr("m_1e9806e4227b")} value={live.rssi != null ? `${num(live.rssi)} dBm` : '–'} />
            <Fact label={tr("m_9826949cb796")} value={live.session_start ? formatTs(live.session_start) : '–'} />
            <Fact label={tr("m_32522f222b66")} value={formatTs(live.last_seen)} />
            <Fact label={tr("m_805fad475e0a")} value={lastDc ? formatTs(lastDc.ts) : '–'} />
            <Fact label={tr("m_9a8dd1fe5f58")} value={lastDc
              ? `${DISCONNECT_LABEL[lastDc.class ?? ''] ?? tr("m_a418e69e9fbe")}${lastDc.reason ? ` (${lastDc.reason})` : ''}`
              : '–'} />
            <Fact label={tr("m_98360c415b69")} value={pct(st!.availability)} />
            <Fact label={tr("m_ed21c1c1d2e6")} value={pct(st!.coverage)} />
            <Fact label={tr("m_95327398f4b1")} value={`${formatDuration(st!.observed_s ?? 0)} · ${formatDuration(st!.gap_s ?? 0)}`} />
            <Fact label={tr("m_024d47abf2a0")} value={num(st!.sessions)} />
            <Fact label="Ø Sitzungsdauer" value={st!.session_mean_s != null
              ? `${formatDuration(st!.session_mean_s)} (${num(st!.finished_sessions ?? 0)} beendet)`
              : tr("m_482d0800470f")} />
            <Fact label={tr("m_e3a4c956b5ca")} value={st!.longest_stable_s ? formatDuration(st!.longest_stable_s) : '–'} />
            <Fact label={tr("m_e1ec2712816c")} value={dcText} />
            <Fact label={tr("m_1f5383a342c5")} value={<span title={tr("m_f7c348c65d30")}>{num(st!.notable_events ?? 0)}</span>} />
            <Fact label={tr("m_8432cd7f6aa9")} value={st!.log_coverage
              ? <>{num(st!.reconnects)}<span className="diag-table__meta stab-fact-note">{tr("m_7d500a25c9a3")}</span></>
              : tr("m_b228a7d7184e")} />
            <Fact label={tr("m_4b9436abff32")} value={`${num(st!.roams_in)} · ${num(st!.roams_out ?? 0)} · ${num(st!.roam_flaps)}`} />
            <Fact label={tr("m_52ec11bd7b5a")} value={`${num(st!.auth_fail)} · ${num(st!.assoc_fail ?? 0)} · ${num(st!.dhcp_fail)}`} />
            <Fact label="Signal Ø · Min · Max" value={st!.rssi_mean != null
              ? `${num(st!.rssi_mean)} · ${num(st!.rssi_min)} · ${num(st!.rssi_max)} dBm`
              : '–'} />
            <Fact label={tr("m_723b4985e87e")} value={pct(st!.weak_share)} />
            <Fact label="Datenrate Ø RX · TX" value={`${rateText(st!.rate_rx_kbit)} · ${rateText(st!.rate_tx_kbit)}`} />
            <Fact label={tr("m_e11495dc18e2")} value={pct(st!.ip_visible_share)} />
          </div>
          <div className="settings-info">
            {tr("m_b31af97ee49a")}</div>
          {st!.memory_from != null && (
            <div className="settings-info">
              {(st!.rssi_n ?? 0) === 0
                ? tr("m_ca7586100662", { p0: formatTs(st!.memory_from) })
                : tr("m_21e91ca108f1", { p0: formatTs(st!.memory_from) })}
              {' '}{tr("m_f02b610ca0d1")}{pct(d.score.coverage)}).
            </div>
          )}

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_5fd70311d1c0")}</div>
            {d.strip && d.strip.length > 0 ? (
              <>
                <StripBar cells={d.strip} start={start} end={end} />
                <div className="settings-info">
                  {tr("m_f9fe4c4c6c09")}{win === '30d' ? tr("m_1503916a2ab2") : tr("m_312bf2d3b2ed")}{tr("m_7520658fce6a")}</div>
              </>
            ) : d.timeline.length > 0 ? (
              <TimelineBar segments={d.timeline} start={start} end={end} markers={markers} onOpenIncident={onOpenIncident} />
            ) : (
              <div className="settings-info">{tr("m_dcb699e732a4")}</div>
            )}
            <div className="stab-legend">
              <span className="stab-key stab-key--online">{tr("m_f6fc84c9f21c")}</span>
              <span className="stab-key stab-key--offline">{tr("m_8e2c7ac50813")}</span>
              <span className="stab-key stab-key--gap" title={tr("m_6fa07d0ab3ff")}>{tr("m_4eb85f381be2")}</span>
              <span className="stab-key stab-key--unknown">{tr("m_a418e69e9fbe")}</span>
              <span>{tr("m_c51ce7d73ec1")}</span>
            </div>
            <AvailabilityBars
              points={d.series.map(p => ({
                t: p.t,
                share: p.observed_s > 0 ? Math.min(1, p.online_s / p.observed_s) : null,
              }))}
              start={start}
              end={end}
              step={step}
            />
            {win === '1h' && (
              <div className="settings-info">{tr("m_d787cfab916e")}</div>
            )}
            <CountBars points={countPoints(d, win, start)} start={start} end={end}
              step={win === '1h' ? 300 : step}
              note={win === '1h' ? tr("m_bd7efb63c17e") : st!.log_coverage ? undefined : tr("m_cad59d38d4f3")} />
            <ApStrip spans={spans} marks={roamMarks(d, win, step, nameOf)} legend={apLegend(spans, d, nameOf)}
              start={start} end={end}
              note={win === '1h' ? tr("m_492d47496c0d") : exact ? tr("m_060b737a6145")
                : tr("m_1181b4340453", { p0: win === '30d' ? tr("m_1503916a2ab2") : tr("m_312bf2d3b2ed") })} />
            <LineChart points={rssi} start={start} end={end} min={-95} max={-30} unit="dBm"
              label={win === '1h' ? tr("m_a30566cf7ba6") : tr("m_899a12b1ada5")} />
            {d.score_series.length > 0 && (
              <LineChart points={d.score_series.map(p => ({ t: p.t, y: p.score }))} start={start} end={end}
                min={0} max={100} unit="" label={win === '30d' ? tr("m_1e73228c0b3b") : 'Score (gleitende 24 h)'} />
            )}
          </div>

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_37e5fb20ace4")}{pct(d.score.coverage)})</div>
            {d.score.sleep === 'auto' && (
              <div className="settings-info">
                {tr("m_4829676d173a")}</div>
            )}
            <div className="diag-table">
              {Object.entries(d.score.parts).map(([key, part]) => (
                <div key={key} className={`diag-table__row stab-part${part.included ? '' : ' stab-part--off'}`}>
                  <span className="diag-table__name">{PART_LABEL[key] ?? key}</span>
                  <span><Score score={part.value} /></span>
                  <span className="diag-table__meta">
                    {part.included ? `Abdeckung ${pct(part.coverage)}` : tr("m_84d55ee88d9b")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card__heading">{tr("m_544506831fcd")}</div>
            <div className="settings-info">
              {d.attribution.total === 0
                ? tr("m_28652b6c54df")
                : tr("m_84cc3bc8bf70", { p0: num(d.attribution.infra), p1: num(d.attribution.total) })
                  + tr("m_4e9455f4c6a4", { p0: num(d.attribution.client) })
                  + `${d.attribution.kind === 'hypothesis' ? ` (Hypothese, ${pct(d.attribution.confidence)})` : d.attribution.kind === 'confirmed' ? tr("m_70114a903fcf") : ''}.`}
            </div>
            {d.incidents.length > 0 && (
              <div className="diag-kv">
                {d.incidents.map(inc => (
                  <button key={inc.incident_id} type="button" className="diag-link" onClick={() => onOpenIncident(inc.incident_id)}>
                    {tr("m_2de237abd765")}{inc.cause ?? inc.incident_id}
                  </button>
                ))}
              </div>
            )}
            <div className="diag-kv">
              <span>{tr("m_06daa9d3497a")}<b>{d.patterns.time.status === 'found'
                ? d.patterns.time.hours.map(h => tr("m_431bd00433a2", { p0: h.hour, p1: h.hit_days, p2: h.covered_days })).join(', ')
                : d.patterns.time.status === 'insufficient' ? tr("m_b41ca1f861e3") : 'keins'}</b></span>
              <span>{tr("m_59bc3bec8d2c")}<b>{d.patterns.signal.status === 'degraded'
                ? tr("m_d4d0b84d8348", { p0: num(Math.abs(d.patterns.signal.delta_db ?? 0)) })
                : d.patterns.signal.status === 'no_trend' ? 'gleichbleibend' : tr("m_7cc8e33efb90")}</b></span>
              <span>{tr("m_3a1c24187602")}<b>{d.patterns.ap.status === 'found' && d.patterns.ap.worst_ap
                ? tr("m_fd763fdbc62b", { p0: nameOf(d.patterns.ap.worst_ap) })
                : d.patterns.ap.status === 'insufficient' ? tr("m_edff4f5cbed1") : 'keins'}</b></span>
            </div>
          </div>

          {d.recommendations.length > 0 && (
            <div className="settings-card">
              <div className="settings-card__heading">{tr("m_aed2cfb131a8")}</div>
              <div className="diag-list">
                {d.recommendations.map(r => (
                  <div key={r.key} className="diag-rec">
                    {recommendationText(r, nameOf)} <span className="diag-table__meta">({kindText(r)})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canEdit ? (
            <div className="diag-checks">
              <label className="diag-check">
                <input type="checkbox" checked={d.entity} disabled={busy} onChange={e => toggle('entity_macs', e.target.checked)} />
                {tr("m_04b2c08d9e2c")}</label>
              <label className="diag-check">
                <input type="checkbox" checked={d.sleepy} disabled={busy} onChange={e => toggle('sleepy_macs', e.target.checked)} />
                {tr("m_26949f8e1922")}</label>
            </div>
          ) : (
            <div className="settings-info">{tr("m_054ca870b07e")}</div>
          )}
        </>
      )}
    </div>
  );
}
