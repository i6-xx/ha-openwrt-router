import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * EdgeTooltip — fixed-position overlay shown when hovering over a topology edge.
 * Displays link type, signal, client count, and traffic info per edge kind.
 */

import React from 'react';
import { uplinkTrafficRows } from '../enterprise/traffic/trafficTopology';
import { PROVENANCE_TEXT, conflictText, switchPortText, uplinkProvenanceText } from '../switch/switchModel';
import { EdgeLayout, TopologyData } from '../types';
import { formatBitRate } from '../utils/format';
import { STALE_HINT, parallelLinkLabel } from '../utils/hints';

interface Props {
  edgeId: string;
  x: number;
  y: number;
  edges: EdgeLayout[];
  data: TopologyData;
}

export function EdgeTooltip({ edgeId, x, y, edges, data }: Props) {
  useLanguage();
  const edge = edges.find(e => e.id === edgeId);
  if (!edge) return null;

  // ── Content per edge kind ────────────────────────────────────────────────

  let title = '';
  let badge = '';
  let badgeMod = '';
  const rows: { label: string; value: string }[] = [];

  if (edge.kind === 'internet') {
    title  = tr("m_57e8a431deec");
    badge  = 'WAN';
    badgeMod = 'internet';

    const wt = data.gateway.wanTraffic;
    if (wt && (wt.downstream_bps != null || wt.upstream_bps != null)) {
      rows.push({ label: '↓', value: formatBitRate(wt.downstream_bps ?? 0) });
      rows.push({ label: '↑', value: formatBitRate(wt.upstream_bps   ?? 0) });
    }
    if (data.gateway.wanIp) rows.push({ label: tr("m_eb27f5d8b7a9"), value: data.gateway.wanIp });

  } else if (edge.kind === 'gateway-wired') {
    const ap = data.accessPoints.find(a => a.id === edge.targetId);
    title  = ap?.name ?? tr("m_99e40d179a41");

    if (ap?.uplinkType === 'repeater') {
      badge    = tr("m_c3fba050ff9e");
      badgeMod = 'repeater';
      if (ap.backhaulSignal) rows.push({ label: tr("m_1e9806e4227b"), value: `${ap.backhaulSignal} dBm` });
    } else if (ap?.uplinkType === 'mesh') {
      badge    = 'Mesh?';
      badgeMod = 'mesh';
      if (ap.backhaulSignal) rows.push({ label: tr("m_1e9806e4227b"), value: `${ap.backhaulSignal} dBm` });
    } else {
      badge    = 'LAN-Kabel';
      badgeMod = 'wired';

      // Trunk port connection details
      if (ap?.gatewayPort) {
        const speed = ap.gatewayPortSpeed
          ? (ap.gatewayPortSpeed >= 1000 ? `${ap.gatewayPortSpeed / 1000}G` : `${ap.gatewayPortSpeed}M`)
          : null;
        const gwPortLabel = speed ? `${ap.gatewayPort.toUpperCase()} · ${speed}` : ap.gatewayPort.toUpperCase();
        rows.push({ label: 'GW-Port',  value: gwPortLabel });
      }
      if (ap?.apPort) {
        rows.push({ label: 'AP-Port', value: ap.apPort.toUpperCase() });
      }
      if (ap?.vlanTags && ap.vlanTags.length > 0) {
        rows.push({
          label: 'VLAN',
          value: ap.vlanTags.length > 1
            ? `Trunk ${ap.vlanTags.join(', ')}`
            : `${ap.vlanTags[0]}`,
        });
      }
    }
    rows.push({ label: tr("m_65a7256542c3"), value: String(ap?.clientCount ?? 0) });
    if (ap?.ip)     rows.push({ label: 'IP',     value: ap.ip });
    if (ap?.status) rows.push({ label: tr("m_920e413c7d41"), value: ap.status });

  } else if (edge.kind === 'router-uplink') {
    const ap = data.accessPoints.find(a => a.id === edge.targetId);
    const lldp = edge.lldp;
    title    = lldp?.neighborName || ap?.name || 'Router-Uplink';
    badge    = 'LLDP';
    badgeMod = 'lldp';

    if (lldp?.neighborName)   rows.push({ label: tr("m_af3f10335604"), value: lldp.neighborName });
    if (lldp?.managementIp)   rows.push({ label: 'Management-IP', value: lldp.managementIp });
    const localPort = edge.fromPort ?? lldp?.fromPort;
    const remotePort = edge.toPort ?? lldp?.toPort;
    if (localPort || remotePort) {
      rows.push({
        label: tr("m_72e9a59f5a1d"),
        value: `${(localPort ?? '?').toUpperCase()} ↔ ${(remotePort ?? '?').toUpperCase()}`,
      });
    }
    for (const d of lldp?.duplicates ?? []) {
      rows.push({ label: tr("m_d97c090927f2"), value: parallelLinkLabel(d) });
    }
    if (lldp?.neighborMac)        rows.push({ label: 'Nachbar-MAC', value: lldp.neighborMac });
    else if (lldp?.neighborChassisId) rows.push({ label: 'Chassis-ID', value: lldp.neighborChassisId });
    const vlans = lldp?.vlanTags ?? edge.vlanTags;
    if (vlans && vlans.length > 0) {
      rows.push({ label: 'VLAN', value: vlans.length > 1 ? `Trunk ${vlans.join(', ')}` : `${vlans[0]}` });
    }
    rows.push({ label: tr("m_036781f17340"), value: (lldp?.linkType ?? 'lldp').toUpperCase() });
    if (lldp?.confidence) rows.push({ label: tr("m_25f8a537084c"), value: lldp.confidence });
    if (lldp?.direction)  rows.push({ label: tr("m_73ea47c950ba"), value: lldp.direction === 'one_way' ? 'einseitig' : 'beidseitig' });
    if (lldp?.capabilities && lldp.capabilities.length > 0) {
      rows.push({ label: tr("m_0038a9cf8661"), value: lldp.capabilities.join(', ') });
    }
    if ((lldp?.conflicts?.length ?? 0) > 0) {
      rows.push({ label: '⚠ Konflikt', value: tr("m_4066ebd6edf3") });
    }
    if (ap?.clientCount != null) rows.push({ label: tr("m_65a7256542c3"), value: String(ap.clientCount) });
    rows.push(...uplinkTrafficRows(ap?.uplinkTraffic)); // only while Traffic Analytics runs

  } else if (edge.kind === 'switch-uplink') {
    const sw = (data.switchNodes ?? []).find(s => s.id === edge.sourceId || s.id === edge.targetId);
    const ap = data.accessPoints.find(a => a.id === edge.targetId);
    const provenance = edge.provenance ?? 'inferred';
    title    = ap?.name ?? sw?.label ?? tr("m_39921a740bf2");
    badge    = `Switch · ${!ap && sw?.uplink ? uplinkProvenanceText(sw.uplink) : PROVENANCE_TEXT[provenance]}`;
    badgeMod = `switch-${provenance}`;
    if (ap) {
      if (sw) rows.push({ label: tr("m_39921a740bf2"), value: sw.label });
      rows.push({ label: 'Switch-Port', value: switchPortText(edge.switchPort).replace(/^Port /, '') });
      if (edge.apPort) rows.push({ label: 'AP-Port', value: edge.apPort.toUpperCase() });
      rows.push({ label: tr("m_65a7256542c3"), value: String(ap.clientCount ?? 0) });
      if (ap.ip) rows.push({ label: 'IP', value: ap.ip });
    } else {
      // gateway → switch: both observed methods prove "hinter Port P", not a direct cable
      if (edge.gatewayPort) rows.push({ label: 'GW-Port', value: `hinter ${edge.gatewayPort.toUpperCase()}` });
      rows.push({ label: 'Switch-Port', value: switchPortText(edge.switchPort).replace(/^Port /, '') });
      if (sw?.host) rows.push({ label: 'IP', value: sw.host });
    }
    rows.push({
      label: tr("m_514fce97d257"),
      value: provenance === 'observed' ? tr("m_bb321b4f5d18")
        : provenance === 'configured' ? tr("m_6310df18b8d5")
        : tr("m_07b5d4225cb6"),
    });
    for (const c of edge.conflict ?? []) rows.push({ label: '⚠ Widerspruch', value: conflictText(c) });

  } else {
    // ap-mesh (parent-AP → child-AP edge)
    const ap = data.accessPoints.find(a => a.id === edge.targetId);
    title  = ap?.name ?? tr("m_99e40d179a41");
    badge  = tr("m_b28700a5b944");
    badgeMod = 'mesh';

    if (ap?.backhaulSignal) rows.push({ label: tr("m_1e9806e4227b"), value: `${ap.backhaulSignal} dBm` });
    rows.push({ label: tr("m_65a7256542c3"), value: String(ap?.clientCount ?? 0) });
    if (ap?.ip) rows.push({ label: 'IP', value: ap.ip });
  }

  if (edge.stale) rows.unshift({ label: '⚠ Veraltet', value: STALE_HINT });

  // ── Position: offset so tooltip doesn't sit under the cursor ────────────
  // Nudge left if near right edge (rough estimate: 200px tooltip width)
  const OFFSET_X = 14;
  const OFFSET_Y = -8;

  const style: React.CSSProperties = {
    position: 'fixed',
    left: x + OFFSET_X,
    top:  y + OFFSET_Y,
    pointerEvents: 'none',
    zIndex: 9998,
  };

  return (
    <div className={`edge-tooltip edge-tooltip--${badgeMod}`} style={style}>
      <div className="edge-tooltip__header">
        <span className="edge-tooltip__title">{title}</span>
        <span className={`edge-tooltip__badge edge-tooltip__badge--${badgeMod}`}>{badge}</span>
      </div>
      {rows.length > 0 && (
        <div className="edge-tooltip__rows">
          {rows.map((r, i) => (
            <div key={i} className="edge-tooltip__row">
              <span className="edge-tooltip__label">{r.label}</span>
              <span className="edge-tooltip__value">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
