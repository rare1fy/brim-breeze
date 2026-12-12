// 《满杯海风》 (Brim & Breeze) Complete Meta & Modal Screen Renderers (U01, U02, U07, U08, U09, U10, U11, U13, U14, U15)
// 100% reconstructed from our 106 Google AI Studio Nano Banana 3 native RGBA sprites + live BrimBreezeRounded typography.
// Zero 2D scene backgrounds (rendered directly over live Three.js 3D Beach / Bar scenes!). Zero GM controls.

import type { GuestAnimalId } from '../../assets/animalModelsData';
import { GUESTS, REGULARS, STAMPS_PER_GIFT, nextVisit, visitMenu, type GuestBook } from '../../core/regulars';
import type { GuestIcons } from '../models/guestIcons';
import { starChest } from '../../core/lobbyRewards';
import { drawChestCloud, drawDockBadge, drawLobbyMotif, stitchAwning } from './lobbyArt';
import { dailyProgress, daysInMonth } from './dailyCalendar';
import { CHAPTER_THEMES, TOTAL_LEVELS } from '../../core/levels';
import { CLASSIC_MENU, NEW_MENU, SKU_BY_ID, SKU_LIST, type NewDish, type SkuId } from '../../core/skus';
import type { GameSnapshot, LevelDef } from '../../core/types';
import type { SafeArea } from '../../platform/index';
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
  leaderboardTab: 'friends' | 'global';
  weather: WeatherId;
  vistaTheme: VistaThemeId;
  tableTheme: TableThemeId;
  jukeboxTab: 'weather' | 'vista' | 'table';
  autoWeather: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  hapticsOn: boolean;
  trackIdx: number; // 0..2
  winAnimT: number;
  lastEarnedStars: number;
  maxComboThisLevel: number;
  canUndo: boolean;
  bannerToast: { text: string; alpha: number } | null;
  skuIcons: Record<SkuId, HTMLCanvasElement> | null;
  motion: UiMotionController;
}

export const VINYL_TRACKS: readonly string[] = [
  '午后海风 Bossa Nova',
  '日落棕榈 Lo-Fi',
  '星空露台 Ukulele',
];

const WEATHER_CARDS: ReadonlyArray<{ id: WeatherId; sprite: BrimSpriteId; label: string }> = [
  { id: 'morning_dew', sprite: 'weather_card_morning_dew', label: '晨光海盐' },
  { id: 'sunny', sprite: 'weather_card_sunny', label: '晴朗午后' },
  { id: 'sakura_sunset', sprite: 'weather_card_sunset', label: '蜜桃晚霞' },
  { id: 'lavender_dusk', sprite: 'weather_card_lavender_dusk', label: '紫霞微醺' },
  { id: 'rainy_mint', sprite: 'weather_card_rain', label: '暖棚听雨' },
  { id: 'starry_breeze', sprite: 'weather_card_starry', label: '星月萤火' },
];

const WEATHER_SHORT: Record<WeatherId, string> = {
  morning_dew: '晨光海盐',
  sunny: '晴朗午后',
  sakura_sunset: '蜜桃晚霞',
  lavender_dusk: '紫霞微醺',
  rainy_mint: '暖棚听雨',
  starry_breeze: '星月萤火',
};

const VISTA_CARDS: ReadonlyArray<{ id: VistaThemeId; sprite: BrimSpriteId; label: string; sub: string }> = [
  { id: 'palm_cove', sprite: 'vista_card_palm_cove', label: '椰林帆影湾', sub: '碧海白帆 · 椰树蜜桃岛' },
  { id: 'sakura_lighthouse', sprite: 'vista_card_lighthouse', label: '灯塔樱花堤', sub: '红白灯塔 · 樱瓣木栈桥' },
  { id: 'bamboo_cove', sprite: 'vista_card_bamboo', label: '竹影茶湾', sub: '竹林水车 · 小熊猫阿栗' },
  { id: 'coral_windmill', sprite: 'vista_card_windmill', label: '珊瑚风车礁', sub: '蓝顶风车 · 珊瑚拱门热气球' },
];

const TABLE_CARDS: ReadonlyArray<{ id: TableThemeId; label: string }> = [
  { id: 'honey_wood', label: '蜂蜜原木台' },
  { id: 'mosaic_tile', label: '海盐马赛克' },
  { id: 'white_driftwood', label: '白沙漂流木' },
  { id: 'rattan_linen', label: '奶油藤编垫' },
];

type BookEntry = { short: string; unlockLv: number; note: string };
const SKU_BOOK_META: Record<SkuId, BookEntry> = {
  ...Object.fromEntries(NEW_MENU.map(s => [s.id, {
    short: s.name, unlockLv: s.debut, note: s.note,
  }])) as Record<NewDish, BookEntry>,
  rose_martini: { short: '红粉佳人', unlockLv: 1, note: '红粉佳人 · 海边人气果味气泡饮，冰镇覆盆子酸甜清爽！' },
  blue_mojito: { short: '海盐莫吉托', unlockLv: 1, note: '海盐莫吉托 · 碎冰青柠叠新鲜薄荷叶，清爽解暑第一杯！' },
  berry_cake: { short: '草莓奶油', unlockLv: 1, note: '草莓奶油 · 绵密海绵胚配鲜甜草莓切面，一口治愈疲惫～' },
  caramel_pudding: { short: '焦糖布丁', unlockLv: 2, note: '焦糖布丁 · 晃动 Q 弹的琥珀焦糖布丁，顶上点缀鲜奶油！' },
  peach_bellini: { short: '蜜桃贝里尼', unlockLv: 3, note: '蜜桃贝里尼 · 日落海滩人气蜜桃果饮，果香清甜不腻口！' },
  matcha_mousse: { short: '抹茶千层', unlockLv: 4, note: '抹茶千层 · 层层薄饼夹宇治抹茶奶油，微苦回甘最耐吃！' },
  violet_fizz: { short: '紫罗兰气泡', unlockLv: 6, note: '紫罗兰气泡 · 海风露台限定紫苏气泡饮，气泡绵密超解渴！' },
  choco_cupcake: { short: '黑巧裱花杯', unlockLv: 8, note: '黑巧裱花杯 · 浓郁可可戚风配海盐奶油裱花，老饕私藏！' },
};

interface RivalRow {
  name: string;
  level: number;
  score: number;
  avatar: BrimSpriteId;
}

const FRIEND_RIVALS: readonly RivalRow[] = [
  { name: '海盐汽水', level: 38, score: 24680, avatar: 'avatar_fox_crown' },
  { name: '阿橘', level: 26, score: 18420, avatar: 'avatar_cat_tabby' },
  { name: '椰子糖', level: 22, score: 16950, avatar: 'avatar_dog_puppy' },
  { name: '晚风微凉', level: 18, score: 14120, avatar: 'avatar_bunny_white' },
  { name: '青柠加冰', level: 14, score: 12600, avatar: 'avatar_bear_stripe' },
];

const GLOBAL_RIVALS: readonly RivalRow[] = [
  { name: '白浪冲浪手', level: 96, score: 68400, avatar: 'avatar_fox_crown' },
  { name: '橘子汽水冰', level: 82, score: 54210, avatar: 'avatar_cat_tabby' },
  { name: '海岛甜品师', level: 71, score: 43890, avatar: 'avatar_dog_puppy' },
  { name: '椰风冰沙', level: 55, score: 31500, avatar: 'avatar_bunny_white' },
  { name: '珊瑚礁小蟹', level: 40, score: 22800, avatar: 'avatar_bear_stripe' },
];

export function computePlayerRankInfo(score: number, tab: 'friends' | 'global'): {
  rank: number;
  nextRival: RivalRow | null;
  diffToNext: number;
  overtakenName: string | null;
} {
  const list = tab === 'friends' ? FRIEND_RIVALS : GLOBAL_RIVALS;
  let aboveCount = 0;
  let nextRival: RivalRow | null = null;
  let overtakenName: string | null = null;
  for (const r of list) {
    if (r.score > score) {
      aboveCount++;
      nextRival = r;
    } else if (!overtakenName) {
      overtakenName = r.name;
    }
  }
  const rank = aboveCount + 1;
  const diffToNext = nextRival ? Math.max(10, nextRival.score - score) : 0;
  return { rank, nextRival, diffToNext, overtakenName };
}

function fmtNum(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

function highestUnlockedLevel(completedIds: Set<number>): number {
  let maxDone = 0;
  for (const id of completedIds) if (id > maxDone && id <= TOTAL_LEVELS) maxDone = id;
  return Math.min(TOTAL_LEVELS, maxDone + 1);
}

function drawSkuArt(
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

function drawStripedProgress(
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
function drawCtaSheen(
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
  if (t > 0.985 && kit.get('toggle_switch_on_teal')) {
    kit.draw(ctx, 'toggle_switch_on_teal', x, y, w, h);
    if (showText) {
      drawRoundedText(ctx, '开启', x + w * 0.28, y + h * 0.50, {
        weight: 800,
        size: Math.max(10, h * 0.39),
        color: '#fffef8',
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
    drawRoundedText(ctx, on ? '开启' : '关闭', on ? x + w * 0.33 : x + w * 0.67, y + h * 0.50, {
      weight: 800,
      size: Math.max(10, h * 0.44),
      color: on ? '#fffef8' : '#7a5c44',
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
    drawModalScrim(ctx, W, H, 0.28 * ent.alpha);
    ctx.save();
    ctx.globalAlpha = ent.alpha;
    ctx.translate(W * 0.5, H * 0.5 + ent.offsetY);
    ctx.scale(ent.scaleX, ent.scaleY);
    ctx.translate(-W * 0.5, -H * 0.5);
    if (st.screen === 'levels') drawU07LevelMap(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'book') drawU08CollectionBook(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'daily') drawU09DailySpecial(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'leaderboard') drawU10Leaderboard(ctx, W, H, safe, kit, st, hits);
    else if (st.screen === 'jukebox') drawU11Jukebox(ctx, W, H, safe, kit, st, hits);
    ctx.restore();
  } else {
    switch (st.screen) {
      case 'splash':
        drawU01Splash(ctx, W, H, safe, kit, st, hits);
        break;
      case 'lobby':
        drawU02Lobby(ctx, W, H, safe, kit, st, hits);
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

  if (st.screen !== 'lobby') drawBannerToast(ctx, kit, st, W, safe.top + 56, Math.min(W * .82, 300));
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
  // Driftwood brand logo gently floating over live 3D sunlit sea
  const bob = Math.sin(st.clock * 1.9) * 3.5;
  const logoW = Math.min(W * 0.84, 354);
  kit.drawFitWidth(ctx, 'logo_brim_breeze_driftwood', W * 0.5, H * 0.28 + bob, logoW, 0.5);

  // Scalloped loading cloud panel locked strictly to native 1388x402 aspect ratio!
  const panelW = Math.min(W * 0.90, 382);
  const panelH = panelW * (402 / 1388);
  const px = (W - panelW) * 0.5;
  const py = H - safe.bottom - panelH - 52;
  kit.draw(ctx, 'panel_loading_cloud', px, py, panelW, panelH);

  const pct = Math.min(100, Math.max(0, Math.round(st.splashProgress * 100)));
  const hintCopy =
    pct < 40
      ? `小螃蟹正在铺平沙滩... ${pct}%`
      : pct < 85
        ? `正在准备海边饮品与甜品... ${pct}%`
        : `海边小铺准备就绪！ ${pct}%`;
  drawRoundedText(ctx, hintCopy, W * 0.5, py + panelH * 0.31, {
    weight: 800,
    size: Math.max(14, Math.min(17, W * 0.041)),
    color: '#5c3f2b',
  });

  // Cleanly mask panel_loading_cloud's slightly elliptical freehand groove with its exact cream base (#fbefd8),
  // then render our mathematically concentric ACNH clay groove + striped teal fill (top === bottom === left === right rim!)
  const maskX = px + panelW * (36 / 560);
  const maskW = panelW * (489 / 560);
  const maskY = py + panelH * (75 / 162);
  const maskH = panelH * (42 / 162);
  ctx.save();
  roundRectPath(ctx, maskX, maskY, maskW, maskH, maskH * 0.5);
  ctx.fillStyle = '#fbefd8';
  ctx.fill();
  ctx.restore();

  const barX = px + panelW * (42 / 560);
  const barW = panelW * (478 / 560);
  const barY = py + panelH * (80 / 162);
  const barH = panelH * (31 / 162);
  drawStripedProgress(ctx, kit, barX, barY, barW, barH, st.splashProgress, false);

  const inner = kit.getProgressInnerRect(barX, barY, barW, barH);
  const crabX = inner.ix + Math.max(inner.ih * 0.65, inner.iw * st.splashProgress);
  const crabY = barY + barH * 0.48 + Math.sin(st.clock * 9.0) * 1.8;
  const crabW = Math.max(36, barH * 1.95);
  kit.drawContain(ctx, 'icon_crab_slider', crabX, crabY, crabW, crabW * 0.85, Math.sin(st.clock * 7.5) * 0.08);

  // Compliance footer
  drawRoundedText(ctx, '抵制不良游戏 · 适度游戏益脑 · 合理安排时间', W * 0.5, H - safe.bottom - 24, {
    weight: 700,
    size: Math.max(11, Math.min(12.5, W * 0.030)),
    color: '#634834',
  });

  // Tap anywhere to enter lobby quickly once ready
  hits.push({ id: 'splash_continue', x: 0, y: 0, w: W, h: H });
}

// ── U02: IAA Main Lobby over Live 3D Beach-Beer-Crab Macro Scene ──
function drawU02Lobby(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const topY = Math.max(safe.top + 7, Math.min(37, H * .039));
  const padX = Math.max(12, W * .032);
  const rankInfo = computePlayerRankInfo(st.totalScore, 'friends');

  // The avatar, score and settings share the left side of the safe area.
  const barH = Math.max(47, Math.min(57, W * .145, H * .076));
  const gearS = Math.min(47, barH * .86);
  const barW = Math.min(192, W * .68 - padX - gearS - 13);
  const avatar = barH * 1.16;
  const avX = padX + avatar * .435;
  const avY = topY + barH * .49;
  const textX = padX + avatar * .94;
  const textW = barW - avatar * .94 - 13;
  kit.drawThreeSlice(ctx, 'panel_player_top_bar', padX, topY, barW, barH, .34);
  ctx.save();
  ctx.shadowColor = '#70492738';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(avX, avY, avatar * .478, 0, Math.PI * 2);
  ctx.fillStyle = '#fff9e7';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, avatar * .407, 0, Math.PI * 2);
  const sky = ctx.createLinearGradient(0, topY, 0, topY + barH);
  sky.addColorStop(0, '#b2efe4');
  sky.addColorStop(1, '#59c8ae');
  ctx.fillStyle = sky;
  ctx.fill();
  ctx.restore();
  kit.drawContain(ctx, 'icon_player_avatar_hat', avX - 1, avY - 1, avatar * 1.01, avatar, -.07);

  const labelY = topY + barH * .279;
  const countW = st.totalStars < 100 ? 43 : 51;
  const countX = textX + textW - countW;
  const labelWidth = textW - countW - 4;
  drawRoundedText(ctx, labelWidth < 51 ? '总分' : '海风总分', textX, labelY, {
    weight: 800, size: Math.min(14.5, barH * .262), maxWidth: labelWidth,
    color: '#86583a', align: 'left',
  });
  ctx.save();
  roundRectPath(ctx, countX, labelY - 10, countW, 20, 10);
  ctx.fillStyle = '#ffdf8d';
  ctx.fill();
  ctx.restore();
  kit.drawContain(ctx, 'icon_star_filled', countX + 8, labelY - 1, 20, 20, -.12);
  drawRoundedText(ctx, String(st.totalStars), countX + countW * .5 + 7, labelY + .25, {
    weight: 900, size: 14.5, maxWidth: countW - 20, color: '#664124',
  });
  drawRoundedText(ctx, fmtNum(st.totalScore), textX, topY + barH * .648, {
    weight: 900, size: Math.min(22, barH * .397), maxWidth: textW, color: '#553825', align: 'left',
  });
  const gearX = padX + barW + 8;
  const gearY = topY + (barH - gearS) / 2;
  st.motion.withButtonTransform(ctx, 'open_pause', gearX + gearS / 2, gearY + gearS / 2, () => {
    kit.drawContain(ctx, 'btn_gear_circle_base', gearX + gearS / 2, gearY + gearS / 2, gearS, gearS);
    kit.drawContain(ctx, 'icon_gear_settings', gearX + gearS / 2, gearY + gearS * .48, gearS * .56, gearS * .56);
  });
  hits.push({ id: 'open_pause', x: gearX - 4, y: gearY - 4, w: gearS + 8, h: gearS + 8 });

  const chestW = Math.min(W - padX * 2, 367);
  const chestH = Math.max(63, Math.min(80, H * .096, chestW * .226));
  const chestX = (W - chestW) / 2;
  const chestY = Math.max(H * .115 + 3, topY + barH + 12);
  const chest = starChest(st.totalStars, st.starChestTier);
  st.motion.withButtonTransform(ctx, 'claim_star_chest', W / 2, chestY + chestH / 2, () => {
    ctx.save();
    ctx.translate(chestX, chestY);
    drawChestCloud(ctx, chestW, chestH, chest.ready);
    const giftX = chestW * .092;
    const giftY = chestH * .465;
    const size = Math.min(chestW * .191, chestH * .96);
    const hop = chest.ready ? Math.abs(Math.sin(st.clock * 4.7)) * -4 : Math.sin(st.clock * 2) * 1.3;
    const tilt = -.14 + (chest.ready ? Math.sin(st.clock * 5.5) * .085 : 0);
    ctx.save();
    ctx.shadowColor = '#80442134';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    kit.drawContain(ctx, 'icon_milestone_gift_7d', giftX, giftY + hop, size, size, tilt);
    ctx.restore();
    const sparkle = Math.sin(st.clock * 3.4);
    kit.drawContain(ctx, 'vfx_pt_star_gold', giftX + size * .45, giftY - size * .37 + hop, 13 + sparkle * 2, 15 + sparkle * 2);
    kit.drawContain(ctx, 'vfx_pt_star_gold', giftX - size * .392, giftY + size * .32, 12, 13);

    const left = chestW * .205;
    const right = chestW * .742;
    const titleY = chestH * .325;
    const titleSize = Math.min(17.5, chestH * .246);
    drawRoundedText(ctx, '海风星星礼盒', left, titleY, {
      weight: 900, size: titleSize, maxWidth: right - left - 72, color: '#593a28', align: 'left',
    });
    kit.drawContain(ctx, 'icon_star_filled', right - 57, titleY, 18, 19, -.13);
    drawRoundedText(ctx, `${chest.count}/${chest.needed}`, right, titleY, {
      weight: 900, size: Math.min(15, chestH * .223), maxWidth: 45, color: chest.ready ? '#d25527' : '#886044', align: 'right',
    });
    drawStripedProgress(ctx, kit, left, chestH * .56, right - left, Math.min(16.5, chestH * .213), st.motion.chestBar.value);

    const rewardW = chestW * .192;
    const rewardX = chestW * .864;
    if (chest.ready) {
      const pulse = 1 + Math.sin(st.clock * 5.6) * .038;
      ctx.translate(rewardX, chestH * .487);
      ctx.scale(pulse, pulse);
      ctx.rotate(-.051);
      kit.drawPill(ctx, 'intro_tag_coral', -rewardW / 2, -20, rewardW, 40, .32);
      drawRoundedText(ctx, '领取', 0, -1, { weight: 900, size: 16.5, color: '#fffdf5' });
    } else if (chest.finished) {
      kit.drawContain(ctx, 'icon_check_green', rewardX, chestH * .315, 24, 24);
      drawRoundedText(ctx, '已领完', rewardX, chestH * .637, { weight: 900, size: 14, color: '#237e71' });
    } else {
      const icons = ['icon_tool_hammer', 'icon_tool_reroll', 'icon_tool_wand'] as const;
      const s = Math.min(chestH * .35, rewardW * .39);
      icons.forEach((icon, i) => {
        const x = rewardX + (i - 1) * rewardW * .315;
        const y = chestH * (i === 1 ? .30 : .357);
        kit.drawContain(ctx, icon, x, y, s, s, (i - 1) * .16);
      });
      drawRoundedText(ctx, '道具各+1', rewardX, chestH * .631, {
        weight: 900, size: Math.min(chestH * .192, 14), color: '#79532c', maxWidth: rewardW,
      });
    }
    ctx.restore();
  });
  hits.push({ id: 'claim_star_chest', x: chestX, y: chestY, w: chestW, h: chestH });

  // 3. Four IAA Floating Wing Badges framing the open 3D ocean, island, sailboat & walking crab!
  const wingS = Math.max(58, Math.min(72, W * 0.168));
  const wingY1 = chestY + chestH + Math.max(12, H * 0.016);
  const wingY2 = wingY1 + wingS + Math.max(10, H * 0.016);
  const leftX = padX;
  const rightX = W - padX - wingS;

  const drawWing = (
    id: string,
    x: number,
    yBase: number,
    phase: number,
    icon: BrimSpriteId,
    label: string,
    badge?: { text: string; bg: 'yellow' | 'coral' },
  ) => {
    const y = yBase + Math.sin(st.clock * 2.0 + phase) * 2.2;
    const cx = x + wingS * 0.5;
    const cy = y + wingS * 0.5;
    st.motion.withButtonTransform(ctx, id, cx, cy, () => {
      kit.draw(ctx, 'wing_circle_base', x, y, wingS, wingS);
      ctx.save();
      ctx.shadowColor = 'rgba(84, 54, 26, 0.22)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      kit.drawContain(ctx, icon, cx, y + wingS * 0.38, wingS * 0.56, wingS * 0.54);
      ctx.restore();
      drawRoundedText(ctx, label, cx, y + wingS * 0.75, {
        weight: 800,
        size: Math.max(11.5, wingS * 0.185),
        color: '#5c3f2b',
      });
      if (badge) {
        const bx = x + wingS * 0.82;
        const by = y + wingS * 0.12;
        // Cute periodic lively hop-wiggle on unread coral reward badge!
        const hopCycle = (st.clock + phase) % 2.6;
        const hop = badge.bg === 'coral' && hopCycle < 0.45 ? Math.sin((hopCycle / 0.45) * Math.PI) : 0;
        const bSc = 1 + hop * 0.18;
        ctx.save();
        ctx.translate(bx, by - hop * 3.5);
        ctx.scale(bSc, bSc);
        if (badge.bg === 'coral') {
          ctx.fillStyle = '#f26956';
          ctx.shadowColor = 'rgba(130, 42, 30, 0.25)';
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = '#fff9ea';
          ctx.lineWidth = 2;
          ctx.stroke();
          drawRoundedText(ctx, badge.text, 0, 0, { weight: 800, size: 11, color: '#fffef8' });
        } else {
          roundRectPath(ctx, -22, -11, 44, 22, 11);
          ctx.fillStyle = '#ffe06b';
          ctx.fill();
          ctx.strokeStyle = '#fff9e4';
          ctx.lineWidth = 2;
          ctx.stroke();
          drawRoundedText(ctx, badge.text, 0, 0, { weight: 800, size: 11, color: '#6b4728' });
        }
        ctx.restore();
      }
    });
    hits.push({ id, x: x - 4, y: yBase - 4, w: wingS + 8, h: wingS + 8 });
  };

  drawWing('open_leaderboard', leftX, wingY1, 0.0, 'icon_trophy_shell', '排行榜', {
    text: `第${rankInfo.rank}`,
    bg: 'yellow',
  });
  drawWing('open_book', leftX, wingY2, 1.4, 'icon_book_leaf', '图鉴');
  drawWing(
    'claim_supply',
    rightX,
    wingY1,
    0.7,
    'icon_supply_bag',
    '补给',
    st.supplyClaimedToday ? undefined : { text: '领', bg: 'coral' },
  );
  drawWing('open_jukebox', rightX, wingY2, 2.1, 'icon_vinyl_disc_note', '点唱机');

  // A sunshade over the counter, with two smaller illustrated destinations below it.
  const botBase = H - safe.bottom - Math.max(13, H * .021);
  const subH = Math.min(67, Math.max(50, H * .077), W * .165);
  const dockW = Math.min(W * .895, 358);
  const dockX = (W - dockW) / 2;
  const subGap = 9;
  const subW = (dockW - subGap) / 2;
  const subY = botBase - subH;
  const ctaH = Math.min(dockW * .293, Math.max(74, H * .121));
  const ctaY = subY - ctaH - Math.max(6, H * .008);
  const pulse = 1 + Math.sin(st.clock * 2.65) * .012;
  const titleX = dockW * .547;
  st.motion.withButtonTransform(ctx, 'start_play', W / 2, ctaY + ctaH / 2, () => {
    ctx.save();
    ctx.translate(dockX, ctaY);
    ctx.save();
    ctx.shadowColor = '#83411e42';
    ctx.shadowOffsetY = 4;
    ctx.shadowBlur = 9;
    // Cast a single shadow so short screens never show seams between sprite slices.
    roundRectPath(ctx, 6, ctaH * .12, dockW - 12, ctaH * .80, ctaH * .40);
    ctx.fillStyle = '#25b89d';
    ctx.fill();
    ctx.restore();
    kit.drawPill(ctx, 'cta_primary_teal_arched', 0, 0, dockW, ctaH, .30);
    drawCtaSheen(ctx, 0, 0, dockW, ctaH, st.clock, 3.8);
    stitchAwning(ctx, dockW, ctaH);

    const counter = Math.min(dockW * .277, ctaH * 1.045);
    drawLobbyMotif(ctx, kit, 'stall', dockW * .146, ctaH * .432, counter, -.09 + .022 * Math.sin(st.clock * 2.65));
    const wink = .5 + .5 * Math.sin(st.clock * 3.1);
    kit.drawContain(ctx, 'vfx_pt_star_gold', dockW * .248, ctaH * .235, 15 + 4 * wink, 18 + 4 * wink, .18);
    kit.drawContain(ctx, 'vfx_pt_star_gold', dockW * .056, ctaH * .70, 15, 17, -.11);

    const curLv = highestUnlockedLevel(st.completedIds);
    const chapter = CHAPTER_THEMES[Math.floor((curLv - 1) / 5)] ?? '海风序曲';
    drawArcedRoundedText(ctx, '开始摆摊', titleX, ctaH * .368, 3.1, {
      weight: 900, size: Math.min(33, ctaH * .364), color: '#fffef8',
      strokeWidth: 2, strokeColor: '#178f7e66', shadowColor: '#07645888', shadowBlur: 2, shadowY: 3,
    });
    drawRoundedText(ctx, `第 ${curLv} 关 · ${chapter}`, titleX, ctaH * .688, {
      weight: 800, size: Math.min(15.5, ctaH * .159), color: '#ffffef', maxWidth: dockW * .49,
      shadowColor: '#146955', shadowBlur: 3, shadowY: 1,
    });

    // A pearl arrow moves with the main action, leaving room for the streak flag.
    const arrowX = dockW * .872 + 1.7 * Math.sin(st.clock * 2.65);
    const arrowY = ctaH * .514;
    const arm = ctaH * .091;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(arrowX - arm * .42, arrowY - arm);
    ctx.lineTo(arrowX + arm * .56, arrowY);
    ctx.lineTo(arrowX - arm * .42, arrowY + arm);
    ctx.lineWidth = arm * .89;
    ctx.strokeStyle = '#fff8c4';
    ctx.shadowColor = '#137e6f';
    ctx.shadowOffsetY = 2;
    ctx.shadowBlur = 2;
    ctx.stroke();
    ctx.restore();
    if (st.streak > 0) {
      const tagW = Math.min(99, 78 + String(st.streak).length * 5);
      const tagH = Math.min(37, ctaH * .41);
      ctx.translate(dockW - tagW * .51, ctaH * .085);
      ctx.rotate(.085 + Math.sin(st.clock * 3.1) * .023);
      kit.drawPill(ctx, 'tag_streak_coral', -tagW / 2, -tagH / 2, tagW, tagH, .30);
      drawRoundedText(ctx, `${st.streak}连胜`, 10, -tagH * .054, {
        maxWidth: tagW - 34, weight: 900, size: 14, color: '#fffef7',
      });
    }
    ctx.restore();
  }, pulse);
  hits.push({ id: 'start_play', x: dockX, y: ctaY, w: dockW, h: ctaH });

  for (const daily of [false, true]) {
    const id = daily ? 'open_daily' : 'open_levels';
    const bx = daily ? dockX + subW + subGap : dockX;
    st.motion.withButtonTransform(ctx, id, bx + subW / 2, subY + subH / 2, () => {
      ctx.save();
      ctx.translate(bx, subY);
      drawDockBadge(ctx, subW, subH, daily);
      const size = Math.min(subW * .38, subH * 1.08);
      drawLobbyMotif(ctx, kit, daily ? 'calendar' : 'island', subW * .19, subH * .435, size, daily ? -.15 : -.08);
      const center = subW * .655;
      drawRoundedText(ctx, daily ? '每日挑战' : '海岛百关', center, subH * .32, {
        weight: 900, size: Math.min(18, subW * .107), maxWidth: subW * .52, color: '#5a3825',
      });
      const doneToday = daily && st.dailyPlayedToday;
      const sub = daily ? (doneToday ? '已打卡' : '积分 ×2') : `${st.completedIds.size} / ${TOTAL_LEVELS}`;
      if (doneToday) kit.drawContain(ctx, 'icon_check_green', center - 24, subH * .686, 14, 14);
      drawRoundedText(ctx, sub, center + (doneToday ? 8 : 0), subH * .682, {
        weight: 800, size: Math.min(14.5, subH * .246), maxWidth: subW * .45,
        color: daily && !doneToday ? '#9a4624' : '#247a6c',
      });
      ctx.restore();
    });
    hits.push({ id, x: bx, y: subY, w: subW, h: subH });
  }
  // Leave both rows of shortcuts, the score and the bottle unobstructed.
  drawBannerToast(ctx, kit, st, W, wingY1 + wingS * .5 - 21, Math.min(246, W - 2 * (padX + wingS + 9)));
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

  drawRoundedText(ctx, '海岛百关', m.x + m.w * 0.085, hdrY, {
    weight: 900,
    size: Math.max(22, m.w * 0.068),
    color: '#5a3d29',
    align: 'left',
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

  // 5-Tab fused cloud strip (1-20 .. 81-100)
  const tabX = m.x + m.w * 0.055;
  const tabW = m.w * 0.89;
  const tabH = Math.max(34, m.h * 0.060);
  const tabY = m.y + m.h * 0.138;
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
      drawRoundedText(ctx, `第${chStart}-${chStart + 3}章`, sx + segW * 0.5, tabY - 6.5, {
        weight: 800,
        size: 10,
        color: '#fffef8',
      });
    }
    drawRoundedText(ctx, ranges[i], sx + segW * 0.5, tabY + tabH * 0.51, {
      weight: 800,
      size: Math.max(11, m.w * 0.032),
      color: active ? '#fffef8' : '#6b4c36',
    });
    hits.push({ id: 'levels_page', x: sx, y: tabY - 4, w: segW, h: tabH + 8, payload: i });
  }

  // Sawtooth difficulty column headers
  const gridX = m.x + m.w * 0.055;
  const gridW = m.w * 0.89;
  const colGap = 6;
  const cardW = (gridW - colGap * 4) / 5;
  const colHdrY = tabY + tabH + 20;
  const diffCols: Array<{ label: string; icon: BrimSpriteId; card: BrimSpriteId }> = [
    { label: '简单', icon: 'icon_leaf_mint', card: 'card_wave_mint' },
    { label: '简单', icon: 'icon_leaf_mint', card: 'card_wave_mint' },
    { label: '中等', icon: 'icon_leaf_mint', card: 'card_wave_yellow' },
    { label: '困难', icon: 'icon_leaf_mint', card: 'card_wave_peach' },
    { label: '极难', icon: 'icon_crown_gold', card: 'card_wave_sky' },
  ];
  for (let c = 0; c < 5; c++) {
    const cx = gridX + c * (cardW + colGap) + cardW * 0.5;
    kit.drawContain(ctx, diffCols[c].icon, cx, colHdrY - 10, 18, 16);
    drawRoundedText(ctx, diffCols[c].label, cx, colHdrY + 6, {
      weight: 800,
      size: 11,
      color: c === 4 ? '#9b5c22' : '#6c4d37',
    });
  }

  // 4×5 Level Card Grid (every card strictly aspect-locked near 1:1 square so wave tiles NEVER squash!)
  const gridTop = colHdrY + 18;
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

    const isDone = st.completedIds.has(lvId);
    const isCurrent = lvId === curUnlocked || lvId === st.level.id;
    const stars = st.levelStars[lvId] ?? 0;

    const cardSprite: BrimSpriteId = isCurrent ? 'card_current_yellow_stripe' : diffCols[c].card;
    kit.draw(ctx, cardSprite, cx, cy, drawCardW, cardH);

    // Top-right status badge (green check / boss crown / star)
    if (isDone) {
      kit.drawContain(ctx, 'icon_check_green', cx + drawCardW - 6, cy + 7, 16, 16);
    } else if (c === 4) {
      kit.drawContain(ctx, isCurrent ? 'icon_crown_gold' : 'icon_star_filled', cx + drawCardW - 7, cy + 6, 17, 15);
    }

    drawRoundedText(ctx, String(lvId), cx + drawCardW * 0.5, cy + cardH * 0.36, {
      weight: 900,
      size: Math.max(15, drawCardW * 0.34),
      color: '#5a3d29',
    });

    if (isDone || isCurrent) {
      const starSz = Math.max(10, drawCardW * 0.21);
      const sp = starSz * 1.02;
      for (let s = 0; s < 3; s++) {
        const sx = cx + drawCardW * 0.5 + (s - 1) * sp;
        const sy = cy + cardH * 0.67;
        kit.drawContain(ctx, s < stars ? 'icon_star_filled' : 'icon_star_empty', sx, sy, starSz, starSz);
      }
      if (isCurrent) {
        const bw = drawCardW * 0.72;
        ctx.save();
        roundRectPath(ctx, cx + (drawCardW - bw) * 0.5, cy + cardH - 12, bw, 15, 7.5);
        ctx.fillStyle = '#2ebca7';
        ctx.fill();
        ctx.restore();
        drawRoundedText(ctx, '当前', cx + drawCardW * 0.5, cy + cardH - 4, {
          weight: 800,
          size: 9.5,
          color: '#fffef8',
        });
      }
    } else {
      const modeTag = lvDef?.archetype === 'order' ? '点单' : '打包';
      drawRoundedText(ctx, modeTag, cx + drawCardW * 0.5, cy + cardH * 0.68, {
        weight: 700,
        size: Math.max(9.5, drawCardW * 0.19),
        color: '#7a5c44',
      });
    }

    hits.push({ id: 'select_level', x: slotX, y: cy, w: cardW, h: cardH, payload: lvId });
  }

  // Bottom action buttons: 返回大厅 + 每日特调·双倍积分 (measured pill body centers!)
  const backW = gridW * 0.34;
  kit.drawPill(ctx, 'pill_secondary_cream', gridX, botBarY, backW, botBarH, 0.34);
  drawRoundedText(ctx, '返回大厅', gridX + backW * 0.5, botBarY + botBarH * 0.458, {
    weight: 800,
    size: Math.max(13, m.w * 0.036),
    color: '#5b3f2b',
  });
  hits.push({ id: 'go_lobby', x: gridX, y: botBarY, w: backW, h: botBarH });

  const dailyX = gridX + backW + 8;
  const dailyW = gridW - backW - 8;
  kit.drawPill(ctx, 'cta_primary_teal_arched', dailyX, botBarY, dailyW, botBarH, 0.28);
  kit.drawContain(ctx, 'icon_leaf_mint', dailyX + 20, botBarY + botBarH * 0.46, 18, 18);
  drawRoundedText(ctx, '每日挑战 · 双倍积分', dailyX + dailyW * 0.54, botBarY + botBarH * 0.46, {
    weight: 900,
    size: Math.max(12.5, Math.min(15.5, dailyW * 0.080)),
    color: '#fffef8',
  });
  hits.push({ id: 'open_daily', x: dailyX, y: botBarY, w: dailyW, h: botBarH });
}

// ── U08: 吧台图鉴 (Bar Collection Book) ──
function drawGuestBook(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, st: MetaRenderState, hits: HitRegion[],
  x: number, y: number, w: number, h: number,
): void {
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
    drawRoundedText(ctx, GUESTS[id].name, cx, py + cardH * .745, {
      weight: 900, size: Math.min(15, cardH * .155), color: '#593a29',
    });
    const pitch = Math.min(cardH * .138, cardW * .15);
    for (let j = 0; j < STAMPS_PER_GIFT; j++) {
      kit.drawContain(ctx, j < stamps ? 'icon_star_filled' : 'icon_star_empty',
        cx + (j - 2) * pitch, py + cardH * .90, pitch, pitch);
    }
    hits.push({ id: 'book_guest', x: px, y: py, w: cardW, h: cardH, payload: id });
  }

  const visit = nextVisit(book, chosen);
  const profile = GUESTS[chosen];
  const unlocked = book.stamps[chosen] === STAMPS_PER_GIFT;
  const top = y + cardH * 2 + gap + 11;
  const height = y + h - top;
  const title = unlocked ? profile.name + '的回礼' : profile.name + '的第' + visit.number + '次来访';
  const pad = w * .055;
  const orderH = height * .51;
  drawHorizontalWaveCard(ctx, x, top, w, orderH, 'mint');
  drawRoundedText(ctx, title, x + pad, top + orderH * .32, {
    weight: 900, size: Math.min(17, orderH * .228), color: '#397968', align: 'left',
  });
  const menu = visitMenu(visit);
  const icon = Math.min(34, orderH * .44);
  menu.forEach((dish, i) => {
    const cx = x + w - pad - (menu.length - i - .5) * (icon + 4);
    drawSkuArt(ctx, kit, dish, cx, top + orderH * .305, icon, icon, st.skuIcons);
  });
  drawRoundedText(ctx, unlocked ? profile.thanks : profile.lines[visit.number - 1],
    x + pad, top + orderH * .734, {
      weight: 700, size: Math.min(14.5, orderH * .19), color: '#67432f', align: 'left', maxWidth: w - pad * 2,
    });

  const stripY = top + orderH + 8;
  const stripH = y + h - stripY;
  const cy = stripY + stripH / 2;
  kit.drawPill(ctx, 'strip_tasting_mint', x, stripY, w, stripH, .16);
  const gift = art?.gifts[chosen];
  const giftSize = Math.min(.18 * w, stripH * .84);
  if (gift) ctx.drawImage(gift, x + 7, cy - giftSize / 2, giftSize, giftSize);
  const labelX = x + giftSize + 12;
  drawRoundedText(ctx, profile.gift, labelX, cy - stripH * .14, {
    weight: 900, size: Math.min(14.5, stripH * .22), color: '#5b3929', align: 'left',
  });
  const status = unlocked ? (book.display === chosen ? '已摆上吧台' : '已收藏') : '集满五颗星星领取';
  drawRoundedText(ctx, status, labelX, cy + stripH * .16, {
    weight: 700, size: Math.min(12, stripH * .18), color: '#486f64', align: 'left',
  });
  const btnH = Math.min(46, stripH * .70);
  const btnW = w * (unlocked ? .213 : .30);
  function action(id: string, text: string, right: number, primary: boolean) {
    const bx = right - btnW;
    const by = cy - btnH / 2;
    st.motion.withButtonTransform(ctx, id, bx + btnW / 2, cy, () => {
      kit.drawPill(ctx, primary ? 'btn_cta_yellow_stripe' : 'pill_secondary_cream', bx, by, btnW, btnH, .32);
      drawRoundedText(ctx, text, bx + btnW / 2, cy - 1, {
        weight: 900, size: Math.min(16, btnH * .4), color: '#5d3d29',
      });
    });
    hits.push({ id, x: bx, y: by, w: btnW, h: btnH });
  }
  action('visit_guest', unlocked ? '重温' : '接单', x + w - 10, !unlocked);
  if (unlocked) action('display_gift', book.display === chosen ? '收起' : '摆上', x + w - 14 - btnW, true);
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
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.072;
  const curUnlockedLv = Math.max(5, highestUnlockedLevel(st.completedIds));
  const collected = (id: SkuId) => curUnlockedLv >= SKU_BOOK_META[id].unlockLv || st.skuServedCounts[id] > 0;
  const unlockedCount = SKU_LIST.filter(s => collected(s.id)).length;

  const guests = st.bookTab === 'guests';
  const counter = guests
    ? REGULARS.reduce((total, id) => total + st.guestBook.stamps[id], 0) + ' / ' + (REGULARS.length * STAMPS_PER_GIFT)
    : unlockedCount + ' / ' + SKU_LIST.length;

  drawRoundedText(ctx, guests ? '常客手册' : '美食图鉴', m.x + m.w * 0.14, hdrY, {
    weight: 900,
    size: Math.max(22, m.w * 0.068),
    color: '#5a3d29',
    align: 'left',
  });

  const cntX = m.x + m.w * 0.52;
  const cntW = 60;
  const cntH = 24;
  kit.drawPill(ctx, 'pill_setting_value_beige', cntX, hdrY - cntH * 0.5, cntW, cntH, 0.34);
  drawRoundedText(ctx, counter, cntX + cntW * 0.5, hdrY + 0.5, {
    weight: 800,
    size: 12.5,
    color: '#5d402c',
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
    { key: 'skus', label: '经典菜单' },
    { key: 'specials', label: '海岛新品' },
    { key: 'guests', label: '常客手册' },
    { key: 'mechanics', label: '玩法机关' },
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
      size: Math.max(13.5, m.w * 0.040),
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
      const info = SKU_BOOK_META[sku.id];
      const r = Math.floor(i / 2);
      const c = i % 2;
      const cx = gridX + c * (cardW + colGap);
      const cy = gridTop + r * (cardH + rowGap);
      const unlocked = collected(sku.id);
      const selected = st.bookSelectedSku === sku.id;

      // Crisp horizontal ACNH pastel wave card (ZERO squashed square sprite!)
      drawHorizontalWaveCard(ctx, cx, cy, cardW, cardH, themeCycle[i % themeCycle.length], selected);

      if (unlocked || tasting) {
        drawSkuArt(ctx, kit, sku.id, cx + cardW * 0.24, cy + cardH * 0.48, cardW * 0.36, cardH * 0.78, st.skuIcons);
        drawRoundedText(ctx, info.short, cx + cardW * 0.67, cy + cardH * 0.34, {
          weight: 800,
          size: Math.max(12, cardW * 0.092),
          color: '#5a3d29',
          maxWidth: cardW * 0.54,
        });
        const pillW = cardW * 0.46;
        const pillH = Math.max(19, cardH * 0.27);
        const px = cx + cardW * 0.44;
        const py = cy + cardH * 0.56;
        kit.drawPill(ctx, 'pill_olive_badge', px, py, pillW, pillH, 0.34);
        const count = st.skuServedCounts[sku.id] ?? 0;
        drawRoundedText(ctx, unlocked ? `售出 ${count}` : `第${info.unlockLv}关`, px + pillW * 0.5, py + pillH * 0.482, {
          weight: 800,
          size: Math.max(10, pillH * 0.50),
          color: '#fffef8',
        });
        hits.push({ id: 'book_select_sku', x: cx, y: cy, w: cardW, h: cardH, payload: sku.id });
      } else {
        const lockSprite: BrimSpriteId = sku.category === 'cocktail' ? 'sku_locked_cocktail' : 'sku_locked_cup';
        kit.drawContain(ctx, lockSprite, cx + cardW * 0.25, cy + cardH * 0.48, cardW * 0.36, cardH * 0.76);
        drawRoundedText(ctx, `第${info.unlockLv}关解锁`, cx + cardW * 0.67, cy + cardH * 0.50, {
          weight: 800,
          size: Math.max(12, cardW * 0.088),
          color: '#7a5d45',
        });
      }
    }

    // Bottom tasting strip (aspect-safe!)
    kit.drawPill(ctx, 'strip_tasting_mint', gridX, stripY, gridW, stripH, 0.16);
    const selInfo = SKU_BOOK_META[st.bookSelectedSku];
    drawSkuArt(ctx, kit, st.bookSelectedSku, gridX + stripH * 0.55, stripY + stripH * 0.48, stripH * 0.70, stripH * 0.82, st.skuIcons);
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 178, 166, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gridX + stripH * 1.04, stripY + 12);
    ctx.lineTo(gridX + stripH * 1.04, stripY + stripH - 12);
    ctx.stroke();
    ctx.restore();

    const noteX = gridX + stripH * 1.18;
    const buttonW = gridW * 0.24;
    const noteMaxW = gridW - stripH * 1.32 - (tasting ? buttonW + 12 : 0);
    if (tasting) {
      const x = gridX + gridW - buttonW - 10;
      const h = Math.min(44, stripH * 0.68);
      const y = stripY + (stripH - h) / 2;
      kit.drawPill(ctx, 'btn_cta_yellow_stripe', x, y, buttonW, h, 0.34);
      drawRoundedText(ctx, '试做', x + buttonW / 2, y + h * 0.48, {
        weight: 900, size: Math.min(17, h * 0.41), color: '#67401c',
      });
      hits.push({ id: 'taste_sku', x, y, w: buttonW, h });
    }
    const parts = selInfo.note.split('，');
    drawRoundedText(ctx, parts[0] + (parts.length > 1 ? '，' : ''), noteX, stripY + stripH * 0.36, {
      weight: 800,
      size: Math.max(11.5, stripH * 0.19),
      color: '#4e3727',
      align: 'left',
      maxWidth: noteMaxW,
    });
    if (parts[1]) {
      drawRoundedText(ctx, parts[1], noteX, stripY + stripH * 0.66, {
        weight: 700,
        size: Math.max(11, stripH * 0.175),
        color: '#634937',
        align: 'left',
        maxWidth: noteMaxW,
      });
    }
  } else {
    // 玩法机关 (Seaside Stall Mechanics Reference — crisp horizontal pastel wave cards with rich-text bouncy keywords!)
    const items: Array<{ sprite: BrimSpriteId; title: string; desc: string; theme: 'mint' | 'peach' | 'yellow' | 'sky' }> = [
      {
        sprite: 'icon_goal_cocktail',
        title: '满 6 自动打包',
        desc: '相邻托盘同款自动聚拢，凑满{amber:6个相同物品}即自动打包{teal:1盘}！',
        theme: 'mint',
      },
      {
        sprite: 'icon_goal_cooler',
        title: '绑带海滩冰桶',
        desc: '在冰桶{teal:四周相邻格}完成满6打包，即可逐层{coral:解开绑带}腾空位！',
        theme: 'yellow',
      },
      {
        sprite: 'icon_star_filled',
        title: '连续打包加分',
        desc: '将{amber:双色托盘}摆在{teal:中央空格}，触发{coral:连续打包}赢取高倍连击分！',
        theme: 'peach',
      },
      {
        sprite: 'icon_tool_hammer',
        title: '碎盘锤 & 清整列',
        desc: '{coral:碎盘锤}单点敲开冰桶/托盘，{blue:魔法棒}瞬间横扫整列{amber:绝境翻盘}！',
        theme: 'sky',
      },
    ];
    const gap = 9;
    const rowH = Math.min(84, (stripY + stripH - gridTop - gap * 3) / 4);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = gridTop + i * (rowH + gap);
      drawHorizontalWaveCard(ctx, gridX, ry, gridW, rowH, it.theme, false);
      ctx.save();
      ctx.shadowColor = 'rgba(84, 54, 26, 0.22)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      kit.drawContain(ctx, it.sprite, gridX + 42, ry + rowH * 0.5, 56, 52);
      ctx.restore();
      drawRoundedText(ctx, it.title, gridX + 82, ry + rowH * 0.27, {
        weight: 900,
        size: Math.max(13.2, rowH * 0.185),
        color: '#5a3d29',
        align: 'left',
      });
      const descSz = Math.max(10.8, Math.min(12.2, rowH * 0.148));
      drawRichText(ctx, it.desc, gridX + 82, ry + rowH * 0.65, {
        weight: 700,
        keywordWeight: 900,
        size: descSz,
        baseColor: '#6e503a',
        align: 'left',
        valign: 'middle',
        maxWidth: gridW - 94,
        lineHeight: descSz * 1.32,
        maxLines: 2,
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
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.068;

  drawRoundedText(ctx, '每日挑战', m.x + m.w * 0.09, hdrY, {
    weight: 900,
    size: Math.max(22, m.w * 0.068),
    color: '#5a3d29',
    align: 'left',
  });
  const monthBadgeX = m.x + m.w * 0.48;
  const now = new Date();
  const monthNum = now.getMonth() + 1;
  const dayNum = now.getDate();
  const days = daysInMonth(now);
  kit.drawPill(ctx, 'pill_olive_badge', monthBadgeX, hdrY - 14, 62, 28, 0.34);
  drawRoundedText(ctx, `${monthNum}月`, monthBadgeX + 31, hdrY - 0.5, {
    weight: 900,
    size: 14,
    color: '#fffef6',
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
  ctx.save();
  roundRectPath(ctx, rightCx - 64, banY + banH * 0.11, 128, 22, 11);
  ctx.fillStyle = '#f26d5b';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, `${monthNum}月${dayNum}日 · 今日限定`, rightCx, banY + banH * 0.11 + 11.5, {
    weight: 800,
    size: 11,
    color: '#fffef8',
  });
  drawRoundedText(ctx, '日落海滩美食局', rightCx, banY + banH * 0.53, {
    weight: 900,
    size: Math.max(17, m.w * 0.050),
    color: '#5a3d29',
  });
  drawRichText(ctx, '完成 {amber:12份} 点单并开冰桶 · 积分 {coral:×2}', rightCx, banY + banH * 0.79, {
    weight: 800,
    keywordWeight: 900,
    size: 11.2,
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
  drawRoundedText(ctx, '本月打卡进度', banX + 28, progTop + 9, {
    weight: 900,
    size: Math.max(14, m.w * 0.041),
    color: '#5a3d29',
    align: 'left',
  });
  const checkedSet = new Set(st.dailyCheckedDays);
  const checkedCnt = checkedSet.size;
  drawRoundedText(ctx, `已打卡 ${checkedCnt} 天`, banX + innerW - 6, progTop + 9, {
    weight: 800, size: 13, color: '#17786e', align: 'right',
  });

  // Reward icons and bar share one scale. Leave room for the final badge at the end cap.
  const barY = progTop + m.h * 0.094;
  const barX = banX + 5;
  const barW = innerW - 25;
  const barH = 13;
  const { ix, iw } = kit.getProgressInnerRect(barX, barY, barW, barH);
  drawStripedProgress(ctx, kit, barX, barY, barW, barH, st.motion.dailyBar.value);
  const milestones: [number, BrimSpriteId][] = [
    [7, 'icon_milestone_gift_7d'], [15, 'icon_vinyl_disc_note'], [30, 'icon_milestone_umbrella_30d'],
  ];
  for (const [day, icon] of milestones) {
    if (day > days) continue;
    const mx = ix + iw * dailyProgress(day, days);
    const sz = Math.min(25, m.h * 0.047);
    kit.drawContain(ctx, icon, mx, barY - sz * 0.54, sz, sz);
    const lit = checkedCnt >= day && st.motion.dailyBar.value >= dailyProgress(day, days) - 0.005;
    drawRoundedText(ctx, day + '天', mx, barY + 21, {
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
  drawRoundedText(ctx, st.dailyPlayedToday ? '再战今日挑战' : '开始今日挑战', m.x + m.w * 0.53, ctaY + ctaH * 0.46, {
    weight: 900,
    size: Math.max(16, ctaH * 0.36),
    color: '#fffef8',
  });
  hits.push({ id: 'start_daily', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U10: 海风高分榜 (High-Score Leaderboard) ──
function drawU10Leaderboard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.068;

  kit.drawContain(ctx, 'icon_trophy_shell', m.x + m.w * 0.20, hdrY, 44, 40);
  drawRoundedText(ctx, '海风高分榜', m.x + m.w * 0.53, hdrY, {
    weight: 900,
    size: Math.max(23, m.w * 0.072),
    color: '#5a3d29',
  });

  // 2-Tab switcher: 微信好友榜 | 全服本周榜
  const tabX = m.x + m.w * 0.08;
  const tabW = m.w * 0.84;
  const tabH = Math.max(36, m.h * 0.062);
  const tabY = m.y + m.h * 0.130;
  kit.drawPill(ctx, 'tab_cloud_strip_fused', tabX, tabY, tabW, tabH, 0.12);
  const halfW = tabW * 0.5;
  const tabs: Array<{ key: 'friends' | 'global'; label: string }> = [
    { key: 'friends', label: '微信好友榜' },
    { key: 'global', label: '全服本周榜' },
  ];
  for (let i = 0; i < 2; i++) {
    const sx = tabX + i * halfW;
    const active = st.leaderboardTab === tabs[i].key;
    if (active) {
      ctx.save();
      roundRectPath(ctx, sx + 3, tabY + 3, halfW - 6, tabH - 6, (tabH - 6) * 0.5);
      ctx.fillStyle = '#2ebca7';
      ctx.fill();
      ctx.restore();
    }
    drawRoundedText(ctx, tabs[i].label, sx + halfW * 0.5, tabY + tabH * 0.51, {
      weight: 800,
      size: Math.max(13.5, m.w * 0.040),
      color: active ? '#fffef8' : '#644632',
    });
    hits.push({ id: 'leaderboard_tab', x: sx, y: tabY, w: halfW, h: tabH, payload: tabs[i].key });
  }

  const rivals = st.leaderboardTab === 'friends' ? FRIEND_RIVALS : GLOBAL_RIVALS;
  const pad = m.w * 0.048;
  const innerW = m.w - pad * 2;

  // Soft pastel blue sky & beach vignette card framing the 3-Tier Podium (matches U10 mockup!)
  const vigTop = tabY + tabH + 10;
  const podH = innerW * (440 / 1465);
  const podY = vigTop + Math.max(40, m.h * 0.072);
  const podX = m.x + pad;
  const vigH = podY - vigTop + podH * 0.72;
  ctx.save();
  roundRectPath(ctx, podX + 4, vigTop, innerW - 8, vigH, 18);
  const skyGrad = ctx.createLinearGradient(0, vigTop, 0, vigTop + vigH);
  skyGrad.addColorStop(0, '#c8ecfb');
  skyGrad.addColorStop(0.55, '#dff6fc');
  skyGrad.addColorStop(1, '#f7f1de');
  ctx.fillStyle = skyGrad;
  ctx.fill();
  ctx.restore();

  // Avatars seated snugly atop each podium tier (#2 left, #1 center, #3 right)
  const avBase = Math.max(54, innerW * 0.19);
  const top3 = [
    { row: rivals[1], cx: podX + innerW * 0.19, ay: podY + podH * 0.05, sy: podY + podH * 0.39, rank: '2', avS: avBase },
    { row: rivals[0], cx: podX + innerW * 0.50, ay: podY - podH * 0.14, sy: podY + podH * 0.25, rank: '1', avS: avBase * 1.18 },
    { row: rivals[2], cx: podX + innerW * 0.81, ay: podY + podH * 0.12, sy: podY + podH * 0.44, rank: '3', avS: avBase * 0.96 },
  ];
  for (const t of top3) {
    kit.drawContain(ctx, t.row.avatar, t.cx, t.ay, t.avS, t.avS);
  }
  kit.draw(ctx, 'podium_beach_3tier_blank', podX, podY, innerW, podH);
  for (const t of top3) {
    drawRoundedText(ctx, t.row.name, t.cx, t.sy, { weight: 800, size: Math.max(11.5, innerW * 0.036), color: '#5a3d29' });
    drawRoundedText(ctx, fmtNum(t.row.score), t.cx, t.sy + 14, { weight: 800, size: Math.max(11, innerW * 0.034), color: '#6b4d37' });
    drawRoundedText(ctx, t.rank, t.cx, t.sy + 31, { weight: 900, size: Math.max(19, podH * 0.21), color: '#7a522a' });
  }

  // Sticky Yellow-Stripe Player Rank Bar & Bottom CTA anchored cleanly at bottom
  const ctaH = Math.max(44, m.h * 0.074);
  const ctaY = m.y + m.h - ctaH - m.h * 0.034;
  const myH = innerW * (314 / 1401);
  const myY = ctaY - myH - 10;

  // Rows #4 & #5 centered vertically in the clean cream band between podium and player rank strip
  const rowBandTop = podY + podH + 8;
  const rowBandH = Math.max(82, myY - rowBandTop - 8);
  const rowH = rowBandH * 0.5;
  for (let i = 3; i < 5; i++) {
    const r = rivals[i];
    const ry = rowBandTop + (i - 3) * rowH;
    if (i === 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(182, 148, 108, 0.35)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(podX + 12, ry);
      ctx.lineTo(podX + innerW - 12, ry);
      ctx.stroke();
      ctx.restore();
    }
    const cy = ry + rowH * 0.5;
    drawRoundedText(ctx, String(i + 1), podX + 18, cy, { weight: 900, size: 17, color: '#6b4d37' });
    kit.drawContain(ctx, r.avatar, podX + 60, cy, Math.min(42, rowH * 0.84), Math.min(42, rowH * 0.84));
    drawRoundedText(ctx, r.name, podX + 90, cy - 8, { weight: 800, size: 14.5, color: '#5a3d29', align: 'left' });
    drawRoundedText(ctx, `第${r.level}关`, podX + 90, cy + 9, { weight: 700, size: 11, color: '#8f725b', align: 'left' });
    drawRoundedText(ctx, fmtNum(r.score), podX + innerW - 12, cy, {
      weight: 900,
      size: 16,
      color: '#5a3d29',
      align: 'right',
    });
  }

  kit.draw(ctx, 'strip_my_rank_yellow_stripe', podX, myY, innerW, myH);

  const info = computePlayerRankInfo(st.totalScore, st.leaderboardTab);
  const curLv = highestUnlockedLevel(st.completedIds);
  drawRoundedText(
    ctx,
    `第 ${info.rank} 名  |  我 (第${curLv}关)  |  ${fmtNum(st.totalScore)} 分`,
    m.x + m.w * 0.5,
    myY + myH * 0.36,
    { weight: 900, size: Math.max(12.5, innerW * 0.041), color: '#5a3d29', maxWidth: innerW - 22 },
  );
  const gapCopy = info.nextRival
    ? `再拿 ${fmtNum(info.diffToNext)} 分即可超越「${info.nextRival.name}」！`
    : '🎉 恭喜登顶海风高分榜第 1 名！';
  drawRoundedText(ctx, gapCopy, m.x + m.w * 0.5, myY + myH * 0.70, {
    weight: 700,
    size: Math.max(11.5, innerW * 0.036),
    color: '#73533b',
    maxWidth: innerW - 24,
  });

  // Bottom CTA: 去冲高分 · 立即开局 (aspect-safe!)
  const ctaW = innerW * 0.84;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  kit.drawPill(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH, 0.28);
  drawRoundedText(ctx, '去冲高分 · 立即开局', m.x + m.w * 0.5, ctaY + ctaH * 0.46, {
    weight: 900,
    size: Math.max(15.5, ctaH * 0.35),
    color: '#fffef8',
  });
  hits.push({ id: 'start_play', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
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

/** Paints tactile material swatch thumbnails for our 4 Procedural Tabletops in U11 Tab 3! */
function drawTableSwatchPreview(
  ctx: CanvasRenderingContext2D,
  id: TableThemeId,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  if (id === 'honey_wood') {
    const ph = h / 3;
    const cols = ['#e5b583', '#d9a46f', '#ecc090'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      ctx.fillRect(x, y + i * ph, w, ph - 1.5);
      ctx.fillStyle = 'rgba(130, 76, 40, 0.35)';
      ctx.fillRect(x, y + (i + 1) * ph - 1.5, w, 1.5);
    }
    ctx.fillStyle = '#fff5e4';
    ctx.beginPath();
    ctx.roundRect(x + w * 0.22, y + h * 0.22, w * 0.56, h * 0.56, 6);
    ctx.fill();
  } else if (id === 'mosaic_tile') {
    ctx.fillStyle = '#ddd0be';
    ctx.fillRect(x, y, w, h);
    const pal = ['#529fa2', '#ece2d0', '#438396', '#d88e72', '#7ab8b2', '#dfd2be'];
    const cols = 6;
    const rows = 4;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = pal[(r * 3 + c * 2) % pal.length];
        ctx.beginPath();
        ctx.roundRect(x + c * cw + 1.5, y + r * ch + 1.5, cw - 3, ch - 3, 2.5);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#f8f5ee';
    ctx.strokeStyle = '#4b9aa4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, 6);
    ctx.fill();
    ctx.stroke();
  } else if (id === 'white_driftwood') {
    const ph = h / 4;
    const cols = ['#ece5da', '#d6e3e8', '#e6dfd3', '#d0dfe6'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = cols[i];
      ctx.fillRect(x, y + i * ph, w, ph - 1.5);
      ctx.fillStyle = 'rgba(130, 120, 108, 0.30)';
      ctx.fillRect(x, y + (i + 1) * ph - 1.5, w, 1.5);
    }
    ctx.fillStyle = '#f5f2eb';
    ctx.strokeStyle = '#76aebc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    // Warm sunlit honey rattan basketweave + sage-linen gingham tray swatch
    ctx.fillStyle = '#b4834e';
    ctx.fillRect(x, y, w, h);
    const cols = 7;
    const rows = 4;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#e6c28e' : '#d2a266';
        ctx.fillRect(x + c * cw + 1, y + r * ch + 1, cw - 2, ch - 2);
      }
    }
    ctx.fillStyle = '#f4ecd8';
    ctx.strokeStyle = '#b47e48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ── U11: 海边装扮与点唱机 (3-Tab Weather / Vista / Tabletop + Persistent Vinyl Jukebox!) ──
function drawU11Jukebox(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  const m = drawCloudModalShell(ctx, W, H, safe, kit, hits);
  const hdrY = m.y + m.h * 0.062;

  drawRoundedText(ctx, '海边装扮与点唱机', m.x + m.w * 0.46, hdrY, {
    weight: 900,
    size: Math.max(19, m.w * 0.058),
    color: '#5a3d29',
  });

  const pad = m.w * 0.056;
  const innerW = m.w - pad * 2;

  // ── 3-Tab Segmented Switcher Pill (天色天气 | 海边风景 | 吧台桌面) ──
  const tabY = m.y + m.h * 0.115;
  const tabH = Math.max(30, m.h * 0.052);
  ctx.save();
  roundRectPath(ctx, m.x + pad, tabY, innerW, tabH, tabH * 0.5);
  ctx.fillStyle = '#f3e5c7';
  ctx.fill();
  ctx.strokeStyle = '#e5d1ac';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  const tabs: ReadonlyArray<{ id: 'weather' | 'vista' | 'table'; label: string }> = [
    { id: 'weather', label: '天色天气' },
    { id: 'vista', label: '海边风景' },
    { id: 'table', label: '吧台桌面' },
  ];
  const segW = (innerW - 6) / 3;
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i];
    const tx = m.x + pad + 3 + i * segW;
    const ty = tabY + 3;
    const th = tabH - 6;
    const active = st.jukeboxTab === t.id;
    if (active) {
      ctx.save();
      roundRectPath(ctx, tx, ty, segW, th, th * 0.5);
      ctx.fillStyle = '#31bca8';
      ctx.shadowColor = 'rgba(42, 146, 132, 0.25)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.fill();
      ctx.restore();
    }
    drawRoundedText(ctx, t.label, tx + segW * 0.5, ty + th * 0.50, {
      weight: 900,
      size: Math.max(11.5, m.w * 0.034),
      color: active ? '#fffef8' : '#7a5c44',
    });
    hits.push({ id: 'jukebox_tab', x: tx, y: tabY - 2, w: segW, h: tabH + 4, payload: t.id });
  }

  // Reserve bottom space cleanly for Persistent Jukebox + Auto Toggle + Apply CTA so ZERO overlap on SE/iPhone15!
  const ctaH = Math.max(42, m.h * 0.070);
  const ctaW = innerW * 0.78;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  const ctaY = m.y + m.h - ctaH - m.h * 0.032;

  const togH = Math.max(30, m.h * 0.049);
  const togY = ctaY - togH - Math.max(7, m.h * 0.013);

  const jbH = Math.min(m.h * 0.115, innerW * (263 / 1231));
  const jbY = togY - jbH - Math.max(8, m.h * 0.015);
  const divY = jbY - Math.max(8, m.h * 0.014);

  const contentTop = tabY + tabH + Math.max(9, m.h * 0.016);
  const contentH = Math.max(148, divY - contentTop - 6);

  if (st.jukeboxTab === 'weather') {
    // ── Tab 1: 3×2 Cozy Weather Grid (6 moods!) ──
    const cols = 3;
    const rows = 2;
    const gapX = Math.max(7, m.w * 0.020);
    const gapY = Math.max(7, m.h * 0.014);
    const cardW = (innerW - gapX * (cols - 1)) / cols;
    const cardH = Math.min((contentH - gapY * (rows - 1)) / rows, cardW * 0.94);
    const totalH = cardH * rows + gapY * (rows - 1);
    const startY = contentTop + Math.max(0, (contentH - totalH) * 0.5);

    for (let i = 0; i < WEATHER_CARDS.length; i++) {
      const wc = WEATHER_CARDS[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = m.x + pad + c * (cardW + gapX);
      const cy = startY + r * (cardH + gapY);
      const active = st.weather === wc.id;

      ctx.save();
      roundRectPath(ctx, cx, cy, cardW, cardH, 11);
      ctx.fillStyle = '#fffdf7';
      ctx.shadowColor = 'rgba(72, 50, 32, 0.13)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2.5;
      ctx.fill();
      ctx.lineWidth = active ? 2.8 : 1.4;
      ctx.strokeStyle = active ? '#28b8a4' : '#ead9bd';
      ctx.stroke();
      ctx.restore();

      const imgPad = 4;
      const lblH = Math.max(19, cardH * 0.25);
      const imgW = cardW - imgPad * 2;
      const imgH = Math.max(24, cardH - lblH - imgPad * 1.5);
      ctx.save();
      roundRectPath(ctx, cx + imgPad, cy + imgPad, imgW, imgH, 7);
      ctx.clip();
      if (kit.get(wc.sprite)) {
        kit.draw(ctx, wc.sprite, cx + imgPad, cy + imgPad, imgW, imgH);
      } else {
        drawCustomWeatherPostcard(ctx, wc.id, cx + imgPad, cy + imgPad, imgW, imgH);
      }
      ctx.restore();

      drawRoundedText(ctx, wc.label, cx + cardW * 0.5, cy + imgPad + imgH + lblH * 0.50, {
        weight: 800,
        size: Math.max(10.5, Math.min(12.5, cardW * 0.125)),
        color: active ? '#1e8a7a' : '#5a3d29',
      });

      if (active) {
        kit.drawContain(ctx, 'icon_check_green', cx + cardW - 3, cy + 3, 20, 20);
      }
      hits.push({ id: 'set_weather', x: cx, y: cy, w: cardW, h: cardH, payload: wc.id });
    }
  } else if (st.jukeboxTab === 'vista') {
    const count = VISTA_CARDS.length;
    const gapY = Math.max(5, m.h * 0.012);
    const cardH = Math.min((contentH - gapY * (count - 1)) / count, 74);
    const totalH = cardH * count + gapY * (count - 1);
    const startY = contentTop + Math.max(0, (contentH - totalH) * 0.5);

    for (let i = 0; i < VISTA_CARDS.length; i++) {
      const vc = VISTA_CARDS[i];
      const cy = startY + i * (cardH + gapY);
      const active = st.vistaTheme === vc.id;

      ctx.save();
      roundRectPath(ctx, m.x + pad, cy, innerW, cardH, 13);
      ctx.fillStyle = active ? '#f3fcf9' : '#fffdf7';
      ctx.shadowColor = 'rgba(72, 50, 32, 0.12)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2.5;
      ctx.fill();
      ctx.lineWidth = active ? 2.8 : 1.4;
      ctx.strokeStyle = active ? '#28b8a4' : '#ead9bd';
      ctx.stroke();
      ctx.restore();

      const thumbH = cardH - 10;
      const thumbW = Math.min(innerW * 0.36, thumbH * 1.75);
      const tx = m.x + pad + 6;
      const ty = cy + 5;
      ctx.save();
      roundRectPath(ctx, tx, ty, thumbW, thumbH, 8);
      ctx.clip();
      if (kit.get(vc.sprite)) {
        kit.draw(ctx, vc.sprite, tx, ty, thumbW, thumbH);
      } else {
        drawVistaMiniPreview(ctx, vc.id, tx, ty, thumbW, thumbH);
      }
      ctx.restore();

      const textX = tx + thumbW + 12;
      const textMaxW = m.x + pad + innerW - textX - 28;
      drawRoundedText(ctx, vc.label, textX, cy + cardH * 0.37, {
        weight: 900,
        size: Math.max(13.5, m.w * 0.041),
        color: active ? '#1e8a7a' : '#5a3d29',
        align: 'left',
        maxWidth: textMaxW,
      });
      drawRoundedText(ctx, vc.sub, textX, cy + cardH * 0.70, {
        weight: 700,
        size: Math.max(10.5, m.w * 0.031),
        color: '#8c6f58',
        align: 'left',
        maxWidth: textMaxW,
      });

      if (active) {
        kit.drawContain(ctx, 'icon_check_green', m.x + pad + innerW - 18, cy + cardH * 0.5, 22, 22);
      }
      hits.push({ id: 'set_vista', x: m.x + pad, y: cy, w: innerW, h: cardH, payload: vc.id });
    }
  } else {
    // ── Tab 3: 2×2 Procedural Tabletop Material Cards (0 KB bundle!) ──
    const cols = 2;
    const rows = 2;
    const gapX = Math.max(9, m.w * 0.026);
    const gapY = Math.max(8, m.h * 0.015);
    const cardW = (innerW - gapX) * 0.5;
    const cardH = Math.min((contentH - gapY) * 0.5, cardW * 0.74);
    const totalH = cardH * 2 + gapY;
    const startY = contentTop + Math.max(0, (contentH - totalH) * 0.5);

    for (let i = 0; i < TABLE_CARDS.length; i++) {
      const tc = TABLE_CARDS[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = m.x + pad + c * (cardW + gapX);
      const cy = startY + r * (cardH + gapY);
      const active = st.tableTheme === tc.id;

      ctx.save();
      roundRectPath(ctx, cx, cy, cardW, cardH, 12);
      ctx.fillStyle = '#fffdf7';
      ctx.shadowColor = 'rgba(72, 50, 32, 0.13)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2.5;
      ctx.fill();
      ctx.lineWidth = active ? 2.8 : 1.4;
      ctx.strokeStyle = active ? '#28b8a4' : '#ead9bd';
      ctx.stroke();
      ctx.restore();

      const lblH = 22;
      const swX = cx + 5;
      const swY = cy + 5;
      const swW = cardW - 10;
      const swH = Math.max(28, cardH - lblH - 7);
      ctx.save();
      roundRectPath(ctx, swX, swY, swW, swH, 8);
      ctx.clip();
      drawTableSwatchPreview(ctx, tc.id, swX, swY, swW, swH);
      ctx.restore();

      drawRoundedText(ctx, tc.label, cx + cardW * 0.5, swY + swH + lblH * 0.52, {
        weight: 800,
        size: Math.max(12, cardW * 0.088),
        color: active ? '#1e8a7a' : '#5a3d29',
      });

      if (active) {
        kit.drawContain(ctx, 'icon_check_green', cx + cardW - 4, cy + 4, 21, 21);
      }
      hits.push({ id: 'set_table', x: cx, y: cy, w: cardW, h: cardH, payload: tc.id });
    }
  }

  // Dashed wave divider above persistent Jukebox strip
  ctx.save();
  ctx.strokeStyle = 'rgba(72, 186, 170, 0.45)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(m.x + pad, divY);
  ctx.lineTo(m.x + m.w - pad, divY);
  ctx.stroke();
  ctx.restore();

  // Persistent Vinyl Jukebox Player Bar (aspect-safe!)
  const jbW = Math.min(innerW, jbH * (1231 / 263));
  const jbX = m.x + (m.w - jbW) * 0.5;
  kit.draw(ctx, 'jukebox_player_bar_blank', jbX, jbY, jbW, jbH);

  const textCx = jbX + jbW * 0.62;
  drawRoundedText(ctx, VINYL_TRACKS[st.trackIdx] ?? VINYL_TRACKS[0], textCx, jbY + jbH * 0.35, {
    weight: 800,
    size: Math.max(11, jbW * 0.038),
    color: '#5a3d29',
    maxWidth: jbW * 0.45,
  });

  const statW = 64;
  const statH = 17;
  const statX = textCx - statW * 0.5;
  const statY = jbY + jbH * 0.56;
  ctx.save();
  roundRectPath(ctx, statX, statY, statW, statH, 8.5);
  ctx.fillStyle = st.muted ? '#b89f85' : '#2ebca7';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, st.muted ? '已静音' : '播放中 ♪', textCx, statY + statH * 0.50, {
    weight: 800,
    size: 9.8,
    color: '#fffef8',
  });
  hits.push({ id: 'toggle_mute', x: statX - 6, y: statY - 4, w: statW + 12, h: statH + 8 });
  hits.push({ id: 'track_prev', x: jbX + jbW * 0.28, y: jbY, w: jbW * 0.14, h: jbH });
  hits.push({ id: 'track_next', x: jbX + jbW * 0.84, y: jbY, w: jbW * 0.16, h: jbH });

  // Auto-Follow Chapter Ambience toggle strip
  ctx.save();
  roundRectPath(ctx, m.x + pad, togY, innerW, togH, togH * 0.5);
  ctx.fillStyle = '#f5e7c9';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, '跟随关卡自动切换氛围', m.x + pad + 14, togY + togH * 0.52, {
    weight: 800,
    size: Math.max(12, m.w * 0.034),
    color: '#5a3d29',
    align: 'left',
  });
  const swW = 48;
  const swH = 22;
  const swX = m.x + m.w - pad - swW - 8;
  const swY = togY + (togH - swH) * 0.5;
  drawToggleSwitch(ctx, kit, swX, swY, swW, swH, st.autoWeather, false);
  hits.push({ id: 'toggle_auto_weather', x: swX - 10, y: togY, w: swW + 20, h: togH });

  // Apply CTA
  kit.drawPill(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH, 0.28);
  drawRoundedText(ctx, '应用到海滩', m.x + m.w * 0.5, ctaY + ctaH * 0.46, {
    weight: 900,
    size: Math.max(15.5, ctaH * 0.36),
    color: '#fffef8',
  });
  hits.push({ id: 'close_modal', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U13: 营业暂停 (NookPhone Pause & Settings, ZERO GM! Q-bouncy entrance + smooth spring sliders!) ──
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
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  drawRoundedText(ctx, hhmm, W * 0.5, phY + phH * 0.068, {
    weight: 800,
    size: Math.max(12, phW * 0.042),
    color: '#c9b292',
  });
  const closeS = Math.max(28, phW * 0.102);
  const closeX = phX + phW - closeS - phW * 0.072;
  const closeY = phY + phH * 0.044;
  st.motion.withButtonTransform(ctx, 'close_modal', closeX + closeS * 0.5, closeY + closeS * 0.5, () => {
    kit.draw(ctx, 'btn_close_x', closeX, closeY, closeS, closeS);
  });
  hits.push({ id: 'close_modal', x: closeX - 8, y: closeY - 8, w: closeS + 16, h: closeS + 16 });

  const fromGameplay = st.returnScreen === 'gameplay';
  const chIdx = Math.min(CHAPTER_THEMES.length - 1, Math.floor((st.level.id - 1) / 5));
  const chName = CHAPTER_THEMES[chIdx] ?? '海风序曲';
  drawRoundedText(ctx, fromGameplay ? '游戏暂停' : '海滩设置', W * 0.5, phY + phH * 0.145, {
    weight: 900,
    size: Math.max(21, phW * 0.086),
    color: '#5a3d29',
  });
  drawRoundedText(
    ctx,
    fromGameplay ? (st.level.visit || st.level.tasting ? st.level.title : st.level.id === 999 ? '每日挑战' : `第 ${st.level.id} 关 · ${chName}`) : '满杯海风 · Brim & Breeze',
    W * 0.5,
    phY + phH * 0.196,
    { weight: 700, size: Math.max(12, phW * 0.040), color: '#9c7c60' },
  );

  // Dashed divider
  const padX = phW * 0.105;
  const innerW = phW - padX * 2;
  const divY = phY + phH * 0.236;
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
    const labelSz = Math.max(12.5, phW * 0.044);
    drawRoundedText(ctx, label, phX + padX, yTop, {
      weight: 800,
      size: labelSz,
      color: '#5a3d29',
      align: 'left',
    });
    drawRoundedText(ctx, `${pct}%`, phX + phW - padX, yTop, {
      weight: 800,
      size: labelSz,
      color: '#6b4d37',
      align: 'right',
    });

    const trY = yTop + phH * 0.032;
    const trH = Math.max(12, phH * 0.024);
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

  drawSliderRow('slider_bgm', '背景音乐', st.motion.bgmBar.value, st.muted ? 0 : st.bgmVolume, phY + phH * 0.285);
  drawSliderRow('slider_sfx', '气泡与打包音效', st.motion.sfxBar.value, st.muted ? 0 : st.sfxVolume, phY + phH * 0.395);

  // Smooth Sliding Haptic Feedback Toggle
  const hapY = phY + phH * 0.512;
  drawRoundedText(ctx, '触感震动反馈', phX + padX, hapY, {
    weight: 800,
    size: Math.max(12.5, phW * 0.044),
    color: '#5a3d29',
    align: 'left',
  });
  const swW = Math.max(66, phW * 0.23);
  const swH = Math.max(26, phH * 0.050);
  drawToggleSwitch(ctx, kit, phX + phW - padX - swW, hapY - swH * 0.5, swW, swH, st.motion.hapticsToggle.value, true);
  hits.push({
    id: 'toggle_haptics',
    x: phX + phW - padX - swW - 8,
    y: hapY - swH * 0.5 - 6,
    w: swW + 16,
    h: swH + 12,
  });

  // Weather Mode Pill
  const weaY = phY + phH * 0.588;
  drawRoundedText(ctx, '海岛光影模式', phX + padX, weaY, {
    weight: 800,
    size: Math.max(12.5, phW * 0.044),
    color: '#5a3d29',
    align: 'left',
  });
  const pillW = Math.max(82, phW * 0.28);
  const pillH = Math.max(26, phH * 0.048);
  const pillX = phX + phW - padX - pillW;
  st.motion.withButtonTransform(ctx, 'cycle_weather_mode', pillX + pillW * 0.5, weaY, () => {
    kit.drawPill(ctx, 'pill_setting_value_beige', pillX, weaY - pillH * 0.5, pillW, pillH, 0.34);
    const wLabel = st.autoWeather ? '随关自动' : WEATHER_SHORT[st.weather];
    drawRoundedText(ctx, wLabel, pillX + pillW * 0.5, weaY + 0.5, {
      weight: 800,
      size: Math.max(11.5, phW * 0.038),
      color: '#634631',
    });
  });
  hits.push({ id: 'cycle_weather_mode', x: pillX - 4, y: weaY - pillH * 0.5 - 4, w: pillW + 8, h: pillH + 8 });

  // Primary Teal CTA: 继续营业 / 保存并返回 (Q-bouncy press!)
  const ctaY = phY + phH * 0.648;
  const ctaH = Math.min(phH * 0.102, innerW * (351 / 1172) * 1.06);
  st.motion.withButtonTransform(ctx, 'close_modal', W * 0.5, ctaY + ctaH * 0.5, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', phX + padX, ctaY, innerW, ctaH, 0.28);
    drawRoundedText(ctx, fromGameplay ? '继续游戏' : '保存并返回', W * 0.5, ctaY + ctaH * 0.46, {
      weight: 900,
      size: Math.max(17, ctaH * 0.37),
      color: '#fffef8',
    });
  });
  hits.push({ id: 'close_modal', x: phX + padX, y: ctaY, w: innerW, h: ctaH });

  // Twin Secondary Warm-Beige Pills: 重开本关 + 返回大厅 (Q-bouncy press!)
  const twinY = ctaY + ctaH + phH * 0.020;
  const twinH = phH * 0.068;
  if (fromGameplay) {
    const gap = 8;
    const tw = (innerW - gap) * 0.5;
    st.motion.withButtonTransform(ctx, 'restart_level', phX + padX + tw * 0.5, twinY + twinH * 0.5, () => {
      kit.drawPill(ctx, 'pill_setting_value_beige', phX + padX, twinY, tw, twinH, 0.34);
      drawRoundedText(ctx, '重开本关', phX + padX + tw * 0.5, twinY + twinH * 0.495, {
        weight: 800,
        size: Math.max(13, phW * 0.043),
        color: '#5a3d29',
      });
    });
    hits.push({ id: 'restart_level', x: phX + padX, y: twinY, w: tw, h: twinH });

    const rx = phX + padX + tw + gap;
    st.motion.withButtonTransform(ctx, 'go_lobby', rx + tw * 0.5, twinY + twinH * 0.5, () => {
      kit.drawPill(ctx, 'pill_setting_value_beige', rx, twinY, tw, twinH, 0.34);
      drawRoundedText(ctx, '返回大厅', rx + tw * 0.5, twinY + twinH * 0.495, {
        weight: 800,
        size: Math.max(13, phW * 0.043),
        color: '#5a3d29',
      });
    });
    hits.push({ id: 'go_lobby', x: rx, y: twinY, w: tw, h: twinH });
  }

  // Bottom Link centered directly inside panel_nookphone_pebble's NATIVE baked dashed well
  const tutCy = phY + phH * 0.912;
  const tutW = innerW * 0.86;
  const tutH = phH * 0.068;
  drawRoundedText(ctx, '重看第1关新手引导', W * 0.5, tutCy, {
    weight: 800,
    size: Math.max(12, phW * 0.040),
    color: '#6e503a',
  });
  hits.push({ id: 'replay_ftue', x: W * 0.5 - tutW * 0.5, y: tutCy - tutH * 0.5, w: tutW, h: tutH });
  ctx.restore();
}

// ── U14: 通关集章冲榜卡 (Choreographed Victory Stamp Card: Elastic Pop, Rolling Score, 3-Star Sunbursts!) ──
function victoryLayout(W: number, H: number, safe: SafeArea) {
  // Lock strictly to panel_nook_miles_card native 1387x1626 aspect ratio (0.8530) — ZERO squash!
  const maxW = Math.min(W * 0.90, 374);
  const maxH = Math.max(360, H - safe.top - safe.bottom - 90);
  const { w: cW, h: cH } = fitAspectRect(maxW, maxH, 1387 / 1626);
  const cX = (W - cW) * 0.5;
  const cY = Math.max(safe.top + 48, (H - cH) * 0.52);

  // 3 Arched Stamp Wells locked strictly to native 1258x491 ratio so all 3 wells are PERFECT circles!
  const wellW = cW * 0.86;
  const wellH = wellW * (491 / 1258);
  const wellX = W * 0.5 - wellW * 0.5;
  const wellY = cY + cH * 0.345;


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
  const chNum = Math.floor((st.level.id - 1) / 5) + 1;
  const chName = CHAPTER_THEMES[Math.min(CHAPTER_THEMES.length - 1, chNum - 1)] ?? '海风序曲';
  const isChapterBoss = st.level.id % 5 === 0;
  const ribCopy = st.level.visit || st.level.tasting ? st.level.title : st.level.id === 999 ? '每日挑战 · 今日达成' : isChapterBoss ? `第 ${chNum} 章「${chName}」制霸` : `第 ${st.level.id} 关 · ${chName}`;
  drawArcedRoundedText(ctx, ribCopy, W * 0.5, cY + cH * 0.075, cH * 0.015, {
    weight: 900,
    size: Math.max(14, cW * 0.047),
    color: '#fffef8',
    maxWidth: cW * 0.72,
  });

  // Headline centered cleanly below native cobalt ribbon
  const headline =
    st.lastEarnedStars >= 3
      ? '三星完美 · 满载而归'
      : st.lastEarnedStars === 2
        ? '两星通关 · 干得漂亮'
        : '顺利过关 · 再接再厉';
  drawRoundedText(ctx, headline, W * 0.5, cY + cH * 0.198, {
    weight: 900,
    size: Math.max(19, cW * 0.062),
    color: '#5a3d29',
  });

  // Smooth rolling score count-up (`0 -> lastLevelScore` over 0.22..0.92s) + celebratory finish pop!
  const statW = cW * 0.74;
  const shownMoves = st.snap.moves > 0 ? st.snap.moves : 12;
  const countU = Math.max(0, Math.min(1, (st.winAnimT - 0.22) / 0.70));
  const rolledScore = Math.round(st.lastLevelScore * easeOutQuart(countU));
  const finishPopT = Math.max(0, Math.min(1, (st.winAnimT - 0.92) / 0.34));
  const scorePopSc = finishPopT > 0 && finishPopT < 1 ? 1 + Math.max(0, jellyWave(finishPopT, 2.0, 4.5)) * 0.14 : 1;
  ctx.save();
  ctx.translate(W * 0.5, cY + cH * 0.270);
  ctx.scale(scorePopSc, scorePopSc);
  drawRoundedText(
    ctx,
    `得分 ${fmtNum(rolledScore)} · ${shownMoves}步 · 最高${Math.max(1, st.maxComboThisLevel)}连击`,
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

  // Mint Rank-Up Celebration Line centered inside panel_nook_miles_card's native pale-mint strip well!
  const stripW = cW * 0.84;
  const stripX = W * 0.5 - stripW * 0.5;
  const stripCy = cY + cH * 0.684;

  const rankInfo = computePlayerRankInfo(st.totalScore, 'friends');
  const visit = st.level.visit;
  const giftEarned = visit && st.stampedVisit && visit.number === STAMPS_PER_GIFT;
  const visitCopy = visit && (giftEarned
    ? GUESTS[visit.guest].gift + '已摆上吧台！'
    : st.stampedVisit ? GUESTS[visit.guest].name + '送来一颗星星 · ' + visit.number + ' / ' + STAMPS_PER_GIFT
      : '重温常客订单，星星已收下');
  const rankCopy = visitCopy ?? (st.level.tasting ? '试做已记入图鉴，本局不计入海风总分' : rankInfo.overtakenName
    ? `超越好友「${rankInfo.overtakenName}」· 升至第 ${rankInfo.rank} 名！`
    : `海风总分 ${fmtNum(st.totalScore)} · 稳居第 ${rankInfo.rank} 名！`);
  const gift = giftEarned && st.guestArt?.gifts[visit.guest];
  if (gift) ctx.drawImage(gift, stripX + 2, stripCy - 18, 36, 36);
  else kit.drawContain(ctx, visit ? 'icon_star_filled' : 'icon_trophy_shell', stripX + 20, stripCy, 22, 22);
  drawRoundedText(ctx, rankCopy, stripX + 38, stripCy, {
    weight: 800,
    size: Math.max(11.5, cW * 0.035),
    color: '#4f3828',
    align: 'left',
    maxWidth: stripW - 48,
  });

  // Bottom Row: 重玩 + 下一关 (staggered Q-bouncy entrance + gentle CTA breathing shine!)
  const btnY = cY + cH * 0.802;
  const btnH = Math.max(42, cH * 0.114);
  const gap = 10;
  const repW = stripW * 0.31;
  const nextW = stripW - repW - gap;
  const ctaPopU = Math.max(0, Math.min(1, (st.winAnimT - 0.56) / 0.34));
  const ctaSc = ctaPopU >= 1 ? 1 : 0.62 + 0.38 * easeOutBack(ctaPopU, 1.9);
  const ctaAlpha = Math.min(1, ctaPopU / 0.35);

  ctx.save();
  ctx.globalAlpha *= ctaAlpha;
  st.motion.withButtonTransform(ctx, 'restart_level', stripX + repW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, 'pill_setting_value_beige', stripX, btnY, repW, btnH, 0.34);
    drawRoundedText(ctx, '重玩', stripX + repW * 0.5, btnY + btnH * 0.495, {
      weight: 800,
      size: Math.max(14.5, btnH * 0.33),
      color: '#5a3d29',
    });
  }, ctaSc);
  if (ctaPopU >= 0.5) hits.push({ id: 'restart_level', x: stripX, y: btnY, w: repW, h: btnH });

  const nextX = stripX + repW + gap;
  const nextBreath = ctaPopU >= 1 ? 1 + Math.sin(st.clock * 3.0) * 0.016 : ctaSc;
  st.motion.withButtonTransform(ctx, 'next_level', nextX + nextW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', nextX, btnY, nextW, btnH, 0.28);
    if (ctaPopU >= 1) drawCtaSheen(ctx, nextX, btnY, nextW, btnH, st.clock, 3.2);
    const nextLabel = st.level.visit ? '返回常客手册' : st.level.tasting ? '返回图鉴' : st.level.id === 999 ? '返回每日挑战' : st.level.id < TOTAL_LEVELS ? `下一关 · 第 ${st.level.id + 1} 关` : '返回海岛百关';
    drawRoundedText(ctx, nextLabel, nextX + nextW * 0.5, btnY + btnH * 0.46, {
      weight: 900,
      size: Math.max(15, btnH * 0.34),
      color: '#fffef8',
    });
  }, nextBreath);
  if (ctaPopU >= 0.5) hits.push({ id: 'next_level', x: nextX, y: btnY, w: nextW, h: btnH });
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

  // Tilted amber "提示" tag top-left with playful lively wobble
  ctx.save();
  ctx.translate(cX + cW * 0.19, cY + cH * 0.09);
  ctx.rotate(-0.14 + Math.sin(st.clock * 3.2) * 0.04);
  roundRectPath(ctx, -38, -16, 76, 32, 16);
  ctx.fillStyle = '#ee9b26';
  ctx.shadowColor = 'rgba(130, 74, 16, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  drawRoundedText(ctx, '提示', 0, 0, { weight: 900, size: Math.max(15, cW * 0.046), color: '#fffef8' });
  ctx.restore();

  const title = st.snap.lossReason === 'out_of_deals' ? '发牌已全部用完' : '桌面空位已满';
  drawRoundedText(ctx, title, W * 0.5, cY + cH * 0.225, {
    weight: 900,
    size: Math.max(22, cW * 0.070),
    color: '#5a3d29',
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

  const msgSz = Math.max(12.2, cW * 0.038);
  const rescueRuleCopy =
    st.snap.lossReason === 'out_of_deals'
      ? '可以{teal:撤回上一步}重新规划落点，\n或直接重开挑战{amber:更佳解法}，\n继续{coral:冲刺高分}～'
      : '可以{teal:撤回上一步}调整落点，\n或用{coral:碎盘锤}敲开空位，\n继续{amber:冲刺高分}～';
  drawRichText(ctx, rescueRuleCopy, W * 0.5, boxY + boxH * 0.52, {
    weight: 800,
    keywordWeight: 900,
    size: msgSz,
    baseColor: '#5a3d29',
    align: 'center',
    valign: 'middle',
    maxWidth: boxW - 24,
    lineHeight: msgSz * 1.48,
    maxLines: 3,
    clock: st.clock,
    keywordHaloColor: 'rgba(255, 248, 236, 0.72)',
  });

  // Twin Rescue CTAs: 撤回一步 (Teal) + 敲开空位 (Yellow Stripe + Hammer) with Q-bouncy press!
  const btnY = cY + cH * 0.655;
  const btnH = Math.max(42, cH * 0.150);
  const gap = 10;
  const btnW = (boxW - gap) * 0.5;

  st.motion.withButtonTransform(ctx, 'rescue_undo', boxX + btnW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, 'cta_primary_teal_arched', boxX, btnY, btnW, btnH, 0.30);
    kit.drawContain(ctx, 'icon_tool_undo', boxX + 22, btnY + btnH * 0.46, 22, 22);
    drawRoundedText(ctx, '撤回一步', boxX + btnW * 0.59, btnY + btnH * 0.46, {
      weight: 900,
      size: Math.max(13.5, btnH * 0.33),
      color: '#fffef8',
    });
  });
  hits.push({ id: 'rescue_undo', x: boxX, y: btnY, w: btnW, h: btnH });

  const rx = boxX + btnW + gap;
  st.motion.withButtonTransform(ctx, 'rescue_smash', rx + btnW * 0.5, btnY + btnH * 0.5, () => {
    kit.drawPill(ctx, 'btn_cta_yellow_stripe', rx, btnY, btnW, btnH, 0.30);
    kit.drawContain(ctx, 'icon_tool_hammer', rx + 23, btnY + btnH * 0.50, 27, 27);
    drawRoundedText(ctx, '敲开空位', rx + btnW * 0.59, btnY + btnH * 0.505, {
      weight: 900,
      size: Math.max(13.5, btnH * 0.33),
      color: '#5a3d29',
    });
  }, 1 + Math.sin(st.clock * 3.0) * 0.016);
  hits.push({ id: 'rescue_smash', x: rx, y: btnY, w: btnW, h: btnH });

  // Underlined restart link
  const linkY = cY + cH * 0.875;
  drawRoundedText(ctx, '直接重开本关', W * 0.5, linkY, {
    weight: 800,
    size: Math.max(13, cW * 0.038),
    color: '#6b4d37',
  });
  ctx.save();
  ctx.strokeStyle = '#6b4d37';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 40, linkY + 9);
  ctx.lineTo(W * 0.5 + 40, linkY + 9);
  ctx.stroke();
  ctx.restore();
  hits.push({ id: 'restart_level', x: W * 0.5 - 64, y: linkY - 14, w: 128, h: 32 });
  ctx.restore();
}
