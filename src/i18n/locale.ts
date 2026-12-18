import {
  LOCALE_STORAGE_KEY,
  type Locale,
  type PlatformLocalePolicy,
} from './types';

export type LocaleStorageReader = (key: string) => string | null;
export type LocaleStorageWriter = (key: string, value: string) => boolean;

export interface ResolveLocaleEnv {
  policy?: PlatformLocalePolicy;
  search?: string;
  stored?: string | null;
  telegramLang?: string | null;
  navigatorLang?: string | null;
}

/** Normalizes any BCP-47 / platform language code into a supported Locale or null. */
export function normalizeLocale(raw?: string | null): Locale | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!s) return null;
  if (s === 'en' || s.startsWith('en-')) return 'en';
  if (s === 'zh' || s.startsWith('zh-')) return 'zh';
  return null;
}

export function getBuildLocalePolicy(): PlatformLocalePolicy {
  try {
    if (typeof __BRIM_LOCALE_POLICY__ === 'string') {
      const p = __BRIM_LOCALE_POLICY__;
      if (p === 'web-zh' || p === 'web-en' || p === 'telegram' || p === 'wechat') return p;
    }
  } catch {
    /* ignore in node/vitest where define may be absent */
  }
  try {
    if (typeof __BRIM_WX_BUILD__ === 'boolean' && __BRIM_WX_BUILD__) return 'wechat';
  } catch {
    /* ignore */
  }
  return 'web-zh';
}

function readUrlLang(search?: string): Locale | null {
  const qs =
    search !== undefined
      ? search
      : typeof location !== 'undefined' && typeof location.search === 'string'
        ? location.search
        : '';
  if (!qs) return null;
  try {
    const params = new URLSearchParams(qs);
    return normalizeLocale(params.get('lang'));
  } catch {
    return null;
  }
}

function readTelegramLang(): string | null {
  try {
    const tg = (globalThis as any).Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
    return typeof tg === 'string' ? tg : null;
  } catch {
    return null;
  }
}

function readNavigatorLang(): string | null {
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : (globalThis as any).navigator;
    return typeof nav?.language === 'string' ? nav.language : null;
  } catch {
    return null;
  }
}

function defaultReadStore(key: string): string | null {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const v = wx.getStorageSync(key);
      return v ? String(v) : null;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    /* ignore */
  }
  return null;
}

function defaultWriteStore(key: string, value: string): boolean {
  try {
    if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
      wx.setStorageSync(key, value);
      return true;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * Pure deterministic locale resolution matching platform release rules:
 *   1. URL `?lang=en` / `?lang=zh` (session override only, never persisted)
 *   2. Explicit saved preference under `brim_breeze_locale` (never auto-persisted)
 *   3. Build / platform default policy:
 *      - `web-en`: unconditionally `'en'` even on Chinese OS/browsers
 *      - `web-zh`: unconditionally `'zh'`
 *      - `wechat`: `'zh'`
 *      - `telegram`: Telegram user `language_code` -> `navigator.language` -> `'en'`
 */
export function resolveInitialLocale(env?: ResolveLocaleEnv): Locale {
  const fromUrl = readUrlLang(env?.search);
  if (fromUrl) return fromUrl;

  const storedRaw = env && 'stored' in env ? env.stored : defaultReadStore(LOCALE_STORAGE_KEY);
  const fromStore = normalizeLocale(storedRaw);
  if (fromStore) return fromStore;

  const policy = env?.policy ?? getBuildLocalePolicy();
  if (policy === 'web-en') return 'en';
  if (policy === 'web-zh' || policy === 'wechat') return 'zh';

  // policy === 'telegram'
  const tgLang = normalizeLocale(env && 'telegramLang' in env ? env.telegramLang : readTelegramLang());
  if (tgLang) return tgLang;
  const navLang = normalizeLocale(env && 'navigatorLang' in env ? env.navigatorLang : readNavigatorLang());
  if (navLang) return navLang;
  return 'en';
}

let activeLocale: Locale = resolveInitialLocale();
let storeReader: LocaleStorageReader = defaultReadStore;
let storeWriter: LocaleStorageWriter = defaultWriteStore;
const listeners = new Set<(locale: Locale) => void>();

export function getLocale(): Locale {
  return activeLocale;
}

export function isEn(): boolean {
  return activeLocale === 'en';
}

export function syncDocumentLocale(locale: Locale, title: string, loaderAria?: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    document.title = title;
    const loader = document.getElementById('sea-loader');
    if (loader && loaderAria && loader.hasAttribute('aria-label')) {
      loader.setAttribute('aria-label', loaderAria);
    }
  } catch {
    /* ignore */
  }
}

export function initLocale(reader?: LocaleStorageReader, writer?: LocaleStorageWriter): Locale {
  if (reader) storeReader = reader;
  if (writer) storeWriter = writer;
  // Re-resolve with platform store reader; do NOT persist the default!
  activeLocale = resolveInitialLocale({
    stored: storeReader(LOCALE_STORAGE_KEY),
  });
  return activeLocale;
}

export function setLocale(next: Locale, opts?: { persist?: boolean }): Locale {
  const persist = opts?.persist !== false;
  if (persist) {
    storeWriter(LOCALE_STORAGE_KEY, next);
  }
  if (activeLocale === next) return activeLocale;
  activeLocale = next;
  for (const fn of listeners) {
    try {
      fn(activeLocale);
    } catch {
      /* ignore listener errors */
    }
  }
  return activeLocale;
}

export function toggleLocale(): Locale {
  return setLocale(activeLocale === 'en' ? 'zh' : 'en', { persist: true });
}

export function onLocaleChange(fn: (locale: Locale) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
