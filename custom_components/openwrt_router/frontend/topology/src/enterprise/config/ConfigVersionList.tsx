import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigVersionList — backup timeline (last 30 days) and version history:
 * time, type, size, short checksum, reason, validation, note, protection.
 * Per version: validate (R6), protect / unprotect (R7), export, restore
 * check, compare with the live state. Table on wide screens, cards below
 * 600 px (config.css).
 */

import { useState } from 'react';
import {
	ACTOR_LABEL,
	OPTION_HINT,
	REASON_LABEL,
	TYPE_LABEL,
	VALIDATION_LABEL,
	VERSION_STATUS_LABEL,
	formatBytes,
	formatTime,
	label,
	restorableVersions,
	shortHash,
	timelinePoints,
	versionActionLocks,
	versionWarningText,
} from './configLogic.ts';
import type { ConfigApi, Version } from './configTypes';
import { Badge, ErrorBox, Notice } from './configUi';

const VALIDATION_TONE: Record<string, string> = {
  ok: 'ok', valid: 'ok', unverified: 'muted', invalid: 'critical', corrupt: 'critical', missing: 'critical',
};

function Timeline({ versions, now }: { versions: readonly Version[]; now: number }) {
  useLanguage();
  const points = timelinePoints(versions, now, 30);
  return (
    <div className="cfg-timeline" aria-label={tr("m_2938304b18bc")}>
      <div className="cfg-timeline__track">
        {points.map(p => (
          <span key={p.backupId} className={`cfg-timeline__dot cfg-timeline__dot--${p.status}${p.reason === 'manual' ? ' cfg-timeline__dot--manual' : ''}`}
            style={{ left: `${(p.pos * 100).toFixed(2)}%` }}
            title={`${formatTime(p.createdAt)} · ${label(REASON_LABEL, p.reason)} · ${label(VERSION_STATUS_LABEL, p.status)}`} />
        ))}
      </div>
      <div className="stab-axis"><span>{tr("m_b92236eb19bf")}</span><span>{tr("m_b748a919ad3e")}</span></div>
    </div>
  );
}

export function ConfigVersionList({ api, versions, now, readOnly, enabled, onChanged, onExport, onRestore, onCompare }: {
  api: ConfigApi;
  versions: readonly Version[];
  now: number;
  readOnly: boolean;
  enabled: boolean;
  onChanged: (v: Version) => void;
  onExport: (v: Version) => void;
  onRestore: (v: Version) => void;
  onCompare: (from: string, to: string) => void;
}) {
  useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; error: unknown } | null>(null);
  const restorable = new Set(restorableVersions(versions).map(v => v.backupId));
  const locks = versionActionLocks({ enabled });
  const offTitle = enabled ? undefined : OPTION_HINT;

  const act = async (v: Version, fn: () => Promise<Version>) => {
    setBusy(v.backupId);
    setError(null);
    try {
      onChanged(await fn());
    } catch (e) {
      setError({ id: v.backupId, error: e });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="cfg-stack">
      <Timeline versions={versions} now={now} />
      {!enabled && (
        <Notice tone="info">{tr("m_022354de20a7")}{OPTION_HINT}</Notice>
      )}
      <div className="cfg-versions" role="table" aria-label={tr("m_ed902d245f06")}>
        <div className="cfg-vrow cfg-vrow--head" role="row">
          <span role="columnheader">{tr("m_74f24931f4dc")}</span>
          <span role="columnheader">{tr("m_f9178d65bbd2")}</span>
          <span role="columnheader">{tr("m_aedc3f80989a")}</span>
          <span role="columnheader">{tr("m_86da55c6b6f8")}</span>
          <span role="columnheader">{tr("m_ffdca298a34e")}</span>
          <span role="columnheader">{tr("m_e9262f007dfb")}</span>
          <span role="columnheader">{tr("m_5656f92db78d")}</span>
        </div>
        {versions.map(v => {
          const working = busy === v.backupId;
          return (
            <div key={v.backupId} className={`cfg-vrow cfg-vrow--${v.status}`} role="row">
              <span role="cell" className="cfg-vrow__time">
                <b>{formatTime(v.createdAt)}</b>
                {v.lastSeenAt && v.lastSeenAt !== v.createdAt && (
                  <span className="diag-table__meta">{tr("m_b573c3466d8e")}{formatTime(v.lastSeenAt)}</span>
                )}
                {v.status !== 'ok' && <Badge tone={v.status === 'failed' ? 'critical' : 'warn'}>{label(VERSION_STATUS_LABEL, v.status)}</Badge>}
              </span>
              <span role="cell">
                {label(TYPE_LABEL, v.backupType)}
                <span className="diag-table__meta">
                  {label(REASON_LABEL, v.reason)}
                  {v.createdBy && ` · ${v.createdBy.mine ? tr("m_2f8172460fcb") : label(ACTOR_LABEL, v.createdBy.kind)}`}
                  {v.openwrtVersion && ` · OpenWrt ${v.openwrtVersion}`}
                </span>
              </span>
              <span role="cell" className="cfg-vrow__num">{formatBytes(v.sizeBytes)}</span>
              <span role="cell" className="diag-mono" title={v.sha256 ?? undefined}>{shortHash(v.sha256)}</span>
              <span role="cell">
                <Badge tone={VALIDATION_TONE[v.validation.state] ?? 'muted'}>{label(VALIDATION_LABEL, v.validation.state)}</Badge>
                {v.validation.checkedAt && <span className="diag-table__meta">{formatTime(v.validation.checkedAt)}</span>}
              </span>
              <span role="cell" className="cfg-vrow__note">
                {v.protected && <Badge tone="info">{tr("m_a25cbad9e52f")}</Badge>}
                {v.note ? <span>{v.note}</span> : <span className="diag-muted">–</span>}
                {v.warnings.map(w => <span key={w} className="diag-table__meta cfg-text-warn">{versionWarningText(w)}</span>)}
              </span>
              <span role="cell" className="cfg-vrow__actions">
                <button type="button" className="diag-btn cfg-btn" disabled={working || readOnly || locks.validate || v.status === 'failed'}
                  title={offTitle} onClick={() => void act(v, () => api.validate(v.backupId))}>
                  {tr("m_a1ca13575987")}</button>
                <button type="button" className="diag-btn cfg-btn" disabled={working || readOnly || locks.protect}
                  aria-pressed={v.protected} title={offTitle}
                  onClick={() => void act(v, () => api.protect(v.backupId, !v.protected))}>
                  {v.protected ? tr("m_9debc6c1ae6d") : tr("m_d8cf15515ad9")}
                </button>
                <button type="button" className="diag-btn cfg-btn" disabled={working || locks.export || v.status === 'failed' || v.artifacts.length === 0}
                  title={offTitle} onClick={() => onExport(v)}>
                  {tr("m_3664895579f0")}</button>
                <button type="button" className="diag-btn cfg-btn" disabled={working || !restorable.has(v.backupId) || !enabled}
                  title={restorable.has(v.backupId) ? undefined : tr("m_6de32d1c747c")}
                  onClick={() => onRestore(v)}>
                  {tr("m_71d5787bf470")}</button>
                <button type="button" className="diag-btn cfg-btn" disabled={working || v.status === 'failed'}
                  onClick={() => onCompare(v.backupId, 'live')}>
                  {tr("m_aaab823c314c")}</button>
              </span>
              {error?.id === v.backupId && <div className="cfg-vrow__error"><ErrorBox error={error.error} /></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
