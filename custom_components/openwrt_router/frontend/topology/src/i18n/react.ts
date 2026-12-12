import { useSyncExternalStore } from 'react';
import { getLanguage, getPreference, subscribeLanguage } from './index.ts';

/** Subscribe every view, including memoized nodes, without remounting it. */
export function useLanguage() {
  return useSyncExternalStore(subscribeLanguage, () => `${getPreference()}:${getLanguage()}`, () => 'auto:en');
}
