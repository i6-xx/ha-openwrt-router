import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * TrafficClients — "Clients & VLANs": per client (pseudonym, never a MAC or
 * host name) the current rate and volume at its access point, and per
 * router the measured and configured VLANs. VLANs are never added up
 * across routers.
 */

import {
	DASH, clientLabel, durationText, fmtBytes, fmtCount, fmtRate, formatTs, reasonText, routerName, sourceStateView,
} from './trafficLogic.ts';
import type { ClientList, ClientRow, TrafficApi, VlanList, VlanRow } from './trafficTypes';
import { CoverageBadge, Fact, Loaded, SectionBox, ShownBadge, Unknown, V, usePolled } from './trafficUi';

function reasonOf(row: { unavailable: { field: string; reason: string }[] }, field: string): string | null {
  return row.unavailable.find(u => u.field === field)?.reason ?? null;
}

function ClientCard({ c }: { c: ClientRow }) {
  useLanguage();
  return (
    <li className="wifi-card">
      <div className="wifi-card__head">
        <span className="wifi-card__title">{clientLabel(c.clientRef)}</span>
        <CoverageBadge level={c.coverage} reasons={c.coverageReasons} />
      </div>
      <Fact name="Download jetzt"><V text={fmtRate(c.downBps)} known={c.downBps !== null} reason={reasonOf(c, 'down_bps')} /></Fact>
      <Fact name="Upload jetzt"><V text={fmtRate(c.upBps)} known={c.upBps !== null} reason={reasonOf(c, 'up_bps')} /></Fact>
      <Fact name="Download gesamt"><V text={fmtBytes(c.downBytes)} known={c.downBytes !== null} reason={reasonOf(c, 'down_bytes')} /></Fact>
      <Fact name="Upload gesamt"><V text={fmtBytes(c.upBytes)} known={c.upBytes !== null} reason={reasonOf(c, 'up_bytes')} /></Fact>
      <Fact name="Erfasste Zeit">{durationText(c.coveredS)}</Fact>
      <Fact name="Router">{routerName(c.routerId)}</Fact>
      <Fact name="VLAN">{c.vlanId === null ? <Unknown text={`${DASH} ${reasonText(reasonOf(c, 'vlan_id') ?? 'no_data')}`} /> : c.vlanId}</Fact>
      <Fact name="Anteil am WAN"><ShownBadge shown={sourceStateView(c.wanAttribution.state)} />{c.wanAttribution.reason && <span className="wifi-muted"> {reasonText(c.wanAttribution.reason)}</span>}</Fact>
      <Fact name="Lücken">{tr("m_0f255ee31549")}{fmtCount(c.roamingGaps)}{tr("m_dce7ec18a358")}{fmtCount(c.interruptions)}</Fact>
      <Fact name="Zuletzt gesehen">{c.lastSeen === null ? <Unknown text={DASH} /> : formatTs(c.lastSeen)}</Fact>
    </li>
  );
}

export function ClientCards({ list }: { list: ClientList }) {
  useLanguage();
  if (!list.clients.length) return <Unknown text="— noch kein Client erfasst (WLAN-Stationszähler der Access Points)" />;
  return (
    <>
      <ul className="wifi-cards">{list.clients.map(c => <ClientCard key={c.clientRef} c={c} />)}</ul>
      {list.truncated && <div className="wifi-muted">{tr("m_a838556a3273")}{list.clients.length}{tr("m_24db69445a9d")}{fmtCount(list.total)}{tr("m_e8ebd4f10712")}</div>}
    </>
  );
}

function VlanCard({ v }: { v: VlanRow }) {
  useLanguage();
  return (
    <li className="wifi-card">
      <div className="wifi-card__head">
        <span className="wifi-card__title">{tr("m_f40ac0ddb41e")}{v.vlanId ?? DASH} · {routerName(v.routerId)}</span>
        <CoverageBadge level={v.coverage} reasons={v.coverageReasons} />
      </div>
      <Fact name="Empfangen (rx) jetzt"><V text={fmtRate(v.rxBps)} known={v.rxBps !== null} reason={reasonOf(v, 'rx_bps')} /></Fact>
      <Fact name="Gesendet (tx) jetzt"><V text={fmtRate(v.txBps)} known={v.txBps !== null} reason={reasonOf(v, 'tx_bps')} /></Fact>
      <Fact name="Messstellen">{v.measured}{tr("m_e0af7e81a3e9")}{v.configuredPorts}{tr("m_7f387008a766")}</Fact>
      <Fact name="Aktive Clients"><V text={fmtCount(v.activeClients)} known={v.activeClients !== null} reason={reasonOf(v, 'active_clients')} /></Fact>
      <Fact name="Zwischen VLANs"><ShownBadge shown={sourceStateView(v.interVlan.state)} />{v.interVlan.reason && <span className="wifi-muted"> {reasonText(v.interVlan.reason)}</span>}</Fact>
      <Fact name="Bezug zum WAN"><ShownBadge shown={sourceStateView(v.wanRelated.state)} />{v.wanRelated.reason && <span className="wifi-muted"> {reasonText(v.wanRelated.reason)}</span>}</Fact>
      {v.directionReason && <div className="wifi-muted">{reasonText(v.directionReason)}</div>}
    </li>
  );
}

export function VlanCards({ list }: { list: VlanList }) {
  useLanguage();
  if (!list.vlans.length) return <Unknown text="— kein VLAN gemessen oder konfiguriert" />;
  return <ul className="wifi-cards">{list.vlans.map(v => <VlanCard key={`${v.routerId}|${v.vlanId}`} v={v} />)}</ul>;
}

export function TrafficClients({ api, rev }: { api: TrafficApi; rev: number }) {
  useLanguage();
  const clients = usePolled(() => api.clients(), rev);
  const vlans = usePolled(() => api.vlans(), rev);
  return (
    <>
      <SectionBox title={tr("m_65a7256542c3")} hint={tr("m_5341ed3207b4")}>
        <Loaded res={clients}>{l => <ClientCards list={l} />}</Loaded>
      </SectionBox>
      <SectionBox title="VLANs" hint={tr("m_85b23454d12b")}>
        <Loaded res={vlans}>{l => <VlanCards list={l} />}</Loaded>
      </SectionBox>
    </>
  );
}
