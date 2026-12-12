import { localized, t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
import { GroupBy } from '../TopologyView';
import { FilterType } from '../types';
import { countLabel } from '../utils/format';
import { IconFitView, IconSearch, IconTraffic, IconVlan } from './Icons';

// Simple heatmap icon (signal waves)
function IconHeatmap({ size = 15 }: { size?: number }) {
  useLanguage();
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="10" r="2" />
      <path d="M5 8a4 4 0 0 1 6 0" />
      <path d="M3 6a7 7 0 0 1 10 0" />
    </svg>
  );
}

interface Props {
  filter: FilterType;
  searchQuery: string;
  totalNodes: number;
  onlineNodes: number;
  totalClients: number;
  warningCount: number;
  pingMs: number | null | undefined;
  trafficMode: boolean;
  heatmapMode: boolean;
  ghostMode: boolean;
  vlanMode: boolean;
  healthMode: boolean;
  groupBy: GroupBy;
  topologyControls?: boolean;
  onFilterChange: (f: FilterType) => void;
  onSearchChange: (q: string) => void;
  onFitView: () => void;
  onToggleTraffic: () => void;
  onToggleHeatmap: () => void;
  onToggleGhost: () => void;
  onToggleVlan: () => void;
  onToggleHealth: () => void;
  onGroupByChange: (g: GroupBy) => void;
  /** A router card was moved: offer "Anordnung zurücksetzen". */
  layoutMoved?: boolean;
  onResetLayout?: () => void;
  /** Animations switched off by the owner (prefers-reduced-motion always wins). */
  motionOff?: boolean;
  onToggleMotion?: () => void;
}

// Motion icon (a dot with speed lines); struck through while motion is off
function IconMotion({ size = 15, off }: { size?: number; off?: boolean }) {
  useLanguage();
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="10.5" cy="8" r="2.5" />
      <path d="M1.5 5.5h4M1 8h4.5M1.5 10.5h4" />
      {off && <path d="M2 14L14 2" />}
    </svg>
  );
}

const FILTERS: { key: FilterType; label: string }[] = localized([
  { key: 'all',      label: 'Alle' },
  { key: 'aps',      label: 'APs' },
  { key: 'clients',  label: 'Clients' },
  { key: 'warnings', label: 'Warnungen' },
]);

export function StatusBar({
  filter,
  searchQuery,
  totalNodes,
  onlineNodes,
  totalClients,
  warningCount,
  pingMs,
  trafficMode,
  heatmapMode,
  ghostMode,
  vlanMode,
  healthMode,
  groupBy,
  topologyControls = true,
  onFilterChange,
  onSearchChange,
  onFitView,
  onToggleTraffic,
  onToggleHeatmap,
  onToggleGhost,
  onToggleVlan,
  onToggleHealth,
  onGroupByChange,
  layoutMoved = false,
  onResetLayout,
  motionOff = false,
  onToggleMotion,
}: Props) {
  useLanguage();
  const allOnline = onlineNodes === totalNodes;
  const healthClass = warningCount === 0 ? 'health-ok' : warningCount <= 2 ? 'health-warn' : 'health-crit';
  const healthLabel = warningCount === 0 ? 'OK' : countLabel(warningCount, tr("m_a1c5ae7bcb34"), tr("m_e9f99fdf5a56"));

  return (
    <div className="status-bar">
      {/* ── Health banner ─────────────────────────────────────── */}
      <div className={`status-bar__health ${healthClass}`}>
        <span className="status-bar__health-dot" />
        <span>{healthLabel}</span>
      </div>

      <span className="status-bar__divider" />

      {/* ── Stats ──────────────────────────────────────────────── */}
      <div className="status-bar__stats">
        <span className="status-bar__stat">
          {tr("m_d5b5f1e5ce8f")}<strong className={allOnline ? '' : 'warn'}>{onlineNodes}/{totalNodes}</strong>
        </span>
        <span className="status-bar__stat">
          {tr("m_4b35589f957d")}<strong>{totalClients}</strong>
        </span>
        {pingMs != null && pingMs > 0 && (
          <span className="status-bar__stat status-bar__stat--ping">
            {tr("m_34d1a5b8611c")}<strong>{pingMs}{tr("m_5cdf9f307e32")}</strong>
          </span>
        )}
      </div>

      {topologyControls && (
        <>
          <span className="status-bar__divider" />

          {/* ── Filters ──────────────────────────────────────────── */}
          <div className="status-bar__filters">
            {FILTERS.map(f => (
              <button
                key={f.key}
                className={`filter-btn ${filter === f.key ? 'active' : ''}`}
                aria-pressed={filter === f.key}
                onClick={() => onFilterChange(f.key)}
              >
                {f.label}
                {f.key === 'warnings' && warningCount > 0 && (
                  <span className="filter-btn__badge">{warningCount}</span>
                )}
              </button>
            ))}
          </div>

          <span className="status-bar__gap" />

          {/* ── Search ───────────────────────────────────────────── */}
          <div className="status-bar__search">
            <IconSearch size={13} />
            <input
              type="text"
              placeholder={tr("m_b33c9718840a")}
              value={searchQuery}
              onChange={e => onSearchChange(e.target.value)}
            />
          </div>

          {/* ── Health mode toggle ───────────────────────────────── */}
          <button
            className={`status-bar__action${healthMode ? ' active' : ''}`}
            aria-pressed={healthMode}
            aria-label="Health-Modus"
            onClick={onToggleHealth}
            title={healthMode ? tr("m_e4f39915e6e2") : tr("m_aeb106434e2a")}
          >
            <span style={{ fontSize: 13, lineHeight: 1 }}>♥</span>
          </button>

          {/* ── Heatmap toggle ───────────────────────────────────── */}
          <button
            className={`status-bar__action${heatmapMode ? ' active' : ''}`}
            aria-pressed={heatmapMode}
            aria-label="WLAN-Heatmap"
            onClick={onToggleHeatmap}
            title={heatmapMode ? tr("m_7c7b02a0d9f4") : tr("m_6c770d2cf3d3")}
          >
            <IconHeatmap size={15} />
          </button>

          {/* ── Ghost toggle ─────────────────────────────────────── */}
          <button
            className={`status-bar__action${ghostMode ? ' active' : ''}`}
            aria-pressed={ghostMode}
            aria-label={tr("m_cd45e1bc7a06")}
            onClick={onToggleGhost}
            title={ghostMode ? tr("m_c9d4b6d7486e") : tr("m_296483bb9f97")}
          >
            <span style={{ fontSize: 13, lineHeight: 1 }}>👻</span>
          </button>

          {/* ── VLAN toggle ──────────────────────────────────────── */}
          <button
            className={`status-bar__action${vlanMode ? ' active' : ''}`}
            aria-pressed={vlanMode}
            aria-label="VLAN-Overlay"
            onClick={onToggleVlan}
            title={vlanMode ? tr("m_4b40d88a527a") : tr("m_0e1523771a9f")}
          >
            <IconVlan size={15} />
          </button>

          {/* ── Traffic toggle ───────────────────────────────────── */}
          <button
            className={`status-bar__action${trafficMode ? ' active' : ''}`}
            aria-pressed={trafficMode}
            aria-label="Traffic-Overlay"
            onClick={onToggleTraffic}
            title={trafficMode ? tr("m_8106696e4f79") : tr("m_9b6ef83d516c")}
          >
            <IconTraffic size={15} />
          </button>

          {/* ── Grouping selector ────────────────────────────────── */}
          <select
            className={`status-bar__select${groupBy !== 'none' ? ' active' : ''}`}
            value={groupBy}
            onChange={e => onGroupByChange(e.target.value as GroupBy)}
            title={tr("m_c6ed90f0fbc7")}
          >
            <option value="none">{tr("m_0a294912b091")}</option>
            <option value="type">{tr("m_b7e0bd1982b8")}</option>
            <option value="vlan">{tr("m_b606168b9808")}</option>
            <option value="status">{tr("m_b82ec62f4ee0")}</option>
          </select>

          {/* ── Motion on/off (router LEDs, cable trails …) ───────── */}
          {onToggleMotion && (
            <button
              className={`status-bar__action${motionOff ? ' active' : ''}`}
              onClick={onToggleMotion}
              aria-pressed={motionOff}
              title={motionOff ? tr("m_7d4dc78be5ac") : tr("m_b270c5ac5483")}
              aria-label={motionOff ? tr("m_7d4dc78be5ac") : tr("m_b270c5ac5483")}
            >
              <IconMotion size={15} off={motionOff} />
            </button>
          )}

          {/* ── Reset moved router cards ─────────────────────────── */}
          {layoutMoved && onResetLayout && (
            <button
              className="status-bar__action status-bar__reset"
              onClick={onResetLayout}
              title={tr("m_befb61116e62")}
            >
              {tr("m_3e326fa8328b")}</button>
          )}

          {/* ── Fit-view button ──────────────────────────────────── */}
          <button
            className="status-bar__action"
            onClick={onFitView}
            title={tr("m_584818116a49")}
            aria-label={tr("m_584818116a49")}
          >
            <IconFitView size={15} />
          </button>
        </>
      )}
    </div>
  );
}
