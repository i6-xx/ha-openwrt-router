import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiIntelligenceView — Enterprise sub-tab "WiFi Intelligence".
 *
 * Sections: Übersicht, Radios, Kanalkarte, RF-Zeitverlauf, Roaming,
 * Empfehlungen. Each section loads its own route while it is shown, at most
 * every 60 s and only while the page is visible; "Aktualisieren" reloads at
 * once. Each section sits in its own error boundary, so one failing view
 * never takes the panel down. Off shows how to switch RF on; the module only
 * observes and recommends and has no switch or apply button.
 */

import { useState } from 'react';
import configCSS from '../config/config.css?inline';
import wifiCSS from './wifi.css?inline';
import { WifiChannelMap } from './WifiChannelMap';
import { NOT_A_SPECTRUM_ANALYZER, SECTIONS, TAB_TITLE, errorInfo, statusView, type SectionId } from './wifiLogic.ts';
import { OffNotice, WifiOverview } from './WifiOverview';
import { WifiRadios } from './WifiRadios';
import { WifiRecommendations } from './WifiRecommendations';
import { WifiRoaming } from './WifiRoaming';
import { WifiTimeline } from './WifiTimeline';
import type { WifiApi } from './wifiTypes';
import { Loaded, Notice, SectionBoundary, ToneBadge, usePolled } from './wifiUi';

function RadiosSection({ api, rev }: { api: WifiApi; rev: number }) {
  useLanguage();
  const res = usePolled(() => api.radios(), rev);
  return <Loaded res={res}>{v => <WifiRadios view={v} />}</Loaded>;
}

function ChannelsSection({ api, rev }: { api: WifiApi; rev: number }) {
  useLanguage();
  const map = usePolled(() => api.channelMap(), rev);
  const radios = usePolled(() => api.radios(), rev);
  return <Loaded res={map}>{m => <WifiChannelMap map={m} radios={radios.data} />}</Loaded>;
}

function RecommendationsSection({ api, rev }: { api: WifiApi; rev: number }) {
  useLanguage();
  const res = usePolled(() => api.recommendations(), rev);
  return <Loaded res={res}>{d => <WifiRecommendations data={d} />}</Loaded>;
}

export function WifiIntelligenceView({ api, isAdmin }: { api: WifiApi; isAdmin: () => boolean }) {
  useLanguage();
  const admin = isAdmin();
  const [rev, setRev] = useState(0);
  const [section, setSection] = useState<SectionId>('overview');
  const overview = usePolled(() => api.overview(), rev);
  const o = overview.data;
  const st = o ? statusView(o.status, o.reasons) : null;
  const off = o?.status === 'off';
  const forbidden = o === null && overview.error !== null && errorInfo(overview.error).kind === 'forbidden';
  const title = SECTIONS.find(s => s.id === section)?.title ?? '';

  const body = (() => {
    if (o === null) return <Loaded res={overview}>{() => null}</Loaded>;
    if (off) return <OffNotice />;
    switch (section) {
      case 'overview': return <WifiOverview overview={o} />;
      case 'radios': return <RadiosSection api={api} rev={rev} />;
      case 'channels': return <ChannelsSection api={api} rev={rev} />;
      case 'timeline': return <WifiTimeline api={api} rev={rev} />;
      case 'roaming': return <WifiRoaming api={api} admin={admin} rev={rev} />;
      case 'recommendations': return <RecommendationsSection api={api} rev={rev} />;
      default: return null;
    }
  })();

  return (
    <div className="cfg wifi">
      <style>{configCSS}</style>
      <style>{wifiCSS}</style>
      <div className="cfg-header">
        <span className="view-title">{TAB_TITLE}</span>
        {st && <ToneBadge tone={st.tone}>{st.label}</ToneBadge>}
        <button type="button" className="diag-btn cfg-btn cfg-header__refresh" disabled={overview.loading}
          onClick={() => setRev(r => r + 1)}>
          {tr("m_96bf0098166f")}</button>
      </div>
      <div className="cfg-hint">
        {tr("m_70e9b40960da")}{' '}
        {NOT_A_SPECTRUM_ANALYZER}{tr("m_fefa5a7bed41")}</div>
      {forbidden && <Notice tone="warn"><strong>{tr("m_eba79c307a8b")}</strong>{tr("m_5535d5603ca1")}</Notice>}
      {translateMessage(o !== null && !off && (
        <nav className="wifi-nav" aria-label={tr("m_3f8bf157f458")}>
          {translateMessage(SECTIONS.map(s => (
            <button key={s.id} type="button" className={`wifi-nav__btn${section === s.id ? ' active' : ''}`}
              aria-current={section === s.id ? 'page' : undefined} onClick={() => setSection(s.id)}>
              {translateMessage(s.title)}
            </button>
          )))}
        </nav>
      ))}
      {!forbidden && <SectionBoundary key={section} title={title}>{body}</SectionBoundary>}
    </div>
  );
}
