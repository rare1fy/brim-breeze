// 《满杯海风》 (Brim & Breeze) Complete Meta & Modal Screen Renderers (U01, U02, U07, U08, U09, U10, U11, U13, U14, U15)
// 100% reconstructed from our 106 Google AI Studio Nano Banana 3 native RGBA sprites + live BrimBreezeRounded typography.
// Zero 2D scene backgrounds (rendered directly over live Three.js 3D Beach / Bar scenes!). Zero GM controls.

import { CHAPTER_THEMES, TOTAL_LEVELS } from '../../core/levels';
import { SKU_BY_ID, SKU_LIST, type SkuId } from '../../core/skus';
import type { GameSnapshot, LevelDef } from '../../core/types';
import type { SafeArea } from '../../platform/index';
import type { WeatherId } from '../look/weather';
import {
  drawRoundedText,
  roundRectPath,
  SKU_NB3_SPRITE,
  type BrimSpriteId,
  type BrimSpriteKit,
} from './spriteKit';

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
  levelPage: number; // 0..4 (1-20 .. 81-100)
  bookTab: 'skus' | 'mechanics';
  bookSelectedSku: SkuId;
  skuServedCounts: Record<SkuId, number>;
  leaderboardTab: 'friends' | 'global';
  weather: WeatherId;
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
}

export const VINYL_TRACKS: readonly string[] = [
  '午后海风 Bossa Nova',
  '日落棕榈 Lo-Fi',
  '星空露台 Ukulele',
];

const WEATHER_CARDS: ReadonlyArray<{ id: WeatherId; sprite: BrimSpriteId; label: string }> = [
  { id: 'sunny', sprite: 'weather_card_sunny', label: '晴空海风' },
  { id: 'sakura_sunset', sprite: 'weather_card_sunset', label: '樱花日落' },
  { id: 'starry_breeze', sprite: 'weather_card_starry', label: '星空露台' },
  { id: 'rainy_mint', sprite: 'weather_card_rain', label: '薄荷细雨' },
];

const WEATHER_SHORT: Record<WeatherId, string> = {
  sunny: '晴空海风',
  sakura_sunset: '樱花日落',
  starry_breeze: '星空露台',
  rainy_mint: '薄荷细雨',
};

const SKU_BOOK_META: Record<SkuId, { short: string; unlockLv: number; note: string }> = {
  rose_martini: { short: '红粉佳人', unlockLv: 1, note: '红粉佳人 · 热带海滩招牌特调，冰镇覆盆子配微咸海风！' },
  blue_mojito: { short: '海盐莫吉托', unlockLv: 1, note: '海盐莫吉托 · 碎冰青柠叠新鲜薄荷叶，清爽解暑第一杯！' },
  berry_cake: { short: '草莓奶油', unlockLv: 1, note: '草莓奶油 · 绵密海绵胚配鲜甜草莓切面，一口治愈疲惫～' },
  caramel_pudding: { short: '焦糖布丁', unlockLv: 2, note: '焦糖布丁 · 晃动 Q 弹的琥珀焦糖布丁，顶上点缀鲜奶油！' },
  peach_bellini: { short: '蜜桃贝里尼', unlockLv: 3, note: '蜜桃贝里尼 · 日落时分人气果泡酒，果香清甜不腻口！' },
  matcha_mousse: { short: '抹茶千层', unlockLv: 4, note: '抹茶千层 · 层层薄饼夹宇治抹茶奶油，微苦回甘最耐吃！' },
  violet_fizz: { short: '紫罗兰气泡', unlockLv: 6, note: '紫罗兰气泡 · 星空露台限定微醺气泡饮，自带梦幻淡紫光晕！' },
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
  { name: '海岛调酒师', level: 71, score: 43890, avatar: 'avatar_dog_puppy' },
  { name: '椰影微醺', level: 55, score: 31500, avatar: 'avatar_bunny_white' },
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
): void {
  const clamped = Math.max(0, Math.min(1, frac));
  // Cream track well
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h * 0.5);
  ctx.fillStyle = '#f2e0be';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 145, 102, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const fillW = Math.max(clamped > 0.01 ? h * 0.9 : 0, w * clamped);
  if (fillW > 2) {
    ctx.save();
    roundRectPath(ctx, x, y, fillW, h, h * 0.5);
    ctx.clip();
    if (!kit.drawThreeSlice(ctx, 'bar_loading_fill_stripe', x, y, Math.max(fillW, h * 2.2), h, 0.25)) {
      ctx.fillStyle = '#3dc3ad';
      ctx.fillRect(x, y, fillW, h);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawToggleSwitch(
  ctx: CanvasRenderingContext2D,
  kit: BrimSpriteKit,
  x: number,
  y: number,
  w: number,
  h: number,
  on: boolean,
  showText = false,
): void {
  if (on && kit.get('toggle_switch_on_teal')) {
    kit.draw(ctx, 'toggle_switch_on_teal', x, y, w, h);
    if (showText) {
      drawRoundedText(ctx, '开启', x + w * 0.28, y + h * 0.51, {
        weight: 800,
        size: Math.max(10, h * 0.39),
        color: '#fffef8',
      });
    }
    return;
  }
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h * 0.5);
  ctx.fillStyle = on ? '#2ebca7' : '#d8c5a8';
  ctx.fill();
  const knobR = h * 0.38;
  const kx = on ? x + w - h * 0.5 : x + h * 0.5;
  ctx.fillStyle = '#fffdf7';
  ctx.shadowColor = 'rgba(72, 50, 32, 0.22)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.beginPath();
  ctx.arc(kx, y + h * 0.5, knobR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (showText) {
    drawRoundedText(ctx, on ? '开启' : '关闭', on ? x + w * 0.34 : x + w * 0.66, y + h * 0.51, {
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
  switch (st.screen) {
    case 'splash':
      drawU01Splash(ctx, W, H, safe, kit, st, hits);
      break;
    case 'lobby':
      drawU02Lobby(ctx, W, H, safe, kit, st, hits);
      break;
    case 'levels':
      drawU07LevelMap(ctx, W, H, safe, kit, st, hits);
      break;
    case 'book':
      drawU08CollectionBook(ctx, W, H, safe, kit, st, hits);
      break;
    case 'daily':
      drawU09DailySpecial(ctx, W, H, safe, kit, st, hits);
      break;
    case 'leaderboard':
      drawU10Leaderboard(ctx, W, H, safe, kit, st, hits);
      break;
    case 'jukebox':
      drawU11Jukebox(ctx, W, H, safe, kit, st, hits);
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

  // Optional friendly floating toast pill (e.g. supply claimed!)
  if (st.bannerToast && st.bannerToast.alpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, st.bannerToast.alpha);
    const tw = Math.min(W * 0.82, 300);
    const th = 42;
    const tx = (W - tw) * 0.5;
    const ty = safe.top + 56;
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
  const logoW = Math.min(W * 0.86, 368);
  kit.drawFitWidth(ctx, 'logo_brim_breeze_driftwood', W * 0.5, H * 0.29 + bob, logoW, 0.5);

  // Scalloped loading cloud panel near bottom sand
  const panelW = Math.min(W * 0.90, 384);
  const panelH = Math.max(106, panelW * (402 / 1388));
  const px = (W - panelW) * 0.5;
  const py = H - safe.bottom - panelH - 54;
  kit.draw(ctx, 'panel_loading_cloud', px, py, panelW, panelH);

  const pct = Math.min(100, Math.max(0, Math.round(st.splashProgress * 100)));
  const hintCopy =
    pct < 40
      ? `小螃蟹正在铺平沙滩... ${pct}%`
      : pct < 85
        ? `正在冰镇海风特调... ${pct}%`
        : `海滩吧台准备就绪！ ${pct}%`;
  drawRoundedText(ctx, hintCopy, W * 0.5, py + panelH * 0.31, {
    weight: 800,
    size: Math.max(14, Math.min(17, W * 0.041)),
    color: '#5c3f2b',
  });

  // Striped teal progress bar + animated scuttling crab rider
  const barX = px + panelW * 0.085;
  const barW = panelW * 0.83;
  const barH = Math.max(18, panelH * 0.20);
  const barY = py + panelH * 0.55;
  drawStripedProgress(ctx, kit, barX, barY, barW, barH, st.splashProgress);

  const crabX = barX + Math.max(barH * 0.6, barW * st.splashProgress);
  const crabY = barY + barH * 0.45 + Math.sin(st.clock * 9.0) * 1.8;
  const crabW = Math.max(38, barH * 2.15);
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
  const topY = Math.max(safe.top + 10, H * 0.048);
  const padX = Math.max(12, W * 0.032);
  const rankInfo = computePlayerRankInfo(st.totalScore, 'friends');

  // 1. Top-Left Player Bar + Gear Pebble (top-right strictly empty for WeChat Capsule!)
  const barH = Math.max(40, Math.min(48, H * 0.056));
  const barW = Math.min(W * 0.40, 166);
  kit.drawThreeSlice(ctx, 'panel_player_top_bar', padX, topY, barW, barH, 0.34);

  // Avatar hat overlapping left edge cleanly
  const avSize = barH * 1.08;
  kit.drawContain(ctx, 'icon_player_avatar_hat', padX + avSize * 0.44, topY + barH * 0.48, avSize, avSize);

  const starX = padX + avSize * 0.94;
  kit.drawContain(ctx, 'icon_star_filled', starX + 6, topY + barH * 0.32, 13, 13);
  drawRoundedText(ctx, String(st.totalStars), starX + 16, topY + barH * 0.33, {
    weight: 800,
    size: 13,
    color: '#5a3d29',
    align: 'left',
  });
  drawRoundedText(ctx, `${fmtNum(st.totalScore)}分`, starX, topY + barH * 0.70, {
    weight: 800,
    size: 11.5,
    color: '#7d5c44',
    align: 'left',
    maxWidth: barW - avSize - 8,
  });

  // Settings gear circle pebble right beside player bar
  const gearS = barH * 0.86;
  const gearX = padX + barW + 6;
  const gearY = topY + (barH - gearS) * 0.5;
  kit.draw(ctx, 'btn_gear_circle_base', gearX, gearY, gearS, gearS);
  kit.drawContain(ctx, 'icon_gear_settings', gearX + gearS * 0.5, gearY + gearS * 0.5, gearS * 0.56, gearS * 0.56);
  hits.push({ id: 'open_pause', x: gearX - 4, y: gearY - 4, w: gearS + 8, h: gearS + 8 });

  // 2. Centered Floating Driftwood Brand Logo (higher so 3D beer bottle & crab breathe in center!)
  const logoW = Math.min(W * 0.64, 266);
  const logoY = topY + barH + Math.max(54, H * 0.086) + Math.sin(st.clock * 1.7) * 2.5;
  kit.drawFitWidth(ctx, 'logo_brim_breeze_driftwood', W * 0.5, logoY, logoW, 0.5);

  // 3. Four IAA Floating Wing Badges (Left: 排行榜 / 图鉴; Right: 补给 / 点唱机)
  const wingS = Math.max(64, Math.min(76, W * 0.175));
  const wingY1 = H * 0.285;
  const wingY2 = wingY1 + wingS + Math.max(12, H * 0.018);
  const leftX = padX;
  const rightX = W - padX - wingS;

  const drawWing = (
    id: string,
    x: number,
    y: number,
    icon: BrimSpriteId,
    label: string,
    badge?: { text: string; bg: 'yellow' | 'coral' },
  ) => {
    kit.draw(ctx, 'wing_circle_base', x, y, wingS, wingS);
    kit.drawContain(ctx, icon, x + wingS * 0.5, y + wingS * 0.40, wingS * 0.56, wingS * 0.48);
    drawRoundedText(ctx, label, x + wingS * 0.5, y + wingS * 0.78, {
      weight: 800,
      size: Math.max(11.5, wingS * 0.185),
      color: '#5c3f2b',
    });
    if (badge) {
      const bx = x + wingS * 0.82;
      const by = y + wingS * 0.12;
      if (badge.bg === 'coral') {
        ctx.save();
        ctx.fillStyle = '#f26956';
        ctx.shadowColor = 'rgba(130, 42, 30, 0.25)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1.5;
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#fff9ea';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        drawRoundedText(ctx, badge.text, bx, by + 0.5, { weight: 800, size: 11, color: '#fffef8' });
      } else {
        ctx.save();
        roundRectPath(ctx, bx - 22, by - 11, 44, 22, 11);
        ctx.fillStyle = '#ffe06b';
        ctx.fill();
        ctx.strokeStyle = '#fff9e4';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        drawRoundedText(ctx, badge.text, bx, by + 0.5, { weight: 800, size: 11, color: '#6b4728' });
      }
    }
    hits.push({ id, x: x - 4, y: y - 4, w: wingS + 8, h: wingS + 8 });
  };

  drawWing('open_leaderboard', leftX, wingY1, 'icon_trophy_shell', '排行榜', {
    text: `第${rankInfo.rank}`,
    bg: 'yellow',
  });
  drawWing('open_book', leftX, wingY2, 'icon_book_leaf', '图鉴');
  drawWing(
    'claim_supply',
    rightX,
    wingY1,
    'icon_supply_bag',
    '补给',
    st.supplyClaimedToday ? undefined : { text: '领', bg: 'coral' },
  );
  drawWing('open_jukebox', rightX, wingY2, 'icon_vinyl_disc_note', '点唱机');

  // 4. Bottom IAA Conversion Dock (Main Arched Teal CTA + Streak Tag + 2 Slim Pills)
  const botBase = H - safe.bottom - Math.max(16, H * 0.024);
  const subH = Math.max(42, Math.min(50, H * 0.058));
  const subGap = 10;
  const dockW = Math.min(W * 0.84, 348);
  const dockX = (W - dockW) * 0.5;
  const subW = (dockW - subGap) * 0.5;
  const subY = botBase - subH;

  // Main Arched Teal CTA directly above secondary pills
  const ctaH = Math.max(76, Math.min(92, dockW * (351 / 1172)));
  const ctaY = subY - ctaH - 12;
  const pulse = 1 + Math.sin(st.clock * 2.6) * 0.012;
  ctx.save();
  ctx.translate(W * 0.5, ctaY + ctaH * 0.5);
  ctx.scale(pulse, pulse);
  kit.draw(ctx, 'cta_primary_teal_arched', -dockW * 0.5, -ctaH * 0.5, dockW, ctaH);
  const curLv = highestUnlockedLevel(st.completedIds);
  const chIdx = Math.min(CHAPTER_THEMES.length - 1, Math.floor((curLv - 1) / 5));
  const chName = CHAPTER_THEMES[chIdx] ?? '海风序曲';
  drawRoundedText(ctx, '开始营业', 0, -ctaH * 0.11, {
    weight: 900,
    size: Math.max(24, Math.min(30, ctaH * 0.34)),
    color: '#fffef8',
    shadowColor: 'rgba(24, 96, 86, 0.35)',
    shadowBlur: 5,
    shadowY: 2,
  });
  drawRoundedText(ctx, `第 ${curLv} 关 · ${chName}`, 0, ctaH * 0.25, {
    weight: 700,
    size: Math.max(12.5, Math.min(14.5, ctaH * 0.17)),
    color: '#e8fff9',
  });
  ctx.restore();
  hits.push({ id: 'start_play', x: dockX, y: ctaY, w: dockW, h: ctaH });

  // Coral streak badge tilted top-right of main CTA
  if (st.streak > 0) {
    const tagW = 86;
    const tagH = 40;
    const tagX = dockX + dockW - tagW + 6;
    const tagY = ctaY - 14;
    ctx.save();
    ctx.translate(tagX + tagW * 0.5, tagY + tagH * 0.5);
    ctx.rotate(0.11);
    kit.drawThreeSlice(ctx, 'tag_streak_coral', -tagW * 0.5, -tagH * 0.5, tagW, tagH, 0.30);
    drawRoundedText(ctx, `🔥 ${st.streak}连胜`, 0, 1, {
      weight: 800,
      size: 13.5,
      color: '#fffdf7',
    });
    ctx.restore();
  }

  // Left secondary cream pill: 海岛百关 X/100
  kit.draw(ctx, 'pill_secondary_cream', dockX, subY, subW, subH);
  drawRoundedText(ctx, `海岛百关 ${st.completedIds.size}/${TOTAL_LEVELS}`, dockX + subW * 0.5, subY + subH * 0.51, {
    weight: 800,
    size: Math.max(13, Math.min(15, subW * 0.095)),
    color: '#5b3f2b',
  });
  hits.push({ id: 'open_levels', x: dockX, y: subY, w: subW, h: subH });

  // Right secondary yellow-cream pill: 每日特调 ×2 (clipped cleanly to pill contour)
  const rPillX = dockX + subW + subGap;
  ctx.save();
  roundRectPath(ctx, rPillX, subY, subW, subH, subH * 0.5);
  ctx.clip();
  kit.draw(ctx, 'btn_cta_yellow_stripe', rPillX - 4, subY - 3, subW + 8, subH + 6);
  ctx.restore();
  drawRoundedText(ctx, '每日特调 ×2', rPillX + subW * 0.5, subY + subH * 0.51, {
    weight: 800,
    size: Math.max(13.5, Math.min(15.5, subW * 0.098)),
    color: '#5b3f2b',
  });
  hits.push({ id: 'open_daily', x: rPillX, y: subY, w: subW, h: subH });
}

// Helper for full cloud modal frame reused across U07, U08, U09, U10, U11
function drawCloudModalShell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  hits: HitRegion[],
): { x: number; y: number; w: number; h: number; closeX: number; closeY: number } {
  drawModalScrim(ctx, W, H, 0.26);
  const w = Math.min(W * 0.94, 412);
  const topPad = Math.max(safe.top + 32, H * 0.095);
  const botPad = Math.max(safe.bottom + 14, H * 0.025);
  const h = Math.min(H - topPad - botPad, w * 1.62);
  const x = (W - w) * 0.5;
  const y = topPad + (H - topPad - botPad - h) * 0.5;
  kit.draw(ctx, 'panel_cloud_wave_cream', x, y, w, h);

  const closeS = Math.max(36, Math.min(44, w * 0.105));
  const closeX = x + w - closeS - w * 0.055;
  const closeY = y + h * 0.042;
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
  const progX = m.x + m.w * 0.42;
  const progW = m.w * 0.175;
  const progH = 26;
  kit.draw(ctx, 'pill_setting_value_beige', progX, hdrY - progH * 0.5, progW, progH);
  drawRoundedText(ctx, `${st.completedIds.size}/${TOTAL_LEVELS}`, progX + progW * 0.5, hdrY + 0.5, {
    weight: 800,
    size: 12,
    color: '#674933',
  });

  // Olive star bag pill
  const starX = progX + progW + 6;
  const starW = m.w * 0.21;
  const starH = 28;
  kit.draw(ctx, 'pill_olive_badge', starX, hdrY - starH * 0.5, starW, starH);
  drawRoundedText(ctx, `★ ${st.totalStars}/300`, starX + starW * 0.5, hdrY + 0.5, {
    weight: 800,
    size: 11.5,
    color: '#fffef6',
  });

  // 5-Tab fused cloud strip (1-20 .. 81-100)
  const tabX = m.x + m.w * 0.055;
  const tabW = m.w * 0.89;
  const tabH = Math.max(38, m.h * 0.062);
  const tabY = m.y + m.h * 0.135;
  kit.draw(ctx, 'tab_cloud_strip_fused', tabX, tabY, tabW, tabH);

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

  // 4×5 Level Card Grid
  const gridTop = colHdrY + 20;
  const botBarH = Math.max(44, m.h * 0.072);
  const botBarY = m.y + m.h - botBarH - m.h * 0.042;
  const availGridH = botBarY - gridTop - 16;
  const rowGap = 8;
  const cardH = Math.min(cardW * 1.12, (availGridH - rowGap * 3) / 4);
  const startId = st.levelPage * 20 + 1;
  const curUnlocked = highestUnlockedLevel(st.completedIds);

  for (let idx = 0; idx < 20; idx++) {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    const lvId = startId + idx;
    const lvDef = st.allLevels.find((l) => l.id === lvId);
    const cx = gridX + c * (cardW + colGap);
    const cy = gridTop + r * (cardH + rowGap);

    const isDone = st.completedIds.has(lvId);
    const isCurrent = lvId === curUnlocked || lvId === st.level.id;
    const stars = st.levelStars[lvId] ?? 0;

    const cardSprite: BrimSpriteId = isCurrent ? 'card_current_yellow_stripe' : diffCols[c].card;
    kit.draw(ctx, cardSprite, cx, cy, cardW, cardH);

    // Top-right status badge (green check / boss crown / star)
    if (isDone) {
      kit.drawContain(ctx, 'icon_check_green', cx + cardW - 7, cy + 8, 17, 17);
    } else if (c === 4) {
      kit.drawContain(ctx, isCurrent ? 'icon_crown_gold' : 'icon_star_filled', cx + cardW - 8, cy + 7, 19, 17);
    }

    drawRoundedText(ctx, String(lvId), cx + cardW * 0.5, cy + cardH * 0.36, {
      weight: 900,
      size: Math.max(16, cardW * 0.34),
      color: '#5a3d29',
    });

    if (isDone || isCurrent) {
      const starSz = Math.max(11, cardW * 0.21);
      const sp = starSz * 1.02;
      for (let s = 0; s < 3; s++) {
        const sx = cx + cardW * 0.5 + (s - 1) * sp;
        const sy = cy + cardH * 0.67;
        kit.drawContain(ctx, s < stars ? 'icon_star_filled' : 'icon_star_empty', sx, sy, starSz, starSz);
      }
      if (isCurrent) {
        const bw = cardW * 0.72;
        ctx.save();
        roundRectPath(ctx, cx + (cardW - bw) * 0.5, cy + cardH - 13, bw, 16, 8);
        ctx.fillStyle = '#2ebca7';
        ctx.fill();
        ctx.restore();
        drawRoundedText(ctx, '当前', cx + cardW * 0.5, cy + cardH - 4.5, {
          weight: 800,
          size: 9.5,
          color: '#fffef8',
        });
      }
    } else {
      const modeTag = lvDef?.archetype === 'order' ? '点单' : '出杯';
      drawRoundedText(ctx, modeTag, cx + cardW * 0.5, cy + cardH * 0.68, {
        weight: 700,
        size: Math.max(10, cardW * 0.19),
        color: '#7a5c44',
      });
    }

    hits.push({ id: 'select_level', x: cx, y: cy, w: cardW, h: cardH, payload: lvId });
  }

  // Bottom action buttons: 返回大厅 + 每日特调·双倍积分
  const backW = gridW * 0.34;
  kit.draw(ctx, 'pill_secondary_cream', gridX, botBarY, backW, botBarH);
  drawRoundedText(ctx, '返回大厅', gridX + backW * 0.5, botBarY + botBarH * 0.51, {
    weight: 800,
    size: 14,
    color: '#5b3f2b',
  });
  hits.push({ id: 'go_lobby', x: gridX, y: botBarY, w: backW, h: botBarH });

  const dailyX = gridX + backW + 10;
  const dailyW = gridW - backW - 10;
  kit.draw(ctx, 'cta_primary_teal_arched', dailyX, botBarY, dailyW, botBarH);
  drawRoundedText(ctx, '每日特调 · 双倍积分', dailyX + dailyW * 0.5, botBarY + botBarH * 0.51, {
    weight: 900,
    size: Math.max(13.5, Math.min(16, dailyW * 0.085)),
    color: '#fffef8',
  });
  hits.push({ id: 'open_daily', x: dailyX, y: botBarY, w: dailyW, h: botBarH });
}

// ── U08: 吧台图鉴 (Bar Collection Book) ──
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
  const unlockedCount = SKU_LIST.filter((s) => curUnlockedLv >= SKU_BOOK_META[s.id].unlockLv).length;

  drawRoundedText(ctx, '吧台图鉴', m.x + m.w * 0.14, hdrY, {
    weight: 900,
    size: Math.max(22, m.w * 0.068),
    color: '#5a3d29',
    align: 'left',
  });

  const cntX = m.x + m.w * 0.52;
  const cntW = 62;
  const cntH = 26;
  kit.draw(ctx, 'pill_setting_value_beige', cntX, hdrY - cntH * 0.5, cntW, cntH);
  drawRoundedText(ctx, `${unlockedCount} / 8`, cntX + cntW * 0.5, hdrY + 0.5, {
    weight: 800,
    size: 13,
    color: '#5d402c',
  });

  // 2-Tab toggle: 特调与点心 | 吧台机关
  const tabX = m.x + m.w * 0.08;
  const tabW = m.w * 0.84;
  const tabH = Math.max(40, m.h * 0.064);
  const tabY = m.y + m.h * 0.132;
  kit.draw(ctx, 'tab_cloud_strip_fused', tabX, tabY, tabW, tabH);

  const halfW = tabW * 0.5;
  const tabs: Array<{ key: 'skus' | 'mechanics'; label: string }> = [
    { key: 'skus', label: '特调与点心' },
    { key: 'mechanics', label: '吧台机关' },
  ];
  for (let i = 0; i < 2; i++) {
    const sx = tabX + i * halfW;
    const active = st.bookTab === tabs[i].key;
    if (active) {
      ctx.save();
      roundRectPath(ctx, sx + 3, tabY + 3, halfW - 6, tabH - 6, (tabH - 6) * 0.5);
      ctx.fillStyle = '#2ebca7';
      ctx.fill();
      ctx.restore();
    }
    drawRoundedText(ctx, tabs[i].label, sx + halfW * 0.5, tabY + tabH * 0.51, {
      weight: 800,
      size: 15,
      color: active ? '#fffef8' : '#644632',
    });
    hits.push({ id: 'book_tab', x: sx, y: tabY, w: halfW, h: tabH, payload: tabs[i].key });
  }

  const gridX = m.x + m.w * 0.055;
  const gridW = m.w * 0.89;
  const gridTop = tabY + tabH + 14;
  const stripH = Math.max(66, m.h * 0.115);
  const stripY = m.y + m.h - stripH - m.h * 0.036;

  if (st.bookTab === 'skus') {
    const colGap = 10;
    const rowGap = 10;
    const cardW = (gridW - colGap) * 0.5;
    const cardH = Math.min(cardW * 0.58, (stripY - gridTop - 14 - rowGap * 3) / 4);
    const waveCycle: BrimSpriteId[] = ['card_wave_mint', 'card_wave_peach', 'card_wave_yellow', 'card_wave_sky'];

    for (let i = 0; i < SKU_LIST.length; i++) {
      const sku = SKU_LIST[i];
      const info = SKU_BOOK_META[sku.id];
      const r = Math.floor(i / 2);
      const c = i % 2;
      const cx = gridX + c * (cardW + colGap);
      const cy = gridTop + r * (cardH + rowGap);
      const unlocked = curUnlockedLv >= info.unlockLv;
      const selected = st.bookSelectedSku === sku.id;

      kit.draw(ctx, selected ? 'card_current_yellow_stripe' : waveCycle[i % waveCycle.length], cx, cy, cardW, cardH);

      if (unlocked) {
        drawSkuArt(ctx, kit, sku.id, cx + cardW * 0.24, cy + cardH * 0.48, cardW * 0.38, cardH * 0.80, st.skuIcons);
        drawRoundedText(ctx, info.short, cx + cardW * 0.67, cy + cardH * 0.34, {
          weight: 800,
          size: Math.max(13, cardW * 0.095),
          color: '#5a3d29',
          maxWidth: cardW * 0.54,
        });
        const pillW = cardW * 0.46;
        const pillH = 22;
        const px = cx + cardW * 0.44;
        const py = cy + cardH * 0.56;
        kit.draw(ctx, 'pill_olive_badge', px, py, pillW, pillH);
        const count = st.skuServedCounts[sku.id] ?? 0;
        drawRoundedText(ctx, `出杯 ${count}`, px + pillW * 0.5, py + pillH * 0.52, {
          weight: 800,
          size: 11,
          color: '#fffef8',
        });
        hits.push({ id: 'book_select_sku', x: cx, y: cy, w: cardW, h: cardH, payload: sku.id });
      } else {
        const lockSprite: BrimSpriteId = sku.category === 'cocktail' ? 'sku_locked_cocktail' : 'sku_locked_cup';
        kit.drawContain(ctx, lockSprite, cx + cardW * 0.25, cy + cardH * 0.48, cardW * 0.38, cardH * 0.78);
        drawRoundedText(ctx, `第${info.unlockLv}关解锁`, cx + cardW * 0.67, cy + cardH * 0.50, {
          weight: 800,
          size: 13.5,
          color: '#7a5d45',
        });
      }
    }

    // Bottom tasting strip
    kit.draw(ctx, 'strip_tasting_mint', gridX, stripY, gridW, stripH);
    const selInfo = SKU_BOOK_META[st.bookSelectedSku];
    drawSkuArt(ctx, kit, st.bookSelectedSku, gridX + stripH * 0.55, stripY + stripH * 0.48, stripH * 0.72, stripH * 0.84, st.skuIcons);
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 178, 166, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gridX + stripH * 1.04, stripY + 14);
    ctx.lineTo(gridX + stripH * 1.04, stripY + stripH - 14);
    ctx.stroke();
    ctx.restore();

    const noteX = gridX + stripH * 1.18;
    const noteMaxW = gridW - stripH * 1.32;
    const parts = selInfo.note.split('，');
    drawRoundedText(ctx, parts[0] + (parts.length > 1 ? '，' : ''), noteX, stripY + stripH * 0.36, {
      weight: 800,
      size: 12.5,
      color: '#4e3727',
      align: 'left',
      maxWidth: noteMaxW,
    });
    if (parts[1]) {
      drawRoundedText(ctx, parts[1], noteX, stripY + stripH * 0.66, {
        weight: 700,
        size: 12,
        color: '#634937',
        align: 'left',
        maxWidth: noteMaxW,
      });
    }
  } else {
    // Tab 2: 吧台机关 (Bar Mechanics Reference)
    const items: Array<{ sprite: BrimSpriteId; title: string; desc: string; card: BrimSpriteId }> = [
      {
        sprite: 'icon_goal_cooler',
        title: '麻绳海滩冰桶',
        desc: '贴着冰桶四周完成满 6 出杯，即可逐层解开麻绳解锁空位！',
        card: 'card_wave_yellow',
      },
      {
        sprite: 'vfx_sticker_combo2',
        title: '双杯齐发连消',
        desc: '把双色托盘摆在中央空格，一次落盘引爆双杯连击赢高分！',
        card: 'card_wave_mint',
      },
      {
        sprite: 'icon_tool_hammer',
        title: '碎盘锤解围',
        desc: '吧台拥挤时轻点碎盘锤，直接敲开冰桶或清空占格托盘。',
        card: 'card_wave_peach',
      },
      {
        sprite: 'icon_tool_wand',
        title: '海风清整列',
        desc: '魔法棒可瞬间横扫整列托盘并松开同列冰桶，绝境翻盘！',
        card: 'card_wave_sky',
      },
    ];
    const gap = 10;
    const rowH = Math.min(86, (stripY + stripH - gridTop - gap * 3) / 4);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = gridTop + i * (rowH + gap);
      kit.draw(ctx, it.card, gridX, ry, gridW, rowH);
      kit.drawContain(ctx, it.sprite, gridX + 44, ry + rowH * 0.5, 58, 52);
      drawRoundedText(ctx, it.title, gridX + 86, ry + rowH * 0.33, {
        weight: 900,
        size: 15,
        color: '#5a3d29',
        align: 'left',
      });
      drawRoundedText(ctx, it.desc, gridX + 86, ry + rowH * 0.67, {
        weight: 700,
        size: 11.5,
        color: '#6e503a',
        align: 'left',
        maxWidth: gridW - 102,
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

  drawRoundedText(ctx, '每日特调', m.x + m.w * 0.09, hdrY, {
    weight: 900,
    size: Math.max(22, m.w * 0.068),
    color: '#5a3d29',
    align: 'left',
  });
  const monthBadgeX = m.x + m.w * 0.48;
  const now = new Date();
  const monthNum = now.getMonth() + 1;
  const dayNum = Math.max(1, Math.min(21, now.getDate()));
  kit.draw(ctx, 'pill_olive_badge', monthBadgeX, hdrY - 15, 64, 30);
  drawRoundedText(ctx, `${monthNum}月`, monthBadgeX + 32, hdrY + 1, {
    weight: 900,
    size: 14.5,
    color: '#fffef6',
  });

  // Sunset Hero Banner + Peach Cocktail Art
  const pad = m.w * 0.048;
  const innerW = m.w - pad * 2;
  const banX = m.x + pad;
  const banY = m.y + m.h * 0.135;
  const banH = Math.max(106, innerW * (472 / 1446));
  kit.draw(ctx, 'banner_daily_sunset_blank', banX, banY, innerW, banH);

  // Overlapping Peach Cocktail Art on left
  kit.drawContain(ctx, 'art_daily_peach_cocktail', banX + innerW * 0.19, banY + banH * 0.44, banH * 0.96, banH * 1.18);

  // Coral date tag + title + subtitle on right (clean solid pill without flame overlap)
  const rightCx = banX + innerW * 0.64;
  ctx.save();
  roundRectPath(ctx, rightCx - 66, banY + banH * 0.12, 132, 24, 12);
  ctx.fillStyle = '#f26d5b';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, `${monthNum}月${dayNum}日 · 今日限定`, rightCx, banY + banH * 0.12 + 12, {
    weight: 800,
    size: 11.5,
    color: '#fffef8',
  });
  drawRoundedText(ctx, '日落蜜桃特调局', rightCx, banY + banH * 0.54, {
    weight: 900,
    size: Math.max(18, m.w * 0.052),
    color: '#5a3d29',
  });
  drawRoundedText(ctx, '完成 6 份吧客点单 · 冲榜积分 ×2', rightCx, banY + banH * 0.79, {
    weight: 700,
    size: 11.5,
    color: '#78553b',
    maxWidth: innerW * 0.64,
  });

  // Monthly Milestone Progress Bar (generous spacing below subtitle so 7d/15d/30d icons never touch text)
  const progTop = banY + banH + 14;
  kit.drawContain(ctx, 'icon_leaf_mint', banX + 14, progTop + 10, 20, 20);
  drawRoundedText(ctx, '本月打卡进度', banX + 30, progTop + 10, {
    weight: 900,
    size: 15.5,
    color: '#5a3d29',
    align: 'left',
  });
  const checkedCnt = st.dailyCheckedDays.length;
  drawRoundedText(ctx, `${checkedCnt} / 15 天解锁限定黑胶`, banX + 30, progTop + 30, {
    weight: 700,
    size: 11.5,
    color: '#7c5d46',
    align: 'left',
  });

  const barY = progTop + 72;
  const barH = 16;
  drawStripedProgress(ctx, kit, banX + 4, barY, innerW - 8, barH, Math.min(1, checkedCnt / 15));

  const milestones: Array<{ frac: number; icon: BrimSpriteId; label: string }> = [
    { frac: 0.36, icon: 'icon_milestone_gift_7d', label: '7天' },
    { frac: 0.63, icon: 'icon_vinyl_disc_note', label: '15天' },
    { frac: 0.88, icon: 'icon_milestone_umbrella_30d', label: '30天' },
  ];
  for (const ms of milestones) {
    const mx = banX + innerW * ms.frac;
    kit.drawContain(ctx, ms.icon, mx, barY - 12, 34, 34);
    kit.draw(ctx, 'pill_olive_badge', mx - 18, barY + 6, 36, 18);
    drawRoundedText(ctx, ms.label, mx, barY + 15.5, { weight: 800, size: 10, color: '#fffef8' });
  }

  // 3×7 Calendar Grid (Days 1..21)
  const calTop = barY + 34;
  const ctaH = Math.max(48, m.h * 0.078);
  const ctaY = m.y + m.h - ctaH - m.h * 0.04;
  const calGap = 6;
  const cellW = (innerW - calGap * 6) / 7;
  const cellH = Math.min(cellW * 0.96, (ctaY - calTop - 16 - calGap * 2) / 3);
  const checkedSet = new Set(st.dailyCheckedDays);

  for (let d = 1; d <= 21; d++) {
    const r = Math.floor((d - 1) / 7);
    const c = (d - 1) % 7;
    const cx = banX + c * (cellW + calGap);
    const cy = calTop + r * (cellH + calGap);
    const isToday = d === dayNum;
    const isStamped = checkedSet.has(d);

    const tileSprite: BrimSpriteId = isToday
      ? 'cal_day_today_teal'
      : isStamped
        ? 'cal_day_stamped_green'
        : 'cal_day_idle_cream';
    kit.draw(ctx, tileSprite, cx, cy, cellW, cellH);

    if (isToday) {
      kit.drawContain(ctx, 'icon_crown_gold', cx + cellW * 0.34, cy - 2, 18, 14);
    }
    drawRoundedText(ctx, String(d), cx + cellW * 0.5, cy + cellH * (isStamped && !isToday ? 0.35 : 0.52), {
      weight: 900,
      size: Math.max(13, cellW * 0.34),
      color: isToday ? '#fffef8' : '#5a3d29',
    });
  }

  // Bottom CTA: 开始今日特调
  const ctaW = innerW * 0.84;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  kit.draw(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH);
  kit.drawContain(ctx, 'icon_goal_cocktail', ctaX + 22, ctaY + ctaH * 0.45, 44, 46);
  drawRoundedText(ctx, st.dailyPlayedToday ? '再战今日特调' : '开始今日特调', m.x + m.w * 0.53, ctaY + ctaH * 0.51, {
    weight: 900,
    size: 18,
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
  const tabH = Math.max(40, m.h * 0.064);
  const tabY = m.y + m.h * 0.132;
  kit.draw(ctx, 'tab_cloud_strip_fused', tabX, tabY, tabW, tabH);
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
      size: 15,
      color: active ? '#fffef8' : '#644632',
    });
    hits.push({ id: 'leaderboard_tab', x: sx, y: tabY, w: halfW, h: tabH, payload: tabs[i].key });
  }

  const rivals = st.leaderboardTab === 'friends' ? FRIEND_RIVALS : GLOBAL_RIVALS;
  const pad = m.w * 0.048;
  const innerW = m.w - pad * 2;

  // Beach 3-Tier Podium + Top 3 Animal Avatars (#2 left, #1 center, #3 right)
  const podY = tabY + tabH + 46;
  const podH = Math.max(106, innerW * (440 / 1465));
  const podX = m.x + pad;

  // Avatars seated cleanly atop each podium tier
  const top3 = [
    { row: rivals[1], cx: podX + innerW * 0.19, ay: podY + 12, sy: podY + podH * 0.44, rank: '2', avS: 72 },
    { row: rivals[0], cx: podX + innerW * 0.50, ay: podY - 12, sy: podY + podH * 0.30, rank: '1', avS: 86 },
    { row: rivals[2], cx: podX + innerW * 0.81, ay: podY + 20, sy: podY + podH * 0.50, rank: '3', avS: 70 },
  ];
  // Draw avatars slightly behind podium lip, then podium, then crisp rounded text
  for (const t of top3) {
    kit.drawContain(ctx, t.row.avatar, t.cx, t.ay, t.avS, t.avS);
  }
  kit.draw(ctx, 'podium_beach_3tier_blank', podX, podY, innerW, podH);
  for (const t of top3) {
    drawRoundedText(ctx, t.row.name, t.cx, t.sy, { weight: 800, size: 12.5, color: '#5a3d29' });
    drawRoundedText(ctx, fmtNum(t.row.score), t.cx, t.sy + 16, { weight: 800, size: 12, color: '#6b4d37' });
    drawRoundedText(ctx, t.rank, t.cx, t.sy + 36, { weight: 900, size: 22, color: '#7a522a' });
  }

  // Rows #4 & #5
  const rowStartY = podY + podH + 14;
  const rowH = Math.max(48, m.h * 0.088);
  for (let i = 3; i < 5; i++) {
    const r = rivals[i];
    const ry = rowStartY + (i - 3) * rowH;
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
    drawRoundedText(ctx, String(i + 1), podX + 20, cy, { weight: 900, size: 18, color: '#6b4d37' });
    kit.drawContain(ctx, r.avatar, podX + 66, cy, 44, 44);
    drawRoundedText(ctx, r.name, podX + 98, cy - 8, { weight: 800, size: 15, color: '#5a3d29', align: 'left' });
    drawRoundedText(ctx, `第${r.level}关`, podX + 98, cy + 10, { weight: 700, size: 11.5, color: '#8f725b', align: 'left' });
    drawRoundedText(ctx, fmtNum(r.score), podX + innerW - 14, cy, {
      weight: 900,
      size: 17,
      color: '#5a3d29',
      align: 'right',
    });
  }

  // Sticky Yellow-Stripe Player Rank Bar
  const ctaH = Math.max(48, m.h * 0.076);
  const ctaY = m.y + m.h - ctaH - m.h * 0.036;
  const myH = Math.max(66, innerW * (314 / 1401));
  const myY = ctaY - myH - 12;
  kit.draw(ctx, 'strip_my_rank_yellow_stripe', podX, myY, innerW, myH);

  const info = computePlayerRankInfo(st.totalScore, st.leaderboardTab);
  const curLv = highestUnlockedLevel(st.completedIds);
  drawRoundedText(
    ctx,
    `第 ${info.rank} 名  |  我 (第${curLv}关)  |  ${fmtNum(st.totalScore)} 分`,
    m.x + m.w * 0.5,
    myY + myH * 0.38,
    { weight: 900, size: Math.max(13.5, innerW * 0.043), color: '#5a3d29', maxWidth: innerW - 24 },
  );
  const gapCopy = info.nextRival
    ? `再拿 ${fmtNum(info.diffToNext)} 分即可超越「${info.nextRival.name}」！`
    : '🎉 恭喜登顶海风高分榜第 1 名！';
  drawRoundedText(ctx, gapCopy, m.x + m.w * 0.5, myY + myH * 0.72, {
    weight: 700,
    size: 12.5,
    color: '#73533b',
    maxWidth: innerW - 26,
  });

  // Bottom CTA: 去冲高分 · 立即开局
  const ctaW = innerW * 0.84;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  kit.draw(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH);
  drawRoundedText(ctx, '去冲高分 · 立即开局', m.x + m.w * 0.5, ctaY + ctaH * 0.51, {
    weight: 900,
    size: 17,
    color: '#fffef8',
  });
  hits.push({ id: 'start_play', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U11: 吧台氛围与点唱机 (Ambience & Vinyl Jukebox) ──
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
  const hdrY = m.y + m.h * 0.068;

  drawRoundedText(ctx, '吧台氛围与点唱机', m.x + m.w * 0.46, hdrY, {
    weight: 900,
    size: Math.max(20, m.w * 0.060),
    color: '#5a3d29',
  });

  const pad = m.w * 0.062;
  const innerW = m.w - pad * 2;

  // Section 1: 海滩天色光影
  const sec1Y = m.y + m.h * 0.135;
  ctx.save();
  roundRectPath(ctx, m.x + pad, sec1Y - 12, 134, 24, 12);
  ctx.fillStyle = '#f5e7c9';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, '〜 海滩天色光影', m.x + pad + 10, sec1Y + 0.5, {
    weight: 800,
    size: 13.5,
    color: '#5e412c',
    align: 'left',
  });

  // 2×2 Weather Postcards
  const cardGap = 12;
  const cardW = (innerW - cardGap) * 0.5;
  const imgH = cardW * (339 / 541);
  const cardH = imgH + 28;
  const gridTop = sec1Y + 22;

  for (let i = 0; i < WEATHER_CARDS.length; i++) {
    const wc = WEATHER_CARDS[i];
    const r = Math.floor(i / 2);
    const c = i % 2;
    const cx = m.x + pad + c * (cardW + cardGap);
    const cy = gridTop + r * (cardH + cardGap);
    const active = st.weather === wc.id;

    // Cream Polaroid frame
    ctx.save();
    roundRectPath(ctx, cx, cy, cardW, cardH, 12);
    ctx.fillStyle = '#fffdf7';
    ctx.shadowColor = 'rgba(72, 50, 32, 0.14)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fill();
    ctx.lineWidth = active ? 3.2 : 1.5;
    ctx.strokeStyle = active ? '#28b8a4' : '#ead9bd';
    ctx.stroke();
    ctx.restore();

    // Clean postcard art inside frame
    ctx.save();
    roundRectPath(ctx, cx + 5, cy + 5, cardW - 10, imgH - 4, 8);
    ctx.clip();
    kit.draw(ctx, wc.sprite, cx + 5, cy + 5, cardW - 10, imgH - 4);
    ctx.restore();

    drawRoundedText(ctx, wc.label, cx + cardW * 0.5, cy + imgH + 14, {
      weight: 800,
      size: 13.5,
      color: '#5a3d29',
    });

    if (active) {
      kit.drawContain(ctx, 'icon_check_green', cx + cardW - 4, cy + 4, 24, 24);
    }

    hits.push({ id: 'set_weather', x: cx, y: cy, w: cardW, h: cardH, payload: wc.id });
  }

  // Dashed wave divider
  const divY = gridTop + cardH * 2 + cardGap + 16;
  ctx.save();
  ctx.strokeStyle = 'rgba(72, 186, 170, 0.45)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(m.x + pad, divY);
  ctx.lineTo(m.x + m.w - pad, divY);
  ctx.stroke();
  ctx.restore();

  // Section 2: 黑胶唱片曲目
  const sec2Y = divY + 22;
  ctx.save();
  roundRectPath(ctx, m.x + pad, sec2Y - 12, 134, 24, 12);
  ctx.fillStyle = '#f5e7c9';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, '〜 黑胶唱片曲目', m.x + pad + 10, sec2Y + 0.5, {
    weight: 800,
    size: 13.5,
    color: '#5e412c',
    align: 'left',
  });

  // Jukebox Player Bar
  const jbY = sec2Y + 20;
  const jbH = Math.max(66, innerW * (263 / 1231));
  kit.draw(ctx, 'jukebox_player_bar_blank', m.x + pad, jbY, innerW, jbH);

  // Track title & live playing status pill
  const textCx = m.x + pad + innerW * 0.62;
  drawRoundedText(ctx, VINYL_TRACKS[st.trackIdx] ?? VINYL_TRACKS[0], textCx, jbY + jbH * 0.36, {
    weight: 800,
    size: Math.max(12, innerW * 0.041),
    color: '#5a3d29',
    maxWidth: innerW * 0.46,
  });

  const statW = 72;
  const statH = 20;
  const statX = textCx - statW * 0.5;
  const statY = jbY + jbH * 0.56;
  ctx.save();
  roundRectPath(ctx, statX, statY, statW, statH, 10);
  ctx.fillStyle = st.muted ? '#b89f85' : '#2ebca7';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, st.muted ? '已静音' : '播放中 ♪', textCx, statY + statH * 0.52, {
    weight: 800,
    size: 10.5,
    color: '#fffef8',
  });
  hits.push({ id: 'toggle_mute', x: statX - 6, y: statY - 4, w: statW + 12, h: statH + 8 });

  // Previous / Next track arrow hit regions matching the circles on jukebox_player_bar_blank
  hits.push({ id: 'track_prev', x: m.x + pad + innerW * 0.28, y: jbY, w: innerW * 0.14, h: jbH });
  hits.push({ id: 'track_next', x: m.x + pad + innerW * 0.84, y: jbY, w: innerW * 0.16, h: jbH });

  // Auto-weather toggle strip
  const togY = jbY + jbH + 14;
  const togH = 38;
  ctx.save();
  roundRectPath(ctx, m.x + pad, togY, innerW, togH, 19);
  ctx.fillStyle = '#f5e7c9';
  ctx.fill();
  ctx.restore();
  drawRoundedText(ctx, '跟随关卡自动切换天色', m.x + pad + 16, togY + togH * 0.52, {
    weight: 800,
    size: 13.5,
    color: '#5a3d29',
    align: 'left',
  });
  const swW = 54;
  const swH = 26;
  const swX = m.x + m.w - pad - swW - 8;
  const swY = togY + (togH - swH) * 0.5;
  drawToggleSwitch(ctx, kit, swX, swY, swW, swH, st.autoWeather, false);
  hits.push({ id: 'toggle_auto_weather', x: swX - 10, y: togY, w: swW + 20, h: togH });

  // Bottom CTA: 应用到海滩
  const ctaH = Math.max(48, m.h * 0.076);
  const ctaW = innerW * 0.78;
  const ctaX = m.x + (m.w - ctaW) * 0.5;
  const ctaY = m.y + m.h - ctaH - m.h * 0.036;
  kit.draw(ctx, 'cta_primary_teal_arched', ctaX, ctaY, ctaW, ctaH);
  drawRoundedText(ctx, '应用到海滩', m.x + m.w * 0.5, ctaY + ctaH * 0.51, {
    weight: 900,
    size: 18,
    color: '#fffef8',
  });
  hits.push({ id: 'close_modal', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
}

// ── U13: 营业暂停 (NookPhone Pause & Settings, ZERO GM!) ──
function drawU13PauseNookPhone(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  drawModalScrim(ctx, W, H, 0.36);

  const phW = Math.min(W * 0.84, 344);
  const phH = Math.min(H - safe.top - safe.bottom - 56, phW * (2209 / 1264));
  const phX = (W - phW) * 0.5;
  const phY = safe.top + (H - safe.top - safe.bottom - phH) * 0.5;
  kit.draw(ctx, 'panel_nookphone_pebble', phX, phY, phW, phH);

  // Top NookPhone Status Bar: signal leaf + live HH:MM + close X
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  drawRoundedText(ctx, hhmm, W * 0.5, phY + phH * 0.068, {
    weight: 800,
    size: 13.5,
    color: '#c9b292',
  });
  const closeS = 34;
  const closeX = phX + phW - closeS - 24;
  const closeY = phY + phH * 0.044;
  kit.draw(ctx, 'btn_close_x', closeX, closeY, closeS, closeS);
  hits.push({ id: 'close_modal', x: closeX - 8, y: closeY - 8, w: closeS + 16, h: closeS + 16 });

  const fromGameplay = st.returnScreen === 'gameplay';
  const chIdx = Math.min(CHAPTER_THEMES.length - 1, Math.floor((st.level.id - 1) / 5));
  const chName = CHAPTER_THEMES[chIdx] ?? '海风序曲';
  drawRoundedText(ctx, fromGameplay ? '营业暂停' : '海滩设置', W * 0.5, phY + phH * 0.145, {
    weight: 900,
    size: Math.max(24, phW * 0.088),
    color: '#5a3d29',
  });
  drawRoundedText(
    ctx,
    fromGameplay ? `第 ${st.level.id} 关 · ${chName}` : '满杯海风 · Brim & Breeze',
    W * 0.5,
    phY + phH * 0.198,
    { weight: 700, size: 13.5, color: '#9c7c60' },
  );

  // Dashed divider
  const padX = phW * 0.10;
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

  // Interactive Volume Sliders (BGM + SFX)
  const drawSliderRow = (
    hitId: string,
    label: string,
    val: number,
    yTop: number,
  ) => {
    const pct = Math.round(val * 100);
    drawRoundedText(ctx, label, phX + padX, yTop, {
      weight: 800,
      size: 14.5,
      color: '#5a3d29',
      align: 'left',
    });
    drawRoundedText(ctx, `${pct}%`, phX + phW - padX, yTop, {
      weight: 800,
      size: 14.5,
      color: '#6b4d37',
      align: 'right',
    });

    const trY = yTop + 18;
    const trH = 14;
    drawStripedProgress(ctx, kit, phX + padX, trY, innerW, trH, val);
    // Chunky cream knob
    const kx = phX + padX + Math.max(10, Math.min(innerW - 10, innerW * val));
    ctx.save();
    ctx.fillStyle = '#fffdf7';
    ctx.shadowColor = 'rgba(72, 50, 32, 0.24)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.arc(kx, trY + trH * 0.5, 13, 0, Math.PI * 2);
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

  drawSliderRow('slider_bgm', '背景音乐', st.muted ? 0 : st.bgmVolume, phY + phH * 0.285);
  drawSliderRow('slider_sfx', '倒酒与出杯音效', st.muted ? 0 : st.sfxVolume, phY + phH * 0.395);

  // Haptic Feedback Toggle
  const hapY = phY + phH * 0.515;
  drawRoundedText(ctx, '触感震动反馈', phX + padX, hapY, {
    weight: 800,
    size: 14.5,
    color: '#5a3d29',
    align: 'left',
  });
  const swW = 76;
  const swH = 30;
  drawToggleSwitch(ctx, kit, phX + phW - padX - swW, hapY - swH * 0.5, swW, swH, st.hapticsOn, true);
  hits.push({
    id: 'toggle_haptics',
    x: phX + phW - padX - swW - 8,
    y: hapY - swH * 0.5 - 6,
    w: swW + 16,
    h: swH + 12,
  });

  // Weather Mode Pill
  const weaY = phY + phH * 0.592;
  drawRoundedText(ctx, '海岛光影模式', phX + padX, weaY, {
    weight: 800,
    size: 14.5,
    color: '#5a3d29',
    align: 'left',
  });
  const pillW = 94;
  const pillH = 30;
  const pillX = phX + phW - padX - pillW;
  kit.draw(ctx, 'pill_setting_value_beige', pillX, weaY - pillH * 0.5, pillW, pillH);
  const wLabel = st.autoWeather ? '随关自动' : WEATHER_SHORT[st.weather];
  drawRoundedText(ctx, wLabel, pillX + pillW * 0.5, weaY + 0.5, {
    weight: 800,
    size: 13,
    color: '#634631',
  });
  hits.push({ id: 'cycle_weather_mode', x: pillX - 4, y: weaY - pillH * 0.5 - 4, w: pillW + 8, h: pillH + 8 });

  // Primary Teal CTA: 继续营业 / 保存返回
  const ctaY = phY + phH * 0.655;
  const ctaH = Math.max(54, phH * 0.10);
  kit.draw(ctx, 'cta_primary_teal_arched', phX + padX, ctaY, innerW, ctaH);
  drawRoundedText(ctx, fromGameplay ? '继续营业' : '保存并返回', W * 0.5, ctaY + ctaH * 0.51, {
    weight: 900,
    size: 20,
    color: '#fffef8',
  });
  hits.push({ id: 'close_modal', x: phX + padX, y: ctaY, w: innerW, h: ctaH });

  // Twin Secondary Pills: 重开本关 + 返回大厅 (in gameplay)
  const twinY = ctaY + ctaH + 14;
  const twinH = Math.max(40, phH * 0.070);
  if (fromGameplay) {
    const gap = 10;
    const tw = (innerW - gap) * 0.5;
    kit.draw(ctx, 'pill_secondary_cream', phX + padX, twinY, tw, twinH);
    drawRoundedText(ctx, '重开本关', phX + padX + tw * 0.5, twinY + twinH * 0.51, {
      weight: 800,
      size: 14.5,
      color: '#5a3d29',
    });
    hits.push({ id: 'restart_level', x: phX + padX, y: twinY, w: tw, h: twinH });

    const rx = phX + padX + tw + gap;
    kit.draw(ctx, 'pill_secondary_cream', rx, twinY, tw, twinH);
    drawRoundedText(ctx, '返回大厅', rx + tw * 0.5, twinY + twinH * 0.51, {
      weight: 800,
      size: 14.5,
      color: '#5a3d29',
    });
    hits.push({ id: 'go_lobby', x: rx, y: twinY, w: tw, h: twinH });
  }

  // Bottom Dashed Link: 重看第1关新手引导
  const tutY = fromGameplay ? twinY + twinH + 14 : twinY + 6;
  const tutH = 38;
  const tutW = innerW * 0.86;
  const tutX = W * 0.5 - tutW * 0.5;
  ctx.save();
  roundRectPath(ctx, tutX, tutY, tutW, tutH, tutH * 0.5);
  ctx.strokeStyle = 'rgba(186, 152, 114, 0.62)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  drawRoundedText(ctx, '重看第1关新手引导', W * 0.5, tutY + tutH * 0.52, {
    weight: 800,
    size: 13.5,
    color: '#6e503a',
  });
  hits.push({ id: 'replay_ftue', x: tutX, y: tutY, w: tutW, h: tutH });
}

// ── U14: 通关集章冲榜卡 (Victory Stamp Card) ──
function drawU14VictoryCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  drawModalScrim(ctx, W, H, 0.36);

  const cW = Math.min(W * 0.90, 374);
  const cH = Math.min(H - safe.top - safe.bottom - 120, cW * (1626 / 1387));
  const cX = (W - cW) * 0.5;
  const cY = Math.max(safe.top + 80, (H - cH) * 0.54);

  // Smooth card pop-in
  const popU = Math.min(1, st.winAnimT / 0.28);
  const cardScale = 0.86 + 0.14 * (1 - Math.pow(1 - popU, 3));
  ctx.save();
  ctx.translate(W * 0.5, cY + cH * 0.5);
  ctx.scale(cardScale, cardScale);
  ctx.translate(-W * 0.5, -(cY + cH * 0.5));

  kit.draw(ctx, 'panel_nook_miles_card', cX, cY, cW, cH);

  // Top Arched Cobalt Ribbon Banner (matching U14!)
  const ribW = cW * 0.84;
  const ribH = 44;
  const ribX = W * 0.5 - ribW * 0.5;
  const ribY = cY + cH * 0.045;
  ctx.save();
  ctx.fillStyle = '#2d62e8';
  ctx.shadowColor = 'rgba(26, 56, 150, 0.28)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  // Left & right swallowtail ends
  ctx.beginPath();
  ctx.moveTo(ribX - 10, ribY + 8);
  ctx.lineTo(ribX + 18, ribY + 8);
  ctx.lineTo(ribX + 18, ribY + ribH + 4);
  ctx.lineTo(ribX - 10, ribY + ribH + 4);
  ctx.lineTo(ribX - 1, ribY + ribH * 0.5 + 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ribX + ribW + 10, ribY + 8);
  ctx.lineTo(ribX + ribW - 18, ribY + 8);
  ctx.lineTo(ribX + ribW - 18, ribY + ribH + 4);
  ctx.lineTo(ribX + ribW + 10, ribY + ribH + 4);
  ctx.lineTo(ribX + ribW + 1, ribY + ribH * 0.5 + 6);
  ctx.closePath();
  ctx.fill();
  // Main arched ribbon body
  roundRectPath(ctx, ribX + 4, ribY, ribW - 8, ribH, 16);
  ctx.fillStyle = '#3b73f5';
  ctx.fill();
  ctx.restore();

  const chNum = Math.floor((st.level.id - 1) / 5) + 1;
  const chName = CHAPTER_THEMES[Math.min(CHAPTER_THEMES.length - 1, chNum - 1)] ?? '海风序曲';
  const isChapterBoss = st.level.id % 5 === 0;
  const ribCopy = isChapterBoss ? `第 ${chNum} 章「${chName}」制霸` : `第 ${st.level.id} 关 · ${chName}`;
  drawRoundedText(ctx, ribCopy, W * 0.5, ribY + ribH * 0.51, {
    weight: 900,
    size: Math.max(15, cW * 0.048),
    color: '#fffef8',
    maxWidth: ribW - 24,
  });

  // Headline + Stat Pill
  const headline =
    st.lastEarnedStars >= 3
      ? '三星完美 · 悠闲打烊'
      : st.lastEarnedStars === 2
        ? '两星通关 · 清爽出杯'
        : '顺利打烊 · 再接再厉';
  drawRoundedText(ctx, headline, W * 0.5, cY + cH * 0.21, {
    weight: 900,
    size: Math.max(21, cW * 0.064),
    color: '#5a3d29',
  });

  // Stat line sits cleanly inside panel_nook_miles_card's native warm beige pill well
  const statW = cW * 0.74;
  const shownMoves = st.snap.moves > 0 ? st.snap.moves : 12;
  drawRoundedText(
    ctx,
    `得分 ${fmtNum(st.lastLevelScore)} · ${shownMoves}步 · 最高${Math.max(1, st.maxComboThisLevel)}连击`,
    W * 0.5,
    cY + cH * 0.285,
    { weight: 800, size: 13.2, color: '#6b4d37', maxWidth: statW - 14 },
  );

  // 3 Arched Stamp Wells + Sequential Spring Star Stamping!
  const wellW = cW * 0.88;
  const wellH = wellW * (491 / 1258);
  const wellX = W * 0.5 - wellW * 0.5;
  const wellY = cY + cH * 0.355;
  kit.draw(ctx, 'stamp_wells_arch_3x', wellX, wellY, wellW, wellH);

  const wellSpots = [
    { cx: wellX + wellW * 0.168, cy: wellY + wellH * 0.56, sz: wellH * 0.44, delay: 0.22 },
    { cx: wellX + wellW * 0.500, cy: wellY + wellH * 0.44, sz: wellH * 0.56, delay: 0.48 },
    { cx: wellX + wellW * 0.832, cy: wellY + wellH * 0.56, sz: wellH * 0.44, delay: 0.74 },
  ];
  for (let i = 0; i < 3; i++) {
    const sp = wellSpots[i];
    const earned = i < st.lastEarnedStars;
    if (earned) {
      const lt = Math.max(0, Math.min(1, (st.winAnimT - sp.delay) / 0.28));
      if (lt > 0) {
        const sc = lt < 0.6 ? 0.2 + (lt / 0.6) * 1.12 : 1.32 - ((lt - 0.6) / 0.4) * 0.32;
        kit.drawContain(ctx, 'icon_star_filled', sp.cx, sp.cy, sp.sz * sc, sp.sz * sc);
      }
    } else {
      kit.drawContain(ctx, 'icon_star_empty', sp.cx, sp.cy, sp.sz * 0.82, sp.sz * 0.82, 0, 0.55);
    }
  }

  // Mint Rank-Up Celebration Line centered inside panel_nook_miles_card's native mint strip well
  const stripW = cW * 0.86;
  const stripH = 40;
  const stripX = W * 0.5 - stripW * 0.5;
  const stripY = cY + cH * 0.630;

  const rankInfo = computePlayerRankInfo(st.totalScore, 'friends');
  const rankCopy = rankInfo.overtakenName
    ? `超越好友「${rankInfo.overtakenName}」· 升至第 ${rankInfo.rank} 名！`
    : `海风总分 ${fmtNum(st.totalScore)} · 稳居第 ${rankInfo.rank} 名！`;
  kit.drawContain(ctx, 'icon_trophy_shell', stripX + 26, stripY + stripH * 0.5, 24, 24);
  drawRoundedText(ctx, rankCopy, stripX + 46, stripY + stripH * 0.52, {
    weight: 800,
    size: 12.8,
    color: '#4f3828',
    align: 'left',
    maxWidth: stripW - 58,
  });

  // Bottom Row: 重玩 + 下一关
  const btnY = cY + cH * 0.82;
  const btnH = Math.max(46, cH * 0.11);
  const gap = 10;
  const repW = stripW * 0.31;
  const nextW = stripW - repW - gap;

  kit.draw(ctx, 'pill_secondary_cream', stripX, btnY, repW, btnH);
  drawRoundedText(ctx, '重玩', stripX + repW * 0.5, btnY + btnH * 0.51, {
    weight: 800,
    size: 16,
    color: '#5a3d29',
  });
  hits.push({ id: 'restart_level', x: stripX, y: btnY, w: repW, h: btnH });

  const nextX = stripX + repW + gap;
  kit.draw(ctx, 'cta_primary_teal_arched', nextX, btnY, nextW, btnH);
  const nextLabel = st.level.id < TOTAL_LEVELS ? `下一关 · 第 ${st.level.id + 1} 关` : '返回海岛百关';
  drawRoundedText(ctx, nextLabel, nextX + nextW * 0.5, btnY + btnH * 0.51, {
    weight: 900,
    size: 17,
    color: '#fffef8',
  });
  hits.push({ id: 'next_level', x: nextX, y: btnY, w: nextW, h: btnH });

  ctx.restore();
}

// ── U15: 吧台空位已满 (Board Full Rescue Modal) ──
function drawU15RescueModal(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  safe: SafeArea,
  kit: BrimSpriteKit,
  st: MetaRenderState,
  hits: HitRegion[],
): void {
  drawModalScrim(ctx, W, H, 0.38);

  const cW = Math.min(W * 0.90, 376);
  const cH = cW * (1127 / 1347);
  const cX = (W - cW) * 0.5;
  const cY = Math.max(safe.top + 110, (H - cH) * 0.52);

  kit.draw(ctx, 'panel_cloud_rescue_blank', cX, cY, cW, cH);

  // Tilted amber "提示" tag top-left
  ctx.save();
  ctx.translate(cX + cW * 0.19, cY + cH * 0.09);
  ctx.rotate(-0.14);
  roundRectPath(ctx, -40, -17, 80, 34, 17);
  ctx.fillStyle = '#ee9b26';
  ctx.shadowColor = 'rgba(130, 74, 16, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  drawRoundedText(ctx, '提示', 0, 1, { weight: 900, size: 17, color: '#fffef8' });
  ctx.restore();

  const title = st.snap.lossReason === 'out_of_deals' ? '发牌已全部用完' : '吧台空位已满';
  drawRoundedText(ctx, title, W * 0.5, cY + cH * 0.225, {
    weight: 900,
    size: Math.max(24, cW * 0.072),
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
  const boxH = cH * 0.26;
  ctx.save();
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 24);
  ctx.fillStyle = '#f3e5cb';
  ctx.fill();
  ctx.restore();

  drawRoundedText(ctx, '可以撤回上一步调整落点，', W * 0.5, boxY + boxH * 0.27, {
    weight: 800,
    size: 14,
    color: '#5a3d29',
  });
  drawRoundedText(ctx, '或用碎盘锤腾出空位', W * 0.5, boxY + boxH * 0.54, {
    weight: 800,
    size: 14,
    color: '#5a3d29',
  });
  drawRoundedText(ctx, '继续冲高分～', W * 0.5, boxY + boxH * 0.80, {
    weight: 800,
    size: 14,
    color: '#5a3d29',
  });

  // Twin Rescue CTAs: 撤回一步 (Teal) + 敲开空位 (Yellow Stripe + Hammer)
  const btnY = cY + cH * 0.655;
  const btnH = Math.max(46, cH * 0.155);
  const gap = 10;
  const btnW = (boxW - gap) * 0.5;

  kit.draw(ctx, 'cta_primary_teal_arched', boxX, btnY, btnW, btnH);
  kit.drawContain(ctx, 'icon_tool_undo', boxX + 24, btnY + btnH * 0.5, 24, 24);
  drawRoundedText(ctx, '撤回一步', boxX + btnW * 0.58, btnY + btnH * 0.51, {
    weight: 900,
    size: 15.5,
    color: '#fffef8',
  });
  hits.push({ id: 'rescue_undo', x: boxX, y: btnY, w: btnW, h: btnH });

  const rx = boxX + btnW + gap;
  // Cleanly mask minor off-cream patch on rescue panel beneath right CTA slot with exact #f9f0d8 ivory
  ctx.save();
  ctx.fillStyle = '#f9f0d8';
  ctx.fillRect(rx - 10, btnY - 12, btnW + 26, btnH + 22);
  roundRectPath(ctx, rx, btnY, btnW, btnH, btnH * 0.5);
  ctx.clip();
  kit.draw(ctx, 'btn_cta_yellow_stripe', rx - 4, btnY - 3, btnW + 8, btnH + 6);
  ctx.restore();
  kit.drawContain(ctx, 'icon_tool_hammer', rx + 24, btnY + btnH * 0.5, 28, 28);
  drawRoundedText(ctx, '敲开空位', rx + btnW * 0.58, btnY + btnH * 0.51, {
    weight: 900,
    size: 15.5,
    color: '#5a3d29',
  });
  hits.push({ id: 'rescue_smash', x: rx, y: btnY, w: btnW, h: btnH });

  // Underlined restart link
  const linkY = cY + cH * 0.88;
  drawRoundedText(ctx, '直接重开本关', W * 0.5, linkY, {
    weight: 800,
    size: 14,
    color: '#6b4d37',
  });
  ctx.save();
  ctx.strokeStyle = '#6b4d37';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 42, linkY + 10);
  ctx.lineTo(W * 0.5 + 42, linkY + 10);
  ctx.stroke();
  ctx.restore();
  hits.push({ id: 'restart_level', x: W * 0.5 - 64, y: linkY - 14, w: 128, h: 32 });
}
