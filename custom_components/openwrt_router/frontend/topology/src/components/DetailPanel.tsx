import { getLocale, localized, t as tr, translateMessage } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * DetailPanel — Slide-in right panel showing details for a selected node.
 *
 * Handles three entity types: Gateway, AccessPoint, Client.
 * All data is passed in via props; the panel has no data-fetching logic.
 */

import React from 'react';
import { formatConnectedSince, formatLeaseExpiry, safeHttpUrl } from '../api';
import { routerTrafficRows, uplinkTrafficRows, type RouterTraffic, type UplinkTraffic } from '../enterprise/traffic/trafficTopology';
import { signalQualityText } from '../layout';
import { trafficJackFilter } from '../routercard/trafficJacks';
import { AccessPoint, Client, ConnectionType, DdnsService, Gateway, LldpUplink, NodeStatus, PortDevice, PortStat, RouterEvent, SsidInfo, UplinkType, VlanInfo } from '../types';
import { formatBitRate, formatBytes, valueOrDash } from '../utils/format';
import { STALE_HINT, parallelLinkLabel } from '../utils/hints';
import { vlanColor } from '../utils/vlanColor';
import { IconX } from './Icons';
import { CONFIDENCE_LABEL, deviceLabel, isWanPort, shortName } from './PortStrip';
import { SignalBar } from './SignalBar';
import { SpeedChart } from './SpeedChart';
import { StatusDot, statusLabel } from './StatusDot';

type SelectedEntity =
  | { type: 'gateway'; data: Gateway }
  | { type: 'ap';      data: AccessPoint; clients: Client[] }
  | { type: 'client';  data: Client;      apName: string }
  | { type: 'port';    data: PortStat;    routerName: string }
  | null;

export interface DetailPanelActions {
  onFocusNode: (nodeId: string) => void;
  onShowClients: () => void;
  onShowAlerts: () => void;
  onToggleVlan: () => void;
}

interface Props {
  entity: SelectedEntity;
  onClose: () => void;
  actions?: DetailPanelActions;
  accessPoints?: AccessPoint[];
}

export function DetailPanel({ entity, onClose, actions, accessPoints = [] }: Props) {
  useLanguage();
  return (
    <div className={`detail-panel ${entity ? 'open' : ''}`}>
      <div className="detail-panel__handle" aria-hidden="true" />
      <div className="detail-panel__header">
        <span className="detail-panel__title">
          {entity?.type === 'gateway' && tr("m_41ed52921661")}
          {entity?.type === 'ap'      && tr("m_99e40d179a41")}
          {entity?.type === 'client'  && tr("m_0c77fe09ab33")}
          {entity?.type === 'port'    && `Port ${shortName(entity.data.name)}`}
          {!entity && tr("m_45989de49fb7")}
        </span>
        <button className="detail-panel__close" onClick={onClose}>
          <IconX size={13} />
        </button>
      </div>

      <div className="detail-panel__body">
        {entity?.type === 'gateway' && <GatewayDetail data={entity.data} actions={actions} accessPoints={accessPoints} />}
        {entity?.type === 'ap'      && <APDetail data={entity.data} clients={entity.clients} actions={actions} />}
        {entity?.type === 'client'  && <ClientDetail data={entity.data} apName={entity.apName} actions={actions} />}
        {entity?.type === 'port'    && <PortDetail data={entity.data} routerName={entity.routerName} actions={actions} />}
      </div>
    </div>
  );
}

// ── Traffic Analytics (only while the module runs) ────────────────────────

function TrafficSection({ traffic, uplink, portStats }: { traffic?: RouterTraffic; uplink?: UplinkTraffic; portStats?: PortStat[] }) {
  useLanguage();
  // sockets only: lo and the Wi-Fi interfaces have no link speed (P3-14)
  const rows = [...routerTrafficRows(traffic, trafficJackFilter(portStats)), ...uplinkTrafficRows(uplink)];
  if (rows.length === 0) return null;
  return (
    <div className="detail-section">
      <div className="detail-section__heading">{tr("m_4bfa799fae21")}</div>
      {rows.map(r => <Row key={r.label} label={r.label} value={r.value} />)}
    </div>
  );
}

// ── Action bar ────────────────────────────────────────────────────────────

function ActionBtn({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  useLanguage();
  return (
    <button className="inspector-action" onClick={onClick}>
      <span className="inspector-action__icon">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

// ── Gateway detail ────────────────────────────────────────────────────────

function GatewayDetail({ data, actions, accessPoints }: { data: Gateway; actions?: DetailPanelActions; accessPoints?: AccessPoint[] }) {
  useLanguage();
  const cpuHistory = data.cpuHistoryBackend ?? [];
  const hasCpuHistory = cpuHistory.length >= 2;
  const hasPing = data.pingMs != null;

  return (
    <>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_24eddd710b88")}</div>
        <Row label={tr("m_dcd1d5223f73")}   value={data.name} />
        <Row label={tr("m_ff461e69984d")} value={data.model} />
        <Row label={tr("m_920e413c7d41")} value={<StatusBadge status={data.status} />} />
        {data.firmwareVersion && <Row label={tr("m_c2a314c3b32b")} value={data.firmwareVersion} />}
      </div>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_7831c04124b6")}</div>
        <Row label={tr("m_3ff521383e3d")}  value={data.ip} />
        <Row label={tr("m_eb27f5d8b7a9")}  value={data.wanIp} />
        <Row label={tr("m_d63ab4711473")}  value={data.uptime} />
        {hasPing && <Row label="Ping (8.8.8.8)" value={`${data.pingMs} ms`} />}
      </div>

      {data.wanTraffic && (data.wanTraffic.downstream_bps != null || data.wanTraffic.upstream_bps != null) && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_2e51bfad32ea")}</div>
          <WanTrafficBars
            down={data.wanTraffic.downstream_bps ?? 0}
            up={data.wanTraffic.upstream_bps ?? 0}
          />
        </div>
      )}

      {hasCpuHistory && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_57813500b814")}</div>
          <SpeedChart
            history={cpuHistory}
            width={310}
            height={110}
          />
        </div>
      )}

      {(data.cpuLoad != null || data.memUsage != null) && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_6725e7bbcd28")}</div>
          <ResourceBars cpu={data.cpuLoad} mem={data.memUsage} />
        </div>
      )}

      {(data.ssids ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_a57189375706")}</div>
          <SsidList ssids={data.ssids!} />
        </div>
      )}

      <TrafficSection traffic={data.traffic} portStats={data.portStats} />

      {(data.portStats ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_de5648dd8c8e")}</div>
          <PortList ports={data.portStats!} accessPoints={accessPoints ?? []} />
        </div>
      )}

      {(data.vlans ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_00a96279864f")}</div>
          <VlanList vlans={data.vlans!} />
        </div>
      )}

      {(data.ddnsServices ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_0304f2c03d6e")}</div>
          {(data.ddnsServices ?? []).map(svc => (
            <DdnsRow key={svc.section} svc={svc} />
          ))}
        </div>
      )}

      {(data.events ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_39ad234261d7")}</div>
          <EventTimeline events={data.events!} />
        </div>
      )}

      {actions && (
        <div className="inspector-actions">
          <ActionBtn icon="◎" label={tr("m_8f737c05a153")}   onClick={() => actions.onFocusNode(data.id)} />
          <ActionBtn icon="👥" label={tr("m_65a7256542c3")} onClick={actions.onShowClients} />
          <ActionBtn icon="⚠" label={tr("m_0640f8d776dd")}  onClick={actions.onShowAlerts} />
          <ActionBtn icon="▦" label="VLANs"   onClick={actions.onToggleVlan} />
        </div>
      )}
    </>
  );
}


function DdnsRow({ svc }: { svc: DdnsService }) {
  useLanguage();
  const statusColor = svc.status === 'ok'
    ? 'var(--green)'
    : svc.status === 'error'
    ? 'var(--red)'
    : 'var(--slate)';
  // the dot carries the status colour; "Unbekannt" is muted text (slate is below 4.5:1 as text)
  const statusTextColor = svc.status === 'ok' || svc.status === 'error' ? statusColor : 'var(--text-muted)';

  const lastUpdateStr = svc.last_update
    ? new Date(svc.last_update * 1000).toLocaleString(getLocale(), {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
      })
    : null;

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
          {svc.domain || svc.section}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor, display: 'inline-block' }} />
          <span style={{ color: statusTextColor }}>
            {svc.status === 'ok' ? tr("m_8163454f378f") : svc.status === 'error' ? tr("m_f6cc01cb7edb") : tr("m_276ffa1fb4f9")}
          </span>
        </span>
      </div>
      {svc.ip && (
        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          {tr("m_c30278e6b77f")}{svc.ip}
        </div>
      )}
      {lastUpdateStr && (
        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          {tr("m_ce4de1459186")}{lastUpdateStr}
        </div>
      )}
      {svc.service_name && (
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
          {svc.service_name}
        </div>
      )}
    </div>
  );
}

// ── Event timeline ────────────────────────────────────────────────────────

function EventTimeline({ events }: { events: RouterEvent[] }) {
  useLanguage();
  const typeIcon: Record<string, string> = { info: 'ℹ', warn: '⚠', error: '✕' };
  const typeClass: Record<string, string> = { info: 'event-info', warn: 'event-warn', error: 'event-error' };

  function relTime(ts: number): string {
    const diff = Math.floor(Date.now() / 1000) - ts;
    if (diff < 60)   return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  }

  return (
    <div className="event-timeline">
      {translateMessage(translateMessage(events.slice(0, 10).map((ev, i) => (
        <div key={i} className={`event-timeline__item ${typeClass[ev.type] ?? ''}`}>
          <span className="event-timeline__icon">{typeIcon[ev.type] ?? '·'}</span>
          <div className="event-timeline__body">
            <span className="event-timeline__msg">{translateMessage(translateMessage(ev.message))}</span>
            {ev.detail && <span className="event-timeline__detail">{ev.detail}</span>}
          </div>
          <span className="event-timeline__age">{relTime(ev.ts)}</span>
        </div>
      ))))}
    </div>
  );
}

// ── AP detail ─────────────────────────────────────────────────────────────

function uplinkTypeLabel(t: UplinkType): string {
  switch (t) {
    case 'wired':         return tr("m_64d01d5b361c");
    case 'repeater':      return tr("m_c3fba050ff9e");
    case 'router_uplink': return 'Router-Uplink (LLDP)';
    default:              return tr("m_f2b783e56128");
  }
}

function APDetail({ data, clients, actions }: { data: AccessPoint; clients: Client[]; actions?: DetailPanelActions }) {
  useLanguage();
  const q = signalQualityText(data.backhaulSignal);
  const isWirelessUplink = data.uplinkType === 'mesh' || data.uplinkType === 'repeater';
  return (
    <>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_24eddd710b88")}</div>
        <Row label={tr("m_dcd1d5223f73")}    value={data.name} />
        <Row label={tr("m_ff461e69984d")}  value={data.model} />
        <Row label="IP"      value={data.ip} />
        <Row label={tr("m_920e413c7d41")}  value={<StatusBadge status={data.status} />} />
        {data.firmwareVersion && <Row label={tr("m_c2a314c3b32b")} value={data.firmwareVersion} />}
      </div>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_e9413f86c25a")}</div>
        <Row label={tr("m_1b024183cb33")}     value={uplinkTypeLabel(data.uplinkType)} />
        {isWirelessUplink && (
          <>
            <Row label={tr("m_1e9806e4227b")}  value={<><SignalBar dbm={data.backhaulSignal} /> {data.backhaulSignal}{" dBm"}</>} />
            <Row label={tr("m_eb718207ad94")} value={q} />
          </>
        )}
        {data.uplinkType === 'router_uplink' && (data.gatewayPort || data.apPort) && (
          <Row
            label={tr("m_72e9a59f5a1d")}
            value={`${(data.gatewayPort ?? data.lldpUplink?.fromPort ?? '?').toUpperCase()} ↔ ${(data.apPort ?? data.lldpUplink?.toPort ?? '?').toUpperCase()}`}
          />
        )}
        {data.uplinkStale && <div className="detail-stale-note">⚠ {STALE_HINT}</div>}
      </div>

      {data.lldpUplink && (
        <LldpSection lldp={data.lldpUplink} />
      )}
      <TrafficSection traffic={data.traffic} uplink={data.uplinkTraffic} portStats={data.portStats} />
      {(data.ssids ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_a57189375706")}</div>
          <SsidList ssids={data.ssids!} />
        </div>
      )}

      {(data.cpuLoad != null || data.memUsage != null) && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_6725e7bbcd28")}</div>
          <ResourceBars cpu={data.cpuLoad} mem={data.memUsage} />
        </div>
      )}

      {(data.cpuHistoryBackend?.length ?? 0) >= 2 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_57813500b814")}</div>
          <SpeedChart
            history={data.cpuHistoryBackend!}
            width={290}
            height={80}
          />
        </div>
      )}

      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_f787bf3a6943")}{clients.length})</div>
        <div className="detail-client-list">
          {clients.map(c => (
            <div className="detail-client-item" key={c.id}>
              <span role="img" aria-label={statusLabel(c.status)} title={statusLabel(c.status)} style={{ display: 'inline-flex' }}><StatusDot status={c.status} /></span>
              <span className="detail-client-item__name">{c.name}</span>
              <span className="detail-client-item__meta">{c.band}</span>
            </div>
          ))}
        </div>
      </div>

      {(data.events ?? []).length > 0 && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_39ad234261d7")}</div>
          <EventTimeline events={data.events!} />
        </div>
      )}

      {actions && (
        <div className="inspector-actions">
          <ActionBtn icon="◎" label={tr("m_8f737c05a153")}   onClick={() => actions.onFocusNode(data.id)} />
          <ActionBtn icon="👥" label={tr("m_65a7256542c3")} onClick={actions.onShowClients} />
          <ActionBtn icon="⚠" label={tr("m_0640f8d776dd")}  onClick={actions.onShowAlerts} />
        </div>
      )}
    </>
  );
}

// ── LLDP router-uplink detail block ───────────────────────────────────────

function LldpSection({ lldp }: { lldp: LldpUplink }) {
  useLanguage();
  const mgmtUrl = safeHttpUrl(lldp.managementIp);
  const vlans = lldp.vlanTags ?? [];
  const hasConflict = (lldp.conflicts?.length ?? 0) > 0;
  return (
    <div className="detail-section">
      <div className="detail-section__heading">
        {tr("m_9c4a357a2a63")}<span className="lldp-badge" style={{ marginLeft: 6 }}>{tr("m_3a4e7610e7a6")}</span>
      </div>
      {lldp.neighborName && <Row label={tr("m_af3f10335604")} value={lldp.neighborName} />}
      {lldp.managementIp && (
        <Row
          label="Management-IP"
          value={
            mgmtUrl ? (
              <a
                href={mgmtUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="port-device-row__link"
                title={tr("m_af30ccb1722d")}
              >
                {lldp.managementIp} ↗
              </a>
            ) : (
              lldp.managementIp
            )
          }
        />
      )}
      {(lldp.fromPort || lldp.toPort) && (
        <Row
          label="Port (lokal ↔ remote)"
          value={`${(lldp.fromPort ?? '?').toUpperCase()} ↔ ${(lldp.toPort ?? '?').toUpperCase()}`}
        />
      )}
      {lldp.neighborMac && <Row label="Nachbar-MAC" value={<span className="port-device-row__mac">{lldp.neighborMac}</span>} />}
      {lldp.neighborChassisId && lldp.neighborChassisId !== lldp.neighborMac && (
        <Row label="Chassis-ID" value={<span className="port-device-row__mac">{lldp.neighborChassisId}</span>} />
      )}
      {lldp.neighborPortId && <Row label={tr("m_ab675437e438")} value={lldp.neighborPortId} />}
      {(lldp.duplicates ?? []).map((d, i) => (
        <Row key={`dup-${i}`} label={tr("m_c9b8fa0a1c14")} value={parallelLinkLabel(d)} />
      ))}
      {vlans.length > 0 && (
        <Row label="VLANs" value={vlans.length > 1 ? `Trunk ${vlans.join(', ')}` : `${vlans[0]}`} />
      )}
      <Row label={tr("m_036781f17340")} value={(lldp.linkType ?? 'lldp').toUpperCase()} />
      {lldp.confidence && <Row label={tr("m_25f8a537084c")} value={lldp.confidence} />}
      {lldp.direction && (
        <Row label={tr("m_73ea47c950ba")} value={lldp.direction === 'one_way' ? tr("m_63605d6dd83f") : 'beidseitig'} />
      )}
      {lldp.capabilities && lldp.capabilities.length > 0 && (
        <Row label={tr("m_0038a9cf8661")} value={lldp.capabilities.join(', ')} />
      )}
      {hasConflict && (
        <div className="lldp-conflict-note">
          {tr("m_b1d2f5d62b3c")}{lldp.conflicts!.map((c, i) => (
            <div key={i} className="lldp-conflict-note__detail">
              {c.source}{tr("m_3909e497e135")}{c.fdb_port ?? '?'}{tr("m_2686bd618a9c")}{c.lldp_port ?? '?'}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Client detail ─────────────────────────────────────────────────────────

/** Construct the HA entity_id for this client's device_tracker entity.
 *  HA slugifies the entity name (hostname or MAC) by lowercasing and
 *  replacing non-alphanumeric characters with underscores.
 */
function haEntityId(mac: string, hostname: string): string {
  const name = hostname && hostname !== mac ? hostname : mac;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `device_tracker.${slug}`;
}

const CONNECTION_TYPE_LABEL: Record<ConnectionType, string> = localized({
  wired:         'Kabel (LAN)',
  wireless:      'WLAN',
  router_uplink: 'Router-Uplink',
  unknown:       'Unbekannt',
});

function formatLastSeenIso(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(getLocale(), {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

function ClientDetail({ data, apName, actions }: { data: Client; apName: string; actions?: DetailPanelActions }) {
  useLanguage();
  const q = signalQualityText(data.signal);
  const entityId = haEntityId(data.mac, data.hostname);
  const connectedStr = data.connectedSince ? formatConnectedSince(data.connectedSince) : '';
  const leaseStr = data.dhcpExpires ? formatLeaseExpiry(data.dhcpExpires) : '';
  const webUrl = data.webUrl;
  const isWireless = data.connectionType === 'wireless' || (data.connectionType == null && data.isWifiClient);

  const nameNode = webUrl ? (
    <a href={webUrl} target="_blank" rel="noopener noreferrer" className="port-device-row__link" title={tr("m_a7fd2ee81de7")}>
      {data.name || data.mac} ↗
    </a>
  ) : (data.name || data.mac);

  const ipNode = data.ip
    ? (webUrl
        ? <a href={webUrl} target="_blank" rel="noopener noreferrer" className="port-device-row__link" title={tr("m_a7fd2ee81de7")}>{data.ip} ↗</a>
        : data.ip)
    : '—';

  return (
    <>
      {data.stale && <div className="detail-stale-note">⚠ {STALE_HINT}</div>}
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_b32db78620d9")}</div>
        <Row label={tr("m_dcd1d5223f73")}       value={nameNode} />
        <Row label="IP"         value={ipNode} />
        <Row label={tr("m_2db533557011")}   value={data.hostname !== data.mac ? data.hostname : '—'} />
        <Row label={tr("m_32da517562d9")} value={data.manufacturer ?? data.vendor ?? '—'} />
        {data.haModel && <Row label={tr("m_ff461e69984d")} value={data.haModel} />}
        <Row label={tr("m_920e413c7d41")}     value={<StatusBadge status={data.status} />} />
      </div>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_7831c04124b6")}</div>
        <Row label="MAC"    value={data.randomMac ? `${data.mac} (privat)` : data.mac} />
        {data.connectionType && (
          <Row label={tr("m_9a54cf580789")} value={CONNECTION_TYPE_LABEL[data.connectionType]} />
        )}
        <Row label={tr("m_0bd9cec57e50")}   value={data.band || '—'} />
        <Row label="AP"     value={apName} />
        {data.iface     && <Row label="Port/Interface" value={data.iface} />}
        {data.vlanId != null && <Row label="VLAN" value={`VLAN ${data.vlanId}`} />}
        {data.linkSpeed != null && <Row label="Link-Speed" value={data.linkSpeed >= 1000 ? `${data.linkSpeed / 1000} Gbit/s` : `${data.linkSpeed} Mbit/s`} />}
        {data.source     && <Row label={tr("m_0378894a522e")} value={data.source} />}
        {data.confidence && <Row label={tr("m_25f8a537084c")} value={<ConfidenceBadge confidence={data.confidence} />} />}
        {connectedStr && <Row label={tr("m_9826949cb796")} value={connectedStr} />}
        {leaseStr     && <Row label={tr("m_867ae43b14a5")}      value={leaseStr} />}
        {data.lastSeen && <Row label={tr("m_32522f222b66")} value={formatLastSeenIso(data.lastSeen)} />}
      </div>
      {isWireless && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_1e9806e4227b")}</div>
          <Row label={tr("m_1e9806e4227b")}   value={<><SignalBar dbm={data.signal} /> {data.signal}{" dBm"}</>} />
          <Row label={tr("m_eb718207ad94")} value={q} />
        </div>
      )}

      {(data.rxBytes != null || data.txBytes != null) && (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_6718e0340a47")}</div>
          <BytesBars rx={data.rxBytes ?? 0} tx={data.txBytes ?? 0} />
        </div>
      )}

      {actions && (
        <div className="inspector-actions">
          <ActionBtn icon="◎" label={tr("m_294bff596688")} onClick={() => actions.onFocusNode(data.apId)} />
          <ActionBtn icon="⚠" label={tr("m_0640f8d776dd")}   onClick={actions.onShowAlerts} />
        </div>
      )}

      {/* ── HA entity link ── */}
      <a
        className="detail-ha-link"
        href={`/config/entities/edit/${entityId}`}
        title={`Entity: ${entityId}`}
      >
        {tr("m_ac5eaed711d0")}</a>
    </>
  );
}

// ── Mini traffic / resource bars ─────────────────────────────────────────

function MiniBar({ label, pct, color, value }: {
  label: string; pct: number; color: string; value: string;
}) {
  useLanguage();
  return (
    <div className="mini-bar">
      <span className="mini-bar__label">{label}</span>
      <div className="mini-bar__track">
        <div className="mini-bar__fill" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
      </div>
      <span className="mini-bar__value">{value}</span>
    </div>
  );
}

function WanTrafficBars({ down, up }: { down: number; up: number }) {
  useLanguage();
  const max = Math.max(down, up, 1);
  return (
    <div className="mini-bar-group">
      <MiniBar label="↓" pct={down / max * 100} color="var(--accent)"  value={formatBitRate(down)} />
      <MiniBar label="↑" pct={up   / max * 100} color="var(--success)" value={formatBitRate(up)} />
    </div>
  );
}

function BytesBars({ rx, tx }: { rx: number; tx: number }) {
  useLanguage();
  const max = Math.max(rx, tx, 1);
  return (
    <div className="mini-bar-group">
      <MiniBar label="RX" pct={rx / max * 100} color="var(--accent)"  value={formatBytes(rx)} />
      <MiniBar label="TX" pct={tx / max * 100} color="var(--success)" value={formatBytes(tx)} />
    </div>
  );
}

function ResourceBars({ cpu, mem }: { cpu?: number; mem?: number }) {
  useLanguage();
  return (
    <div className="mini-bar-group">
      {cpu != null && (
        <MiniBar
          label="CPU" pct={cpu}
          color={cpu > 80 ? 'var(--danger)' : cpu > 60 ? 'var(--warning)' : 'var(--success)'}
          value={`${cpu.toFixed(0)}%`}
        />
      )}
      {mem != null && (
        <MiniBar
          label="RAM" pct={mem}
          color={mem > 85 ? 'var(--danger)' : mem > 70 ? 'var(--warning)' : 'var(--accent)'}
          value={`${mem.toFixed(0)}%`}
        />
      )}
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────

function SsidList({ ssids }: { ssids: SsidInfo[] }) {
  useLanguage();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {ssids.map((s, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {s.ssid}
          </span>
          <span style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
            {s.band && (
              <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--blue-dim)', color: 'var(--teal)' }}>
                {s.band}
              </span>
            )}
            {s.channel && (
              <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'rgba(var(--rgb-ink), 0.07)', color: 'var(--text-secondary)' }}>
                {tr("m_343677762813")}{s.channel}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}


function PortList({ ports, accessPoints }: { ports: PortStat[]; accessPoints: AccessPoint[] }) {
  useLanguage();
  // Build port → AP name map using connectedDevice MAC → AP MAC matching
  const apByMac = new Map<string, string>();
  for (const ap of accessPoints) {
    // ap.id is used as MAC in some versions — use name as display
    apByMac.set(ap.ip, ap.name);
  }
  const apByPort = new Map<string, string>();
  for (const p of ports) {
    if (p.connectedDevice) {
      // connectedDevice may be hostname or MAC — try to match AP by hostname
      const matchedAp = accessPoints.find(ap =>
        ap.name.toLowerCase() === (p.connectedDevice ?? '').toLowerCase() ||
        ap.ip === p.connectedDevice
      );
      if (matchedAp) apByPort.set(p.name, matchedAp.name);
    }
  }

  const sortedPorts = [...ports]
    .filter(p => /^(wan\d*|lan\d+)$/i.test(p.name))
    .sort((a, b) => {
      const key = (n: string) => /^wan/i.test(n) ? 0 : (parseInt(n.match(/(\d+)$/)?.[1] ?? '99') + 1);
      return key(a.name) - key(b.name);
    });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {sortedPorts.map(p => {
        const apName = apByPort.get(p.name);
        // Show AP name if known, otherwise fall back to connectedDevice (hostname/MAC)
        const deviceLabel = apName ?? p.connectedDevice ?? null;
        // If it looks like a raw MAC (xx:xx:xx format), skip it — not useful
        const isMac = deviceLabel ? /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(deviceLabel) : false;
        const showDevice = deviceLabel && !isMac;

        return (
        <div key={p.name} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
              background: p.up ? 'var(--green)' : 'var(--text-muted)',
              boxShadow: p.up ? "0 0 5px rgba(var(--rgb-acid), 0.6)" : 'none',
            }} />
            <span style={{ fontSize: 11.5, color: p.up ? 'var(--text-primary)' : 'var(--text-muted)', flex: 1 }}>
              {p.name.toUpperCase()}
            </span>
            {p.up && p.speed_mbps != null && (
              <span style={{ fontSize: 10.5, color: 'var(--green)', fontWeight: 500 }}>
                {p.speed_mbps >= 1000 ? `${p.speed_mbps / 1000}G` : `${p.speed_mbps}M`}
              </span>
            )}
            {!p.up && (
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{tr("m_6c1da358d611")}</span>
            )}
          </div>
          {(p.vlanIds ?? []).length > 0 && (
            <div style={{ display: 'flex', gap: 4, paddingLeft: 16 }}>
              {p.vlanIds!.map(id => (
                <span key={id} style={{
                  fontSize: 10, padding: '0 5px', borderRadius: 3,
                  background: `color-mix(in srgb, ${vlanColor(id)} 13%, transparent)`,
                  color: vlanColor(id),
                  border: `1px solid color-mix(in srgb, ${vlanColor(id)} 33%, transparent)`,
                }}>
                  {tr("m_f40ac0ddb41e")}{id}
                </span>
              ))}
            </div>
          )}
          {showDevice && (
            <div style={{ fontSize: 10, color: 'var(--teal)', paddingLeft: 16 }}>
              → {deviceLabel}
            </div>
          )}
        </div>
        );
      })}
    </div>
  );
}

function VlanList({ vlans }: { vlans: VlanInfo[] }) {
  useLanguage();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {vlans.map(v => (
        <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
            background: v.status === 'up' ? 'var(--green)' : v.status === 'down' ? 'var(--red)' : 'var(--text-muted)',
          }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', minWidth: 52 }}>
            {tr("m_f40ac0ddb41e")}{v.id}
          </span>
          <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', flex: 1 }}>
            {v.interface}
          </span>
          <span style={{ fontSize: 10, color: v.status === 'up' ? 'var(--green)' : 'var(--text-muted)' }}>
            {v.status}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Port detail (click on a port chip / port device dot) ─────────────────

function ConfidenceBadge({ confidence }: { confidence: string }) {
  useLanguage();
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span className={`confidence-dot confidence-dot--${confidence}`} />
      {CONFIDENCE_LABEL[confidence] ?? confidence}
    </span>
  );
}

function PortDetail({ data: p, routerName, actions }: { data: PortStat; routerName: string; actions?: DetailPanelActions }) {
  useLanguage();
  const devices = p.connectedDevices ?? [];
  const total = p.deviceCount ?? devices.length;
  const wan = isWanPort(p);
  const legacyOnly = p.connectedDevices === undefined;

  return (
    <>
      <div className="detail-section">
        <div className="detail-section__heading">{tr("m_24eddd710b88")}</div>
        <Row label={tr("m_72e9a59f5a1d")}   value={`${shortName(p.name)} (${p.name})`} />
        <Row label={tr("m_065d8e6c0bf7")} value={routerName} />
        <Row label={tr("m_920e413c7d41")} value={p.up ? "Link up" : tr("m_a18054cb72f6")} />
        {p.up && p.speed_mbps != null && (
          <Row label={tr("m_c372fee9b456")} value={`${p.speed_mbps} Mbps${p.duplex ? ` ${p.duplex}` : ''}`} />
        )}
        {(p.vlanIds ?? []).length > 0 && (
          <Row label="VLANs" value={p.vlanIds!.join(', ')} />
        )}
        {!wan && !legacyOnly && (
          <Row label={tr("m_750995d65d65")} value={<ConfidenceBadge confidence={p.mappingConfidence ?? 'none'} />} />
        )}
      </div>

      {wan ? (
        <div className="detail-section">
          <div className="detail-section__heading">{tr("m_036781f17340")}</div>
          <div className="port-detail__note">
            {tr("m_b9348eff3b5f")}</div>
        </div>
      ) : (
        <div className="detail-section">
          <div className="detail-section__heading">
            {tr("m_99b0caefb2f0")}{!legacyOnly && ` (${total})`}
          </div>
          {legacyOnly && (
            <div className="port-detail__note">
              {p.connectedDevice
                ? `→ ${p.connectedDevice}`
                : tr("m_a5c5cb2c5b69")}
            </div>
          )}
          {!legacyOnly && devices.length === 0 && (
            <div className="port-detail__note">
              {p.up
                ? tr("m_168aeeeae208")
                : tr("m_3473470ee2db")}
            </div>
          )}
          {devices.map((d) => (
            <PortDeviceRow key={d.mac || deviceLabel(d)} device={d} actions={actions} />
          ))}
          {total > devices.length && (
            <div className="port-detail__note">… +{total - devices.length}{tr("m_208635c93fc9")}</div>
          )}
        </div>
      )}
    </>
  );
}

function PortDeviceRow({ device: d, actions }: { device: PortDevice; actions?: DetailPanelActions }) {
  useLanguage();
  const url = safeHttpUrl(d.ip);
  return (
    <div className="port-device-row">
      <div className="port-device-row__head">
        <span className={`confidence-dot confidence-dot--${d.confidence}`} />
        <span className="port-device-row__name">{d.name ?? d.ip ?? tr("m_276ffa1fb4f9")}</span>
        {d.isRouter && <span className="port-device-row__tag">{tr("m_84810bfea237")}</span>}
      </div>
      {d.ip && (
        <Row
          label="IP"
          value={
            url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="port-device-row__link"
                title={tr("m_047fe504781a")}
              >
                {d.ip} ↗
              </a>
            ) : (
              d.ip
            )
          }
        />
      )}
      {d.mac && <Row label="MAC" value={<span className="port-device-row__mac">{d.mac}</span>} />}
      {d.source && <Row label={tr("m_0378894a522e")} value={d.source} />}
      <Row label={tr("m_750995d65d65")} value={<ConfidenceBadge confidence={d.confidence} />} />
      {d.isRouter && d.routerNodeId && actions && (
        <ActionBtn icon="→" label={tr("m_1cd877104070")} onClick={() => actions.onFocusNode(d.routerNodeId!)} />
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  useLanguage();
  return (
    <div className="detail-row">
      <span>{translateMessage(label)}</span>
      <span>{valueOrDash(value)}</span>
    </div>
  );
}

/** Dot + text label — more readable than a bare 7px dot in a detail row. */
function StatusBadge({ status }: { status: NodeStatus }) {
  useLanguage();
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <StatusDot status={status} />
      {statusLabel(status)}
    </span>
  );
}
