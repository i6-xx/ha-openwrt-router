import { getLocale, localized, subscribeLanguage as onPanelLanguage, t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SelfHealingView — Enterprise sub-tab "Self-Healing" (Self-Healing Center,
 * Phase 7). It shows what Self-Healing observes and proposes and, only when
 * the server says repairs are released (delivery latch, C2-G), lets an
 * administrator with a login session set a router's mode (Observe or
 * Approval), start a preflight and approve or reject a waiting repair.
 *
 * While the latch is shut (the shipped default) or its state is unknown,
 * the tab shows no control that changes anything; non-administrators never
 * see one. Every change goes through a confirmation dialog (shFlow.ts) and
 * the one writing client (shWriteApi.ts); an approval additionally needs
 * the ticked confirmation "Die gespeicherte Konfiguration ist die laufende".
 *
 * From top to bottom: the notice (latch shut or open), the alert for
 * records that need manual recovery, the overview, routers and modes,
 * breakers/holds/fleet pause (escalation), the records with the detail of
 * one record (history, preflight, approval, verification), the settings.
 *
 * Truth or unknown: a missing value reads "unbekannt", never 0, "nein" or
 * green; a status is never shown by colour alone. Everything the server
 * sends is rendered as React text, never as HTML.
 *
 * Polling: when opened, on "Aktualisieren", after every change, and then at
 * most every 60 s while the page is visible.
 */

import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import configCSS from '../config/config.css?inline';
import wifiCSS from '../wifi/wifi.css?inline';
import shCSS from './selfhealing.css?inline';
import {
	FLOW_INIT, ackedNeighbours, canConfirm, createShFlow, mustCloseDialog, noticeInDetail, refusalView, ticketMatches, ticketOf,
	type DialogTarget, type FlowState,
} from './shFlow.ts';
import { createShLoader, type LoadHow, type LoadResult, type ShLoader } from './shLoader.ts';
import {
	ACK_HINT, ACK_LABEL, ALL_STATES, CANDIDATE_LABEL, CANDIDATE_NOTE, DEFAULT_LIST_FILTERS, EMPTY_TEXT, EMPTY_TITLE,
	HOLD_OUTCOME_NOTE, LOADING_TEXT, MANUAL_TITLE, MASKED_TEXT, MODE_NOTE, NEIGHBOURS_HINT, NEIGHBOURS_UNKNOWN_TEXT,
	NO_CANDIDATE_TEXT, NO_ROLLBACK_TEXT,
	NO_SESSION_TEXT, OBSERVE_TEXT, OBSERVE_TITLE, OFF_HOW, OFF_TITLE, OUTCOME_HOLDS,
	PLACEMENT_HINT,
	POLL_MIN_MS,
	PREFLIGHT_FOLLOW_MS,
	RELEASED_TEXT,
	RELEASED_TITLE, ROLLBACK_LINE, ROUTERS_MISSING_TEXT, SECURITY_FACT, SECURITY_UNKNOWN_TEXT, STALE_LABEL, TAB_TITLE, UNKNOWN,
	actionText, actorText, approvalText,
	backupText,
	causeLevelText, causeStatusText, causeText, changeText,
	checkIdText, checkStatusView,
	componentText,
	controlsAllowed,
	countText, cutText, durationText, errorInfo,
	escalationText, executionStoppers,
	factText, familyText, filterRows,
	followPreflight,
	holdText, impactLines, incidentText,
	isEmptyList,
	isReleased,
	isoUtc, listNotes,
	manualCount, manualText,
	modeText, modeWhy, needsModeNote,
	neighbourAckText, neighboursTitle,
	outcomeView, permissionText, playbookText,
	pointsText,
	preflightBlockedView,
	reasonText, riskView, rollbackMechanismText, rollbackStatusText, routerIdsOf,
	routerName,
	scoreText,
	shouldPoll,
	staleText,
	standText,
	stateSummary, stateText, stateView, tiles, timeText, unknownStates, unknownStatus,
	verificationText,
	verificationView, whatHappensText,
	whyCodes, yesNo,
	type ListFilter, type ListFilters, type Tone
} from './shLogic.ts';
import type { ShLang } from './shTexts.ts';
import type {
	ActionList, ActionRow, Candidate, Change, Detail, Escalation, Explanation, Gate, Hold, Neighbour, Opt, Overview, Plan,
	PlanPreflight,
	Policy,
	RecordDetail, RouterRow, Settings, ShApi, ShWriteApi,
} from './shTypes';

let PREFLIGHT_BLOCKED_TITLE = tr("m_1c35409334e1");
onPanelLanguage(() => { PREFLIGHT_BLOCKED_TITLE = tr("m_1c35409334e1"); });
let PREFLIGHT_BLOCKED_NO_REASON = tr("m_27e9efdba244");
onPanelLanguage(() => { PREFLIGHT_BLOCKED_NO_REASON = tr("m_27e9efdba244"); });
let PREFLIGHT_RUNNING_TEXT = tr("m_ba684b2d57d9");
onPanelLanguage(() => { PREFLIGHT_RUNNING_TEXT = tr("m_ba684b2d57d9"); });

/** What the screen may offer: given only when controlsAllowed() says yes (latch open, admin, session, writer). */
export interface Controls {
  flow: FlowState;
  onOpen: (t: DialogTarget) => void;
  onClose: () => void;
  onAck: (v: boolean) => void;
  /** Ticks a router box of an approval (docs 18.10) in the list the dialog shows. */
  onNeighbourAck: (token: string, v: boolean, list: readonly Neighbour[]) => void;
  onConfirm: () => void;
  /** Closes the visible notice of the last refused step (1.59.10). */
  onDismiss?: () => void;
  /** The language of that notice (German unless Home Assistant runs in another one). */
  lang?: ShLang;
}

/**
 * The visible notice of a refused or failed step (1.59.10): before, the
 * answer went only to the hidden live region and the click looked silent.
 * Title, reason, what to do; the buttons stay usable (the flow is not busy).
 */
export function FlowNotice({ controls, place }: { controls: Controls; place: 'detail' | 'top' }) {
  useLanguage();
  const m = controls.flow.result;
  const v = refusalView(m, controls.lang ?? 'de');
  if (v === null || m === null) return null;
  return (
    <div className="cfg-notice cfg-notice--warn sh-refusal" role="note" data-refusal={m.reason ?? 'unknown'}
      data-refusal-step={m.step ?? 'unknown'} data-refusal-place={place} lang={controls.lang ?? 'de'}>
      <strong><span aria-hidden="true">⚠ </span>{translateMessage(v.title, undefined, controls.lang)}</strong>
      <span className="sh-refusal__reason">{translateMessage(v.reason, undefined, controls.lang)}</span>
      <span className="sh-refusal__hint">{translateMessage(v.hint, undefined, controls.lang)}</span>
      {controls.onDismiss && (
        <button type="button" className="diag-btn cfg-btn sh-refusal__close" onClick={controls.onDismiss}>{v.close}</button>
      )}
    </div>
  );
}

/** What every part of the screen needs to know: the latch, the overview (router names) and the controls (null: none). */
interface ShCtxValue {
  released: boolean;
  ov: Overview | null;
  controls: Controls | null;
}
const ShCtx = React.createContext<ShCtxValue>({ released: false, ov: null, controls: null });

const CHECK_MS = Math.min(15_000, POLL_MIN_MS);

export function pageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

// ── Small pieces ─────────────────────────────────────────────────────────

function Badge({ tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string }) {
  useLanguage();
  return <span className={`cfg-badge cfg-badge--${tone} sh-badge`} title={title}>{children}</span>;
}

function Unknown({ why }: { why?: string | null }) {
  useLanguage();
  return <span className="sh-unknown">{UNKNOWN}{why ? ` – ${why}` : ''}</span>;
}

function ErrorBox({ error, of, onRetry }: { error: unknown; of: 'overview' | 'list' | 'record'; onRetry?: () => void }) {
  useLanguage();
  const info = errorInfo(error, of);
  return (
    <div className={`cfg-notice cfg-notice--${info.kind === 'failed' ? 'warn' : 'error'} sh-error`} role="alert">
      <span>{translateMessage(info.message)}</span>
      {onRetry && info.retry && <button type="button" className="diag-btn cfg-btn" onClick={onRetry}>{tr("m_948643cb59e8")}</button>}
    </div>
  );
}

function Spinner({ text }: { text: string }) {
  useLanguage();
  return <div className="cfg-spinner sh-loading" aria-busy="true"><span className="cfg-spinner__dot" />{translateMessage(text)}</div>;
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  useLanguage();
  return (
    <button type="button" className={`wifi-nav__btn sh-chip${on ? ' active' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

function Time({ ts }: { ts: number | null | undefined }) {
  useLanguage();
  const iso = isoUtc(ts);
  return iso ? <time dateTime={iso} title={iso}>{timeText(ts)}</time> : <Unknown />;
}

/** A list of reason codes as German sentences (an unknown code stays raw). */
function Reasons({ codes, empty }: { codes: readonly string[]; empty: string }) {
  useLanguage();
  if (!codes.length) return <span className="sh-muted">{empty}</span>;
  return (
    <ul className="sh-reasons">
      {codes.map((c, i) => <li key={`${c}-${i}`} data-code={c}>{reasonText(c)}</li>)}
    </ul>
  );
}

/**
 * An answer kept from before a failed refresh: marked as outdated (dashed
 * amber frame, the word "Veraltet") with the time it is from, never as current.
 */
function Stale({ error, ts, onRetry, children }: {
  error: unknown; ts: number | null | undefined; onRetry?: () => void; children: React.ReactNode;
}) {
  useLanguage();
  if (error === null) return <>{children}</>;
  return (
    <div className="sh-stale" data-stale="true">
      <div className="cfg-notice cfg-notice--warn sh-error sh-stale__note" role="alert">
        <strong className="sh-stale__label">{STALE_LABEL}</strong>
        <span>{staleText(ts, error)}</span>
        {onRetry && errorInfo(error).retry && <button type="button" className="diag-btn cfg-btn" onClick={onRetry}>{tr("m_948643cb59e8")}</button>}
      </div>
      {children}
    </div>
  );
}

/** A mode; any other than "observe" says next to it that nothing runs anyway. */
function ModeValue({ mode, strong }: { mode: string | null | undefined; strong?: boolean }) {
  useLanguage();
  const { released } = useContext(ShCtx);
  if (!mode) return <Unknown />;
  return (
    <>
      {strong ? <strong>{modeText(mode)}</strong> : modeText(mode)}
      {needsModeNote(mode) && !released && <span className="sh-note" data-note="mode"> – {MODE_NOTE}</span>}
    </>
  );
}

/** A hold; a reason that speaks of an action's outcome gets one line that this version ran none. */
function HoldValue({ hold, prefix = '' }: { hold: Hold; prefix?: string }) {
  useLanguage();
  return (
    <>
      <span className="sh-warn">{prefix}{holdText(hold)}</span>
      {hold.reason !== null && OUTCOME_HOLDS.includes(hold.reason) && (
        <span className="sh-note sh-note--line" data-note="hold">{HOLD_OUTCOME_NOTE}</span>
      )}
    </>
  );
}

/** A list the server may leave out (undefined: unknown) or send empty ("none"). */
function Changes({ changes, none }: { changes: Change[] | undefined; none: string }) {
  useLanguage();
  if (changes === undefined) return <Unknown why="nicht in der Antwort" />;
  if (!changes.length) return <span className="sh-muted">{none}</span>;
  return <ul className="sh-reasons">{changes.map((c, i) => <li key={i}>{changeText(c)}</li>)}</ul>;
}

/** An optional code: missing is unknown, an explicit null is `none`. */
function OptText({ value, none, text }: { value: Opt<string>; none: string; text: (c: string) => string }) {
  useLanguage();
  if (value === undefined) return <Unknown why="nicht in der Antwort" />;
  if (value === null) return <>{none}</>;
  return <>{text(value)}</>;
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  useLanguage();
  return (
    <div className="sh-fact">
      <dt>{translateMessage(name)}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// ── The notice at the top (every state) ──────────────────────────────────

export function ObserveNotice({ overview }: { overview: Overview | null }) {
  useLanguage();
  // no answer yet (loading, error): the latch is UNKNOWN, neither "shut" nor "open" (nothing is offered either way)
  if (overview === null) {
    return (
      <div className="cfg-notice cfg-notice--info sh-observe" role="note" data-latch="unknown">
        <strong>{LATCH_UNKNOWN_TITLE}</strong>
        <span>{LATCH_UNKNOWN_TEXT}</span>
      </div>
    );
  }
  // the server's word on the latch decides; a missing or odd value counts as shut
  const released = isReleased(overview);
  const mixed = overview !== null && !released && (overview.writePathReleased === true || overview.writePath === true);
  return (
    <div className={`cfg-notice cfg-notice--${released ? 'warn' : 'info'} sh-observe`} role="note" data-latch={released ? 'open' : 'shut'}>
      <strong>{released ? RELEASED_TITLE : OBSERVE_TITLE}</strong>
      <span>{released ? RELEASED_TEXT : OBSERVE_TEXT}</span>
      {mixed && (
        <span className="sh-observe__other">
          {tr("m_889951a4430e")}{yesNo(overview.writePathReleased)}{tr("m_1635baca879a")}{yesNo(overview.writePath)}{tr("m_f4564e16bbf9")}</span>
      )}
    </div>
  );
}

export function Frame({ loading, onRefresh, overview, live, notice = null, children }: {
  loading: boolean; onRefresh: () => void; overview: Overview | null; live?: string | null; notice?: React.ReactNode; children: React.ReactNode;
}) {
  useLanguage();
  return (
    <div className="cfg wifi sh">
      <style>{configCSS}</style>
      <style>{wifiCSS}</style>
      <style>{shCSS}</style>
      <div className="cfg-header">
        <span className="view-title">{TAB_TITLE}</span>
        <button type="button" className="diag-btn cfg-btn cfg-header__refresh" disabled={loading} onClick={onRefresh}>
          {tr("m_96bf0098166f")}</button>
      </div>
      <ObserveNotice overview={overview} />
      {/* results of a change are read out (polite); the region is always there so a new text is announced */}
      <div className="sh-live" role="status" aria-live="polite" aria-atomic="true">{live ?? ''}</div>
      {translateMessage(notice)}
      {overview?.generatedAt != null && <div className="cfg-hint sh-stand">{standText(overview.generatedAt)}</div>}
      {children}
    </div>
  );
}

export function OffBox() {
  useLanguage();
  return (
    <div className="cfg-notice cfg-notice--info sh-off" role="status">
      <strong>{OFF_TITLE}</strong>
      <span>{OFF_HOW}</span>
    </div>
  );
}

// ── Records that need a person (MANUAL_RECOVERY_REQUIRED) ────────────────

/** Unmistakable, above everything else: a record ended without a sure result. */
export function ManualAlert({ ov }: { ov: Overview }) {
  useLanguage();
  const n = manualCount(ov);
  if (n === null) {
    // the count is missing or unreadable: never silent, it may be one or more
    return (
      <div className="cfg-notice cfg-notice--warn sh-manual" role="note" data-manual="unknown">
        <strong><span aria-hidden="true">⚠ </span>{MANUAL_TITLE}{tr("m_946590a570e5")}</strong>
        <span>{MANUAL_UNKNOWN_TEXT}</span>
      </div>
    );
  }
  if (n === 0) return null;
  return (
    <div className="cfg-notice cfg-notice--error sh-manual" role="alert" data-manual={n}>
      <strong><span aria-hidden="true">⚠ </span>{MANUAL_TITLE}</strong>
      <span>{manualText(n)}</span>
    </div>
  );
}

// ── Overview ─────────────────────────────────────────────────────────────

export function OverviewSection({ ov, masked }: { ov: Overview; masked: boolean }) {
  useLanguage();
  const summary = stateSummary(ov);
  const counts = summary.counts;
  const odd = unknownStates(ov);
  const unknownText = tr("m_85b4ae8f19a3", { p0: summary.unknown.map(stateText).join(', ') });
  return (
    <section className="cfg-section sh-section" aria-labelledby="sh-overview">
      <h3 className="cfg-section__title" id="sh-overview">{tr("m_4d2bb368f919")}</h3>
      <ul className="sh-tiles">
        {tiles(ov).map(t => (
          <li key={t.id} className={`sh-tile${t.value === null ? ' sh-tile--unknown' : ''}`} data-tile={t.id}>
            <span className="sh-tile__value">{t.value === null ? UNKNOWN : t.value}</span>
            <span className="sh-tile__label">{t.label}</span>
            <span className="sh-tile__note">{t.note}</span>
          </li>
        ))}
      </ul>
      <dl className="sh-facts">
        <Fact name="Letzte Aktivität">
          {ov.lastActivity !== null ? <Time ts={ov.lastActivity} /> : <Unknown why="noch kein Datensatz" />}
          {masked && ov.lastActivity !== null && <span className="sh-muted">{tr("m_4cf22581d5ae")}</span>}
        </Fact>
        <Fact name="Datensätze gespeichert">{countText(ov.counts.total)}</Fact>
        <Fact name="Router">
          {countText(ov.counts.routers)}
          {ov.counts.routersHeld === null ? tr("m_eac22e947598") : ov.counts.routersHeld > 0 ? tr("m_bb4aca8ea59b", { p0: ov.counts.routersHeld }) : ''}
        </Fact>
        {!masked && <Fact name="Wartende Vorfälle">{ov.pendingIncidents === null ? <Unknown /> : tr("m_50c79a957c9b", { p0: ov.pendingIncidents })}</Fact>}
        <Fact name="Nach Zustand">
          {/* "alle anderen: 0" and "in keinem Zustand" only when all 17 states were read; the rest is named as unknown */}
          {summary.unknown.length === ALL_STATES.length
            ? <Unknown why={summary.unreadable > 0 ? tr("m_55f97209aa36") : tr("m_f4135b6745e5")} />
            : counts.length > 0
              ? (
                <span>
                  {counts.map(c => `${stateText(c.state)}: ${c.n}`).join(' · ')}{' '}
                  {summary.complete
                    ? <span className="sh-muted">{tr("m_9ce38012ed79")}</span>
                    : <span className="sh-warn" data-note="states-unknown">({unknownText})</span>}
                </span>
              )
              : summary.complete
                ? odd.every(o => o.n === 0) && <span className="sh-muted">{tr("m_98e2cc159b85")}</span>
                : <span className="sh-warn" data-note="states-unknown">{unknownText}</span>}
          {summary.unreadable > 0 && (
            <span className="sh-warn sh-note--line" data-note="states-unreadable">
              {summary.unreadable === 1 ? tr("m_26e9805a62e3") : tr("m_1bfa5fb0e49c", { p0: summary.unreadable })}
              {' '}{tr("m_ae0d37c79731")}{summary.unreadable === 1 ? 'wird' : 'werden'}{tr("m_f97ca7a1c40b")}</span>
          )}
          {odd.length > 0 && (
            <span className="sh-warn sh-note--line" data-note="unknown-states">
              {tr("m_52bf31b5b04f")}{odd.map(o => `${o.state}: ${o.n}`).join(' · ')}
            </span>
          )}
        </Fact>
      </dl>
      <div className="cfg-hint sh-rollback" role="note">
        {ov.automaticRollback === 'not_available' ? ROLLBACK_LINE : tr("m_314c076e9056", { p0: ov.automaticRollback ?? UNKNOWN })}
      </div>
      {masked && <div className="cfg-hint sh-masked" role="note">{MASKED_TEXT}</div>}
    </section>
  );
}

// ── Routers and modes ────────────────────────────────────────────────────

const SWITCHABLE: { mode: 'observe' | 'approval'; label: string }[] = localized([
  { mode: 'observe', label: 'Beobachten' },
  { mode: 'approval', label: 'Freigabe' },
]);

/** The mode of one router: two buttons, each opens the confirmation dialog (nothing is sent before it). */
function ModeSwitch({ r, name }: { r: RouterRow; name: string }) {
  useLanguage();
  const { controls } = useContext(ShCtx);
  if (!controls) return null;
  // only a running request disables: the modal dialog covers the buttons anyway, and the
  // button that opened it keeps its focus, so the focus can return to it (ConfirmDialog)
  const busy = controls.flow.busy;
  return (
    <div className="sh-modeswitch" role="group" aria-label={tr("m_dbd75164fc49", { p0: name })}>
      {SWITCHABLE.map(m => {
        const current = r.configuredMode === m.mode;
        return (
          <button key={m.mode} type="button" className={`diag-btn cfg-btn sh-action${current ? ' active' : ''}`}
            aria-pressed={current} disabled={busy || current}
            onClick={() => controls.onOpen({ kind: 'mode', routerId: r.routerId, mode: m.mode })}>
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * One admin step (C2-H): a button that only opens the confirmation dialog,
 * shown only with controls (latch open, admin, login session).
 */
function StepButton({ target, children, hint }: { target: DialogTarget; children: React.ReactNode; hint?: string }) {
  useLanguage();
  const { controls } = useContext(ShCtx);
  if (!controls) return null;
  return (
    <div className="sh-actions" data-step={target.kind}>
      <button type="button" className="diag-btn cfg-btn sh-action" disabled={controls.flow.busy}
        onClick={() => controls.onOpen(target)}>
        {children}
      </button>
      {hint && <span className="sh-muted">{translateMessage(hint)}</span>}
    </div>
  );
}

function RouterCard({ r, ov, settings }: { r: RouterRow; ov: Overview; settings: Settings | null }) {
  useLanguage();
  const why = modeWhy(r, ov);
  const allow = settings?.routers[r.routerId]?.allowlist ?? null;
  const name = routerName(r.routerId, ov);
  return (
    <li className="sh-card" data-router={r.routerId}>
      <h4 className="sh-card__title" title={r.routerId}>{name}</h4>
      <dl className="sh-facts">
        <Fact name="Eingestellt"><ModeValue mode={r.configuredMode} /></Fact>
        <Fact name="Gilt jetzt">
          <ModeValue mode={r.effectiveMode} strong />
          {why && <span className="sh-muted"> ({why})</span>}
        </Fact>
        <Fact name="Gesperrt">
          {r.held === null ? <Unknown /> : r.held
            ? (r.hold ? <HoldValue hold={r.hold} /> : <span className="sh-warn">{tr("m_2db3f5876ab6")}</span>)
            : 'nein'}
        </Fact>
        <Fact name="Geladen">{r.loaded === null ? <Unknown /> : r.loaded ? 'ja' : tr("m_0e4971c4f2a3")}</Fact>
        <Fact name="Offene Datensätze">{countText(r.open)}</Fact>
        {allow !== null && allow.length > 0 && (
          <Fact name="Allowlist">{allow.map(a => `${actionText(a.actionType)} bis ${riskView(a.maxRisk).label}`).join(' · ')}</Fact>
        )}
      </dl>
      <ModeSwitch r={r} name={name} />
      {r.held === true && r.hold && r.hold.fleet !== true && (
        <StepButton target={{ kind: 'hold_release', routerId: r.routerId }}>{tr("m_b8ea6cf961ba")}</StepButton>
      )}
    </li>
  );
}

export function RoutersSection({ ov, settings }: { ov: Overview; settings: Settings | null }) {
  useLanguage();
  const routers = ov.routers;
  const f = ov.fleet;
  return (
    <section className="cfg-section sh-section" aria-labelledby="sh-routers">
      <h3 className="cfg-section__title" id="sh-routers">{tr("m_5e4a8471b844")}</h3>
      <dl className="sh-facts sh-fleet">
        <Fact name="Flotte pausiert">
          {f.paused === null ? <Unknown /> : f.paused
            ? <span className="sh-warn">
                {tr("m_ef516881874f")}{reasonText(f.pauseReason)}{f.pauseRemainingS !== null ? tr("m_4456fb62a159", { p0: durationText(f.pauseRemainingS) }) : ''}
              </span>
            : 'nein'}
        </Fact>
        <Fact name="Flotte gesperrt">
          {f.held === null ? <Unknown /> : f.held
            ? (f.hold ? <HoldValue hold={f.hold} prefix="ja – " /> : <span className="sh-warn">{tr("m_3702fc186663")}</span>)
            : 'nein'}
        </Fact>
      </dl>
      {f.held === true && <StepButton target={{ kind: 'fleet_release' }}>{tr("m_4686e7656987")}</StepButton>}
      {ov.routersUnreadable > 0 && (
        <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-notes="routers">
          {ov.routersUnreadable === 1
            ? tr("m_eded17b892e5")
            : tr("m_98cb71982cb9", { p0: ov.routersUnreadable })}
        </div>
      )}
      {routers === null
        ? <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-missing="routers">{ROUTERS_MISSING_TEXT}</div>
        : routers.length === 0
        ? (ov.routersUnreadable > 0 ? null : <div className="cfg-hint">{tr("m_67ec603afd88")}</div>)
        : <ul className="sh-cards">{routers.map(r => <RouterCard key={r.routerId} r={r} ov={ov} settings={settings} />)}</ul>}
    </section>
  );
}

// ── Breakers, holds, fleet pause (heal_escalation) ───────────────────────

export function EscalationSection({ esc }: { esc: Escalation }) {
  useLanguage();
  const { ov } = useContext(ShCtx);
  const f = esc.fleet;
  return (
    <section className="cfg-section sh-section" aria-labelledby="sh-escalation">
      <h3 className="cfg-section__title" id="sh-escalation">{tr("m_044b8baf25cd")}</h3>
      <dl className="sh-facts">
        <Fact name="Schutzschalter offen">
          {esc.breakersOpen === null ? <Unknown /> : esc.breakersOpen > 0
            ? <span className="sh-warn">{esc.breakersOpen}{tr("m_d2fce962636d")}</span> : '0'}
          {esc.breakersHalfOpen !== null && esc.breakersHalfOpen > 0 && <span className="sh-muted">{tr("m_6dbe43464e10")}{esc.breakersHalfOpen}</span>}
        </Fact>
        <Fact name="Flottenpause">
          {f.paused === null ? <Unknown /> : f.paused
            ? <span className="sh-warn">{tr("m_ef516881874f")}{reasonText(f.cause)}{f.endUnknown ? tr("m_1fa79f7b60ee") : f.remainingS !== null ? tr("m_4456fb62a159", { p0: durationText(f.remainingS) }) : ''}</span>
            : 'nein'}
        </Fact>
        <Fact name="Fehlschläge der Flotte (24 h)">
          {f.failures24h === null ? <Unknown /> : `${f.failures24h}${f.threshold !== null ? tr("m_a0a7af00a682", { p0: f.threshold }) : ''}`}
        </Fact>
      </dl>
      {esc.items.length === 0
        ? <div className="cfg-hint">{tr("m_6cb6b57f7abb")}</div>
        : (
          <ul className="sh-escalation">
            {esc.items.map((i, n) => (
              <li key={`${i.kind}-${i.routerId}-${i.actionId}-${n}`} className="sh-escalation__item" data-kind={i.kind ?? 'unknown'}>
                <strong>{escalationText(i.kind)}</strong>
                <span>{i.routerId ? routerName(i.routerId, ov) : tr("m_b52ec4de1fa5")}{i.actionType ? ` · ${actionText(i.actionType)}` : ''}</span>
                <span className="sh-muted">{reasonText(i.cause)}{i.remainingS !== null ? tr("m_4fc4746c247c", { p0: durationText(i.remainingS) }) : ''}</span>
                {i.kind === 'breaker_open' && i.routerId && i.actionType && i.component && (
                  <StepButton target={{ kind: 'breaker_ack', routerId: i.routerId, actionType: i.actionType, component: i.component }}>
                    {tr("m_2a919c45ba24")}</StepButton>
                )}
              </li>
            ))}
          </ul>
        )}
      {esc.itemsDropped !== null && esc.itemsDropped > 0 && (
        <div className="cfg-hint sh-warn" role="note">{esc.itemsDropped}{tr("m_9bf5874802dd")}</div>
      )}
    </section>
  );
}

// ── Records ──────────────────────────────────────────────────────────────

const SHOW: { id: ListFilter; label: string }[] = localized([
  { id: 'all', label: 'Alle' },
  { id: 'open', label: 'Offen' },
  { id: 'closed', label: 'Abgeschlossen' },
]);

function RecordRow({ row, open, onToggle, children }: {
  row: ActionRow; open: boolean; onToggle: () => void; children?: React.ReactNode;
}) {
  useLanguage();
  const { ov } = useContext(ShCtx);
  const st = stateView(row.state);
  const risk = riskView(row.riskClass);
  const dec = outcomeView(row.decision);
  return (
    <li className={`sh-record${open ? ' sh-record--open' : ''}`} data-action={row.actionId}>
      <div className="sh-row">
        <span className="sh-row__time"><Time ts={row.createdAt} /></span>
        <span className="sh-row__state"><Badge tone={st.tone}>{st.label}</Badge></span>
        <span className="sh-row__main">
          <span className="sh-row__title">{incidentText(row.incidentType)}</span>
          <span className="sh-row__meta">
            {routerName(row.routerId, ov)}{tr("m_a9b4ca043221")}{causeText(row.causeCode)}
            {row.causeLevel ? ` (${causeLevelText(row.causeLevel)})` : ''}
          </span>
        </span>
        <span className="sh-row__decision">
          <Badge tone={dec.tone}>{dec.label}</Badge>
          <span className="sh-muted"> {actionText(row.actionType)}</span>
        </span>
        <span className="sh-row__risk"><Badge tone={risk.tone}>{risk.label}</Badge></span>
        <span className="sh-row__open">
          <button type="button" className="diag-btn cfg-btn sh-toggle" aria-expanded={open} onClick={onToggle}>
            {open ? tr("m_671d8ddeaf43") : tr("m_cf5436bb87ff")}
          </button>
        </span>
      </div>
      {open && children}
    </li>
  );
}

export interface ListProps {
  list: ActionList | null;
  listError: unknown;
  ov: Overview;
  filters: ListFilters;
  selected: string | null;
  onFilters: (f: ListFilters) => void;
  onSelect: (id: string | null) => void;
  onRetry: () => void;
  detail?: React.ReactNode;
}

export function RecordsSection({ list, listError, ov, filters, selected, onFilters, onSelect, onRetry, detail }: ListProps) {
  useLanguage();
  const rows = list ? filterRows(list.actions, filters) : [];
  const routers = list ? routerIdsOf(list.actions, ov) : [];
  const cut = list ? cutText(list) : null;
  const notes = list ? listNotes(list) : [];
  const noteBox = notes.length > 0 && (
    <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-notes="list">
      {notes.map(n => <span key={n}>{n}</span>)}
    </div>
  );
  const body = (() => {
    if (list === null) {
      if (listError !== null) return <ErrorBox error={listError} of="list" onRetry={onRetry} />;
      return <Spinner text={LOADING_TEXT} />;
    }
    if (isEmptyList(list)) {
      return (
        <div className="cfg-empty sh-empty" role="status">
          <strong>{EMPTY_TITLE}</strong>
          <span>{EMPTY_TEXT}</span>
        </div>
      );
    }
    if (list.actions.length === 0) {
      // no readable row, but the answer is not "nothing there": never the calm empty state
      return (
        <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-empty="unreadable">
          <strong>{tr("m_b00e5511eeaf")}</strong>
          {notes.map(n => <span key={n}>{n}</span>)}
        </div>
      );
    }
    return (
      <>
        {noteBox}
        {rows.length === 0
          ? <div className="cfg-empty sh-empty">{tr("m_c83bcc557cad")}</div>
          : (
            <ol className="sh-records">
              {rows.map(r => (
                <RecordRow key={r.actionId} row={r} open={selected === r.actionId}
                  onToggle={() => onSelect(selected === r.actionId ? null : r.actionId)}>
                  {detail}
                </RecordRow>
              ))}
            </ol>
          )}
        {cut && <div className="cfg-hint" role="note">{cut}</div>}
      </>
    );
  })();
  return (
    <section className="cfg-section sh-section" aria-labelledby="sh-records">
      <h3 className="cfg-section__title" id="sh-records">{tr("m_b0f5ce1bc0f6")}</h3>
      <div className="cfg-hint">
        {tr("m_fd6e9a1ad197")}{isReleased(ov) ? '' : tr("m_37c4fb94e341")}
      </div>
      {/* the filters and the rows are one block: marked as outdated together after a failed refresh */}
      <Stale error={list !== null ? listError : null} ts={list?.generatedAt} onRetry={onRetry}>
        {list !== null && list.actions.length > 0 && (
          <div className="sh-filters" role="group" aria-label={tr("m_4f6684e5718f")}>
            <div className="sh-chips">
              {SHOW.map(s => <Chip key={s.id} on={filters.show === s.id} onClick={() => onFilters({ ...filters, show: s.id })}>{s.label}</Chip>)}
            </div>
            {routers.length > 1 && (
              <label className="sh-field">
                <span className="sh-field__name">{tr("m_065d8e6c0bf7")}</span>
                <select value={filters.routerId ?? ''} onChange={e => onFilters({ ...filters, routerId: e.target.value || null })}>
                  <option value="">{tr("m_cdb4175b952c")}</option>
                  {routers.map(id => <option key={id} value={id}>{routerName(id, ov)}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        {body}
      </Stale>
    </section>
  );
}

// ── Detail of one record ─────────────────────────────────────────────────

function GateBlock({ gate }: { gate: Gate | null }) {
  useLanguage();
  if (!gate) return <Fact name="Erlaubnis"><Unknown why="keine Antwort des Gates" /></Fact>;
  return (
    <>
      <Fact name="Erlaubnis">{permissionText(gate.permission)}</Fact>
      <Fact name="Geltender Modus"><ModeValue mode={gate.effectiveMode} /></Fact>
      <Fact name="Ausführbar jetzt">{gate.executableNow === true ? 'ja' : gate.executableNow === false ? 'nein' : <Unknown />}</Fact>
      <Fact name="Gründe des Gates"><Reasons codes={gate.reasons} empty="keine genannt" /></Fact>
    </>
  );
}

function ScoreLines({ policy }: { policy: Policy }) {
  useLanguage();
  if (!policy.contributions.length) return null;
  return (
    <ul className="sh-score">
      {policy.contributions.map((c, i) => (
        <li key={`${c.factor}-${i}`}>
          <span className="sh-score__factor">{reasonText(c.factor)}</span>
          <span className="sh-score__points">{pointsText(c.points)}</span>
          <span className="sh-score__reason">{reasonText(c.reason)}</span>
        </li>
      ))}
    </ul>
  );
}

function PolicyBlock({ policy }: { policy: Policy }) {
  useLanguage();
  const risk = riskView(policy.riskClass);
  const impact = impactLines(policy.impact);
  return (
    <>
      <Fact name="Ergebnis"><Badge tone={outcomeView(policy.outcome).tone}>{outcomeView(policy.outcome).label}</Badge></Fact>
      <Fact name="Begründung"><Reasons codes={whyCodes(policy)} empty="keine genannt" /></Fact>
      <Fact name="Konfidenz">{policy.scoreTotal === null ? <Unknown /> : `${policy.scoreTotal} von 100`}</Fact>
      <Fact name="Risiko">
        <Badge tone={risk.tone}>{risk.label}</Badge>
        {policy.riskAssessed === false && <span className="sh-warn">{tr("m_222576162469")}</span>}
        <Reasons codes={policy.riskReasons} empty="keine Risikogründe genannt" />
        {policy.riskMissing.length > 0 && <span className="sh-muted">{tr("m_926ed22c33b9")}{policy.riskMissing.map(factText).join(', ')}</span>}
        {policy.riskMissing.includes(SECURITY_FACT) && (
          <span className="sh-warn sh-note--line" data-note="security-center">{SECURITY_UNKNOWN_TEXT}</span>
        )}
      </Fact>
      {impact.length > 0 && (
        <Fact name="Erwartete Auswirkung">
          <ul className="sh-reasons">{impact.map(l => <li key={l.key}>{l.label}: {l.value === UNKNOWN ? <Unknown /> : l.value}</li>)}</ul>
        </Fact>
      )}
      {policy.recovery && (
        <Fact name="Wiederherstellung">
          {reasonText(policy.recovery.statement)}
          {/* the rollback kind only when the statement does not already say it (read_only / read_only_nothing_changes) */}
          {policy.recovery.rollback && !(policy.recovery.statement ?? '').startsWith(policy.recovery.rollback) && (
            <span className="sh-muted"> ({reasonText(policy.recovery.rollback)})</span>
          )}
        </Fact>
      )}
    </>
  );
}

/** `candidate`: null when the plan's explanation names none; `unknownWhy`: the plan or its explanation is missing. */
export function CandidateBlock({ candidate, unknownWhy }: { candidate: Candidate | null; unknownWhy?: string }) {
  useLanguage();
  if (unknownWhy) {
    return (
      <div className="sh-candidate sh-candidate--none" data-candidate="unknown">
        <h5 className="sh-sub">{CANDIDATE_LABEL}</h5>
        <p className="sh-p"><Unknown why={unknownWhy} /></p>
      </div>
    );
  }
  if (!candidate) {
    return (
      <div className="sh-candidate sh-candidate--none" data-candidate="none">
        <h5 className="sh-sub">{CANDIDATE_LABEL}</h5>
        <p className="sh-p">{NO_CANDIDATE_TEXT}</p>
      </div>
    );
  }
  return (
    <div className="sh-candidate" data-candidate={candidate.actionType ?? 'unknown'}>
      <h5 className="sh-sub">
        <span className="cfg-badge cfg-badge--warn sh-candidate__label">{CANDIDATE_LABEL}</span>{' '}
        {actionText(candidate.actionType)}
      </h5>
      <p className="sh-p sh-muted">{CANDIDATE_NOTE}</p>
      {candidate.error ? (
        <p className="sh-p sh-warn">{tr("m_7d740ad40c56")}{candidate.error}{tr("m_930ef66985bd")}</p>
      ) : (
        <dl className="sh-facts">
          <Fact name="Playbook">
            <OptText value={candidate.playbookId} none="keines"
              text={id => `${playbookText(id)}${candidate.playbookVersion !== null ? ` (Fassung ${candidate.playbookVersion})` : ''}`} />
          </Fact>
          {candidate.policy ? <PolicyBlock policy={candidate.policy} /> : <Fact name="Ergebnis">{outcomeView(candidate.outcome).label}</Fact>}
          <Fact name="Geplante Änderung (nicht ausgeführt)"><Changes changes={candidate.plannedChanges} none="keine" /></Fact>
          <GateBlock gate={candidate.gate} />
          {candidate.facts && candidate.facts.unknown.length > 0 && (
            <Fact name="Nicht bekannte Fakten">{candidate.facts.unknown.map(factText).join(', ')}</Fact>
          )}
        </dl>
      )}
      {candidate.policy && candidate.policy.contributions.length > 0 && (
        <>
          <h5 className="sh-sub">{tr("m_6b9a30815f7f")}</h5>
          <ScoreLines policy={candidate.policy} />
        </>
      )}
    </div>
  );
}

function Blockers({ plan }: { plan: Plan }) {
  useLanguage();
  return (
    <>
      <p className="sh-p">
        {tr("m_fcfc58db46c0")}<strong>{plan.executable === true ? 'ja' : plan.executable === false ? 'nein' : UNKNOWN}</strong>
      </p>
      {plan.blockers === undefined
        ? <Unknown why="nicht in der Antwort" />
        : <Reasons codes={plan.blockers} empty={plan.blockersUnreadable > 0 ? tr("m_51703e8629ff") : tr("m_09425d7f1d2d")} />}
      {plan.blockersUnreadable > 0 && (
        <span className="sh-warn sh-note--line" data-note="blockers-unreadable">
          {plan.blockersUnreadable === 1 ? tr("m_099e74b37090") : tr("m_caaf12ae19ef", { p0: plan.blockersUnreadable })}{tr("m_10d0e1a89db3")}</span>
      )}
    </>
  );
}

function ExplanationBlock({ explanation }: { explanation: Explanation | null }) {
  useLanguage();
  if (!explanation) return <Unknown why="keine Erklärung vom Server" />;
  return (
    <dl className="sh-facts">
      {explanation.policy ? <PolicyBlock policy={explanation.policy} /> : <Fact name="Richtlinie"><Unknown why="keine Entscheidung der Richtlinie" /></Fact>}
      <GateBlock gate={explanation.gate} />
      {explanation.facts && (
        <Fact name="Nicht bekannte Fakten">
          {explanation.facts.unknown.length ? explanation.facts.unknown.map(factText).join(', ') : <span className="sh-muted">{tr("m_db028eeb570f")}</span>}
          <span className="sh-muted">{tr("m_a334502ea1b2")}{explanation.facts.known.length})</span>
        </Fact>
      )}
    </dl>
  );
}

/** One check of a preflight: name, status as text and mark (never colour alone), reason. */
function CheckLine({ check, status, reason, blocks }: { check: string | null; status: string | null; reason: string | null; blocks?: boolean | null }) {
  useLanguage();
  const v = checkStatusView(status);
  return (
    <li className="sh-check" data-status={status ?? 'unknown'}>
      <span className={`sh-check__mark sh-check__mark--${v.tone}`} aria-hidden="true">{v.mark}</span>
      <span>
        {checkIdText(check)}: <strong className={`sh-tone--${v.tone}`}>{v.label}</strong>
        {reason ? ` – ${reasonText(reason)}` : ''}
        {blocks === true && <span className="sh-warn">{tr("m_60ecee0a85d8")}</span>}
      </span>
    </li>
  );
}

/** The plan's preflight (what the 13 checks would say now). */
function PlanPreflightBlock({ pre }: { pre: Opt<PlanPreflight> }) {
  useLanguage();
  if (pre === undefined) return <Unknown why="nicht in der Antwort" />;
  if (pre === null) return <span className="sh-muted">{tr("m_78ea4306bb14")}</span>;
  const verdict = checkStatusView(pre.verdict);
  return (
    <div className="sh-preflight" data-verdict={pre.verdict ?? 'unknown'}>
      <p className="sh-p">
        {tr("m_a7c574338cd4")}<strong className={`sh-tone--${verdict.tone}`}><span aria-hidden="true">{verdict.mark} </span>{verdict.label}</strong>
        {pre.reason ? ` – ${reasonText(pre.reason)}` : ''}
      </p>
      {pre.blocking.length > 0 && (
        <>
          <h6 className="sh-sub">{tr("m_6b5509a2c407")}</h6>
          <Reasons codes={pre.blocking} empty="keine" />
        </>
      )}
      {pre.checks.length > 0 && (
        <ul className="sh-checks">
          {pre.checks.map((c, i) => <CheckLine key={`${c.check}-${i}`} check={c.check} status={c.status} reason={c.reason} blocks={c.blocks} />)}
        </ul>
      )}
    </div>
  );
}

/**
 * A repair that waits for an administrator: everything the decision needs
 * (router, action, why, preflight, backup, what happens, no rollback). The
 * buttons only open the confirmation dialog.
 */
export function ApprovalPanel({ a, controls, plan = null }: { a: RecordDetail; controls: Controls | null; plan?: Plan | null }) {
  useLanguage();
  const { ov } = useContext(ShCtx);
  const ticket = a.approvalBindingHash !== null && a.stateFingerprint !== null;
  const busy = controls ? controls.flow.busy : true;
  // C2-H: what stops the execution anyway (breaker, hold, fleet pause …): no approve button, the reason as text
  const stoppers = executionStoppers(plan, a, ov);
  return (
    <div className="sh-block sh-approval" data-approval={a.actionId}>
      <h4 className="sh-block__title">{tr("m_243c5837907a")}</h4>
      <ApprovalFacts a={a} ov={ov} />
      {controls && (
        <div className="sh-actions">
          {stoppers.length === 0 && (
            <button type="button" className="diag-btn cfg-btn sh-action sh-action--primary" disabled={busy || !ticket}
              onClick={() => controls.onOpen({ kind: 'approve', actionId: a.actionId, bindingHash: a.approvalBindingHash, fingerprint: a.stateFingerprint })}>
              {tr("m_91564992256f")}</button>
          )}
          <button type="button" className="diag-btn cfg-btn sh-action" disabled={busy}
            onClick={() => controls.onOpen({ kind: 'reject', actionId: a.actionId })}>
            {tr("m_67efa4529ddf")}</button>
          {!ticket && stoppers.length === 0 && <span className="sh-warn">{tr("m_ff0c19df7547")}</span>}
        </div>
      )}
      {controls && noticeInDetail(controls.flow.result, a.actionId) && controls.flow.result?.step === 'approve' && (
        <FlowNotice controls={controls} place="detail" />
      )}
      {controls && stoppers.length > 0 && (
        <div className="cfg-notice cfg-notice--warn sh-error" role="note" data-stoppers={stoppers.join(' ')}>
          <strong><span aria-hidden="true">⚠ </span>{STOPPED_TITLE}</strong>
          <ul className="sh-reasons">{stoppers.map(c => <li key={c}>{reasonText(c)}</li>)}</ul>
          <span className="sh-muted">{STOPPED_HINT}</span>
        </div>
      )}
    </div>
  );
}

function ApprovalFacts({ a, ov }: { a: RecordDetail; ov: Overview | null }) {
  useLanguage();
  const failed = (a.preflight ?? []).filter(c => c.outcome !== 'pass' && c.outcome !== 'not_applicable' && c.check !== 'approval_valid');
  return (
    <dl className="sh-facts">
      <Fact name="Router">{routerName(a.routerId, ov)}</Fact>
      <Fact name="Aktion">{actionText(a.actionType)}</Fact>
      <Fact name="Anlass">
        {incidentText(a.incidentType)} <span className="sh-muted">({a.incidentId ?? UNKNOWN})</span>
        {a.cause ? <span>{tr("m_a9b4ca043221")}{causeText(a.cause.code)}</span> : null}
      </Fact>
      <Fact name="Vorabprüfung">
        {a.preflight === null ? <Unknown why="vom Server nicht geliefert" />
          : a.preflight.length === 0 ? <Unknown why="keine Prüfung gespeichert" />
          : failed.length === 0
            ? <span><span aria-hidden="true">✓ </span>{tr("m_0ade3df201c7")}</span>
            : <span className="sh-warn"><span aria-hidden="true">? </span>{failed.length}{tr("m_15733bf722db")}</span>}
      </Fact>
      <Fact name="Sicherung">{backupText(a.backupVersionId, a.backupReason)}</Fact>
      <Fact name="Was passiert">{whatHappensText(a.actionType, a.params)}</Fact>
      <Fact name="Rollback"><span className="sh-warn">{NO_ROLLBACK_TEXT}</span></Fact>
      <Fact name="Freigabe gültig bis">{a.approvalExpiresAt !== null ? <Time ts={a.approvalExpiresAt} /> : <Unknown />}</Fact>
    </dl>
  );
}

export let PLAN_MISSING_TEXT = tr("m_84bc9a034329");
onPanelLanguage(() => { PLAN_MISSING_TEXT = tr("m_84bc9a034329"); });
export let PLAN_LOADING_TEXT = tr("m_e6b4c38e7a16");
onPanelLanguage(() => { PLAN_LOADING_TEXT = tr("m_e6b4c38e7a16"); });

export interface DetailProps {
  detail: Detail | null;
  detailError: unknown;
  /** undefined: not loaded yet; null: the server listed no plan for this record. */
  plan: Plan | null | undefined;
  planError: unknown;
  loading: boolean;
  onRetry: () => void;
}

export function DetailPanel({ detail, detailError, plan, planError, loading, onRetry }: DetailProps) {
  useLanguage();
  // hooks first, before any early return (rules of hooks)
  const { ov, controls } = useContext(ShCtx);
  if (detail === null) {
    return (
      <div className="sh-detail">
        {detailError !== null ? <ErrorBox error={detailError} of="record" onRetry={onRetry} /> : <Spinner text="Datensatz wird geladen …" />}
      </div>
    );
  }
  const a = detail.action;
  const d = a.decisionDetail;
  const ended = a.terminal === true;
  const verified = verificationView(typeof a.verificationResult === 'string' ? a.verificationResult : null);
  const blocked = preflightBlockedView(a);
  const risk = riskView(a.risk?.riskClass ?? null);
  const explanation = plan?.explanation ?? null;
  // what the plan blocks show: an error, loading, no plan, no explanation, or the plan
  const planGap = planError !== null ? tr("m_46cb7eb7ba59")
    : plan === undefined ? null
    : plan === null ? PLAN_MISSING_TEXT
    : null;
  return (
    <div className="sh-detail" aria-busy={loading || undefined}>
      <Stale error={detailError} ts={detail.generatedAt} onRetry={onRetry}>

      {a.state === 'manual_recovery_required' && (
        <div className="cfg-notice cfg-notice--error sh-manual" role="alert" data-manual-record={a.actionId}>
          <strong><span aria-hidden="true">⚠ </span>{MANUAL_TITLE}</strong>
          <span>{manualText(1)}</span>
        </div>
      )}
      {blocked !== null && (
        <div className="cfg-notice cfg-notice--error" role="alert" data-preflight-blocked={a.actionId}>
          <strong><span aria-hidden="true">⚠ </span>{PREFLIGHT_BLOCKED_TITLE}</strong>
          {blocked.checks.length === 0
            ? <span>{PREFLIGHT_BLOCKED_NO_REASON}</span>
            : (
              <ul className="sh-checks">
                {blocked.checks.map((c, i) => <CheckLine key={i} check={c.check} status={c.outcome} reason={c.reason} blocks />)}
              </ul>
            )}
        </div>
      )}
      {a.state === 'preflight' && (
        <p className="sh-p sh-muted" role="status" data-preflight-running={a.actionId}>{PREFLIGHT_RUNNING_TEXT}</p>
      )}
      {a.state === 'waiting_approval' && <ApprovalPanel a={a} controls={controls} plan={plan ?? null} />}
      {a.state !== null && CANCELLABLE.has(a.state) && (
        <StepButton target={{ kind: 'cancel', actionId: a.actionId }}>{tr("m_3871337ed4d3")}</StepButton>
      )}
      {a.state !== null && ESCALATABLE.has(a.state) && (
        <StepButton target={{ kind: 'escalate', actionId: a.actionId }}>{tr("m_a96fe350fd5f")}</StepButton>
      )}
      {a.state !== null && IN_FLIGHT.has(a.state) && (
        <StepButton target={{ kind: 'release_stuck', actionId: a.actionId }} hint={STUCK_HINT}>{tr("m_e9cb2b2b239e")}</StepButton>
      )}
      {a.state === 'proposed' && a.actionType === 'observe.evaluate' && controls && detail.effectiveMode === 'approval' && (
        <div className="sh-block sh-actions">
          <button type="button" className="diag-btn cfg-btn sh-action" disabled={controls.flow.busy}
            onClick={() => controls.onOpen({ kind: 'preflight', actionId: a.actionId })}>
            {tr("m_91c4a2407167")}</button>
          <span className="sh-muted">{tr("m_8071f837f6cd")}</span>
        </div>
      )}
      {controls && a.state === 'proposed' && noticeInDetail(controls.flow.result, a.actionId) && controls.flow.result?.step === 'preflight' && (
        <FlowNotice controls={controls} place="detail" />
      )}
      {ended && (
        <div className="sh-block" data-end={a.state ?? 'unknown'}>
          <h4 className="sh-block__title">{tr("m_cd8e22cf7439")}</h4>
          <dl className="sh-facts">
            <Fact name="Endzustand"><Badge tone={stateView(a.state).tone}>{stateText(a.state)}</Badge></Fact>
            <Fact name="Nachprüfung">
              {a.verificationResult === undefined ? <Unknown why="nicht in der Antwort" />
                : a.verificationResult === null ? tr("m_4c55860f7fff")
                : <Badge tone={verified.tone}>{verified.label}</Badge>}
            </Fact>
            <Fact name="Letzter Schritt">{reasonText(a.history[a.history.length - 1]?.reason ?? null)}</Fact>
          </dl>
        </div>
      )}

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_1e0038b5bebd")}</h4>
        <dl className="sh-facts">
          <Fact name="Vorfall">{incidentText(a.incidentType)} <span className="sh-muted">({a.incidentId ?? UNKNOWN}{a.incidentReopen ? tr("m_6766ddd7bb8f", { p0: a.incidentReopen }) : ''})</span></Fact>
          <Fact name="Router">{routerName(a.routerId, ov)}</Fact>
          <Fact name="Ursache">
            {a.cause === undefined ? <Unknown why="nicht in der Antwort" /> : a.cause ? (
              <span>
                {causeText(a.cause.code)}{tr("m_980ee5205c3e")}{causeLevelText(a.cause.level)}, {causeStatusText(a.cause.status)}
                {a.cause.confidence !== null ? `, Konfidenz ${Math.round(a.cause.confidence * 100)} %` : tr("m_37b83bf5f2df")}
                {a.cause.sourceFamilies.length > 0 && <span className="sh-muted">{tr("m_2315aac550a8")}{a.cause.sourceFamilies.map(familyText).join(', ')}</span>}
              </span>
            ) : tr("m_bb6320c99274")}
          </Fact>
          <Fact name="Zustand"><Badge tone={stateView(a.state).tone}>{stateText(a.state)}</Badge></Fact>
          <Fact name="Geltender Modus"><ModeValue mode={detail.effectiveMode} /></Fact>
          <Fact name="Sperre des Routers">
            {detail.routerHold === undefined ? <Unknown why="nicht in der Antwort" /> : detail.routerHold === null ? 'keine' : <HoldValue hold={detail.routerHold} />}
          </Fact>
          {(a.flags.inMaintenance || a.flags.interrupted) && (
            <Fact name="Markierungen">
              {[a.flags.inMaintenance ? tr("m_3770201fca82") : null, a.flags.interrupted ? tr("m_65e697a45dcd") : null].filter(Boolean).join(', ')}
            </Fact>
          )}
        </dl>
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_4e33c545399b")}</h4>
        <dl className="sh-facts">
          <Fact name="Aktion">{actionText(a.actionType)}</Fact>
          <Fact name="Ergebnis">{d ? <Badge tone={outcomeView(d.outcome).tone}>{outcomeView(d.outcome).label}</Badge> : <Unknown why="keine Entscheidung gespeichert" />}</Fact>
          {d && <Fact name="Begründung"><Reasons codes={whyCodes(d)} empty="keine genannt" /></Fact>}
          {d && <Fact name="Konfidenz bei der Entscheidung">{scoreText(d.score)}</Fact>}
          {d && d.factors.length > 0 && (
            <Fact name="Beiträge zur Konfidenz">
              <ul className="sh-score">
                {d.factors.map((f, i) => (
                  <li key={`${f.factor}-${i}`}>
                    <span className="sh-score__factor">{reasonText(f.factor)}</span>
                    <span className="sh-score__points">{pointsText(f.value === null ? null : Math.round(f.value * 100))}</span>
                    <span className="sh-score__reason">{reasonText(f.reason)}</span>
                  </li>
                ))}
              </ul>
            </Fact>
          )}
          <Fact name="Risiko"><Badge tone={risk.tone}>{risk.label}</Badge><Reasons codes={a.risk?.reasons ?? []} empty="keine Risikogründe genannt" /></Fact>
          <Fact name="Geplante Änderung"><Changes changes={a.plannedChanges} none="keine" /></Fact>
        </dl>
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_b4f5fe27385e")}</h4>
        {planError !== null ? <ErrorBox error={planError} of="record" onRetry={onRetry} />
          : plan === undefined ? <Spinner text={PLAN_LOADING_TEXT} />
          : plan === null ? <Unknown why={PLAN_MISSING_TEXT} />
          : <ExplanationBlock explanation={explanation} />}
      </div>

      <div className="sh-block">
        {plan === undefined && planError === null
          ? <><h4 className="sh-block__title">{CANDIDATE_LABEL}</h4><Spinner text={PLAN_LOADING_TEXT} /></>
          : <CandidateBlock candidate={explanation?.candidate ?? null}
              unknownWhy={planGap ?? (explanation === null ? tr("m_6ec84f239404") : undefined)} />}
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_819c5a5f1634")}</h4>
        {planGap !== null ? <Unknown why={planGap} />
          : plan === undefined || plan === null ? <Spinner text={PLAN_LOADING_TEXT} />
          : <Blockers plan={plan} />}
        {plan !== undefined && plan !== null && (
          <>
            <h5 className="sh-sub">{tr("m_a5ec2791151c")}</h5>
            <PlanPreflightBlock pre={plan.preflight} />
          </>
        )}
        <h5 className="sh-sub">{tr("m_1abe6a28ff68")}</h5>
        {a.preflight === null
          ? <Unknown why="vom Server nicht geliefert" />
          : a.preflight.length === 0
            ? <span className="sh-muted">{tr("m_64918a515cef")}</span>
            : (
              <ul className="sh-checks">
                {a.preflight.map((c, i) => <CheckLine key={i} check={c.check} status={c.outcome} reason={c.reason} />)}
              </ul>
            )}
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_d903de872294")}</h4>
        <dl className="sh-facts">
          <Fact name="Vorfall wieder geöffnet">{a.incidentReopen === null ? <Unknown /> : a.incidentReopen === 0 ? 'nie' : `${a.incidentReopen}-mal`}</Fact>
          <Fact name="Ausführungsversuche">{a.executionAttempt === null ? <Unknown /> : String(a.executionAttempt)}</Fact>
          <Fact name="Frühere Versuche (Richtlinie)">
            {(() => {
              const f = d?.factors.find(x => x.factor === 'prior_attempts');
              return f ? reasonText(f.reason) : <Unknown why="nicht in der Entscheidung" />;
            })()}
          </Fact>
          <Fact name="Schritte im Verlauf">{String(a.history.length)}</Fact>
          <Fact name="Versuche je Router in 24 h"><Unknown why="keine lesende Route liefert diese Zahl" /></Fact>
        </dl>
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_5fd70311d1c0")}</h4>
        {a.history.length === 0 ? <Unknown why="kein Verlauf geliefert" /> : (
          <ol className="sh-history">
            {a.history.map((h, i) => (
              <li key={i} className="sh-history__item">
                <span className="sh-history__time"><Time ts={h.ts} /></span>
                <span className="sh-history__step">{h.fromState ? `${stateText(h.fromState)} → ` : ''}{stateText(h.toState)}</span>
                <span className="sh-history__actor">{actorText(h.actor)}</span>
                <span className="sh-history__reason">{reasonText(h.reason)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="sh-block">
        <h4 className="sh-block__title">{tr("m_66fb159b3a4d")}</h4>
        <dl className="sh-facts">
          <Fact name="Playbook"><OptText value={a.playbookId} none="keines" text={playbookText} /></Fact>
          <Fact name="Freigabe">{approvalText(a.approvalStatus)}</Fact>
          <Fact name="Sicherung">
            {typeof a.backupVersionId === 'string' ? a.backupVersionId
              : typeof a.backupReason === 'string' ? reasonText(a.backupReason)
              : a.backupVersionId === null && a.backupReason === null ? tr("m_fcf66a3cdfa5")
              : <Unknown why="nicht in der Antwort" />}
          </Fact>
          <Fact name="Ausführung">{a.executionAttempt === 0 ? tr("m_1f22a326ba99") : a.executionAttempt === null ? <Unknown /> : `Versuch ${a.executionAttempt}`}</Fact>
          <Fact name="Nachprüfung">
            {typeof a.verificationResult === 'string'
              ? <Badge tone={verified.tone}>{verified.label}</Badge>
              : <OptText value={a.verificationResult} none="keine Nachprüfung" text={verificationText} />}
          </Fact>
          <Fact name="Rollback">
            {rollbackStatusText(a.rollbackStatus)} <span className="sh-muted">{tr("m_bb71e6bd6459")}{rollbackMechanismText(a.rollbackMechanism)}{a.rollbackStatement ? `; ${reasonText(a.rollbackStatement)}` : ''})</span>
          </Fact>
          <Fact name="Erwartete Auswirkung">
            {impactLines(a.expectedImpact).length === 0
              ? <Unknown why="nicht erfasst" />
              : <ul className="sh-reasons">{impactLines(a.expectedImpact).map(l => <li key={l.key}>{l.label}: {l.value === UNKNOWN ? <Unknown /> : l.value}</li>)}</ul>}
          </Fact>
          <Fact name="Bauteile">
            {a.components === undefined ? <Unknown why="nicht in der Antwort" />
              : a.components.length ? a.components.map(c => `${componentText(c.kind)} ${c.name ?? ''}`.trim()).join(', ')
              : tr("m_b72efa015d5b")}
          </Fact>
          <Fact name="Angelegt / geändert"><Time ts={a.createdAt} /> / <Time ts={a.updatedAt} /></Fact>
        </dl>
      </div>
      </Stale>
    </div>
  );
}

// ── Settings (display only) ──────────────────────────────────────────────

export function SettingsSection({ settings, error }: { settings: Settings | null; error: unknown }) {
  useLanguage();
  return (
    <section className="cfg-section sh-section" aria-labelledby="sh-settings">
      <h3 className="cfg-section__title" id="sh-settings">{tr("m_1bafb2bc9f71")}</h3>
      {settings === null && error !== null && <ErrorBox error={translateMessage(error)} of="list" />}
      {settings === null ? (error === null ? <Spinner text={LOADING_TEXT} /> : null) : (
        <Stale error={translateMessage(error)} ts={settings.generatedAt}>
        <dl className="sh-facts">
          <Fact name="Schalter in den Optionen">{settings.moduleSwitch === null ? <Unknown /> : settings.moduleSwitch ? 'an' : 'aus'}</Fact>
          <Fact name="Modul im Speicher">{settings.enabled === null ? <Unknown /> : settings.enabled ? 'an' : 'aus'}</Fact>
          <Fact name="Abklingzeit">{durationText(settings.limits.cooldown_s ?? null)}</Fact>
          <Fact name="Versuche je 24 h">{countText(settings.limits.max_attempts_24h ?? null)}</Fact>
          <Fact name="Flotten-Pause nach Fehlern">{durationText(settings.limits.fleet_pause_s ?? null)}</Fact>
          <Fact name="Aufbewahrung abgeschlossener Datensätze">{durationText(settings.retentionS)}</Fact>
          <Fact name="Höchstens gespeichert">{countText(settings.maxActions)}</Fact>
        </dl>
        </Stale>
      )}
    </section>
  );
}

// ── The confirmation dialog ──────────────────────────────────────────────

const DIALOG_TITLE: Record<DialogTarget['kind'], string> = localized({
  mode: 'Modus ändern',
  preflight: 'Vorabprüfung starten',
  approve: 'Reparatur freigeben',
  reject: 'Reparatur ablehnen',
  cancel: 'Vorgang abbrechen',
  escalate: 'An Handbearbeitung übergeben',
  release_stuck: 'Hängenden Vorgang beenden',
  hold_release: 'Sperre des Routers aufheben',
  fleet_release: 'Sperre der Flotte aufheben',
  breaker_ack: 'Schutzschalter bestätigen',
});

/** C2-H: states of the admin steps (heal_engine _FLOW_CANCELLABLE, async_escalate, IN_FLIGHT_STATES). */
const CANCELLABLE: ReadonlySet<string> = new Set(['proposed', 'preflight', 'waiting_approval', 'approved']);
const ESCALATABLE: ReadonlySet<string> = new Set(['proposed', 'waiting_approval', 'failed']);
const IN_FLIGHT: ReadonlySet<string> = new Set(['executing', 'verifying', 'rolling_back']);
export let STOPPED_TITLE = tr("m_ddb8e03374e0");
onPanelLanguage(() => { STOPPED_TITLE = tr("m_ddb8e03374e0"); });
export let STOPPED_HINT = tr("m_5f5736be4bc1");
onPanelLanguage(() => { STOPPED_HINT = tr("m_5f5736be4bc1"); });
export let STUCK_HINT = tr("m_ad48164198be");
onPanelLanguage(() => { STUCK_HINT = tr("m_ad48164198be"); });
/** The approval dialog when the record changed under it (gone, no longer waiting, new ticket or preflight). */
/** The latch before the first answer (or after a failed one). */
export let LATCH_UNKNOWN_TITLE = tr("m_e1768edaf789");
onPanelLanguage(() => { LATCH_UNKNOWN_TITLE = tr("m_e1768edaf789"); });
export let LATCH_UNKNOWN_TEXT = tr("m_8ca15f2d3bec");
onPanelLanguage(() => { LATCH_UNKNOWN_TEXT = tr("m_8ca15f2d3bec"); });
/** MANUAL_RECOVERY_REQUIRED when the overview does not say how many. */
export let MANUAL_UNKNOWN_TEXT = tr("m_14e4cdfc7816");
onPanelLanguage(() => { MANUAL_UNKNOWN_TEXT = tr("m_14e4cdfc7816"); });

export let DIALOG_CHANGED_TEXT = tr("m_df907a308008");
onPanelLanguage(() => { DIALOG_CHANGED_TEXT = tr("m_df907a308008"); });

const DIALOG_CONFIRM: Record<DialogTarget['kind'], string> = localized({
  mode: 'Modus setzen',
  preflight: 'Prüfung starten',
  approve: 'Freigeben und ausführen',
  reject: 'Ablehnen',
  cancel: 'Vorgang abbrechen',
  escalate: 'Übergeben',
  release_stuck: 'Vorgang beenden',
  hold_release: 'Sperre aufheben',
  fleet_release: 'Sperre aufheben',
  breaker_ack: 'Bestätigen',
});

/** The root (document or the panel's shadow root) whose active element is the focus. */
function activeIn(el: HTMLElement | null): Element | null {
  const root = el?.getRootNode() as Document | ShadowRoot | undefined;
  return root && 'activeElement' in root ? root.activeElement : null;
}

/**
 * What a key does in the dialog (pure, tested in shDialog.test.mjs): Esc
 * closes (not while a request runs), Tab and Shift+Tab wrap around the
 * focusable elements, and from outside the dialog Tab goes to the first.
 * `index`: the focused element among `count` (-1: outside).
 */
export type DialogKeyAction = { kind: 'close' } | { kind: 'focus'; index: number } | { kind: 'block' } | null;
export function dialogKey(key: string, shift: boolean, count: number, index: number, busy: boolean): DialogKeyAction {
  if (key === 'Escape') return busy ? { kind: 'block' } : { kind: 'close' };
  if (key !== 'Tab') return null;
  if (count === 0) return { kind: 'block' };
  if (index < 0) return { kind: 'focus', index: shift ? count - 1 : 0 };
  if (shift && index === 0) return { kind: 'focus', index: count - 1 };
  if (!shift && index === count - 1) return { kind: 'focus', index: 0 };
  return null; // the browser moves inside the dialog
}

/**
 * A modal dialog (role=dialog, aria-modal): focus moves in, onto "Abbrechen"
 * (a held Enter never sends), Tab stays in, Esc closes (not while the
 * request runs), the focus returns to the button that opened it. The
 * confirm button is disabled until canConfirm(): for an approval the ticked
 * confirmation, every router box ticked (docs 18.10: one per router Home
 * Assistant holds no data of; an unreadable list blocks) AND the record still
 * as the dialog shows it (waiting, same ticket and preflight); else the
 * dialog says the data changed.
 */
export function ConfirmDialog({ controls, detail, ov }: { controls: Controls; detail: Detail | null; ov: Overview | null }) {
  useLanguage();
  const t = controls.flow.dialog;
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const live = useRef(controls);
  live.current = controls;
  useEffect(() => {
    const el = box.current;
    const opener = activeIn(el) as HTMLElement | null;
    const focusables = () => (el ? [...el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])')] : []);
    (cancel.current ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      const f = focusables();
      const now = activeIn(el);
      const act = dialogKey(e.key, e.shiftKey, f.length, el?.contains(now) ? f.indexOf(now as HTMLElement) : -1, live.current.flow.busy);
      if (!act) return;
      e.preventDefault();
      if (act.kind === 'close') live.current.onClose();
      else if (act.kind === 'focus') f[act.index]?.focus();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);
  if (!t) return null;
  const flow = controls.flow;
  const record = detail && detail.action.actionId === t.actionId ? detail.action : null;
  const ticket = record ? ticketOf(detail) : null;
  const name = t.routerId ? routerName(t.routerId, ov) : routerName(record?.routerId, ov);
  const changed = t.kind === 'approve' && !ticketMatches(t, record);
  return (
    <div className="sh-modal">
      <div className="sh-dialog" ref={box} role="dialog" aria-modal="true" aria-labelledby="sh-dialog-title"
        aria-describedby="sh-dialog-text" tabIndex={-1} data-dialog={t.kind}>
        <h3 className="sh-dialog__title" id="sh-dialog-title">{DIALOG_TITLE[t.kind]}</h3>
        <div id="sh-dialog-text" className="sh-dialog__text">
          {t.kind === 'mode' && (
            <p className="sh-p">
              {name}{tr("m_f3e0d98485d1")}<strong>{modeText(t.mode)}</strong>{tr("m_e69d71bb1961")}{' '}
              {t.mode === 'approval'
                ? tr("m_13510f6343b3")
                : tr("m_e5b56741cd97")}
            </p>
          )}
          {t.kind === 'preflight' && (
            <p className="sh-p">{name}{tr("m_ff76288326c1")}</p>
          )}
          {t.kind === 'reject' && (
            <p className="sh-p">{name}{tr("m_a4d2afc17c46")}</p>
          )}
          {t.kind === 'cancel' && (
            <p className="sh-p">{name}{tr("m_6f9b2e23b0e6")}</p>
          )}
          {t.kind === 'escalate' && (
            <p className="sh-p">{name}{tr("m_674f10b73438")}</p>
          )}
          {t.kind === 'release_stuck' && (
            <p className="sh-p">
              {name}{tr("m_78e13d5e8372")}<strong>{tr("m_0e1aa9319648")}</strong>{tr("m_bfd7fa75f66f")}</p>
          )}
          {t.kind === 'hold_release' && (
            <p className="sh-p">{name}{tr("m_1464851694d0")}</p>
          )}
          {t.kind === 'fleet_release' && (
            <p className="sh-p">{tr("m_6ade165fb01f")}</p>
          )}
          {t.kind === 'breaker_ack' && (
            <p className="sh-p">
              {name} · {actionText(t.actionType ?? null)}{tr("m_98f3798ae222")}</p>
          )}
          {t.kind === 'approve' && (
            <>
              {changed && (
                <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-changed="">
                  <strong>{DIALOG_CHANGED_TEXT}</strong>
                </div>
              )}
              {record ? <ApprovalFacts a={record} ov={ov} /> : <Unknown why="der Vorgang ist nicht mehr geladen" />}
              <label className="sh-ack">
                <input type="checkbox" checked={flow.ack} disabled={flow.busy}
                  onChange={e => controls.onAck(e.target.checked)} />
                <span>{ACK_LABEL}</span>
              </label>
              <p className="sh-p sh-muted">{ACK_HINT}</p>
              {ticket && <NeighbourBoxes list={ticket.neighboursToConfirm ?? null} controls={controls} />}
            </>
          )}
        </div>
        <div className="sh-actions">
          <button type="button" className="diag-btn cfg-btn sh-action sh-action--primary" disabled={!canConfirm(flow, ticket)}
            aria-busy={flow.busy || undefined} onClick={() => controls.onConfirm()}>
            {flow.busy ? tr("m_e2308adbdd55") : DIALOG_CONFIRM[t.kind]}
          </button>
          <button type="button" ref={cancel} className="diag-btn cfg-btn sh-action" disabled={flow.busy} onClick={() => controls.onClose()}>
            {tr("m_f7ff1178af20")}</button>
        </div>
      </div>
    </div>
  );
}

/** One box per router to confirm (docs 18.10: no data in Home Assistant; 18.12: might hang behind); an unreadable list: a note, no approval. */
function NeighbourBoxes({ list, controls }: { list: readonly Neighbour[] | null; controls: Controls }) {
  useLanguage();
  if (list === null) {
    return (
      <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-neighbours-unknown="">
        <strong><span aria-hidden="true">⚠ </span>{NEIGHBOURS_UNKNOWN_TEXT}</strong>
      </div>
    );
  }
  if (list.length === 0) return null;
  const acked = ackedNeighbours(controls.flow, list);
  return (
    <fieldset className="sh-neighbours" data-neighbours={list.length}>
      <legend className="sh-neighbours__title">{neighboursTitle(list)}</legend>
      {list.map(n => (
        <label key={n.token} className="sh-ack">
          <input type="checkbox" checked={acked.includes(n.token)} disabled={controls.flow.busy}
            onChange={e => controls.onNeighbourAck(n.token, e.target.checked, list)} />
          <span>{neighbourAckText(n)}</span>
        </label>
      ))}
      {list.some(n => n.reasons.includes('dns')) && <p className="sh-p sh-muted">{NEIGHBOURS_HINT}</p>}
      {list.some(n => n.reasons.includes('placement')) && <p className="sh-p sh-muted" data-placement="">{PLACEMENT_HINT}</p>}
    </fieldset>
  );
}

// ── The screen (pure: everything from props) ─────────────────────────────

export interface ShState {
  overview: Overview | null;
  overviewError: unknown;
  list: ActionList | null;
  listError: unknown;
  settings: Settings | null;
  settingsError: unknown;
  detail: Detail | null;
  detailError: unknown;
  /** The record `detailError` is about (null: none); an error of another record is never shown. */
  detailErrorFor: string | null;
  plan: Plan | null;
  /** The record the plan answer is for (null: no plan answer yet); `plan` null then means "no plan listed". */
  planFor: string | null;
  planError: unknown;
  /** The record `planError` is about (null: none). */
  planErrorFor: string | null;
  loading: boolean;
}

export const SH_INIT: ShState = {
  overview: null, overviewError: null, list: null, listError: null, settings: null, settingsError: null,
  detail: null, detailError: null, detailErrorFor: null, plan: null, planFor: null, planError: null, planErrorFor: null,
  loading: false,
};

export interface ScreenProps {
  state: ShState;
  isAdmin: boolean;
  /** The confirmation flow; shown only when controlsAllowed() (latch open, admin, session). */
  controls?: Controls | null;
  filters: ListFilters;
  selected: string | null;
  onRefresh: () => void;
  onFilters: (f: ListFilters) => void;
  onSelect: (id: string | null) => void;
}

/** True when the tab must show "off": the route is missing or not running, or the module is off. */
export function isOff(state: ShState): boolean {
  if (state.overview?.status === 'module_disabled') return true;
  return state.overview === null && state.overviewError !== null && errorInfo(state.overviewError).kind === 'off';
}

export function SelfHealingScreen({ state, isAdmin, controls = null, filters, selected, onRefresh, onFilters, onSelect }: ScreenProps) {
  useLanguage();
  const ov = state.overview;
  const released = isReleased(ov);
  // the one place that decides: no control unless the latch is open and an admin with a session reads
  const allowed = controls !== null && controlsAllowed(ov, isAdmin, true) ? controls : null;
  const ctx: ShCtxValue = { released, ov, controls: allowed };
  const body = (() => {
    if (isOff(state)) {
      // an "off" answer from before and a failed refresh: the box stays, marked as outdated (the reason once, in the note)
      if (ov !== null) return <Stale error={state.overviewError} ts={ov.generatedAt} onRetry={onRefresh}><OffBox /></Stale>;
      // no answer, but the route is missing or not running (kind 'off'): the box and that reason
      return (
        <>
          <OffBox />
          {translateMessage(state.overviewError !== null && <div className="cfg-hint" role="note">{translateMessage(errorInfo(state.overviewError).message)}</div>)}
        </>
      );
    }
    if (ov === null) {
      if (state.overviewError !== null) return <ErrorBox error={state.overviewError} of="overview" onRetry={onRefresh} />;
      return <Spinner text={LOADING_TEXT} />;
    }
    // an answer from before stays on screen, marked as outdated with its time (Stale)
    const odd = unknownStatus(ov);
    const status = odd !== null && (
      <div className="cfg-notice cfg-notice--warn sh-error" role="alert" data-status={odd}>
        {tr("m_7f20d8ed402b")}{odd}{tr("m_672280469dbd")}</div>
    );
    // the server decides what a reader sees; the tab hides the rest from non-admins (an admin is never told otherwise)
    if (!isAdmin) {
      return <>{status}<ManualAlert ov={ov} /><Stale error={state.overviewError} ts={ov.generatedAt} onRetry={onRefresh}><OverviewSection ov={ov} masked /></Stale></>;
    }
    const noSession = released && ov.viewer?.session !== true;
    const detail = selected ? (
      <DetailPanel detail={state.detail?.action.actionId === selected ? state.detail : null}
        detailError={state.detailErrorFor === selected ? state.detailError : null}
        plan={state.planFor === selected ? state.plan : undefined}
        planError={state.planErrorFor === selected ? state.planError : null} loading={state.loading} onRetry={onRefresh} />
    ) : null;
    return (
      <>
        {status}
        <ManualAlert ov={ov} />
        {noSession && <div className="cfg-notice cfg-notice--info sh-observe" role="note" data-note="no-session">{NO_SESSION_TEXT}</div>}
        <Stale error={state.overviewError} ts={ov.generatedAt} onRetry={onRefresh}>
          <OverviewSection ov={ov} masked={false} />
          <RoutersSection ov={ov} settings={state.settings} />
          {ov.escalation && <EscalationSection esc={ov.escalation} />}
        </Stale>
        <RecordsSection list={state.list} listError={state.listError} ov={ov} filters={filters} selected={selected}
          onFilters={onFilters} onSelect={onSelect} onRetry={onRefresh} detail={detail} />
        <SettingsSection settings={state.settings} error={state.settingsError} />
      </>
    );
  })();
  // the notice of a refused step: next to its button when that record is shown (DetailPanel), else here at the top
  const shownId = selected && state.detail?.action.actionId === selected ? selected : null;
  const shownStep = state.detail?.action.state ?? null;
  const inDetail = allowed !== null && noticeInDetail(allowed.flow.result, shownId)
    && ((allowed.flow.result?.step === 'preflight' && shownStep === 'proposed')
      || (allowed.flow.result?.step === 'approve' && shownStep === 'waiting_approval'));
  const topNotice = allowed !== null && !inDetail ? <FlowNotice controls={allowed} place="top" /> : null;
  return (
    <ShCtx.Provider value={ctx}>
      <Frame loading={state.loading} onRefresh={onRefresh} overview={ov} live={translateMessage(controls?.flow.result?.text ?? null)} notice={topNotice}>
        {state.loading && ov !== null && <Spinner text="Aktualisiere …" />}
        {body}
        {allowed && allowed.flow.dialog && <ConfirmDialog controls={allowed} detail={state.detail} ov={ov} />}
      </Frame>
    </ShCtx.Provider>
  );
}

// ── Container (fetching and polling; GET only, through ShApi) ────────────

/** Merge one load into the state: a new answer replaces, a failure keeps the last answer and says so. */
export function applyLoad(prev: ShState, r: LoadResult): ShState {
  const next: ShState = { ...prev, loading: false };
  if (r.overview.ok) { next.overview = r.overview.value; next.overviewError = null; } else {
    next.overviewError = r.overview.error;
    // off or gone: nothing from before is shown as current
    const kind = errorInfo(r.overview.error).kind;
    if (kind === 'off' || kind === 'forbidden' || kind === 'gone') next.overview = null;
  }
  if (r.list) { if (r.list.ok) { next.list = r.list.value; next.listError = null; } else next.listError = r.list.error; }
  if (r.settings) { if (r.settings.ok) { next.settings = r.settings.value; next.settingsError = null; } else next.settingsError = r.settings.error; }
  if (r.selected === null) {
    next.detail = null; next.detailError = null; next.detailErrorFor = null;
    next.plan = null; next.planFor = null; next.planError = null; next.planErrorFor = null;
  } else {
    if (r.detail) {
      if (r.detail.ok) { next.detail = r.detail.value; next.detailError = null; next.detailErrorFor = null; } else {
        next.detailError = r.detail.error;
        next.detailErrorFor = r.selected;
        if (prev.detail?.action.actionId !== r.selected) next.detail = null;
      }
    }
    if (r.plan) {
      if (r.plan.ok) { next.plan = r.plan.value; next.planFor = r.selected; next.planError = null; next.planErrorFor = null; } else {
        next.planError = r.plan.error;
        next.planErrorFor = r.selected;
        if (prev.planFor !== r.selected) { next.plan = null; next.planFor = null; }
      }
    }
  }
  return next;
}

export function SelfHealingView({ api, writeApi = null, isAdmin = false, lang = 'de' }: { api: ShApi; writeApi?: ShWriteApi | null; isAdmin?: boolean; lang?: ShLang }) {
  useLanguage();
  const [state, setState] = useState<ShState>(SH_INIT);
  const [flowState, setFlowState] = useState<FlowState>(FLOW_INIT);
  const [filters, setFilters] = useState<ListFilters>(DEFAULT_LIST_FILTERS);
  const [selected, setSelected] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const lastMs = useRef<number | null>(null);
  const loader = useRef<ShLoader | null>(null);

  // one loader per api: it aborts the running load on unmount (dispose) and before a load asked for by hand
  useEffect(() => {
    const l = createShLoader({
      api, isAdmin,
      onStart: () => setState(s => ({ ...s, loading: true })),
      onResult: r => setState(prev => applyLoad(prev, r)),
    });
    loader.current = l;
    return () => {
      l.dispose();
      if (loader.current === l) loader.current = null;
    };
  }, [api, isAdmin]);

  const load = useCallback((how: LoadHow) => {
    if (loader.current?.load(selectedRef.current, how)) lastMs.current = Date.now();
  }, [api, isAdmin]); // a new loader (new api or role) is a new load
  const refresh = useCallback(() => load('now'), [load]);

  // open: load now; a new selection loads its record (and everything else) at once
  useEffect(() => {
    if (pageVisible()) load('now');
    else lastMs.current = null;
  }, [load, selected]);

  // at most every 60 s while visible, never two at once; nothing while off, forbidden or gone
  useEffect(() => {
    const check = () => {
      const s = stateRef.current;
      const kind = s.overview === null && s.overviewError !== null ? errorInfo(s.overviewError).kind : null;
      const stopped = kind === 'forbidden' || kind === 'gone' || kind === 'off' || s.overview?.status === 'module_disabled';
      if (shouldPoll({ visible: pageVisible(), lastMs: lastMs.current, nowMs: Date.now(), stopped })) load('poll');
    };
    const id = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [load]);

  // a record in the preflight (just started): ask again every 2 s until it waits for the approval
  // or ended, at most 2 min; so a blocked preflight shows at once and never an old approval button
  const followSince = useRef<{ id: string; ms: number } | null>(null);
  const shown = state.detail?.action ?? null;
  useEffect(() => {
    if (shown === null || shown.state !== 'preflight') {
      followSince.current = null;
      return undefined;
    }
    if (followSince.current?.id !== shown.actionId) followSince.current = { id: shown.actionId, ms: Date.now() };
    if (!followPreflight({ state: shown.state, sinceMs: followSince.current.ms, nowMs: Date.now() })) return undefined;
    // hidden page: no follow-up (the 60 s poll takes over when it is visible again)
    const id = setTimeout(() => { if (pageVisible()) load('now'); }, PREFLIGHT_FOLLOW_MS);
    return () => clearTimeout(id);
    // a failed load keeps the old record object: its error re-arms the follow-up
  }, [shown, state.detailError, load]);

  // the confirmation flow: the only way to the writing client; after every answer the tab reloads,
  // and a started preflight selects its new record (its id comes with the answer)
  const flow = useMemo(
    () => (writeApi ? createShFlow({
      write: writeApi,
      onChange: setFlowState,
      onDone: (target, result) => {
        if (target.kind === 'preflight' && result?.ok && result.actionId && result.actionId !== selectedRef.current) {
          setSelected(result.actionId); // the selection effect loads it
        } else {
          load('now');
        }
      },
    }) : null),
    [writeApi, load],
  );
  const controls = useMemo<Controls | null>(() => (flow ? {
    flow: flowState,
    onOpen: t => flow.open(t),
    onClose: () => flow.close(),
    onAck: v => flow.setAck(v),
    onNeighbourAck: (token, v, list) => flow.setNeighbourAck(token, v, list),
    // the record as the tab holds it NOW (with its routers to confirm): an approval is sent only if it still matches the dialog
    onConfirm: () => { void flow.confirm(ticketOf(stateRef.current.detail)); },
    onDismiss: () => flow.dismiss(),
    lang,
  } : null), [flow, flowState, lang, getLocale()]);
  // the rights went away (latch shut, session gone, no admin): an open dialog closes
  const allowedNow = controlsAllowed(state.overview, isAdmin, writeApi !== null);
  useEffect(() => {
    if (flow && mustCloseDialog(flowState, allowedNow)) flow.close();
  }, [flow, flowState, allowedNow]);

  const onSelect = useCallback((id: string | null) => setSelected(id), []);
  return (
    <SelfHealingScreen state={state} isAdmin={isAdmin} controls={controls} filters={filters} selected={selected}
      onRefresh={refresh} onFilters={setFilters} onSelect={onSelect} />
  );
}
