import React from 'react';
import { t as tr, translateMessage } from '../i18n/index.ts';
import { useLanguage } from "../i18n/react.ts";
import { TopologyData } from '../types';
import { STALE_HINT, parallelLinkLabel } from '../utils/hints';

interface Props {
  nodeId: string;
  data: TopologyData;
  anchorRect: DOMRect;  // bounding box of the hovered node element
}

function Row({ label, value, warn }: { label: string; value: string | number; warn?: boolean }) {
  useLanguage();
  return (
    <div className="node-tooltip__row">
      <span className="node-tooltip__label">{translateMessage(label)}</span>
      <span className={`node-tooltip__value${warn ? ' warn' : ''}`}>{value}</span>
    </div>
  );
}

function signalClass(dbm: number): string {
  if (dbm >= -65) return 'good';
  if (dbm >= -75) return 'warn';
  return 'bad';
}

export function NodeTooltip({ nodeId, data, anchorRect }: Props) {
  useLanguage();
  // Position tooltip to the right of the node, or left if near right edge
  const MARGIN = 8;
  const TOOLTIP_W = 180;
  const vpW = window.innerWidth;
  const rightSpace = vpW - anchorRect.right;
  const left = rightSpace >= TOOLTIP_W + MARGIN * 2
    ? anchorRect.right + MARGIN
    : anchorRect.left - TOOLTIP_W - MARGIN;
  const top = anchorRect.top + anchorRect.height / 2;

  let content: React.ReactNode = null;

  if (nodeId === data.gateway.id) {
    const gw = data.gateway;
    content = (
      <>
        <div className="node-tooltip__title">{gw.name}</div>
        {gw.model && <div className="node-tooltip__subtitle">{gw.model}</div>}
        <div className="node-tooltip__sep" />
        {gw.ip    && <Row label="LAN"    value={gw.ip} />}
        {gw.wanIp && <Row label="WAN"    value={gw.wanIp} />}
        {gw.uptime && <Row label={tr("m_d63ab4711473")} value={gw.uptime} />}
        {gw.cpuLoad != null && (
          <Row label="CPU" value={`${gw.cpuLoad.toFixed(0)}%`} warn={gw.cpuLoad > 80} />
        )}
        {gw.memUsage != null && (
          <Row label="RAM" value={`${gw.memUsage.toFixed(0)}%`} warn={gw.memUsage > 85} />
        )}
        {gw.pingMs != null && gw.pingMs > 0 && (
          <Row label={tr("m_6a4c3a4483b0")} value={`${gw.pingMs} ms`} warn={gw.pingMs > 80} />
        )}
        {gw.firmwareVersion && <Row label={tr("m_c2a314c3b32b")} value={gw.firmwareVersion} />}
        <Row label={tr("m_65a7256542c3")} value={data.clients.filter(c => c.apId === gw.id).length} />
        {gw.ssids && gw.ssids.length > 0 && (
          <>
            <div className="node-tooltip__sep" />
            {gw.ssids.map((s, i) => (
              <Row
                key={i}
                label={s.band}
                value={s.ssid + (s.channel != null ? ` ch${s.channel}` : '')}
              />
            ))}
          </>
        )}
        {gw.vlans && gw.vlans.length > 0 && (
          <>
            <div className="node-tooltip__sep" />
            {gw.vlans.map(v => (
              <Row
                key={v.id}
                label={`VLAN ${v.id}`}
                value={v.interface}
                warn={v.status !== 'up'}
              />
            ))}
          </>
        )}
      </>
    );
  } else {
    const ap = data.accessPoints.find(a => a.id === nodeId);
    if (!ap) return null;
    const apClients = data.clients.filter(c => c.apId === ap.id);
    const avgSig = apClients.length > 0
      ? Math.round(apClients.reduce((s, c) => s + c.signal, 0) / apClients.length)
      : null;
    content = (
      <>
        <div className="node-tooltip__title">{ap.name}</div>
        {ap.model && <div className="node-tooltip__subtitle">{ap.model}</div>}
        <div className="node-tooltip__sep" />
        {ap.ip && <Row label="IP" value={ap.ip} />}
        <Row
          label={tr("m_e9413f86c25a")}
          value={
            ap.uplinkType === 'mesh'          ? "Mesh"
          : ap.uplinkType === 'repeater'      ? tr("m_c3fba050ff9e")
          : ap.uplinkType === 'router_uplink' ? 'Router-Uplink (LLDP)'
          :                                     "Kabel"
          }
        />
        {ap.uplinkType === 'router_uplink' && ap.lldpUplink?.neighborName && (
          <Row label={tr("m_af3f10335604")} value={ap.lldpUplink.neighborName} />
        )}
        {ap.uplinkType === 'router_uplink' && (ap.lldpUplink?.duplicates ?? []).map((d, i) => (
          <Row key={`dup-${i}`} label={tr("m_c9b8fa0a1c14")} value={parallelLinkLabel(d)} />
        ))}
        {ap.uplinkStale && <Row label={tr("m_e9413f86c25a")} value={STALE_HINT} warn />}
        {(ap.uplinkType === 'mesh' || ap.uplinkType === 'repeater') && (
          <Row label={tr("m_f7c1124fc894")} value={`${ap.backhaulSignal} dBm`} warn={ap.backhaulSignal < -75} />
        )}
        {ap.cpuLoad != null && (
          <Row label="CPU" value={`${ap.cpuLoad.toFixed(0)}%`} warn={ap.cpuLoad > 80} />
        )}
        {ap.memUsage != null && (
          <Row label="RAM" value={`${ap.memUsage.toFixed(0)}%`} warn={ap.memUsage > 85} />
        )}
        {ap.firmwareVersion && <Row label={tr("m_c2a314c3b32b")} value={ap.firmwareVersion} />}
        <Row label={tr("m_65a7256542c3")} value={ap.clientCount} />
        {avgSig != null && (
          <Row
            label="Ø Signal"
            value={`${avgSig} dBm`}
            warn={avgSig < -72}
          />
        )}
        {ap.ssids && ap.ssids.length > 0 && (
          <>
            <div className="node-tooltip__sep" />
            {ap.ssids.map((s, i) => (
              <Row
                key={i}
                label={s.band}
                value={s.ssid + (s.channel != null ? ` ch${s.channel}` : '')}
              />
            ))}
          </>
        )}
      </>
    );
  }

  if (!content) return null;

  return (
    <div
      className="node-tooltip"
      style={{ position: 'fixed', left, top, transform: 'translateY(-50%)', zIndex: 9999 }}
    >
      {content}
    </div>
  );
}
