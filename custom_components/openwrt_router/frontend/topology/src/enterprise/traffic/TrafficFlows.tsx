import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * TrafficFlows — "Flows" (administrators only): the flows an external
 * collector pushed (Phase K), and which flow sources exist and why none
 * delivers. Endpoints are pseudonyms only; an empty list is said to be
 * "unknown", never "no traffic".
 */

import {
	DASH, FLOWS_NOTE, clientLabel, flowEndpoint, fmtBytes, fmtCount, formatTs, reasonText, routerName,
	sourceStateView,
} from './trafficLogic.ts';
import type { FlowsView, TrafficApi } from './trafficTypes';
import { Fact, Loaded, Notice, SectionBox, ShownBadge, SourceList, usePolled } from './trafficUi';

export function FlowRows({ data }: { data: FlowsView }) {
  useLanguage();
  if (!data.rows.length) return null;
  return (
    <SectionBox title={tr("m_2e3a334aea8c", { p0: data.rows.length })}>
      <ul className="wifi-cards">
        {data.rows.map((f, i) => (
          <li key={i} className="wifi-card">
            <div className="wifi-card__head">
              <span className="wifi-card__title">{(f.proto ?? DASH).toUpperCase()} {flowEndpoint(f.src, f.srcPort)} → {flowEndpoint(f.dst, f.dstPort)}</span>
            </div>
            <Fact name="Wo">{routerName(f.routerId)}{f.clientRef ? ` · ${clientLabel(f.clientRef)}` : tr("m_4ca7eefdf087")}{f.vlanId !== null ? ` · VLAN ${f.vlanId}` : ''}</Fact>
            <Fact name="Daten / Pakete">{fmtBytes(f.bytes)} / {fmtCount(f.packets)}</Fact>
            <Fact name="Zeitraum">{formatTs(f.start)} – {formatTs(f.end)}</Fact>
          </li>
        ))}
      </ul>
      {data.complete === false && <div className="wifi-muted">{tr("m_4481130ac537")}</div>}
    </SectionBox>
  );
}

export function FlowsBody({ data }: { data: FlowsView }) {
  useLanguage();
  return (
    <>
      <Notice tone="info">
        <ShownBadge shown={sourceStateView(data.source.state)} /> {data.source.reason ? reasonText(data.source.reason) : ''}. {FLOWS_NOTE}
      </Notice>
      <FlowRows data={data} />
      <SectionBox title="Flow-Quellen"><SourceList sources={data.sources} /></SectionBox>
    </>
  );
}

export function TrafficFlows({ api, rev }: { api: TrafficApi; rev: number }) {
  useLanguage();
  const res = usePolled(() => api.flows(), rev);
  return <Loaded res={res}>{d => <FlowsBody data={d} />}</Loaded>;
}
