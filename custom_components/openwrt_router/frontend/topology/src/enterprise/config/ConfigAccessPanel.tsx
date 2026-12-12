import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * ConfigAccessPanel — what the router lets the backup module do:
 * capabilities (config.*), the SSH host key pin (confirm / forget, R19) and
 * the ACL offer for the tier `config_backup_read` (R18). Each of these runs
 * request → explicit tick → approve (R15) → execute (R20); nothing starts
 * without an admin's clicks.
 */

import { useState } from 'react';
import {
	APPROVAL_STATUS_LABEL,
	CAP_LABEL,
	CAP_REASON_TEXT,
	SSH_PIN_LABEL,
	formatTime,
	isExpired,
	label,
} from './configLogic.ts';
import type { AclOffer, Approval, ConfigApi, RouterDetail } from './configTypes';
import { Badge, ErrorBox, Notice, Spinner } from './configUi';

/** Rights as a list; "n weitere Zeilen" only as a count. */
function RightsList({ title, rights, empty }: { title: string; rights: readonly string[]; empty: string }) {
  useLanguage();
  return (
    <>
      <div className="cfg-subtitle">{title}</div>
      {rights.length > 0
        ? <ul className="cfg-list">{rights.map(x => <li key={x} className="diag-mono">{x}</li>)}</ul>
        : <div className="cfg-hint">{empty}</div>}
    </>
  );
}

/** A command template as plain, selectable text (never run from here). */
function CommandText({ title, text }: { title: string; text: string }) {
  useLanguage();
  return (
    <>
      <div className="cfg-subtitle">{title}</div>
      <pre className="cfg-code diag-mono"><code>{text}</code></pre>
    </>
  );
}

/** R18's fixed core texts: what is written, the risk and the way back. */
function AclOfferDetails({ offer }: { offer: AclOffer }) {
  useLanguage();
  return (
    <div className="cfg-offer">
      <div className="cfg-subtitle">{tr("m_03f1d7bb28fc")}</div>
      <div className="diag-kv"><span>{tr("m_59f7743b3710")}<span className="diag-mono">{offer.targetFile ?? '–'}</span></span></div>
      <RightsList title={tr("m_0eb055c35f23")} rights={offer.rightsAdded} empty="keine" />
      <RightsList title={tr("m_a4f6e91a379d")} rights={offer.rightsRemoved} empty="keine" />
      {offer.rightsUnlisted > 0 && (
        <div className="cfg-hint">{offer.rightsUnlisted}{tr("m_2cd39598a17d")}</div>
      )}
      {offer.riskText && (
        <Notice tone="error"><strong>{tr("m_13c0c9fd885b")}</strong> <span lang="en">{offer.riskText}</span></Notice>
      )}
      {offer.rollbackText && (
        <>
          <div className="cfg-subtitle">{tr("m_c802e11c1089")}</div>
          <p className="cfg-hint" lang="en">{offer.rollbackText}</p>
        </>
      )}
      {offer.rollbackTemplate && <CommandText title={tr("m_8f36b0b00e63")} text={offer.rollbackTemplate} />}
      {offer.rollbackTemplateNoPrevious && <CommandText title={tr("m_b982d09a3ff8")} text={offer.rollbackTemplateNoPrevious} />}
      <div className="cfg-hint">{tr("m_1bc2cb64f1a7")}</div>
    </div>
  );
}

type Step = 'idle' | 'requesting' | 'requested' | 'approving' | 'approved' | 'executing' | 'done' | 'failed';

/** Request → tick → approve → execute, for acl_deploy and ssh_pin_*. */
function ApprovalAction({ api, startLabel, confirmText, executeLabel, start, resume, readOnly, offerRequired, onDone }: {
  api: ConfigApi;
  startLabel: string;
  confirmText: string;
  executeLabel: string;
  start: () => Promise<{ approval: Approval; offer?: AclOffer }>;
  resume?: Approval | null;
  readOnly: boolean;
  /** ACL deploy: approve / execute only with a complete offer shown above. */
  offerRequired?: boolean;
  onDone: () => void;
}) {
  useLanguage();
  const initial: Step = resume ? (resume.status === 'approved' ? 'approved' : 'requested') : 'idle';
  const [step, setStep] = useState<Step>(initial);
  const [approval, setApproval] = useState<Approval | null>(resume ?? null);
  const [offer, setOffer] = useState<AclOffer | null>(null);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const expired = isExpired(approval, Date.now());

  const guard = async (busy: Step, fn: () => Promise<void>) => {
    setStep(busy);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
      setStep('failed');
    }
  };

  const request = () => guard('requesting', async () => {
    const r = await start();
    setApproval(r.approval);
    setOffer(r.offer ?? null);
    setAck(false);
    setStep('requested');
  });
  const offerComplete = offer?.complete === true;
  const allowed = ack && !expired && !readOnly && (!offerRequired || offerComplete);
  // R15 without acknowledge_plaintext: that field belongs to export approvals only.
  const approve = () => approval && allowed && guard('approving', async () => {
    const a = await api.approve(approval.approvalId);
    setApproval(a);
    setStep(a.status === 'approved' ? 'approved' : 'requested');
  });
  const execute = () => approval && allowed && approval.status === 'approved' && guard('executing', async () => {
    await api.execute(approval.approvalId);
    setStep('done');
    onDone();
  });
  const reject = () => approval && guard('idle', async () => {
    await api.reject(approval.approvalId);
    setApproval(null);
    setStep('idle');
  });

  if (step === 'idle' || step === 'failed') {
    return (
      <div className="cfg-stack">
        <ErrorBox error={translateMessage(error)} />
        <div className="diag-actions">
          <button type="button" className="diag-btn cfg-btn" disabled={readOnly} onClick={() => void request()}>{startLabel}</button>
        </div>
      </div>
    );
  }
  if (step === 'requesting' || step === 'approving' || step === 'executing') {
    return <Spinner text={step === 'executing' ? tr("m_330f6060ce6c") : tr("m_ad4c7b813e8e")} />;
  }
  if (step === 'done') return <Notice tone="ok">{tr("m_df7891397569")}</Notice>;

  return (
    <div className="cfg-stack">
      {offer && <AclOfferDetails offer={offer} />}
      {offerRequired && !offerComplete && (
        <Notice tone="warn">
          {tr("m_f493e5aef41a")}</Notice>
      )}
      {approval && (
        <div className="diag-kv">
          <span>{label(APPROVAL_STATUS_LABEL, approval.status)}</span>
          <span className={expired ? 'cfg-text-critical' : ''}>{expired ? tr("m_842f207c8543") : tr("m_9e6d60472c32", { p0: formatTime(approval.expiresAt) })}</span>
        </div>
      )}
      <label className="diag-check cfg-confirm">
        <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />
        {confirmText}
      </label>
      <div className="diag-actions">
        {step === 'requested' && (
          <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={!allowed}
            onClick={() => void approve()}>
            {tr("m_4bdc1659681c")}</button>
        )}
        {step === 'approved' && (
          <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={!allowed}
            onClick={() => void execute()}>
            {executeLabel}
          </button>
        )}
        <button type="button" className="diag-btn cfg-btn" onClick={() => void reject()}>{tr("m_594ca889c442")}</button>
        {expired && <button type="button" className="diag-btn cfg-btn" onClick={() => void request()}>{tr("m_36f8346a33eb")}</button>}
      </div>
    </div>
  );
}

export function ConfigAccessPanel({ api, detail, approvals, readOnly, enabled, rightsMissing, onChanged }: {
  api: ConfigApi;
  detail: RouterDetail;
  approvals: readonly Approval[];
  readOnly: boolean;
  /** Backup function switched on; the ACL deploy is offered only then. */
  enabled: boolean;
  /** The router really lacks read rights for the backup (backupRightsMissing). */
  rightsMissing: boolean;
  onChanged: () => void;
}) {
  useLanguage();
  const pin = detail.sshPin;
  const pending = (action: string) =>
    approvals.find(a => a.action === action && (a.status === 'pending' || a.status === 'approved')) ?? null;
  const caps = Object.entries(detail.capabilities).filter(([name]) => name.startsWith('config.'));

  return (
    <div className="cfg-stack">
      {caps.length > 0 && (
        <ul className="cfg-caps">
          {caps.map(([name, c]) => (
            <li key={name} className={`cfg-caps__item cfg-caps__item--${c.state}`}>
              <span className="cfg-caps__name">{label(CAP_LABEL, name)}</span>
              <Badge tone={c.state === 'available' ? 'ok' : c.state === 'unavailable' ? 'critical' : 'muted'}>
                {c.state === 'available' ? tr("m_e5a644c90c21") : c.state === 'unavailable' ? tr("m_9a98b3d0d737") : tr("m_a418e69e9fbe")}
              </Badge>
              {c.reason && c.reason !== 'ok' && <span className="diag-table__meta">{label(CAP_REASON_TEXT, c.reason)}</span>}
              {c.missing.length > 0 && <span className="diag-table__meta diag-mono">{tr("m_6fbfbc7c0597")}{c.missing.join(', ')}</span>}
            </li>
          ))}
        </ul>
      )}

      {pin && (
        <div className="cfg-stack">
          <div className="cfg-subtitle">{tr("m_c06d33214d31")}</div>
          {pin.state === 'mismatch' && (
            <Notice tone="error">
              <strong>{tr("m_9167bdd8a150")}</strong>{tr("m_9d77cd4cfbe8")}</Notice>
          )}
          <div className="diag-kv">
            <span>{tr("m_3c0937fd0ac6")}<Badge tone={pin.state === 'mismatch' ? 'critical' : pin.state === 'pending' ? 'warn' : 'muted'}>
              {label(SSH_PIN_LABEL, pin.state)}</Badge></span>
          </div>
          {pin.fingerprint && <div className="cfg-fingerprint diag-mono">{pin.fingerprint}</div>}
          {pin.state === 'pending' && (
            <ApprovalAction api={api} readOnly={readOnly} resume={pending('ssh_pin_confirm')} onDone={onChanged}
              startLabel="Host-Key bestätigen …" executeLabel="Host-Key übernehmen"
              confirmText="Ich habe den Fingerprint mit dem Router verglichen (z. B. an der Konsole) und er stimmt überein."
              start={async () => ({ approval: await api.sshPin(detail.routerId, 'confirm') })} />
          )}
          {(pin.state === 'mismatch' || pin.state === 'confirmed' || pin.state === 'pinned') && (
            <ApprovalAction api={api} readOnly={readOnly} resume={pending('ssh_pin_reset')} onDone={onChanged}
              startLabel="Gespeicherten Key vergessen …" executeLabel="Key vergessen"
              confirmText="Der Router wurde neu installiert. Beim nächsten Kontakt muss der neue Key wieder bestätigt werden."
              start={async () => ({ approval: await api.sshPin(detail.routerId, 'reset') })} />
          )}
        </div>
      )}

      {enabled && detail.acl && detail.acl.offerable.length > 0 && (
        <div className="cfg-stack">
          <div className="cfg-subtitle">{tr("m_66dfacd4e36c")}</div>
          <div className="cfg-hint">
            {rightsMissing ? tr("m_a0a1f6906227") : tr("m_0e7a30b2e1e6")}
            {' '}{tr("m_3735f81ea073")}<span className="diag-mono">{detail.acl.offerable.join(', ')}</span>
            {detail.acl.deployedVersion !== null && <>{tr("m_174f90800122")}{detail.acl.deployedVersion}</>}{tr("m_3eafe26527ca")}</div>
          <ApprovalAction api={api} readOnly={readOnly} offerRequired onDone={onChanged}
            startLabel="ACL-Angebot anfordern" executeLabel="ACL auf den Router schreiben"
            confirmText="Ich habe Zieldatei, Rechte, Risiko und Rückweg gelesen und verstanden. Die ACL wird auf den Router geschrieben und rpcd startet einmal neu."
            start={async () => api.aclOffer(detail.routerId)} />
        </div>
      )}
    </div>
  );
}
