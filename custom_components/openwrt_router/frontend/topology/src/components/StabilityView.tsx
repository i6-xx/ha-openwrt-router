import { localized, t as tr, translateMessage } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
/**
 * StabilityView — "Stabilität" sub-tab of the Diagnose view (B6).
 *
 * Client table (worst first, filters, sort, search, paging; cards on a
 * phone), client detail, historical AP comparison and the settings of the
 * client stability engine. Data from /api/openwrt_topology/intelligence/
 * clients* (engine memory, no router calls). Loads on open and on a change
 * of filter or window; the panel's 30 s refresh reloads at most every 60 s.
 *
 * 1.43: sort by AP, 7-day availability and trend; the last problem includes
 * failed authentication, association and DHCP; more AP figures; score
 * weights and class limits editable here (admin only).
 *
 * 1.43.1: German numbers everywhere (`num`), rates labelled per 100 h, APs
 * in rank order, a header row and a trend cell, filters folded on a phone.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { IntelApi, IntelQuery } from '../api';
import type {
	StabilityApView,
	StabilityRow,
	StabilitySettingsResponse,
	StabilityTable,
	StabilityWindow,
} from '../types';
import { errorMessage, formatTs } from '../utils/intel';
import {
	CLASS_LABEL,
	PART_LABEL,
	STATE_LABEL,
	activeFilterCount,
	bandLabel,
	kindText,
	num,
	pct,
	per100h,
	problemText,
	recommendationText,
	trendCell,
} from '../utils/stability';
import { ClientStabilityDetail, Score } from './ClientStabilityDetail';

type Section = 'clients' | 'aps' | 'settings';

const SORTS: Array<{ id: string; label: string }> = localized([
  { id: 'score', label: 'Score (schlechteste zuerst)' },
  { id: '-score', label: 'Score (beste zuerst)' },
  { id: 'availability', label: 'Verfügbarkeit 24 h (schlechteste zuerst)' },
  { id: '-availability', label: 'Verfügbarkeit 24 h (beste zuerst)' },
  { id: 'availability_7d', label: 'Verfügbarkeit 7 Tage (schlechteste zuerst)' },
  { id: 'trend', label: 'Trend (stärkster Abfall zuerst)' },
  { id: '-reconnects', label: 'Reconnects' },
  { id: '-last_problem', label: 'Letztes Problem' },
  { id: '-last_disconnect', label: 'Letzter Abbruch' },
  { id: 'coverage', label: 'Messabdeckung' },
  { id: 'router', label: 'Access Point (A–Z)' },
  { id: '-router', label: 'Access Point (Z–A)' },
  { id: 'name', label: 'Name' },
]);
const PAGE = 100;
const MIN_RELOAD_MS = 60_000;

interface Props {
  api: IntelApi;
  refreshKey: string;
  routers: Array<{ id: string; name: string }>;
  onOpenIncident: (id: string) => void;
}

/** Counter that moves on the panel refresh, but at most every 60 s. */
function useThrottledTick(refreshKey: string): number {
  const [tick, setTick] = useState(0);
  const last = useRef(Date.now());
  useEffect(() => {
    if (Date.now() - last.current < MIN_RELOAD_MS) return;
    last.current = Date.now();
    setTick(t => t + 1);
  }, [refreshKey]);
  return tick;
}

function useDebounced(value: string, ms: number): string {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return out;
}

/** Column titles of the client rows (desktop only; phones show cards). */
function HeadRow() {
  useLanguage();
  return (
    <div className="stab-row stab-row--head" aria-hidden="true">
      <span>{tr("m_dcd1d5223f73")}</span>
      <span>{tr("m_99e40d179a41")}</span>
      <span>{tr("m_630d1a734a83")}</span>
      <span>{tr("m_38e5a46cbc5a")}</span>
      <span>{tr("m_b5f416cd8ec6")}</span>
      <span>{tr("m_c9a77e6735da")}</span>
      <span>{tr("m_7392b6ad14af")}</span>
      <span>{tr("m_7cf320b051a2")}</span>
      <span>{tr("m_9e217716c4e0")}</span>
    </div>
  );
}

/** Trend arrow from `trend`/`trend_delta`, the fields the trend sort uses. */
function TrendCell({ row }: { row: StabilityRow }) {
  useLanguage();
  const t = trendCell(row.trend, row.trend_delta);
  return (
    <span className="stab-row__trend" title={translateMessage(t.text)}>
      <span className={`stab-trend stab-trend--${row.trend ?? 'none'}`} aria-hidden="true">{t.arrow}</span>
      <span className="stab-sr">{tr("m_58e2a56bf51f")}{translateMessage(t.text)}</span>
    </span>
  );
}

function Row({ row, onOpen }: { row: StabilityRow; onOpen: () => void }) {
  useLanguage();
  const problem = row.last_problem
    ? `${formatTs(row.last_problem.ts)} · ${problemText(row.last_problem)}`
    : row.last_disconnect ? formatTs(row.last_disconnect.ts) : tr("m_772ef9eb3a26");
  return (
    <button type="button" className="stab-row" onClick={onOpen}>
      <span className="stab-row__name">
        <span className="diag-table__name">{row.name ?? row.mac}</span>
        <span className="diag-mono diag-table__meta">{row.name ? row.mac : row.ip ?? ''}</span>
      </span>
      <span className="stab-row__where diag-table__meta">
        {row.router_name ?? '–'} · {bandLabel(row.band)}{row.ssid ? ` · ${row.ssid}` : ''}
      </span>
      <span className={`stab-state stab-state--${row.state}`}>{STATE_LABEL[row.state] ?? row.state}</span>
      <span className="stab-row__score">
        <Score score={row.score} />
        <span className="diag-table__meta">{CLASS_LABEL[row.class]}{row.sleepy || row.sleepy_auto ? tr("m_80b013efd84d") : ''}</span>
      </span>
      <span className="stab-row__num" title={tr("m_fc88cf7ff7fc")}>
        {pct(row.availability_24h)} / {pct(row.availability_7d)}
      </span>
      <span className="stab-row__num" title="Reconnects 24 h">
        {num(row.reconnects_24h)} <span className="diag-table__meta stab-row__unit">{tr("m_86c99703a8e6")}</span>
      </span>
      <span className="stab-row__num stab-row__problem diag-table__meta" title={tr("m_f2088a564c41", { p0: problem })}>
        {problem}
      </span>
      <span className="stab-row__num diag-table__meta" title="Messabdeckung 24 h">
        {pct(row.coverage)} <span className="stab-row__unit">{tr("m_43bf4ac31f53")}</span>
      </span>
      <TrendCell row={row} />
    </button>
  );
}

function ClientTable({
  api,
  tick,
  onOpen,
}: {
  api: IntelApi;
  tick: number;
  onOpen: (mac: string) => void;
}) {
  useLanguage();
  const [filters, setFilters] = useState<Record<string, string>>({ sort: 'score' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const active = activeFilterCount(filters);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 400);
  const [table, setTable] = useState<StabilityTable | null>(null);
  const [rows, setRows] = useState<StabilityRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const query: IntelQuery = { ...filters, q: q || undefined, limit: PAGE };

  useEffect(() => {
    let alive = true;
    api.clients(query).then(
      t => { if (alive) { setTable(t); setRows(t.clients); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
    // `query` is rebuilt from filters and q on every render
  }, [api, filters, q, tick]);

  const more = async () => {
    if (!table?.next_cursor) return;
    try {
      const page = await api.clients({ ...query, cursor: table.next_cursor });
      setTable(page);
      setRows(prev => [...prev, ...page.clients]);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const set = (key: string) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setFilters(prev => ({ ...prev, [key]: e.target.value }));

  return (
    <>
      <div className="diag-filters">
        <label>
          {tr("m_a4f2922e2d95")}<input value={search} onChange={e => setSearch(e.target.value)} placeholder={tr("m_7c44be3ada20")} spellCheck={false} maxLength={64} />
        </label>
        {/* Phone width: the six selects fold behind this toggle (CSS). */}
        <button type="button" className="diag-btn stab-filter-toggle" aria-expanded={filtersOpen}
          aria-controls="stab-filter-more" onClick={() => setFiltersOpen(o => !o)}>
          {tr("m_638e249f4a15")}{active > 0 ? ` · ${active} aktiv` : ''} {filtersOpen ? '▴' : '▾'}
        </button>
        <div id="stab-filter-more" className={`stab-filter-more${filtersOpen ? ' open' : ''}`}>
        <label>
          {tr("m_99e40d179a41")}<select value={filters.router ?? ''} onChange={set('router')}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {(table?.routers ?? []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label>
          {tr("m_0bd9cec57e50")}<select value={filters.band ?? ''} onChange={set('band')}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {['2.4g', '5g', '6g'].map(b => <option key={b} value={b}>{bandLabel(b)}</option>)}
          </select>
        </label>
        <label>
          {tr("m_eb49a3237520")}<select value={filters.ssid ?? ''} onChange={set('ssid')}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {(table?.ssids ?? []).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>
          {tr("m_eebeec9dcb97")}<select value={filters.class ?? ''} onChange={set('class')}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {Object.entries(CLASS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>
          {tr("m_630d1a734a83")}<select value={filters.state ?? ''} onChange={set('state')}>
            <option value="">{tr("m_3801a35c5182")}</option>
            {Object.entries(STATE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>
          {tr("m_59ff9eb120be")}<select value={filters.sort} onChange={set('sort')}>
            {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        </div>
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {table && !table.enabled && (
        <div className="settings-info">{tr("m_1231a35c558c")}</div>
      )}
      {table && (
        <div className="settings-info">
          {num(table.total)}{tr("m_fd3e636d96aa")}</div>
      )}
      {table && rows.length === 0 && !error && <div className="view-empty">{tr("m_c4c02bc6eb87")}</div>}
      <div className="stab-rows">
        {rows.length > 0 && <HeadRow />}
        {rows.map(r => <Row key={r.mac} row={r} onOpen={() => onOpen(r.mac)} />)}
      </div>
      {table?.next_cursor && (
        <button type="button" className="diag-btn diag-btn--wide" onClick={more}>{tr("m_f77bb35f973f")}</button>
      )}
    </>
  );
}

function ApComparison({ api, tick, nameOf }: { api: IntelApi; tick: number; nameOf: (id: string) => string }) {
  useLanguage();
  const [win, setWin] = useState<StabilityWindow>('7d');
  const [view, setView] = useState<StabilityApView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.clientAps(win).then(
      v => { if (alive) { setView(v); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
  }, [api, win, tick]);

  return (
    <>
      <div className="diag-filters">
        <label>
          {tr("m_ab0f2fd5b250")}<select value={win} onChange={e => setWin(e.target.value as StabilityWindow)}>
            <option value="24h">{tr("m_a3f80b1e2f33")}</option>
            <option value="7d">{tr("m_cc40c59738eb")}</option>
            <option value="30d">{tr("m_581fac5552a7")}</option>
          </select>
        </label>
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {view && view.aps.length === 0 && <div className="view-empty">{tr("m_56cb9a43b834")}</div>}
      {view && view.aps.length > 0 && (
        <div className="settings-card">
          <div className="settings-card__heading">{tr("m_ef1b90fba342")}</div>
          <div className="settings-info">
            {tr("m_4a7f2ee4788e")}</div>
          <div className="diag-table">
            {view.aps.map(a => (
              <div key={a.ap} className="diag-table__row stab-ap">
                <span className="diag-table__name">
                  {a.rank != null
                    ? <span title={`Rang ${a.rank}`}>{a.rank}. </span>
                    : <span title={tr("m_8714eb6e2bef")}>– </span>}
                  {a.name}
                </span>
                <span><Score score={a.stability} /></span>
                <span className="diag-table__meta">
                  {num(a.clients)}{tr("m_690008e1176a")}{num(a.client_hours)}{tr("m_eebad934c7b2")}{a.disconnects_per_100h != null ? ` · ${per100h(a.disconnects_per_100h, tr("m_f9314002cf7d"))}` : ''}
                  {a.reconnects_per_100h != null ? ` · ${per100h(a.reconnects_per_100h, tr("m_8432cd7f6aa9"))}` : ''}
                  {a.flaps_per_100h != null ? ` · ${per100h(a.flaps_per_100h, tr("m_50462633e2d5"))}` : ''}
                  {a.auth_fail_per_100h != null ? ` · ${per100h(a.auth_fail_per_100h, tr("m_bbd6571c0b67"))}` : ''}
                  {a.roams_in_per_100h != null ? tr("m_e620dea8a253", { p0: num(a.roams_in_per_100h, 1), p1: num(a.roams_out_per_100h, 1) }) : ''}
                  {a.rssi_mean != null ? ` · Ø ${num(a.rssi_mean)} dBm` : ''}
                  {a.weak_share != null ? tr("m_eeb528a238a9", { p0: pct(a.weak_share) }) : ''}
                  {a.infra_disconnects ? tr("m_a2793477b501", { p0: num(a.infra_disconnects) }) : ''}
                  {a.infra_clients ? ` (${num(a.infra_clients)} Clients)` : ''}
                </span>
                <span className="diag-table__meta">
                  {a.status === 'insufficient' ? tr("m_edff4f5cbed1") : a.low_basis ? tr("m_0a8dd3f3bcec") : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {view && view.recommendations.length > 0 && (
        <div className="settings-card">
          <div className="settings-card__heading">{tr("m_aed2cfb131a8")}</div>
          {view.recommendations.map(r => (
            <div key={`${r.subject}-${r.key}`} className="diag-rec">
              {nameOf(r.subject)}: {recommendationText(r, nameOf)} <span className="diag-table__meta">({kindText(r)})</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** Client-side check of weights and class limits (the server checks again). */
function scoreSettingsProblem(weights: Record<string, number>, classes: number[]): string | null {
  const values = Object.values(weights);
  if (values.some(v => !Number.isFinite(v) || v < 0 || v > 100)) return tr("m_dfcbb3608208");
  if (!values.some(v => v > 0)) return tr("m_bbd506681742");
  if (classes.some(v => !Number.isFinite(v) || v < 0 || v > 100)) return tr("m_552ff19a6f04");
  if (classes.some((v, i) => i > 0 && v >= classes[i - 1])) return tr("m_b3d63d9dad76");
  return null;
}

/** Weights of the score parts and the lower limits of the classes. */
function ScoreSettings({
  data,
  weights,
  classes,
  readOnly,
  onChange,
}: {
  data: StabilitySettingsResponse;
  weights: Record<string, number>;
  classes: number[];
  readOnly: boolean;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  useLanguage();
  const parts = data.limits.parts ?? Object.keys(weights);
  const names = (data.limits.classes ?? Object.keys(CLASS_LABEL)) as Array<keyof typeof CLASS_LABEL>;
  const parse = (value: string) => (value === '' ? Number.NaN : Number(value));
  return (
    <>
      <div className="settings-card__heading">{tr("m_2b2a3856500d")}</div>
      <div className="stab-score-grid">
        {parts.map(p => (
          <label key={p} className="diag-field">
            <span className="diag-field__label">{PART_LABEL[p] ?? p}</span>
            <input type="number" min={0} max={100} step={1} disabled={readOnly}
              value={Number.isFinite(weights[p]) ? weights[p] : ''}
              onChange={e => onChange({ weights: { ...weights, [p]: parse(e.target.value) } })} />
          </label>
        ))}
      </div>
      <div className="settings-card__heading">{tr("m_3c52d953eb32")}</div>
      <div className="stab-score-grid">
        {classes.map((v, i) => (
          <label key={names[i] ?? i} className="diag-field">
            <span className="diag-field__label">{CLASS_LABEL[names[i]] ?? `Klasse ${i + 1}`}</span>
            <input type="number" min={0} max={100} step={1} disabled={readOnly}
              value={Number.isFinite(v) ? v : ''}
              onChange={e => onChange({ classes: classes.map((c, k) => (k === i ? parse(e.target.value) : c)) })} />
          </label>
        ))}
      </div>
      <div className="settings-info">
        {tr("m_51591dd4ff01")}{CLASS_LABEL[names[classes.length]] ?? 'kritisch'}{tr("m_68f558b4e333")}</div>
    </>
  );
}

function Settings({
  data,
  onSave,
}: {
  data: StabilitySettingsResponse | null;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
}) {
  useLanguage();
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <div className="view-empty">{tr("m_967e9eb28020")}</div>;
  const s = { ...data.settings, ...draft };
  const st = data.status;
  const readOnly = !data.can_edit;
  const weights = (s.weights ?? {}) as Record<string, number>;
  const classes = (s.classes ?? []) as number[];
  const problem = scoreSettingsProblem(weights, classes);
  const save = async () => {
    setBusy(true);
    try {
      await onSave(draft);
      setDraft({});
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="settings-card diag-settings">
      <label className="diag-check">
        <input type="checkbox" checked={Boolean(s.enabled)} disabled={readOnly}
          onChange={e => setDraft(d => ({ ...d, enabled: e.target.checked }))} />
        {tr("m_653b25f5849d")}</label>
      <label className="diag-field">
        <span className="diag-field__label">{tr("m_e374658c4e3f")}</span>
        <input type="number" min={1} max={data.limits.retention_days_max} value={Number(s.retention_days)} disabled={readOnly}
          onChange={e => setDraft(d => ({ ...d, retention_days: Number(e.target.value) }))} />
        <span className="diag-field__def">1–{data.limits.retention_days_max}</span>
      </label>
      <label className="diag-field">
        <span className="diag-field__label">{tr("m_be162e5a3ef4")}</span>
        <input type="number" min={data.limits.store_mb_min} max={data.limits.store_mb_max} value={Number(s.max_store_mb)} disabled={readOnly}
          onChange={e => setDraft(d => ({ ...d, max_store_mb: Number(e.target.value) }))} />
        <span className="diag-field__def">{data.limits.store_mb_min}–{data.limits.store_mb_max}{tr("m_87887144b400")}</span>
      </label>
      <div className="diag-kv">
        <span>{tr("m_746e991342b7")}<b>{num(st.clients)}</b></span>
        {/* The size is known only after the first save, up to 5 min after a start. */}
        {st.store_bytes_last_save != null
          ? <span>{tr("m_d3818d78f269")}<b>{num(st.store_bytes_last_save / 1e6, 2)}{tr("m_f1af7a60c4d7")}</b>{tr("m_24db69445a9d")}{num(st.store_limit_bytes / 1e6)}{tr("m_f1af7a60c4d7")}</span>
          : <span>{tr("m_d3818d78f269")}<b>{tr("m_b3f8ab76e0b4")}</b>{tr("m_fae170afaaee")}{num(st.store_limit_bytes / 1e6)}{tr("m_b4ae5b4546e7")}</span>}
        <span>{tr("m_9334545f2c81")}<b>{num(st.trimmed_for_size)}</b></span>
        <span>{tr("m_d695d0fcc005")}<b>{num(data.settings.entity_macs.length)}</b> / {num(data.limits.entity_max)}{tr("m_ee9b417d22ca")}</span>
        <span>{tr("m_a5c802d1175d")}<b>{num(data.settings.sleepy_macs.length)}</b></span>
      </div>
      {st.store_load_failed && <div className="diag-error">{tr("m_e9460ec6e817")}</div>}
      <ScoreSettings data={data} weights={weights} classes={classes} readOnly={readOnly}
        onChange={patch => setDraft(d => ({ ...d, ...patch }))} />
      {problem && <div className="diag-error">{problem}</div>}
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {data.can_edit ? (
        <div className="diag-actions">
          <button type="button" className="diag-btn diag-btn--primary" disabled={busy || problem != null || Object.keys(draft).length === 0} onClick={save}>
            {tr("m_f6b2ff39f540")}</button>
          {data.defaults && (
            <button type="button" className="diag-btn" disabled={busy}
              onClick={() => setDraft(d => ({ ...d, weights: { ...data.defaults!.weights }, classes: [...data.defaults!.classes] }))}>
              {tr("m_5d494b58120a")}</button>
          )}
        </div>
      ) : (
        <div className="settings-info">{tr("m_c4aa28d73c97")}</div>
      )}
      <div className="settings-info">
        {tr("m_9e2c3d44a79d")}</div>
    </div>
  );
}

export function StabilityView({ api, refreshKey, routers, onOpenIncident }: Props) {
  useLanguage();
  const tick = useThrottledTick(refreshKey);
  const [section, setSection] = useState<Section>('clients');
  const [openMac, setOpenMac] = useState<string | null>(null);
  const [settings, setSettings] = useState<StabilitySettingsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.clientSettings().then(
      s => { if (alive) { setSettings(s); setError(null); } },
      e => { if (alive) setError(errorMessage(e)); },
    );
    return () => { alive = false; };
  }, [api, tick]);

  const names = new Map(routers.map(r => [r.id, r.name]));
  const nameOf = (id: string) => names.get(id) ?? id;

  const save = useCallback(async (patch: Record<string, unknown>) => {
    setSettings(await api.saveClientSettings(patch));
  }, [api]);

  const toggle = useCallback(async (list: 'entity_macs' | 'sleepy_macs', mac: string, on: boolean) => {
    const current = (await api.clientSettings()).settings[list];
    const next = on ? [...current.filter(m => m !== mac), mac] : current.filter(m => m !== mac);
    setSettings(await api.saveClientSettings({ [list]: next }));
  }, [api]);

  if (openMac) {
    return (
      <ClientStabilityDetail
        api={api}
        mac={openMac}
        tick={tick}
        nameOf={nameOf}
        canEdit={settings?.can_edit ?? false}
        onToggle={(list, on) => toggle(list, openMac, on)}
        onClose={() => setOpenMac(null)}
        onOpenIncident={onOpenIncident}
      />
    );
  }

  return (
    <>
      <div className="stab-sections" role="group" aria-label={tr("m_14d5fc54b22c")}>
        {([['clients', tr("m_65a7256542c3")], ['aps', 'AP-Vergleich'], ['settings', tr("m_f5750a5d7231")]] as const).map(([id, label]) => (
          <button key={id} type="button" className={`diag-btn${section === id ? ' diag-btn--primary' : ''}`}
            onClick={() => setSection(id)} aria-pressed={section === id}>
            {label}
          </button>
        ))}
      </div>
      {error && <div className="diag-error">{translateMessage(error)}</div>}
      {section === 'clients' && <ClientTable api={api} tick={tick} onOpen={setOpenMac} />}
      {section === 'aps' && <ApComparison api={api} tick={tick} nameOf={nameOf} />}
      {section === 'settings' && <Settings data={settings} onSave={save} />}
    </>
  );
}
