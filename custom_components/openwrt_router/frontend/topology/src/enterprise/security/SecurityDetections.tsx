import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecurityDetections — availability of every detection (verfügbar /
 * eingeschränkt / nicht verfügbar) with reason, missing source and the
 * "Format unbestätigt" mark where the backend reports it, plus the state of
 * the off-router log path and the data sources per router.
 *
 * A detection that is not available says nothing about the network: it is
 * blind, not clean.
 */

import {
	LOG_PATH_LABEL,
	SOURCE_AVAILABILITY_LABEL,
	SOURCE_AVAILABILITY_TONE,
	detectionLabel,
	detectionNotes,
	detectionTitle,
	detectionTone,
	fleetText,
	formatRelativeTs,
	formatTs,
	label,
	rateLimitedText,
	reasonText,
	shortId,
	sourceName,
} from './securityLogic.ts';
import type { DetectionsView, LogPathView, SecurityApi, SourceStatus } from './securityTypes';
import { ErrorBox, Fact, Notice, SectionBox, Skeleton, ToneBadge, Unknown, useResource } from './securityUi';

function SourceLine({ s, now }: { s: SourceStatus; now: number }) {
  useLanguage();
  // Fleet status of the log path: the same "von N von M Routern" as the coverage list.
  const fleet = fleetText(s.fleet);
  return (
    <li className="sec-source">
      <span className="sec-source__name">{sourceName(s.source)}</span>
      <ToneBadge tone={SOURCE_AVAILABILITY_TONE[s.availability] ?? 'muted'}>
        {SOURCE_AVAILABILITY_LABEL[s.availability] ?? tr("m_276ffa1fb4f9")}
      </ToneBadge>
      {fleet && <span className="cfg-hint">{fleet}</span>}
      {s.reason && s.reason !== 'ok' && <span className="cfg-hint">{reasonText([s.reason])}</span>}
      {s.lastOk !== null && <span className="cfg-hint" title={formatTs(s.lastOk)}>{tr("m_c648a1131df3")}{formatRelativeTs(s.lastOk, now)}</span>}
    </li>
  );
}

function LogPathCard({ view, now }: { view: LogPathView; now: number }) {
  useLanguage();
  const r = view.receiver;
  const limited = rateLimitedText(view.rateLimitedRouters);
  return (
    <SectionBox
      title="Log-Pfad"
      hint={tr("m_cc09c2af192a")}
    >
      <Fact name="Einstellung">{view.setting ? label(LOG_PATH_LABEL, view.setting) : <Unknown />}</Fact>
      {view.setting === 'syslog' && (
        <Fact name="Syslog-Empfänger">
          {r === null || r.listening === null
            ? <Unknown />
            : r.listening
              ? <>{tr("m_1c335ba57305")}{r.port ?? '?'}{r.senders !== null ? tr("m_287662b874b1", { p0: r.senders }) : ''}</>
              : <>{tr("m_f988042e3f24")}{r.reason ? `: ${reasonText([r.reason])}` : ''}</>}
        </Fact>
      )}
      {limited && <Notice tone="warn">{limited}</Notice>}
      {view.status.length > 0 && <ul className="sec-sources-list">{view.status.map(s => <SourceLine key={s.source} s={s} now={now} />)}</ul>}
    </SectionBox>
  );
}

export function SecurityDetections({ api, now, rev }: { api: SecurityApi; now: number; rev: number }) {
  useLanguage();
  const res = useResource<DetectionsView>(() => api.detections(), true, rev);
  const view = res.data;

  if (view === null) {
    return res.error !== null ? <ErrorBox error={res.error} onRetry={res.reload} /> : <Skeleton rows={5} />;
  }
  const routers = Object.entries(view.sources);

  return (
    <div className="cfg-stack">
      {res.error !== null && <ErrorBox error={res.error} onRetry={res.reload} />}
      <SectionBox
        title={tr("m_6d0ce84e0116")}
        hint={tr("m_4f63c5228020")}
      >
        {view.detections.length === 0 && <div className="cfg-hint">{tr("m_b7ce659c304c")}</div>}
        <ul className="sec-rows">
          {view.detections.map(d => {
            const notes = detectionNotes(d);
            return (
              <li key={d.id} className="sec-row">
                <div className="sec-row__main">
                  <ToneBadge tone={detectionTone(d)}>{detectionLabel(d)}</ToneBadge>
                  <span className="sec-row__title">{detectionTitle(d.id)}</span>
                  {d.formatUnconfirmed && <ToneBadge tone="warn">{tr("m_d2a997dc9bd6")}</ToneBadge>}
                </div>
                {d.reason.length > 0 && d.availability !== 'available' && (
                  <div className="cfg-hint">{tr("m_8446867dbbc4")}{reasonText(d.reason)}</div>
                )}
                {d.missing.length > 0 && (
                  <div className="cfg-hint">{tr("m_440133c1abfe")}{d.missing.map(sourceName).join(', ')}</div>
                )}
                {notes.length > 0 && (
                  <ul className="cfg-list cfg-list--warn">{notes.map(n => <li key={n}>{n}</li>)}</ul>
                )}
              </li>
            );
          })}
        </ul>
      </SectionBox>

      <LogPathCard view={view.logPath} now={now} />

      <SectionBox title={tr("m_ec465b1a31ca")}>
        {routers.length === 0 && (
          <Notice tone="warn">{tr("m_05c96eb1d99d")}</Notice>
        )}
        {routers.map(([rid, list]) => (
          <details key={rid} className="sec-details">
            <summary><span className="diag-mono">{shortId(rid)}</span> ({list.length}{tr("m_a7b855b904d3")}</summary>
            <ul className="sec-sources-list">{list.map(s => <SourceLine key={s.source} s={s} now={now} />)}</ul>
          </details>
        ))}
      </SectionBox>
    </div>
  );
}
