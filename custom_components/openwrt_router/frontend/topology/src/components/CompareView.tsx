import { useMemo, useState } from 'react';
import { getLocale, t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
import { TopologyData, TopologySnapshot } from '../types';
import { liveSnapshot as buildLiveSnapshot, diffSnapshots } from '../utils/compare';

interface Props {
  data: TopologyData;
}

function formatTs(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })
    + ' ' + d.toLocaleDateString(getLocale(), { day: '2-digit', month: '2-digit' });
}

function formatAgo(ts: number): string {
  const secs = Math.floor(Date.now() / 1000) - ts;
  if (secs < 60) return `vor ${secs}s`;
  if (secs < 3600) return `vor ${Math.floor(secs / 60)}m`;
  return `vor ${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`;
}

export function CompareView({ data }: Props) {
  useLanguage();
  const snapshots = data.gateway.topologySnapshots ?? [];

  const [idxA, setIdxA] = useState<number>(0);
  const [idxB, setIdxB] = useState<number | 'live'>('live');

  // Live state in the same form as the stored snapshots: the gateway's WLAN clients.
  const liveSnapshot: TopologySnapshot = useMemo(
    () => buildLiveSnapshot(data, Math.floor(Date.now() / 1000)),
    [data, getLocale()],
  );

  const snapshotA = snapshots[idxA];
  const snapshotB = idxB === 'live' ? liveSnapshot : snapshots[idxB];

  const diffs = useMemo(() => {
    if (!snapshotA || !snapshotB) return [];
    return diffSnapshots(snapshotA, snapshotB);
  }, [snapshotA, snapshotB, getLocale()]);

  if (snapshots.length === 0) {
    return (
      <div className="compare-view compare-view--empty">
        <div className="compare-view__empty-icon">📷</div>
        <div className="compare-view__empty-title">{tr("m_bbce38d91b4f")}</div>
        <div className="compare-view__empty-hint">
          {tr("m_113a0b424258")}<br />
          {tr("m_e5306b0a91d5")}</div>
      </div>
    );
  }

  return (
    <div className="compare-view">
      <div className="compare-view__header">
        <h2 className="compare-view__title">{tr("m_36830ab7d511")}</h2>
        <p className="compare-view__sub">{tr("m_f46c9d205d28")}</p>
      </div>

      {/* Selector Row */}
      <div className="compare-view__selectors">
        <div className="compare-selector">
          <div className="compare-selector__label">{tr("m_13a84b2aace6")}</div>
          <select
            className="compare-selector__select"
            value={idxA}
            onChange={e => setIdxA(Number(e.target.value))}
          >
            {snapshots.map((s, i) => (
              <option key={s.ts} value={i}>
                {formatTs(s.ts)} ({formatAgo(s.ts)})
              </option>
            ))}
          </select>
          {snapshotA && (
            <div className="compare-selector__meta">
              {snapshotA.client_count}{tr("m_e8910d0498f2")}{snapshotA.wan_connected ? '✓' : '✗'}
            </div>
          )}
        </div>

        <div className="compare-selector__arrow">→</div>

        <div className="compare-selector">
          <div className="compare-selector__label">{tr("m_b6ea8361a0c8")}</div>
          <select
            className="compare-selector__select"
            value={idxB === 'live' ? 'live' : idxB}
            onChange={e => setIdxB(e.target.value === 'live' ? 'live' : Number(e.target.value))}
          >
            <option value="live">{tr("m_6f4dcbc7bf46")}</option>
            {snapshots.map((s, i) => (
              <option key={s.ts} value={i}>
                {formatTs(s.ts)} ({formatAgo(s.ts)})
              </option>
            ))}
          </select>
          <div className="compare-selector__meta">
            {snapshotB.client_count}{tr("m_e8910d0498f2")}{snapshotB.wan_connected ? '✓' : '✗'}
          </div>
        </div>
      </div>

      {/* Diff Result */}
      <div className="compare-diff">
        <div className="compare-diff__title">
          {tr("m_05e53fa5f49c")}{diffs.length})
        </div>

        {diffs.length === 0 ? (
          <div className="compare-diff__none">
            <span className="compare-diff__none-icon">✓</span>
            {tr("m_c26e50ddeb7c")}</div>
        ) : (
          <div className="compare-diff__list">
            {diffs.map(d => (
              <div key={d.id} className={`compare-diff__item compare-diff__item--${d.change}`}>
                <span className="compare-diff__badge">
                  {d.change === 'added' ? '+' : d.change === 'removed' ? '−' : '~'}
                </span>
                <span className="compare-diff__label">{d.label}</span>
                {d.detail && <span className="compare-diff__detail">{d.detail}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Snapshot Timeline */}
      <div className="compare-timeline">
        <div className="compare-timeline__title">{tr("m_6579a1b7759b")}{snapshots.length}/20)</div>
        <div className="compare-timeline__list">
          {[...snapshots].reverse().map((s, i) => {
            const origIdx = snapshots.length - 1 - i;
            const isA = origIdx === idxA;
            const isB = idxB !== 'live' && origIdx === idxB;
            return (
              <div
                key={s.ts}
                className={`compare-timeline__item${isA ? ' is-a' : ''}${isB ? ' is-b' : ''}`}
              >
                <span className="compare-timeline__ts">{formatTs(s.ts)}</span>
                <span className="compare-timeline__clients">{s.client_count}{tr("m_ee9b417d22ca")}</span>
                <span className={`compare-timeline__wan${s.wan_connected ? ' up' : ' down'}`}>
                  {tr("m_65e9f485656c")}{s.wan_connected ? '●' : '○'}
                </span>
                <div className="compare-timeline__actions">
                  <button
                    className={`compare-timeline__btn${isA ? ' active' : ''}`}
                    onClick={() => setIdxA(origIdx)}
                    title={tr("m_50583750fc9d")}
                  >{tr("m_559aead08264")}</button>
                  <button
                    className={`compare-timeline__btn${isB ? ' active' : ''}`}
                    onClick={() => setIdxB(origIdx)}
                    title={tr("m_033bde663e6a")}
                  >{tr("m_df7e70e50215")}</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
