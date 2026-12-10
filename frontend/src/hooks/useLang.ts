import { useCallback } from 'react';
import type { Language } from '@shared/constants';
import { translate, translateError, type StringKey } from '../i18n/strings';

export function useT(lang: Language) {
  const t = useCallback((key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const te = useCallback((code?: string, fallback?: string) => translateError(lang, code, fallback), [lang]);
  return { t, te };
}
