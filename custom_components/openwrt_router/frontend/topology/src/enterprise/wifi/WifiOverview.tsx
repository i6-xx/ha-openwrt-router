import { localized, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiOverview — health score of the network, module state (off /
 * not_ready / ready) with its reasons, monitoring coverage, counts, and one
 * line per router. Off explains how to switch RF on; not_ready never reads
 * as an all-clear; a score is shown only while ready.
 */

import React from 'react';
import {
	DASH, OFF_HINT, fmtNum, fmtShare, formatTs, healthView, overviewCounts, reasonText, routerLabel, statusView,
} from './wifiLogic.ts';
import type { Overview, RouterRow } from './wifiTypes';
import { Fact, Notice, SectionBox, ToneBadge, Unknown } from './wifiUi';

const READ_LABEL: Record<string, string> = localized({
  get_status: 'Kanalauslastung (hostapd)',
  assoclist: 'Client-Zähler (assoclist)',
  freqlist: 'Kanalliste',
  txpowerlist: 'Sendeleistungsliste',
  survey: 'Survey',
});

function Kpi({ name, tone, sub, children }: { name: string; tone?: string; sub?: React.ReactNode; children: React.ReactNode }) {
  useLanguage();
  return (
    <div className="wifi-kpi">
      <span className="wifi-kpi__name">{translateMessage(name)}</span>
      <span className={`wifi-kpi__value${tone ? ` wifi-tone-${tone}` : ''}`}>{children}</span>
      {sub && <span className="wifi-kpi__sub">{translateMessage(sub)}</span>}
    </div>
  );
}

export function OffNotice() {
  useLanguage();
  return (
    <Notice tone="info">
      <strong>{tr("m_54099520eba8")}</strong> {OFF_HINT}
    </Notice>
  );
}

export function NotReadyNotice({ reasons }: { reasons: string[] }) {
  useLanguage();
  return (
    <Notice tone="warn">
      <strong>{tr("m_677f36d49dae")}</strong>{' '}
      {reasons.length > 0 ? `Grund: ${reasons.join(' · ')}.` : tr("m_f55f15101033")}{' '}
      {tr("m_46c092cb8bcd")}</Notice>
  );
}

function RouterLine({ row, status }: { row: RouterRow; status: Overview['status'] }) {
  useLanguage();
  const health = healthView(row.health, status);
  return (
    <li className="wifi-card">
      <div className="wifi-card__head">
        <span className="wifi-card__title">{routerLabel(row.routerId)}</span>
        <ToneBadge tone={row.status === 'ok' ? 'info' : row.status === null ? 'muted' : 'warn'}>
          {row.status ? reasonText(row.status) : tr("m_cc3e2fbf72f3", { p0: DASH })}
        </ToneBadge>
        {row.enabled === false && <ToneBadge tone="muted">{tr("m_2337c37f0721")}</ToneBadge>}
      </div>
      {row.reason && <Fact name="Grund">{reasonText(row.reason)}</Fact>}
      <Fact name="Health Score">
        {translateMessage(health.value === null ? <Unknown text={translateMessage(health.text)} /> : <span className={`wifi-tone-${health.tone}`}>{translateMessage(health.text)}</span>)}
      </Fact>
      <Fact name="Radios">{row.radios === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : fmtNum(row.radios)}</Fact>
      <Fact name="Zusätzliche Abfragen">
        {row.reads.length > 0 ? row.reads.map(r => READ_LABEL[r] ?? r).join(', ') : tr("m_85f1839e6d97")}
        {row.everyNPolls !== null && row.reads.length > 0 ? tr("m_e7660266a52e", { p0: fmtNum(row.everyNPolls) }) : ''}
      </Fact>
      <Fact name="Letzte Abfrage">{row.lastPollAt === null ? <Unknown text={tr("m_2afdb806be5a", { p0: DASH })} /> : formatTs(row.lastPollAt)}</Fact>
    </li>
  );
}

export function WifiOverview({ overview }: { overview: Overview }) {
  useLanguage();
  const st = statusView(overview.status, overview.reasons);
  if (overview.status === 'off') return <OffNotice />;
  const health = healthView(overview.networkHealth, overview.status);
  return (
    <div className="cfg-stack">
      {overview.status === 'not_ready' && <NotReadyNotice reasons={st.reasons} />}
      {overview.status === null && (
        <Notice tone="warn">{tr("m_1ba8f56bebb8")}</Notice>
      )}
      <div className="wifi-kpis">
        <Kpi name="Health Score" tone={health.value === null ? undefined : health.tone} sub={health.note}>
          {translateMessage(health.value === null ? <Unknown text={translateMessage(health.text)} /> : health.text)}
        </Kpi>
        <Kpi name="Zustand" sub={st.reasons.length > 0 ? `Grund: ${st.reasons.join(' · ')}` : undefined}>
          {st.label}
        </Kpi>
        <Kpi name="Überwachungsabdeckung" sub="Anteil der Messwerte, die die Radios wirklich liefern">
          {overview.monitoringCoverage === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : fmtShare(overview.monitoringCoverage)}
        </Kpi>
      </div>
      <SectionBox title={tr("m_574ff692ac4e")}>
        {translateMessage(overviewCounts(overview).map(c => (
          <Fact key={c.name} name={c.name}>{translateMessage(c.known ? c.text : <Unknown text={translateMessage(c.text)} />)}</Fact>
        )))}
      </SectionBox>
      <SectionBox title={tr("m_065d8e6c0bf7")} hint={tr("m_8c56b292d54a")}>
        {overview.routers.length === 0
          ? <Unknown text={tr("m_d79ac77e7b19", { p0: DASH })} />
          : <ul className="wifi-cards">{overview.routers.map(r => <RouterLine key={r.routerId} row={r} status={overview.status} />)}</ul>}
      </SectionBox>
    </div>
  );
}
