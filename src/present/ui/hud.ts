// 《满杯海风》 (Brim & Breeze) Unified Canvas2D-over-WebGL UI & Gameplay HUD Orchestrator
// 100% reconstructed from 106 verified Google AI Studio Nano Banana 3 native RGBA sprites + real BrimBreezeRounded font.
// Strict shipping rules:
// - Top-left Row 0 in Gameplay: STRICTLY ONLY [⏸ Pause] + static [第 N 关] (ZERO dropdown, ZERO GM buttons!).
// - Top-right WeChat Mini-Game Capsule zone (x=68%..98%, y=0..11.5%) kept 100% free of interactive controls.
// - Full 15-screen parity: U01 Splash, U02 IAA Lobby, U03A FTUE, U04 Mode A+, U05 Mode B+, U06 Tool & VFX,
//   U07 100-Level Map, U08 Collection Book, U09 Daily Special, U10 Leaderboard, U11 Ambience Jukebox,
//   U13 NookPhone Pause/Settings, U14 Victory Stamp Card, U15 Rescue Modal!

import * as THREE from 'three';
import { SKU_BY_ID, type SkuId } from '../../core/skus';
import type { GameSnapshot, LevelDef, ToolId } from '../../core/types';
import { makeCanvas, type SafeArea } from '../../platform/index';
import type { WeatherId } from '../look/weather';
import {
  drawMetaScreen,
  type HitRegion,
  type MetaRenderState,
  type UiScreenId,
} from './metaScreens';
import {
  BrimSpriteKit,
  drawRoundedText,
  roundRectPath,
  SKU_NB3_SPRITE,
  type BrimSpriteId,
} from './spriteKit';
import { BrimVfxOverlay, type VfxEventKind } from './vfxOverlay';

export type { HitRegion, UiScreenId };

export interface TutorialOverlayState {
  active: boolean;
  text: string;
  subText?: string;
  fromPt: [number, number] | null;
  toPt: [number, number] | null;
  targetRect?: [number, number, number, number] | null;
  clock: number;
  canSkip: boolean;
}

export interface IdleHintState {
  fromPt: [number, number];
  toPt: [number, number];
  clock: number;
}

export interface HudRenderState {
  screen: UiScreenId;
  returnScreen: 'lobby' | 'gameplay';
  clock: number;
  splashProgress: number;
  level: LevelDef;
  snap: Readonly<GameSnapshot>;
  initialBoxes: number;
  goalDisplayOverride?: 'auto' | 'modeA' | 'modeB';
  canUndo: boolean;
  activeTool: ToolId | null;
  toolTargetRect: [number, number, number, number] | null;
  selectedTray: number;
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  hapticsOn: boolean;
  weather: WeatherId;
  autoWeather: boolean;
  trackIdx: number;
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
  levelPage: number;
  bookTab: 'skus' | 'mechanics';
  bookSelectedSku: SkuId;
  skuServedCounts: Record<SkuId, number>;
  leaderboardTab: 'friends' | 'global';
  tutorial: TutorialOverlayState | null;
  idleHint: IdleHintState | null;
  lowSpaceCellPt: [number, number] | null;
  goalPopTimers: Partial<Record<SkuId, number>>;
  winAnimT: number;
  lastEarnedStars: number;
  maxComboThisLevel: number;
  bannerToast: { text: string; alpha: number } | null;
}

const SKU_SHORT_CN: Record<SkuId, string> = {
  rose_martini: '红粉佳人',
  blue_mojito: '海盐莫吉托',
  berry_cake: '草莓奶油',
  caramel_pudding: '焦糖布丁',
  matcha_mousse: '抹茶千层',
  violet_fizz: '紫罗兰气泡',
  peach_bellini: '蜜桃特饮',
  choco_cupcake: '黑巧裱花',
};

export class SalonHud {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private readonly quad: THREE.Mesh;

  readonly kit: BrimSpriteKit;
  readonly vfx = new BrimVfxOverlay();

  private skuIcons: Record<SkuId, HTMLCanvasElement> | null = null;
  private goalChipCenters: Partial<Record<SkuId, [number, number]>> = {};
  private primaryGoalCenter: [number, number] = [206, 128];
  private width = 412;
  private height = 732;
  private dpr = 1;
  private safe: SafeArea = { top: 0, bottom: 0, left: 0, right: 0 };
  private hits: HitRegion[] = [];
  private dirty = true;

  constructor() {
    this.canvas = makeCanvas(512, 512);
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    const mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    this.kit = new BrimSpriteKit(() => {
      this.dirty = true;
    });
  }

  setSkuIcons(icons: Record<SkuId, HTMLCanvasElement>): void {
    this.skuIcons = icons;
    this.dirty = true;
  }

  markDirty(): void {
    this.dirty = true;
  }

  isReady(): boolean {
    return this.kit.isReady();
  }

  spawnVfx(kind: VfxEventKind, x: number, y: number, scoreText?: string): void {
    this.vfx.spawn(kind, x, y, this.width, scoreText);
    this.dirty = true;
  }

  stepVfx(dt: number): void {
    if (this.vfx.hasActive()) {
      this.vfx.update(dt);
      this.dirty = true;
    }
  }

  resize(w: number, h: number, dpr: number, safe: SafeArea): void {
    this.width = w;
    this.height = h;
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.safe = safe;
    const cw = Math.max(2, Math.round(w * this.dpr));
    const ch = Math.max(2, Math.round(h * this.dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.dirty = true;
  }

  hitTest(x: number, y: number): HitRegion | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const r = this.hits[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  getHits(): readonly HitRegion[] {
    return this.hits;
  }

  getGoalChipScreenPos(sku: SkuId): [number, number] | null {
    return this.goalChipCenters[sku] ?? this.primaryGoalCenter;
  }

  renderIfNeeded(state: HudRenderState): void {
    const hasGoalPop = Object.values(state.goalPopTimers).some((v) => (v ?? 0) > 0);
    const hasWinAnim = state.screen === 'victory' && state.winAnimT < 1.8;
    const isAnimatedScreen =
      state.screen === 'splash' ||
      state.screen === 'lobby' ||
      !!state.tutorial?.active ||
      !!state.idleHint ||
      !!state.lowSpaceCellPt ||
      !!state.activeTool ||
      !!state.bannerToast ||
      this.vfx.hasActive() ||
      hasGoalPop ||
      hasWinAnim;

    if (!this.dirty && !isAnimatedScreen) return;
    this.dirty = false;
    this.draw(state);
    this.tex.needsUpdate = true;
  }

  private draw(st: HudRenderState): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    this.hits = [];
    this.goalChipCenters = {};

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Standalone full-screen meta views over live 3D Beach Lobby/Splash scene
    if (
      st.screen === 'splash' ||
      st.screen === 'lobby' ||
      st.screen === 'levels' ||
      st.screen === 'book' ||
      st.screen === 'daily' ||
      st.screen === 'leaderboard' ||
      st.screen === 'jukebox'
    ) {
      drawMetaScreen(ctx, W, H, this.safe, this.kit, this.toMetaState(st), this.hits);
      ctx.restore();
      return;
    }

    // 2. Gameplay HUD (always drawn in gameplay, and kept cleanly behind U13/U14/U15 overlays!)
    const isModalOverGameplay = st.screen === 'pause' || st.screen === 'victory' || st.screen === 'rescue';
    const gameplayHits: HitRegion[] = isModalOverGameplay ? [] : this.hits;
    this.drawGameplayHud(ctx, W, H, st, gameplayHits, isModalOverGameplay);

    // 3. 2D Floating ACNH VFX Stickers & Particles (only in active gameplay)
    if (!isModalOverGameplay && this.vfx.hasActive()) {
      this.vfx.draw(ctx, this.kit);
    }

    // 4. Optional Modal Over Gameplay (U13 Pause, U14 Victory, U15 Rescue)
    if (isModalOverGameplay) {
      drawMetaScreen(ctx, W, H, this.safe, this.kit, this.toMetaState(st), this.hits);
    }

    // Friendly banner toast inside gameplay too
    if (!isModalOverGameplay && st.bannerToast && st.bannerToast.alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, st.bannerToast.alpha);
      const tw = Math.min(W * 0.80, 290);
      const th = 40;
      const tx = (W - tw) * 0.5;
      const ty = Math.max(this.safe.top + 88, H * 0.24);
      this.kit.drawNineSlice(ctx, 'strip_tasting_mint', tx, ty, tw, th, 0.14, 0.24);
      drawRoundedText(ctx, st.bannerToast.text, W * 0.5, ty + th * 0.51, {
        weight: 800,
        size: 13.5,
        color: '#4f3828',
        maxWidth: tw - 24,
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private toMetaState(st: HudRenderState): MetaRenderState {
    return {
      screen: st.screen,
      returnScreen: st.returnScreen,
      clock: st.clock,
      splashProgress: st.splashProgress,
      level: st.level,
      snap: st.snap,
      allLevels: st.allLevels,
      completedIds: st.completedIds,
      levelStars: st.levelStars,
      totalStars: st.totalStars,
      totalScore: st.totalScore,
      lastLevelScore: st.lastLevelScore,
      streak: st.streak,
      dailyCheckedDays: st.dailyCheckedDays,
      dailyPlayedToday: st.dailyPlayedToday,
      supplyClaimedToday: st.supplyClaimedToday,
      levelPage: st.levelPage,
      bookTab: st.bookTab,
      bookSelectedSku: st.bookSelectedSku,
      skuServedCounts: st.skuServedCounts,
      leaderboardTab: st.leaderboardTab,
      weather: st.weather,
      autoWeather: st.autoWeather,
      bgmVolume: st.bgmVolume,
      sfxVolume: st.sfxVolume,
      muted: st.muted,
      hapticsOn: st.hapticsOn,
      trackIdx: st.trackIdx,
      winAnimT: st.winAnimT,
      lastEarnedStars: st.lastEarnedStars,
      maxComboThisLevel: st.maxComboThisLevel,
      canUndo: st.canUndo,
      bannerToast: st.bannerToast,
      skuIcons: this.skuIcons,
    };
  }

  private drawGameplayHud(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    st: HudRenderState,
    hits: HitRegion[],
    hideInteractiveChrome: boolean,
  ): void {
    const padX = Math.max(12, W * 0.032);

    // ── 1. Deep Terracotta-and-Cream Scalloped Beach Awning (absorbs Notch & WeChat Capsule!) ──
    const awningH = Math.max(this.safe.top + 80, Math.min(126, H * 0.145));
    this.kit.drawAwning(ctx, W, awningH);

    // ── 2. Top-Left Row 0: STRICTLY ONLY [⏸ Pause] + static [第 N 关] (NO dropdown, NO right icons!) ──
    if (!hideInteractiveChrome) {
      const row0Y = Math.max(this.safe.top + 26, awningH * 0.44);
      const pauseH = Math.max(34, Math.min(40, W * 0.094));
      const pauseW = pauseH * (162 / 127);
      this.kit.draw(ctx, 'btn_pause_pebble', padX, row0Y, pauseW, pauseH);
      hits.push({ id: 'open_pause', x: padX - 4, y: row0Y - 4, w: pauseW + 8, h: pauseH + 8 });

      const badgeX = padX + pauseW + 8;
      const badgeW = Math.max(92, pauseH * (403 / 125) * 0.92);
      this.kit.drawThreeSlice(ctx, 'badge_level_plaque', badgeX, row0Y, badgeW, pauseH, 0.30);
      const lvLabel = st.level.id === 999 ? '每日特调' : `第 ${st.level.id} 关`;
      drawRoundedText(ctx, lvLabel, badgeX + badgeW * 0.46, row0Y + pauseH * 0.52, {
        weight: 900,
        size: Math.max(14.5, pauseH * 0.44),
        color: '#5a3d29',
      });
    }

    // ── 3. Row 1 Goal Zone (U03A FTUE vs U04 Mode A+ vs U05 Mode B+) ──
    const goalTop = awningH - 2;
    const totalGoalNeed = Math.max(1, st.level.quotas.reduce((s, q) => s + q.need, 0));
    const totalGoalDone = Math.min(
      totalGoalNeed,
      st.level.quotas.reduce((s, q) => s + Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0), 0),
    );
    const hasCoolers = st.initialBoxes > 0;
    const isFtue = !!st.tutorial?.active;
    const useModeB =
      !isFtue &&
      (st.goalDisplayOverride === 'modeB' ||
        (st.goalDisplayOverride !== 'modeA' &&
          (st.level.archetype === 'order' || (!hasCoolers && st.level.quotas.length >= 2 && st.level.id > 1))));

    if (!hideInteractiveChrome) {
      if (isFtue) {
        this.drawFtueGoalAndGuide(ctx, W, H, goalTop, padX, totalGoalDone, totalGoalNeed, st, hits);
      } else if (useModeB) {
        this.drawModeBOrders(ctx, W, goalTop, padX, totalGoalDone, totalGoalNeed, st);
      } else if (hasCoolers) {
        this.drawModeADualCards(ctx, W, goalTop, padX, totalGoalDone, totalGoalNeed, st);
      } else {
        this.drawModeASingleCard(ctx, W, goalTop, totalGoalDone, totalGoalNeed);
      }
    }

    // ── 4. Active Tool Board Targeting Ring (U06) ──
    if (!hideInteractiveChrome && st.activeTool && st.toolTargetRect) {
      const [rx, ry, rw, rh] = st.toolTargetRect;
      const pad = 10 + Math.sin(st.clock * 7.0) * 2.5;
      this.kit.draw(ctx, 'tool_target_dashed_box', rx - pad, ry - pad, rw + pad * 2, rh + pad * 2);
    }

    // ── 5. Subtle Idle Hint Arc (when player pauses >9s without FTUE) ──
    if (!hideInteractiveChrome && !isFtue && st.idleHint && !st.activeTool) {
      this.drawDragArcGuide(ctx, st.idleHint.fromPt, st.idleHint.toPt, st.idleHint.clock, 0.72);
    }

    // ── 6. Subtle Low-Space Pulse Ring on last empty cell ──
    if (!hideInteractiveChrome && st.lowSpaceCellPt && !st.activeTool && !isFtue) {
      const [lx, ly] = st.lowSpaceCellPt;
      const pulse = 0.5 + 0.5 * Math.sin(st.clock * 5.2);
      ctx.save();
      ctx.strokeStyle = `rgba(242, 118, 98, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([7, 5]);
      roundRectPath(ctx, lx - 38, ly - 26, 76, 52, 14);
      ctx.stroke();
      ctx.restore();
    }

    // ── 7. Bottom 4-Tool ACNH Pebble Dock (+ optional U06 Active Tool Hint Cloud) ──
    const dockPadX = Math.max(10, W * 0.028);
    const dockGap = Math.max(7, W * 0.018);
    const dockW = Math.min(W - dockPadX * 2, 420);
    const dockX = (W - dockW) * 0.5;
    const btnW = (dockW - dockGap * 3) / 4;
    const btnH = Math.max(66, Math.min(82, btnW * (254 / 334) * 1.05));
    const dockY = H - this.safe.bottom - btnH - Math.max(12, H * 0.018);

    // U06 Active Tool Hint Cloud cleanly positioned above the 4 bottom pebbles
    if (!hideInteractiveChrome && (st.activeTool === 'smash' || st.activeTool === 'clearCol')) {
      const hintW = Math.min(W * 0.88, 358);
      const hintH = Math.max(54, hintW * (261 / 1165));
      const hintX = (W - hintW) * 0.5;
      const hintY = dockY - hintH - 12;
      this.kit.draw(ctx, 'tool_hint_cloud_blank', hintX, hintY, hintW, hintH);

      const isHammer = st.activeTool === 'smash';
      // Center tool name directly inside the sprite's built-in tilted coral pill tab
      ctx.save();
      ctx.translate(hintX + hintW * 0.155, hintY + hintH * 0.19);
      ctx.rotate(-0.08);
      drawRoundedText(ctx, isHammer ? '碎盘锤' : '清整列', 0, 0.5, {
        weight: 900,
        size: 12.5,
        color: '#fffef8',
      });
      ctx.restore();

      const copy = isHammer ? '点选要敲开的冰桶或托盘 · 再点取消' : '点选要清空的整列 · 再点取消';
      drawRoundedText(ctx, copy, W * 0.5, hintY + hintH * 0.61, {
        weight: 800,
        size: Math.max(12.5, Math.min(14.5, hintW * 0.040)),
        color: '#5a3d29',
        maxWidth: hintW - 32,
      });
    }

    const tools: Array<{
      id: string;
      icon: BrimSpriteId;
      label: string;
      count: number | null;
      enabled: boolean;
      active: boolean;
    }> = [
      {
        id: 'undo',
        icon: 'icon_tool_undo',
        label: '撤回',
        count: null,
        enabled: st.canUndo,
        active: false,
      },
      {
        id: 'tool_smash',
        icon: 'icon_tool_hammer',
        label: '碎盘锤',
        count: st.snap.tools.smash,
        enabled: st.snap.tools.smash > 0 || st.activeTool === 'smash',
        active: st.activeTool === 'smash',
      },
      {
        id: 'tool_reroll',
        icon: 'icon_tool_reroll',
        label: '换一批',
        count: st.snap.tools.reroll,
        enabled: st.snap.tools.reroll > 0,
        active: false,
      },
      {
        id: 'tool_clearCol',
        icon: 'icon_tool_wand',
        label: '清整列',
        count: st.snap.tools.clearCol,
        enabled: st.snap.tools.clearCol > 0 || st.activeTool === 'clearCol',
        active: st.activeTool === 'clearCol',
      },
    ];

    for (let i = 0; i < tools.length; i++) {
      const t = tools[i];
      const bx = dockX + i * (btnW + dockGap);
      const lift = t.active ? -7 : 0;
      const by = dockY + lift;

      ctx.save();
      if (!t.enabled && !t.active) ctx.globalAlpha = 0.62;
      this.kit.draw(ctx, 'tool_pebble_wave_blank', bx, by, btnW, btnH);
      if (t.active) {
        const ringPad = 6;
        this.kit.draw(ctx, 'tool_active_coral_ring', bx - ringPad, by - ringPad, btnW + ringPad * 2, btnH + ringPad * 2);
      }

      const icSize = Math.min(btnW * 0.48, btnH * 0.50);
      this.kit.drawContain(ctx, t.icon, bx + btnW * 0.5, by + btnH * 0.36, icSize, icSize);
      drawRoundedText(ctx, t.label, bx + btnW * 0.5, by + btnH * 0.75, {
        weight: 900,
        size: Math.max(12, Math.min(14, btnW * 0.165)),
        color: '#5a3d29',
      });
      ctx.restore();

      // Count badge top-right
      if (t.count !== null) {
        const dotX = bx + btnW - 10;
        const dotY = by + 10;
        if (t.count > 0) {
          ctx.save();
          ctx.fillStyle = '#f26956';
          ctx.shadowColor = 'rgba(130, 42, 30, 0.26)';
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 1.5;
          ctx.beginPath();
          ctx.arc(dotX, dotY, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = '#fff9ea';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
          drawRoundedText(ctx, String(t.count), dotX, dotY + 0.5, {
            weight: 900,
            size: 12,
            color: '#fffef8',
          });
        } else {
          ctx.save();
          ctx.fillStyle = '#f3be36';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff9ea';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
          drawRoundedText(ctx, '+', dotX, dotY + 0.5, { weight: 900, size: 14, color: '#fffef8' });
        }
      }

      hits.push({ id: t.id, x: bx, y: by - 4, w: btnW, h: btnH + 8 });
    }
  }

  // ── Mode A+ Dual Goal Cards (U04: 吧台出杯 + 开冰箱) ──
  private drawModeADualCards(
    ctx: CanvasRenderingContext2D,
    W: number,
    topY: number,
    padX: number,
    done: number,
    need: number,
    st: HudRenderState,
  ): void {
    const gap = 8;
    const maxRowW = Math.min(W - padX * 2, 412);
    const startX = (W - maxRowW) * 0.5;
    const cardW = (maxRowW - gap) * 0.5;
    const cardH = Math.max(68, Math.min(82, cardW * (255 / 656) * 1.08));

    // Left card: 吧台出杯 (Mint Wave)
    const lx = startX;
    this.kit.draw(ctx, 'goal_card_wave_mint', lx, topY, cardW, cardH);
    this.kit.drawContain(ctx, 'icon_goal_cocktail', lx + 24, topY + 14, 42, 44);
    drawRoundedText(ctx, '吧台出杯', lx + cardW * 0.56, topY + cardH * 0.25, {
      weight: 800,
      size: Math.max(12.5, cardW * 0.072),
      color: '#5a3d29',
    });
    drawRoundedText(ctx, `${done} / ${need}`, lx + cardW * 0.56, topY + cardH * 0.51, {
      weight: 900,
      size: Math.max(16, cardW * 0.095),
      color: '#5a3d29',
    });

    // Mini star progress bar inside left card
    const barX = lx + cardW * 0.14;
    const barW = cardW * 0.72;
    const barY = topY + cardH * 0.69;
    const barH = 12;
    const frac = Math.min(1, done / Math.max(1, need));
    ctx.save();
    roundRectPath(ctx, barX, barY, barW, barH, 6);
    ctx.fillStyle = '#ead7b4';
    ctx.fill();
    if (frac > 0.02) {
      ctx.save();
      roundRectPath(ctx, barX, barY, Math.max(10, barW * frac), barH, 6);
      ctx.clip();
      this.kit.drawThreeSlice(ctx, 'bar_loading_fill_stripe', barX, barY, barW, barH, 0.2);
      ctx.restore();
    }
    ctx.restore();
    for (const sFrac of [0.38, 0.68, 0.96]) {
      const sx = barX + barW * sFrac;
      this.kit.drawContain(
        ctx,
        frac >= sFrac - 0.01 ? 'icon_star_filled' : 'icon_star_empty',
        sx,
        barY + barH * 0.5,
        15,
        15,
      );
    }

    this.primaryGoalCenter = [lx + cardW * 0.5, topY + cardH * 0.5];
    for (const q of st.level.quotas) {
      this.goalChipCenters[q.sku] = this.primaryGoalCenter;
    }

    // Right card: 开冰箱 (Yellow Wave)
    const rx = startX + cardW + gap;
    const totalCoolers = Math.max(1, st.initialBoxes);
    const openedCoolers = Math.max(0, totalCoolers - st.snap.boxesLeft);
    this.kit.draw(ctx, 'goal_card_wave_yellow', rx, topY, cardW, cardH);
    this.kit.drawContain(ctx, 'icon_goal_cooler', rx + 26, topY + 12, 42, 34);
    drawRoundedText(ctx, '开冰箱', rx + cardW * 0.56, topY + cardH * 0.25, {
      weight: 800,
      size: Math.max(12.5, cardW * 0.072),
      color: '#5a3d29',
    });
    drawRoundedText(ctx, `${openedCoolers} / ${totalCoolers}`, rx + cardW * 0.56, topY + cardH * 0.51, {
      weight: 900,
      size: Math.max(16, cardW * 0.095),
      color: '#5a3d29',
    });

    // Live cooler check dots (up to 5 crisp circles)
    const showDots = Math.min(5, totalCoolers);
    const dotSz = 16;
    const dotGap = 6;
    const dotsW = showDots * dotSz + (showDots - 1) * dotGap;
    const dotStartX = rx + (cardW - dotsW) * 0.5 + dotSz * 0.5;
    const dotY = topY + cardH * 0.76;
    for (let i = 0; i < showDots; i++) {
      const dx = dotStartX + i * (dotSz + dotGap);
      if (i < openedCoolers) {
        this.kit.drawContain(ctx, 'icon_check_green', dx, dotY, dotSz + 2, dotSz + 2);
      } else {
        ctx.save();
        ctx.fillStyle = '#e5d4b7';
        ctx.beginPath();
        ctx.arc(dx, dotY, dotSz * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // ── Mode A+ Single Centered Goal Cloud (when level has 0 coolers and not Mode B) ──
  private drawModeASingleCard(
    ctx: CanvasRenderingContext2D,
    W: number,
    topY: number,
    done: number,
    need: number,
  ): void {
    const cW = Math.min(W * 0.74, 286);
    const cH = Math.max(70, cW * (337 / 1033));
    const cX = (W - cW) * 0.5;
    this.kit.draw(ctx, 'ftue_goal_single_cloud', cX, topY, cW, cH);
    this.kit.drawContain(ctx, 'icon_goal_cocktail', cX + 22, topY + cH * 0.46, 44, 48);
    drawRoundedText(ctx, `吧台出杯  ${done} / ${need}`, cX + cW * 0.54, topY + cH * 0.36, {
      weight: 900,
      size: 17,
      color: '#5a3d29',
    });
    const barX = cX + cW * 0.16;
    const barW = cW * 0.72;
    const barY = topY + cH * 0.62;
    const frac = Math.min(1, done / Math.max(1, need));
    ctx.save();
    roundRectPath(ctx, barX, barY, barW, 13, 6.5);
    ctx.fillStyle = '#e9d8b8';
    ctx.fill();
    if (frac > 0.02) {
      ctx.save();
      roundRectPath(ctx, barX, barY, Math.max(12, barW * frac), 13, 6.5);
      ctx.clip();
      this.kit.drawThreeSlice(ctx, 'bar_loading_fill_stripe', barX, barY, barW, 13, 0.22);
      ctx.restore();
    }
    ctx.restore();
    this.primaryGoalCenter = [W * 0.5, topY + cH * 0.5];
  }

  // ── Mode B+ Guest Dual Orders (U05: 吧台点单 X/Y + Twin Tilted SKU Order Cards) ──
  private drawModeBOrders(
    ctx: CanvasRenderingContext2D,
    W: number,
    topY: number,
    padX: number,
    doneAll: number,
    needAll: number,
    st: HudRenderState,
  ): void {
    // Dual cards composite container (already includes the top golden bridge pill!)
    const rowW = Math.min(W - padX * 2, 396);
    const rowH = Math.max(96, rowW * (356 / 1357));
    const rowX = (W - rowW) * 0.5;
    const rowY = topY - 4;
    this.kit.draw(ctx, 'order_dual_cards_blank', rowX, rowY, rowW, rowH);

    // Center "吧台点单 X / Y" right inside the sprite's built-in golden header pill!
    drawRoundedText(ctx, `吧台点单 ${doneAll} / ${needAll}`, W * 0.5, rowY + rowH * 0.145, {
      weight: 900,
      size: 12.5,
      color: '#5a3d29',
    });

    // Pick top 2 active orders (incomplete first!)
    const sorted = [...st.level.quotas].sort((a, b) => {
      const aDone = (st.snap.quotaDone[a.sku] ?? 0) >= a.need ? 1 : 0;
      const bDone = (st.snap.quotaDone[b.sku] ?? 0) >= b.need ? 1 : 0;
      return aDone - bDone;
    });
    const pair = sorted.slice(0, 2);

    const cardCenters = [
      { cx: rowX + rowW * 0.24, iconX: rowX + rowW * 0.125, textX: rowX + rowW * 0.315 },
      { cx: rowX + rowW * 0.76, iconX: rowX + rowW * 0.625, textX: rowX + rowW * 0.815 },
    ];
    this.primaryGoalCenter = [W * 0.5, rowY + rowH * 0.5];

    for (let i = 0; i < pair.length; i++) {
      const q = pair[i];
      const slot = cardCenters[i];
      const qDone = Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0);
      const popT = st.goalPopTimers[q.sku] ?? 0;
      const popSc = popT > 0 ? 1 + Math.sin(popT * Math.PI) * 0.22 : 1;
      this.goalChipCenters[q.sku] = [slot.iconX, rowY + rowH * 0.48];

      // SKU Portrait (NB3 painted or live 3D fallback)
      const nb3Id = SKU_NB3_SPRITE[q.sku];
      const icSz = rowH * 0.62 * popSc;
      if (nb3Id && this.kit.get(nb3Id)) {
        this.kit.drawContain(ctx, nb3Id, slot.iconX, rowY + rowH * 0.56, icSz, icSz);
      } else if (this.skuIcons?.[q.sku]) {
        ctx.drawImage(this.skuIcons[q.sku], slot.iconX - icSz * 0.5, rowY + rowH * 0.56 - icSz * 0.5, icSz, icSz);
      }

      const name = SKU_SHORT_CN[q.sku] ?? SKU_BY_ID[q.sku].shortName;
      drawRoundedText(ctx, name, slot.textX, rowY + rowH * 0.37, {
        weight: 800,
        size: Math.max(12.5, rowW * 0.036),
        color: '#5a3d29',
        maxWidth: rowW * 0.24,
      });
      drawRoundedText(ctx, `${qDone} / ${q.need}`, slot.textX, rowY + rowH * 0.62, {
        weight: 900,
        size: Math.max(15.5, rowW * 0.044),
        color: qDone >= q.need ? '#279e88' : '#5a3d29',
      });

      // Tiny progress dots below ratio
      const showDots = Math.min(5, q.need);
      const dotGap = 11;
      const dStart = slot.textX - ((showDots - 1) * dotGap) * 0.5;
      const dy = rowY + rowH * 0.83;
      for (let d = 0; d < showDots; d++) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(dStart + d * dotGap, dy, 4.0, 0, Math.PI * 2);
        if (d < qDone) {
          ctx.fillStyle = '#5a3d29';
          ctx.fill();
        } else {
          ctx.strokeStyle = '#785a42';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // ── U03A: Lv.1 FTUE Goal Cloud + Guide Bubble + Glowing Target Slot + Dashed Drag Arc & Glove ──
  private drawFtueGoalAndGuide(
    ctx: CanvasRenderingContext2D,
    W: number,
    _H: number,
    topY: number,
    padX: number,
    done: number,
    need: number,
    st: HudRenderState,
    hits: HitRegion[],
  ): void {
    const tut = st.tutorial!;
    // 1. Single Centered Goal Cloud
    this.drawModeASingleCard(ctx, W, topY - 6, done, need);

    // 2. Guide Cloud Banner + Skip Pill directly below Goal Cloud
    const guideY = topY + 66;
    const skipW = 54;
    const skipH = 30;
    const guideW = Math.min(W - padX * 2 - skipW - 8, 296);
    const totalRowW = guideW + 8 + skipW;
    const gx = (W - totalRowW) * 0.5;
    const guideH = Math.max(64, guideW * (336 / 1193));

    this.kit.draw(ctx, 'ftue_guide_cloud_blank', gx, guideY, guideW, guideH);

    // Center "吧台指南" directly inside the sprite's built-in tilted teal tab!
    ctx.save();
    ctx.translate(gx + guideW * 0.145, guideY + guideH * 0.21);
    ctx.rotate(-0.10);
    drawRoundedText(ctx, '吧台指南', 0, 0.5, { weight: 900, size: 12.5, color: '#fffef8' });
    ctx.restore();

    drawRoundedText(ctx, tut.text, gx + guideW * 0.54, guideY + guideH * 0.45, {
      weight: 800,
      size: 13,
      color: '#5a3d29',
      maxWidth: guideW - 28,
    });
    if (tut.subText) {
      drawRoundedText(ctx, tut.subText, gx + guideW * 0.54, guideY + guideH * 0.74, {
        weight: 700,
        size: 12,
        color: '#6e503a',
        maxWidth: guideW - 28,
      });
    }

    // Skip pill right beside guide cloud
    if (tut.canSkip) {
      const sx = gx + guideW + 8;
      const sy = guideY + (guideH - skipH) * 0.5;
      this.kit.draw(ctx, 'pill_secondary_cream', sx, sy, skipW, skipH);
      drawRoundedText(ctx, '跳过', sx + skipW * 0.5, sy + skipH * 0.52, {
        weight: 800,
        size: 13,
        color: '#5a3d29',
      });
      hits.push({ id: 'skip_tutorial', x: sx - 4, y: sy - 4, w: skipW + 8, h: skipH + 8 });
    }

    // 3. Glowing Target Slot Frame on Board
    if (tut.targetRect) {
      const [rx, ry, rw, rh] = tut.targetRect;
      const pulse = 1 + Math.sin(tut.clock * 5.2) * 0.035;
      const pad = 8;
      const fw = (rw + pad * 2) * pulse;
      const fh = (rh + pad * 2) * pulse;
      this.kit.draw(ctx, 'ftue_slot_glow_frame', rx + rw * 0.5 - fw * 0.5, ry + rh * 0.5 - fh * 0.5, fw, fh);
    }

    // 4. Curved Dashed Drag Arc + Animated Pointing Glove
    if (tut.fromPt && tut.toPt) {
      this.drawDragArcGuide(ctx, tut.fromPt, tut.toPt, tut.clock, 1.0);
    }
  }

  private drawDragArcGuide(
    ctx: CanvasRenderingContext2D,
    fromPt: [number, number],
    toPt: [number, number],
    clock: number,
    alpha: number,
  ): void {
    const [x0, y0] = fromPt;
    const [x1, y1] = toPt;
    const cpx = (x0 + x1) * 0.5 - (x1 - x0) * 0.25;
    const cpy = Math.min(y0, y1) - Math.max(36, Math.hypot(x1 - x0, y1 - y0) * 0.22);

    ctx.save();
    ctx.globalAlpha = alpha;
    // Soft white halo dashed arc
    ctx.strokeStyle = '#fffef8';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([12, 11]);
    ctx.lineDashOffset = -clock * 46;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cpx, cpy, x1, y1);
    ctx.stroke();

    // Inner island-teal dashed arc
    ctx.strokeStyle = '#2ebca7';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead at target end
    const dx = x1 - cpx;
    const dy = y1 - cpy;
    const ang = Math.atan2(dy, dx);
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.fillStyle = '#2ebca7';
    ctx.strokeStyle = '#fffef8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Animated pointing white glove sliding along the curve (using NB3 sprite!)
    const u = (clock * 0.72) % 1.15;
    const t = Math.min(1, u < 0.85 ? u / 0.85 : 1);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const inv = 1 - e;
    const gx = inv * inv * x0 + 2 * inv * e * cpx + e * e * x1;
    const gy = inv * inv * y0 + 2 * inv * e * cpy + e * e * y1;
    const bob = Math.sin(clock * 8.0) * 2.5;
    this.kit.drawContain(ctx, 'ftue_pointer_glove', gx + 14, gy + 16 + bob, 44, 48, 0, alpha);
  }
}
