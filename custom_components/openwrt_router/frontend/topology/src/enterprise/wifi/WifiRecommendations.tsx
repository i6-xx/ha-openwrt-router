import { t as tr, translateMessage } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * WifiRecommendations — what an administrator might check: text,
 * reason (Begründung), evidence (Nachweis) and level (Stufe), plus load per
 * AP and the client distribution. The module never changes the WLAN, so
 * there is no apply or switch button here.
 */

import {
	DASH, OBSERVE_ONLY, bandLabel, fmtNum, fmtShare, loadView, reasonText, recommendationView, routerLabel,
} from './wifiLogic.ts';
import { NotReadyNotice, OffNotice } from './WifiOverview';
import type { Recommendations } from './wifiTypes';
import { Fact, Notice, SectionBox, ToneBadge, Unknown } from './wifiUi';

export function WifiRecommendations({ data }: { data: Recommendations }) {
  useLanguage();
  if (data.status === 'off') return <OffNotice />;
  const recs = data.recommendations.map(recommendationView);
  const dist = data.distribution;
  return (
    <div className="cfg-stack">
      {data.status === 'not_ready' && <NotReadyNotice reasons={data.reasons.map(reasonText)} />}
      <Notice tone="info">{OBSERVE_ONLY}</Notice>
      <SectionBox title={tr("m_aed2cfb131a8")}>
        {translateMessage(recs.length === 0 ? (
          <Unknown text={data.status === 'ready'
            ? tr("m_424719de7da9")
            : tr("m_f45642ce0be9", { p0: DASH })} />
        ) : (
          <ul className="wifi-cards">
            {translateMessage(recs.map((r, i) => (
              <li key={i} className="wifi-card">
                <div className="wifi-card__head">
                  <span className="wifi-card__title">{translateMessage(r.title)}</span>
                  <ToneBadge tone={r.levelTone}>{tr("m_05e9c1d0769f")}{r.level}</ToneBadge>
                  <ToneBadge tone="muted">{r.confidence}</ToneBadge>
                </div>
                <Fact name="Betrifft">{r.target}</Fact>
                <Fact name="Begründung">{r.reason}</Fact>
                <Fact name="Erwartete Wirkung">{r.effect}</Fact>
                <Fact name="Nachweis">
                  {r.evidence.length === 0
                    ? <Unknown text={tr("m_a220dbfc9d95", { p0: DASH })} />
                    : <span className="wifi-mono">{r.evidence.join(' · ')}</span>}
                </Fact>
                {r.risks.length > 0 && <Fact name="Risiken">{r.risks.join(' · ')}</Fact>}
                {r.requires.length > 0 && <Fact name="Würde helfen">{r.requires.join(' · ')}</Fact>}
              </li>
            )))}
          </ul>
        ))}
      </SectionBox>
      <SectionBox title={tr("m_209a76b50aff")}>
        {data.load.length === 0
          ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} />
          : (
            <ul className="wifi-rows">
              {data.load.map(a => {
                const v = loadView(a.status);
                return (
                  <li key={a.routerId} className="wifi-row">
                    <span className="wifi-row__title">{routerLabel(a.routerId)}</span>
                    {a.status === null || a.status === 'unknown'
                      ? <Unknown text={v.label} />
                      : <span className={`wifi-tone-${v.tone}`}>{v.label}</span>}
                  </li>
                );
              })}
            </ul>
          )}
      </SectionBox>
      <SectionBox title={tr("m_22670335e8ba")}>
        {dist === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : (
          <>
            <Fact name="Clients gesamt">{dist.total === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : fmtNum(dist.total)}</Fact>
            {dist.perBand.map(b => (
              <Fact key={b.band} name={bandLabel(b.band)}>{b.clients === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : fmtNum(b.clients)}</Fact>
            ))}
            <Fact name="Größter Anteil eines APs">{dist.largestShare === null ? <Unknown text={tr("m_f8164833e018", { p0: DASH })} /> : fmtShare(dist.largestShare)}</Fact>
          </>
        )}
      </SectionBox>
    </div>
  );
}
