import { localized, t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * TrafficSettings — "Einstellungen" (administrators only; the section is not
 * offered to anyone else, and the routes answer 403 to them anyway).
 *
 * Read only: which routers have Traffic Analytics on and their history
 * profile (router options of the options flow). Editable, over
 * POST /settings: the external collector (on/off and its non-admin user,
 * chosen from GET /collector/users, which names users only by display name
 * and a per-run reference) and the clients that get client sensors (at most
 * 20, chosen from /clients, pseudonyms only).
 *
 * Only changed keys are sent. The form keeps its draft apart from what the
 * server stored: "Gespeichert" appears only after the route answered 200,
 * and the shown values are then the server's answer. A refused save says
 * why and keeps the draft.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
	buildSettingsUpdate, clientLabel, routerName, settingsDraft, settingsErrorText, toggleClientSensor, userLabel,
} from './trafficLogic.ts';
import type { ClientList, CollectorUsers, SettingsDraft, SettingsView, TrafficApi } from './trafficTypes';
import { ErrorBox, Fact, Notice, SectionBox, Unknown } from './trafficUi';

interface Loaded {
  view: SettingsView | null;
  users: CollectorUsers | null;
  clients: ClientList | null;
  error: unknown;
  usersError: unknown;
  clientsError: unknown;
}

const PROFILE_TEXT: Record<string, string> = localized({
  compact: 'compact (Standard)',
  standard: 'standard',
});

function useSettingsData(api: TrafficApi, rev: number): Loaded & { reload: () => void; setView: (v: SettingsView) => void; setUsers: (u: CollectorUsers) => void } {
  const [state, setState] = useState<Loaded>({ view: null, users: null, clients: null, error: null, usersError: null, clientsError: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const settle = <T,>(p: Promise<T>) => p.then(v => ({ ok: true as const, v }), (e: unknown) => ({ ok: false as const, e }));
    void Promise.all([settle(api.settings()), settle(api.collectorUsers()), settle(api.clients())]).then(([s, u, c]) => {
      if (cancelled) return;
      setState(prev => ({
        view: s.ok ? s.v : prev.view,
        users: u.ok ? u.v : prev.users,
        clients: c.ok ? c.v : prev.clients,
        error: s.ok ? null : s.e,
        usersError: u.ok ? null : u.e,
        clientsError: c.ok ? null : c.e,
      }));
    });
    return () => { cancelled = true; };
  }, [api, rev, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  const setView = useCallback((v: SettingsView) => setState(prev => ({ ...prev, view: v, error: null })), []);
  const setUsers = useCallback((u: CollectorUsers) => setState(prev => ({ ...prev, users: u, usersError: null })), []);
  return { ...state, reload, setView, setUsers };
}

export function SettingsForm({ view, users, clients, usersError, clientsError, onSave, onReload }: {
  view: SettingsView;
  users: CollectorUsers | null;
  clients: ClientList | null;
  usersError?: unknown;
  clientsError?: unknown;
  /** Resolves with the stored settings, rejects with the route's error. */
  onSave: (update: ReturnType<typeof buildSettingsUpdate>['update']) => Promise<void>;
  onReload?: () => void;
}) {
  useLanguage();
  const [draft, setDraft] = useState<SettingsDraft>(() => settingsDraft(view, users));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const built = buildSettingsUpdate(view, users, draft);
  const dirty = Object.keys(built.update).length > 0;

  // A fresh server state replaces the draft unless the admin is editing.
  useEffect(() => {
    if (!dirty) setDraft(settingsDraft(view, users));
  }, [view, users]);

  const patch = (next: SettingsDraft) => { setDraft(next); setSaved(false); setFailure(null); };

  const save = async () => {
    if (built.error) { setFailure(built.error); return; }
    if (!dirty || busy) return;
    setBusy(true);
    setFailure(null);
    setSaved(false);
    try {
      await onSave(built.update);
      if (alive.current) setSaved(true);
    } catch (err) {
      if (alive.current) setFailure(settingsErrorText(err));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const max = view.clientSensorsMax;
  const listed = clients?.clients ?? [];
  const listedRefs = new Set(listed.map(c => c.clientRef));
  const missing = draft.clientSensors.filter(r => !listedRefs.has(r));
  const full = draft.clientSensors.length >= max;
  const locked = busy || !view.writable;

  return (
    <form className="trf-form" onSubmit={e => { e.preventDefault(); void save(); }}>
      {!view.writable && (
        <Notice tone="info">
          {tr("m_125ebf7c3ed4")}</Notice>
      )}

      <SectionBox title={tr("m_1f4242a8855e")}>
        <label className="trf-check">
          <input type="checkbox" checked={draft.collectorEnabled} disabled={locked}
            onChange={e => patch({ ...draft, collectorEnabled: e.target.checked })} />
          <span>
            {tr("m_d3b3cf1cda57")}</span>
        </label>
        <label className="trf-field">
          <span>{tr("m_3156ed07dc00")}</span>
          <select value={draft.userRef} disabled={locked || users === null}
            onChange={e => patch({ ...draft, userRef: e.target.value })}>
            <option value="">{view.collector.userConfigured ? tr("m_0d8f1b39333c") : tr("m_3d1bfc1982b6")}</option>
            {(users?.users ?? []).map(u => <option key={u.userRef} value={u.userRef}>{userLabel(u)}</option>)}
          </select>
        </label>
        {usersError !== null && usersError !== undefined && <ErrorBox error={usersError} onRetry={onReload} />}
        {users !== null && users.users.length === 0 && (
          <Notice tone="warn">
            {tr("m_607f065e36f4")}</Notice>
        )}
        {users !== null && users.userConfigured && !users.selectedListed && (
          <Notice tone="warn">{tr("m_127cd341a501")}</Notice>
        )}
        <Fact name="Schema">{view.collector.schema ?? <Unknown text="—" />}</Fact>
        <Fact name="Pfad">{view.collector.path ?? <Unknown text="—" />}</Fact>
        <div className="cfg-hint">{tr("m_b2c7725dc3a7")}</div>
      </SectionBox>

      <SectionBox title={`Client-Sensoren (${draft.clientSensors.length} von ${max})`}>
        <div className="cfg-hint">
          {tr("m_18c47be7ac2d")}</div>
        {clientsError !== null && clientsError !== undefined && <ErrorBox error={clientsError} onRetry={onReload} />}
        {clients !== null && listed.length === 0 && missing.length === 0 && (
          <Unknown text="— noch kein Client erfasst (WLAN-Stationszähler der Access Points)" />
        )}
        <ul className="trf-checks">
          {listed.map(c => {
            const on = draft.clientSensors.includes(c.clientRef);
            return (
              <li key={c.clientRef}>
                <label className="trf-check">
                  <input type="checkbox" checked={on} disabled={locked || (!on && full)}
                    onChange={e => patch(toggleClientSensor(draft, c.clientRef, e.target.checked, max))} />
                  <span>{clientLabel(c.clientRef)} · {routerName(c.routerId)}</span>
                </label>
              </li>
            );
          })}
          {missing.map(ref => (
            <li key={ref}>
              <label className="trf-check">
                <input type="checkbox" checked disabled={locked}
                  onChange={e => patch(toggleClientSensor(draft, ref, e.target.checked, max))} />
                <span>{clientLabel(ref)} <span className="wifi-muted">{tr("m_65124d6786eb")}</span></span>
              </label>
            </li>
          ))}
        </ul>
        {full && <div className="wifi-muted">{tr("m_8b269f162e4d")}{max}{tr("m_3ff0f8141663")}</div>}
        {clients?.truncated && <div className="wifi-muted">{tr("m_fc05a74ec930")}{listed.length}{tr("m_e8ebd4f10712")}</div>}
      </SectionBox>

      {failure && <div className="cfg-notice cfg-notice--error" role="alert">{failure}</div>}
      {saved && !dirty && <Notice tone="ok">{tr("m_7f0867944b56")}</Notice>}
      <div className="trf-actions">
        <button type="submit" className="diag-btn diag-btn--primary cfg-btn" disabled={!dirty || locked}>
          {busy ? 'Speichert…' : tr("m_f6b2ff39f540")}
        </button>
        <button type="button" className="diag-btn cfg-btn" disabled={!dirty || busy}
          onClick={() => { setDraft(settingsDraft(view, users)); setFailure(null); }}>
          {tr("m_1ba0463c46e6")}</button>
      </div>
    </form>
  );
}

export function RouterSettingsFacts({ view }: { view: SettingsView }) {
  useLanguage();
  return (
    <SectionBox title={tr("m_065d8e6c0bf7")}>
      <Fact name="Eingeschaltet">{view.routersEnabled === null ? <Unknown text="—" /> : `${view.routersEnabled} von ${view.routers.length} Routern`}</Fact>
      <ul className="wifi-rows">
        {view.routers.map(r => (
          <li key={r.routerId} className="wifi-row">
            <span className="wifi-row__title">{routerName(r.routerId)}</span>
            <span>{r.enabled === null ? <Unknown text="—" /> : r.enabled ? 'an' : 'aus'}</span>
            <span className="wifi-muted">{tr("m_98a301eb5cab")}{r.historyProfile ? PROFILE_TEXT[r.historyProfile] ?? r.historyProfile : '—'}</span>
          </li>
        ))}
      </ul>
      <div className="cfg-hint">
        {tr("m_128aa84fb62f")}</div>
    </SectionBox>
  );
}

export function TrafficSettings({ api, rev }: { api: TrafficApi; rev: number }) {
  useLanguage();
  const data = useSettingsData(api, rev);
  const { view, users, clients } = data;
  if (view === null) {
    if (data.error !== null) return <ErrorBox error={data.error} onRetry={data.reload} />;
    return <div className="cfg-skeleton" aria-busy="true" aria-label={tr("m_9dd9e4204ba3")}><div className="cfg-skeleton__row" /><div className="cfg-skeleton__row" /></div>;
  }
  const onSave = async (update: Parameters<TrafficApi['updateSettings']>[0]) => {
    const stored = await api.updateSettings(update); // throws: nothing counts as saved
    data.setView(stored);
    try {
      data.setUsers(await api.collectorUsers());
    } catch {
      data.reload();
    }
  };
  return (
    <div className="cfg-stack">
      {data.error !== null && <ErrorBox error={data.error} onRetry={data.reload} />}
      <RouterSettingsFacts view={view} />
      <SettingsForm view={view} users={users} clients={clients} usersError={data.usersError}
        clientsError={data.clientsError} onSave={onSave} onReload={data.reload} />
    </div>
  );
}
