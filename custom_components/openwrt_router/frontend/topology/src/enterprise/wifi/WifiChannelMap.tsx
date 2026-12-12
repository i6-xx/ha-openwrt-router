import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiChannelMap — occupied channels per band: the own radios on each
 * channel (width, clients, utilization) and the number of foreign networks.
 * No SSID or BSSID is ever shown; the backend sends no foreign count in
 * this release (no scan), so that column says why it is unknown. Below,
 * the channel conflicts with their status and evidence.
 */

import {
	CONFLICT_KIND_TEXT, CONFLICT_STATUS_TEXT, DASH, bandLabel, channelRows, fmtNum, radioLabel, reasonText, scrub,
} from './wifiLogic.ts';
import { NotReadyNotice, OffNotice } from './WifiOverview';
import type { ChannelMap, RadiosView } from './wifiTypes';
import { Fact, ScanNotes, SectionBox, ToneBadge, Unknown, Val } from './wifiUi';

export function WifiChannelMap({ map, radios }: { map: ChannelMap; radios: RadiosView | null }) {
  useLanguage();
  if (map.status === 'off') return <OffNotice />;
  const bands = channelRows(map, radios);
  return (
    <div className="cfg-stack">
      {map.status === 'not_ready' && <NotReadyNotice reasons={map.reasons.map(reasonText)} />}
      <ScanNotes />
      {bands.length === 0 && <Unknown text={tr("m_e858341afe71", { p0: DASH })} />}
      {bands.map(b => (
        <SectionBox key={b.band} title={b.label} hint={tr("m_3b0bfe9ba5cf")}>
          <ul className="wifi-cards">
            {b.channels.map(ch => (
              <li key={String(ch.channel)} className="wifi-card">
                <div className="wifi-card__head">
                  <span className="wifi-card__title">{ch.channel === null ? tr("m_f9b8f3415d05") : `Kanal ${fmtNum(ch.channel)}`}</span>
                  <ToneBadge tone={ch.own.length > 1 ? 'warn' : 'info'}>
                    {ch.own.length === 1 ? tr("m_0e597acabfbd") : tr("m_40599c9651d8", { p0: fmtNum(ch.own.length) })}
                  </ToneBadge>
                </div>
                <ul className="wifi-rows">
                  {ch.own.map(o => (
                    <li key={o.key} className="wifi-row">
                      <span className="wifi-row__title">{o.label}{o.backhaul ? tr("m_03bb9f456657") : ''}</span>
                      <span>{o.width}</span>
                      <span>{tr("m_dac5f8812996")}{o.clients}</span>
                      <span>{tr("m_41047771608c")}<Val v={o.util} /></span>
                    </li>
                  ))}
                </ul>
                <Fact name="Fremde Netze"><Unknown text={translateMessage(ch.foreign.text)} /></Fact>
              </li>
            ))}
          </ul>
        </SectionBox>
      ))}
      <SectionBox title={tr("m_306ebc53cc9b")} hint={tr("m_4f957d95afd1")}>
        {map.conflicts.length === 0
          ? <Unknown text={map.status === 'ready' && bands.length > 0 ? tr("m_7616d55d4c4b") : tr("m_f45642ce0be9", { p0: DASH })} />
          : (
            <ul className="wifi-cards">
              {map.conflicts.map((c, i) => (
                <li key={i} className="wifi-card">
                  <div className="wifi-card__head">
                    <span className="wifi-card__title">{c.kind ? CONFLICT_KIND_TEXT[c.kind] ?? scrub(c.kind) : tr("m_a55bfc47cdfe")}</span>
                    <ToneBadge tone="muted">{bandLabel(c.band)}</ToneBadge>
                    <ToneBadge tone={c.status === 'measured' ? 'warn' : 'info'}>
                      {c.status ? CONFLICT_STATUS_TEXT[c.status] ?? scrub(c.status) : tr("m_cc3e2fbf72f3", { p0: DASH })}
                    </ToneBadge>
                  </div>
                  <Fact name="Radios">{c.members.map(radioLabel).join(', ') || tr("m_37c213de4c32", { p0: DASH })}</Fact>
                  {c.evidence.length > 0 && (
                    <Fact name="Nachweis"><span className="wifi-mono">{c.evidence.map(scrub).join(' · ')}</span></Fact>
                  )}
                </li>
              ))}
            </ul>
          )}
      </SectionBox>
    </div>
  );
}
