import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * DiagOverview — quality score with coverage, active findings, module state,
 * last run, and the diagnosis chain per measurement point (Home Assistant and
 * every router): Router → Gateway → WAN → Internet → DNS.
 *
 * Unknown / not measured is shown with its own neutral style and text; the
 * score always carries its coverage.
 */

import React from 'react';
import {
	chainChips, findingView, formatAge, formatMs, formatPct, formatTs, moduleView,
	pointName,
	pointScoreView,
	pointStateView, scoreView,
} from './diagnosticsLogic.ts';
import type { Overview, PointView } from './diagnosticsTypes';
import { ChainRow, Fact, SectionBox, ToneBadge, Unknown } from './diagUi';

function Kpi({ name, tone, children, sub }: { name: string; tone?: string; children: React.ReactNode; sub?: React.ReactNode }) {
  useLanguage();
  return (
    <div className="dg-kpi">
      <span className="dg-kpi__name">{translateMessage(name)}</span>
      <span className={`dg-kpi__value${tone ? ` dg-tone-${tone}` : ''}`}>{children}</span>
      {sub && <span className="dg-kpi__sub">{translateMessage(sub)}</span>}
    </div>
  );
}

function PointCard({ point }: { point: PointView }) {
  useLanguage();
  const name = point.kind === 'ha' ? tr("m_2a366abb0cd4") : pointName(point.id);
  const state = pointStateView(point);
  const finding = findingView(point.finding);
  const score = point.kind === 'router' ? pointScoreView(point.score) : null;
  return (
    <li className="dg-point">
      <div className="dg-point__head">
        <span className="dg-point__name">{name}</span>
        <ToneBadge tone={state.tone}>{state.label}</ToneBadge>
        {point.settling && <ToneBadge tone="info">{tr("m_55544d62363e")}</ToneBadge>}
        {state.reasonText && state.tone === 'muted' && <span className="dg-muted">{state.reasonText}</span>}
      </div>
      <ChainRow chips={chainChips(point.chain)} label={`Diagnosekette ${name}`} />
      {translateMessage(finding ? (
        <div className="dg-finding">
          <ToneBadge tone={finding.tone}>{translateMessage(finding.text)}</ToneBadge>
          {finding.causeText && (
            <span className="dg-muted">{tr("m_ec9c8b407993")}<span className={`dg-tone-${finding.causeTone}`}>{finding.causeText}</span></span>
          )}
          {finding.unmeasuredText && <span className="dg-muted">{finding.unmeasuredText}</span>}
          {finding.recommendation && <span className="dg-finding__rec">{finding.recommendation}</span>}
        </div>
      ) : (
        <div className="dg-finding"><Unknown text="Noch keine Aussage (kein Befund geliefert)" /></div>
      ))}
      <div className="dg-point__meta">
        {score && (
          <span>
            {tr("m_307194306d22")}{score.value === null ? <Unknown text="keine Bewertung" /> : <span className={`dg-tone-${score.tone}`}>{score.value}</span>}
            {' · '}{score.coverageText}{score.low && score.value !== null ? tr("m_d1f58fa0fc9c") : ''}
          </span>
        )}
        {point.restarts24h !== null && <span>{tr("m_0a394fe3e152")}{point.restarts24h}</span>}
        {point.downInterfaces !== null && point.downInterfaces > 0 && <span>{tr("m_b158632a016a")}{point.downInterfaces}</span>}
      </div>
    </li>
  );
}

export function DiagOverview({ overview, nowMs }: { overview: Overview; nowMs: number }) {
  useLanguage();
  const module = moduleView(overview.state, overview.reasons);
  const fleet = overview.fleet;
  const score = scoreView(fleet);
  const lastTs = overview.lastRun?.ts ?? null;
  const age = formatAge(lastTs, nowMs);
  const points: PointView[] = [...(overview.ha ? [overview.ha] : []), ...overview.routers];

  return (
    <div className="cfg-stack">
      <div className="dg-kpis">
        <Kpi name="Qualitätswert" tone={score.tone}
          sub={<>{score.coverageText}{score.note ? ` – ${score.note}` : ''}</>}>
          {translateMessage(score.value === null ? <Unknown text={translateMessage(score.text)} /> : <>{score.value}<span className="dg-kpi__max"> / 100</span></>)}
        </Kpi>
        <Kpi name="Aktive Befunde" sub={fleet && fleet.routersUnknown ? tr("m_641abeefa942", { p0: fleet.routersUnknown }) : undefined}>
          {fleet === null || fleet.findingsActive === null ? <Unknown /> : fleet.findingsActive}
        </Kpi>
        <Kpi name="Modul" tone={module.tone} sub={module.reasons.length > 0 ? module.reasons.join(' · ') : undefined}>
          {module.label}
        </Kpi>
        <Kpi name="Letzte Messung" sub={lastTs !== null && overview.lastRun?.probes !== null ? `${overview.lastRun?.probes} Messungen` : undefined}>
          {lastTs === null ? <Unknown text="noch keine" /> : <>{formatTs(lastTs)}{age ? <span className="dg-kpi__max"> ({age})</span> : null}</>}
        </Kpi>
      </div>

      {fleet && (
        <SectionBox title={tr("m_8ea637627002")} hint={tr("m_fbf843506606")}>
          <Fact name="Latenz">{formatMs(fleet.haLatencyMs)}</Fact>
          <Fact name="Paketverlust (24 Std.)">{formatPct(fleet.haLossPct)}</Fact>
          <Fact name="DNS-Antwortzeit">{formatMs(fleet.dnsMs)}</Fact>
        </SectionBox>
      )}

      <SectionBox title={tr("m_de00fb40e2e0")} hint={tr("m_5e8c214e74d1")}>
        {points.length === 0
          ? <Unknown text="Noch keine Messpunkte vorhanden" />
          : <ul className="dg-points">{points.map(p => <PointCard key={`${p.kind}-${p.id}`} point={p} />)}</ul>}
      </SectionBox>
    </div>
  );
}
