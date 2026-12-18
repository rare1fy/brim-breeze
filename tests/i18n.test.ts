import {
  getLocale,
  getMessages,
  initLocale,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  onLocaleChange,
  resolveInitialLocale,
  setLocale,
} from '../src/i18n/index';
import { EN_MESSAGES } from '../src/i18n/en';
import { ZH_MESSAGES } from '../src/i18n/zh';
import { SKU_LIST } from '../src/core/skus';
import { REGULARS, readGuestBook } from '../src/core/regulars';
import { LEVELS } from '../src/core/levels';
import { FACILITIES, readShop, type ShopProgress } from '../src/core/shop';
import { SeasideBusiness } from '../src/seasideBusiness';
import {
  localizedBond,
  localizedFacility,
  localizedLevelSubtitle,
  localizedLevelTip,
  localizedLevelTitle,
  localizedMastery,
  localizedShopTier,
} from '../src/i18n/index';

const CJK_RE = /[\u4e00-\u9fff]/;

function collectStrings(value: unknown, path = ''): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  if (typeof value === 'string') {
    out.push({ path, text: value });
  } else if (typeof value === 'function') {
    // Exercise every formatter with representative arguments
    const sampleArgs =
      path.includes('formatMonthDay') || path.includes('todayTag')
        ? [5, 14]
        : path.includes('chapterRange')
          ? [1, 4]
          : path.includes('Subtitle')
            ? [2, 5, 12]
            : path.includes('metricsLine2')
              ? [12, 5, 4, 4]
              : path.includes('metricsLine3')
                ? [3, 2, 1, 1, 2]
                : path.includes('visitTitle')
                  ? ['Maple', 2]
                  : path.includes('guestStarEarned')
                    ? ['Maple', 3, 5]
                    : path.includes('tastingProgress')
                      ? [4, 8]
                      : path.includes('focusStrip')
                        ? [5, 12, 'Best 2,400']
                        : path.includes('scoreAndMoves')
                          ? ['2,680', '8 moves · 3× max combo']
                          : path.includes('ribbonChapterClear') || path.includes('ribbonLevel')
                            ? [5, 'Breeze Overture']
                            : path.includes('subtitleLevel')
                              ? [5, 'Breeze Overture']
                              : path.includes('detailNextUnlock')
                                ? [6, 'Sunlit Scoop']
                                : path.includes('tastingTitle') ||
                                    path.includes('guestGiftTitle') ||
                                    path.includes('giftPlaced') ||
                                    path.includes('detailGuestGoal') ||
                                    path.includes('detailUnlocked') ||
                                    path.includes('detailDailyStamped') ||
                                    path.includes('scoreCredited') ||
                                    path.includes('totalScoreLabel') ||
                                    path.includes('levelBestLabel') ||
                                    path.includes('remainingPrefix') ||
                                    path.includes('offerRefillDetail') ||
                                    path.includes('closingLastBox') ||
                                    path.includes('tipSkuTitle') ||
                                    path.includes('hardDefaultSubtitle') ||
                                     path.includes('detailBest') ||
                                     path.includes('unlockKinds.') ||
                                     path.includes('btnGoBuild') ||
                                     path.includes('builtBanner') ||
                                     path.includes('slotAdded') ||
                                     path.includes('styleSwapped') ||
                                     path.includes('menuUpdated') ||
                                     path.includes('needPrereq') ||
                                     path.includes('prereqBanner') ||
                                     path.includes('suggestCanBuild')
                                   ? ['Sun Umbrella', 'Seafoam', 1]
                                   : path.includes('packCompact')
                                     ? [false, 3, 6]
                                     : path.includes('suggestNeedLevels')
                                       ? [2, 'Menu Board']
                                       : path.includes('suggestNeedShells')
                                         ? ['Sun Umbrella', 50]
                                         : path.includes('buyLabel')
                                           ? ['100']
                                           : path.includes('guestGreeting')
                                             ? ['Maple', 'Honey Pancakes']
                                             : path.includes('handoverHeadline')
                                               ? ['Maple', 'Maple Leaf Charm']
                                               : [3, 6, 12];
    const res = value(...sampleArgs);
    if (typeof res === 'string') out.push({ path: `${path}()`, text: res });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => out.push(...collectStrings(v, `${path}[${i}]`)));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.push(...collectStrings(v, path ? `${path}.${k}` : k));
    }
  }
  return out;
}

describe('i18n locale normalization & policy resolution', () => {
  afterEach(() => {
    setLocale('zh', { persist: false });
  });
  it('normalizes BCP-47 and platform language tags', () => {
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('en_GB')).toBe('en');
    expect(normalizeLocale('EN-au')).toBe('en');
    expect(normalizeLocale('zh')).toBe('zh');
    expect(normalizeLocale('zh-CN')).toBe('zh');
    expect(normalizeLocale('zh_TW')).toBe('zh');
    expect(normalizeLocale('zh-Hans')).toBe('zh');
    expect(normalizeLocale('ja-JP')).toBeNull();
    expect(normalizeLocale('')).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(normalizeLocale(undefined)).toBeNull();
  });

  it('enforces priority: URL ?lang > saved preference > build policy', () => {
    expect(
      resolveInitialLocale({
        policy: 'web-zh',
        stored: 'zh',
        search: '?lang=en-US',
        navigatorLang: 'zh-CN',
      }),
    ).toBe('en');

    expect(
      resolveInitialLocale({
        policy: 'web-en',
        stored: 'en',
        search: '?lang=zh-CN',
        navigatorLang: 'en-US',
      }),
    ).toBe('zh');

    expect(
      resolveInitialLocale({
        policy: 'web-zh',
        stored: 'en',
        search: '',
        navigatorLang: 'zh-CN',
      }),
    ).toBe('en');

    expect(
      resolveInitialLocale({
        policy: 'web-en',
        stored: 'zh',
        search: '',
        navigatorLang: 'en-US',
      }),
    ).toBe('zh');
  });

  it('forces web-en default to English even on Chinese OS/browsers and web-zh to Chinese', () => {
    expect(
      resolveInitialLocale({
        policy: 'web-en',
        stored: null,
        search: '',
        telegramLang: 'zh-hans',
        navigatorLang: 'zh-CN',
      }),
    ).toBe('en');

    expect(
      resolveInitialLocale({
        policy: 'web-zh',
        stored: null,
        search: '',
        telegramLang: 'en',
        navigatorLang: 'en-US',
      }),
    ).toBe('zh');

    expect(
      resolveInitialLocale({
        policy: 'wechat',
        stored: null,
        search: '',
        navigatorLang: 'en-US',
      }),
    ).toBe('zh');
  });

  it('supports Telegram language_code detection with graceful English fallback', () => {
    expect(
      resolveInitialLocale({
        policy: 'telegram',
        stored: null,
        search: '',
        telegramLang: 'zh-hans',
        navigatorLang: 'en-US',
      }),
    ).toBe('zh');

    expect(
      resolveInitialLocale({
        policy: 'telegram',
        stored: null,
        search: '',
        telegramLang: 'en',
        navigatorLang: 'zh-CN',
      }),
    ).toBe('en');

    expect(
      resolveInitialLocale({
        policy: 'telegram',
        stored: null,
        search: '',
        telegramLang: 'ru',
        navigatorLang: 'de-DE',
      }),
    ).toBe('en');
  });

  it('does not persist default locale during initLocale and persists only explicit user switches', () => {
    const store = new Map<string, string>();
    let writes = 0;
    const reader = (k: string) => store.get(k) ?? null;
    const writer = (k: string, v: string) => {
      writes++;
      store.set(k, v);
      return true;
    };

    initLocale(reader, writer);
    expect(writes).toBe(0);
    expect(store.has(LOCALE_STORAGE_KEY)).toBe(false);

    const seen: string[] = [];
    const off = onLocaleChange((loc) => seen.push(loc));
    setLocale('en', { persist: true });
    expect(writes).toBe(1);
    expect(store.get(LOCALE_STORAGE_KEY)).toBe('en');
    expect(getLocale()).toBe('en');
    expect(seen).toEqual(['en']);

    setLocale('zh', { persist: false });
    expect(writes).toBe(1);
    expect(store.get(LOCALE_STORAGE_KEY)).toBe('en');
    off();
  });
});

describe('i18n dictionary integrity & zero CJK leakage in EN', () => {
  it('has zero Chinese characters anywhere in EN_MESSAGES', () => {
    const entries = collectStrings(EN_MESSAGES);
    expect(entries.length).toBeGreaterThan(200);
    const leaks = entries.filter((e) => CJK_RE.test(e.text));
    expect(leaks).toEqual([]);
  });

  it('has non-empty translations for all SKUs, guests, and all 100 campaign levels in both locales', () => {
    for (const loc of ['zh', 'en'] as const) {
      const m = getMessages(loc);
      for (const sku of SKU_LIST) {
        expect(m.skus[sku.id].name.trim().length).toBeGreaterThan(0);
        expect(m.skus[sku.id].bookShort.trim().length).toBeGreaterThan(0);
        expect(m.skus[sku.id].bookNote.trim().length).toBeGreaterThan(0);
      }
      for (const g of REGULARS) {
        expect(m.guests[g].name.trim().length).toBeGreaterThan(0);
        expect(m.guests[g].gift.trim().length).toBeGreaterThan(0);
        expect(m.guests[g].lines.length).toBe(5);
      }
      for (const lv of LEVELS) {
        const t = localizedLevelTitle(lv, loc);
        const s = localizedLevelSubtitle(lv, loc);
        const tip = localizedLevelTip(lv, loc);
        expect(t.length).toBeGreaterThan(0);
        expect(s.length).toBeGreaterThan(0);
        expect(tip.length).toBeGreaterThan(0);
        if (loc === 'en') {
          expect(CJK_RE.test(t)).toBe(false);
          expect(CJK_RE.test(s)).toBe(false);
          expect(CJK_RE.test(tip)).toBe(false);
        }
      }
      for (const f of FACILITIES) {
        const lf = localizedFacility(f.id, loc);
        expect(lf.name.trim().length).toBeGreaterThan(0);
        expect(lf.note.trim().length).toBeGreaterThan(0);
        expect(lf.styles.length).toBe(f.styles.length);
        if (loc === 'en') {
          expect(CJK_RE.test(lf.name)).toBe(false);
          expect(CJK_RE.test(lf.note)).toBe(false);
          for (const st of lf.styles) expect(CJK_RE.test(st)).toBe(false);
        }
      }
      for (let t = 1; t <= 5; t++) {
        const tn = localizedShopTier(t, loc);
        expect(tn.trim().length).toBeGreaterThan(0);
        if (loc === 'en') expect(CJK_RE.test(tn)).toBe(false);
      }
      for (let r = 0; r <= 5; r++) {
        const mr = localizedMastery(r, loc);
        expect(mr.title.trim().length).toBeGreaterThan(0);
        expect(mr.reward.trim().length).toBeGreaterThan(0);
        const bn = localizedBond(r, loc);
        expect(bn.trim().length).toBeGreaterThan(0);
        if (loc === 'en') {
          expect(CJK_RE.test(mr.title)).toBe(false);
          expect(CJK_RE.test(mr.reward)).toBe(false);
          expect(CJK_RE.test(bn)).toBe(false);
        }
      }
    }
    expect(Object.keys(EN_MESSAGES).sort()).toEqual(Object.keys(ZH_MESSAGES).sort());
  });

  it('produces zero Chinese strings from SeasideBusiness when locale is English', () => {
    try {
      setLocale('en', { persist: false });
      const completed = new Set<number>();
      const stats: ShopProgress = {
        completed: [],
        levelStars: {},
        guestBook: readGuestBook(),
        skuServedCounts: Object.fromEntries(SKU_LIST.map((s) => [s.id, 0])) as Record<typeof SKU_LIST[number]['id'], number>,
      };
      const player = {
        ...stats,
        shop: readShop(undefined, stats, LEVELS, false),
        dailyLastDate: '',
      };
      const shop = new SeasideBusiness(player, completed);
      const texts: string[] = [
        shop.panel.suggestion,
        ...Object.values(shop.panel.bonds),
        shop.purchase(),
        shop.chooseSlot(1),
        shop.equip(),
        shop.greeting('red_panda'),
      ];
      shop.settle(LEVELS[0], 0, 3, '2026-12-16', 'red_panda');
      completed.add(1);
      shop.refresh();
      texts.push(shop.panel.incomeNote, shop.panel.suggestion);
      shop.browse('umbrella');
      expect(shop.purchase()).toBe('');
      shop.browse('umbrella');
      texts.push(shop.purchase());
      for (const txt of texts) {
        expect(txt.length).toBeGreaterThan(0);
        expect(CJK_RE.test(txt)).toBe(false);
      }
    } finally {
      setLocale('zh', { persist: false });
    }
  });
});
