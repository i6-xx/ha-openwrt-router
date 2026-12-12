import { localized, subscribeLanguage as onPanelLanguage, t as tr } from "../../i18n/index.ts";
/**
 * shLogic.ts — pure logic of the "Self-Healing" tab: parsers of the five
 * GET routes of heal_views.py, the error mapping, the texts of codes, the
 * rule when a control may be shown (controlsAllowed) and the small view
 * helpers. No React, no network.
 *
 * Rule "truth or unknown": a value the server did not send, or sent in an
 * unexpected form, is null and shown as "unbekannt" (with the reason where
 * there is one), never as 0, "aus" or OK. A code without a German text is
 * shown as the raw code. An answer of the wrong shape (no JSON, a list that
 * is not a list, a record without its id) is an error (ShApiError
 * 'invalid_body'), never an empty or calm state.
 */

import { DASH, POLL_MIN_MS, routerLabel, shouldFetch } from '../wifi/wifiLogic.ts';
import {
	ACTION_TEXT, ACTOR_TEXT, APPROVAL_TEXT, CAUSE_LEVEL_TEXT, CAUSE_STATUS_TEXT, CAUSE_TEXT, CHECK_ID_TEXT, CHECK_STATUS_TEXT,
	CHECK_TEXT, COMPONENT_TEXT, DISRUPTION_TEXT, ESCALATION_TEXT, FACT_TEXT, FAMILY_TEXT, IMPACT_TEXT, INCIDENT_TEXT,
	MODE_TEXT, OUTCOME_TEXT, PERMISSION_TEXT, PLAYBOOK_TEXT, REASON_PATTERNS, REASON_TEXT, ROLLBACK_MECHANISM_TEXT,
	ROLLBACK_STATUS_TEXT, ROUTE_TEXT, STATE_TEXT, VERIFICATION_TEXT,
} from './shTexts.ts';
import type {
	ActionList, ActionRow, BreakerKey, Candidate, Cause, Change, Check, Contribution, Counts, Decision, Detail, Escalation,
	EscalationItem, Explanation,
	Factor,
	Facts,
	Flags, Gate, HistoryEntry, Hold, Impact, Neighbour, NeighbourReason, Opt, Overview, Plan, PlanCheck,
	PlanPreflight, Policy, RecordDetail, Risk, RouterRow, RouterSetting, Rule, Settings,
} from './shTypes';

export { DASH, POLL_MIN_MS };

// ── Constants ────────────────────────────────────────────────────────────

export const TAB_ID = 'selfhealing';
export const TAB_TITLE = 'Self-Healing';
/** After Network Diagnostics (30), before WiFi Intelligence (40). */
export const TAB_ORDER = 35;

export let UNKNOWN = tr("m_a418e69e9fbe");
onPanelLanguage(() => { UNKNOWN = tr("m_a418e69e9fbe"); });

/**
 * The line at the top of the tab, in every state (also loading, error and
 * off). The delivery latch decides which one: shut (the shipped default, or
 * unknown) says "observes only"; open says "only with an approval". No
 * version or date is promised.
 */
export let OBSERVE_TITLE = tr("m_7fd60df80378");
onPanelLanguage(() => { OBSERVE_TITLE = tr("m_7fd60df80378"); });
export let OBSERVE_TEXT =
  tr("m_e88bf574661b")
  + tr("m_386a69f65ace")
  + tr("m_71bd8f642832");
onPanelLanguage(() => {
  OBSERVE_TEXT =
    tr("m_e88bf574661b")
    + tr("m_386a69f65ace")
    + tr("m_71bd8f642832");
});
export let RELEASED_TITLE = tr("m_8e6aa6bf92a7");
onPanelLanguage(() => { RELEASED_TITLE = tr("m_8e6aa6bf92a7"); });
export let RELEASED_TEXT =
  tr("m_6ae78a052563")
  + tr("m_ad35d3a1b60c");
onPanelLanguage(() => {
  RELEASED_TEXT =
    tr("m_6ae78a052563")
    + tr("m_ad35d3a1b60c");
});
/** Administrators with an open latch but without a login session (a long-lived token): they read, they do not change. */
export let NO_SESSION_TEXT =
  tr("m_5adf63a4e3df");
onPanelLanguage(() => { NO_SESSION_TEXT = tr("m_5adf63a4e3df"); });
export let ROLLBACK_LINE = tr("m_d84de17dac30");
onPanelLanguage(() => { ROLLBACK_LINE = tr("m_d84de17dac30"); });
export let OFF_TITLE = tr("m_b7606a7dbe50");
onPanelLanguage(() => { OFF_TITLE = tr("m_b7606a7dbe50"); });
export let OFF_HOW =
  tr("m_9c6d5c4dc6f8");
onPanelLanguage(() => { OFF_HOW = tr("m_9c6d5c4dc6f8"); });
export let NOT_RUNNING_TEXT = tr("m_9cfbe5c31c57");
onPanelLanguage(() => { NOT_RUNNING_TEXT = tr("m_9cfbe5c31c57"); });
export let LOADING_TEXT = tr("m_8d28e2e17771");
onPanelLanguage(() => { LOADING_TEXT = tr("m_8d28e2e17771"); });
export let EMPTY_TITLE = tr("m_2295259892cc");
onPanelLanguage(() => { EMPTY_TITLE = tr("m_2295259892cc"); });
export let EMPTY_TEXT =
  tr("m_ae732be18152");
onPanelLanguage(() => { EMPTY_TEXT = tr("m_ae732be18152"); });
export let MASKED_TEXT =
  tr("m_0331a1633dbc");
onPanelLanguage(() => { MASKED_TEXT = tr("m_0331a1633dbc"); });
export let NO_CANDIDATE_TEXT =
  tr("m_6394c940bd9c");
onPanelLanguage(() => { NO_CANDIDATE_TEXT = tr("m_6394c940bd9c"); });
export let CANDIDATE_LABEL = tr("m_82f5b2f88202");
onPanelLanguage(() => { CANDIDATE_LABEL = tr("m_82f5b2f88202"); });
export let CANDIDATE_NOTE =
  tr("m_40cb9889aa5e");
onPanelLanguage(() => { CANDIDATE_NOTE = tr("m_40cb9889aa5e"); });
/** The line under a hold whose reason speaks of an action's outcome (the tab never ran one). */
export let HOLD_OUTCOME_NOTE =
  tr("m_fb206c6da5a1");
onPanelLanguage(() => { HOLD_OUTCOME_NOTE = tr("m_fb206c6da5a1"); });
/** Hold reasons that speak of an action's outcome (heal_model.HoldReason). */
export const OUTCOME_HOLDS: readonly string[] = ['outcome_unknown', 'outcome_escalated'];
/** Next to every mode other than "observe", while the latch is shut. */
export let MODE_NOTE = tr("m_9ba2cc9a91eb");
onPanelLanguage(() => { MODE_NOTE = tr("m_9ba2cc9a91eb"); });
export let ROUTERS_MISSING_TEXT =
  tr("m_84a05a3c1609");
onPanelLanguage(() => { ROUTERS_MISSING_TEXT = tr("m_84a05a3c1609"); });
export let STALE_LABEL = tr("m_d9075b29ee27");
onPanelLanguage(() => { STALE_LABEL = tr("m_d9075b29ee27"); });
/** The overview states this tab knows; any other is shown raw. */
export const KNOWN_STATUS: readonly string[] = ['on', 'module_disabled'];
/** Every request of the tab ends after this (no other tab has a timeout; DECIDED: 30 s). */
export const REQUEST_TIMEOUT_MS = 30_000;
/**
 * Under a policy whose missing facts include `open_security_findings` (package
 * K1): the Security Center gave no answer, so the risk is high and the
 * candidate cannot be assessed. It names the possible causes, never claims
 * one, and points at the Security Center, not at a new diagnosis.
 */
export const SECURITY_FACT = 'open_security_findings';
export let SECURITY_UNKNOWN_TEXT =
  tr("m_58ba3e3290e3")
  + tr("m_c53458d10cc1")
  + tr("m_6c011b15b64d");
onPanelLanguage(() => {
  SECURITY_UNKNOWN_TEXT =
    tr("m_58ba3e3290e3")
    + tr("m_c53458d10cc1")
    + tr("m_6c011b15b64d");
});
export let BLOCKED_RISKY_UNKNOWN = tr("m_3a349c396283");
onPanelLanguage(() => { BLOCKED_RISKY_UNKNOWN = tr("m_3a349c396283"); });

export const RISK_TEXT: Readonly<Record<number, string>> = localized({
  0: 'Risiko 0 – nur lesend',
  1: 'Risiko 1 – niedrig',
  2: 'Risiko 2 – mittel',
  3: 'Risiko 3 – hoch',
});

/** Open states of a record (everything that is not terminal). */
export const OPEN_STATES: readonly string[] = [
  'detected', 'analyzed', 'proposed', 'preflight', 'waiting_approval', 'approved', 'executing', 'verifying', 'failed',
  'rollback_pending', 'rolling_back',
];
export const ALL_STATES: readonly string[] = [
  ...OPEN_STATES, 'resolved', 'rejected', 'cancelled', 'rolled_back', 'escalated', 'manual_recovery_required',
];

export const ROUTER_ID_RE = /^rtr_[0-9a-f]{32}$/;
export const ACTION_ID_RE = /^rem_[0-9a-f]{32}$/;
/** Codes the server sends (states, reasons, incident types …): never free text. */
const CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

// ── Errors ───────────────────────────────────────────────────────────────

export class ShApiError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly details: { field?: string; reason?: string };

  constructor(status: number | null, code: string, details: { field?: string; reason?: string } = {}) {
    super(tr("m_628f509d0312", { p0: status ?? '-', p1: code || 'unknown' }));
    this.name = 'ShApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type ErrorKind = 'failed' | 'forbidden' | 'gone' | 'off' | 'missing' | 'invalid' | 'broken' | 'timeout';
export interface ErrorInfo {
  kind: ErrorKind;
  message: string;
  /** A few words for the "outdated" note above an answer from before. */
  short: string;
  retry: boolean;
}

/** The answer had status 2xx but no JSON or the wrong shape (`field`: what was wrong). */
export function invalidBody(field: string, status: number | null = null): ShApiError {
  return new ShApiError(status, 'invalid_body', { field });
}

/** What a failed request means. `of`: the overview (the tab's first answer), the list or one record. */
export function errorInfo(err: unknown, of: 'overview' | 'list' | 'record' = 'overview'): ErrorInfo {
  const failed = of === 'record'
    ? tr("m_a7e280b38fcc")
    : tr("m_fd201d9a4e20");
  const what = of === 'record' ? tr("m_950a05a9ed30") : of === 'list' ? tr("m_a69e9ee676c9") : tr("m_779307aa22eb");
  if (!(err instanceof ShApiError)) return { kind: 'failed', message: failed, short: tr("m_f99fda495b23"), retry: true };
  if (err.code === 'invalid_body') {
    const field = err.details.field && CODE_RE.test(err.details.field) ? err.details.field : null;
    return {
      kind: 'broken',
      message: tr("m_900d7a60f4ab", { p0: what, p1: err.status ?? UNKNOWN, p2: field ? `, Teil ${field}` : '' }),
      short: tr("m_6c20a33ce0ca"),
      retry: true,
    };
  }
  if (err.code === 'timeout') {
    return {
      kind: 'timeout',
      message: tr("m_339ab9ae6f7f", { p0: what, p1: REQUEST_TIMEOUT_MS / 1000 }),
      short: tr("m_7f4e1217ceee", { p0: REQUEST_TIMEOUT_MS / 1000 }),
      retry: true,
    };
  }
  switch (err.status) {
    case 401:
      return { kind: 'forbidden', message: tr("m_d63a9bd28f9f"), short: tr("m_46c1d27befa4"), retry: false };
    case 403:
      return {
        kind: 'forbidden',
        message: of === 'overview'
          ? tr("m_c9aff2e859a2")
          : tr("m_16d5bc54137c"),
        short: tr("m_7b9d4dd364e3"),
        retry: false,
      };
    case 404:
      if (err.code === 'unknown_action') {
        return { kind: 'missing', message: tr("m_e9e60a2fb844"), short: tr("m_12e9f68a8824"), retry: false };
      }
      // no route: the module was off when Home Assistant started (routes are registered with the first start)
      return { kind: 'off', message: NOT_RUNNING_TEXT, short: tr("m_e22e6f44f1bb"), retry: true };
    case 410:
      return { kind: 'gone', message: tr("m_981b953c110d"), short: tr("m_98ccc8fc6463"), retry: false };
    case 503:
      if (err.code === 'not_running') return { kind: 'off', message: NOT_RUNNING_TEXT, short: tr("m_e22e6f44f1bb"), retry: true };
      return { kind: 'failed', message: failed, short: tr("m_f329d5f3bdab"), retry: true };
    case 400: {
      const field = err.details.field && CODE_RE.test(err.details.field) ? err.details.field : null;
      return { kind: 'invalid', message: tr("m_f545fee23214", { p0: field ? ` (Feld ${field})` : '' }), short: tr("m_d8069196f319"), retry: false };
    }
    default:
      return { kind: 'failed', message: failed, short: err.status !== null ? tr("m_793596fc0e46", { p0: err.status }) : tr("m_f99fda495b23"), retry: true };
  }
}

/**
 * The note above an answer kept from before a failed refresh: it says the
 * values are old and from when, never that nothing is shown.
 */
export function staleText(ts: number | null | undefined, err: unknown): string {
  const why = errorInfo(err).short;
  const when = timeText(ts);
  return when === UNKNOWN
    ? tr("m_e29829aa5a23", { p0: why })
    : tr("m_12314de1a1a9", { p0: why, p1: when });
}

// ── Reading values (unknown stays null) ─────────────────────────────────

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null;
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
function int(v: unknown): number | null {
  const n = num(v);
  return n !== null && Number.isInteger(n) ? n : null;
}
/** A count: a whole number >= 0; anything else (also a negative number) is unknown. */
function count(v: unknown): number | null {
  const n = int(v);
  return n !== null && n >= 0 ? n : null;
}
function bool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}
/** A code of the server (short, no spaces); anything else is unknown. */
function code(v: unknown): string | null {
  return typeof v === 'string' && CODE_RE.test(v) ? v : null;
}
function codes(v: unknown): string[] {
  return arr(v).map(code).filter((c): c is string => c !== null);
}
/** A hash the server binds an approval to (64 hex). */
export const HASH_RE = /^[0-9a-f]{64}$/;
/** One part of a breaker key as heal_views accepts it (action type, component): the model's token rule (heal_model._TOKEN_RE). */
/** A neighbour token (heal_preflight.NEIGHBOUR_TOKEN_RE) and the most the routes take (NEIGHBOURS_MAX). */
export const NEIGHBOUR_TOKEN_RE = /^n[0-9a-f]{16}$/;
export const NEIGHBOURS_MAX = 16;
export const BREAKER_PART_RE = /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,63}$/;
function breakerPart(v: unknown): string | null {
  return typeof v === 'string' && BREAKER_PART_RE.test(v) ? v : null;
}
function hash(v: unknown): string | null {
  return typeof v === 'string' && HASH_RE.test(v) ? v : null;
}
/** Looks like an address (IPv4, MAC, IPv6): never shown as a name, whatever the server sends. */
const ADDRESS_LIKE = /\b\d{1,3}(?:\.\d{1,3}){3}\b|(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}|[0-9a-f]{0,4}:[0-9a-f]{0,4}:[0-9a-f:]*/i;
/** A router name: 1..64 printable characters, no address; anything else is no name (null). */
export function nameOf(v: unknown, routerId: string | null = null): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  // eslint-disable-next-line no-control-regex
  if (!t || t.length > 64 || /[\u0000-\u001f\u007f]/.test(t) || ADDRESS_LIKE.test(t)) return null;
  if (idDerived(t, routerId)) return null;
  return t;
}

/**
 * A "name" that only carries an id is none (the server drops these too,
 * heal_views._plain_name): an internal id (rtr_…, rem_…, a 26-char entry
 * ULID), the router's own id, or a piece of it of six or more characters.
 */
export function idDerived(name: string, routerId: string | null = null): boolean {
  const f = name.toLowerCase();
  if (/\b(rtr|rem)_[0-9a-f]{6,}/.test(f) || /\b[0-9a-hjkmnp-tv-z]{26}\b/.test(f)) return true;
  if (routerId) {
    const id = routerId.toLowerCase();
    if (f.includes(id) || (f.length >= 6 && id.includes(f.replace(/^router\s+/, '')))) return true;
  }
  return false;
}
function routerId(v: unknown): string | null {
  return typeof v === 'string' && ROUTER_ID_RE.test(v) ? v : null;
}
function actionId(v: unknown): string | null {
  return typeof v === 'string' && ACTION_ID_RE.test(v) ? v : null;
}
/** A key that may be missing (undefined), explicitly null (null), or a value; a malformed value is unknown. */
function opt<T>(o: Obj | null, key: string, read: (v: unknown) => T | null): Opt<T> {
  if (!o || !Object.prototype.hasOwnProperty.call(o, key)) return undefined;
  const v = o[key];
  if (v === null) return null;
  const r = read(v);
  return r === null ? undefined : r;
}
/** A list that may be missing (undefined: unknown); an explicit null is "none" ([]). */
function optList<T>(o: Obj | null, key: string, read: (x: unknown) => T): T[] | undefined {
  if (!o || !Object.prototype.hasOwnProperty.call(o, key)) return undefined;
  const v = o[key];
  if (v === null) return [];
  return Array.isArray(v) ? v.map(read) : undefined;
}

export function parseHold(v: unknown): Hold | null {
  const h = obj(v);
  if (!h) return null;
  return {
    reason: code(h.reason),
    fleet: bool(h.fleet),
    noEnd: bool(h.no_end),
    remainingS: num(h.remaining_s),
    actionId: actionId(h.action_id),
  };
}

function parseRouter(v: unknown): RouterRow | null {
  const r = obj(v);
  const id = r ? routerId(r.router_id) : null;
  if (!r || !id) return null;
  return {
    routerId: id,
    name: nameOf(r.name, id),
    loaded: bool(r.loaded),
    configuredMode: code(r.configured_mode),
    effectiveMode: code(r.effective_mode),
    held: bool(r.held),
    hold: parseHold(r.hold),
    open: count(r.open),
  };
}

function parseCounts(v: unknown): Counts {
  const c = obj(v) ?? {};
  const by = obj(c.by_state) ?? {};
  const byState: Record<string, number> = {};
  let byStateUnreadable = 0;
  for (const [k, n] of Object.entries(by)) {
    const value = count(n);
    if (code(k) && value !== null) byState[k] = value;
    else byStateUnreadable += 1;
  }
  return {
    total: count(c.total), open: count(c.open), byState, byStateUnreadable,
    routers: count(c.routers), routersHeld: count(c.routers_held),
  };
}

function parseEscalation(v: unknown): Escalation | null {
  const e = obj(v);
  if (!e) return null;
  const c = obj(e.counts) ?? {};
  const f = obj(e.fleet) ?? {};
  return {
    breakersOpen: count(c.breakers_open),
    breakersHalfOpen: count(c.breakers_half_open),
    fleet: {
      paused: bool(f.paused), cause: code(f.cause), remainingS: num(f.remaining_s), endUnknown: bool(f.end_unknown),
      failures24h: count(f.failures_24h), threshold: count(f.threshold),
    },
    keys: arr(e.keys).map((x): BreakerKey => {
      const k = obj(x) ?? {};
      return {
        routerId: routerId(k.router_id), actionType: code(k.action_type), phase: code(k.phase), failures: count(k.failures),
        cause: code(k.cause), cooldownRemainingS: num(k.cooldown_remaining_s),
      };
    }),
    items: arr(e.items).map((x): EscalationItem => {
      const i = obj(x) ?? {};
      return {
        kind: code(i.kind), cause: code(i.cause), routerId: routerId(i.router_id), actionId: actionId(i.action_id),
        actionType: code(i.action_type), component: breakerPart(i.component), sinceSAgo: num(i.since_s_ago), remainingS: num(i.remaining_s),
      };
    }),
    itemsDropped: count(e.items_dropped),
  };
}

export function parseOverview(body: unknown): Overview {
  const b = obj(body);
  if (!b) throw invalidBody('body');
  if (typeof b.status !== 'string') throw invalidBody('status');
  if (!obj(b.counts)) throw invalidBody('counts');
  const f = obj(b.fleet) ?? {};
  const routers = Array.isArray(b.routers)
    ? b.routers.map(parseRouter).filter((r): r is RouterRow => r !== null)
    : null;
  const routersUnreadable = Array.isArray(b.routers) && routers !== null ? b.routers.length - routers.length : 0;
  return {
    // the raw status, also one this tab does not know (an odd one is cut to 64 characters, never dropped)
    status: code(b.status) ?? b.status.slice(0, 64),
    generatedAt: num(b.generated_at),
    releaseMode: code(b.release_mode),
    writePath: bool(b.write_path),
    writePathReleased: bool(b.write_path_released),
    viewer: obj(b.viewer) ? { admin: bool(obj(b.viewer)!.admin), session: bool(obj(b.viewer)!.session) } : null,
    escalation: parseEscalation(b.escalation),
    automaticRollback: code(b.automatic_rollback),
    fleet: {
      paused: bool(f.paused),
      held: bool(f.held),
      pauseReason: code(f.pause_reason),
      pauseRemainingS: num(f.pause_remaining_s),
      hold: parseHold(f.hold),
    },
    counts: parseCounts(b.counts),
    lastActivity: num(b.last_activity),
    routers,
    routersUnreadable,
    pendingIncidents: count(b.pending_incidents),
  };
}

function parseFlags(v: unknown): Flags {
  const f = obj(v) ?? {};
  return {
    interrupted: bool(f.interrupted),
    inMaintenance: bool(f.in_maintenance),
    acknowledgedByAdmin: bool(f.acknowledged_by_admin),
    holdReleased: bool(f.hold_released),
  };
}

function parseRow(v: unknown): ActionRow | null {
  const a = obj(v);
  const id = a ? actionId(a.action_id) : null;
  if (!a || !id) return null;
  const decision = obj(a.decision);
  return {
    actionId: id,
    routerId: routerId(a.router_id),
    state: code(a.state),
    terminal: bool(a.terminal),
    createdAt: num(a.created_at),
    updatedAt: num(a.updated_at),
    actionType: code(a.action_type),
    incidentId: code(a.incident_id),
    incidentType: code(a.incident_type),
    incidentReopen: count(a.incident_reopen),
    // the list sends cause_code/cause_level and the outcome; the detail sends objects
    causeCode: causeCodeOf(a),
    causeLevel: code(a.cause_level) ?? code(obj(a.cause)?.level),
    decision: code(a.decision) ?? (decision ? code(decision.outcome) : null),
    riskClass: int(a.risk_class) ?? int(obj(a.risk)?.risk_class),
    flags: parseFlags(a.flags),
  };
}

/** The cause code of a list row (`cause_code`) or a detail (`cause.code`): missing is unknown, null is "no cause". */
function causeCodeOf(a: Obj): Opt<string> {
  if (Object.prototype.hasOwnProperty.call(a, 'cause_code')) return opt(a, 'cause_code', code);
  if (!Object.prototype.hasOwnProperty.call(a, 'cause')) return undefined;
  if (a.cause === null) return null;
  const c = obj(a.cause);
  return c ? opt(c, 'code', code) : undefined;
}

export function parseActions(body: unknown): ActionList {
  const b = obj(body);
  if (!b) throw invalidBody('body');
  if (!Array.isArray(b.actions)) throw invalidBody('actions');
  const actions = b.actions.map(parseRow).filter((r): r is ActionRow => r !== null);
  return {
    generatedAt: num(b.generated_at),
    total: count(b.total),
    limit: count(b.limit),
    offset: count(b.offset),
    actions,
    received: b.actions.length,
    unreadable: b.actions.length - actions.length,
  };
}

function parseDecision(v: unknown): Decision | null {
  const d = obj(v);
  if (!d) return null;
  return {
    outcome: code(d.outcome),
    score: num(d.score),
    factors: arr(d.factors).map((x): Factor => {
      const f = obj(x) ?? {};
      return { factor: code(f.factor), value: num(f.value), reason: code(f.reason) };
    }),
    why: code(d.why),
    whyNot: code(d.why_not),
  };
}

function parseRisk(v: unknown): Risk | null {
  const r = obj(v);
  if (!r) return null;
  return { riskClass: int(r.risk_class), reasons: codes(r.reasons) };
}

function parseCause(v: unknown): Cause | null {
  const c = obj(v);
  if (!c) return null;
  return {
    code: opt(c, 'code', code), status: code(c.status), level: code(c.level), confidence: num(c.confidence),
    sourceFamilies: codes(c.source_families),
  };
}

function parseChecks(v: unknown): Check[] | null {
  if (!Array.isArray(v)) return null;
  return v.map((x): Check => {
    const c = obj(x) ?? {};
    return { check: code(c.check), outcome: code(c.outcome), reason: code(c.reason) };
  });
}

function parseChange(x: unknown): Change {
  const c = obj(x) ?? {};
  return { kind: code(c.kind), target: code(c.target), effect: code(c.effect) };
}

function parseImpact(v: unknown): Impact | null {
  const i = obj(v);
  if (!i) return null;
  const out: Record<string, number | string | null> = {};
  for (const [k, x] of Object.entries(i)) {
    if (!code(k)) continue;
    if (Array.isArray(x)) out[k] = x.length; // dependants: router ids -> their number (never the ids)
    else out[k] = num(x) ?? code(x);
  }
  return out;
}

export function parseDetail(body: unknown): Detail {
  const b = obj(body);
  if (!b) throw invalidBody('body');
  const a = obj(b.action);
  const row = a ? parseRow(a) : null;
  if (!a || !row) throw invalidBody('action');
  // backup_ref / verification: missing is unknown, an explicit null is "none"
  const backup = opt(a, 'backup_ref', obj);
  const verification = opt(a, 'verification', obj);
  const rollback = obj(a.rollback);
  const execution = obj(a.execution);
  const action: RecordDetail = {
    ...row,
    cause: opt(a, 'cause', parseCause),
    decisionDetail: parseDecision(a.decision),
    risk: parseRisk(a.risk),
    history: arr(a.history).map((x): HistoryEntry => {
      const h = obj(x) ?? {};
      return { fromState: code(h.from_state), toState: code(h.to_state), ts: num(h.ts), actor: code(h.actor), reason: code(h.reason) };
    }),
    preflight: parseChecks(a.preflight),
    approvalStatus: code(obj(a.approval)?.status),
    approvalBindingHash: hash(obj(a.approval)?.binding_hash),
    approvalExpiresAt: num(obj(a.approval)?.expires_at),
    stateFingerprint: hash(a.state_fingerprint),
    params: Object.fromEntries(Object.entries(obj(a.params) ?? {}).filter(([k, v]) => code(k) && code(v)).map(([k, v]) => [k, v as string])),
    backupVersionId: backup ? opt(backup, 'version_id', code) : backup,
    backupReason: backup ? opt(backup, 'reason', code) : backup,
    expectedImpact: parseImpact(a.expected_impact),
    verificationResult: verification ? opt(verification, 'result', code) : verification,
    verificationChecks: verification ? parseChecks(verification.checks) : null,
    rollbackMechanism: rollback ? code(rollback.mechanism) : null,
    rollbackStatement: rollback ? code(rollback.statement) : null,
    rollbackStatus: rollback ? code(rollback.status) : null,
    executionAttempt: execution ? int(execution.attempt_no) : null,
    callResult: execution ? code(execution.call_result) : null,
    components: optList(a, 'components', x => {
      const c = obj(x) ?? {};
      return { kind: code(c.kind), name: code(c.name) };
    }),
    plannedChanges: optList(a, 'planned_changes', parseChange),
    prerequisites: codes(a.prerequisites),
    playbookId: opt(a, 'playbook_id', code),
    playbookVersion: int(a.playbook_version),
  };
  return {
    generatedAt: num(b.generated_at), action, routerHold: opt(b, 'router_hold', parseHold), effectiveMode: code(b.effective_mode),
    neighboursToConfirm: parseNeighbours(b.neighbours_to_confirm),
  };
}

/**
 * `neighbours_to_confirm` of the detail route (docs 18.10): the list as sent,
 * or null when it is null, missing or broken in any entry (never a partial
 * list: the approval needs exactly the server's set). A name that is no plain
 * name (an address, an id) is shown as none.
 */
export function parseNeighbours(v: unknown): Neighbour[] | null {
  if (!Array.isArray(v) || v.length > NEIGHBOURS_MAX) return null;
  const out: Neighbour[] = [];
  for (const x of v) {
    const n = obj(x);
    if (!n || typeof n.token !== 'string' || !NEIGHBOUR_TOKEN_RE.test(n.token)) return null;
    if (!Object.prototype.hasOwnProperty.call(n, 'name') || (n.name !== null && typeof n.name !== 'string')) return null;
    if (out.some(o => o.token === n.token)) return null;
    const reasons = neighbourReasons(n);
    if (reasons === null) return null;
    out.push({ token: n.token, name: nameOf(n.name), reasons });
  }
  return out;
}

const NEIGHBOUR_REASONS: readonly NeighbourReason[] = ['dns', 'placement'];

/** `reasons` of one entry (docs 18.12): known codes, each once, sorted; missing (a server before 18.12): DNS only; anything else: null. */
function neighbourReasons(n: Record<string, unknown>): NeighbourReason[] | null {
  if (!Object.prototype.hasOwnProperty.call(n, 'reasons')) return ['dns'];
  const v = n.reasons;
  if (!Array.isArray(v) || v.length === 0) return null;
  const out: NeighbourReason[] = [];
  for (const r of v) {
    if (!NEIGHBOUR_REASONS.includes(r as NeighbourReason) || out.includes(r as NeighbourReason)) return null;
    out.push(r as NeighbourReason);
  }
  return NEIGHBOUR_REASONS.filter(r => out.includes(r));
}

function parseGate(v: unknown): Gate | null {
  const g = obj(v);
  if (!g) return null;
  return {
    permission: code(g.permission), effectiveMode: code(g.effective_mode), reasons: codes(g.reasons),
    allowlisted: bool(g.allowlisted), inRelease: bool(g.in_release), executableNow: bool(g.executable_now),
  };
}

function parseFacts(v: unknown): Facts | null {
  const f = obj(v);
  if (!f) return null;
  return { known: codes(f.known), unknown: codes(f.unknown) };
}

function parsePolicy(v: unknown): Policy | null {
  const p = obj(v);
  if (!p) return null;
  const score = obj(p.score);
  const risk = obj(p.risk);
  const rules = arr(p.rules).map(x => obj(x) ?? {});
  const rec = rules.find(r => r.code === 'recovery_statement');
  const recDetail = rec ? obj(rec.detail) : null;
  return {
    actionType: code(p.action_type),
    outcome: code(p.outcome),
    why: code(p.why),
    whyNot: code(p.why_not),
    refusal: code(p.refusal),
    writes: bool(p.writes),
    impact: parseImpact(p.impact),
    scoreTotal: score ? num(score.total) : null,
    contributions: arr(score?.contributions).map((x): Contribution => {
      const c = obj(x) ?? {};
      return { factor: code(c.factor), points: num(c.points), reason: code(c.reason) };
    }),
    riskClass: risk ? int(risk.risk_class) : null,
    riskReasons: risk ? codes(risk.reasons) : [],
    riskMissing: risk ? codes(risk.missing) : [],
    riskAssessed: risk ? bool(risk.assessed) : null,
    rules: rules.map((r): Rule => ({ code: code(r.code), outcome: code(r.outcome), blocking: bool(r.blocking) })),
    recovery: recDetail ? { rollback: code(recDetail.rollback), statement: code(recDetail.statement) } : null,
  };
}

function parseCandidate(v: unknown): Candidate | null {
  const c = obj(v);
  // only what the server labels as a candidate (heal_engine PolicyDecider._candidate)
  if (!c || c.label !== 'candidate') return null;
  return {
    actionType: code(c.action_type),
    playbookId: opt(c, 'playbook_id', code),
    playbookVersion: int(c.playbook_version),
    outcome: code(c.outcome),
    error: code(c.error),
    policy: parsePolicy(c.policy),
    gate: parseGate(c.gate),
    facts: parseFacts(c.facts),
    plannedChanges: optList(c, 'planned_changes', parseChange),
  };
}

function parseExplanation(v: unknown): Explanation | null {
  const e = obj(v);
  if (!e) return null;
  return { policy: parsePolicy(e.policy), gate: parseGate(e.gate), facts: parseFacts(e.facts), candidate: parseCandidate(e.candidate) };
}

function parsePlanPreflight(v: unknown): PlanPreflight | null {
  const p = obj(v);
  if (!p) return null;
  return {
    verdict: code(p.verdict),
    reason: code(p.reason),
    actionType: code(p.action_type),
    blocking: codes(p.blocking),
    checks: arr(p.checks).map((x): PlanCheck => {
      const c = obj(x) ?? {};
      return { check: code(c.check), status: code(c.status), critical: bool(c.critical), blocks: bool(c.blocks), reason: code(c.reason) };
    }),
  };
}

export function parsePlans(body: unknown): Plan[] {
  const b = obj(body);
  if (!b) throw invalidBody('body');
  if (!Array.isArray(b.plans)) throw invalidBody('plans');
  return b.plans.map((x): Plan => {
    const p = obj(x) ?? {};
    const rawBlockers = optList(p, 'blockers', code);
    const blockers = rawBlockers?.filter((c): c is string => c !== null);
    return {
      actionId: actionId(p.action_id),
      state: code(p.state),
      executable: bool(p.executable),
      blockers,
      blockersUnreadable: rawBlockers && blockers ? rawBlockers.length - blockers.length : 0,
      blockedBy: optList(p, 'blocked_by', code)?.filter((c): c is string => c !== null),
      decision: parseDecision(p.decision),
      risk: parseRisk(p.risk),
      proposedActionType: code(p.proposed_action_type),
      plannedChanges: optList(p, 'planned_changes', parseChange),
      explanation: parseExplanation(p.explanation),
      preflight: opt(p, 'preflight', parsePlanPreflight),
    };
  });
}

export function parseSettings(body: unknown): Settings {
  const b = obj(body);
  if (!b) throw invalidBody('body');
  const s = obj(b.settings);
  if (!s) throw invalidBody('settings');
  const fixed = obj(b.limits) ?? {};
  const limits: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(s.limits) ?? {})) {
    const n = num(v);
    if (code(k) && n !== null) limits[k] = n;
  }
  const routers: Record<string, RouterSetting> = {};
  for (const [rid, v] of Object.entries(obj(s.routers) ?? {})) {
    const r = obj(v);
    if (!routerId(rid) || !r) continue;
    routers[rid] = {
      mode: code(r.mode),
      allowlist: arr(r.allowlist).map(x => {
        const e = obj(x) ?? {};
        return { actionType: code(e.action_type), maxRisk: int(e.max_risk) };
      }),
    };
  }
  return {
    generatedAt: num(b.generated_at),
    moduleSwitch: bool(b.module_switch),
    enabled: bool(s.enabled),
    limits,
    retentionS: num(fixed.terminal_retention_s),
    maxActions: int(fixed.max_actions),
    routers,
  };
}

// ── Texts of codes ───────────────────────────────────────────────────────

/** A code with a value (`capability_unavailable:ubus`, `identity_shared` …) by the pattern rules; null: no rule. */
export function patternText(c: string): string | null {
  for (const p of REASON_PATTERNS) {
    if (c.length > p.prefix.length + p.suffix.length && c.startsWith(p.prefix) && c.endsWith(p.suffix)) {
      const middle = c.slice(p.prefix.length, c.length - p.suffix.length);
      return p.text(FACT_TEXT[middle] ?? MODE_TEXT[middle] ?? middle);
    }
  }
  return null;
}

/** The German text of a reason code; an unknown code is shown raw, never hidden. */
export function reasonText(c: string | null | undefined): string {
  if (!c) return UNKNOWN;
  return REASON_TEXT[c] ?? patternText(c) ?? c;
}

/**
 * A code in a ROUTE ANSWER (error code, 400 reason, write result): the
 * route's own meaning first (``unknown_action`` there is "this record does
 * not exist any more", not "not in the catalog"), then the reason table.
 */
export function routeText(c: string | null | undefined): string {
  if (!c) return UNKNOWN;
  return ROUTE_TEXT[c] ?? reasonText(c);
}

/** The name of a preflight check (heal_preflight.PREFLIGHT_CHECK_IDS). */
export const checkIdText = (c: string | null | undefined) => (c ? CHECK_ID_TEXT[c] ?? reasonText(c) : UNKNOWN);
/** Escalation kinds and breaker phases. */
export const escalationText = (c: string | null | undefined) => (c ? ESCALATION_TEXT[c] ?? reasonText(c) : UNKNOWN);

function label(table: Readonly<Record<string, string>>, c: string | null | undefined): string {
  if (!c) return UNKNOWN;
  return table[c] ?? c;
}

export const stateText = (c: string | null | undefined) => label(STATE_TEXT, c);
export const modeText = (c: string | null | undefined) => label(MODE_TEXT, c);
export const outcomeText = (c: string | null | undefined) => label(OUTCOME_TEXT, c);
export const actorText = (c: string | null | undefined) => label(ACTOR_TEXT, c);
export const permissionText = (c: string | null | undefined) => label(PERMISSION_TEXT, c);
export const actionText = (c: string | null | undefined) => label(ACTION_TEXT, c);
export const playbookText = (c: string | null | undefined) => label(PLAYBOOK_TEXT, c);
export const incidentText = (c: string | null | undefined) => label(INCIDENT_TEXT, c);
export const factText = (c: string | null | undefined) => label(FACT_TEXT, c);
export const familyText = (c: string | null | undefined) => label(FAMILY_TEXT, c);
export const componentText = (c: string | null | undefined) => label(COMPONENT_TEXT, c);
export const checkText = (c: string | null | undefined) => label(CHECK_TEXT, c);
export const checkStatusText = (c: string | null | undefined) => label(CHECK_STATUS_TEXT, c);
export const approvalText = (c: string | null | undefined) => label(APPROVAL_TEXT, c);
export const verificationText = (c: string | null | undefined) => label(VERIFICATION_TEXT, c);
export const rollbackStatusText = (c: string | null | undefined) => label(ROLLBACK_STATUS_TEXT, c);
export const rollbackMechanismText = (c: string | null | undefined) => label(ROLLBACK_MECHANISM_TEXT, c);
export const causeLevelText = (c: string | null | undefined) => label(CAUSE_LEVEL_TEXT, c);
export const causeStatusText = (c: string | null | undefined) => label(CAUSE_STATUS_TEXT, c);

/** A cause code of Network Intelligence: missing (undefined) is unknown, an explicit null says "none". */
export function causeText(c: Opt<string>): string {
  if (c === undefined) return UNKNOWN;
  if (!c) return tr("m_bb6320c99274");
  return CAUSE_TEXT[c] ?? c;
}

/** A router by the panel's label for Core router ids ("Router 111111"), when no name is known. */
export function routerText(id: string | null | undefined): string {
  return id ? routerLabel(id) : tr("m_a19ab088e321");
}

/** A router by its name from the overview (device or entry title), else by its short label. */
export function routerName(id: string | null | undefined, ov: Overview | null | undefined): string {
  const row = id ? ov?.routers?.find(r => r.routerId === id) : undefined;
  return row?.name ?? routerText(id);
}

export type Tone = 'info' | 'warn' | 'critical' | 'muted' | 'ok';

export function riskView(cls: number | null | undefined): { label: string; tone: Tone } {
  if (cls === null || cls === undefined || !(cls in RISK_TEXT)) return { label: tr("m_cb4c326f7185"), tone: 'muted' };
  return { label: RISK_TEXT[cls], tone: cls === 0 ? 'info' : cls === 1 ? 'info' : cls === 2 ? 'warn' : 'critical' };
}

export function stateView(state: string | null | undefined): { label: string; tone: Tone } {
  const text = stateText(state);
  switch (state) {
    case 'resolved': return { label: text, tone: 'ok' };
    case 'failed': case 'escalated': case 'manual_recovery_required': case 'rolled_back': return { label: text, tone: 'critical' };
    case 'waiting_approval': case 'verifying': case 'executing': case 'rollback_pending': case 'rolling_back':
      return { label: text, tone: 'warn' };
    case 'cancelled': case 'rejected': return { label: text, tone: 'muted' };
    case 'detected': case 'analyzed': case 'proposed': case 'preflight': case 'approved': return { label: text, tone: 'info' };
    default: return { label: text, tone: 'muted' };
  }
}

export function outcomeView(outcome: string | null | undefined): { label: string; tone: Tone } {
  const text = outcomeText(outcome);
  switch (outcome) {
    case 'recommended': return { label: text, tone: 'info' };
    case 'requires_approval': return { label: text, tone: 'warn' };
    case 'not_safe': return { label: text, tone: 'critical' };
    default: return { label: text, tone: 'muted' };
  }
}

/** The status of a preflight check: never only a colour, and "unknown" is never green. */
export function checkStatusView(status: string | null | undefined): { label: string; tone: Tone; mark: string } {
  const text = checkStatusText(status);
  switch (status) {
    case 'pass': return { label: text, tone: 'ok', mark: '✓' };
    case 'fail': return { label: text, tone: 'critical', mark: '✗' };
    case 'not_applicable': return { label: text, tone: 'muted', mark: '–' };
    default: return { label: status ? text : UNKNOWN, tone: 'warn', mark: '?' };
  }
}

/** The result of a verification: only "resolved" is green; unknown is a warning, never calm. */
export function verificationView(result: string | null | undefined): { label: string; tone: Tone } {
  const text = verificationText(result);
  switch (result) {
    case 'resolved': return { label: text, tone: 'ok' };
    case 'partial': case 'not_resolved': case 'new_fault': return { label: text, tone: 'critical' };
    default: return { label: result ? text : UNKNOWN, tone: 'warn' };
  }
}

// ── The delivery latch and who may change something ──────────────────────

/** The latch is open AND the write path is built in: only then is anything offered (a missing value is shut). */
export function isReleased(ov: Overview | null | undefined): boolean {
  return ov?.writePathReleased === true && ov.writePath === true;
}

/**
 * May this reader see a control that changes something? Only with an open
 * latch, as an administrator (Home Assistant's user AND the server's
 * viewer), with a login session, and with a writing client at hand. Every
 * missing piece says no.
 */
export function controlsAllowed(ov: Overview | null | undefined, isAdmin: boolean, hasWriter: boolean): boolean {
  return hasWriter && isAdmin && isReleased(ov) && ov?.viewer?.admin === true && ov.viewer.session === true;
}

/** Records that need a person: MANUAL_RECOVERY_REQUIRED (count from the overview; null: unknown). */
export function manualCount(ov: Overview | null | undefined): number | null {
  if (!ov) return null;
  const n = ov.counts.byState.manual_recovery_required;
  return n === undefined ? null : n;
}

/** What an approved action does on the router, in words (for the approval dialog). */
export function whatHappensText(actionType: string | null | undefined, params: Readonly<Record<string, string>>): string {
  switch (actionType) {
    case 'service.restart':
      return params.service
        ? tr("m_9ac654c0f692", { p0: params.service })
        : tr("m_0ace64913ee3");
    case 'wifi.radio_restart':
      return tr("m_105d08bce3de");
    case 'interface.cycle':
      return tr("m_7593f05aa9fe");
    case 'router.reboot':
      return tr("m_0cba49d3e9fc");
    default:
      return tr("m_900d4cc3dd9c", { p0: actionText(actionType) });
  }
}

/** The backup line of a record: a version, the server's reason why there is none, or unknown. */
export function backupText(versionId: Opt<string>, reason: Opt<string>): string {
  if (typeof versionId === 'string') return `Sicherung ${versionId}`;
  if (reason === 'not_available') return tr("m_c7af5a4db281");
  if (typeof reason === 'string') return reasonText(reason);
  if (versionId === null && reason === null) return tr("m_480bdb8b1f60");
  return tr("m_0826477d9f92", { p0: UNKNOWN });
}

export let NO_ROLLBACK_TEXT =
  tr("m_a7f5de10d1dd");
onPanelLanguage(() => { NO_ROLLBACK_TEXT = tr("m_a7f5de10d1dd"); });
export let ACK_LABEL = tr("m_720a8e6ab30c");
onPanelLanguage(() => { ACK_LABEL = tr("m_720a8e6ab30c"); });
export let ACK_HINT =
  tr("m_be6bc7de81f6");
onPanelLanguage(() => { ACK_HINT = tr("m_be6bc7de81f6"); });

/** The text of one router box in the approval dialog (docs 18.10, 18.12): one sentence per reason. */
export function neighbourAckText(n: Neighbour): string {
  const who = n.name !== null ? `Router „${n.name}“` : tr("m_8fe8c6488cc5", { p0: n.token.slice(0, 6) });
  const reasons = n.reasons ?? ['dns'];
  const parts: string[] = [];
  if (reasons.includes('placement')) parts.push(tr("m_017e764e4cba"));
  if (reasons.includes('dns')) {
    parts.push(tr("m_a27b1724d6f2"));
  }
  return `${who} ${parts.join(', und er ')}.`;
}
/** The legend over the boxes: by the reasons in the list. */
export function neighboursTitle(list: readonly Neighbour[]): string {
  const dns = list.some(n => (n.reasons ?? ['dns']).includes('dns'));
  const placement = list.some(n => (n.reasons ?? []).includes('placement'));
  if (dns && placement) return NEIGHBOURS_BOTH_TITLE;
  return placement ? PLACEMENT_TITLE : NEIGHBOURS_TITLE;
}
export let NEIGHBOURS_TITLE = tr("m_2fbff333c7de");
onPanelLanguage(() => { NEIGHBOURS_TITLE = tr("m_2fbff333c7de"); });
export let PLACEMENT_TITLE = tr("m_35268aa9ee73");
onPanelLanguage(() => { PLACEMENT_TITLE = tr("m_35268aa9ee73"); });
export let NEIGHBOURS_BOTH_TITLE = tr("m_df904526753d");
onPanelLanguage(() => { NEIGHBOURS_BOTH_TITLE = tr("m_df904526753d"); });
export let PLACEMENT_HINT =
  tr("m_0079a40da347");
onPanelLanguage(() => { PLACEMENT_HINT = tr("m_0079a40da347"); });
export let NEIGHBOURS_HINT =
  tr("m_4d655528383b");
onPanelLanguage(() => { NEIGHBOURS_HINT = tr("m_4d655528383b"); });
export let NEIGHBOURS_UNKNOWN_TEXT =
  tr("m_707fd47dae70");
onPanelLanguage(() => { NEIGHBOURS_UNKNOWN_TEXT = tr("m_707fd47dae70"); });

export let MANUAL_TITLE = tr("m_0f39459f40f3");
onPanelLanguage(() => { MANUAL_TITLE = tr("m_0f39459f40f3"); });
export function manualText(n: number): string {
  return n === 1
    ? tr("m_0e58e65abd05")
    : tr("m_1c1f89f12900", { p0: n });
}

/** Yes, no, or unknown (never "no" for a missing value). */
export function yesNo(v: boolean | null | undefined): string {
  return v === true ? 'ja' : v === false ? 'nein' : UNKNOWN;
}

export function countText(n: number | null | undefined): string {
  return n === null || n === undefined ? UNKNOWN : String(n);
}

// ── Time ─────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

/** "TT.MM.JJJJ, HH:MM:SS" local; unknown says so. */
export function timeText(ts: number | null | undefined): string {
  if (ts === null || ts === undefined || !Number.isFinite(ts) || ts <= 0) return UNKNOWN;
  const d = new Date(ts * 1000);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function isoUtc(ts: number | null | undefined): string | undefined {
  if (ts === null || ts === undefined || !Number.isFinite(ts) || ts <= 0) return undefined;
  return new Date(ts * 1000).toISOString();
}

export function standText(ts: number | null | undefined): string {
  return `Stand ${timeText(ts)}`;
}

/** A span of seconds in words ("45 min", "3 h 5 min", "2 Tage"). */
export function durationText(s: number | null | undefined): string {
  if (s === null || s === undefined || !Number.isFinite(s) || s < 0) return UNKNOWN;
  if (s < 60) return `${Math.round(s)} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  return tr("m_e228684e367e", { p0: Math.round(h / 24) });
}

// ── Holds, pause, modes ──────────────────────────────────────────────────

export function holdEndText(hold: Hold): string {
  if (hold.noEnd === true) return tr("m_21907203db9a");
  if (hold.remainingS !== null) return tr("m_7c443f7fe89f", { p0: durationText(hold.remainingS) });
  return tr("m_d9983471a118");
}

/** "<reason> – <end>" of a hold. */
export function holdText(hold: Hold): string {
  return `${reasonText(hold.reason)} – ${holdEndText(hold)}`;
}

/** Why the effective mode differs from the configured one (only what the server says). */
export function modeWhy(r: RouterRow, ov: Overview): string | null {
  if (r.configuredMode === null || r.effectiveMode === null || r.configuredMode === r.effectiveMode) return null;
  const why: string[] = [];
  if (ov.status === 'module_disabled') why.push(tr("m_f2a58950dd7b"));
  if (r.held === true) why.push(tr("m_7c5f54918b02"));
  if (ov.fleet.paused === true) why.push(tr("m_b875f894ffb8"));
  if (ov.fleet.held === true) why.push(tr("m_2985387ef4f4"));
  return why.length ? why.join(', ') : tr("m_7ff0ac693cfe");
}

// ── Overview tiles (from the state counts; unknown when a state is missing) ──

export interface Tile {
  id: string;
  label: string;
  value: number | null;
  /** Shown under the number (unknown values carry their reason). */
  note: string;
}

function sumOf(byState: Readonly<Record<string, number>>, states: readonly string[]): number | null {
  let sum = 0;
  for (const s of states) {
    if (!(s in byState)) return null;
    sum += byState[s];
  }
  return sum;
}

export function tiles(ov: Overview): Tile[] {
  const by = ov.counts.byState;
  const missing = tr("m_f4135b6745e5");
  const t = (id: string, lbl: string, states: readonly string[], note: string): Tile => {
    const value = sumOf(by, states);
    return { id, label: lbl, value, note: value === null ? missing : note };
  };
  return [
    { id: 'open', label: tr("m_02348233738a"), value: ov.counts.open, note: ov.counts.open === null ? missing : tr("m_8ddcf25c255a") },
    t('active', tr("m_e198216729c4"), ['executing', 'verifying', 'rollback_pending', 'rolling_back'], tr("m_02145040ba46")),
    t('waiting', tr("m_f4bd236b5a9e"), ['waiting_approval'], tr("m_77c5a22e8809")),
    t('resolved', tr("m_a205f15f328c"), ['resolved'], tr("m_b60f5e532589")),
    t('failed', tr("m_eaec41f67df1"), ['failed', 'escalated', 'manual_recovery_required', 'rolled_back'], tr("m_bc45ef825c0a")),
    t('closed', tr("m_58bb81e42bf9"), ['cancelled', 'rejected'], tr("m_2a54f8be6258")),
    { id: 'blocked', label: tr("m_731e56b5e09d"), value: null, note: BLOCKED_RISKY_UNKNOWN },
  ];
}

export interface StateSummary {
  /** The states with a count above zero, in the model's order. */
  counts: { state: string; n: number }[];
  /** True only when every one of the 17 states was read: then "alle anderen: 0" is true. */
  complete: boolean;
  /** States of the model the answer did not give a readable count for (unknown, never 0). */
  unknown: string[];
  /** Entries of by_state that could not be read. */
  unreadable: number;
}

/** What the line "Nach Zustand" may say: counted, complete or not, and what is unknown. */
export function stateSummary(ov: Overview): StateSummary {
  const by = ov.counts.byState;
  const unknown = ALL_STATES.filter(s => !(s in by));
  return { counts: stateCounts(ov), complete: unknown.length === 0, unknown, unreadable: ov.counts.byStateUnreadable };
}

/** The states with a count above zero, in the model's order (the rest is listed as 0 in one line). */
export function stateCounts(ov: Overview): { state: string; n: number }[] {
  return ALL_STATES.filter(s => (ov.counts.byState[s] ?? 0) > 0).map(s => ({ state: s, n: ov.counts.byState[s] }));
}

/** States the server counted that this tab does not know: raw code and count, also a 0 (never dropped). */
export function unknownStates(ov: Overview): { state: string; n: number }[] {
  return Object.entries(ov.counts.byState)
    .filter(([s]) => !ALL_STATES.includes(s))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([state, n]) => ({ state, n }));
}

/** An overview status this tab does not know ('on', 'module_disabled'): shown raw. */
export function unknownStatus(ov: Overview): string | null {
  return ov.status !== null && !KNOWN_STATUS.includes(ov.status) ? ov.status : null;
}

/** A mode other than "observe" (an unknown one too): the tab says nothing runs anyway. */
export function needsModeNote(mode: string | null | undefined): boolean {
  return !!mode && mode !== 'observe';
}

// ── Records: filters and the list ────────────────────────────────────────

export type ListFilter = 'open' | 'closed' | 'all';

export interface ListFilters {
  show: ListFilter;
  routerId: string | null;
}

export const DEFAULT_LIST_FILTERS: ListFilters = { show: 'all', routerId: null };

export function isOpen(row: ActionRow): boolean | null {
  if (row.terminal !== null) return !row.terminal;
  return row.state ? OPEN_STATES.includes(row.state) : null;
}

export function filterRows(rows: readonly ActionRow[], f: ListFilters): ActionRow[] {
  return rows.filter(r => {
    if (f.routerId && r.routerId !== f.routerId) return false;
    if (f.show === 'all') return true;
    const open = isOpen(r);
    return f.show === 'open' ? open === true : open === false;
  });
}

export function routerIdsOf(rows: readonly ActionRow[], ov: Overview | null): string[] {
  const ids = new Set<string>();
  for (const r of ov?.routers ?? []) ids.add(r.routerId);
  for (const r of rows) if (r.routerId) ids.add(r.routerId);
  return [...ids].sort((a, b) => routerText(a).localeCompare(routerText(b), 'de') || a.localeCompare(b));
}

/** "Die neuesten 200 von 340." when the server holds more than it sent (and the numbers fit together). */
export function cutText(list: ActionList): string | null {
  if (list.total === null || list.total <= list.actions.length || listMismatch(list)) return null;
  return tr("m_92005a487670", { p0: list.actions.length, p1: list.total });
}

/** The empty state ("Noch nichts beobachtet") only for a total of 0 and no row at all. */
export function isEmptyList(list: ActionList): boolean {
  return list.total === 0 && list.received === 0;
}

function listMismatch(list: ActionList): boolean {
  if (list.total === null) return false;
  const expected = Math.max(0, Math.min(list.total - (list.offset ?? 0), list.limit ?? Number.POSITIVE_INFINITY));
  return list.received !== expected;
}

/** What does not fit in a list answer, said plainly (dropped rows, a total that does not match the rows). */
export function listNotes(list: ActionList): string[] {
  const notes: string[] = [];
  if (list.unreadable > 0) {
    notes.push(list.unreadable === 1
      ? tr("m_2fc72aaa4406")
      : tr("m_ce2eacb03e5b", { p0: list.unreadable }));
  }
  if (list.total === null) {
    notes.push(tr("m_d91567bdea70"));
  } else if (listMismatch(list)) {
    notes.push(tr("m_4ea7df4504af", { p0: list.total, p1: list.received }));
  }
  return notes;
}

// ── Explanation helpers ──────────────────────────────────────────────────

/** Score 0..1 of a record or plan as "17 von 100". */
export function scoreText(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return UNKNOWN;
  return `${Math.round(score * 100)} von 100`;
}

export function pointsText(points: number | null | undefined): string {
  if (points === null || points === undefined || !Number.isFinite(points)) return UNKNOWN;
  return points > 0 ? `+${points}` : String(points);
}

/** "dnsmasq · Dienst · Dienst neu starten". */
export function changeText(c: Change): string {
  return [componentText(c.kind), c.target ?? UNKNOWN, actionText(c.effect)].join(' · ');
}

export function impactLines(impact: Impact | null): { key: string; label: string; value: string }[] {
  if (!impact) return [];
  return Object.entries(impact).map(([k, v]) => {
    let value: string;
    if (v === null) value = UNKNOWN;
    else if (k === 'est_outage_s' && typeof v === 'number') value = durationText(v);
    else if (k === 'disruption' && typeof v === 'string') value = DISRUPTION_TEXT[v] ?? v;
    else value = String(v);
    return { key: k, label: IMPACT_TEXT[k] ?? k, value };
  });
}

/** Codes of a decision line in the order they explain it (why, why not, refusal). */
export function whyCodes(d: { why: string | null; whyNot: string | null; refusal?: string | null }): string[] {
  return [d.why, d.whyNot, d.refusal ?? null].filter((c): c is string => !!c);
}

// ── Polling ──────────────────────────────────────────────────────────────

/** At most every 60 s (the other tabs' rule), only while the page is visible; never while off or forbidden. */
export function shouldPoll(a: { visible: boolean; lastMs: number | null; nowMs: number; stopped: boolean }): boolean {
  if (a.stopped) return false;
  return shouldFetch({ visible: a.visible, lastMs: a.lastMs, nowMs: a.nowMs, intervalMs: POLL_MIN_MS });
}

/**
 * What stops the execution of a waiting approval anyway (C2-H): the plan's
 * ``blocked_by`` plus what the overview says about the record's router
 * (its hold, the fleet's hold and pause, an open breaker of the action).
 * Unique codes in a fixed order; [] only when nothing is known to stop it.
 * Without the plan nothing is known: ``plan_unknown`` (review of C2-H, P3-3).
 * The server decides in the end; this only keeps the tab from offering a
 * button that is refused anyway.
 */
export function executionStoppers(
  plan: { blockedBy?: string[] } | null | undefined,
  record: { routerId: string | null; actionType: string | null },
  ov: Overview | null,
): string[] {
  const out = new Set<string>(plan ? (plan.blockedBy ?? []) : ['plan_unknown']);
  const row = ov?.routers?.find(r => r.routerId === record.routerId) ?? null;
  if (row?.held === true) out.add('router_held');
  if (ov?.fleet.held === true) out.add('fleet_held');
  if (ov?.fleet.paused === true || ov?.escalation?.fleet.paused === true) out.add('fleet_paused');
  for (const i of ov?.escalation?.items ?? []) {
    if (i.kind === 'breaker_open' && i.routerId === record.routerId && i.actionType === record.actionType) out.add('breaker_open');
  }
  return [...out];
}

// ── After "Vorabprüfung starten" ─────────────────────────────────────────

/** The record is checked in the background (state ``preflight``): the tab asks again this often … */
export const PREFLIGHT_FOLLOW_MS = 2_000;
/** … for at most this long after the record was first seen in that state. */
export const PREFLIGHT_FOLLOW_MAX_MS = 120_000;

/** Load the record again soon: it is still in the preflight and the follow time is not over. */
export function followPreflight(a: { state: string | null; sinceMs: number | null; nowMs: number }): boolean {
  return a.state === 'preflight' && a.sinceMs !== null && a.nowMs - a.sinceMs < PREFLIGHT_FOLLOW_MAX_MS;
}

/**
 * The record ended because its first preflight blocked (cancelled,
 * ``preflight_blocked``): the checks that did not pass, as stored by the
 * server (from the release after 1.59.7; older records keep none: ``checks`` empty). null:
 * not that case.
 */
export function preflightBlockedView(
  a: { state: string | null; history: HistoryEntry[]; preflight: Check[] | null },
): { checks: Check[] } | null {
  if (a.state !== 'cancelled') return null;
  const last = a.history.length ? a.history[a.history.length - 1] : null;
  if (!last || last.reason !== 'preflight_blocked') return null;
  // the missing approval is expected at the first preflight and never blocks it
  return {
    checks: (a.preflight ?? []).filter(
      c => c.outcome !== 'pass' && !(c.check === 'approval_valid' && c.reason === 'no_approval'),
    ),
  };
}
