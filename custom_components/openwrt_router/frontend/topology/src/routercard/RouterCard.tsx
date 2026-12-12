import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * RouterCard.tsx — the one card for every router (gateway and access points),
 * drawn after the owner's picture: head, LAN | WAN | Uptime, CPU and RAM with
 * their lines, VLAN pills, one tile per port, the drawn rear panel (vents,
 * RJ45 jacks with link and activity LED, POWER, RESET) and the footer.
 *
 * Every jack carries data-port-anchor="<port>": TopologyView measures it and
 * the cables end there (layout.ts).
 */

import React, { useEffect, useRef, useState } from 'react';
import { IncidentBadge } from '../components/IncidentBadge';
import type { IncidentCounts, PortStat } from '../types';
import { vlanColor } from '../utils/vlanColor';
import {
	CounterSample,
	DASH, RouterCardModel, RouterCardPort,
	blinkSeconds, counterSample, percentText, portBytes, portLeds, portRates, ratesStaleMs, sparkPoints,
} from './routerCardModel';

/** Bytes/s per port from the change of the counters between two polls. */
export function usePortRates(ports: readonly RouterCardPort[]): Record<string, number> {
  const prev = useRef<CounterSample | null>(null);
  const [rates, setRates] = useState<Record<string, number>>({});
  // one key per poll: the effect runs when a counter changed, not on every render
  const key = ports.map(p => `${p.key}=${portBytes(p.stat) ?? ''}`).join('|');
  const latest = useRef(ports);
  latest.current = ports;
  useEffect(() => {
    const cur = counterSample(latest.current.map(p => p.stat), Date.now());
    if (Object.keys(cur.bytes).length === 0) { prev.current = null; setRates({}); return; }
    const last = prev.current;
    setRates(portRates(last, cur));
    prev.current = cur;
    if (!last) return;
    // counters that stop changing (router unreachable, cached snapshot) end the blinking
    const t = setTimeout(() => setRates({}), ratesStaleMs(cur.at - last.at));
    return () => clearTimeout(t);
  }, [key]);
  return rates;
}

function RouterGlyph() {
  useLanguage();
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className="rc-glyph">
      <path d="M7 12V5M17 12V5" />
      <rect x="3" y="12" width="18" height="7" rx="2" />
      <circle cx="8" cy="15.5" r="0.9" /><circle cx="11" cy="15.5" r="0.9" /><circle cx="14" cy="15.5" r="0.9" />
    </svg>
  );
}

function UsersGlyph() {
  useLanguage();
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="rc-glyph">
      <circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" />
      <circle cx="17" cy="9" r="2.6" /><path d="M16 14.2c2.9.2 5 2.3 5 5.8" />
    </svg>
  );
}

function TopologyGlyph() {
  useLanguage();
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="rc-glyph">
      <rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" />
      <rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-4h12v4" />
    </svg>
  );
}

function Spark({ values, area, max }: { values: number[]; area?: boolean; max?: number }) {
  useLanguage();
  const W = 120, H = 18;
  const pts = sparkPoints(values, W, H, max);
  if (!pts) return <span className="rc-spark rc-spark--empty" aria-hidden="true" />;
  return (
    <svg className={`rc-spark${area ? ' rc-spark--area' : ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {area && <polygon points={`0,${H} ${pts} ${W},${H}`} className="rc-spark__fill" />}
      <polyline points={pts} className="rc-spark__line" />
    </svg>
  );
}

function Jack({ port, rate, online, highlighted }: { port: RouterCardPort; rate?: number; online: boolean; highlighted: boolean }) {
  useLanguage();
  const led = portLeds(port, rate, online);
  const style = led.act === 'act' && rate != null
    ? ({ '--rc-blink': `${blinkSeconds(rate)}s` } as React.CSSProperties)
    : undefined;
  return (
    <span
      className={`rc-jack rc-jack--${led.link === 'on' ? 'up' : 'down'}${highlighted ? ' rc-jack--hi' : ''}`}
      data-port-anchor={port.key}
      title={`${port.label}: ${port.up ? tr("m_f47d56cf5d3b", { p0: port.speed }) : tr("m_34fd0728cd03")}`}
    >
      <span className="rc-jack__socket" style={style}>
        <i className={`rc-led rc-led--link rc-led--${led.link}`} />
        <i className={`rc-led rc-led--act rc-led--${led.act}`} />
        <span className="rc-jack__pins" />
        {led.link === 'on' && <span className="rc-plug" aria-hidden="true" />}
      </span>
      <span className="rc-jack__label">{port.label}</span>
    </span>
  );
}

/** Screen reader name of the focusable card head: what Enter and the arrow keys do. */
export function headLabel(name: string, movable: boolean): string {
  return tr("m_1f43c3f7afe9", { p0: name, p1: movable ? tr("m_611b3747c84a") : '' });
}

export interface RouterCardProps {
  card: RouterCardModel;
  selected: boolean;
  dimmed: boolean;
  flashing?: boolean;
  /** Extra classes on the card root (heatmap, VLAN accent …). */
  extraClass?: string;
  dataAttrs?: Record<string, string | number | undefined>;
  incidents?: IncidentCounts;
  /** Ports whose cable is highlighted right now (lower-case names). */
  highlightedPorts?: ReadonlySet<string>;
  onSelect: () => void;
  onHover: (id: string | null) => void;
  onContextMenu?: (x: number, y: number) => void;
  onDoubleClick?: () => void;
  onSelectPort?: (port: PortStat) => void;
  onOpenDiagnose?: () => void;
  /** "Topologie" button: bring this router into view. */
  onTopology?: () => void;
  /** Access points: the client count opens the client list. */
  onToggleClients?: () => void;
  clientsExpanded?: boolean;
  /** Pointer down on the head: start moving the card (TopologyView). */
  onDragStart?: (e: React.PointerEvent<HTMLElement>) => void;
  onDragKey?: (e: React.KeyboardEvent<HTMLElement>) => void;
}

export function RouterCard({
  card, selected, dimmed, flashing, extraClass, dataAttrs, incidents, highlightedPorts,
  onSelect, onHover, onContextMenu, onDoubleClick, onSelectPort, onOpenDiagnose,
  onTopology, onToggleClients, clientsExpanded, onDragStart, onDragKey,
}: RouterCardProps) {
  useLanguage();
  const rates = usePortRates(card.ports);
  const online = card.status !== 'offline';
  const cols = Math.max(1, Math.min(card.ports.length, 5));
  const cls = [
    tr("m_dcec32df50ad"),
    `router-card--${card.kind}`,
    `status-${card.status}`,
    selected ? 'selected' : '',
    dimmed ? 'dimmed' : '',
    flashing ? 'status-flash' : '',
    extraClass ?? '',
  ].filter(Boolean).join(' ');
  const style = { '--rc-cols': cols, '--rc-ports': Math.max(card.ports.length, 1) } as React.CSSProperties;
  const clientsText = card.clients == null ? DASH : String(card.clients);

  return (
    <div
      className={cls}
      style={style}
      {...dataAttrs}
      data-router-card={card.kind}
      onClick={onSelect}
      onMouseEnter={() => onHover(card.id)}
      onMouseLeave={() => onHover(null)}
      onContextMenu={e => { e.preventDefault(); onContextMenu?.(e.clientX, e.clientY); }}
      onDoubleClick={e => { e.stopPropagation(); onDoubleClick?.(); }}
    >
      <header
        className="rc-head"
        onPointerDown={onDragStart}
        onKeyDown={e => {
          // Enter / Space on the focused head open the details like a click;
          // arrow keys still move the card (onDragKey).
          if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
            e.preventDefault();
            onSelect();
            return;
          }
          onDragKey?.(e);
        }}
        tabIndex={0}
        // not role="button": the head can hold the problem button, and a
        // button must not contain another one; Enter is announced instead
        aria-keyshortcuts="Enter"
        aria-label={headLabel(card.name, !!onDragStart)}
      >
        <span className="rc-icon"><RouterGlyph /></span>
        <span className="rc-head__rule" aria-hidden="true" />
        <span className="rc-title">
          <span className="rc-name">{card.name}</span>
          <span className="rc-model">{card.model}</span>
        </span>
        <span className="rc-head__end">
          <IncidentBadge counts={incidents} onOpen={onOpenDiagnose} />
          <span className={`rc-pill rc-pill--${card.status}`}><i aria-hidden="true" />{card.statusText}</span>
        </span>
      </header>

      <div className="rc-kv">
        <div><span className="rc-label">{tr("m_3b3394489677")}</span><span className="rc-value">{card.lan}</span></div>
        <div><span className="rc-label">{tr("m_3dbfb7913075")}</span><span className="rc-value">{card.wan}</span></div>
        <div><span className="rc-label">{tr("m_d63ab4711473")}</span><span className="rc-value">{card.uptime}</span></div>
      </div>

      <div className="rc-perf">
        <div>
          <span className="rc-label">{tr("m_db9a4c7d4c19")}</span>
          <span className="rc-pct">{percentText(card.cpu)}</span>
          <Spark values={card.cpuHistory} />
        </div>
        <div>
          <span className="rc-label">{tr("m_bf4b0c03c646")}</span>
          <span className="rc-pct">{percentText(card.mem)}</span>
          <Spark values={card.memHistory} area max={100} />
        </div>
      </div>

      <div className="rc-vlans">
        <span className="rc-label">{tr("m_9c72b8791ad3")}</span>
        {card.vlans.length === 0 ? <span className="rc-value rc-value--none">{DASH}</span> : card.vlans.map(v => (
          <span
            key={v.id}
            className={`rc-vlan rc-vlan--${v.state}${card.vlansStale ? ' rc-vlan--stale' : ''}`}
            style={{ '--rc-vlan': vlanColor(v.id) } as React.CSSProperties}
            data-vlan={v.id}
            title={card.vlansStale ? tr("m_305c3f26f2d3", { p0: v.id }) : `VLAN ${v.id}${v.state !== 'unknown' ? ` · ${v.state}` : ''}`}
          >{tr("m_f40ac0ddb41e")}{v.id}</span>
        ))}
      </div>

      {card.ports.length > 0 && (
        <div className="rc-tiles">
          {card.ports.map(p => (
            <button
              key={p.key}
              type="button"
              className={`rc-tile rc-tile--${p.up ? 'up' : 'down'}${p.role === 'wan' ? ' rc-tile--wan' : ''}`}
              onClick={e => { e.stopPropagation(); onSelectPort?.(p.stat); }}
              title={tr("m_4ce5d7287a7c", { p0: p.label })}
            >
              <span className="rc-tile__head"><b>{p.label}</b><i className="rc-tile__dot" aria-hidden="true" /></span>
              <span>{tr("m_5f4f97ec107f")}<em>{p.up ? tr('common.active') : tr('common.disconnected')}</em></span>
              <span title={tr("m_8ea84bc3de5b")}>{tr("m_8ebe4484ac31")}<em>{p.speed}</em></span>
              <span className="rc-tile__vlan" title={p.vlanTitle || undefined}>{tr("m_99815b55eb6a")}{p.vlan}</span>
            </button>
          ))}
        </div>
      )}

      <div className="rc-rear" aria-label={tr("m_705744d0944d")}>
        <span className="rc-vents rc-vents--left" aria-hidden="true" />
        {card.ports.length > 0 && (
          <span className="rc-jacks">
            {card.ports.map(p => (
              <Jack key={p.key} port={p} rate={rates[p.key]} online={online} highlighted={highlightedPorts?.has(p.key) ?? false} />
            ))}
          </span>
        )}
        <span className="rc-power" aria-hidden="true"><span className="rc-power__dc" /><span className="rc-jack__label">{tr("m_10149aa571ab")}</span></span>
        <span className="rc-reset" aria-hidden="true"><span className="rc-reset__pin" /><span className="rc-jack__label">{tr("m_7ef2fad58d1f")}</span></span>
        <span className="rc-vents rc-vents--right" aria-hidden="true" />
      </div>

      <footer className="rc-foot">
        {onToggleClients ? (
          <button
            type="button"
            className={`rc-clients rc-clients--button${clientsExpanded ? ' expanded' : ''}`}
            onClick={e => { e.stopPropagation(); onToggleClients(); }}
            aria-expanded={clientsExpanded ?? false}
            title={clientsExpanded ? tr("m_60b283421cd9") : tr("m_28057d217ae1")}
          >
            <UsersGlyph /><span><b>{clientsText}</b>{tr("m_ee9b417d22ca")}</span>
          </button>
        ) : (
          <span className="rc-clients"><UsersGlyph /><span><b>{clientsText}</b>{tr("m_ee9b417d22ca")}</span></span>
        )}
        {onTopology && (
          <button
            type="button"
            className="rc-topo-btn"
            onClick={e => { e.stopPropagation(); onTopology(); }}
            title={tr("m_0ba18b616504")}
          >
            <TopologyGlyph />{tr("m_9feac51e9d39")}</button>
        )}
      </footer>
    </div>
  );
}
