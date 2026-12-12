import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * diagUi.tsx — small shared pieces of the Network Diagnostics tab.
 *
 * Notice, Badge, Skeleton and Spinner come from the Configuration Manager's
 * configUi, useResource / useAction from the Security Center's securityUi
 * (imported, not copied; both are generic). The error box is this tab's own
 * because it maps DiagApiError. Everything the server sends is rendered as
 * plain text (React text nodes), never as HTML.
 */

import React from 'react';
import { Badge } from '../config/configUi';
import { errorInfo, type Chip } from './diagnosticsLogic.ts';
import type { Tone } from './diagnosticsTypes';

export { Badge, Notice, Skeleton, Spinner } from '../config/configUi';
export { useAction, useResource } from '../security/securityUi';

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  useLanguage();
  if (!error) return null;
  const info = errorInfo(error);
  const soft = info.kind === 'network' || info.kind === 'unavailable' || info.kind === 'rate_limited' || info.kind === 'busy';
  return (
    <div className={`cfg-notice cfg-notice--${soft ? 'warn' : 'error'}`} role="alert">
      <span>{translateMessage(translateMessage(info.message))}</span>
      {onRetry && info.retry && info.kind !== 'rate_limited' && (
        <button type="button" className="diag-btn cfg-btn" onClick={onRetry}>{tr("m_948643cb59e8")}</button>
      )}
    </div>
  );
}

export function ToneBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  useLanguage();
  return <Badge tone={tone}>{children}</Badge>;
}

/** Marker for a missing value: its own neutral style, never 0 and never green. */
export function Unknown({ text = tr("m_a418e69e9fbe") }: { text?: string }) {
  useLanguage();
  return <span className="dg-unknown">{translateMessage(text)}</span>;
}

/** A label / value line. */
export function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  useLanguage();
  return (
    <div className="dg-fact">
      <span className="dg-fact__name">{translateMessage(name)}</span>
      <span className="dg-fact__value">{children}</span>
    </div>
  );
}

export function SectionBox({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  useLanguage();
  return (
    <section className="cfg-section">
      <div className="cfg-section__title">{title}</div>
      {hint && <div className="cfg-hint">{translateMessage(hint)}</div>}
      {children}
    </section>
  );
}

/** The five stage chips of one chain: Router → Gateway → WAN → Internet → DNS. */
export function ChainRow({ chips, label }: { chips: Chip[]; label: string }) {
  useLanguage();
  return (
    <ol className="dg-chain" aria-label={translateMessage(label)}>
      {translateMessage(translateMessage(chips.map(c => (
        <li key={c.stage} className={`dg-chip dg-chip--${c.tone} dg-chip--${c.state}`} title={c.detail ?? undefined}>
          <span className="dg-chip__name">{c.label}</span>
          <span className="dg-chip__state">{translateMessage(translateMessage(c.text))}</span>
          {c.detail && <span className="dg-chip__detail">{c.detail}</span>}
        </li>
      ))))}
    </ol>
  );
}
