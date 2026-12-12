import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecurityOverview — health score, active / critical findings, unknown
 * devices, coverage of the data sources and the current findings.
 *
 * Unknown is never shown as healthy: a null score is "Keine Bewertung
 * möglich", counts that cannot be trusted are "unbekannt", and "no findings"
 * is accompanied by the coverage so it is not read as "all clear". Not ready
 * (no module key: nothing is recorded) is "Nicht bereit", never "keine
 * Hinweise" and never green.
 */

import React from 'react';
import {
	ASSESSMENT_LABEL,
	CATEGORY_LABEL,
	FACTOR_LABEL,
	LOG_PATH_LABEL,
	SEVERITY_LABEL,
	SEVERITY_TONE,
	STATUS_LABEL,
	STATUS_TONE,
	coverageFleetText,
	devicesObserved,
	factorText,
	flaggedDeviceCount,
	formatRelativeTs,
	incidentCounts,
	isActiveIncident,
	label,
	limitLines,
	rateLimitedText,
	reasonText,
	scoreReasonText,
	scoreView,
	shortId,
	sourceName,
	unknownDeviceCount,
} from './securityLogic.ts';
import type { Coverage, Overview } from './securityTypes';
import { Fact, SectionBox, ToneBadge, Unknown } from './securityUi';

const MAX_LISTED = 20;

function Kpi({ name, value, sub, tone }: { name: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }) {
  useLanguage();
  return (
    <div className="sec-kpi">
      <div className="sec-kpi__name">{translateMessage(name)}</div>
      <div className={`sec-kpi__value${tone ? ` sec-tone-${tone}` : ''}`}>{value}</div>
      {sub && <div className="sec-kpi__sub">{translateMessage(sub)}</div>}
    </div>
  );
}

function ScoreCard({ overview }: { overview: Overview }) {
  useLanguage();
  const view = scoreView(overview.score, overview.ready);
  const reason = scoreReasonText(overview.score.reason);
  return (
    <SectionBox title="Sicherheits-Bewertung">
      <div className="sec-score">
        <div className={`sec-score__value sec-tone-${view.tone}${view.known ? '' : ' sec-score__value--text'}`}>
          {view.headline}
          {view.known && <span className="sec-score__max"> / 100</span>}
        </div>
        <div className="sec-score__text">
          {view.note && <div>{view.note}</div>}
          {reason && <div className="cfg-hint">{reason}</div>}
          <div className="cfg-hint">
            {tr("m_fa2ac79da15f")}</div>
        </div>
      </div>
      {translateMessage(overview.score.factors.length > 0 && (
        <details className="sec-details">
          <summary>{tr("m_5ae4da3e3e17")}</summary>
          <ul className="sec-factors">
            {translateMessage(overview.score.factors.map(f => {
              const t = factorText(f);
              return (
                <li key={f.id} className="sec-factor">
                  <span className="sec-factor__name">{label(FACTOR_LABEL, f.id)}</span>
                  <span className={`sec-tone-${t.tone}`}>{translateMessage(t.text)}</span>
                  {f.limitations.length > 0 && (
                    <span className="cfg-hint sec-factor__note">{tr("m_89bc13dd69fa")}{reasonText(f.limitations)}</span>
                  )}
                  {!f.assessable && f.missing.length > 0 && (
                    <span className="cfg-hint sec-factor__note">{tr("m_440133c1abfe")}{f.missing.map(sourceName).join(', ')}</span>
                  )}
                </li>
              );
            }))}
          </ul>
        </details>
      ))}
    </SectionBox>
  );
}

function CoverageCard({ overview }: { overview: Overview }) {
  useLanguage();
  const { coverage } = overview;
  const value = coverage.value;
  return (
    <SectionBox title={tr("m_a318c0a6b6ce")} hint={tr("m_ed834fa51150")}>
      <div className="sec-coverage">
        {value === null ? (
          <Unknown text="Abdeckung unbekannt" />
        ) : (
          <>
            <div className="sec-bar" role="img" aria-label={`Abdeckung ${value} Prozent`}>
              <div className="sec-bar__fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
            </div>
            <span className="sec-coverage__pct">{value} %</span>
          </>
        )}
      </div>
      <div className="sec-sources">
        <SourceGroup title={tr("m_e5b90a71f680")} tone="ok" sources={coverage.available} coverage={coverage} empty="keine" />
        <SourceGroup title={tr("m_d9075b29ee27")} tone="warn" sources={coverage.stale} coverage={coverage} empty="keine" />
        <SourceGroup title={tr("m_5db96a2a9332")} tone="muted" sources={coverage.missing} coverage={coverage} empty="keine" />
      </div>
      {overview.logPath.setting !== null && (
        <Fact name="Log-Pfad">{label(LOG_PATH_LABEL, overview.logPath.setting)}</Fact>
      )}
      {rateLimitedText(overview.logPath.rateLimitedRouters) && (
        <div className="cfg-notice cfg-notice--warn">{rateLimitedText(overview.logPath.rateLimitedRouters)}</div>
      )}
    </SectionBox>
  );
}

function LimitsCard({ overview }: { overview: Overview }) {
  useLanguage();
  const lines = limitLines(overview.limits);
  if (lines.length === 0) return null;
  return (
    <SectionBox
      title={tr("m_cbc83e03ba56")}
      hint={tr("m_45a58f7d3a12")}
    >
      {lines.map(l => (
        <Fact key={l.name} name={l.name}><span className={`sec-tone-${l.tone}`}>{l.value}</span></Fact>
      ))}
    </SectionBox>
  );
}

function SourceGroup({ title, tone, sources, coverage, empty }: {
  title: string; tone: string; sources: string[]; coverage: Coverage; empty: string;
}) {
  useLanguage();
  return (
    <div className="sec-sources__group">
      <div className="cfg-subtitle">{title}</div>
      {sources.length === 0
        ? <span className="cfg-hint">{empty}</span>
        : (
          <div className="sec-chips">
            {sources.map(s => {
              // Fleet sources (firewall / DNS log): honest "von N von M Routern".
              const fleet = coverageFleetText(coverage, s);
              return (
                <ToneBadge key={s} tone={tone}>
                  {sourceName(s)}{fleet ? ` (${fleet})` : ''}
                </ToneBadge>
              );
            })}
          </div>
        )}
    </div>
  );
}

export function SecurityOverview({ overview, now, onOpenIncident }: {
  overview: Overview;
  now: number;
  onOpenIncident: (id: string) => void;
}) {
  useLanguage();
  const counts = incidentCounts(overview.incidents);
  // Not ready: nothing is recorded, so counts of hints say nothing (never 0 / "keine").
  const notReady = !overview.ready;
  const observed = devicesObserved(overview.coverage);
  const unknownDevices = observed ? unknownDeviceCount(overview.deviceCounts) : null;
  const flagged = observed ? flaggedDeviceCount(overview.deviceCounts) : null;
  const incomplete = overview.coverage.value === null || overview.coverage.value < 100;
  // No usable source at all: "0 findings" would only mean "nothing is watching".
  const noData = (overview.coverage.value ?? 0) === 0;
  const active = overview.incidents
    .filter(isActiveIncident)
    .sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
  const resolved = overview.incidents.filter(i => !isActiveIncident(i)).length;

  return (
    <div className="cfg-stack">
      <ScoreCard overview={overview} />

      <div className="sec-kpis">
        <Kpi
          name="Aktive Hinweise"
          value={notReady ? <Unknown text="nicht bereit" /> : counts.active === 0 && noData ? <Unknown text="keine Daten" /> : counts.active}
          sub={!notReady && incomplete ? tr("m_70fd4cf61734") : undefined}
        />
        <Kpi
          name="Davon kritisch"
          value={notReady ? <Unknown text="nicht bereit" /> : counts.critical === 0 && noData ? <Unknown text="keine Daten" /> : counts.critical}
          tone={!notReady && counts.critical > 0 ? 'critical' : undefined}
        />
        <Kpi
          name="Unbekannte Geräte"
          value={unknownDevices === null ? <Unknown /> : unknownDevices}
          sub={flagged === null ? tr("m_72338f6d95ee") : tr("m_7af361f41bcd", { p0: flagged })}
          tone={flagged !== null && flagged > 0 ? 'critical' : undefined}
        />
      </div>
      {!notReady && incomplete && counts.active === 0 && (
        <div className="cfg-notice cfg-notice--info">
          {tr("m_05bd33d363ee")}</div>
      )}

      <CoverageCard overview={overview} />

      <SectionBox title={tr("m_725972665260")}>
        {translateMessage(notReady && active.length === 0 ? (
          <div className="cfg-hint">{tr("m_91cb0dbd65a8")}</div>
        ) : active.length === 0 ? (
          <div className="cfg-hint">{tr("m_59f74b79c7d8")}{resolved > 0 ? ` (${resolved} erledigt)` : ''}.</div>
        ) : (
          <ul className="sec-rows">
            {translateMessage(active.slice(0, MAX_LISTED).map(i => (
              <li key={i.id} className="sec-row">
                <div className="sec-row__main">
                  <ToneBadge tone={SEVERITY_TONE[i.severity ?? ''] ?? 'muted'}>{label(SEVERITY_LABEL, i.severity)}</ToneBadge>
                  <span className="sec-row__title">{translateMessage(i.title ?? i.detector ?? i.id)}</span>
                </div>
                <div className="sec-row__meta">
                  <ToneBadge tone={STATUS_TONE[i.status ?? ''] ?? 'muted'}>{label(STATUS_LABEL, i.status)}</ToneBadge>
                  {i.fromLogs && <ToneBadge tone="muted">{tr("m_a32dc8b09dc4")}</ToneBadge>}
                  <span>{label(CATEGORY_LABEL, i.category)}</span>
                  {i.assessment && <span>{label(ASSESSMENT_LABEL, i.assessment)}</span>}
                  {i.routerId && <span className="diag-mono">{shortId(i.routerId)}</span>}
                  <span>{tr("m_0e692f6c60d3")}{formatRelativeTs(i.lastSeen, now)}</span>
                </div>
                <button type="button" className="diag-btn cfg-btn sec-row__action" onClick={() => onOpenIncident(i.id)}>
                  {tr("m_45989de49fb7")}</button>
              </li>
            )))}
          </ul>
        ))}
        {active.length > MAX_LISTED && (
          <div className="cfg-hint">{active.length - MAX_LISTED}{tr("m_1cef73a77a92")}</div>
        )}
      </SectionBox>

      <LimitsCard overview={overview} />
    </div>
  );
}
