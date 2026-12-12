/** Panel translations. Catalogs are also read by the API's message annotator. */
import de from '../../../locales/de.json' with { type: 'json' };
import en from '../../../locales/en.json' with { type: 'json' };

export type Language = 'en' | 'de';
export type LanguagePreference = 'auto' | Language;
export type TranslationKey = keyof typeof de;
export type Parameters = Readonly<Record<string, unknown>>;
export interface MessageDescriptor { key: TranslationKey; params?: Parameters }
const STORAGE_KEY = 'openwrt-router.language';
const listeners = new Set<() => void>();
let preference: LanguagePreference = 'auto';
let hostLanguage: string | undefined;
// Existing pure-logic consumers have historically used German. Browsers use
// their own language until Home Assistant supplies its profile language.
const browserLanguage = typeof window === 'undefined' || typeof navigator === 'undefined' ? 'de' : navigator.language;
try {
  const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
  if (saved === 'auto' || saved === 'en' || saved === 'de') preference = saved;
} catch { /* Restricted storage must not prevent the panel from opening. */ }

export function getPreference(): LanguagePreference { return preference; }
export function getLanguage(): Language {
  return preference === 'auto'
    ? (/^de(?:-|$)/i.test(hostLanguage || browserLanguage || 'en') ? 'de' : 'en')
    : preference;
}
export function getLocale(): 'de-DE' | 'en-US' { return getLanguage() === 'de' ? 'de-DE' : 'en-US'; }
function notify() { for (const listener of listeners) listener(); }
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setLanguagePreference(value: LanguagePreference): void {
  if (!['auto', 'en', 'de'].includes(value)) return;
  preference = value;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, value); } catch { /* Session-only choice. */ }
  notify();
}
export function setHostLanguage(value: string | undefined): void {
  if (hostLanguage === value) return;
  const before = getLanguage();
  hostLanguage = value;
  if (before !== getLanguage()) notify();
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY) return;
    const value = event.newValue;
    preference = value === 'en' || value === 'de' ? value : 'auto';
    notify();
  });
}

export function t(key: TranslationKey, params: Parameters = {}, language: Language = getLanguage()): string {
  const catalog: Partial<Record<TranslationKey, string>> = language === 'de' ? de : en;
  const template = catalog[key] ?? en[key] ?? de[key] ?? key;
  return template.replace(/\{([A-Za-z_]\w*)\}/g, (token, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : token);
}

const exact = new Map<string, TranslationKey>();
const patterns: Array<{ regex: RegExp; key: TranslationKey; names: string[] }> = [];
function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
for (const catalog of [de, en]) {
  for (const [rawKey, source] of Object.entries(catalog)) {
    const key = rawKey as TranslationKey;
    if (!exact.has(source)) exact.set(source, key);
    const names = [...source.matchAll(/\{([A-Za-z_]\w*)\}/g)].map(m => m[1]);
    if (!names.length) continue;
    const pieces = source.split(/\{[A-Za-z_]\w*\}/g);
    // Don't infer translations for arbitrary user strings or unbounded blobs.
    if (pieces.join('').trim().length < 8) continue;
    patterns.push({ regex: new RegExp('^' + pieces.map(escapeRegex).join('([\\s\\S]*?)') + '$'), key, names });
  }
}

/** Only call for integration-owned prose, never for device/user names. */
export function translateMessage<T>(value: T, descriptor?: MessageDescriptor | null, language: Language = getLanguage()): T {
  if (typeof value !== 'string') return value;
  if (descriptor && descriptor.key in de) return t(descriptor.key, descriptor.params, language) as T;
  const key = exact.get(value);
  if (key) return t(key, {}, language) as T;
  if (value.length > 8192) return value;
  for (const pattern of patterns) {
    const match = pattern.regex.exec(value);
    if (!match) continue;
    const params = Object.fromEntries(pattern.names.map((name, i) => [name, match[i + 1]]));
    return t(pattern.key, params, language) as T;
  }
  return value;
}

/** Resolve module-level label tables on access so a language switch is live. */
const proxies = new WeakMap<object, object>();
export function localized<T extends object>(value: T): T {
  const cached = proxies.get(value);
  if (cached) return cached as T;
  const proxy = new Proxy(value, {
    get(target, key, receiver) {
      const result = Reflect.get(target, key, receiver);
      if (typeof result === 'string') return translateMessage(result);
      if (getLanguage() !== 'de' && result && typeof result === 'object' && !Object.isFrozen(result)) return localized(result);
      return result;
    },
  });
  proxies.set(value, proxy);
  return proxy;
}

export function plural(count: number, singular: TranslationKey, multiple: TranslationKey, params: Parameters = {}): string {
  const key = new Intl.PluralRules(getLocale()).select(count) === 'one' ? singular : multiple;
  return t(key, { ...params, count });
}
