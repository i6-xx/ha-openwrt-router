import { localized, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigRestoreCheck — restore assistant (plan 7.7). Version → compatibility
 * (R12) → preview → explicit confirmation → export + manual instructions +
 * checklist. It never executes anything on a router: there is no restore
 * route, and this view has no button that would call one.
 */

import { useEffect, useReducer, useState } from 'react';
import { ConfigExportFlow, ConfigModal } from './ConfigApprovalDialog';
import { ConfigDiffList } from './ConfigDiffView';
import {
	FINDING_TEXT,
	REASON_LABEL,
	VERIFY_CHECKLIST,
	WARNING_TEXT,
	formatTime,
	label,
	restorableVersions,
	restoreCanProceed,
	restoreImpact,
	restoreInit,
	restoreKeyText,
	restoreReduce,
	stepText,
	type RestoreWizardStep,
} from './configLogic.ts';
import type { ConfigApi, Version } from './configTypes';
import { Badge, ErrorBox, Notice, RiskBadge, Skeleton } from './configUi';

const STEPS: Array<{ id: RestoreWizardStep | 'select'; title: string }> = localized([
  { id: 'select', title: 'Version' },
  { id: 'compat', title: 'Kompatibilität' },
  { id: 'preview', title: 'Vorschau' },
  { id: 'confirm', title: 'Bestätigung' },
  { id: 'guide', title: 'Export & Anleitung' },
]);

export function ConfigRestoreCheck({ api, versions, initialBackupId, routerName, readOnly, onClose }: {
  api: ConfigApi;
  versions: readonly Version[];
  initialBackupId: string;
  routerName: string;
  readOnly?: boolean;
  onClose: () => void;
}) {
  useLanguage();
  const candidates = restorableVersions(versions);
  const [s, dispatch] = useReducer(restoreReduce, initialBackupId, restoreInit);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [attempt, setAttempt] = useState(0);
  const version = versions.find(v => v.backupId === s.backupId) ?? null;

  useEffect(() => {
    let alive = true;
    api.restoreCheck(s.backupId).then(
      plan => { if (alive) dispatch({ type: 'checked', plan }); },
      error => { if (alive) dispatch({ type: 'failed', error }); },
    );
    return () => { alive = false; };
  }, [api, s.backupId, attempt]);

  const current = STEPS.findIndex(x => x.id === s.step);
  const impact = s.plan ? restoreImpact(s.plan) : null;

  return (
    <ConfigModal title={tr("m_dd36400964e2", { p0: routerName })} onClose={onClose}>
      <div className="cfg-stack">
        <Notice tone="error">
          <strong>{tr("m_c49ac161cdc9")}</strong>{tr("m_d35a20625c3e")}</Notice>
        <ol className="cfg-stepper" aria-label={tr("m_4ca5384a22e0")}>
          {translateMessage(STEPS.map((x, i) => (
            <li key={x.id} className={`cfg-stepper__item${i === current ? ' active' : ''}${i < current ? ' done' : ''}`}
              aria-current={i === current ? 'step' : undefined}>
              <span className="cfg-stepper__num">{i + 1}</span>
              <span className="cfg-stepper__label">{translateMessage(x.title)}</span>
            </li>
          )))}
        </ol>

        {s.step === 'compat' && (
          <>
            <label className="diag-field diag-field--block">
              <span className="diag-field__label">{tr("m_dd167905de0d")}</span>
              <select value={s.backupId} onChange={e => dispatch({ type: 'select', backupId: e.target.value })}>
                {candidates.map(v => (
                  <option key={v.backupId} value={v.backupId}>
                    {formatTime(v.createdAt)} · {label(REASON_LABEL, v.reason)}{v.openwrtVersion ? ` · OpenWrt ${v.openwrtVersion}` : ''}
                  </option>
                ))}
                {!candidates.some(v => v.backupId === s.backupId) && <option value={s.backupId}>{formatTime(version?.createdAt ?? null)}</option>}
              </select>
            </label>
            {s.loading && <Skeleton rows={3} />}
            <ErrorBox error={s.error} onRetry={() => { dispatch({ type: 'select', backupId: s.backupId }); setAttempt(n => n + 1); }} />
            {s.plan && impact && (
              <>
                {s.plan.compatible
                  ? <Notice tone="ok">{tr("m_ce8bdbc317d5")}</Notice>
                  : <Notice tone="error"><strong>{tr("m_98d2e9b5cd5d")}</strong>{tr("m_31f6e409a49b")}</Notice>}
                <FindingList title={tr("m_e4b022fbf754")} tone="critical" codes={impact.blocking.map(f => f.code)} />
                <FindingList title={tr("m_b791a5686bab")} tone="warn" codes={impact.warnings.map(f => f.code)} />
              </>
            )}
          </>
        )}

        {s.step === 'preview' && s.plan && impact && (
          <>
            <div className="diag-facts">
              <Fact label={tr("m_d5e65cbec286")} value={impact.reboot ? "Ja" : "Nein"} tone={impact.reboot ? 'warn' : undefined} />
              <Fact label={tr("m_83e84ba0378b")} value={impact.connectionRisk ? "Ja" : "Unwahrscheinlich"}
                tone={impact.connectionRisk ? 'critical' : undefined} />
              <Fact label={tr("m_4ca1446a1b5b")} value={String(impact.areas.length)} />
              <Fact label={tr("m_7b8eedbfedf9")} value={String(impact.critical.length)}
                tone={impact.critical.length ? 'critical' : undefined} />
            </div>
            {impact.areas.length > 0 && (
              <ul className="cfg-areas">
                {impact.areas.map(a => (
                  <li key={a.area} className={a.critical ? 'cfg-areas__item--critical' : ''}>
                    <span>{a.label}</span>
                    <span className="diag-muted">{a.count}</span>
                    <RiskBadge risk={a.maxRisk} />
                    {a.critical && <Badge tone="critical">{tr("m_2afafbd0be5f")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
            {s.plan.warnings.length > 0 && (
              <ul className="cfg-list cfg-list--warn">
                {s.plan.warnings.map(w => <li key={w}>{WARNING_TEXT[w] ?? restoreKeyText(w)}</li>)}
              </ul>
            )}
            <div className="cfg-subtitle">{tr("m_047591571115")}</div>
            <ol className="cfg-list">
              {s.plan.steps.map(st => <li key={`${st.order}-${st.action}`}>{stepText(st)}</li>)}
            </ol>
            <div className="cfg-subtitle">{tr("m_e405b0cb508e")}</div>
            <ConfigDiffList changes={s.plan.changes} />
          </>
        )}

        {s.step === 'confirm' && impact && (
          <>
            <ul className="cfg-list cfg-list--warn">
              <li>{tr("m_60dbb912572d")}<strong>{tr("m_6205ceddf406")}</strong>.</li>
              {impact.reboot && <li>{tr("m_41ce4bb40237")}</li>}
              {impact.connectionRisk && (
                <li>{tr("m_eb81e180d3a0")}</li>
              )}
              <li>{tr("m_88f96d6508e1")}</li>
            </ul>
            <label className="diag-check cfg-confirm">
              <input type="checkbox" checked={s.understood}
                onChange={e => dispatch({ type: 'understood', value: e.target.checked })} />
              {tr("m_d1c45ab6338f")}</label>
          </>
        )}

        {s.step === 'guide' && s.plan && version && (
          <>
            <div className="cfg-subtitle">{tr("m_70afc7f7c42b")}</div>
            <ConfigExportFlow api={api} version={version} readOnly={readOnly} />
            <div className="cfg-subtitle">{tr("m_65c06143f6b3")}</div>
            <ol className="cfg-list">
              {s.plan.steps.map(st => <li key={`${st.order}-${st.action}`}>{stepText(st)}</li>)}
              {s.plan.instructions.map(k => <li key={k}>{restoreKeyText(k)}</li>)}
            </ol>
            <div className="cfg-subtitle">{tr("m_0059c880da71")}</div>
            <ul className="cfg-checklist">
              {VERIFY_CHECKLIST.map((item, i) => (
                <li key={item}>
                  <label className="diag-check">
                    <input type="checkbox" checked={checked[i] === true}
                      onChange={e => setChecked(prev => ({ ...prev, [i]: e.target.checked }))} />
                    {item}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="diag-actions cfg-wizard__nav">
          {current > 1 && (
            <button type="button" className="diag-btn cfg-btn" onClick={() => dispatch({ type: 'back' })}>{tr("m_548611ce58f7")}</button>
          )}
          {s.step !== 'guide' && (
            <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={!restoreCanProceed(s)}
              onClick={() => dispatch({ type: 'next' })}>
              {tr("m_1e14bdf34c3b")}</button>
          )}
          <button type="button" className="diag-btn cfg-btn" onClick={onClose}>
            {s.step === 'guide' ? tr("m_25d52d7e8665") : tr("m_f7ff1178af20")}
          </button>
        </div>
      </div>
    </ConfigModal>
  );
}

function FindingList({ title, tone, codes }: { title: string; tone: 'critical' | 'warn'; codes: string[] }) {
  useLanguage();
  if (codes.length === 0) return null;
  return (
    <div>
      <div className="cfg-subtitle">{title}</div>
      <ul className={`cfg-list cfg-list--${tone}`}>
        {codes.map(c => <li key={c}>{FINDING_TEXT[c] ?? `Befund ${c}`}</li>)}
      </ul>
    </div>
  );
}

function Fact({ label: name, value, tone }: { label: string; value: string; tone?: 'warn' | 'critical' }) {
  useLanguage();
  return (
    <div className="diag-fact">
      <span className="diag-fact__label">{translateMessage(name)}</span>
      <span className={`diag-fact__value${tone ? ` cfg-text-${tone}` : ''}`}>{value}</span>
    </div>
  );
}
