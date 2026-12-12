import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiRoaming — roaming problems as counts for every reader (from the
 * radios route, no sensitive read). The client roaming history is a
 * sensitive read: only an administrator can open it, and only after an
 * explicit approval in a dialog (the Configuration Manager's modal and tick
 * pattern, reused). The approval request is the one GET of the roaming
 * route: the backend asks the Enterprise Core guard once per HA login and
 * audits it. A 403 ends in "Admin nötig". Clients appear as pseudonyms only.
 */

import { useEffect, useReducer, useState } from 'react';
import { ConfigModal } from '../config/ConfigApprovalDialog';
import {
	APPROVAL_INIT, DASH, approvalReduce, countText, errorInfo, fmtNum, formatTs, mayLoadDetails, radioLabel,
	reasonText, roamingSummary, scrub, type ApprovalState, type SumView,
} from './wifiLogic.ts';
import { NotReadyNotice, OffNotice } from './WifiOverview';
import type { RadiosView, Roaming, WifiApi } from './wifiTypes';
import { ErrorBox, Fact, Loaded, Notice, SectionBox, Spinner, Unknown, usePolled } from './wifiUi';

function Sum({ name, v }: { name: string; v: SumView }) {
  useLanguage();
  return (
    <Fact name={name}>
      {translateMessage(translateMessage(v.text.startsWith(DASH) ? <Unknown text={translateMessage(translateMessage(v.text))} /> : v.text))}
      {v.partial && <span className="wifi-muted">{tr("m_8223581ff4ce")}</span>}
    </Fact>
  );
}

export interface RoamingViewProps {
  radios: RadiosView;
  admin: boolean;
  approval: ApprovalState;
  roaming: Roaming | null;
  onOpen: () => void;
  onAck: (value: boolean) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

function Details({ roaming }: { roaming: Roaming }) {
  useLanguage();
  if (roaming.events === null) {
    return <Unknown text={tr("m_6c2e74aef633", { p0: DASH, p1: roaming.eventsRestricted === 'admin_only' ? tr("m_7b9d4dd364e3") : tr("m_dbd28640a5b0") })} />;
  }
  if (roaming.events.length === 0) return <Unknown text="Keine Roaming-Wechsel gespeichert." />;
  return (
    <ul className="wifi-rows">
      {roaming.events.map((e, i) => (
        <li key={i} className="wifi-row">
          <span className="wifi-row__title wifi-mono">{e.clientRef ? scrub(e.clientRef) : tr("m_ae298acce692", { p0: DASH })}</span>
          <span>{e.from ? radioLabel(e.from) : tr("m_cc3e2fbf72f3", { p0: DASH })} → {e.to ? radioLabel(e.to) : tr("m_cc3e2fbf72f3", { p0: DASH })}</span>
          <span>{formatTs(e.at)}</span>
          <span>{tr("m_63a456866e55")}{e.gapS === null ? tr("m_cc3e2fbf72f3", { p0: DASH }) : `${fmtNum(e.gapS, 1)} s`}</span>
        </li>
      ))}
    </ul>
  );
}

export function WifiRoamingView({ radios, admin, approval, roaming, onOpen, onAck, onCancel, onSubmit }: RoamingViewProps) {
  useLanguage();
  if (radios.status === 'off') return <OffNotice />;
  const sum = roamingSummary(radios);
  const step = approval.step;
  return (
    <div className="cfg-stack">
      {radios.status === 'not_ready' && <NotReadyNotice reasons={radios.reasons.map(reasonText)} />}
      <SectionBox title="Probleme (Anzahl)" hint={tr("m_59fbfc82b7cd")}>
        <Sum name="Roaming-Wechsel (letzte Stunde)" v={sum.roams} />
        <Sum name="Clients mit Problemen" v={sum.problemClients} />
        <Sum name="Auffällige Clients" v={sum.flagged} />
        <Sum name="Dauerhaft schwaches Signal" v={sum.weak} />
      </SectionBox>
      <SectionBox title={tr("m_a020168dd386")}>
        {radios.radios.length === 0
          ? <Unknown text={tr("m_efff26939139", { p0: DASH })} />
          : (
            <ul className="wifi-rows">
              {radios.radios.map(r => (
                <li key={`${r.routerId}/${r.radioId}`} className="wifi-row">
                  <span className="wifi-row__title">{radioLabel(r)}</span>
                  <span>{tr("m_ed3d0db21e33")}{countText(r.roams1h)}</span>
                  <span>{tr("m_eb157746ecc0")}{countText(r.clients.problem)}</span>
                </li>
              ))}
            </ul>
          )}
      </SectionBox>
      <SectionBox title={tr("m_9ec334a0f656")} hint={tr("m_6bbfc669161e")}>
        {!admin && <Notice tone="info">{tr("m_3281f9526e18")}</Notice>}
        {admin && (step === 'idle' || step === 'confirm') && (
          <div className="wifi-actions">
            <button type="button" className="diag-btn cfg-btn" onClick={onOpen}>{tr("m_5f9f3bd453d7")}</button>
          </div>
        )}
        {admin && step === 'loading' && <Spinner text="Freigabe wird geprüft …" />}
        {admin && step === 'approved' && roaming && <Details roaming={roaming} />}
        {admin && (step === 'refused' || step === 'failed') && (
          <>
            <ErrorBox error={approval.error} />
            <div className="wifi-actions">
              <button type="button" className="diag-btn cfg-btn" onClick={onOpen}>
                {step === 'refused' ? tr("m_cd60f9f9ee36") : tr("m_2d19be3e4420")}
              </button>
            </div>
          </>
        )}
      </SectionBox>
      {admin && step === 'confirm' && (
        <ConfigModal title={tr("m_142bbd13360d")} onClose={onCancel}>
          <div className="cfg-stack">
            <p className="wifi-p">
              {tr("m_f35671cb0954")}</p>
            <label className="diag-check cfg-confirm">
              <input type="checkbox" checked={approval.ack} onChange={e => onAck(e.target.checked)} />
              {tr("m_8623fe6fef76")}</label>
            <div className="wifi-actions">
              <button type="button" className="diag-btn diag-btn--primary cfg-btn" disabled={!approval.ack} onClick={onSubmit}>{tr("m_8b6550ee6088")}</button>
              <button type="button" className="diag-btn cfg-btn" onClick={onCancel}>{tr("m_f7ff1178af20")}</button>
            </div>
          </div>
        </ConfigModal>
      )}
    </div>
  );
}

/** Panel session memory (page lifetime only, never in browser storage). */
let sessionApproved = false;

export function WifiRoaming({ api, admin, rev }: { api: WifiApi; admin: boolean; rev: number }) {
  useLanguage();
  const radios = usePolled(() => api.radios(), rev);
  const [approval, dispatch] = useReducer(approvalReduce, undefined,
    () => (admin && sessionApproved ? { step: 'loading', ack: true, error: null } as ApprovalState : APPROVAL_INIT));
  const [roaming, setRoaming] = useState<Roaming | null>(null);
  const load = mayLoadDetails(admin, approval);

  // The details are loaded once per approval and on "Aktualisieren", not polled.
  useEffect(() => {
    if (!load) return;
    let cancelled = false;
    api.roaming().then(
      r => {
        if (cancelled) return;
        sessionApproved = true;
        setRoaming(r);
        dispatch({ type: 'loaded' });
      },
      e => {
        if (cancelled) return;
        if (errorInfo(e).kind === 'forbidden') sessionApproved = false;
        setRoaming(null);
        dispatch({ type: 'failed', error: e });
      },
    );
    return () => { cancelled = true; };
  }, [load, rev, api]);

  return (
    <Loaded res={radios}>
      {view => (
        <WifiRoamingView radios={view} admin={admin} approval={approval} roaming={roaming}
          onOpen={() => dispatch({ type: 'open' })}
          onAck={value => dispatch({ type: 'ack', value })}
          onCancel={() => dispatch({ type: 'cancel' })}
          onSubmit={() => dispatch({ type: 'submit' })} />
      )}
    </Loaded>
  );
}
