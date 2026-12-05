/**
 * Zero-Dependency 8-Locale Internationalization Engine (P6.1)
 *
 * Priority order on boot:
 *   1. `?lang=<code>` query parameter
 *   2. `localStorage['portfolio_locale_v1']`
 *   3. `'en'` default
 *
 * Syncs `<html lang>` and `<html dir>` (structured for future RTL locales)
 * and notifies subscribers reactively so DOM HUDs and 3D labels update live.
 */

import { LOCALE_MESSAGES, SUPPORTED_LOCALES } from '../data/locales/index.js';

export { SUPPORTED_LOCALES, LOCALE_MESSAGES };

const STORAGE_KEY = 'portfolio_locale_v1';
const SUPPORTED_BY_LOWER = new Map(
  SUPPORTED_LOCALES.map((entry) => [entry.code.toLowerCase(), entry])
);

const LOCALE_ALIASES = Object.freeze({
  zh: 'zh-Hans',
  'zh-cn': 'zh-Hans',
  'zh-sg': 'zh-Hans',
  'zh-hans': 'zh-Hans',
  pt: 'pt-BR',
  'pt-br': 'pt-BR',
  'pt-pt': 'pt-BR',
  ja: 'ja',
  'ja-jp': 'ja',
  ko: 'ko',
  'ko-kr': 'ko',
  de: 'de',
  'de-de': 'de',
  es: 'es',
  'es-es': 'es',
  'es-mx': 'es',
  fr: 'fr',
  'fr-fr': 'fr',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
});

export function normalizeLocale(rawCode) {
  if (!rawCode) return 'en';
  const cleaned = String(rawCode).trim().toLowerCase().replace(/_/g, '-');
  if (SUPPORTED_BY_LOWER.has(cleaned)) {
    return SUPPORTED_BY_LOWER.get(cleaned).code;
  }
  if (LOCALE_ALIASES[cleaned]) {
    return LOCALE_ALIASES[cleaned];
  }
  const base = cleaned.split('-')[0];
  if (LOCALE_ALIASES[base]) return LOCALE_ALIASES[base];
  if (SUPPORTED_BY_LOWER.has(base)) return SUPPORTED_BY_LOWER.get(base).code;
  return 'en';
}

export function getLocaleMeta(code) {
  const norm = normalizeLocale(code);
  return SUPPORTED_BY_LOWER.get(norm.toLowerCase()) || SUPPORTED_LOCALES[0];
}

function resolveInitialLocale() {
  try {
    if (typeof window !== 'undefined' && window.location) {
      const qs = new URLSearchParams(window.location.search || '');
      const urlLang = qs.get('lang');
      if (urlLang) return normalizeLocale(urlLang);
    }
  } catch {
    // ignore non-browser env
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeLocale(saved);
    }
  } catch {
    // ignore storage restriction
  }
  return 'en';
}

class I18nService {
  constructor() {
    this._locale = resolveInitialLocale();
    this._listeners = new Set();
    this._applyDocumentAttrs();
  }

  getLocale() {
    return this._locale;
  }

  getMeta() {
    return getLocaleMeta(this._locale);
  }

  _applyDocumentAttrs() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const meta = this.getMeta();
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir || 'ltr';
  }

  setLocale(nextCode, { persist = true, syncUrl = true } = {}) {
    const normalized = normalizeLocale(nextCode);
    const changed = normalized !== this._locale;
    this._locale = normalized;
    this._applyDocumentAttrs();

    if (persist) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, normalized);
        }
      } catch {
        // ignore storage errors
      }
    }

    if (syncUrl && typeof window !== 'undefined' && window.history?.replaceState) {
      try {
        const url = new URL(window.location.href);
        if (normalized === 'en') {
          url.searchParams.delete('lang');
        } else {
          url.searchParams.set('lang', normalized);
        }
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      } catch {
        // ignore URL sync errors
      }
    }

    if (changed) {
      for (const listener of this._listeners) {
        try {
          listener(this._locale, this.getMeta());
        } catch {
          // keep subscribers isolated
        }
      }
    }
    return this._locale;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  t(key, params = null, fallback = '') {
    const dict = LOCALE_MESSAGES[this._locale] || LOCALE_MESSAGES.en;
    let template =
      Object.prototype.hasOwnProperty.call(dict, key)
        ? dict[key]
        : Object.prototype.hasOwnProperty.call(LOCALE_MESSAGES.en, key)
          ? LOCALE_MESSAGES.en[key]
          : fallback || key;

    if (params && typeof params === 'object') {
      template = String(template).replace(/\{(\w+)\}/g, (_, k) =>
        Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : `{${k}}`
      );
    }
    return template;
  }
}

export const i18n = new I18nService();
export const t = (key, params, fallback) => i18n.t(key, params, fallback);
export const getLocale = () => i18n.getLocale();
export const setLocale = (code, opts) => i18n.setLocale(code, opts);
export const subscribeLocale = (fn) => i18n.subscribe(fn);
