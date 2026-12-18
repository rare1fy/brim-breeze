// 《满盘啦！》 Meta and modal screens over the live beach and bar scenes.
// Zero 2D scene backgrounds (rendered directly over live Three.js 3D Beach / Bar scenes!).

import {
  getLocale,
  getMessages,
  isEn,
  localizedCareerTrack,
  localizedChapter,
  localizedDifficulty,
  localizedFacility,
  localizedGuest,
  localizedLevelTitle,
  localizedSkuNote,
  localizedSkuShort,
  localizedTable,
  localizedTrackTitle,
  localizedVista,
  localizedWeather,
} from '../../i18n/index';
import type { GuestAnimalId } from '../../assets/animalModelsData';
import { REGULARS, STAMPS_PER_GIFT, nextVisit, visitMenu, type GuestBook } from '../../core/regulars';
import type { GuestIcons } from '../models/guestIcons';
import { milestones, type Career } from '../../core/career';
import { collectionReward, isUnlocked, TABLE_LEVELS, TRACKS, VISTA_LEVELS, type JukeboxTab, type MusicState } from '../../core/collection';
import type { JournalBook } from '../../core/roundJournal';
import { IAA_RULES } from '../../core/roundRewards';
import { starChest } from '../../core/lobbyRewards';
import { drawShop, drawShell } from './shopScreens';
import type { ShopPanel } from '../../core/shop';
import { dailyMilestones, dailyProgress, daysInMonth } from './dailyCalendar';
import { CHAPTER_THEMES, getStarTargets, packsDone, packTarget, TOTAL_LEVELS } from '../../core/levels';
import { CLASSIC_MENU, NEW_MENU, SKU_LIST, type NewDish, type SkuId } from '../../core/skus';
import type { DifficultyTier, GameSnapshot, LevelDef } from '../../core/types';
import type { SafeArea } from '../../platform/index';
import { IS_DEV_BUILD } from '../../platform/dev';
import type { TableThemeId } from '../look/materials';
import type { VistaThemeId } from '../look/seasideVista';
import type { WeatherId } from '../look/weather';
import {
  drawArcedRoundedText,
  drawHorizontalWaveCard,
  drawRoundedText,
  fitAspectRect,
  roundRectPath,
  SKU_NB3_SPRITE,
  type BrimSpriteId,
  type BrimSpriteKit,
} from './spriteKit';
import { drawRichText } from './richText';
import { drawSplashTitle } from './splashTitle';
import {
  easeOutBack,
  easeOutQuart,
  jellyWave,
  type UiMotionController,
} from './uiMotion';

export type UiScreenId =
  | 'splash'
  | 'lobby'
  | 'gameplay'
  | 'ad'
  | 'levels'
  | 'book'
  | 'daily'
  | 'leaderboard'
  | 'jukebox'
  | 'pause'
  | 'victory'
  | 'rescue';

export type BookTab = 'skus' | 'specials' | 'guests' | 'mechanics';

export interface HitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  payload?: any;
}

export interface MetaRenderState {
  progress: {
    shop: ShopPanel;
    rounds: JournalBook;
    stamina: number;
    retryId?: number;
    career: Career;
    careerOpen: boolean;
    bestScores: Record<number, number>;
    restartArmed: boolean;
    replayArmed: boolean;
    storageFailed: boolean;
    date: string;
  };
  screen: UiScreenId;
  returnScreen: 'lobby' | 'gameplay';
  clock: number;
  splashProgress: number; // 0..1
  level: LevelDef;
  snap: Readonly<GameSnapshot>;
  allLevels: readonly LevelDef[];
  completedIds: Set<number>;
  levelStars: Record<number, number>;
  totalStars: number;
  totalScore: number;
  lastLevelScore: number;
  scoreAdded: number;
  dailyBonus: number;
  pendingToolSets: number;
  victoryOffer: boolean;
  streak: number;
  dailyCheckedDays: number[];
  dailyPlayedToday: boolean;
  supplyClaimedToday: boolean;
  starChestTier: number;
  levelPage: number; // 0..4 (1-20 .. 81-100)
  bookTab: BookTab;
  bookSelectedSku: SkuId;
  guestBook: GuestBook;
  bookGuest: GuestAnimalId;
  guestArt?: GuestIcons;
  stampedVisit: boolean;
  skuServedCounts: Record<SkuId, number>;
  weather: WeatherId;
  vistaTheme: VistaThemeId;
  tableTheme: TableThemeId;
  jukeboxTab: JukeboxTab;
  musicState: MusicState;
  unlockedItem: string | null;
  autoAmbience: number;
  autoWeather: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  hapticsOn: boolean;
  trackIdx: number;
  winAnimT: number;
  lastEarnedStars: number;
  maxComboThisLevel: number;
  canUndo: boolean;
  canRescue: boolean;
  bannerToast: { text: string; alpha: number } | null;
  skuIcons: Record<SkuId, HTMLCanvasElement> | null;
  motion: UiMotionController;
}

const WEATHER_CARDS: ReadonlyArray<{ id: WeatherId; sprite: BrimSpriteId }> = [
  { id: 'morning_dew', sprite: 'weather_card_morning_dew' },
  { id: 'sunny', sprite: 'weather_card_sunny' },
  { id: 'sakura_sunset', sprite: 'weather_card_sunset' },
  { id: 'lavender_dusk', sprite: 'weather_card_lavender_dusk' },
  { id: 'rainy_mint', sprite: 'weather_card_rain' },
  { id: 'starry_breeze', sprite: 'weather_card_starry' },
];

const VISTA_CARDS: ReadonlyArray<{ id: VistaThemeId; sprite: BrimSpriteId }> = [
  { id: 'palm_cove', sprite: 'vista_card_palm_cove' },
  { id: 'bamboo_cove', sprite: 'vista_card_bamboo' },
  { id: 'sakura_lighthouse', sprite: 'vista_card_lighthouse' },
  { id: 'coral_windmill', sprite: 'vista_card_windmill' },
];

const TABLE_CARDS: ReadonlyArray<{ id: TableThemeId }> = [
  { id: 'honey_wood' },
  { id: 'mosaic_tile' },
  { id: 'white_driftwood' },
  { id: 'rattan_linen' },
];

const SKU_UNLOCK_LV: Record<SkuId, number> = {
  ...(Object.fromEntries(NEW_MENU.map(s => [s.id, s.debut])) as Record<NewDish, number>),
  rose_martini: 1,
  blue_mojito: 2,
  berry_cake: 1,
  caramel_pudding: 3,
  peach_bellini: 5,
  matcha_mousse: 4,
  violet_fizz: 6,
  choco_cupcake: 7,
};

function fmtNum(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

export function highestUnlockedLevel(completedIds: ReadonlySet<number>): number {
  let next = 1;
  while (next < TOTAL_LEVELS && completedIds.has(next)) next++;
  return next;
}

export function drawSkuArt(
  ctx: CanvasRenderingContext2D,
  kit: BrimSpriteKit,
  sku: SkuId,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  skuIcons: Record<SkuId, HTMLCanvasElement> | null,
): void {
  const nb3Id = SKU_NB3_SPRITE[sku];
  if (nb3Id && kit.get(nb3Id)) {
    kit.drawContain(ctx, nb3Id, cx, cy, maxW, maxH);
    return;
  }
  const ic = skuIcons?.[sku];
  if (ic) {
    const s = Math.min(maxW, maxH);
    ctx.drawImage(ic, cx - s * 0.5, cy - s * 0.5, s, s);
  }
}

function drawModalScrim(ctx: CanvasRenderingContext2D, W: number, H: number, alpha = 0.34): void {
  ctx.save();
  ctx.fillStyle = `rgba(38, 28, 22, ${alpha})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export function drawStripedProgress(
  ctx: CanvasRenderingContext2D,
  kit: BrimSpriteKit,
  x: number,
  y: number,
  w: number,
  h: number,
  frac: number,
  skipTrack = false,
): void {
  const clamped = Math.max(0, Math.min(1, frac));
  ctx.save();
  let ix = x;
  let iy = y;
  let iw = w;
  let ih = h;
  if (!skipTrack) {
    // Hand-painted NB3 recessed toasted-sand groove track (3px chroma trimmed + concentric inner well!)
    if (!kit.drawProgressTrack(ctx, x, y, w, h)) {
      roundRectPath(ctx, x, y, w, h, h * 0.5);
      ctx.fillStyle = '#f2e0be';
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 145, 102, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const inner = kit.getProgressInnerRect(x, y, w, h);
    ix = inner.ix;
    iy = inner.iy;
    iw = inner.iw;
    ih = inner.ih;
  }

  const fillW = clamped > 0.008 ? Math.max(ih, iw * clamped) : 0;
  if (fillW > 2) {
    if (!kit.drawStripedFill(ctx, 'bar_loading_fill_stripe', ix, iy, Math.min(iw, fillW), ih)) {
      roundRectPath(ctx, ix, iy, Math.min(iw, fillW), ih, ih * 0.5);
      ctx.fillStyle = '#3dc3ad';
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Draws a gentle periodic diagonal gloss sheen inside a rounded pill CTA! */
export function drawCtaSheen(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  clock: number,
  period = 3.6,
): void {
  const phase = (clock % period) / period;
  if (phase > 0.26) return;
  const u = phase / 0.26;
  const sweepX = x - w * 0.3 + u * (w * 1.6);
  ctx.save();
  roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, h * 0.48);
  ctx.clip();
  ctx.translate(sweepX, y + h * 0.5);
  ctx.rotate(0.32);
  const grad = ctx.createLinearGradient(-24, 0, 24, 0);
  grad.addColorStop(0, 'rgba(255, 255, 248, 0.0)');
  grad.addColorStop(0.5, 'rgba(255, 255, 248, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-24, -h * 1.2, 48, h * 2.4);
  ctx.restore();
}

function drawToggleSwitch(
  ctx: CanvasRenderingContext2D,
  kit: BrimSpriteKit,
  x: number,
  y: number,
  w: number,
  h: number,
  onOrFrac: boolean | number,
  showText = false,
): void {
  const t = typeof onOrFrac === 'number' ? Math.max(0, Math.min(1, onOrFrac)) : onOrFrac ? 1 : 0;
  const on = t >= 0.5;
  const msg = getMessages();
  if (t > 0.985 && kit.get('toggle_switch_on_teal')) {
    kit.draw(ctx, 'toggle_switch_on_teal', x, y, w, h);
    if (showText) {
      drawRoundedText(ctx, msg.pause.toggleOn, x + w * (isEn() ? 0.30 : 0.28), y + h * 0.50, {
        weight: 800,
        size: Math.max(10, h * (isEn() ? 0.36 : 0.39)),
        color: '#fffef8',
        maxWidth: w * 0.44,
      });
    }
    return;
  }
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h * 0.5);
  // Smooth color interpolation between warm sand (#d8c5a8) and island teal (#2ebca7)
  const r = Math.round(216 + (46 - 216) * t);
  const g = Math.round(197 + (188 - 197) * t);
  const b = Math.round(168 + (167 - 168) * t);
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fill();
  const knobR = h * 0.38;
  const kx = x + h * 0.5 + (w - h) * t;
  // Subtle marshmallow stretch mid-slide!
  const midStretch = Math.sin(t * Math.PI) * 0.14;
  ctx.translate(kx, y + h * 0.5);
  ctx.scale(1 + midStretch, 1 - midStretch * 0.55);
  ctx.fillStyle = '#fffdf7';
  ctx.shadowColor = 'rgba(72, 50, 32, 0.22)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, knobR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (showText) {
    drawRoundedText(ctx, on ? msg.pause.toggleOn : msg.pause.toggleOff, on ? x + w * 0.33 : x + w * 0.67, y + h * 0.50, {
      weight: 800,
      size: Math.max(10, h * (isEn() ? 0.38 : 0.44)),
      color: on ? '#fffef8' : '#7a5c44',
      maxWidth: w * 0.46,
    });
  }
}

/** Main entry point for rendering all non-gameplay screens (U01, U02, U07-U11, U13-U15). */
export function drawMetaScreen(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const isCloudModal =
    st.screen === 'levels' ||
    st.screen === 'book' ||
    st.screen === 'daily' ||
    st.screen === 'leaderboard' ||
    st.screen === 'jukebox';

  if (isCloudModal) {
    const ent = st.motion.getModalEntrance();
    const firstHit = hits.length;
    drawModalScrim(ctx, W, H, 0.28 * ent.alpha);
    ctx.save();
    ctx.globalAlpha = ent.alpha;
    ctx.translate(W * 0.5, H * 0.5 + ent.offsetY);
    ctx.scale(ent.scaleX, ent.scaleY);
    ctx.translate(-W * 0.5, -H * 0.5);
    if (st.screen === 'levels') drawU07LevelMap(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'book') drawU08CollectionBook(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'daily') drawU09DailySpecial(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'leaderboard') drawU10Records(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'jukebox') drawU11Jukebox(ctx, W, H, safe, kit, st, hits);
    ctx.restore();
    // Only expose visible controls, at the same position as the springing card.
    if (ent.alpha < 1) hits.length = firstHit;
    else if (ent.scaleX !== 1 || ent.scaleY !== 1 || ent.offsetY !== 0) {
      for (let i = firstHit; i < hits.length; i++) {
        const r = hits[i];
        r.x = W / 2 + (r.x - W / 2) * ent.scaleX;
        r.y = H / 2 + (r.y - H / 2) * ent.scaleY + ent.offsetY;
        r.w *= ent.scaleX;
        r.h *= ent.scaleY;
      }
    }
  } else {
    switch (st.screen) {
      case 'splash':
        drawU01Splash(ctx, W, H, safe, kit, st, hits);
        break;
      case 'lobby':
        drawShop(ctx, W, H, safe, kit, st, hits, drawSkuArt, drawStripedProgress, drawCtaSheen);
        break;
      case 'pause':
        drawU13PauseNookPhone(ctx, W, H, safe, kit, st, hits);
        break;
      case 'victory':
        drawU14VictoryCard(ctx, W, H, safe, kit, st, hits);
        break;
      case 'rescue':
        drawU15RescueModal(ctx, W, H, safe, kit, st, hits);
        break;
      default:
        break;
    }
  }

  const atHome = st.screen === 'lobby' && st.progress.shop.page === 'lobby';
  const toastY = atHome ? Math.max(safe.top + 52, H * .128)
    : st.screen === 'lobby' ? Math.max(H * .12, safe.top + 56) : safe.top + 56;
  const betweenWings = atHome && !st.progress.shop.rewardsOpen;
  drawBannerToast(ctx, kit, st, W, toastY, Math.min(W * (betweenWings ? .6 : .82), 310));
}

function drawBannerToast(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, st: MetaRenderState, W: number, ty: number, tw: number,
): void {
  if (st.bannerToast && st.bannerToast.alpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, st.bannerToast.alpha);
    const th = 42;
    const tx = (W - tw) * 0.5;
    kit.drawNineSlice(ctx, 'strip_tasting_mint', tx, ty, tw, th, 0.14, 0.25);
    drawRoundedText(ctx, st.bannerToast.text, W * 0.5, ty + th * 0.5, {
      weight: 800,
      size: 14,
      color: '#4f3828',
      maxWidth: tw - 28,
    });
    ctx.restore();
  }
}

// ── U01: Splash / Loading Screen over Live 3D Sunlit Ocean ──
function drawU01Splash(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const wide = W > H;
  const en = isEn();
  const logoW = en ? Math.min(W * .76, H * .66, 306) : Math.min(W * .85, H * .8, 354);
  const logoY = en
    ? Math.max(safe.top + logoW * .28, H * (wide ? .21 : .176))
    : Math.max(safe.top + logoW * .2, H * (wide ? .235 : .20));
  drawSplashTitle(ctx, kit, W * .5, logoY, logoW, st.splashProgress);

  // Leave the horizon and the beach crab clear, including on short landscape views.
  const barW = Math.min(W * .56, H * .58, 236);
  const barH = Math.min(16, barW * .076);
  const footerY = H - safe.bottom - Math.min(24, H * .05);
  const barY = Math.min(H * .85, footerY - barH - Math.min(45, H * .145));
  drawStripedProgress(ctx, kit, (W - barW) / 2, barY, barW, barH, st.splashProgress);
  drawRoundedText(ctx, Math.round(st.splashProgress * 100) + '%', W / 2, barY + barH * 2.08, {
    weight: 800, size: Math.min(17, barH * 1.14), color: '#613f2c',
  });

  // Compliance / tagline footer
  drawRoundedText(ctx, getMessages().brand.complianceFooter, W * 0.5, footerY, {
    weight: 700,
    size: Math.max(11, Math.min(12.5, W * 0.030)),
    color: '#634834',
    maxWidth: W * 0.90,
  });

  // Tap anywhere to enter lobby quickly once ready
  hits.push({ id: 'splash_continue', x: 0, y: 0, w: W, h: H });
}

// Helper for full cloud modal frame reused across U07, U08, U09, U10, U11
// LOCKED strictly to panel_cloud_wave_cream's native 1530x2356 aspect ratio (0.6494) so waves NEVER squash!
function drawCloudModalShell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  hits: HitRegion[],
): { x: number; y: number; w: number; h: number; closeX: number; closeY: number } {
  const topPad = Math.max(safe.top + 24, H * 0.075);
  const botPad = Math.max(safe.bottom + 14, H * 0.025);
  const maxW = Math.min(W * 0.94, 412);
  const maxH = Math.max(360, H - topPad - botPad);
  const { w, h } = fitAspectRect(maxW, maxH, 1530 / 2356);
  const x = (W - w) * 0.5;
  const y = topPad + (maxH - h) * 0.5;
  kit.draw(ctx, 'panel_cloud_wave_cream', x, y, w, h);

  const closeS = Math.max(32, Math.min(42, w * 0.105));
  const closeX = x + w - closeS - w * 0.055;
  const closeY = y + h * 0.040;
  kit.draw(ctx, 'btn_close_x', closeX, closeY, closeS, closeS);
  hits.push({ id: 'close_modal', x: closeX - 8, y: closeY - 8, w: closeS + 16, h: closeS + 16 });

  return { x, y, w, h, closeX, closeY };
}

// ── U07: 海岛百关 (100-Level Map) ──
const LEVEL_CARDS: Record<DifficultyTier, BrimSpriteId> = {
  easy: 'card_wave_mint',
  medium: 'card_wave_yellow',
  hard: 'card_wave_peach',
  super_hard: 'card_wave_sky',
};
const MAP_TIERS = Object.keys(LEVEL_CARDS) as DifficultyTier[];

function drawLevelTabs(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, st: MetaRenderState, hits: HitRegion[],
  m: { x: number; w: number; h: number }, tabY: number,
): number {
  // 5-Tab fused cloud strip (1-20 .. 81-100)
  const tabX = m.x + m.w * 0.055;
  const tabW = m.w * 0.89;
  const tabH = Math.max(34, m.h * 0.060);
  kit.drawPill(ctx, 'tab_cloud_strip_fused', tabX, tabY, tabW, tabH, 0.12);

  const ranges = ['1-20', '21-40', '41-60', '61-80', '81-100'];
  const segW = tabW / 5;
  for (let i = 0; i < 5; i++) {
    const sx = tabX + i * segW;
    const active = st.levelPage === i;
    if (active) {
      ctx.save();
      roundRectPath(ctx, sx + 2, tabY + 3, segW - 4, tabH - 6, (tabH - 6) * 0.5);
      ctx.fillStyle = '#2ebca7';
      ctx.fill();
      ctx.restore();
      // Little chapter badge floating above active tab
      const chStart = i * 4 + 1;
      const chBadgeW = Math.min(72, segW * 1.05);
      ctx.save();
      roundRectPath(ctx, sx + (segW - chBadgeW) * 0.5, tabY - 16, chBadgeW, 18, 9);
      ctx.fillStyle = '#33bda8';
      ctx.fill();
      ctx.restore();
      drawRoundedText(ctx, getMessages().levelMap.chapterRange(chStart, chStart + 3), sx + segW * 0.5, tabY - 6.5, {
        weight: 800,
        size: 10,
        color: '#fffef8',
        maxWidth: chBadgeW - 8,
      });
    }
    drawRoundedText(ctx, ranges[i], sx + segW * 0.5, tabY + tabH * 0.51, {
      weight: 800,
      size: Math.max(11, m.w * 0.032),
      color: active ? '#fffef8' : '#6b4c36',
    });
    hits.push({ id: 'levels_page', x: sx, y: tabY - 4, w: segW, h: tabH + 8, payload: i });
  }
  return tabY + tabH;
}

function drawU07LevelMap(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.072;

  const msg = getMessages();
  const en = isEn();
  drawRoundedText(ctx, msg.levelMap.title, m.x + m.w * 0.085, hdrY, {
    weight: 900,
    size: Math.max(en ? 19 : 22, m.w * (en ? 0.058 : 0.068)),
    color: '#5a3d29',
    align: 'left',
    maxWidth: m.w * 0.295,
  });

  // Progress beige pill
  const progX = m.x + m.w * 0.395;
  const progW = m.w * 0.165;
  const progH = Math.max(22, m.h * 0.042);
  kit.drawPill(ctx, 'pill_setting_value_beige', progX, hdrY - progH * 0.5, progW, progH, 0.34);
  drawRoundedText(ctx, `${st.completedIds.size}/${TOTAL_LEVELS}`, progX + progW * 0.5, hdrY, {
    weight: 800,
    size: Math.max(10.5, m.w * 0.031),
    color: '#674933',
  });

  // Olive star bag pill + cute miniature star supply bag accent matching U07 mockup!
  const starX = progX + progW + 7;
  const starW = m.w * 0.22;
  const starH = Math.max(24, m.h * 0.045);
  kit.drawPill(ctx, 'pill_olive_badge', starX, hdrY - starH * 0.5, starW, starH, 0.34);
  kit.drawContain(ctx, 'icon_supply_bag', starX + 6, hdrY - 2, starH * 0.92, starH * 0.92);
  drawRoundedText(ctx, `${st.totalStars}/300`, starX + starW * 0.58, hdrY - starH * 0.018, {
    weight: 800,
    size: Math.max(10.5, m.w * 0.030),
    color: '#fffef6',
  });

  const tabBottom = drawLevelTabs(ctx, kit, st, hits, m, m.y + m.h * 0.138);

  // A shared legend works even when a chapter has its difficulty peak mid-row.
  const gridX = m.x + m.w * 0.055;
  const gridW = m.w * 0.89;
  const colGap = 6;
  const cardW = (gridW - colGap * 4) / 5;
  const legendY = tabBottom + 20;
  const slotW = gridW / MAP_TIERS.length;
  for (const [i, tier] of MAP_TIERS.entries()) {
    const cx = gridX + (i + 0.5) * slotW;
    const label = localizedDifficulty(tier).label;
    const iconSz = 19;
    const fontSz = en ? 10.5 : 11;
    const maxTxtW = slotW - iconSz - 10;
    ctx.save();
    ctx.font = `800 ${fontSz}px sans-serif`;
    const txtW = Math.min(maxTxtW, ctx.measureText(label).width);
    ctx.restore();
    const totalW = iconSz + 4 + txtW;
    const startX = cx - totalW * 0.5;
    kit.drawContain(ctx, LEVEL_CARDS[tier], startX + iconSz * 0.5, legendY, iconSz, iconSz);
    drawRoundedText(ctx, label, startX + iconSz + 4, legendY, {
      weight: 800,
      size: fontSz,
      color: '#6c4d37',
      align: 'left',
      maxWidth: maxTxtW,
    });
  }

  // 4×5 Level Card Grid (every card strictly aspect-locked near 1:1 square so wave tiles NEVER squash!)
  const gridTop = legendY + 18;
  const botBarH = Math.max(40, m.h * 0.072);
  const botBarY = m.y + m.h - botBarH - m.h * 0.040;
  const availGridH = botBarY - gridTop - 14;
  const rowGap = Math.max(6, m.h * 0.013);
  const cardH = Math.min(cardW * 1.03, (availGridH - rowGap * 3) / 4);
  const drawCardW = Math.min(cardW, cardH * 1.04);
  const startId = st.levelPage * 20 + 1;
  const curUnlocked = highestUnlockedLevel(st.completedIds);

  for (let idx = 0; idx < 20; idx++) {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    const lvId = startId + idx;
    const lvDef = st.allLevels.find((l) => l.id === lvId);
    const slotX = gridX + c * (cardW + colGap);
    const cx = slotX + (cardW - drawCardW) * 0.5;
    const cy = gridTop + r * (cardH + rowGap);

    const locked = lvId > curUnlocked;
    const isDone = !locked && st.completedIds.has(lvId);
    const isCurrent = !isDone && lvId === curUnlocked;
    const stars = st.levelStars[lvId] ?? 0;

    const tier = lvDef?.difficulty ?? 'easy';
    kit.drawContain(ctx, LEVEL_CARDS[tier], cx + drawCardW * 0.5, cy + cardH * 0.5, drawCardW, cardH, 0, locked ? 0.56 : 1);

    // Top-right status badge (green check / boss crown / star)
    if (isDone) {
      kit.drawContain(ctx, 'icon_check_green', cx + drawCardW - 6, cy + 7, 16, 16);
    } else if (isCurrent && tier === 'super_hard') {
      kit.drawContain(ctx, 'icon_crown_gold', cx + drawCardW - 7, cy + 6, 17, 15);
    }

    drawRoundedText(ctx, String(lvId), cx + drawCardW * 0.5, cy + cardH * 0.36, {
      weight: 900,
      size: Math.max(15, drawCardW * 0.34),
      color: locked ? '#97765c' : '#5a3d29',
    });

    const journal = st.progress.rounds[lvId];
    if (isDone || isCurrent) {
      const starSz = Math.max(10, drawCardW * 0.21);
      const sp = starSz * 1.02;
      for (let s = 0; s < 3; s++) {
        const sx = cx + drawCardW * 0.5 + (s - 1) * sp;
        const sy = cy + cardH * 0.67;
        kit.drawContain(ctx, s < stars ? 'icon_star_filled' : 'icon_star_empty', sx, sy, starSz, starSz);
      }
      if (isCurrent || journal) {
        const bw = drawCardW * 0.72;
        ctx.save();
        roundRectPath(ctx, cx + (drawCardW - bw) * 0.5, cy + cardH - 12, bw, 15, 7.5);
        ctx.fillStyle = '#2ebca7';
        ctx.fill();
        ctx.restore();
        drawRoundedText(ctx, journal ? msg.levelMap.badgeContinue : msg.levelMap.badgeCurrent, cx + drawCardW * 0.5, cy + cardH - 4, {
          weight: 800,
          size: 9.5,
          color: '#fffef8',
          maxWidth: bw - 6,
        });
      }
    } else {
      const size = drawCardW * 0.22;
      ctx.save();
      ctx.translate(cx + drawCardW * 0.5, cy + cardH * 0.71);
      ctx.fillStyle = ctx.strokeStyle = '#927760';
      ctx.lineWidth = size * 0.17;
      ctx.beginPath();
      ctx.arc(0, -size * 0.2, size * 0.29, Math.PI, 2 * Math.PI);
      ctx.stroke();
      roundRectPath(ctx, -size / 2, -size * 0.23, size, size * 0.68, size * 0.17);
      ctx.fill();
      ctx.fillStyle = '#fff6d9';
      ctx.beginPath();
      ctx.arc(0, size * 0.08, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    hits.push({ id: 'select_level', x: slotX, y: cy, w: cardW, h: cardH, payload: lvId });
  }

  // Use the space below the map to give a playable target for this page.
  const gridEnd = gridTop + 4 * cardH + 3 * rowGap;
  const gapH = botBarY - gridEnd;
  if (gapH > 32) {
    const page = st.allLevels.slice(startId - 1, startId + 19);
    const focus = page.find(l => l.id <= curUnlocked && st.progress.rounds[l.id])
      ?? page.find(l => l.id === curUnlocked)
      ?? page.find(l => l.id <= curUnlocked && (st.levelStars[l.id] ?? 0) < 3);
    const cy = gridEnd + gapH * .48;
    const best = focus && st.progress.bestScores[focus.id];
    const resume = focus && st.progress.rounds[focus.id];
    const detail = resume ? msg.levelMap.detailResume(resume.moves) : best ? msg.levelMap.detailBest(fmtNum(best)) : msg.levelMap.detailTapStart;
    const copy = focus ? msg.levelMap.focusStrip(focus.id, getStarTargets(focus).par3, detail)
      : startId > curUnlocked ? msg.levelMap.lockedIsland(startId - 1) : msg.levelMap.islandMastered;
    kit.drawPill(ctx, 'strip_tasting_mint', gridX + 4, cy - 17, gridW - 8, 34, .20);
    drawRoundedText(ctx, copy, W / 2, cy, { weight: 800, size: en ? 12.2 : 13, color: '#276e60', maxWidth: gridW - 34 });
    if (focus) hits.push({ id: 'select_level', x: gridX, y: cy - 17, w: gridW, h: 34, payload: focus.id });
  }

  // Bottom action buttons: 返回大厅 + 每日特调·双倍积分 (measured pill body centers!)
  const backW = gridW * 0.34;
  kit.drawPill(ctx, 'pill_secondary_cream', gridX, botBarY, backW, botBarH, 0.34);
  drawRoundedText(ctx, msg.levelMap.backLobby, gridX + backW * 0.5, botBarY + botBarH * 0.458, {
    weight: 800,
    size: Math.max(13, m.w * 0.036),
    color: '#5b3f2b',
    maxWidth: backW - 14,
  });
  hits.push({ id: 'go_lobby', x: gridX, y: botBarY, w: backW, h: botBarH });

  const dailyX = gridX + backW + 8;
  const dailyW = gridW - backW - 8;
  kit.drawPill(ctx, 'cta_primary_teal_arched', dailyX, botBarY, dailyW, botBarH, 0.28);
  kit.drawContain(ctx, 'icon_leaf_mint', dailyX + 20, botBarY + botBarH * 0.46, 18, 18);
  drawRoundedText(ctx, st.dailyPlayedToday ? msg.levelMap.dailyChecked : msg.levelMap.dailyFirst2x, dailyX + dailyW * 0.54, botBarY + botBarH * 0.46, {
    weight: 900,
    size: Math.max(12.5, Math.min(15.5, dailyW * 0.080)),
    color: '#fffef8',
    maxWidth: dailyW - 40,
  });
  hits.push({ id: 'open_daily', x: dailyX, y: botBarY, w: dailyW, h: botBarH });
}

// ── U08: 吧台图鉴 (Bar Collection Book) ──
function drawGuestBook(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, st: MetaRenderState, hits: HitRegion[],
  x: number, y: number, w: number, h: number,
): void {
  const msg = getMessages();
  const en = isEn();
  const { guestBook: book, bookGuest: chosen, guestArt: art } = st;
  const gap = 8;
  const cardW = (w - gap * 2) / 3;
  const cardH = Math.min(cardW * 1.16, (h * .575 - gap) / 2);
  const themes = ['mint', 'yellow', 'peach', 'sky', 'peach', 'yellow'] as const;
  for (const [i, id] of REGULARS.entries()) {
    const px = x + (i % 3) * (cardW + gap);
    const py = y + Math.floor(i / 3) * (cardH + gap);
    const cx = px + cardW / 2;
    const stamps = book.stamps[id];
    drawHorizontalWaveCard(ctx, px, py, cardW, cardH, themes[i], id === chosen);
    const portrait = art?.portraits[id];
    const side = Math.min(cardW * .82, cardH * .62);
    if (portrait) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, py + cardH * .34, side * .50, 0, 2 * Math.PI);
      ctx.clip();
      ctx.drawImage(portrait, cx - side / 2, py + cardH * .34 - side / 2, side, side);
      ctx.restore();
    }
    if (book.display === id) {
      const gift = art?.gifts[id];
      if (gift) ctx.drawImage(gift, px + cardW * .72, py + 5, cardW * .25, cardW * .25);
    }
    drawRoundedText(ctx, localizedGuest(id).name, cx, py + cardH * .745, {
      weight: 900, size: Math.min(15, cardH * .155), color: '#593a29', maxWidth: cardW - 10,
    });
    const pitch = Math.min(cardH * .138, cardW * .15);
    for (let j = 0; j < STAMPS_PER_GIFT; j++) {
      kit.drawContain(ctx, j < stamps ? 'icon_star_filled' : 'icon_star_empty',
        cx + (j - 2) * pitch, py + cardH * .90, pitch, pitch);
    }
    hits.push({ id: 'book_guest', x: px, y: py, w: cardW, h: cardH, payload: id });
  }

  const visit = nextVisit(book, chosen);
  const profile = localizedGuest(chosen);
  const unlocked = book.stamps[chosen] === STAMPS_PER_GIFT;
  const top = y + cardH * 2 + gap + 11;
  const height = y + h - top;
  const title = unlocked ? msg.book.guestGiftTitle(profile.name) : msg.book.guestVisitTitle(profile.name, visit.number);
  const pad = w * .055;
  const orderH = height * .51;
  const menu = visitMenu(visit);
  const icon = Math.min(34, orderH * .44);
  const iconsSpan = menu.length * (icon + 4);
  const titleMaxW = Math.max(80, w - pad * 2 - iconsSpan - 6);
  drawHorizontalWaveCard(ctx, x, top, w, orderH, 'mint');
  drawRoundedText(ctx, title, x + pad, top + orderH * 0.216, {
    weight: 900, size: Math.min(en ? 15 : 17, orderH * 0.207), color: '#397968', align: 'left', maxWidth: titleMaxW,
  });
  drawRoundedText(ctx, st.progress.shop.bonds[chosen], x + pad, top + orderH * 0.47, {
    weight: 800, size: Math.min(en ? 12.5 : 13.5, orderH * 0.17), color: '#247c6c', align: 'left', maxWidth: titleMaxW,
  });
  menu.forEach((dish, i) => {
    const cx = x + w - pad - (menu.length - i - .5) * (icon + 4);
    drawSkuArt(ctx, kit, dish, cx, top + orderH * .305, icon, icon, st.skuIcons);
  });
  const quoteText = unlocked ? profile.thanks : profile.lines[visit.number - 1];
  const quoteSz = Math.min(en ? 12.2 : 14.5, orderH * (en ? 0.165 : 0.19));
  drawRichText(ctx, quoteText, x + pad, top + orderH * 0.755, {
    weight: 700,
    keywordWeight: 800,
    size: quoteSz,
    baseColor: '#67432f',
    align: 'left',
    valign: 'middle',
    maxWidth: w - pad * 2,
    lineHeight: quoteSz * 1.24,
    maxLines: 2,
  });

  const stripY = top + orderH + 8;
  const stripH = y + h - stripY;
  const cy = stripY + stripH / 2;
  kit.drawPill(ctx, 'strip_tasting_mint', x, stripY, w, stripH, .16);
  const gift = art?.gifts[chosen];
  const giftSize = Math.min(.18 * w, stripH * .84);
  if (gift) ctx.drawImage(gift, x + 7, cy - giftSize / 2, giftSize, giftSize);
  const btnH = Math.min(46, stripH * .70);
  const btnW = w * (unlocked ? .22 : .29);
  const buttonsSpan = unlocked ? btnW * 2 + 18 : btnW + 14;
  const labelX = x + giftSize + 12;
  const labelMaxW = Math.max(64, x + w - buttonsSpan - labelX - 4);
  drawRoundedText(ctx, profile.gift, labelX, cy - stripH * .14, {
    weight: 900, size: Math.min(14.5, stripH * .22), color: '#5b3929', align: 'left', maxWidth: labelMaxW,
  });
  const pending = unlocked && !st.progress.shop.gifts.includes(chosen);
  const status = pending ? msg.book.giftPending : unlocked ? (book.display === chosen ? msg.book.giftOnCounter : msg.book.giftCollected) : msg.book.giftLockedHint;
  drawRoundedText(ctx, status, labelX, cy + stripH * .16, {
    weight: 700, size: Math.min(12, stripH * .18), color: '#486f64', align: 'left', maxWidth: labelMaxW,
  });
  function action(id: string, text: string, right: number, primary: boolean) {
    const bx = right - btnW;
    const by = cy - btnH / 2;
    st.motion.withButtonTransform(ctx, id, bx + btnW / 2, cy, () => {
      kit.drawPill(ctx, primary ? 'btn_cta_yellow_stripe' : 'pill_secondary_cream', bx, by, btnW, btnH, .32);
      drawRoundedText(ctx, text, bx + btnW / 2, cy - 1, {
        weight: 900, size: Math.min(en ? 13.5 : 16, btnH * (en ? .35 : .4)), color: '#5d3d29', maxWidth: btnW - 8,
      });
    });
    hits.push({ id, x: bx, y: by, w: btnW, h: btnH, payload: chosen });
  }
  const hasVisit = st.progress.rounds[1100 + REGULARS.indexOf(chosen) * STAMPS_PER_GIFT + visit.number];
  action('visit_guest', hasVisit ? msg.book.guestBtnResume : unlocked ? msg.book.guestBtnReplay : msg.book.guestBtnServe, x + w - 10, !unlocked);
  if (unlocked) action('display_gift', pending ? msg.book.giftBtnAccept : book.display === chosen ? msg.book.giftBtnHide : msg.book.giftBtnPlace, x + w - 14 - btnW, true);
}

// Same navy clapboard as the sculpted locks, also used on exhausted tool badges.
export function drawVideoBadge(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  roundRectPath(ctx, -13, -11, 26, 22, 5);
  ctx.fillStyle = '#174369';
  ctx.fill();
  ctx.strokeStyle = '#fff8df';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff8df';
  for (let i = -11; i <= 5; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, -5);
    ctx.lineTo(i + 3, -10);
    ctx.lineTo(i + 7, -10);
    ctx.lineTo(i + 4, -5);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-3, -3);
  ctx.lineTo(6, 2.5);
  ctx.lineTo(-3, 8);
  ctx.fill();
  ctx.restore();
}

function drawU08CollectionBook(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const msg = getMessages();
  const en = isEn();
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.072;
  const curUnlockedLv = highestUnlockedLevel(st.completedIds);
  const collected = (id: SkuId) => st.skuServedCounts[id] > 0;
  const collectedCount = SKU_LIST.filter(s => collected(s.id)).length;

  const guests = st.bookTab === 'guests';
  const counter = guests
    ? REGULARS.reduce((total, id) => total + st.guestBook.stamps[id], 0) + ' / ' + (REGULARS.length * STAMPS_PER_GIFT)
    : st.bookTab === 'specials' ? msg.book.tastedCounter(st.progress.career.tasted.length, NEW_MENU.length) : collectedCount + ' / ' + SKU_LIST.length;

  drawRoundedText(ctx, guests ? msg.book.titleGuests : msg.book.titleMenu, m.x + m.w * (en ? 0.095 : 0.14), hdrY, {
    weight: 900,
    size: Math.max(en ? 19.5 : 22, m.w * (en ? 0.058 : 0.068)),
    color: '#5a3d29',
    align: 'left',
    maxWidth: m.w * 0.40,
  });

  const hasMenu = !guests && st.bookTab !== 'mechanics';
  const cntX = m.x + m.w * (hasMenu ? (en ? 0.422 : 0.434) : 0.52);
  const cntW = hasMenu ? m.w * (en ? 0.175 : 0.157) : (en ? 88 : 78);
  if (hasMenu) {
    const x = m.x + m.w * (en ? 0.606 : 0.603);
    const w = m.w * 0.175;
    st.motion.withButtonTransform(ctx, 'shop_menu', x + w / 2, hdrY, () => {
      kit.drawPill(ctx, 'btn_cta_yellow_stripe', x, hdrY - 15, w, 31, 0.32);
      drawRoundedText(ctx, msg.shop.signatureBadge, x + w / 2, hdrY, {
        size: en ? 12.8 : 14, weight: 900, color: '#73441f', maxWidth: w - 12,
      });
    });
    hits.push({ id: 'shop_menu', x, y: hdrY - 18, w, h: 36, payload: st.bookSelectedSku });
  }
  const cntH = 24;
  kit.drawPill(ctx, 'pill_setting_value_beige', cntX, hdrY - cntH * 0.5, cntW, cntH, 0.34);
  drawRoundedText(ctx, counter, cntX + cntW * 0.5, hdrY + 0.5, {
    weight: 800,
    size: 12.2,
    color: '#5d402c',
    maxWidth: cntW - 10,
  });

  const tabX = m.x + m.w * 0.08;
  const tabW = m.w * 0.84;
  const tabH = Math.max(36, m.h * 0.062);
  const tabY = m.y + m.h * 0.132;
  ctx.save();
  roundRectPath(ctx, tabX, tabY, tabW, tabH, tabH / 2);
  ctx.fillStyle = '#f5e9d3';
  ctx.fill();
  ctx.restore();

  const tabs: Array<{ key: BookTab; label: string }> = [
    { key: 'skus', label: msg.book.tabClassic },
    { key: 'specials', label: msg.book.tabSpecials },
    { key: 'guests', label: msg.book.tabGuests },
    { key: 'mechanics', label: msg.book.tabMechanics },
  ];
  const tabWidth = tabW / tabs.length;
  for (let i = 0; i < tabs.length; i++) {
    const sx = tabX + i * tabWidth;
    const active = st.bookTab === tabs[i].key;
    if (active) {
      ctx.save();
      roundRectPath(ctx, sx + 3, tabY + 3, tabWidth - 6, tabH - 6, (tabH - 6) * 0.5);
      ctx.fillStyle = '#2ebca7';
      ctx.fill();
      ctx.restore();
    }
    drawRoundedText(ctx, tabs[i].label, sx + tabWidth * 0.5, tabY + tabH * 0.51, {
      maxWidth: tabWidth - 10,
      weight: 800,
      size: Math.max(en ? 12 : 13.5, m.w * (en ? 0.034 : 0.040)),
      color: active ? '#fffef8' : '#644632',
    });
    hits.push({ id: 'book_tab', x: sx, y: tabY, w: tabWidth, h: tabH, payload: tabs[i].key });
  }

  const gridX = m.x + m.w * 0.055;
  const gridW = m.w * 0.89;
  const gridTop = tabY + tabH + 12;
  const stripH = Math.max(60, gridW * (338 / 1481));
  const stripY = m.y + m.h - stripH - m.h * 0.036;

  if (guests) {
    drawGuestBook(ctx, kit, st, hits, gridX, gridTop, gridW, stripY + stripH - gridTop);
  } else if (st.bookTab !== 'mechanics') {
    const tasting = st.bookTab === 'specials';
    const page = tasting ? NEW_MENU : CLASSIC_MENU;
    const colGap = 9;
    const rowGap = 9;
    const cardW = (gridW - colGap) * 0.5;
    const cardH = Math.min(cardW * 0.58, (stripY - gridTop - 12 - rowGap * 3) / 4);
    const themeCycle: Array<'mint' | 'peach' | 'yellow' | 'sky'> = ['mint', 'peach', 'yellow', 'sky'];

    for (let i = 0; i < page.length; i++) {
      const sku = page[i];
      const unlockLv = SKU_UNLOCK_LV[sku.id];
      const r = Math.floor(i / 2);
      const c = i % 2;
      const cx = gridX + c * (cardW + colGap);
      const cy = gridTop + r * (cardH + rowGap);
      const unlocked = collected(sku.id) || curUnlockedLv >= unlockLv;
      const selected = st.bookSelectedSku === sku.id;

      // Crisp horizontal ACNH pastel wave card (ZERO squashed square sprite!)
      drawHorizontalWaveCard(ctx, cx, cy, cardW, cardH, themeCycle[i % themeCycle.length], selected);

      if (unlocked || tasting) {
        drawSkuArt(ctx, kit, sku.id, cx + cardW * 0.24, cy + cardH * 0.48, cardW * 0.36, cardH * 0.78, st.skuIcons);
        drawRoundedText(ctx, localizedSkuShort(sku.id), cx + cardW * 0.67, cy + cardH * 0.34, {
          weight: 800,
          size: Math.max(11.5, cardW * (en ? 0.082 : 0.092)),
          color: '#5a3d29',
          maxWidth: cardW * 0.54,
        });
        if (tasting && st.progress.career.tasted.includes(sku.id)) {
          kit.drawContain(ctx, 'icon_check_green', cx + cardW - 9, cy + 10, 18, 18);
        }
        const pillW = cardW * 0.48;
        const pillH = Math.max(19, cardH * 0.27);
        const px = cx + cardW * 0.43;
        const py = cy + cardH * 0.56;
        kit.drawPill(ctx, 'pill_olive_badge', px, py, pillW, pillH, 0.34);
        const count = st.skuServedCounts[sku.id] ?? 0;
        const caption = count > 0 ? msg.book.servedCount(count) : unlocked ? msg.book.toServe : msg.book.unlockLevelShort(unlockLv);
        drawRoundedText(ctx, caption, px + pillW * 0.5, py + pillH * 0.482, {
          maxWidth: pillW * 0.85,
          weight: 800,
          size: Math.max(9.8, pillH * (en ? 0.46 : 0.50)),
          color: '#fffef8',
        });
        hits.push({ id: 'book_select_sku', x: cx, y: cy, w: cardW, h: cardH, payload: sku.id });
      } else {
        const lockSprite: BrimSpriteId = sku.category === 'cocktail' ? 'sku_locked_cocktail' : 'sku_locked_cup';
        kit.drawContain(ctx, lockSprite, cx + cardW * 0.25, cy + cardH * 0.48, cardW * 0.36, cardH * 0.76);
        drawRoundedText(ctx, msg.book.unlockLevelFull(unlockLv), cx + cardW * 0.67, cy + cardH * 0.50, {
          weight: 800,
          size: Math.max(11, cardW * (en ? 0.078 : 0.088)),
          color: '#7a5d45',
          maxWidth: cardW * 0.54,
        });
      }
    }

    // Bottom tasting strip (aspect-safe!)
    kit.drawPill(ctx, 'strip_tasting_mint', gridX, stripY, gridW, stripH, 0.16);
    drawSkuArt(ctx, kit, st.bookSelectedSku, gridX + stripH * 0.55, stripY + stripH * 0.48, stripH * 0.70, stripH * 0.82, st.skuIcons);
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 178, 166, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gridX + stripH * 1.04, stripY + 12);
    ctx.lineTo(gridX + stripH * 1.04, stripY + stripH - 12);
    ctx.stroke();
    ctx.restore();

    const noteX = gridX + stripH * 1.16;
    const buttonW = gridW * (en ? 0.25 : 0.24);
    const noteMaxW = gridW - stripH * 1.30 - (tasting ? buttonW + 12 : 0);
    if (tasting) {
      const x = gridX + gridW - buttonW - 10;
      const h = Math.min(44, stripH * 0.68);
      const y = stripY + (stripH - h) / 2;
      kit.drawPill(ctx, 'btn_cta_yellow_stripe', x, y, buttonW, h, 0.34);
      const recipeIndex = NEW_MENU.findIndex(s => s.id === st.bookSelectedSku);
      drawRoundedText(ctx, st.progress.rounds[1001 + recipeIndex] ? msg.book.btnContinue : msg.book.btnPractice, x + buttonW / 2, y + h * 0.48, {
        weight: 900, size: Math.min(en ? 14.5 : 17, h * (en ? 0.36 : 0.41)), color: '#67401c', maxWidth: buttonW - 10,
      });
      hits.push({ id: 'taste_sku', x, y, w: buttonW, h });
    }
    const selNote = localizedSkuNote(st.bookSelectedSku);
    const noteSz = Math.max(10.8, stripH * (en ? 0.165 : 0.18));
    drawRichText(ctx, selNote, noteX, stripY + stripH * 0.50, {
      weight: 700,
      keywordWeight: 800,
      size: noteSz,
      baseColor: '#4e3727',
      align: 'left',
      valign: 'middle',
      maxWidth: noteMaxW,
      lineHeight: noteSz * 1.28,
      maxLines: 3,
    });
  } else {
    // 玩法机关 (Seaside Stall Mechanics Reference — crisp horizontal pastel wave cards with rich-text bouncy keywords!)
    const mechMeta: ReadonlyArray<{ sprite: BrimSpriteId | 'video'; theme: 'mint' | 'peach' | 'yellow' | 'sky' }> = [
      { sprite: 'icon_goal_cocktail', theme: 'mint' },
      { sprite: 'icon_goal_cooler', theme: 'yellow' },
      { sprite: 'icon_star_filled', theme: 'peach' },
      { sprite: 'icon_tool_hammer', theme: 'sky' },
      { sprite: 'video', theme: 'mint' },
    ];
    const items = msg.book.mechanics.map((mc, idx) => ({
      sprite: mechMeta[idx]?.sprite ?? 'icon_star_filled',
      theme: mechMeta[idx]?.theme ?? 'mint',
      title: mc.title,
      desc: mc.desc,
    }));
    const gap = 7;
    const rowH = Math.min(84, (stripY + stripH - gridTop - gap * (items.length - 1)) / items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = gridTop + i * (rowH + gap);
      drawHorizontalWaveCard(ctx, gridX, ry, gridW, rowH, it.theme, false);
      ctx.save();
      ctx.shadowColor = 'rgba(84, 54, 26, 0.22)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      if (it.sprite === 'video') drawVideoBadge(ctx, gridX + 42, ry + rowH * 0.5, 1.58);
      else kit.drawContain(ctx, it.sprite, gridX + 42, ry + rowH * 0.5, 56, 52);
      ctx.restore();
      drawRoundedText(ctx, it.title, gridX + 82, ry + rowH * (en ? 0.23 : 0.27), {
        weight: 900,
        size: Math.max(12.5, rowH * (en ? 0.175 : 0.185)),
        color: '#5a3d29',
        align: 'left',
        maxWidth: gridW - 94,
      });
      const descSz = Math.max(en ? 10.2 : 10.8, Math.min(en ? 11.4 : 12.2, rowH * (en ? 0.138 : 0.148)));
      drawRichText(ctx, it.desc, gridX + 82, ry + rowH * (en ? 0.64 : 0.65), {
        weight: 700,
        keywordWeight: 900,
        size: descSz,
        baseColor: '#6e503a',
        align: 'left',
        valign: 'middle',
        maxWidth: gridW - 94,
        lineHeight: descSz * (en ? 1.24 : 1.32),
        maxLines: en ? 3 : 2,
        clock: st.clock,
        keywordHaloColor: 'rgba(255, 252, 244, 0.72)',
      });
    }
  }
}

// ── U09: 每日特调 (Daily Special Calendar) ──
function drawU09DailySpecial(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const msg = getMessages();
  const en = isEn();
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.068;

  drawRoundedText(ctx, msg.daily.title, m.x + m.w * 0.09, hdrY, {
    weight: 900,
    size: Math.max(en ? 19.5 : 22, m.w * (en ? 0.058 : 0.068)),
    color: '#5a3d29',
    align: 'left',
    maxWidth: m.w * 0.39,
  });
  const monthBadgeX = m.x + m.w * (en ? 0.51 : 0.48);
  const now = new Date();
  const monthNum = now.getMonth() + 1;
  const dayNum = now.getDate();
  const days = daysInMonth(now);
  kit.drawPill(ctx, 'pill_olive_badge', monthBadgeX, hdrY - 14, 62, 28, 0.34);
  drawRoundedText(ctx, msg.formatMonth(monthNum), monthBadgeX + 31, hdrY - 0.5, {
    weight: 900,
    size: 14,
    color: '#fffef6',
    maxWidth: 52,
  });

  // Sunset Hero Banner locked strictly to native 1446x472 aspect ratio!
  const pad = m.w * 0.048;
  const innerW = m.w - pad * 2;
  const banX = m.x + pad;
  const banY = m.y + m.h * 0.130;
  const banH = innerW * (472 / 1446);
  kit.draw(ctx, 'banner_daily_sunset_blank', banX, banY, innerW, banH);

  // Overlapping Peach Cocktail Art on left
  kit.drawContain(ctx, 'art_daily_peach_cocktail', banX + innerW * 0.19, banY + banH * 0.44, banH * 0.94, banH * 1.15);

  // Coral date tag + title + subtitle on right
  const rightCx = banX + innerW * 0.64;
  const tagW = en ? 142 : 128;
  ctx.save();
  roundRectPath(ctx, rightCx - tagW * 0.5, banY + banH * 0.11, tagW, 22, 11);
  ctx.fillStyle = '#f26d5b';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, msg.daily.todayTag(monthNum, dayNum), rightCx, banY + banH * 0.11 + 11.5, {
    weight: 800,
    size: en ? 10.5 : 11,
    color: '#fffef8',
    maxWidth: tagW - 14,
  });
  drawRoundedText(ctx, msg.daily.heroTitle, rightCx, banY + banH * 0.53, {
    weight: 900,
    size: Math.max(en ? 15.5 : 17, m.w * (en ? 0.046 : 0.050)),
    color: '#5a3d29',
    maxWidth: innerW * 0.64,
  });
  const dailyCopy = st.dailyPlayedToday ? msg.daily.copyDone : msg.daily.copyTodo;
  drawRichText(ctx, dailyCopy, rightCx, banY + banH * 0.79, {
    weight: 800,
    keywordWeight: 900,
    size: en ? 10.8 : 11.2,
    baseColor: '#78553b',
    align: 'center',
    valign: 'middle',
    maxWidth: innerW * 0.64,
    maxLines: 1,
    clock: st.clock,
    keywordHaloColor: 'rgba(255, 250, 240, 0.72)',
  });

  // Monthly Milestone Progress Bar (proportional spacing so icons never touch header text or calendar!)
  const progTop = banY + banH + Math.max(10, m.h * 0.018);
  kit.drawContain(ctx, 'icon_leaf_mint', banX + 13, progTop + 9, 18, 18);
  drawRoundedText(ctx, msg.daily.milestoneHeading, banX + 28, progTop + 9, {
    weight: 900,
    size: Math.max(13.5, m.w * (en ? 0.038 : 0.041)),
    color: '#5a3d29',
    align: 'left',
    maxWidth: innerW * 0.64,
  });
  const checkedSet = new Set(st.dailyCheckedDays);
  const checkedCnt = checkedSet.size;
  drawRoundedText(ctx, msg.daily.checkedDays(checkedCnt), banX + innerW - 6, progTop + 9, {
    weight: 800, size: 13, color: '#17786e', align: 'right', maxWidth: innerW * 0.28,
  });

  // Reward icons and bar share one scale. Leave room for the final badge at the end cap.
  const barY = progTop + m.h * 0.094;
  const barX = banX + 5;
  const barW = innerW - 25;
  const barH = 13;
  const { ix, iw } = kit.getProgressInnerRect(barX, barY, barW, barH);
  drawStripedProgress(ctx, kit, barX, barY, barW, barH, st.motion.dailyBar.value);
  for (const [i, day] of dailyMilestones(days).entries()) {
    const mx = ix + iw * dailyProgress(day, days);
    const sz = Math.min(25, m.h * 0.047);
    kit.drawContain(ctx, 'icon_milestone_gift_7d', mx, barY - sz * 0.54, sz, sz);
    const lit = checkedCnt >= day && st.motion.dailyBar.value >= dailyProgress(day, days) - 0.005;
    drawRoundedText(ctx, msg.daily.milestoneTick(day, i + 1), mx, barY + 21, {
      weight: 900, size: 11.5, color: lit ? '#12786c' : '#78553b',
    });
  }

  // Consecutive days, including the final partial week of longer months.
  const rows = Math.ceil(days / 7);
  const calTop = barY + 35;
  const ctaH = Math.max(42, m.h * 0.076);
  const ctaY = m.y + m.h - ctaH - m.h * 0.038;
  const calGap = 3;
  const cellW = innerW / 7;
  const cellH = Math.min(cellW * 0.88, (ctaY - calTop - 9 - calGap * (rows - 1)) / rows);
  const top = (calTop + ctaY - 9 - rows * cellH - (rows - 1) * calGap) / 2;
  for (let d = 1; d <= days; d++) {
    const cx = banX + ((d - 1) % 7 + 0.5) * cellW;
    const cy = top + Math.floor((d - 1) / 7) * (cellH + calGap) + cellH * 0.5;
    const isToday = d === dayNum;
    const stamped = checkedSet.has(d);
    const sprite = isToday ? 'cal_day_today_teal' : stamped ? 'cal_day_stamped_green' : 'cal_day_idle_cream';
    kit.drawContain(ctx, sprite, cx, cy, cellW - 2, cellH);
    drawRoundedText(ctx, String(d), cx, cy + 0.5, {
      weight: 900, size: Math.min(15, cellH * 0.48), color: isToday ? '#fffef8' : '#5a3d29',
    });
    if (stamped || isToday) {
      const size = cellH * 0.44;
      kit.drawContain(ctx, stamped ? 'icon_leaf_mint' : 'icon_crown_gold',
        cx + cellH * 0.38, cy - cellH * 0.31, size, size, 0.12);
    }
  }

  // Bottom CTA: 开始今日特调 (aspect-safe!)
  const ctaW = innerW * 0.84;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  kit.drawPill(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH, 0.28);
  kit.drawContain(ctx, 'icon_goal_cocktail', ctaX + 24, ctaY + ctaH * 0.45, ctaH * 0.96, ctaH * 0.80);
  drawRoundedText(ctx, st.progress.rounds[999] ? msg.daily.ctaResume : st.dailyPlayedToday ? msg.daily.ctaReplay : msg.daily.ctaStart, m.x + m.w * 0.54, ctaY + ctaH * 0.46, {
    weight: 900,
    size: Math.max(en ? 14.5 : 16, ctaH * (en ? 0.34 : 0.36)),
    color: '#fffef8',
    maxWidth: ctaW - 58,
  });
  hits.push({ id: 'start_daily', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U10: 本机战绩 ──
function drawU10Records(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const msg = getMessages();
  const en = isEn();
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const x = m.x + m.w * 0.055;
  const w = m.w * 0.89;
  const center = W / 2;
  const hdrY = m.y + m.h * 0.07;
  kit.drawContain(ctx, 'icon_trophy_shell', x + w * 0.10, hdrY, 44, 40);
  drawRoundedText(ctx, msg.records.title, x + w * 0.2, hdrY, {
    weight: 900, size: m.w * (en ? 0.060 : 0.068), color: '#5a3d29', align: 'left', maxWidth: w * 0.35,
  });
  const goals = milestones({ ...st, career: st.progress.career });
  const showGoals = st.progress.careerOpen;
  const tabX = x + w * .56;
  const tabW = w * .285;
  const tabH = m.h * .058;
  const tabLabel = showGoals ? msg.records.tabChapters : msg.records.tabAchievements;
  kit.drawPill(ctx, 'btn_cta_yellow_stripe', tabX, hdrY - tabH / 2, tabW, tabH, .3);
  drawRoundedText(ctx, tabLabel, tabX + tabW / 2, hdrY, {
    weight: 900, size: m.w * .038, color: '#744219', maxWidth: tabW - 12,
  });
  if (!showGoals && goals.some(g => g.ready)) {
    kit.drawContain(ctx, 'icon_milestone_gift_7d', tabX + tabW, hdrY - tabH * .35, 23, 23, .1);
  }
  hits.push({ id: 'career_toggle', x: tabX, y: hdrY - 21, w: tabW, h: 42 });

  const stripY = m.y + m.h * 0.126;
  const stripH = w * 128 / 560;
  kit.drawPill(ctx, 'strip_my_rank_yellow_stripe', x, stripY, w, stripH, 0.16);
  kit.drawContain(ctx, 'icon_player_avatar_hat', x + w * 0.115, stripY + stripH * 0.46, stripH * 0.83, stripH * 0.83, -0.08);
  drawRoundedText(ctx, msg.records.totalScore, x + w * 0.22, stripY + stripH * 0.46, {
    weight: 900, size: w * 0.048, color: '#7a4f28', align: 'left', maxWidth: w * 0.34,
  });
  drawRoundedText(ctx, fmtNum(st.totalScore), x + w * 0.92, stripY + stripH * 0.46, {
    weight: 900, size: w * 0.085, color: '#56351c', align: 'right', maxWidth: w * 0.46,
  });

  if (showGoals) {
    const colors = ['mint', 'peach', 'sky', 'yellow'] as const;
    const icons = ['icon_book_leaf', 'icon_goal_cocktail', 'icon_player_avatar_hat', 'icon_trophy_shell'] as const;
    const top = stripY + stripH + m.h * .014;
    const step = (m.y + m.h * .879 - top) / goals.length;
    for (const [index, goal] of goals.entries()) {
      const loc = localizedCareerTrack(goal.id);
      const y = top + index * step;
      const h = step - 7;
      const cy = y + h * .49;
      drawHorizontalWaveCard(ctx, x, y, w, h, colors[index]);
      kit.drawContain(ctx, icons[index], x + w * .095, cy, w * .15, h * .78, -.07);
      const labelX = x + w * .18;
      const labelW = w * .535;
      drawRoundedText(ctx, loc.title, labelX, y + h * .23, {
        weight: 900, size: w * (en ? .044 : .048), color: '#543824', align: 'left',
        maxWidth: Math.max(60, labelW - goal.stages * w * .05 - 6),
      });
      for (let s = 0; s < goal.stages; s++) {
        const tx = labelX + labelW - (goal.stages - s - .5) * w * .05;
        kit.drawContain(ctx, s < goal.tier ? 'icon_star_filled' : 'icon_star_empty', tx, y + h * .23, w * .047, w * .047);
      }
      drawRoundedText(ctx, loc.description, labelX, cy, {
        weight: 700, size: w * (en ? .034 : .036), color: '#6e4d36', maxWidth: labelW, align: 'left',
      });
      drawRoundedText(ctx, fmtNum(goal.count) + ' / ' + fmtNum(goal.goal), labelX, y + h * .77, {
        weight: 900, size: w * .041, color: '#126b60', maxWidth: labelW, align: 'left',
      });
      const bx = x + w * .742;
      const bw = w * .23;
      const bh = Math.min(40, h * .56);
      const label = goal.ready ? msg.records.btnClaim : goal.finished ? msg.records.btnDone
        : goal.id === 'guests' ? msg.records.btnServe : goal.id === 'tasting' ? msg.records.btnTaste : msg.records.btnPlay;
      if (goal.ready || !goal.finished) {
        kit.drawPill(ctx, goal.ready ? 'btn_cta_yellow_stripe' : 'pill_secondary_cream', bx, cy - bh / 2, bw, bh, .27);
        if (goal.ready) kit.drawContain(ctx, 'icon_milestone_gift_7d', bx + bw * .88, cy - bh * .4, 22, 22, .1);
        hits.push({ id: 'career_track', x, y, w, h, payload: goal.id });
      }
      drawRoundedText(ctx, label, bx + bw / 2, cy - 1, {
        weight: 900, size: w * (en ? .040 : .044), color: goal.ready ? '#744219' : '#246456', maxWidth: bw - 10,
      });
    }
    kit.drawContain(ctx, 'icon_supply_bag', x + w * .091, m.y + m.h * .919, 32, 34);
    drawRoundedText(ctx, msg.records.careerFooter, x + w * .555, m.y + m.h * .922, {
      weight: 800, size: w * (en ? .034 : .038), color: '#715034', maxWidth: w * .82,
    });
    return;
  }

  const perfect = st.allLevels.filter(l => st.levelStars[l.id] === 3).length;
  const stats = [
    [msg.records.statCleared, st.completedIds.size + ' / ' + TOTAL_LEVELS],
    [msg.records.statThreeStar, msg.records.threeStarCount(perfect)],
    [msg.records.statStars, st.totalStars + ' / ' + TOTAL_LEVELS * 3],
  ];
  const statsY = stripY + stripH + m.h * 0.021;
  stats.forEach(([label, value], i) => {
    const cx = x + w * (i + 0.5) / stats.length;
    drawRoundedText(ctx, label, cx, statsY, { weight: 800, size: w * 0.039, color: '#78553b', maxWidth: w * 0.30 });
    drawRoundedText(ctx, value, cx, statsY + m.h * 0.043, {
      weight: 900, size: w * 0.051, color: '#17786e', maxWidth: w * 0.30,
    });
  });

  const tabBottom = drawLevelTabs(ctx, kit, st, hits, m, m.y + m.h * 0.388);
  const listY = tabBottom + m.h * 0.016;
  const rowStep = m.h * 0.087;
  const themes = ['mint', 'sky', 'peach', 'yellow'] as const;
  for (let i = 0; i < 4; i++) {
    const chapterIdx = st.levelPage * 4 + i;
    const first = chapterIdx * 5 + 1;
    const y = listY + i * rowStep;
    const h = rowStep - 5;
    const cy = y + h * 0.48;
    let stars = 0;
    let passed = 0;
    for (let level = first; level < first + 5; level++) {
      if (st.completedIds.has(level)) passed++;
      stars += st.levelStars[level] ?? 0;
    }
    drawHorizontalWaveCard(ctx, x, y, w, h, themes[i]);
    drawRoundedText(ctx, localizedChapter(chapterIdx), x + w * 0.05, cy, {
      weight: 900, size: w * (en ? 0.042 : 0.046), color: '#5a3d29', align: 'left', maxWidth: w * 0.42,
    });
    drawRoundedText(ctx, msg.records.chapterPassed(passed), x + w * (en ? 0.56 : 0.49), cy, {
      weight: 800, size: w * 0.039, color: '#795839', maxWidth: w * 0.22,
    });
    kit.drawContain(ctx, stars ? 'icon_star_filled' : 'icon_star_empty', x + w * 0.737, cy, w * 0.079, w * 0.079);
    drawRoundedText(ctx, stars + ' / 15', x + w * 0.95, cy, {
      weight: 900, size: w * 0.042, color: '#5a3d29', align: 'right',
    });
  }
  drawRoundedText(ctx, msg.records.scoreRuleNote, center, m.y + m.h * 0.842, {
    weight: 700, size: w * (en ? 0.035 : 0.038), color: '#765338', maxWidth: w,
  });

  const ctaW = w * 0.82, ctaH = m.h * 0.085;
  const ctaX = center - ctaW / 2, ctaY = m.y + m.h * 0.876;
  st.motion.withButtonTransform(ctx, 'open_levels', center, ctaY + ctaH / 2, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH, 0.28);
    drawRoundedText(ctx, msg.records.ctaLevels, center, ctaY + ctaH * 0.46, {
      weight: 900, size: ctaH * 0.37, color: '#fffef8', maxWidth: ctaW - 24,
    });
  });
  hits.push({ id: 'open_levels', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

/** Paints cozy ACNH-matched mini postcards for Morning Dew & Lavender Dusk (matches NB3 weather_card_* framing!). */
function drawCustomWeatherPostcard(
  ctx: CanvasRenderingContext2D,
  id: WeatherId,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  const skyH = h * 0.58;
  const gSky = ctx.createLinearGradient(x, y, x, y + skyH);
  if (id === 'morning_dew') {
    gSky.addColorStop(0, '#78d4f4');
    gSky.addColorStop(0.55, '#c6f0f8');
    gSky.addColorStop(1, '#ffefd0');
  } else {
    gSky.addColorStop(0, '#726cc8');
    gSky.addColorStop(0.52, '#c894d8');
    gSky.addColorStop(1, '#ffc4ae');
  }
  ctx.fillStyle = gSky;
  ctx.fillRect(x, y, w, skyH);

  // Soft sunlit orb + glow
  const sx = id === 'morning_dew' ? x + w * 0.32 : x + w * 0.68;
  const sy = y + skyH * (id === 'morning_dew' ? 0.56 : 0.72);
  const orbR = h * 0.16;
  const gOrb = ctx.createRadialGradient(sx, sy, orbR * 0.2, sx, sy, orbR * 2.4);
  gOrb.addColorStop(0, id === 'morning_dew' ? 'rgba(255,250,214,0.98)' : 'rgba(255,204,158,0.95)');
  gOrb.addColorStop(0.5, id === 'morning_dew' ? 'rgba(255,244,196,0.42)' : 'rgba(255,168,148,0.38)');
  gOrb.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gOrb;
  ctx.fillRect(x, y, w, skyH);
  ctx.fillStyle = id === 'morning_dew' ? '#fffbe0' : '#ffcf9e';
  ctx.beginPath();
  ctx.arc(sx, sy, orbR, 0, Math.PI * 2);
  ctx.fill();

  // Puffy flat-bottomed ACNH clouds
  ctx.fillStyle = id === 'morning_dew' ? 'rgba(255,254,248,0.92)' : 'rgba(255,222,232,0.88)';
  for (const [cx, cy, cr] of [
    [x + w * 0.68, y + skyH * 0.36, h * 0.11],
    [x + w * 0.78, y + skyH * 0.38, h * 0.09],
    [x + w * 0.22, y + skyH * 0.30, h * 0.08],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  if (id === 'lavender_dusk') {
    // Twinkling first evening stars
    ctx.fillStyle = '#fff9d6';
    for (const [px, py, pr] of [
      [x + w * 0.18, y + skyH * 0.24, 1.8],
      [x + w * 0.44, y + skyH * 0.18, 2.1],
      [x + w * 0.84, y + skyH * 0.22, 1.6],
    ]) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sparkling lagoon sea + sandy shore
  const seaY = y + skyH;
  const seaH = h - skyH;
  const gSea = ctx.createLinearGradient(x, seaY, x, y + h);
  if (id === 'morning_dew') {
    gSea.addColorStop(0, '#5ad0dc');
    gSea.addColorStop(0.65, '#8eead8');
    gSea.addColorStop(1, '#f7e6c4');
  } else {
    gSea.addColorStop(0, '#5c66a8');
    gSea.addColorStop(0.62, '#8b7cb8');
    gSea.addColorStop(1, '#e6bda4');
  }
  ctx.fillStyle = gSea;
  ctx.fillRect(x, seaY, w, seaH);

  // Shimmer streaks & tiny foreground islet mounds
  ctx.fillStyle = id === 'morning_dew' ? 'rgba(255,253,234,0.72)' : 'rgba(255,204,174,0.68)';
  ctx.fillRect(sx - w * 0.09, seaY + seaH * 0.18, w * 0.18, 2.2);
  ctx.fillRect(sx - w * 0.06, seaY + seaH * 0.42, w * 0.12, 1.8);

  // Twin side green headlands framing the bay
  ctx.fillStyle = id === 'morning_dew' ? '#66c96e' : '#586a76';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.08, seaY + seaH * 0.12, w * 0.20, h * 0.13, 0, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + w * 0.92, seaY + seaH * 0.14, w * 0.18, h * 0.11, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

/** Paints crisp miniature preview thumbnails for our Seaside Vistas in U11 Tab 2! */
function drawVistaMiniPreview(
  ctx: CanvasRenderingContext2D,
  id: VistaThemeId,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  const hor = y + h * 0.56;
  const gSky = ctx.createLinearGradient(x, y, x, hor);
  if (id === 'palm_cove') {
    gSky.addColorStop(0, '#62c4fb');
    gSky.addColorStop(1, '#d8f6ff');
  } else if (id === 'sakura_lighthouse') {
    gSky.addColorStop(0, '#72cbf8');
    gSky.addColorStop(0.65, '#ffe0e8');
    gSky.addColorStop(1, '#fff2dc');
  } else {
    gSky.addColorStop(0, '#5ec2f7');
    gSky.addColorStop(0.65, '#b6eefc');
    gSky.addColorStop(1, '#e8fbfa');
  }
  ctx.fillStyle = gSky;
  ctx.fillRect(x, y, w, h * 0.58);

  const gSea = ctx.createLinearGradient(x, hor, x, y + h);
  gSea.addColorStop(0, id === 'sakura_lighthouse' ? '#58c9dc' : '#4cc6dc');
  gSea.addColorStop(0.7, '#8bece0');
  gSea.addColorStop(1, '#f6e1b8');
  ctx.fillStyle = gSea;
  ctx.fillRect(x, hor, w, h - (hor - y));

  // Green coastal island headlands
  ctx.fillStyle = '#d99a64';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.16, hor + h * 0.10, w * 0.24, h * 0.14, 0, Math.PI, 0);
  ctx.ellipse(x + w * 0.84, hor + h * 0.10, w * 0.24, h * 0.14, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#6ad062';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.16, hor + h * 0.04, w * 0.22, h * 0.10, 0, Math.PI, 0);
  ctx.ellipse(x + w * 0.84, hor + h * 0.04, w * 0.22, h * 0.10, 0, Math.PI, 0);
  ctx.fill();

  if (id === 'palm_cove') {
    // Classic palm silhouette + pastel sailboat
    ctx.strokeStyle = '#9a6840';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, hor);
    ctx.quadraticCurveTo(x + w * 0.22, hor - h * 0.20, x + w * 0.25, hor - h * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#4eb849';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.ellipse(x + w * 0.25 + k * 6, hor - h * 0.34 + Math.abs(k) * 2.5, 9, 3.2, k * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sailboat
    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.56, hor + 4);
    ctx.lineTo(x + w * 0.56, hor - 14);
    ctx.lineTo(x + w * 0.67, hor + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f28c6e';
    ctx.beginPath();
    ctx.roundRect(x + w * 0.50, hor + 4, w * 0.20, 5, 2.5);
    ctx.fill();
  } else if (id === 'sakura_lighthouse') {
    // Coral-cream striped lighthouse on right headland + pink sakura trees on left!
    ctx.fillStyle = '#ff9cb8';
    ctx.beginPath();
    ctx.arc(x + w * 0.18, hor - h * 0.18, h * 0.16, 0, Math.PI * 2);
    ctx.arc(x + w * 0.28, hor - h * 0.14, h * 0.13, 0, Math.PI * 2);
    ctx.fill();
    // Wooden pier
    ctx.fillStyle = '#c88e56';
    ctx.fillRect(x + w * 0.34, hor + h * 0.14, w * 0.28, 4.5);
    // Striped Lighthouse
    const lx = x + w * 0.78;
    const ly = hor + h * 0.02;
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly);
    ctx.lineTo(lx - 4.5, ly - 24);
    ctx.lineTo(lx + 4.5, ly - 24);
    ctx.lineTo(lx + 7, ly);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f06a5a';
    ctx.fillRect(lx - 6, ly - 8, 12, 4.5);
    ctx.fillRect(lx - 5.2, ly - 17, 10.4, 4.2);
    ctx.beginPath();
    ctx.arc(lx, ly - 25, 5.2, Math.PI, 0);
    ctx.fill();
    // Warm beacon glow
    ctx.fillStyle = 'rgba(255, 240, 150, 0.85)';
    ctx.beginPath();
    ctx.arc(lx, ly - 22, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bamboo_cove') {
    ctx.translate(x, y);
    ctx.scale(w / 100, h / 58);
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = '#639e42';
      ctx.beginPath();
      ctx.moveTo(6+i*6,34);
      ctx.lineTo(i*8+2,4+i*3);
      ctx.stroke();
      ctx.fillStyle = '#75b842';
      for (const s of [-1,1]) {
        ctx.beginPath();
        ctx.ellipse(i*8+2+4*s,8+i*3,7,2.7,s*.45,0,2*Math.PI);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#9c572f';
    ctx.beginPath();
    ctx.arc(22,31,12,0,2*Math.PI);
    for (let i=0; i<8; i++) {
      ctx.moveTo(22,31);
      ctx.lineTo(22+12*Math.sin(i*Math.PI/4),31+12*Math.cos(i*Math.PI/4));
    }
    ctx.stroke();
    ctx.fillStyle = '#bc4822';
    ctx.fillRect(63,22,26,16);
    ctx.fillStyle = '#ffdf84';
    ctx.beginPath();
    ctx.arc(76,30,6,0,2*Math.PI);
    ctx.fill();
    ctx.fillStyle = '#167973';
    ctx.beginPath();
    ctx.moveTo(54,21);
    ctx.quadraticCurveTo(67,20,76,6);
    ctx.quadraticCurveTo(85,20,98,21);
    ctx.quadraticCurveTo(75,27,54,21);
    ctx.fill();
  } else {
    // Coral Windmill Cottage on left + terracotta sea-arch on right + hot-air balloon!
    const wx = x + w * 0.22;
    const wy = hor + h * 0.02;
    ctx.fillStyle = '#fff6e4';
    ctx.fillRect(wx - 8, wy - 18, 16, 18);
    ctx.fillStyle = '#38bfb4';
    ctx.beginPath();
    ctx.arc(wx, wy - 18, 9, Math.PI, 0);
    ctx.fill();
    // Windmill blades
    ctx.strokeStyle = '#c98548';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(wx - 11, wy - 20);
    ctx.lineTo(wx + 11, wy - 6);
    ctx.moveTo(wx + 11, wy - 20);
    ctx.lineTo(wx - 11, wy - 6);
    ctx.stroke();
    // Terracotta arch on right
    ctx.strokeStyle = '#e08b60';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x + w * 0.78, hor + 5, 11, Math.PI, 0);
    ctx.stroke();
    // Pastel hot-air balloon
    ctx.fillStyle = '#ff9282';
    ctx.beginPath();
    ctx.arc(x + w * 0.56, y + h * 0.26, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe278';
    ctx.fillRect(x + w * 0.54, y + h * 0.20, 4, 12);
  }
  ctx.restore();
}

const TRAY_RIM: Record<TableThemeId, string> = {
  honey_wood: '#429c90', mosaic_tile: '#408693', white_driftwood: '#76aebc', rattan_linen: '#b47e48',
};

/** The same partially filled six-seat tray on every surface makes the finishes easy to compare. */
function drawTableSwatchPreview(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, id: TableThemeId, locked: boolean,
  x: number, y: number, w: number, h: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (id === 'honey_wood' || id === 'white_driftwood') {
    const slats = id === 'honey_wood'
      ? ['#eab983', '#dba570', '#efc596'] : ['#ece5da', '#d6e3e8', '#e6dfd3', '#d0dfe6'];
    const ph = h / slats.length;
    ctx.fillStyle = '#b89b7a';
    ctx.fillRect(0, 0, w, h);
    slats.forEach((color, i) => {
      const top = ph * i;
      ctx.fillStyle = color;
      ctx.fillRect(0, top, w, ph - 1);
      ctx.fillStyle = 'rgba(255,248,222,.4)';
      ctx.fillRect(0, top, w, 1);
      ctx.strokeStyle = 'rgba(121,79,46,.12)';
      for (let j = 1; j <= 3; j++) {
        const gy = top + j * ph / 4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * .24, gy - i * 3, w * .61, gy + j * 3, w, gy - 1);
        ctx.stroke();
      }
    });
  } else {
    const tile = id === 'mosaic_tile';
    const palette = ['#529fa2', '#ece2d0', '#438396', '#d88e72', '#7ab8b2', '#dfd2be'];
    const cols = tile ? 6 : 10, rows = tile ? 4 : 6;
    const cw = w / cols, ch = h / rows;
    ctx.fillStyle = tile ? '#eee4d1' : '#ba874c';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cross = (r + c) % 2 === 0;
        const left = c * cw, top = r * ch;
        roundRectPath(ctx, left + .75, top + .75, cw - 1.5, ch - 1.5, tile ? 3 : 1.5);
        ctx.fillStyle = tile ? palette[(r * 3 + c * 2) % palette.length] : cross ? '#eaca94' : '#d9aa72';
        ctx.fill();
        ctx.fillStyle = 'rgba(255,249,211,.4)';
        if (tile) ctx.fillRect(left + 3, top + 2, cw - 6, 1.2);
        else if (cross) ctx.fillRect(left + cw * .45, top + 1, 1, ch - 2);
        else ctx.fillRect(left + 1, top + ch * .45, cw - 2, 1);
      }
    }
  }

  const room = locked ? h - 27 : h;
  const th = Math.min(room * .73, w * .38);
  const tw = th * 1.63;
  ctx.translate(w / 2, room * .54);
  ctx.rotate(-.05);
  ctx.shadowColor = 'rgba(69,35,14,.35)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 3;
  roundRectPath(ctx, -tw / 2, -th / 2, tw, th, th * .22);
  ctx.fillStyle = id === 'rattan_linen' ? '#f4ecd8' : '#fffaf0';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = TRAY_RIM[id];
  ctx.lineWidth = 2;
  ctx.stroke();
  const radius = th * .18;
  for (let n = 0; n < 6; n++) {
    const sx = (n % 3 - 1) * tw * .29;
    const sy = (n < 3 ? -1 : 1) * th * .215;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#eddfcf';
    ctx.fill();
    if (n < 3) kit.drawContain(ctx, 'sku_berry_cake', sx, sy - radius * .32, radius * 2.55, radius * 2.55);
  }
  ctx.restore();
}

// ── U11: 海边装扮与点唱机 ──
function drawCollectionCard(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, selected: boolean, locked = false,
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, Math.min(14, h / 3));
  ctx.fillStyle = selected ? '#ecfbf4' : locked ? '#fff8e9' : '#fffdf7';
  ctx.shadowColor = 'rgba(84, 50, 29, .14)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = selected ? 2.5 : 1.25;
  ctx.strokeStyle = selected ? '#27ad9a' : '#ead7b7';
  ctx.stroke();
  ctx.restore();
}

/** Fit the picture under an existing clip, keeping the original postcard proportions. */
function drawPostcard(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, image: BrimSpriteId,
  x: number, y: number, w: number, h: number,
): boolean {
  if (!kit.get(image)) return false;
  // Weather cards include a cream caption band. Only crop the picture above it.
  const weather = image.startsWith('weather_card_');
  const width = weather ? Math.max(w / .9, h * kit.aspect(image) / .69) : Math.max(w, h * kit.aspect(image));
  kit.drawFitWidth(ctx, image, x + w / 2, y + h / 2, width, weather ? .41 : .5);
  return true;
}

function drawBrassLock(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 18, size / 18);
  ctx.strokeStyle = '#88572d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-4.6, 0);
  ctx.arc(0, -3, 4.6, Math.PI, Math.PI * 2);
  ctx.lineTo(4.6, 0);
  ctx.stroke();
  roundRectPath(ctx, -7, -2, 14, 10, 3);
  ctx.lineWidth = 1.3;
  ctx.fillStyle = '#ffd476';
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, -1.2, .6, 2.4, 4.5, 1.2);
  ctx.fillStyle = '#88572d';
  ctx.fill();
  ctx.restore();
}

/** A miniature numbered record with grooves and a coloured paper label. */
function drawVinylDisc(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, index: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  const groove = ctx.createLinearGradient(-16, -14, 16, 14);
  groove.addColorStop(0, '#2e3445');
  groove.addColorStop(.37, '#616076');
  groove.addColorStop(.54, '#373448');
  groove.addColorStop(1, '#222737');
  ctx.fillStyle = groove;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = .9;
  ctx.strokeStyle = 'rgba(255,255,255,.23)';
  for (const r of [14, 17]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = ['#83e3ca', '#ffb499', '#ccc7ff', '#ffda7c', '#99dbf4'][index] ?? '#ffda7c';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  drawRoundedText(ctx, String(index + 1), 0, 0, { size: 14, weight: 900, color: '#45343d' });
  ctx.restore();
}

function drawU11Jukebox(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const msg = getMessages();
  const en = isEn();
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.062;

  drawRoundedText(ctx, msg.jukebox.title, m.x + m.w * 0.46, hdrY, {
    weight: 900,
    size: Math.max(19, m.w * 0.058),
    color: '#5a3d29',
    maxWidth: m.w * 0.68,
  });

  const pad = m.w * .056;
  const x = m.x + pad;
  const w = m.w - 2 * pad;
  const right = x + w;
  const center = W / 2;
  const music = st.jukeboxTab === 'music';
  const available = (level: number) => isUnlocked(st.completedIds, level);
  const tabs: { id: JukeboxTab; label: string; levels?: number[] }[] = [
    { id: 'weather', label: msg.jukebox.tabWeather },
    { id: 'vista', label: msg.jukebox.tabVista, levels: VISTA_CARDS.map(c => VISTA_LEVELS[c.id]) },
    { id: 'table', label: msg.jukebox.tabTable, levels: TABLE_CARDS.map(c => TABLE_LEVELS[c.id]) },
    { id: 'music', label: msg.jukebox.tabMusic, levels: TRACKS.map(c => c.level) },
  ];
  const tabY = m.y + m.h * .115;
  const tabH = Math.max(32, m.h * .061);
  const segW = (w - 6) / tabs.length;
  ctx.save();
  roundRectPath(ctx, x, tabY, w, tabH, tabH / 2);
  ctx.fillStyle = '#f2e2c2';
  ctx.fill();
  ctx.strokeStyle = '#e5d1ac';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  tabs.forEach(({ id, label, levels }, i) => {
    const tx = x + 3 + i * segW;
    const ty = tabY + 3;
    const th = tabH - 6;
    const active = st.jukeboxTab === id;
    const tabCenter = tx + segW / 2;
    st.motion.withButtonTransform(ctx, 'jukebox_tab:' + id, tabCenter, tabY + tabH / 2, () => {
      if (active) {
        ctx.save();
        roundRectPath(ctx, tx, ty, segW, th, th / 2);
        ctx.fillStyle = '#188d80';
        ctx.shadowColor = 'rgba(42, 146, 132, .25)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        ctx.fill();
        ctx.restore();
      }
      drawRoundedText(ctx, label, tabCenter - (levels ? segW * (en ? .16 : .145) : 0), tabY + tabH / 2, {
        weight: 900, size: Math.min(en ? 12.2 : 14, segW * (en ? .16 : .178)), color: active ? '#fffef8' : '#67462e',
        maxWidth: levels ? segW * .54 : segW - 10,
      });
      if (levels) {
        drawRoundedText(ctx, levels.filter(available).length + '/' + levels.length, tabCenter + segW * (en ? .24 : .195), tabY + tabH / 2, {
          weight: 800, size: Math.min(en ? 10.5 : 11.5, segW * .145), color: active ? '#ddfff0' : '#89643f',
          maxWidth: segW * .34,
        });
      }
    });
    hits.push({ id: 'jukebox_tab', x: tx, y: tabY - 3, w: segW, h: tabH + 6, payload: id });
  });

  // Reserve a stable footprint for the player and the return button across all tabs.
  const ctaH = Math.max(42, m.h * .075);
  const ctaW = w * .78;
  const ctaX = center - ctaW / 2;
  const ctaY = m.y + m.h * .968 - ctaH;
  const footH = Math.max(30, m.h * .055);
  const footY = ctaY - footH - m.h * .014;
  const jbH = w / kit.aspect('jukebox_player_bar_blank');
  const jbY = footY - jbH - m.h * .012;
  const contentTop = tabY + tabH + m.h * .019;
  const contentH = jbY - contentTop - m.h * (music ? .018 : .048);
  const quiet = st.muted || st.bgmVolume <= .01;
  const status = quiet ? msg.jukebox.muted : msg.playback[st.musicState];
  const retry = !quiet && st.musicState === 'failed';
  const card = (
    id: string, payload: string | number, left: number, top: number, width: number, height: number,
    selected: boolean, locked: boolean, draw: () => void,
  ) => {
    st.motion.withButtonTransform(ctx, id + ':' + payload, left + width / 2, top + height / 2, () => {
      drawCollectionCard(ctx, left, top, width, height, selected, locked);
      draw();
    });
    // Keep locked entries interactive so the player can ask how to earn them.
    hits.push({ id, payload, x: left, y: top, w: width, h: height });
  };

  if (music) {
    const gap = Math.min(7, contentH * .021);
    const rowH = (contentH - gap * (TRACKS.length - 1)) / TRACKS.length;
    TRACKS.forEach(({ level }, index) => {
      const top = contentTop + index * (rowH + gap);
      const cy = top + rowH / 2;
      const locked = !available(level);
      const active = !locked && st.trackIdx === index;
      card('set_track', index, x, top, w, rowH, active, locked, () => {
        const discSize = Math.min(rowH - 8, w * .133);
        drawVinylDisc(ctx, x + 8 + discSize / 2, cy, discSize, index);
        const titleX = x + discSize + 18;
        const labelW = Math.min(100, w * .336);
        const labelX = right - labelW - 6;
        drawRoundedText(ctx, localizedTrackTitle(index), titleX, cy, {
          weight: 900, size: Math.min(15.5, w * .048), color: active ? '#106e64' : '#563922',
          maxWidth: labelX - titleX - 6, align: 'left',
        });
        if (locked) {
          drawBrassLock(ctx, labelX + 9, cy, 16);
          drawRoundedText(ctx, msg.jukebox.unlockAtLevel(level), right - 12, cy, {
            weight: 800, size: Math.min(11.8, w * .038), color: '#80502d', align: 'right', maxWidth: labelW - 25,
          });
        } else {
          const badgeH = Math.min(27, rowH * .58);
          const badgeW = Math.min(labelW - 10, badgeH * 3.2);
          const badgeX = right - badgeW - 10;
          ctx.save();
          roundRectPath(ctx, badgeX, cy - badgeH / 2, badgeW, badgeH, badgeH / 2);
          ctx.fillStyle = active ? (retry ? '#b64f35' : '#188778') : '#fbe7b4';
          ctx.fill();
          ctx.restore();
          drawRoundedText(ctx, active ? (retry ? msg.jukebox.retry : status) : msg.jukebox.playTrack, badgeX + badgeW / 2, cy, {
            weight: 900, size: Math.min(12, badgeH * .53), color: active ? '#fffef8' : '#734622', maxWidth: badgeW - 8,
          });
        }
      });
    });
  } else if (st.jukeboxTab === 'vista') {
    const gap = m.h * .013;
    const cardH = (contentH - gap * (VISTA_CARDS.length - 1)) / VISTA_CARDS.length;
    VISTA_CARDS.forEach(({ id, sprite }, i) => {
      const v = localizedVista(id);
      const y = contentTop + i * (cardH + gap);
      const level = VISTA_LEVELS[id];
      const locked = !available(level);
      const active = st.vistaTheme === id && !locked;
      card('set_vista', id, x, y, w, cardH, active, locked, () => {
        const thumbH = cardH - 10;
        const thumbW = Math.min(w * .36, thumbH * 1.91);
        const tx = x + 6;
        const ty = y + 5;
        ctx.save();
        roundRectPath(ctx, tx, ty, thumbW, thumbH, 8);
        ctx.clip();
        if (!drawPostcard(ctx, kit, sprite, tx, ty, thumbW, thumbH)) {
          drawVistaMiniPreview(ctx, id, tx, ty, thumbW, thumbH);
        }
        ctx.restore();
        const textX = tx + thumbW + 12;
        const textMaxW = right - textX - 34;
        drawRoundedText(ctx, v.label, textX, y + cardH * .34, {
          weight: 900, size: Math.max(13.5, m.w * .042), color: active ? '#106e64' : '#563922',
          align: 'left', maxWidth: textMaxW,
        });
        drawRoundedText(ctx, locked ? msg.jukebox.unlockAtLevel(level) : v.sub, textX, y + cardH * .7, {
          weight: 700, size: Math.max(11.2, m.w * .033), color: locked ? '#80502d' : '#785a43',
          align: 'left', maxWidth: textMaxW,
        });
        if (locked) drawBrassLock(ctx, right - 20, y + cardH / 2, 20);
        if (active) kit.drawContain(ctx, 'icon_check_green', right - 20, y + cardH / 2, 23, 23);
      });
    });
  } else {
    const weather = st.jukeboxTab === 'weather';
    const cols = weather ? 3 : 2;
    const gap = Math.max(8, w * .03);
    const cardW = (w - gap * (cols - 1)) / cols;
    const cardH = (contentH - gap) / 2;
    const entries = weather ? WEATHER_CARDS : TABLE_CARDS;
    entries.forEach((entry, i) => {
      const left = x + (i % cols) * (cardW + gap);
      const top = contentTop + Math.floor(i / cols) * (cardH + gap);
      const level = 'sprite' in entry ? 0 : TABLE_LEVELS[entry.id];
      const locked = !available(level);
      const active = !locked && entry.id === (weather ? st.weather : st.tableTheme);
      const cardLabel = 'sprite' in entry ? localizedWeather(entry.id).label : localizedTable(entry.id);
      card(weather ? 'set_weather' : 'set_table', entry.id, left, top, cardW, cardH, active, locked, () => {
        const px = left + 5;
        const py = top + 5;
        const pw = cardW - 10;
        const labelH = Math.max(22, cardH * .246);
        const ph = cardH - labelH - 6;
        ctx.save();
        roundRectPath(ctx, px, py, pw, ph, 8);
        ctx.clip();
        if ('sprite' in entry) {
          if (!drawPostcard(ctx, kit, entry.sprite, px, py, pw, ph)) {
            drawCustomWeatherPostcard(ctx, entry.id, px, py, pw, ph);
          }
        } else drawTableSwatchPreview(ctx, kit, entry.id, locked, px, py, pw, ph);
        ctx.restore();
        drawRoundedText(ctx, cardLabel, left + cardW / 2, py + ph + labelH * .5, {
          weight: 900, size: Math.min(en ? 13 : 14.5, cardW * .132), color: active ? '#106e64' : '#563922',
          maxWidth: cardW - 10,
        });
        if (locked) {
          const badgeW = Math.min(pw - 8, 116);
          const bx = left + (cardW - badgeW) / 2;
          const by = py + ph - 28;
          ctx.save();
          roundRectPath(ctx, bx, by, badgeW, 23, 12);
          ctx.fillStyle = 'rgba(255,248,226,.96)';
          ctx.fill();
          ctx.restore();
          drawBrassLock(ctx, bx + 14, by + 11.5, 15);
          drawRoundedText(ctx, msg.jukebox.unlockAtLevel(level), bx + badgeW / 2 + 8, by + 11.5, {
            weight: 800, size: 11.8, color: '#72431f', maxWidth: badgeW - 29,
          });
        }
        if (active) kit.drawContain(ctx, 'icon_check_green', left + cardW - 7, top + 6, 22, 22);
      });
    });
  }

  if (!music) {
    const tip = st.jukeboxTab === 'weather'
      ? st.autoWeather ? msg.jukebox.tipAutoWeather : msg.jukebox.tipFixedAmbience
      : st.returnScreen === 'lobby' ? msg.jukebox.tipLobbyVista : msg.jukebox.tipGameplayVista;
    drawRoundedText(ctx, tip, center, jbY - m.h * .024, {
      weight: 700, size: Math.min(12.5, w * .038), color: '#7b593f', maxWidth: w,
    });
  }

  // The existing turntable artwork has two printed arrows and a blank label in the middle.
  kit.drawFitWidth(ctx, 'jukebox_player_bar_blank', center, jbY, w, 0);
  const textCx = x + w * .62;
  drawRoundedText(ctx, localizedTrackTitle(st.trackIdx), textCx, jbY + jbH * .307, {
    weight: 900, size: Math.min(14.5, w * .045), color: '#563922', maxWidth: w * .43,
  });
  const statW = w * .26;
  const statH = Math.min(20, jbH * .29);
  const statY = jbY + jbH * .49;
  const statAction = retry ? 'set_track:' + st.trackIdx : 'toggle_mute';
  st.motion.withButtonTransform(ctx, statAction, textCx, statY + statH / 2, () => {
    ctx.save();
    roundRectPath(ctx, textCx - statW / 2, statY, statW, statH, statH / 2);
    ctx.fillStyle = retry ? '#b64f35' : quiet ? '#846344' : '#167d70';
    ctx.fill();
    ctx.restore();
    drawRoundedText(ctx, retry ? msg.jukebox.playbackFailedRetry : status, textCx, statY + statH / 2, {
      weight: 800, size: Math.min(11.5, statH * .57), color: '#fffef8', maxWidth: statW - 8,
    });
  });
  hits.push({ id: 'track_prev', x: x + w * .26, y: jbY, w: w * .16, h: jbH });
  hits.push({ id: retry ? 'set_track' : 'toggle_mute', payload: retry ? st.trackIdx : undefined,
    x: x + w * .43, y: jbY, w: w * .38, h: jbH });
  hits.push({ id: 'track_next', x: x + w * .82, y: jbY, w: w * .18, h: jbH });

  ctx.save();
  roundRectPath(ctx, x, footY, w, footH, footH / 2);
  ctx.fillStyle = '#f5e7c9';
  ctx.fill();
  ctx.restore();
  const footCenter = footY + footH / 2;
  if (music) {
    const onlyOne = TRACKS.filter(t => available(t.level)).length === 1;
    const next = TRACKS.find(t => !available(t.level));
    const hint = quiet ? msg.jukebox.hintMuted
      : retry ? msg.jukebox.hintRetry
      : onlyOne && next ? msg.jukebox.hintFirstUnlock(next.level)
      : st.musicState === 'playing' ? msg.jukebox.hintPlaying : msg.jukebox.hintTapVinyl;
    drawRoundedText(ctx, hint, center, footCenter, {
      weight: 800, size: Math.min(en ? 12.2 : 13, w * .04), color: '#6d4b2e', maxWidth: w - 18,
    });
  } else {
    drawRoundedText(ctx, msg.jukebox.autoFollowLabel, x + 14, footCenter, {
      weight: 800, size: Math.min(en ? 12.2 : 13, w * .041), color: '#5a3d29', align: 'left', maxWidth: w - 82,
    });
    const swW = Math.min(49, w * .164);
    const swH = swW / kit.aspect('toggle_switch_on_teal');
    drawToggleSwitch(ctx, kit, right - swW - 8, footCenter - swH / 2, swW, swH, st.autoAmbience);
    hits.push({ id: 'toggle_auto_weather', x, y: footY - 3, w, h: footH + 6 });
  }

  st.motion.withButtonTransform(ctx, 'close_modal', center, ctaY + ctaH / 2, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH, .28);
    drawRoundedText(ctx, st.returnScreen === 'gameplay' ? msg.jukebox.backGameplay : msg.jukebox.backLobby, center, ctaY + ctaH * .46, {
      weight: 900, size: Math.max(15.5, ctaH * .36), color: '#fffef8', maxWidth: ctaW - 24,
    });
  });
  hits.push({ id: 'close_modal', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U13: 营业暂停 (NookPhone Pause & Settings) ──
function drawU13PauseNookPhone(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const ent = st.motion.getModalEntrance();
  drawModalScrim(ctx, W, H, 0.36 * ent.alpha);

  // Lock strictly to panel_nookphone_pebble native 1264x2209 aspect ratio (0.5722) — ZERO squash!
  // Cap height gently on short screens (e.g. 375x667) so bottom clears the 4 tool pebbles cleanly.
  const isShort = H < 720;
  const maxW = Math.min(W * 0.84, 344);
  const maxH = Math.min(isShort ? H * 0.77 : H * 0.86, Math.max(380, H - safe.top - safe.bottom - 44));
  const { w: phW, h: phH } = fitAspectRect(maxW, maxH, 1264 / 2209);
  const phX = (W - phW) * 0.5;
  const phY = safe.top + (H - safe.top - safe.bottom - phH) * (isShort ? 0.34 : 0.48);

  ctx.save();
  ctx.globalAlpha = ent.alpha;
  ctx.translate(W * 0.5, phY + phH * 0.5 + ent.offsetY);
  ctx.scale(ent.scaleX, ent.scaleY);
  ctx.translate(-W * 0.5, -(phY + phH * 0.5));
  kit.draw(ctx, 'panel_nookphone_pebble', phX, phY, phW, phH);

  // Top NookPhone Status Bar: live HH:MM + close X
  const msg = getMessages();
  const en = isEn();
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  drawRoundedText(ctx, st.progress.storageFailed ? msg.pause.storageUnavailable : hhmm, W * 0.5, phY + phH * 0.068, {
    weight: 800,
    size: Math.max(12, phW * 0.042),
    color: st.progress.storageFailed ? '#b44f3b' : '#957150',
  });
  const closeS = Math.max(28, phW * 0.102);
  const closeX = phX + phW - closeS - phW * 0.072;
  const closeY = phY + phH * 0.044;
  st.motion.withButtonTransform(ctx, 'close_modal', closeX + closeS * 0.5, closeY + closeS * 0.5, () => {
    kit.draw(ctx, 'btn_close_x', closeX, closeY, closeS, closeS);
  });
  hits.push({ id: 'close_modal', x: closeX - 8, y: closeY - 8, w: closeS + 16, h: closeS + 16 });

  if (__DEV__ && IS_DEV_BUILD && msg.tuning) {
    const gmLabel = msg.tuning.ariaLabel;
    const gmX = phX + phW * 0.075;
    const gmW = Math.min(phW * 0.31, Math.max(68, phW * 0.26));
    const gmH = Math.max(24, phH * 0.05);
    const gmCy = phY + phH * 0.068;
    st.motion.withButtonTransform(ctx, 'open_gm', gmX + gmW / 2, gmCy, () => {
      kit.drawPill(ctx, 'pill_setting_value_beige', gmX, gmCy - gmH / 2, gmW, gmH, 0.34);
      drawRoundedText(ctx, gmLabel, gmX + gmW / 2, gmCy, {
        weight: 800, size: Math.max(11, phW * 0.036), color: '#2d7768', maxWidth: gmW - 10,
      });
    });
    hits.push({ id: 'open_gm', x: gmX - 4, y: gmCy - gmH / 2 - 6, w: gmW + 8, h: gmH + 12 });
  }

  const fromGameplay = st.returnScreen === 'gameplay';
  const chIdx = Math.min(CHAPTER_THEMES.length - 1, Math.floor((st.level.id - 1) / 5));
  const chName = localizedChapter(chIdx);
  drawRoundedText(ctx, fromGameplay ? msg.pause.titleGameplay : msg.pause.titleLobby, W * 0.5, phY + phH * 0.142, {
    weight: 900,
    size: Math.max(21, phW * 0.086),
    color: '#5a3d29',
  });
  drawRoundedText(
    ctx,
    fromGameplay
      ? (st.level.visit || st.level.tasting ? localizedLevelTitle(st.level) : st.level.id === 999 ? msg.pause.subtitleDaily : msg.pause.subtitleLevel(st.level.id, chName))
      : msg.brand.subtitle,
    W * 0.5,
    phY + phH * 0.192,
    { weight: 700, size: Math.max(12, phW * 0.040), color: '#9c7c60', maxWidth: phW * 0.78 },
  );

  // Dashed divider
  const padX = phW * 0.105;
  const innerW = phW - padX * 2;
  const divY = phY + phH * 0.228;
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 154, 118, 0.42)';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(phX + padX, divY);
  ctx.lineTo(phX + phW - padX, divY);
  ctx.stroke();
  ctx.restore();

  // Interactive Smooth Spring Volume Sliders (BGM + SFX)
  const drawSliderRow = (
    hitId: string,
    label: string,
    smoothVal: number,
    targetVal: number,
    yTop: number,
  ) => {
    const pct = Math.round(targetVal * 100);
    const clampedSmooth = Math.max(0, Math.min(1, smoothVal));
    const labelSz = Math.max(12, phW * 0.043);
    drawRoundedText(ctx, label, phX + padX, yTop, {
      weight: 800,
      size: labelSz,
      color: '#5a3d29',
      align: 'left',
      maxWidth: innerW - 44,
    });
    drawRoundedText(ctx, `${pct}%`, phX + phW - padX, yTop, {
      weight: 800,
      size: labelSz,
      color: '#6b4d37',
      align: 'right',
    });

    const trY = yTop + phH * 0.028;
    const trH = Math.max(11.5, phH * 0.023);
    drawStripedProgress(ctx, kit, phX + padX, trY, innerW, trH, clampedSmooth);
    const kx = phX + padX + Math.max(10, Math.min(innerW - 10, innerW * clampedSmooth));
    const movingBoost = Math.abs(targetVal - clampedSmooth) > 0.01 ? 1.12 : 1.0;
    ctx.save();
    ctx.translate(kx, trY + trH * 0.5);
    ctx.scale(movingBoost, movingBoost);
    ctx.fillStyle = '#fffdf7';
    ctx.shadowColor = 'rgba(72, 50, 32, 0.24)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.arc(0, 0, trH * 0.90, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#e8d5b8';
    ctx.stroke();
    ctx.restore();

    hits.push({
      id: hitId,
      x: phX + padX - 8,
      y: trY - 12,
      w: innerW + 16,
      h: trH + 24,
      payload: { left: phX + padX, width: innerW },
    });
  };

  drawSliderRow('slider_bgm', msg.pause.music, st.motion.bgmBar.value, st.muted ? 0 : st.bgmVolume, phY + phH * 0.264);
  drawSliderRow('slider_sfx', msg.pause.sfx, st.motion.sfxBar.value, st.muted ? 0 : st.sfxVolume, phY + phH * 0.354);

  // Smooth Sliding Haptic Feedback Toggle
  const hapY = phY + phH * 0.448;
  const swW = Math.max(66, phW * 0.23);
  const swH = Math.max(24, phH * 0.047);
  drawRoundedText(ctx, msg.pause.haptics, phX + padX, hapY, {
    weight: 800,
    size: Math.max(12, phW * 0.043),
    color: '#5a3d29',
    align: 'left',
    maxWidth: innerW - swW - 8,
  });
  drawToggleSwitch(ctx, kit, phX + phW - padX - swW, hapY - swH * 0.5, swW, swH, st.motion.hapticsToggle.value, true);
  hits.push({
    id: 'toggle_haptics',
    x: phX + phW - padX - swW - 8,
    y: hapY - swH * 0.5 - 6,
    w: swW + 16,
    h: swH + 12,
  });

  // Weather Mode Pill
  const weaY = phY + phH * 0.514;
  const pillW = Math.max(84, phW * 0.32);
  const pillH = Math.max(25, phH * 0.046);
  const pillX = phX + phW - padX - pillW;
  drawRoundedText(ctx, msg.pause.weatherMode, phX + padX, weaY, {
    weight: 800,
    size: Math.max(12, phW * 0.043),
    color: '#5a3d29',
    align: 'left',
    maxWidth: innerW - pillW - 8,
  });
  st.motion.withButtonTransform(ctx, 'cycle_weather_mode', pillX + pillW * 0.5, weaY, () => {
    kit.drawPill(ctx, 'pill_setting_value_beige', pillX, weaY - pillH * 0.5, pillW, pillH, 0.34);
    const wLabel = st.autoWeather ? msg.pause.weatherAuto : localizedWeather(st.weather).label;
    drawRoundedText(ctx, wLabel, pillX + pillW * 0.5, weaY + 0.5, {
      weight: 800,
      size: Math.max(11, phW * 0.036),
      color: '#634631',
      maxWidth: pillW - 12,
    });
  });
  hits.push({ id: 'cycle_weather_mode', x: pillX - 4, y: weaY - pillH * 0.5 - 4, w: pillW + 8, h: pillH + 8 });

  // Tactile Language Switcher (中文 | EN)
  const langY = phY + phH * 0.578;
  const langW = Math.max(92, phW * 0.36);
  const langH = Math.max(25, phH * 0.046);
  const langX = phX + phW - padX - langW;
  drawRoundedText(ctx, msg.pause.language, phX + padX, langY, {
    weight: 800,
    size: Math.max(12, phW * 0.043),
    color: '#5a3d29',
    align: 'left',
    maxWidth: innerW - langW - 8,
  });
  const curLoc = getLocale();
  const halfW = langW * 0.5;
  ctx.save();
  roundRectPath(ctx, langX, langY - langH * 0.5, langW, langH, langH * 0.5);
  ctx.fillStyle = '#efe0c4';
  ctx.fill();
  ctx.strokeStyle = '#dfcaa6';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const activeSegX = curLoc === 'zh' ? langX + 2.5 : langX + halfW + 0.5;
  roundRectPath(ctx, activeSegX, langY - langH * 0.5 + 2.5, halfW - 3, langH - 5, (langH - 5) * 0.5);
  ctx.fillStyle = '#2ebca7';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, '中文', langX + halfW * 0.5, langY + 0.5, {
    weight: curLoc === 'zh' ? 900 : 800,
    size: Math.max(11, phW * 0.036),
    color: curLoc === 'zh' ? '#fffef8' : '#6b4d37',
    maxWidth: halfW - 8,
  });
  drawRoundedText(ctx, 'EN', langX + halfW * 1.5, langY + 0.5, {
    weight: curLoc === 'en' ? 900 : 800,
    size: Math.max(11, phW * 0.036),
    color: curLoc === 'en' ? '#fffef8' : '#6b4d37',
    maxWidth: halfW - 8,
  });
  hits.push({ id: 'set_locale', payload: 'zh', x: langX - 4, y: langY - langH * 0.5 - 4, w: halfW + 4, h: langH + 8 });
  hits.push({ id: 'set_locale', payload: 'en', x: langX + halfW, y: langY - langH * 0.5 - 4, w: halfW + 4, h: langH + 8 });

  // Primary Teal CTA: 继续营业 / 保存并返回 (Q-bouncy press!)
  const ctaY = phY + phH * 0.638;
  const ctaH = Math.min(phH * 0.098, innerW * (351 / 1172) * 1.04);
  st.motion.withButtonTransform(ctx, 'close_modal', W * 0.5, ctaY + ctaH * 0.5, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', phX + padX, ctaY, innerW, ctaH, 0.28);
    drawRoundedText(ctx, fromGameplay ? msg.pause.ctaGameplay : msg.pause.ctaLobby, W * 0.5, ctaY + ctaH * 0.46, {
      weight: 900,
      size: Math.max(16, ctaH * 0.37),
      color: '#fffef8',
      maxWidth: innerW - 24,
    });
  });
  hits.push({ id: 'close_modal', x: phX + padX, y: ctaY, w: innerW, h: ctaH });

  // Twin Secondary Warm-Beige Pills: 重开本关 + 返回大厅 (Q-bouncy press!)
  const twinY = ctaY + ctaH + phH * 0.018;
  const twinH = phH * 0.066;
  if (fromGameplay) {
    const gap = 8;
    const tw = (innerW - gap) * 0.5;
    st.motion.withButtonTransform(ctx, 'restart_level', phX + padX + tw * 0.5, twinY + twinH * 0.5, () => {
      kit.drawPill(ctx, 'pill_setting_value_beige', phX + padX, twinY, tw, twinH, 0.34);
      drawRoundedText(ctx, st.progress.restartArmed ? msg.pause.restartArmed : st.progress.stamina ? (en ? 'Retry · -1' : '重开 · 体力-1') : (en ? 'Watch & retry' : '看广告重开'), phX + padX + tw * 0.5, twinY + twinH * 0.495, {
        weight: 800,
        size: Math.max(en ? 12 : 13, phW * (en ? 0.040 : 0.043)),
        color: '#5a3d29',
        maxWidth: tw - 12,
      });
    });
    hits.push({ id: 'restart_level', x: phX + padX, y: twinY, w: tw, h: twinH });

    const rx = phX + padX + tw + gap;
    st.motion.withButtonTransform(ctx, 'go_lobby', rx + tw * 0.5, twinY + twinH * 0.5, () => {
      kit.drawPill(ctx, 'pill_setting_value_beige', rx, twinY, tw, twinH, 0.34);
      drawRoundedText(ctx, (en ? 'Quit & lose' : '放弃本局'), rx + tw * 0.5, twinY + twinH * 0.495, {
        weight: 800,
        size: Math.max(en ? 12 : 13, phW * (en ? 0.040 : 0.043)),
        color: '#5a3d29',
        maxWidth: tw - 12,
      });
    });
    hits.push({ id: 'go_lobby', x: rx, y: twinY, w: tw, h: twinH });
  }

  if (!fromGameplay) {
    const n = st.pendingToolSets;
    drawRoundedText(ctx, n ? msg.pause.pendingTools(n) : msg.pause.supplyHint, W / 2, twinY + twinH * .5, {
      weight: 800, size: Math.min(en ? 12.5 : 14, phW * .042), color: '#397968', maxWidth: innerW,
    });
  }
  // Bottom Link centered directly inside panel_nookphone_pebble's NATIVE baked dashed well
  const tutCy = phY + phH * 0.912;
  const tutW = innerW * (fromGameplay ? 0.86 : en ? 0.40 : 0.47);
  const tutCx = W / 2 + (fromGameplay ? 0 : innerW * (en ? 0.21 : 0.24));
  const tutH = phH * 0.068;
  if (!fromGameplay) {
    const x = W / 2 - innerW * (en ? 0.19 : 0.24);
    st.motion.withButtonTransform(ctx, 'intro_replay', x, tutCy, () => {
      drawRoundedText(ctx, msg.pause.replayOpening, x, tutCy, {
        size: Math.max(11, phW * (en ? 0.036 : 0.040)), color: '#167866', weight: 900, maxWidth: tutW - 8,
      });
    });
    hits.push({ id: 'intro_replay', x: x - tutW / 2, y: tutCy - tutH / 2, w: tutW, h: tutH });
  }
  const tutorial = st.progress.replayArmed ? msg.pause.replayFtueArmed
    : (en ? 'Tutorial' : '重看教学') + (st.progress.stamina ? (en ? ' · -1' : ' · 体力-1') : (en ? ' · Ad' : ' · 广告'));
  drawRoundedText(ctx, tutorial, tutCx, tutCy, {
    weight: 800,
    size: Math.max(11, phW * (en ? 0.036 : 0.039)),
    color: '#6e503a',
    maxWidth: tutW - 8,
  });
  hits.push({ id: 'replay_ftue', x: tutCx - tutW / 2, y: tutCy - tutH / 2, w: tutW, h: tutH });
  ctx.restore();
}

// ── U14: 通关集章卡 ──
function victoryLayout(W: number, H: number, safe: SafeArea) {
  // Lock strictly to panel_nook_miles_card native 1387x1626 aspect ratio (0.8530) — ZERO squash!
  const maxW = Math.min(W * 0.90, 374);
  const maxH = Math.max(260, H - safe.top - safe.bottom - 128);
  const { w: cW, h: cH } = fitAspectRect(maxW, maxH, 1387 / 1626);
  const cX = (W - cW) * 0.5;
  const cY = Math.min(H - safe.bottom - cH - 72, Math.max(safe.top + 48, (H - cH) * 0.52));

  // 3 Arched Stamp Wells locked strictly to native 1258x491 ratio so all 3 wells are PERFECT circles!
  const wellW = cW * .68;
  const wellH = wellW * (491 / 1258);
  const wellX = W * 0.5 - wellW * 0.5;
  const wellY = cY + cH * .298;


  const wellSpots = [
    { cx: wellX + wellW * 0.168, cy: wellY + wellH * 0.56, sz: wellH * 0.44, delay: 0.28 },
    { cx: wellX + wellW * 0.500, cy: wellY + wellH * 0.44, sz: wellH * 0.56, delay: 0.52 },
    { cx: wellX + wellW * 0.832, cy: wellY + wellH * 0.56, sz: wellH * 0.44, delay: 0.76 },
  ];
  return { cX, cY, cW, cH, wellX, wellY, wellW, wellH, wellSpots };
}

// The same stars lift off the table and settle into their sockets, even as the
// card springs in behind them. No second set of stars is spawned on screen change.
export function drawVictoryStars(
  ctx: CanvasRenderingContext2D, W: number, H: number, safe: SafeArea,
  kit: BrimSpriteKit, time: number, earned: number,
): void {
  const { wellSpots, wellW } = victoryLayout(W, H, safe);
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  for (let i = 0; i < earned; i++) {
    const sp = wellSpots[i];
    const side = i - (earned - 1) / 2;
    const u = clamp((time + 1.25 - i * 0.13) / 0.52);
    if (u === 0) continue;
    const lift = easeOutBack(u, 1.35);
    const drop = clamp(1 + (time - sp.delay) / 0.32);
    const drift = 1 - drop * drop * (3 - 2 * drop);
    const impact = clamp((time - sp.delay) / 0.32);
    const x = sp.cx + (W / 2 + side * wellW * 0.312 - sp.cx) * drift;
    const y = sp.cy + drift * (sp.sz * (1.25 - 1.64 * lift) + 3.2 * Math.sin(time * 7 + i * 1.3));
    const size = sp.sz * lift * (1 + 0.16 * drift + 0.22 * jellyWave(impact, 1.85, 4.2));
    const roll = drift * (side * 0.17 + 0.09 * Math.sin(time * 6 + i) + (1 - lift) * 0.78);
    if (drift > 0) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.02);
      glow.addColorStop(0, 'rgba(255,248,171,0.84)');
      glow.addColorStop(1, 'rgba(255,238,125,0)');
      ctx.save();
      ctx.globalAlpha *= drift * Math.min(1, u * 3.2);
      ctx.fillStyle = glow;
      ctx.fillRect(x - size * 1.1, y - size * 1.1, size * 2.2, size * 2.2);
      ctx.restore();
    }
    if (impact > 0 && impact < 1) {
      ctx.save();
      ctx.globalAlpha *= 1 - impact;
      ctx.strokeStyle = '#ffd954';
      ctx.lineWidth = 3.5 - impact * 2.5;
      ctx.beginPath();
      ctx.arc(x, y, size * (0.34 + impact * 0.54), 0, Math.PI * 2);
      ctx.stroke();
      for (let r = 0; r < 6; r++) {
        const angle = (r / 6) * Math.PI * 2 + impact * 0.45;
        const d = size * (0.44 + impact * 0.50);
        kit.drawContain(ctx, 'vfx_pt_star_gold', x + Math.cos(angle) * d, y + Math.sin(angle) * d, 11, 11, angle);
      }
      ctx.restore();
    }
    kit.drawContain(ctx, 'icon_star_filled', x, y, size, size, roll);
  }
}

function drawU14VictoryCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const ent = st.motion.getModalEntrance();
  const scrimFade = Math.min(1, st.winAnimT / 0.24) * ent.alpha;
  drawModalScrim(ctx, W, H, 0.36 * scrimFade);

  // Subtle celebratory confetti petals & golden glints drifting gently behind the Victory stamp card!
  if (st.winAnimT > 0.14) {
    const confAlpha = Math.min(0.88, (st.winAnimT - 0.14) / 0.32);
    const confettiColors = ['#ffe066', '#5ad6c0', '#ff8c7a', '#ffbad0', '#7fd8ff'];
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const seed = i * 37.3 + 11.7;
      const fx = ((Math.sin(seed) * 0.5 + 0.5) * 0.92 + 0.04) * W + Math.sin(st.clock * 1.6 + i) * 14;
      const fy = (((st.clock * (0.14 + (i % 4) * 0.03) + i * 0.17) % 1.15) - 0.08) * H;
      const rot = st.clock * (2.2 + (i % 3)) + seed;
      ctx.save();
      ctx.globalAlpha = confAlpha * (0.45 + 0.35 * Math.sin(st.clock * 3.0 + i));
      ctx.translate(fx, fy);
      ctx.rotate(rot);
      ctx.fillStyle = confettiColors[i % confettiColors.length];
      roundRectPath(ctx, -5, -2.6, 10, 5.2, 2.4);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  const { cX, cY, cW, cH, wellX, wellY, wellW, wellH, wellSpots } = victoryLayout(W, H, safe);

  // Juicy Q-bouncy elastic card entrance (`0.76 -> 1.055 -> 0.99 -> 1.0`) + subtle star-slam impact nudge!
  const popU = Math.min(1, st.winAnimT / 0.36);
  const baseCardSc = popU >= 1 ? 1 : 0.76 + 0.24 * easeOutBack(popU, 1.9);
  const cardSquish = popU < 1 ? jellyWave(popU, 2.0, 4.8) * 0.06 : 0;
  const cardLift = popU >= 1 ? 0 : (1 - Math.pow(1 - popU, 3)) * -20 + 20;

  ctx.save();
  ctx.globalAlpha = Math.min(1, popU / 0.28);
  ctx.translate(W * 0.5, cY + cH * 0.5 + cardLift);
  ctx.scale(baseCardSc * (1 + cardSquish), baseCardSc * (1 - cardSquish * 1.08));
  ctx.translate(-W * 0.5, -(cY + cH * 0.5));

  kit.draw(ctx, 'panel_nook_miles_card', cX, cY, cW, cH);

  // Curve chapter title smoothly along panel_nook_miles_card's NATIVE arched cobalt ribbon!
  const msg = getMessages();
  const en = isEn();
  const chNum = Math.floor((st.level.id - 1) / 5) + 1;
  const chName = localizedChapter(Math.min(CHAPTER_THEMES.length - 1, chNum - 1));
  const isChapterBoss = st.level.id % 5 === 0;
  const ribCopy = st.level.visit || st.level.tasting ? localizedLevelTitle(st.level)
    : st.level.id === 999 ? msg.victory.ribbonDaily
    : isChapterBoss ? msg.victory.ribbonChapterClear(chNum, chName)
    : msg.victory.ribbonLevel(st.level.id, chName);
  drawArcedRoundedText(ctx, ribCopy, W * 0.5, cY + cH * 0.075, cH * 0.015, {
    weight: 900,
    size: Math.max(13.5, cW * 0.045),
    color: '#fffef8',
    maxWidth: cW * 0.72,
  });

  // Headline centered cleanly below native cobalt ribbon
  const allDone = st.level.id === TOTAL_LEVELS && st.completedIds.size === TOTAL_LEVELS;
  const headline = allDone
    ? (st.totalStars === TOTAL_LEVELS * 3 ? msg.victory.headlineAllPerfect : msg.victory.headlineAllDone)
    : st.level.visit && st.stampedVisit ? msg.victory.headlineGuest
    : st.level.tasting ? msg.victory.headlineTasting
    : st.lastEarnedStars >= 3
      ? msg.victory.headline3Star
      : st.lastEarnedStars === 2
        ? msg.victory.headline2Star
        : msg.victory.headline1Star;
  drawRoundedText(ctx, headline, W * 0.5, cY + cH * 0.183, {
    weight: 900,
    size: Math.max(en ? 17.5 : 19, cW * (en ? 0.056 : 0.062)),
    color: '#5a3d29',
    maxWidth: cW * 0.84,
  });

  // Smooth rolling score count-up (`0 -> lastLevelScore` over 0.22..0.92s) + celebratory finish pop!
  const statW = cW * 0.78;
  const countU = Math.max(0, Math.min(1, (st.winAnimT - 0.22) / 0.70));
  const rolledScore = Math.round(st.lastLevelScore * easeOutQuart(countU));
  const moves = msg.victory.movesCombo(st.snap.moves, st.maxComboThisLevel);
  const stats = st.level.visit || st.level.tasting ? moves : msg.victory.scoreAndMoves(fmtNum(rolledScore), moves);
  const finishPopT = Math.max(0, Math.min(1, (st.winAnimT - 0.92) / 0.34));
  const scorePopSc = finishPopT > 0 && finishPopT < 1 ? 1 + Math.max(0, jellyWave(finishPopT, 2.0, 4.5)) * 0.14 : 1;
  ctx.save();
  ctx.translate(W * 0.5, cY + cH * .269);
  ctx.scale(scorePopSc, scorePopSc);
  drawRoundedText(
    ctx,
    stats,
    0,
    0,
    { weight: 800, size: Math.max(11.5, cW * 0.036), color: '#6b4d37', maxWidth: statW - 14 },
  );
  ctx.restore();

  kit.draw(ctx, 'stamp_wells_arch_3x', wellX, wellY, wellW, wellH);
  for (let i = 0; i < wellSpots.length; i++) {
    const sp = wellSpots[i];
    kit.drawContain(ctx, 'icon_star_empty', sp.cx, sp.cy, sp.sz * 0.80, sp.sz * 0.80, 0, i < st.lastEarnedStars ? 0.32 : 0.55);
  }

  // Show the credited amount separately from the score of this run.
  const stripW = cW * 0.84;
  const stripX = W * 0.5 - stripW * 0.5;
  const stripCy = cY + cH * .684;
  const shop = st.progress.shop;
  const campaign = st.level.id <= TOTAL_LEVELS;
  const receiptY = cY + cH * .582;
  if (shop.income > 0) {
    const rw = cW * .718;
    const rh = cH * .105;
    kit.drawPill(ctx, 'pill_secondary_cream', (W - rw) / 2, receiptY - rh / 2, rw, rh);
    drawShell(ctx, kit, W / 2 - rw * .382, receiptY, rh * .83);
    drawRoundedText(ctx, '+' + fmtNum(shop.income), W / 2 - rw * .164, receiptY, {
      weight: 900, size: rh * .65, maxWidth: rw * .304, color: '#aa531d',
    });
    drawRoundedText(ctx, shop.incomeNote, W / 2 + rw * .202, receiptY, {
      weight: 800, size: rh * .318, maxWidth: rw * .41, color: '#805132',
    });
  }


  const visit = st.level.visit;
  const visitProfile = visit ? localizedGuest(visit.guest) : null;
  const giftEarned = visit && st.stampedVisit && visit.number === STAMPS_PER_GIFT;
  const visitCopy = visit && visitProfile && (giftEarned
    ? msg.victory.guestGiftBrought(visitProfile.name, visitProfile.gift)
    : st.stampedVisit ? msg.victory.guestStarEarned(visitProfile.name, visit.number, STAMPS_PER_GIFT)
      : msg.victory.guestReplayNote);
  const daily = st.level.id === 999;
  const credit = daily && !st.scoreAdded ? msg.victory.dailyAlreadyCounted
    : !daily && !st.scoreAdded ? msg.victory.notNewBest
    : msg.victory.scoreCredited(fmtNum(st.scoreAdded));
  const reward = st.dailyBonus ? msg.victory.dailyBonusTools(st.dailyBonus) : msg.victory.totalScoreLabel(fmtNum(st.totalScore));
  const best = st.progress.bestScores[st.level.id];
  const resultCopy = visitCopy ?? (st.level.tasting ? msg.victory.tastingProgress(st.progress.career.tasted.length, NEW_MENU.length)
    : !daily && best && !st.scoreAdded ? `${credit} · ${msg.victory.levelBestLabel(fmtNum(best))}`
    : `${credit} · ${reward}`);
  const project = campaign && shop.income > 0 ? shop.goal : undefined;
  const buildNow = !!project && shop.canBuild;
  if (project) {
    const gate = st.completedIds.size < project.level;
    const amount = gate ? st.completedIds.size : shop.shells;
    const price = gate ? project.level : project.price;
    const start = gate ? shop.winsBefore : Math.max(0, amount - shop.income);
    const bar = st.motion.projectBar;
    if (st.winAnimT < 0.84) bar.snap(Math.min(1, start / price));
    else bar.setTarget(Math.min(1, amount / price));
    const burst = buildNow ? Math.max(0, Math.min(1, (st.winAnimT - 1.18) / 0.56)) : 0;
    const pop = Math.sin(burst * Math.PI) * (1 - burst);
    const icon = cH * 0.129 * (1 + pop * 0.43);
    const ix = stripX + stripW * 0.14;
    const iy = cY + cH * 0.713;
    kit.drawContain(ctx, `shop_${project.id}`, ix, iy, icon, icon, -0.095 + pop * 0.28);
    if (buildNow && burst > 0) {
      for (const dir of [-1, 1]) {
        const sz = cH * (0.038 + pop * 0.035);
        kit.drawContain(ctx, 'vfx_pt_star_gold', ix + dir * icon * 0.436, iy - dir * icon * 0.26, sz, sz, dir * burst);
      }
    }
    const x = stripX + stripW * 0.266;
    const w = stripW * 0.665;
    drawRoundedText(ctx, shop.suggestion, x, cY + cH * 0.684, {
      weight: 900, size: cH * (en ? 0.041 : 0.047), color: buildNow ? '#ac4e24' : '#694428', maxWidth: w, align: 'left',
    });
    const barH = cH * 0.036;
    const by = cY + cH * 0.748;
    drawStripedProgress(ctx, kit, x, by - barH / 2, w * 0.56, barH, bar.value);
    const shown = Math.round(start + (amount - start) * easeOutQuart(Math.min(1, Math.max(0, (st.winAnimT - 0.84) / 0.34))));
    const label = gate ? msg.victory.progressLevels(shown, price) : `${fmtNum(shown)} / ${fmtNum(price)}`;
    drawRoundedText(ctx, label, x + w * 0.798, by, {
      weight: 900, size: cH * 0.036, color: '#187a69', maxWidth: w * 0.39,
    });
  } else {
    const gift = giftEarned && st.guestArt?.gifts[visit.guest];
    if (gift) ctx.drawImage(gift, stripX + 2, stripCy - 18, 36, 36);
    else kit.drawContain(ctx, visit ? 'icon_star_filled' : 'icon_trophy_shell', stripX + 20, stripCy, 22, 22);
    drawRoundedText(ctx, resultCopy, stripX + 38, stripCy, {
      weight: 800,
      size: Math.max(11.2, cW * 0.035),
      color: '#4f3828',
      align: 'left',
      maxWidth: stripW - 48,
    });
  }

  // Tell players what they can improve or collect without adding a second dialog.
  const chest = starChest(st.totalStars, st.starChestTier);
  const ready = milestones({ ...st, career: st.progress.career }).some(g => g.ready);
  const target = getStarTargets(st.level).par3;
  const upcoming = st.completedIds.has(st.level.id + 1) ? null : collectionReward(st.level.id + 1);
  const nextTitle = upcoming?.tab === 'music' ? localizedTrackTitle(upcoming.id)
    : upcoming?.tab === 'vista' ? localizedVista(upcoming.id).label
    : upcoming?.tab === 'table' ? localizedTable(upcoming.id) : null;
  const dateParts = st.progress.date.split('-');
  const dailyMd = dateParts.length >= 3
    ? msg.formatMonthDay(Number(dateParts[1]), Number(dateParts[2]))
    : st.progress.date.split('-').slice(1).join('/');
  const detail = st.unlockedItem ? msg.victory.detailUnlocked(st.unlockedItem)
    : daily ? msg.victory.detailDailyStamped(dailyMd)
    : chest.finished && !visit && !st.level.tasting ? msg.victory.detailAllStars
    : chest.ready && !visit && !st.level.tasting ? msg.victory.detailChestReady
    : ready ? msg.victory.detailCareerReady
    : st.lastEarnedStars < 3 ? msg.victory.detailSaveMoves(st.snap.moves - target)
    : allDone ? msg.victory.detailCollectedStars(st.totalStars)
    : visit && visitProfile ? (visit.number === STAMPS_PER_GIFT ? visitProfile.thanks : msg.victory.detailGuestGoal(visitProfile.gift))
    : st.level.tasting ? msg.victory.detailTastingHint
    : nextTitle ? msg.victory.detailNextUnlock(st.level.id + 1, nextTitle)
    : msg.victory.detailStarsForChest(chest.remaining);
  const suggestion = campaign && shop.suggestion;
  if (shop.income <= 0) {
    drawRoundedText(ctx, detail, W / 2, receiptY, {
      weight: 800, size: Math.max(12.2, cW * 0.042), color: '#835736', maxWidth: stripW,
    });
  }
  const guide = suggestion || (giftEarned ? msg.victory.guideReturnGift : '');
  const showBoth = guide && (st.unlockedItem || chest.ready || st.lastEarnedStars < 3);
  const lowerText = shop.income > 0 ? (showBoth ? guide + ' · ' + detail : guide || detail) : guide;
  if (!project) drawRoundedText(ctx, lowerText, W / 2, cY + cH * 0.76, {
    weight: st.unlockedItem ? 900 : 800, size: Math.max(11.5, cW * 0.036),
    color: st.unlockedItem ? '#106e64' : '#835736', maxWidth: stripW,
    strokeColor: '#fff3dc', strokeWidth: 5,
  });

  // Bottom Row: 重玩 + 下一关 (staggered Q-bouncy entrance + gentle CTA breathing shine!)
  const btnY = cY + cH * 0.802;
  const btnH = Math.max(42, cH * 0.114);
  const gap = 10;
  const repW = stripW * (campaign ? .38 : .31);
  const nextW = stripW - repW - gap;
  const ctaPopU = Math.max(0, Math.min(1, (st.winAnimT - 0.56) / 0.34));
  const ctaSc = ctaPopU >= 1 ? 1 : 0.62 + 0.38 * easeOutBack(ctaPopU, 1.9);
  const ctaAlpha = Math.min(1, ctaPopU / 0.35);

  ctx.save();
  ctx.globalAlpha *= ctaAlpha;
  const secondary = buildNow ? 'next_level' : campaign ? 'shop_build' : 'restart_level';
  const primary = buildNow ? 'shop_build' : 'next_level';
  const nextCost = campaign && st.level.id < TOTAL_LEVELS
    ? st.progress.stamina ? (en ? ' · -1' : ' · 体力-1') : (en ? ' · Ad' : ' · 广告') : '';
  const secondaryLabel = buildNow ? (st.level.id < TOTAL_LEVELS ? msg.victory.btnNextShort : msg.victory.nextMap)
    : campaign ? msg.victory.btnDecorate : msg.victory.btnReplay;
  st.motion.withButtonTransform(ctx, secondary, stripX + repW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, campaign ? 'btn_cta_yellow_stripe' : 'pill_setting_value_beige', stripX, btnY, repW, btnH, 0.34);
    drawRoundedText(ctx, secondaryLabel + (buildNow ? nextCost : ''), stripX + repW / 2, btnY + btnH * 0.47, {
      weight: 900, size: Math.max(en ? 13.5 : 14.5, btnH * 0.34), color: '#673b1b', maxWidth: repW * 0.84,
    });
  }, ctaSc);
  if (ctaPopU >= .5) hits.push({ id: secondary, x: stripX, y: btnY, w: repW, h: btnH });

  const nextX = stripX + repW + gap;
  const nextBreath = ctaPopU >= 1 ? 1 + Math.sin(st.clock * 3.0) * 0.016 : ctaSc;
  st.motion.withButtonTransform(ctx, primary, nextX + nextW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', nextX, btnY, nextW, btnH, 0.28);
    if (ctaPopU >= 1) drawCtaSheen(ctx, nextX, btnY, nextW, btnH, st.clock, 3.2);
    const nextLabel = giftEarned ? msg.victory.nextClaimGift
      : st.level.visit ? msg.victory.nextGuests
      : st.level.tasting ? msg.victory.nextBook
      : st.level.id === 999 ? msg.victory.nextDaily
      : st.level.id < TOTAL_LEVELS ? msg.victory.nextLevel(st.level.id + 1)
      : msg.victory.nextMap;
    drawRoundedText(ctx, buildNow ? msg.victory.btnGoBuild(localizedFacility(project!.id).name) : nextLabel + nextCost, nextX + nextW * 0.5, btnY + btnH * 0.46, {
      weight: 900,
      size: Math.max(en ? 13.5 : 14.5, btnH * 0.34),
      color: '#fffef8',
      maxWidth: nextW * 0.86,
    });
  }, nextBreath);
  if (ctaPopU >= 0.5) hits.push({ id: primary, x: nextX, y: btnY, w: nextW, h: btnH });

  const backW = Math.min(108, cW * .34);
  const backY = cY - 44;
  const backX = (W - backW) / 2 - (campaign ? backW * 0.45 : 0);
  function secondaryAction(id: string, label: string, x: number, w: number) {
    st.motion.withButtonTransform(ctx, id, x + w / 2, backY + 19, () => {
      kit.drawPill(ctx, 'pill_secondary_cream', x, backY, w, 38, 0.3);
      drawRoundedText(ctx, label, x + w / 2, backY + 17, { weight: 800, size: 14, color: '#69482c', maxWidth: w - 14 });
    }, ctaSc);
    if (ctaPopU >= 0.5) hits.push({ id, x, y: backY, w, h: 42 });
  }
  secondaryAction('go_lobby', msg.victory.btnLobby, backX, backW);
  if (campaign) secondaryAction('restart_level', msg.victory.btnReplay, backX + backW + 8, backW * 0.77);

  // The optional first-clear reward has its own row, leaving both ordinary actions in place.
  if (st.victoryOffer) {
    const y = cY + cH + 4;
    const h = Math.max(44, btnH);
    const label = st.allLevels[st.level.id]?.strictScript
      ? msg.victory.offerNextNormal
      : msg.victory.offerNextRound;
    st.motion.withButtonTransform(ctx, 'ad_victory', W / 2, y + h / 2, () => {
      kit.drawPill(ctx, 'btn_cta_yellow_stripe', stripX, y, stripW, h, 0.32);
      drawVideoBadge(ctx, stripX + stripW * 0.105, y + h * 0.46, h / 45);
      drawRoundedText(ctx, label, W / 2 + stripW * 0.06, y + h * 0.46, {
        weight: 900, size: h * (en ? 0.29 : 0.32), color: '#60401f', maxWidth: stripW * 0.78,
      });
    }, ctaSc);
    if (ctaPopU >= 0.5) hits.push({ id: 'ad_victory', x: stripX, y, w: stripW, h });
  }
  ctx.restore();

  ctx.restore();
}

// ── U15: 吧台空位已满 (Board Full Rescue Modal — Q-bouncy entrance + tactile rescue CTAs!) ──
function drawU15RescueModal(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const ent = st.motion.getModalEntrance();
  drawModalScrim(ctx, W, H, 0.38 * ent.alpha);

  // Lock strictly to panel_cloud_rescue_blank native 1347x1127 aspect ratio (1.1952) — ZERO squash!
  const maxW = Math.min(W * 0.90, 376);
  const maxH = Math.max(260, H - safe.top - safe.bottom - 140);
  const { w: cW, h: cH } = fitAspectRect(maxW, maxH, 1347 / 1127);
  const cX = (W - cW) * 0.5;
  const cY = Math.max(safe.top + 80, (H - cH) * 0.52);

  ctx.save();
  ctx.globalAlpha = ent.alpha;
  ctx.translate(W * 0.5, cY + cH * 0.5 + ent.offsetY);
  ctx.scale(ent.scaleX, ent.scaleY);
  ctx.translate(-W * 0.5, -(cY + cH * 0.5));

  kit.draw(ctx, 'panel_cloud_rescue_blank', cX, cY, cW, cH);

  // Cleanly mask faint baked rectangular shade inside lower-right button area of rescue cloud sprite
  ctx.save();
  roundRectPath(ctx, cX + cW * 0.45, cY + cH * 0.59, cW * 0.49, cH * 0.26, 18);
  ctx.fillStyle = '#fbf2db';
  ctx.fill();
  ctx.restore();

  // Tilted amber badge top-left with playful lively wobble
  const msg = getMessages();
  const en = isEn();
  ctx.save();
  ctx.translate(cX + cW * 0.19, cY + cH * 0.09);
  ctx.rotate(-0.14 + Math.sin(st.clock * 3.2) * 0.04);
  roundRectPath(ctx, -38, -16, 76, 32, 16);
  ctx.fillStyle = '#ee9b26';
  ctx.shadowColor = 'rgba(130, 74, 16, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  drawRoundedText(ctx, msg.rescue.badge, 0, 0, { weight: 900, size: Math.max(14, cW * 0.045), color: '#fffef8', maxWidth: 66 });
  ctx.restore();

  const title = st.snap.lossReason === 'out_of_deals' ? msg.rescue.titleOutOfDeals : msg.rescue.titleBoardFull;
  drawRoundedText(ctx, title, W * 0.5, cY + cH * 0.225, {
    weight: 900,
    size: Math.max(21, cW * 0.068),
    color: '#5a3d29',
    maxWidth: cW * 0.78,
  });

  // Dashed divider
  ctx.save();
  ctx.strokeStyle = 'rgba(176, 142, 102, 0.55)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cX + cW * 0.16, cY + cH * 0.305);
  ctx.lineTo(cX + cW * 0.84, cY + cH * 0.305);
  ctx.stroke();
  ctx.restore();

  // Warm sand message card
  const boxX = cX + cW * 0.10;
  const boxW = cW * 0.80;
  const boxY = cY + cH * 0.35;
  const boxH = cH * 0.255;
  ctx.save();
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 22);
  ctx.fillStyle = '#f3e5cb';
  ctx.fill();
  ctx.restore();

  const msgSz = Math.max(en ? 11.2 : 12.2, cW * (en ? 0.034 : 0.038));
  const left = packTarget(st.level) - packsDone(st.level, st.snap);
  const remains = [
    left ? msg.rescue.leftBoxes(left) : '',
    st.level.clearAllBoxes && st.snap.boxesLeft ? msg.rescue.leftCoolers(st.snap.boxesLeft) : '',
    st.level.clearBoard ? msg.rescue.leftClearBoard : '',
  ].filter(Boolean).join(msg.rescue.listSep);
  const suggestion = st.canRescue ? msg.rescue.suggestRescue(IAA_RULES.rescueMinSpaces)
    : st.canUndo ? msg.rescue.suggestUndo
    : msg.rescue.suggestRetry;
  const rescueRuleCopy = (remains ? msg.rescue.remainingPrefix(remains) : '') + suggestion;
  drawRichText(ctx, rescueRuleCopy, W * 0.5, boxY + boxH * 0.52, {
    weight: 800,
    keywordWeight: 900,
    size: msgSz,
    baseColor: '#5a3d29',
    align: 'center',
    valign: 'middle',
    maxWidth: boxW - 22,
    lineHeight: msgSz * (en ? 1.38 : 1.48),
    maxLines: 3,
    clock: st.clock,
    keywordHaloColor: 'rgba(255, 248, 236, 0.72)',
  });

  const btnY = cY + cH * .655;
  const btnH = Math.max(42, cH * .15);
  const btnW = (boxW - 10) / 2;
  const action = (id: string, label: string, left: number, gold: boolean) => {
    st.motion.withButtonTransform(ctx, id, left + btnW/2, btnY + btnH/2, () => {
      kit.drawPill(ctx, gold ? 'btn_cta_yellow_stripe' : 'cta_primary_teal_arched', left, btnY, btnW, btnH, .30);
      drawRoundedText(ctx, label, left + btnW/2, btnY + btnH * (gold ? .5 : .46), {
        weight: 900, size: Math.max(13, btnH * (en ? .31 : .34)), color: gold ? '#5a3d29' : '#fffef8', maxWidth: btnW - 14,
      });
    });
    hits.push({ id, x: left, y: btnY, w: btnW, h: btnH });
  };
  const free = st.progress.stamina > 0;
  const retry = free ? (en ? 'Retry · -1' : '重开 · 体力-1') : (en ? 'Watch & retry' : '看广告重开');
  const undo = free ? (en ? 'Undo · -1' : '撤回 · 体力-1') : (en ? 'Watch & undo' : '看广告撤回');
  const rescue = free ? (en ? 'Revive · -1' : '复活 · 体力-1') : (en ? 'Watch & revive' : '看广告复活');
  if (st.canUndo) action('rescue_undo', undo, boxX, false);
  else action('restart_level', retry, boxX, false);
  if (st.canRescue) action('ad_rescue', rescue, boxX + btnW + 10, true);
  else if (st.canUndo) action('restart_level', retry, boxX + btnW + 10, true);
  else action('go_lobby', msg.rescue.btnLobby, boxX + btnW + 10, true);
  const linkY = cY + cH * .88;
  if (st.canUndo || st.canRescue) {
    const link = (id: string, text: string, x: number) => {
      drawRoundedText(ctx, text, x, linkY, { weight: 800, size: 14, color: '#6b4d37', maxWidth: 94 });
      hits.push({ id, x: x - 48, y: linkY - 16, w: 96, h: 32 });
    };
    const both = st.canUndo && st.canRescue;
    if (both) link('restart_level', retry, W/2 - 55);
    link('go_lobby', msg.rescue.btnLobby, W/2 + (both ? 55 : 0));
  }
  ctx.restore();
}
