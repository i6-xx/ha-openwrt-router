import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigDiffView — compare two versions, or a version with the live router
 * (R8). Grouped by area, highest risk first; critical areas (Management-IP,
 * VLAN, Firewall, SSH, Uplink) are marked. Secrets only say "geändert".
 * Loads on demand only (a live comparison reads the router).
 */

import { useEffect, useState } from 'react';
import {
	changeValueText,
	formatTime,
	groupChangesByArea,
	isCriticalChange,
	label,
	OP_LABEL,
	REASON_LABEL,
} from './configLogic.ts';
import type { Change, ConfigApi, Diff, Version } from './configTypes';
import { Badge, ErrorBox, RiskBadge, Skeleton } from './configUi';

function changePath(c: Change): string {
  return [c.config, c.section, c.option].filter(Boolean).join('.');
}

function ChangeRow({ c }: { c: Change }) {
  useLanguage();
  return (
    <li className={`cfg-change cfg-change--${c.op}${isCriticalChange(c) ? ' cfg-change--critical' : ''}`}>
      <div className="cfg-change__head">
        <span className={`cfg-op cfg-op--${c.op}`}>{OP_LABEL[c.op]}</span>
        <span className="cfg-change__path diag-mono">{changePath(c)}</span>
        <RiskBadge risk={c.risk} />
      </div>
      {c.op !== 'reordered' && c.op !== 'not_comparable' && (
        <div className="cfg-change__values">
          {c.secret ? (
            <span className="cfg-change__secret">{tr("m_423385a0fbf6")}</span>
          ) : (
            <>
              {c.op !== 'added' && <span className="cfg-change__old">{changeValueText(c, 'old')}</span>}
              {c.op === 'changed' && <span className="cfg-change__arrow" aria-label={tr("m_de523f36e9f7")}>→</span>}
              {c.op !== 'removed' && <span className="cfg-change__new">{changeValueText(c, 'new')}</span>}
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Rendered change list (also used by the restore preview). */
export function ConfigDiffList({ changes, complete = true, truncated = false }: {
  changes: readonly Change[];
  complete?: boolean;
  truncated?: boolean;
}) {
  useLanguage();
  const groups = groupChangesByArea(changes);
  if (changes.length === 0) {
    return <div className="cfg-empty">{tr("m_568a17649bb7")}</div>;
  }
  const critical = changes.filter(isCriticalChange).length;
  return (
    <div className="cfg-diff">
      <div className="diag-kv">
        <span><b>{changes.length}</b>{tr("m_dd2f6ca177b9")}</span>
        {critical > 0 && <span className="cfg-text-critical"><b>{critical}</b>{tr("m_896b2b903816")}</span>}
        {!complete && <span className="cfg-text-warn">{tr("m_d52a324b810f")}</span>}
        {truncated && <span className="cfg-text-warn">{tr("m_91e6b97f47cc")}</span>}
      </div>
      {groups.map(g => (
        <details key={g.area} className={`cfg-group${g.critical ? ' cfg-group--critical' : ''}`} open={g.critical || groups.length <= 3}>
          <summary className="cfg-group__head">
            <span className="cfg-group__title">{g.label}</span>
            {g.critical && <Badge tone="critical">{tr("m_7f504d2ea9da")}</Badge>}
            <RiskBadge risk={g.maxRisk} />
            <span className="cfg-group__counts">
              {g.counts.added > 0 && <span className="cfg-op--added">+{g.counts.added}</span>}
              {g.counts.removed > 0 && <span className="cfg-op--removed">−{g.counts.removed}</span>}
              {g.counts.changed > 0 && <span className="cfg-op--changed">~{g.counts.changed}</span>}
              {g.counts.other > 0 && <span>·{g.counts.other}</span>}
            </span>
          </summary>
          <ul className="cfg-changes">
            {g.changes.map((c, i) => <ChangeRow key={`${changePath(c)}-${c.op}-${i}`} c={c} />)}
          </ul>
        </details>
      ))}
    </div>
  );
}

export interface DiffRequest {
  from: string;
  to: string;
  /** Changes on every new request so the same pair can be loaded again. */
  seq: number;
}

function versionOption(v: Version) {
  return `${formatTime(v.createdAt)} · ${label(REASON_LABEL, v.reason)}`;
}

export function ConfigDiffView({ api, routerId, versions, request }: {
  api: ConfigApi;
  routerId: string;
  versions: readonly Version[];
  request: DiffRequest | null;
}) {
  useLanguage();
  const usable = versions.filter(v => v.status !== 'failed');
  const [from, setFrom] = useState<string>(usable[0]?.backupId ?? '');
  const [to, setTo] = useState<string>('live');
  const [diff, setDiff] = useState<Diff | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const load = async (a: string, b: string) => {
    if (!a || !b || a === b) return;
    setLoading(true);
    setError(null);
    try {
      setDiff(await api.diff(routerId, a, b));
    } catch (e) {
      setDiff(null);
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!request) return;
    setFrom(request.from);
    setTo(request.to);
    void load(request.from, request.to);
    // only a new request (seq) triggers a load
  }, [request?.seq]);

  useEffect(() => {
    if (!from && usable[0]) setFrom(usable[0].backupId);
  }, [usable[0]?.backupId]);

  if (usable.length === 0) {
    return <div className="cfg-empty">{tr("m_47c583cbf84e")}</div>;
  }

  return (
    <div className="cfg-stack">
      <div className="diag-filters cfg-diff__pick">
        <label>
          {tr("m_640e86cbc244")}<select value={from} onChange={e => setFrom(e.target.value)}>
            {usable.map(v => <option key={v.backupId} value={v.backupId}>{versionOption(v)}</option>)}
          </select>
        </label>
        <label>
          {tr("m_0ea77701f68c")}<select value={to} onChange={e => setTo(e.target.value)}>
            <option value="live">{tr("m_92acf1b24906")}</option>
            {usable.map(v => <option key={v.backupId} value={v.backupId}>{versionOption(v)}</option>)}
          </select>
        </label>
        <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={loading || !from || from === to}
          onClick={() => void load(from, to)}>
          {tr("m_9ced3dc6dc78")}</button>
      </div>
      {to === 'live' && <div className="cfg-hint">{tr("m_0d6859c4d099")}</div>}
      {loading && <Skeleton rows={4} />}
      <ErrorBox error={translateMessage(error)} onRetry={() => void load(from, to)} />
      {diff && !loading && <ConfigDiffList changes={diff.changes} complete={diff.complete} truncated={diff.truncated} />}
    </div>
  );
}
