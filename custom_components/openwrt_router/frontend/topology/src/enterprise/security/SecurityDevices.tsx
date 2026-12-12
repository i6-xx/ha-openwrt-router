import { t as tr } from "../../i18n/index.ts";
import { useLanguage } from "../../i18n/react.ts";
/**
 * SecurityDevices — trust level per device. Administrators can confirm a
 * device and give it a name; everyone else sees the server's pseudonyms
 * (`cli_…`, `ipa_…`, `hst_…`) unchanged and gets no write buttons.
 *
 * Trust states are the backend's: "Mehrere Indikatoren" is a hypothesis, not
 * a verdict. The Security Center only observes: there is no block action.
 */

import { useState } from 'react';
import {
	INDICATOR_LABEL,
	NAME_MAX,
	TRUST_HELP,
	TRUST_LABEL,
	TRUST_TONE,
	devicesObserved,
	formatRelativeTs,
	formatTs,
	isRealMac,
	label,
	sanitizeName,
	sortDevices,
} from './securityLogic.ts';
import type { Device, Overview, SecurityApi } from './securityTypes';
import { ErrorBox, Notice, SectionBox, ToneBadge, Unknown, useAction } from './securityUi';

type Edit = { id: string; mode: 'confirm' | 'name'; value: string } | null;

function deviceTitle(d: Device): string {
  if (d.name) return d.name;
  if (d.hostname) return d.hostname;
  return d.nameSet ? tr("m_c134ca697950") : tr("m_72fd207a76e8");
}

function CountsBar({ overview }: { overview: Overview }) {
  useLanguage();
  const c = overview.deviceCounts;
  const items: Array<[string, number | null]> = [
    ['known', c.known], ['new', c.new], ['unrecognized', c.unrecognized], ['suspicious', c.suspicious], ['quarantined', c.quarantined],
  ];
  return (
    <div className="sec-chips" aria-label={tr("m_7caa6fd0ce20")}>
      {items.map(([state, n]) => (
        <ToneBadge key={state} tone={n === null ? 'muted' : TRUST_TONE[state]}>
          {label(TRUST_LABEL, state)}: {n === null ? tr("m_a418e69e9fbe") : n}
        </ToneBadge>
      ))}
    </div>
  );
}

export function SecurityDevices({ api, overview, isAdmin, now, onChanged, onShowEvents }: {
  api: SecurityApi;
  overview: Overview;
  isAdmin: boolean;
  now: number;
  onChanged: () => void;
  onShowEvents: (client: string) => void;
}) {
  useLanguage();
  const [edit, setEdit] = useState<Edit>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const action = useAction();
  const devices = sortDevices(overview.devices);
  const observed = devicesObserved(overview.coverage);
  // Writing needs a real MAC, which the server only sends in the admin view,
  // and the core's module key (not ready: the server answers 409 not_ready).
  const canEdit = isAdmin && overview.adminView && overview.ready;

  const submit = async () => {
    if (!edit) return;
    const raw = edit.value.trim();
    const name = raw === '' ? null : sanitizeName(raw);
    if (raw !== '' && name === null) {
      setNameError(tr("m_755eb8aac576", { p0: NAME_MAX }));
      return;
    }
    setNameError(null);
    const ok = await action.run(async () => {
      if (edit.mode === 'confirm') await api.confirmDevice(edit.id, name ?? undefined);
      else await api.setDeviceName(edit.id, name);
    });
    if (ok) {
      setEdit(null);
      onChanged();
    }
  };

  return (
    <div className="cfg-stack">
      <SectionBox
        title={tr("m_fefd2b9b1c46")}
        hint={tr("m_25281c80a9e4")}
      >
        <CountsBar overview={overview} />
      </SectionBox>

      {!observed && (
        <Notice tone="warn">
          {tr("m_98829a0e9c2b")}</Notice>
      )}
      {!isAdmin && (
        <Notice tone="info">
          {tr("m_95562158fd51")}<span className="diag-mono">{tr("m_a21b97e6e07c")}</span>{tr("m_b7f90d7d975c")}</Notice>
      )}
      {isAdmin && !overview.adminView && (
        <Notice tone="warn">
          {tr("m_307070052590")}</Notice>
      )}
      {isAdmin && overview.adminView && !overview.ready && (
        <Notice tone="warn">
          {tr("m_cb287d16b368")}</Notice>
      )}

      {devices.length === 0 ? (
        <div className="cfg-empty">
          {observed ? tr("m_6bedf879064a") : tr("m_92370c650ab1")}
        </div>
      ) : (
        <ul className="sec-rows" aria-label={tr("m_91ba78726eec")}>
          {devices.map((d, idx) => {
            const key = d.mac ?? `idx-${idx}`;
            const editable = canEdit && isRealMac(d.mac);
            const mac = d.mac;
            const editing = edit !== null && mac !== null && edit.id === mac ? edit : null;
            const state = d.state;
            const filterable = mac !== null && (isRealMac(mac) || mac.startsWith('cli_'));
            return (
              <li key={key} className="sec-row sec-row--device">
                <div className="sec-row__main">
                  <ToneBadge tone={state ? (TRUST_TONE[state] ?? 'muted') : 'muted'}>
                    {state ? label(TRUST_LABEL, state) : tr("m_276ffa1fb4f9")}
                  </ToneBadge>
                  <span className="sec-row__title">{deviceTitle(d)}</span>
                </div>
                <div className="sec-row__meta">
                  <span className="diag-mono sec-ident">{d.mac ?? tr("m_7f24a3f9b3c4")}</span>
                  <span className="diag-mono sec-ident">{d.ip ?? tr("m_27d5b07534ea")}</span>
                  {d.hostname && d.name && <span className="diag-mono sec-ident">{d.hostname}</span>}
                  <span title={formatTs(d.lastSeen)}>{tr("m_0e692f6c60d3")}{d.lastSeen === null ? <Unknown /> : formatRelativeTs(d.lastSeen, now)}</span>
                  {d.privateMac && <ToneBadge tone="info">{tr("m_8f932ae41eea")}</ToneBadge>}
                  {!d.observed && <ToneBadge tone="muted">{tr("m_92bbf8685b07")}</ToneBadge>}
                </div>
                {state && TRUST_HELP[state] && <div className="cfg-hint">{TRUST_HELP[state]}</div>}
                {d.indicators.length > 0 && (
                  <div className="sec-chips" aria-label={tr("m_9b46cc176be2")}>
                    <span className="cfg-hint">{tr("m_a81341180054")}</span>
                    {d.indicators.map(k => <ToneBadge key={k} tone="warn">{label(INDICATOR_LABEL, k)}</ToneBadge>)}
                  </div>
                )}

                {editing ? (
                  <form
                    className="sec-edit"
                    onSubmit={e => { e.preventDefault(); void submit(); }}
                  >
                    <label className="sec-field">
                      <span>{editing.mode === 'confirm' ? tr("m_4164525e9cdd") : tr("m_5ebacb466357")}</span>
                      <input
                        type="text"
                        value={editing.value}
                        maxLength={NAME_MAX + 8}
                        autoComplete="off"
                        onChange={e => setEdit({ ...editing, value: e.target.value })}
                      />
                    </label>
                    <div className="sec-actions">
                      <button type="submit" className="diag-btn diag-btn--primary cfg-btn" disabled={action.busy}>
                        {editing.mode === 'confirm' ? tr("m_15b63b4de303") : tr("m_f6b2ff39f540")}
                      </button>
                      <button type="button" className="diag-btn cfg-btn" disabled={action.busy}
                        onClick={() => { setEdit(null); setNameError(null); action.clear(); }}>
                        {tr("m_f7ff1178af20")}</button>
                    </div>
                    {nameError && <div className="cfg-notice cfg-notice--error" role="alert">{nameError}</div>}
                    {action.error !== null && <ErrorBox error={action.error} />}
                  </form>
                ) : (
                  <div className="sec-actions">
                    {editable && !d.confirmed && state !== 'known' && (
                      <button type="button" className="diag-btn cfg-btn"
                        onClick={() => { setEdit({ id: mac!, mode: 'confirm', value: d.name ?? '' }); setNameError(null); action.clear(); }}>
                        {tr("m_daed8ddd0529")}</button>
                    )}
                    {editable && (
                      <button type="button" className="diag-btn cfg-btn"
                        onClick={() => { setEdit({ id: mac!, mode: 'name', value: d.name ?? '' }); setNameError(null); action.clear(); }}>
                        {tr("m_d06c807e3f5e")}</button>
                    )}
                    {filterable && (
                      <button type="button" className="diag-btn cfg-btn" onClick={() => onShowEvents(mac!)}>
                        {tr("m_d608ff74bfcc")}</button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
