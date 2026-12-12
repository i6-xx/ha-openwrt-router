import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import de from '../../../locales/de.json' with { type: 'json' };
import en from '../../../locales/en.json' with { type: 'json' };
import {
  getLanguage, getLocale, getPreference, localized, plural, setHostLanguage,
  setLanguagePreference, subscribeLanguage, t, translateMessage,
} from './index.ts';
import { RISK_LABEL } from '../enterprise/config/configLogic.ts';
import { CONFIRMED_TEXT as TAB_TITLE } from '../switch/switchModel.ts';

afterEach(() => { setHostLanguage(undefined); setLanguagePreference('auto'); });
const keyFor = source => Object.keys(de).find(key => de[key] === source);

test('both catalogs cover the same messages and interpolation parameters', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
  for (const [key, text] of Object.entries(de)) {
    assert.equal(typeof en[key], 'string', key);
    const params = value => [...value.matchAll(/\{\w+\}/g)].map(m => m[0]).sort();
    assert.deepEqual(params(en[key]), params(text), key);
    assert.doesNotMatch(en[key], /ZX[QV]\d+[QV]XZ/, key);
  }
});

test('Auto follows regional HA languages and falls back to English', () => {
  setHostLanguage('de-CH');
  assert.equal(getLanguage(), 'de');
  assert.equal(getLocale(), 'de-DE');
  setHostLanguage('fr-FR');
  assert.equal(getLanguage(), 'en');
  assert.equal(getLocale(), 'en-US');
});

test('an explicit override survives host updates until Auto is selected', () => {
  setLanguagePreference('de');
  setHostLanguage('en-GB');
  assert.equal(getPreference(), 'de');
  assert.equal(t('settings.language'), 'Sprache');
  setLanguagePreference('auto');
  assert.equal(t('settings.language'), 'Language');
});

test('already imported label tables change without reimporting or remounting', () => {
  setLanguagePreference('de');
  assert.equal(RISK_LABEL.high, 'Hoch');
  const germanTitle = TAB_TITLE;
  setLanguagePreference('en');
  assert.equal(RISK_LABEL.high, 'High');
  assert.notEqual(TAB_TITLE, germanTitle, 'module-level scalar labels must update too');
  setLanguagePreference('de');
  assert.equal(RISK_LABEL.high, 'Hoch');
  assert.equal(TAB_TITLE, germanTitle);
});

test('interpolation preserves untrusted values as text and never executes them', () => {
  setLanguagePreference('en');
  const error = '<img src=x onerror=alert(1)> {another_parameter}';
  assert.equal(t('panel.load_failed', { error }), `Topology load failed: ${error}`);
  assert.equal(t('missing.translation'), 'missing.translation');
  assert.match(t('panel.load_failed'), /\{error\}/);
});

test('backend prose can be localized while arbitrary identifiers remain unchanged', () => {
  setLanguagePreference('en');
  assert.equal(translateMessage('Einstellungen'), 'Settings');
  assert.equal(translateMessage('router_123.host.example'), 'router_123.host.example');
  assert.equal(translateMessage(null), null);
  assert.equal(translateMessage(42), 42);
  const descriptor = { key: 'panel.load_failed', params: { error: 'HTTP 503' } };
  assert.equal(translateMessage('legacy message', descriptor), 'Topology load failed: HTTP 503');
});

test('language subscriptions can be disposed and unchanged HA updates do not notify', () => {
  setLanguagePreference('auto');
  setHostLanguage('en');
  let calls = 0;
  const unsubscribe = subscribeLanguage(() => calls++);
  setHostLanguage('en');
  assert.equal(calls, 0);
  setHostLanguage('de');
  assert.equal(calls, 1);
  unsubscribe();
  setHostLanguage('en');
  assert.equal(calls, 1);
});

test('nested tables localize display strings and preserve numeric protocol values', () => {
  const table = localized([{ label: 'Einstellungen', value: 7 }]);
  setLanguagePreference('en');
  assert.equal(table[0].label, 'Settings');
  assert.equal(table[0].value, 7);
  setLanguagePreference('de');
  assert.equal(table[0].label, 'Einstellungen');
});

test('number formatting and plural rules follow the selected language', () => {
  setLanguagePreference('de');
  assert.equal((1234.5).toLocaleString(getLocale()), '1.234,5');
  setLanguagePreference('en');
  assert.equal((1234.5).toLocaleString(getLocale()), '1,234.5');
  const one = keyFor('Kein VLAN');
  const many = keyFor('Keine VLANs erkannt');
  assert.equal(plural(1, one, many), t(one));
  assert.equal(plural(2, one, many), t(many));
});
