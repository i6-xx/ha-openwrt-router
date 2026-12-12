import { localized, t as tr } from "../i18n/index.ts";
/**
 * stability.ts — German wording for the client stability tab (B6).
 *
 * The engine sends stable keys (class, state, part, recommendation key with
 * measured parameters); this file turns them into text. Router ids in the
 * recommendation parameters are shown by name via `nameOf`.
 */

import type { StabilityClass, StabilityProblem, StabilityRecommendation } from '../types';
import { num } from './format';

export { num };

export const CLASS_LABEL: Record<StabilityClass, string> = localized({
  very_stable: 'sehr stabil',
  stable: 'stabil',
  noticeable: 'auffällig',
  unstable: 'instabil',
  critical: 'kritisch',
  unknown: 'zu wenig Daten',
});

export const STATE_LABEL: Record<string, string> = localized({
  online: 'online',
  grace: 'kurz weg',
  offline: 'offline',
  unknown: 'unbekannt',
});

export const PART_LABEL: Record<string, string> = localized({
  disconnects: 'Abbrüche',
  reconnects: 'Reconnects',
  uptime: 'Sitzungsdauer',
  signal: 'Signal',
  auth: 'Anmeldung',
  roaming: 'Roaming',
  recurring: 'Wiederkehrende Muster',
});

export const DISCONNECT_LABEL: Record<string, string> = localized({
  error: 'Fehler',
  unknown: 'ohne Grund',
  inactivity: 'Inaktivität',
  leave: 'abgemeldet',
  infra: 'Infrastruktur',
});

const BAND_LABEL: Record<string, string> = { '2.4g': '2,4 GHz', '5g': '5 GHz', '6g': '6 GHz' };

export function bandLabel(band: string | null | undefined): string {
  return band ? BAND_LABEL[band] ?? band : '–';
}

/** Rate per 100 client hours with its unit, e.g. "5,4 Abbrüche/100 h". */
export function per100h(value: number | null | undefined, what: string): string {
  return `${num(value, 1)} ${what}/100 h`;
}

export function pct(value: number | null | undefined): string {
  return value == null ? '–' : `${num(value * 100)} %`;
}

/** CSS modifier of a score (same thresholds as the Diagnose scores). */
export function scoreLevel(score: number | null | undefined): 'good' | 'fair' | 'poor' | 'unknown' {
  if (score == null) return 'unknown';
  return score >= 80 ? 'good' : score >= 50 ? 'fair' : 'poor';
}

export function kindText(rec: StabilityRecommendation): string {
  if (rec.kind === 'confirmed') return tr("m_26bfc33c9084");
  if (rec.kind === 'hypothesis') {
    return `Hypothese${rec.confidence != null ? ` · ${pct(rec.confidence)}` : ''}`;
  }
  return tr("m_b6cba7caed05");
}

/** Recommendation text with its measured numbers. */
export function recommendationText(
  rec: StabilityRecommendation,
  nameOf: (id: string) => string,
): string {
  const p = rec.params;
  const ap = (key: string) => (p[key] != null ? nameOf(String(p[key])) : '?');
  switch (rec.key) {
    case 'check_coverage':
      return tr("m_2095e93e586b", { p0: num(Number(p.disconnects_24h), 1) })
        + tr("m_c0ba6b594d47", { p0: pct(Number(p.weak_share)), p1: num(Number(p.rssi_mean)) });
    case 'check_roaming':
      return tr("m_c499d8325462", { p0: num(Number(p.roams)), p1: ap('ap_a'), p2: ap('ap_b') })
        + `in ${p.minutes} min.`;
    case 'check_device_schedule':
      return tr("m_dde974813e60", { p0: p.hour })
        + `(${p.hit_days} von ${p.covered_days} Tagen).`;
    case 'check_ap':
      return tr("m_73d090b0212f", { p0: ap('worst_ap'), p1: num(Number(p.worst_rate), 2) })
        + `24 h dort, ${num(Number(p.best_rate), 2)} an ${ap('best_ap')}.`;
    case 'infrastructure_cause':
      return tr("m_950b2592a95e", { p0: num(Number(p.infra)) })
        + tr("m_b347d1c01be5", { p0: num(Number(p.incidents)) });
    case 'infrastructure_disconnects':
      return tr("m_73ffcec9e0c8", { p0: num(Number(p.infra)) });
    case 'infrastructure_likely':
      return tr("m_3c011651b284", { p0: num(Number(p.clients)) })
        + tr("m_404ae0e2e327", { p0: num(Number(p.reconnects)) });
    default:
      return rec.key;
  }
}

// ── 1.43 ─────────────────────────────────────────────────────────────────

export const FAIL_LABEL: Record<string, string> = localized({
  auth_fail: 'Anmeldung fehlgeschlagen',
  assoc_fail: 'Assoziierung fehlgeschlagen',
  dhcp_fail: 'keine IP (DHCP)',
});

/** Short text of the last problem of a table row (disconnect or failure). */
export function problemText(problem: StabilityProblem): string {
  if (problem.kind === 'disconnect') {
    return `Abbruch (${DISCONNECT_LABEL[problem.class ?? ''] ?? tr("m_a418e69e9fbe")})`;
  }
  return FAIL_LABEL[problem.kind] ?? problem.kind;
}

/**
 * Trend cell of a table row from the fields the "trend" sort uses
 * (`trend` arrow, `trend_delta` in score points against the 24 h before).
 */
export function trendCell(
  trend: 'up' | 'down' | 'flat' | null | undefined,
  delta: number | null | undefined,
): { arrow: string; text: string; known: boolean } {
  if (trend == null) return { arrow: '–', text: tr("m_edff4f5cbed1"), known: false };
  const points = Math.abs(delta ?? 0);
  if (trend === 'up') return { arrow: '↑', text: tr("m_042f5f019f97", { p0: num(points) }), known: true };
  if (trend === 'down') return { arrow: '↓', text: tr("m_7310b0f7cc07", { p0: num(points) }), known: true };
  const shown = Math.round((delta ?? 0) * 10) / 10; // sign of the shown value
  const signed = `${shown > 0 ? '+' : ''}${num(shown, 1)}`;
  return { arrow: '→', text: tr("m_b1062dabbf72", { p0: signed }), known: true };
}

/** Filter selects of the client table that differ from their default. */
export function activeFilterCount(filters: Record<string, string>): number {
  return Object.entries(filters).filter(([key, value]) => (key === 'sort' ? value !== 'score' : value !== '')).length;
}

/** Data rate in kbit/s as Mbit/s text. */
export function rateText(kbit: number | null | undefined): string {
  return kbit == null ? '–' : `${num(kbit / 1000, 1)} Mbit/s`;
}

/** Colour of an AP+band entry of the roaming strip (cycles after 8; category colours of brand/owl-theme.css). */
// Slot for slot the nearest brand colour of the old palette (blue, violet, teal,
// orange, pink, yellow, lime, cyan): order of first use unchanged.
const AP_COLORS = ['var(--cat-1)', 'var(--cat-6)', 'var(--cat-7)', 'var(--cat-5)', 'var(--cat-4)', 'var(--cat-3)', 'var(--cat-2)', 'var(--cat-8)'];

export function apColor(index: number): string {
  return AP_COLORS[index % AP_COLORS.length];
}

/** Ping-pong window of the engine (FLAP_WINDOW_S): back to the AP left within 10 min. */
export const FLAP_WINDOW_S = 600;
