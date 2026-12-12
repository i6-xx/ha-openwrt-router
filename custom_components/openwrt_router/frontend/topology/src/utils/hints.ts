import { subscribeLanguage as onPanelLanguage, t as tr } from "../i18n/index.ts";
/**
 * hints.ts — Shared UI wording for stale data and parallel LLDP links.
 */

import type { LldpDuplicate } from '../types';

/** Tooltip/title text for data served from a router whose last update failed. */
export let STALE_HINT = tr("m_e5ab2754fd2e");
onPanelLanguage(() => { STALE_HINT = tr("m_e5ab2754fd2e"); });

/** "LAN2 ↔ eth1" — one parallel LLDP link (local port ↔ neighbour port id). */
export function parallelLinkLabel(d: LldpDuplicate): string {
  const local = d.localPort || d.localInterface;
  return `${local ? local.toUpperCase() : '?'} ↔ ${d.neighborPortId || '?'}`;
}
