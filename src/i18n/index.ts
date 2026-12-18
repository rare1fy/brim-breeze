import type { GuestAnimalId } from '../assets/animalModelsData';
import type { Track } from '../core/career';
import type { Facility } from '../core/shop';
import type { SkuId } from '../core/skus';
import type { DifficultyTier, LevelDef } from '../core/types';
import type { TableThemeId } from '../present/look/materials';
import type { VistaThemeId } from '../present/look/seasideVista';
import type { WeatherId } from '../present/look/weather';
import { EN_MESSAGES } from './en';
import {
  getBuildLocalePolicy,
  getLocale,
  initLocale,
  isEn,
  normalizeLocale,
  onLocaleChange,
  resolveInitialLocale,
  setLocale,
  syncDocumentLocale,
  toggleLocale,
  type LocaleStorageReader,
  type LocaleStorageWriter,
  type ResolveLocaleEnv,
} from './locale';
import { LOCALE_STORAGE_KEY, SUPPORTED_LOCALES, type Locale, type Messages, type PlatformLocalePolicy } from './types';
import { ZH_MESSAGES } from './zh';

export {
  getBuildLocalePolicy,
  getLocale,
  initLocale,
  isEn,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  onLocaleChange,
  resolveInitialLocale,
  setLocale,
  SUPPORTED_LOCALES,
  syncDocumentLocale,
  toggleLocale,
};
export type { Locale, LocaleStorageReader, LocaleStorageWriter, Messages, PlatformLocalePolicy, ResolveLocaleEnv };

const DICTIONARIES: Record<Locale, Messages> = {
  zh: ZH_MESSAGES,
  en: EN_MESSAGES,
};

export function getMessages(locale: Locale = getLocale()): Messages {
  return DICTIONARIES[locale] ?? EN_MESSAGES;
}

export function localizedSkuName(id: SkuId, locale?: Locale): string {
  return getMessages(locale).skus[id].name;
}

export function localizedSkuShort(id: SkuId, locale?: Locale): string {
  return getMessages(locale).skus[id].bookShort;
}

export function localizedSkuNote(id: SkuId, locale?: Locale): string {
  return getMessages(locale).skus[id].bookNote;
}

export function localizedGuest(id: GuestAnimalId, locale?: Locale) {
  return getMessages(locale).guests[id];
}

export function localizedChapter(chapterIndex0: number, locale?: Locale): string {
  const chs = getMessages(locale).chapters;
  return chs[Math.max(0, Math.min(chs.length - 1, chapterIndex0))] ?? chs[0];
}

export function localizedTrackTitle(index: number, locale?: Locale): string {
  const tracks = getMessages(locale).tracks;
  return tracks[index] ?? tracks[0];
}

export function localizedWeather(id: WeatherId, locale?: Locale) {
  return getMessages(locale).weather[id];
}

export function localizedVista(id: VistaThemeId, locale?: Locale) {
  return getMessages(locale).vistas[id];
}

export function localizedTable(id: TableThemeId, locale?: Locale): string {
  return getMessages(locale).tables[id];
}

export function localizedDifficulty(tier: DifficultyTier, locale?: Locale) {
  return getMessages(locale).difficulty[tier];
}

export function localizedCareerTrack(track: Track, locale?: Locale) {
  return getMessages(locale).careerTracks[track];
}

const WOOD_FACILITIES: ReadonlySet<Facility> = new Set(['stool', 'counter', 'shelf', 'pier']);
const BULB_FACILITIES: ReadonlySet<Facility> = new Set(['lights', 'lantern']);

export function localizedShopTier(tier1Based: number, locale?: Locale): string {
  const names = getMessages(locale).shop.tierNames;
  return names[Math.max(0, Math.min(names.length - 1, tier1Based - 1))] ?? names[0];
}

export function localizedFacility(id: Facility, locale?: Locale): { name: string; note: string; styles: readonly string[] } {
  const sh = getMessages(locale).shop;
  const base = sh.facilities[id];
  const styles = WOOD_FACILITIES.has(id)
    ? sh.styleWood
    : BULB_FACILITIES.has(id)
      ? sh.styleBulbs
      : sh.styleColors;
  return { name: base.name, note: base.note, styles };
}

export function localizedMastery(rank: number, locale?: Locale): { title: string; reward: string } {
  const sh = getMessages(locale).shop;
  const idx = Math.max(0, Math.min(sh.masteryTitles.length - 1, rank));
  return { title: sh.masteryTitles[idx], reward: sh.masteryRewards[idx] };
}

export function localizedBond(level: number, locale?: Locale): string {
  const names = getMessages(locale).shop.bondNames;
  return names[Math.max(0, Math.min(names.length - 1, level))];
}

/** Dynamically resolves a level's title for the active locale (supports live switching mid-round!). */
export function localizedLevelTitle(level: LevelDef, locale?: Locale): string {
  const m = getMessages(locale);
  if (level.visit) {
    return m.levelMeta.visitTitle(m.guests[level.visit.guest].name, level.visit.number);
  }
  if (level.tasting) {
    return m.levelMeta.tastingTitle(m.skus[level.tasting].name);
  }
  if (level.id === 999) {
    return m.levelMeta.dailyTitle;
  }
  const hc = m.handcraftedLevels[level.id];
  if (hc) return hc.title;
  const ch = level.chapter ?? Math.floor((level.id - 1) / 5) + 1;
  const pos = (level.id - 1) % 5;
  const chName = m.chapters[(ch - 1) % m.chapters.length];
  if (ch === 4) {
    return `${chName} · ${m.chapterFourNames[pos] ?? m.tierSuffixes[level.difficulty][0]}`;
  }
  const suffixes = m.tierSuffixes[level.difficulty];
  const suffix = level.id === 100 ? m.level100Suffix : suffixes[(ch + pos) % suffixes.length];
  return `${chName} · ${suffix}`;
}

export function localizedLevelSubtitle(level: LevelDef, locale?: Locale): string {
  const m = getMessages(locale);
  if (level.visit) {
    return m.guests[level.visit.guest].lines[level.visit.number - 1];
  }
  if (level.tasting) {
    const names = level.quotas.map(q => m.skus[q.sku].name);
    return names.join(' × ');
  }
  if (level.id === 999) {
    return m.levelMeta.dailySubtitle;
  }
  const hc = m.handcraftedLevels[level.id];
  if (hc) return hc.subtitle;
  const ch = level.chapter ?? Math.floor((level.id - 1) / 5) + 1;
  const totalTarget = level.quotas.reduce((s, q) => s + q.need, 0);
  const skuSet = new Set<SkuId>(level.quotas.map(q => q.sku));
  if (level.waves) for (const w of level.waves) for (const s of w.skus) skuSet.add(s);
  const skuCount = Math.max(skuSet.size, 2);
  return level.difficulty === 'super_hard'
    ? m.levelMeta.chapterBossSubtitle(ch, skuCount, totalTarget)
    : m.levelMeta.chapterSubtitle(ch, skuCount, totalTarget);
}

export function localizedLevelTip(level: LevelDef, locale?: Locale): string {
  const m = getMessages(locale);
  if (level.visit) return m.levelMeta.visitTip;
  if (level.tasting) return m.levelMeta.tastingTip;
  if (level.id === 999) return m.levelMeta.dailyTip;
  const hc = m.handcraftedLevels[level.id];
  if (hc) return hc.tip;
  const ch = level.chapter ?? Math.floor((level.id - 1) / 5) + 1;
  const tips = m.archetypeTips[level.archetype ?? 'order'];
  return tips[(level.id + ch) % tips.length];
}
