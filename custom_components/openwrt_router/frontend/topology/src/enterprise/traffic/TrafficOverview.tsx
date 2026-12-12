import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * TrafficOverview — "Übersicht": WAN now and over 24 h, data quality,
 * interface load, top talkers of the last hour, open anomalies, the data
 * sources (and why one is not delivering) and the stored history.
 */

import {
	DASH, FAMILY_LABEL, OFF_HINT, UNKNOWN_RULE, clientLabel, devicesOmittedText, fmtBytes, fmtCount, fmtPct, formatTs, overviewTiles,
	pointLabel, rateParts, reasonText, reasonsText, routerName, sourceStateView, statusView, talkerValue, utcDayNote,
	windowFacts,
} from './trafficLogic.ts';
import type { InterfaceRow, Overview, RateRow, TalkerList } from './trafficTypes';
import { CoverageBadge, Fact, Notice, SectionBox, ShownBadge, SourceList, Unknown, V } from './trafficUi';

export function OffNotice() {
  useLanguage();
  return <Notice tone="info"><strong>{tr("m_7957ca59cd6d")}</strong> {OFF_HINT}</Notice>;
}

export function NotReadyNotice({ reasons }: { reasons: readonly string[] }) {
  useLanguage();
  const st = statusView('not_ready', reasons);
  return <Notice tone="warn"><strong>{tr("m_179a8ca0133c")}</strong> {translateMessage(st.hint ?? tr("m_659ebd9b365b"))}{tr("m_59987fcc8e35")}</Notice>;
}

function RateRowView({ r }: { r: RateRow }) {
  useLanguage();
  return (
    <li className="wifi-row">
      <span className="wifi-row__title">{routerName(r.routerId)} · {pointLabel(r)}</span>
      {translateMessage(rateParts(r).map(p => <span key={p.name}>{p.name} <V text={translateMessage(p.text)} known={p.known} /></span>))}
      <CoverageBadge level={r.coverage} reasons={[r.coverageReason, r.directionReason]} />
    </li>
  );
}

function LoadRow({ r }: { r: InterfaceRow }) {
  useLanguage();
  const pct = r.utilizationPct;
  return (
    <li className="wifi-row">
      <span className="wifi-row__title">{routerName(r.routerId)} · {pointLabel(r)}</span>
      <span>{tr("m_41047771608c")}<V text={fmtPct(pct, 1)} known={pct !== null} reason={r.utilizationReason} /></span>
      <span className="wifi-muted">{tr("m_bdc42286f86c")}{r.linkMbps === null ? DASH : `${fmtCount(r.linkMbps)} Mbit/s`}</span>
      {pct !== null && (
        <span className={`trf-bar${pct >= 80 ? ' trf-bar--warn' : ''}`} style={{ flex: '1 1 100%' }} aria-hidden="true">
          <span className="trf-bar__fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </span>
      )}
    </li>
  );
}

export function TalkerPreview({ list }: { list: TalkerList }) {
  useLanguage();
  if (!list.rows.length) {
    return <Unknown text={`${DASH} ${reasonText(list.reason ?? 'no_data_for_window')}`} />;
  }
  return (
    <ol className="wifi-rows">
      {list.rows.map(r => (
        <li key={r.pointId} className="wifi-row">
          <span className="wifi-row__title">{r.rank ?? DASH}. {r.clientRef ? clientLabel(r.clientRef) : pointLabel(r)}</span>
          <span>{talkerValue(list.metric, r.value)}</span>
          <span className="wifi-muted">{routerName(r.routerId)}</span>
        </li>
      ))}
    </ol>
  );
}

export function TrafficOverview({ overview: o }: { overview: Overview }) {
  useLanguage();
  const tiles = overviewTiles(o);
  return (
    <>
      {o.status === 'not_ready' && <NotReadyNotice reasons={o.reasons} />}
      <div className="wifi-kpis">
        {translateMessage(tiles.map(t => (
          <div key={t.name} className="wifi-kpi">
            <span className="wifi-kpi__name">{t.name}</span>
            <span className="wifi-kpi__value">{translateMessage(t.known ? t.text : <Unknown text={translateMessage(t.text)} />)}</span>
            {t.sub && <span className="wifi-kpi__sub">{t.sub}</span>}
          </div>
        )))}
      </div>
      <div className="cfg-hint">{UNKNOWN_RULE}</div>

      <SectionBox title={tr("m_5f14cc6f148a")} hint={tr("m_164632335834")}>
        {o.wan.length ? <ul className="wifi-rows">{o.wan.map(r => <RateRowView key={r.pointId} r={r} />)}</ul>
          : <Unknown text="— kein WAN-Messpunkt erfasst" />}
      </SectionBox>

      <SectionBox title={tr("m_7757d216de3f")} hint={tr("m_ebbd46881ec2")}>
        {translateMessage(o.wan24h.length ? (
          <ul className="wifi-cards">
            {translateMessage(o.wan24h.map(w => (
              <li key={w.pointId} className="wifi-card">
                <div className="wifi-card__head">
                  <span className="wifi-card__title">{routerName(w.routerId)}{tr("m_ba0d83367bee")}</span>
                  <CoverageBadge level={w.coverage} />
                </div>
                {translateMessage(windowFacts(w).map(f => <Fact key={f.name} name={f.name}><V text={translateMessage(f.text)} known={f.known} /></Fact>))}
                <Fact name="Zeitabdeckung">{w.timeCoverage === null ? <Unknown text={DASH} /> : fmtPct(w.timeCoverage * 100, 0)}</Fact>
                {w.reasons.length > 0 && <div className="wifi-muted">{reasonsText(w.reasons)}</div>}
              </li>
            )))}
          </ul>
        ) : <Unknown text="— kein WAN-Verlauf" />)}
      </SectionBox>

      <SectionBox title={tr("m_fe0880dd803a")}>
        {o.coverage ? (
          <div className="trf-grid">
            <Fact name="Messpunkte">{fmtCount(o.coverage.points)}</Fact>
            <Fact name="vollständig">{fmtCount(o.coverage.full)}</Fact>
            <Fact name="teilweise">{fmtCount(o.coverage.partial)}</Fact>
            <Fact name="geschätzt">{fmtCount(o.coverage.estimated)}</Fact>
            <Fact name="nicht verfügbar / unbekannt">{fmtCount(o.coverage.unavailable)} / {fmtCount(o.coverage.unknown)}</Fact>
          </div>
        ) : <Unknown text={DASH} />}
        {o.coverage && o.coverage.reasons.length > 0 && (
          <ul className="wifi-rows">
            {o.coverage.reasons.map(r => <li key={r.code} className="wifi-row"><span className="wifi-row__title">{reasonText(r.code)}</span><span>{fmtCount(r.count)}{tr("m_9da1fc6e5d02")}</span></li>)}
          </ul>
        )}
        {o.drops.length > 0 && (
          <div className="wifi-muted">{tr("m_90ebb84f0ba8")}{o.drops.map(d => `${reasonText(d.code)} ${fmtCount(d.count)}`).join(' · ')}</div>
        )}
      </SectionBox>

      <SectionBox title={tr("m_0b1bf773b70d")} hint={tr("m_8a2d8669eeb5")}>
        {o.interfaces.length ? <ul className="wifi-rows">{o.interfaces.map(r => <LoadRow key={r.pointId} r={r} />)}</ul>
          : <Unknown text="— keine Schnittstelle erfasst" />}
      </SectionBox>

      <SectionBox title={tr("m_38df09af6f10")}>
        {o.talkersTop ? <TalkerPreview list={o.talkersTop} /> : <Unknown text={DASH} />}
      </SectionBox>

      {o.anomalies && (
        <SectionBox title={tr("m_868034b1d94e")}>
          <ul className="wifi-rows">
            {o.anomalies.families.map(f => (
              <li key={f.family} className="wifi-row">
                <span className="wifi-row__title">{FAMILY_LABEL[f.family] ?? f.family}</span>
                <ShownBadge shown={sourceStateView(f.state)} />
                {f.reason && <span className="wifi-muted">{reasonText(f.reason)}</span>}
              </li>
            ))}
          </ul>
        </SectionBox>
      )}

      <SectionBox title={tr("m_674cdde0a7d0")} hint={tr("m_31c82a8b938b")}>
        <SourceList sources={o.correlationSources} />
      </SectionBox>
      <SectionBox title="Flow-Quellen">
        <SourceList sources={o.flowSources} />
      </SectionBox>

      <SectionBox title={tr("m_065d8e6c0bf7")}>
        {o.routers.length ? (
          <ul className="wifi-rows">
            {o.routers.map(r => (
              <li key={r.routerId} className="wifi-row">
                <span className="wifi-row__title">{routerName(r.routerId)}</span>
                <span>{tr("m_9127a0789b7a")}{fmtCount(r.devices)}</span>
                <span>{tr("m_076c6c913d1a")}{fmtCount(r.stations)}</span>
                <span>{tr("m_e1db2c170c0f")}{fmtCount(r.conntrackCount)}</span>
                {devicesOmittedText(r.devicesOmitted) && (
                  <span className="wifi-muted">{devicesOmittedText(r.devicesOmitted)}</span>
                )}
              </li>
            ))}
          </ul>
        ) : <Unknown text="— noch kein Router abgefragt" />}
      </SectionBox>

      {o.history && (
        <SectionBox title={tr("m_867e47b9743e")}>
          <Fact name="Profil">{o.history.profile === 'standard' ? tr("m_5a61123681b4") : o.history.profile === 'compact' ? tr("m_e7cc39b47178") : <Unknown text={DASH} />}</Fact>
          <Fact name="Feine Daten">{o.history.fineBytes === null ? <Unknown text="— noch nicht gespeichert" /> : fmtBytes(o.history.fineBytes)}</Fact>
          <Fact name="Grobe Daten">{o.history.coarseBytes === null ? <Unknown text="— noch nicht gespeichert" /> : fmtBytes(o.history.coarseBytes)}</Fact>
          <div className="cfg-hint">{utcDayNote(o.generatedAt)}</div>
        </SectionBox>
      )}
      <div className="wifi-muted">{tr("m_e33be3557fc0")}{formatTs(o.generatedAt)}</div>
    </>
  );
}
