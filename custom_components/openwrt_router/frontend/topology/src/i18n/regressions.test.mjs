import { afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const here = dirname(fileURLToPath(import.meta.url));
let M;
before(async () => {
  const outfile = join(here, '../../node_modules/.cache/i18n-regressions/bundle.mjs');
  mkdirSync(dirname(outfile), { recursive: true });
  await build({
    stdin: {
      contents: [
        "export * from './index.ts';",
        "export { adaptSnapshot } from '../api.ts';",
        "export { ClientLabel, ClientFilterContext } from '../enterprise/timemachine/tmUi.tsx';",
        "export { OBSERVE_TEXT, RELEASED_TEXT, SECURITY_UNKNOWN_TEXT } from '../enterprise/selfhealing/shLogic.ts';",
        "export { INSECURE_TRANSPORT_TEXT, OPTION_HINT } from '../enterprise/config/configLogic.ts';",
        "export { PLAINTEXT_WARNING } from '../enterprise/config/ConfigApprovalDialog.tsx';",
        "export { OFF_HINT as TRAFFIC_OFF_HINT } from '../enterprise/traffic/trafficLogic.ts';",
        "export { OFF_HINT as WIFI_OFF_HINT, SCAN_WARNING } from '../enterprise/wifi/wifiLogic.ts';",
      ].join('\n'),
      resolveDir: here, loader: 'ts',
    },
    bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile,
    external: ['react', 'react-dom'], loader: { '.css': 'text' }, logLevel: 'silent',
  });
  M = await import(pathToFileURL(outfile).href);
});
afterEach(() => { M.setHostLanguage(undefined); M.setLanguagePreference('auto'); });

test('compound messages follow HA language and explicit overrides in both directions', () => {
  const messages = ['OBSERVE_TEXT', 'RELEASED_TEXT', 'SECURITY_UNKNOWN_TEXT', 'INSECURE_TRANSPORT_TEXT',
    'OPTION_HINT', 'PLAINTEXT_WARNING', 'TRAFFIC_OFF_HINT', 'WIFI_OFF_HINT', 'SCAN_WARNING'];
  M.setLanguagePreference('de');
  const german = Object.fromEntries(messages.map(key => [key, M[key]]));
  M.setLanguagePreference('auto');
  M.setHostLanguage('en-GB');
  const english = Object.fromEntries(messages.map(key => [key, M[key]]));
  for (const key of messages) assert.notEqual(english[key], german[key], key);
  M.setHostLanguage('de-CH');
  for (const key of messages) assert.equal(M[key], german[key], key);
  M.setLanguagePreference('en');
  for (const key of messages) assert.equal(M[key], english[key], key);
  M.setLanguagePreference('de');
  for (const key of messages) assert.equal(M[key], german[key], key);
});

test('snapshot OUI fallback preserves manufacturer and generated client names in both languages', () => {
  const vendors = [['00:04:4b:00:00:01', 'Intel'], ['b8:27:eb:00:00:02', 'Raspberry Pi']];
  const snapshot = {
    generated_at: 1, clients: [], edges: [],
    nodes: [
      { id: 'router', type: 'router', label: 'Router', attributes: {} },
      ...vendors.map(([mac]) => ({ id: mac, type: 'client', label: mac, attributes: { mac } })),
    ],
  };
  for (const language of ['en', 'de']) {
    M.setLanguagePreference(language);
    const { clients } = M.adaptSnapshot(snapshot);
    for (const [mac, vendor] of vendors) {
      const client = clients.find(c => c.mac === mac);
      assert.equal(client.manufacturer, vendor);
      assert.ok(client.name.startsWith(`${vendor} `), client.name);
    }
  }
});

test('Time Machine keeps user names verbatim in plain and filterable labels', () => {
  for (const language of ['en', 'de']) {
    M.setLanguagePreference(language);
    for (const name of ['Einstellungen', 'Intel', 'Raspberry Pi', '<b>custom</b>']) {
      const label = React.createElement(M.ClientLabel, { client: 'tmc_' + 'a'.repeat(16), name });
      for (const filter of [null, () => {}]) {
        const html = renderToStaticMarkup(React.createElement(M.ClientFilterContext.Provider, { value: filter }, label));
        const escaped = name.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
        assert.ok(html.includes(`>Client ${escaped}</`), html);
      }
    }
  }
});
