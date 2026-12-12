import { localized, subscribeLanguage as onPanelLanguage, t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigApprovalDialog — export of a stored version in explicit steps
 * (plan 7.6): request (R13) → tick "contains all secrets in plain text" →
 * approve (R15) → download (R17). The state machine lives in configLogic
 * (exportReduce); without the tick neither approve nor download is possible.
 * The expiry time of the approval is shown; an expired one is requested anew.
 */

import React, { useEffect, useReducer, useRef } from 'react';
import {
	APPROVAL_STATUS_LABEL,
	REASON_LABEL,
	canApprove,
	canDownload,
	exportApproveOptions,
	exportInit,
	exportReduce,
	formatRelative,
	formatTime,
	isExpired,
	label,
	shortHash,
} from './configLogic.ts';
import type { Approval, ConfigApi, ExportArtifact, Version } from './configTypes';
import { ErrorBox, Notice, Spinner, useClock } from './configUi';

const ARTIFACT_LABEL: Record<ExportArtifact, string> = localized({
  archive: 'Vollarchiv (sysupgrade-Format, .tar.gz)',
  uci: 'UCI-Snapshot (JSON)',
  inventory: 'Bestandsaufnahme (JSON, Pakete und Hardware)',
});

export let PLAINTEXT_WARNING =
  tr("m_11ffb2bf1171")
  + tr("m_f3240d2a5722");
onPanelLanguage(() => {
  PLAINTEXT_WARNING =
    tr("m_11ffb2bf1171")
    + tr("m_f3240d2a5722");
});

export function ConfigExportFlow({ api, version, resume, readOnly, onFinished }: {
  api: ConfigApi;
  version: Version;
  resume?: Approval | null;
  readOnly?: boolean;
  onFinished?: () => void;
}) {
  useLanguage();
  const [state, dispatch] = useReducer(exportReduce, undefined, () =>
    resume ? exportReduce(exportInit(), { type: 'resume', approval: resume }) : exportInit());
  const kinds = version.artifacts.map(a => a.kind).filter((k): k is ExportArtifact => k in ARTIFACT_LABEL);
  const [artifact, setArtifact] = React.useState<ExportArtifact>(kinds.includes('archive') ? 'archive' : kinds[0] ?? 'uci');
  const now = useClock(15_000);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const run = async <T,>(fn: () => Promise<T>, done: (v: T) => void) => {
    try {
      const v = await fn();
      if (alive.current) done(v);
    } catch (error) {
      if (alive.current) dispatch({ type: 'failed', error });
    }
  };

  const request = () => {
    dispatch({ type: 'request' });
    void run(() => api.requestExport(version.backupId, artifact), approval => dispatch({ type: 'requested', approval }));
  };
  const approve = () => {
    const options = exportApproveOptions(state, Date.now());
    if (!state.approval || !options) return;
    const id = state.approval.approvalId;
    dispatch({ type: 'approve' });
    void run(() => api.approve(id, options), approval => dispatch({ type: 'approved', approval }));
  };
  const download = () => {
    if (!state.approval || !canDownload(state, Date.now())) return;
    const id = state.approval.approvalId;
    dispatch({ type: 'download' });
    void run(() => api.download(id), r => { dispatch({ type: 'downloaded', filename: r.filename }); onFinished?.(); });
  };
  const reject = () => {
    if (!state.approval) return;
    const id = state.approval.approvalId;
    void run(() => api.reject(id), () => dispatch({ type: 'reset' }));
  };

  const a = state.approval;
  const expired = isExpired(a, now);

  return (
    <div className="cfg-stack">
      <div className="diag-kv">
        <span>{tr("m_92b2c95e99f0")}<b>{formatTime(version.createdAt)}</b></span>
        <span>{label(REASON_LABEL, version.reason)}</span>
        <span className="diag-mono">{shortHash(version.sha256)}</span>
      </div>
      <Notice tone="error"><strong>{tr("m_eec4abb62320")}</strong> {PLAINTEXT_WARNING}</Notice>

      {(state.step === 'idle' || (state.step === 'failed' && state.renew)) && (
        <>
          {kinds.length > 1 && (
            <fieldset className="diag-fieldset">
              <legend>{tr("m_3cc46559245d")}</legend>
              {kinds.map(k => (
                <label key={k} className="diag-check cfg-radio">
                  <input type="radio" name="cfg-artifact" checked={artifact === k} onChange={() => setArtifact(k)} />
                  {ARTIFACT_LABEL[k]}
                </label>
              ))}
            </fieldset>
          )}
          <div className="cfg-steps-note">{tr("m_7853745b257a")}</div>
          <div className="diag-actions">
            <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={readOnly} onClick={request}>
              {state.renew ? tr("m_36f8346a33eb") : tr("m_6b7ecbd986f9")}
            </button>
          </div>
        </>
      )}

      {state.step === 'requesting' && <Spinner text="Antrag wird angelegt …" />}
      {state.step === 'approving' && <Spinner text="Wird freigegeben …" />}
      {state.step === 'downloading' && <Spinner text="Datei wird geladen …" />}

      {a && (state.step === 'requested' || state.step === 'approved') && (
        <>
          <div className="diag-kv">
            <span>{tr("m_d6f83411f84b")}<span className="diag-mono">{shortHash(a.approvalId)}</span></span>
            <span>{label(APPROVAL_STATUS_LABEL, a.status)}</span>
            <span className={expired ? 'cfg-text-critical' : ''}>
              {expired ? tr("m_842f207c8543") : tr("m_f969422599bb", { p0: formatTime(a.expiresAt), p1: formatRelative(a.expiresAt, now) })}
            </span>
          </div>
          <div className="cfg-steps-note">
            {state.step === 'requested' ? tr("m_752b185ab1ab") : 'Schritt 3 von 3: herunterladen.'}
          </div>
          <label className="diag-check cfg-confirm">
            <input type="checkbox" checked={state.acknowledged}
              onChange={e => dispatch({ type: 'acknowledge', value: e.target.checked })} />
            {tr("m_cd81b6f999ef")}</label>
          <div className="diag-actions">
            {state.step === 'requested' && (
              <button type="button" className="diag-btn diag-btn--primary cfg-btn"
                disabled={readOnly || !canApprove(state, now)} onClick={approve}>
                {tr("m_4bdc1659681c")}</button>
            )}
            {state.step === 'approved' && (
              <button type="button" className="diag-btn diag-btn--primary cfg-btn"
                disabled={!canDownload(state, now)} onClick={download}>
                {tr("m_b3025b16bfa6")}</button>
            )}
            <button type="button" className="diag-btn cfg-btn" onClick={reject}>{tr("m_394852835fc5")}</button>
            {expired && (
              <button type="button" className="diag-btn cfg-btn" onClick={() => { dispatch({ type: 'reset' }); }}>
                {tr("m_36f8346a33eb")}</button>
            )}
          </div>
        </>
      )}

      {state.step === 'done' && (
        <Notice tone="ok">
          {tr("m_6c74b24b95d8")}<span className="diag-mono">{state.filename}</span>{tr("m_b76fb53cb181")}</Notice>
      )}

      {state.step === 'failed' && (
        <>
          <ErrorBox error={state.error} />
          {!state.renew && (
            <div className="diag-actions">
              <button type="button" className="diag-btn cfg-btn" onClick={() => dispatch({ type: 'reset' })}>{tr("m_fd38cdf3796a")}</button>
            </div>
          )}
        </>
      )}
      {state.step === 'approved' && state.error !== null && <ErrorBox error={state.error} />}
    </div>
  );
}

/** Modal wrapper around ConfigExportFlow. */
export function ConfigApprovalDialog(props: {
  api: ConfigApi;
  version: Version;
  resume?: Approval | null;
  readOnly?: boolean;
  onClose: () => void;
}) {
  useLanguage();
  return (
    <ConfigModal title={tr("m_b32fe3c2f6c7")} onClose={props.onClose}>
      <ConfigExportFlow api={props.api} version={props.version} resume={props.resume} readOnly={props.readOnly} />
    </ConfigModal>
  );
}

export function ConfigModal({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="cfg-modal" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cfg-modal__box" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}
        onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
        <div className="cfg-modal__head">
          <span className="view-title">{title}</span>
          <button type="button" className="diag-btn cfg-btn" onClick={onClose} aria-label={tr("m_b808f6e97075")}>{tr("m_b808f6e97075")}</button>
        </div>
        <div className="cfg-modal__body">{children}</div>
      </div>
    </div>
  );
}
