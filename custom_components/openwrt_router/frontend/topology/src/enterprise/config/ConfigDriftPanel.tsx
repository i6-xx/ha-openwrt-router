import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigDriftPanel — drift report of one router (R9): counts, comparison,
 * baseline; "Drift jetzt prüfen" (R10), "Bestätigen" / "Als bekannt
 * markieren" (R11) and "Unterschiede ansehen" (opens the diff baseline →
 * live). Loaded with the detail; no background polling.
 */

import { useState } from 'react';
import {
	COMPARISON_LABEL,
	DRIFT_STATE_LABEL,
	formatTime,
	isDriftOpen,
	label,
	sanitizeNote,
} from './configLogic.ts';
import type { ConfigApi, DriftAckChoice, DriftState } from './configTypes';
import { Badge, ErrorBox, Spinner } from './configUi';

export function ConfigDriftPanel({ api, routerId, drift, enabled, readOnly, onChanged, onShowDiff }: {
  api: ConfigApi;
  routerId: string;
  drift: DriftState | null;
  enabled: boolean;
  readOnly: boolean;
  onChanged: (d: DriftState) => void;
  onShowDiff: (baselineBackupId: string) => void;
}) {
  useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState('');
  const report = drift?.report ?? null;
  const open = isDriftOpen(drift);

  const run = async (what: string, fn: () => Promise<DriftState>) => {
    setBusy(what);
    setError(null);
    try {
      onChanged(await fn());
      setNote('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const ack = (state: DriftAckChoice) => {
    if (!report?.driftId) return;
    const id = report.driftId;
    void run(state, () => api.driftAck(routerId, id, state, sanitizeNote(note) || undefined));
  };

  return (
    <div className="cfg-stack">
      <div className="diag-kv">
        <span>{tr("m_3c0937fd0ac6")}<Badge tone={open ? 'critical' : 'muted'}>{label(DRIFT_STATE_LABEL, drift?.state ?? 'unknown')}</Badge></span>
        {report && (
          <>
            <span className={report.criticalCount ? 'cfg-text-critical' : ''}><b>{report.criticalCount}</b>{tr("m_4867c2e6d1e0")}</span>
            <span className={report.unknownCount ? 'cfg-text-warn' : ''}><b>{report.unknownCount}</b>{tr("m_765f73ac6328")}</span>
            <span>{tr("m_d18eb7915a48")}{label(COMPARISON_LABEL, report.comparison)}</span>
            <span>{tr("m_439a44c89411")}{formatTime(report.checkedAt)}</span>
          </>
        )}
      </div>
      {!report && <div className="cfg-empty">{tr("m_81da88574ca9")}</div>}
      {report && report.comparison !== 'complete' && (
        <div className="cfg-hint">{tr("m_26ac9d6cf816")}</div>
      )}
      {open && (
        <label className="diag-field diag-field--block">
          <span className="diag-field__label">{tr("m_8c8385cf9dff")}</span>
          <input value={note} maxLength={200} onChange={e => setNote(e.target.value)} spellCheck={false} />
        </label>
      )}
      <div className="diag-actions">
        <button type="button" className="diag-btn cfg-btn" disabled={busy !== null || readOnly || !enabled}
          onClick={() => void run('check', () => api.driftCheck(routerId))}>
          {tr("m_f0c706fc8833")}</button>
        {report?.baselineBackupId && (
          <button type="button" className="diag-btn cfg-btn" onClick={() => onShowDiff(report.baselineBackupId as string)}>
            {tr("m_85dfed5b088a")}</button>
        )}
        {open && report?.driftId && (
          <>
            <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={busy !== null || readOnly}
              onClick={() => ack('acknowledged')}>
              {tr("m_15b63b4de303")}</button>
            <button type="button" className="diag-btn cfg-btn" disabled={busy !== null || readOnly}
              title={tr("m_2b8d57e2578b")}
              onClick={() => ack('known')}>
              {tr("m_5146ebd0d71f")}</button>
          </>
        )}
      </div>
      {busy === 'check' && <Spinner text="Konfiguration wird vom Router gelesen und verglichen …" />}
      <ErrorBox error={translateMessage(error)} />
      {drift && drift.acks.length > 0 && (
        <ul className="cfg-list">
          {drift.acks.map((a, i) => (
            <li key={`${a.driftId}-${i}`}>
              {label(DRIFT_STATE_LABEL, a.state)} {formatTime(a.at)}{a.mine ? tr("m_fd8aa6187e14") : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
