import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * IncidentBadge — warning symbol on a router node (P7).
 *
 * Shows the open root incidents of the router from the snapshot
 * (`attributes.incidents`); click opens the Diagnose tab for this router.
 */

import type { IncidentCounts } from '../types';
import { SEVERITY_LABEL, countsTotal, topSeverity } from '../utils/intel';

interface Props {
  counts?: IncidentCounts;
  onOpen?: () => void;
}

export function IncidentBadge({ counts, onOpen }: Props) {
  useLanguage();
  const top = topSeverity(counts);
  if (!counts || !top) return null;
  const total = countsTotal(counts);
  const parts = (['critical', 'warning', 'info'] as const)
    .filter(s => counts[s] > 0)
    .map(s => `${counts[s]} ${SEVERITY_LABEL[s]}`);
  const title = tr("m_aa3f600cdbd3", { p0: total, p1: total === 1 ? 's' : '', p2: total === 1 ? '' : 'e', p3: parts.join(', ') });
  return (
    <button
      type="button"
      className={`incident-badge incident-badge--${top}`}
      title={title}
      aria-label={title}
      onClick={e => { e.stopPropagation(); onOpen?.(); }}
      onDoubleClick={e => e.stopPropagation()}
    >
      <span aria-hidden="true">⚠</span>
      <span>{total}</span>
    </button>
  );
}
