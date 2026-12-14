// 《满杯海风》 (Brim & Breeze) Unified Canvas2D-over-WebGL UI & Gameplay HUD Orchestrator
// 100% reconstructed from 106 verified Google AI Studio Nano Banana 3 native RGBA sprites + real BrimBreezeRounded font.
// Strict shipping rules:
// - Top-left Row 0 in Gameplay: STRICTLY ONLY [⏸ Pause] + static [第 N 关] (ZERO dropdown, ZERO GM buttons!).
// - Top-right WeChat Mini-Game Capsule zone (x=68%..98%, y=0..11.5%) kept 100% free of interactive controls.
// - Full 15-screen parity: U01 Splash, U02 IAA Lobby, U03A FTUE, U04 Mode A+, U05 Mode B+, U06 Tool & VFX,
//   U07 100-Level Map, U08 Collection Book, U09 Daily Special, U10 Leaderboard, U11 Ambience Jukebox,
//   U13 NookPhone Pause/Settings, U14 Victory Stamp Card, U15 Rescue Modal!

import type { RoundRewards } from '../../core/roundRewards';
import type { JukeboxTab, MusicState } from '../../core/collection';
import { drawAdModal, drawVideoBadge, type AdSession } from './adModal';
import * as THREE from 'three';
import { starChest } from '../../core/lobbyRewards';
import { getStarTargets } from '../../core/levels';
import { GUESTS, STAMPS_PER_GIFT } from '../../core/regulars';
import { SKU_BY_ID, type SkuId } from '../../core/skus';
import type { GameSnapshot, LevelDef, ToolId } from '../../core/types';
import { makeCanvas, type SafeArea } from '../../platform/index';
import type { TableThemeId } from '../look/materials';
import type { VistaThemeId } from '../look/seasideVista';
import type { WeatherId } from '../look/weather';
import {
  drawMetaScreen,
  drawVictoryStars,
  type BookTab,
  type HitRegion,
  type MetaRenderState,
  type UiScreenId,
} from './metaScreens';
import {
  BrimSpriteKit,
  drawRoundedText,
  roundRectPath,
  type BrimSpriteId,
} from './spriteKit';
import { drawRichText } from './richText';
import { BrimVfxOverlay, type SpawnVfxOptions, type VfxEventKind } from './vfxOverlay';
import { easeOutBack, easeOutCubic, jellyWave, SpringScalar, UiMotionController } from './uiMotion';
import { LevelIntroController, type IntroGoalItem } from './levelIntro';
import { TideTransition } from './tideTransition';
import { NarratorOverlayController } from './narratorOverlay';
import { drawDish, drawOrderStrip } from './orderStrip';

export type { HitRegion, UiScreenId };
export type GoalTipKind = 'pack' | 'cooler' | 'moves' | 'stars' | `sku:${SkuId}`;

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
  progress: MetaRenderState['progress'];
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
  vistaTheme: VistaThemeId;
  tableTheme: TableThemeId;
  jukeboxTab: JukeboxTab;
  musicState: MusicState;
  unlockedItem: string | null;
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
  starChestTier: number;
  levelPage: number;
  bookTab: BookTab;
  bookSelectedSku: SkuId;
  guestBook: MetaRenderState['guestBook'];
  bookGuest: MetaRenderState['bookGuest'];
  guestArt?: MetaRenderState['guestArt'];
  stampedVisit: boolean;
  skuServedCounts: Record<SkuId, number>;
  ad: AdSession | null;
  rewards: RoundRewards;
  scoreAdded: number;
  dailyBonus: number;
  pendingToolSets: number;
  tutorial: TutorialOverlayState | null;
  idleHint: IdleHintState | null;
  lowSpaceCellPt: [number, number] | null;
  winAnimT: number;
  lastEarnedStars: number;
  maxComboThisLevel: number;
  bannerToast: { text: string; alpha: number } | null;
  boardFullPulse?: number; // 0..1 gentle pre-rescue full-board highlight pulse
}

export class SalonHud {
  readonly tide = new TideTransition();
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private readonly quadMat: THREE.MeshBasicMaterial;
  private readonly quad: THREE.Mesh;

  readonly kit: BrimSpriteKit;
  readonly vfx = new BrimVfxOverlay();
  readonly motion = new UiMotionController();
  readonly intro = new LevelIntroController();
  readonly narrator = new NarratorOverlayController();

  /** Optional audio hook fired right when a 2D flying goal badge lands on the Top Goal Island! */
  onGoalArcArrive?: (kind: 'pack' | 'cooler', sku?: SkuId) => void;

  // Smooth continuous fade envelopes to eliminate ALL 1-frame hard cuts across gameplay HUD overlays!
  private toolHintAlpha = 0;
  private lastActiveTool: ToolId | null = null;
  private lastToolTargetRect: [number, number, number, number] | null = null;
  private ftueArcAlpha = 0;
  private idleHintAlpha = 0;
  private lastIdleHint: IdleHintState | null = null;
  private lowSpaceAlpha = 0;
  private lastLowSpacePt: [number, number] | null = null;

  private skuIcons: Record<SkuId, HTMLCanvasElement> | null = null;
  private goalChipCenters: Partial<Record<SkuId, [number, number]>> = {};
  private primaryGoalCenter: [number, number] = [206, 92];
  private coolerGoalCenter: [number, number] | null = null;
  private moveLimitCenter: [number, number] | null = null;
  private goalHudBottomY = 122;
  private goalTip: {
    kind: GoalTipKind;
    anchorX: number;
    anchorY: number;
    enterT: number;
    exitT: number;
    exiting: boolean;
    ageSec: number;
  } | null = null;
  private lastStarTrackGeom: { x: number; y: number; w: number } | null = null;
  private width = 412;
  private height = 732;
  private uiScale = 1;
  private uiW = 412;
  private uiH = 732;
  private dpr = 1;
  private safe: SafeArea = { top: 0, bottom: 0, left: 0, right: 0 };
  private uiSafe: SafeArea = { top: 0, bottom: 0, left: 0, right: 0 };
  private hits: HitRegion[] = [];
  private dirty = true;
  private lastBreezeTick = 0;
  private readonly autoAmbience = new SpringScalar(1);
  private lastWeather?: WeatherId;

  constructor() {
    this.canvas = makeCanvas(512, 512);
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = this.createCanvasTexture();

    this.quadMat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quadMat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    this.kit = new BrimSpriteKit(() => {
      this.dirty = true;
    });

    this.vfx.onArcArrive = (kind, sku, toX, toY) => {
      const arriveKind = kind === 'cooler' ? 'cooler' : 'pack';
      this.motion.onGoalPillArrive(arriveKind, sku, toX, toY);
      this.onGoalArcArrive?.(arriveKind, sku);
      this.dirty = true;
    };
  }

  private createCanvasTexture(): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(this.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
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

  /** Returns smooth 0..1 FTUE tutorial spotlight envelope for gentle background optical soft-focus. */
  getFtueAlpha(): number {
    return this.ftueArcAlpha;
  }

  toUiX(cssX: number): number {
    return cssX / this.uiScale;
  }

  toUiY(cssY: number): number {
    return cssY / this.uiScale;
  }

  private toUiPt(pt: [number, number]): [number, number] {
    return [pt[0] / this.uiScale, pt[1] / this.uiScale];
  }

  private toUiRect(rc: [number, number, number, number]): [number, number, number, number] {
    const inv = 1 / this.uiScale;
    return [rc[0] * inv, rc[1] * inv, rc[2] * inv, rc[3] * inv];
  }

  spawnVfx(
    kind: VfxEventKind,
    x: number,
    y: number,
    scoreText?: string,
    targetPt?: [number, number] | null,
    opts?: SpawnVfxOptions,
  ): void {
    const uiTarget = targetPt ? this.toUiPt(targetPt) : targetPt;
    const cheer = kind === 'combo2' || kind === 'combo3' || kind === 'perfect_clear' || kind === 'level_clear';
    const [cx, cy] = cheer ? this.cheerAnchor(y) : this.toUiPt([x, y]);
    this.vfx.spawn(kind, cx, cy, this.uiW, scoreText, uiTarget, opts);
    this.dirty = true;
  }

  private cheerAnchor(cssY: number): [number, number] {
    const y = Math.max(this.goalHudBottomY + 43, cssY / this.uiScale);
    return [this.uiW * 0.804, Math.min(y, this.uiH * 0.296 - 43)];
  }

  spawnPinnedComboDemo(cssY: number): void {
    const [cx, cy] = this.cheerAnchor(cssY);
    this.vfx.spawnPinnedComboDemo(cx, cy, this.uiW);
    this.dirty = true;
  }

  spawnPinnedFlyArcDemo(fromCssX: number, fromCssY: number, toCssX: number, toCssY: number): void {
    this.vfx.spawnPinnedFlyArcDemo(
      fromCssX / this.uiScale,
      fromCssY / this.uiScale,
      toCssX / this.uiScale,
      toCssY / this.uiScale,
      this.uiW,
    );
    this.dirty = true;
  }

  startIntro(level: LevelDef, initialBoxes: number, useModeB: boolean): void {
    this.clearGoalTipImmediate();
    this.intro.start(level, initialBoxes, useModeB, this.uiW, this.uiH);
    this.dirty = true;
  }

  accelerateIntroToFly(): boolean {
    const ok = this.intro.accelerateToFly((it) => this.resolveIntroGoalTarget(it), this.uiW, this.uiH);
    if (ok) this.dirty = true;
    return ok;
  }

  jumpIntroForQa(stage: 'showcase' | 'fly'): void {
    this.intro.jumpForQa(stage, (it) => this.resolveIntroGoalTarget(it), this.uiW, this.uiH);
    this.dirty = true;
  }

  stepVfx(dt: number): void {
    if (this.vfx.hasActive()) {
      this.vfx.update(dt);
      this.dirty = true;
    }
    if (!this.vfx.hasActiveArcs()) {
      this.motion.flushPendingHolds();
    }
  }

  /** Resolves the exact live top-HUD destination coordinate (in UI logical space) for an opening goal comet token! */
  resolveIntroGoalTarget(item: IntroGoalItem): [number, number] {
    if (item.kind === 'cooler') {
      return this.coolerGoalCenter ?? [this.uiW * 0.80, Math.max(36, this.uiSafe.top + 30)];
    }
    if (item.kind === 'sku' && item.sku) {
      return this.goalChipCenters[item.sku] ?? this.primaryGoalCenter;
    }
    return this.primaryGoalCenter;
  }

  private resolveGoalTipAnchor(kind: GoalTipKind): [number, number] {
    if (kind === 'cooler') {
      const p = this.coolerGoalCenter ?? [this.uiW * 0.80, Math.max(40, this.uiSafe.top + 32)];
      return [p[0], p[1] + 24];
    }
    if (kind === 'moves' || kind === 'stars') {
      const p = this.moveLimitCenter ?? [Math.max(58, this.uiW * 0.16), Math.max(76, this.uiSafe.top + 68)];
      return [p[0], p[1] + 18];
    }
    if (kind.startsWith('sku:')) {
      const sku = kind.slice(4) as SkuId;
      const p = this.goalChipCenters[sku] ?? this.primaryGoalCenter;
      return [p[0], p[1] + 24];
    }
    return [this.primaryGoalCenter[0], this.primaryGoalCenter[1] + 24];
  }

  /** Toggles an interactive concise rich-text Tips popover anchored right below the tapped HUD goal badge! */
  toggleGoalTip(kind: GoalTipKind): boolean {
    if (this.goalTip && !this.goalTip.exiting && this.goalTip.kind === kind) {
      this.dismissGoalTip();
      return false;
    }
    const [ax, ay] = this.resolveGoalTipAnchor(kind);
    this.goalTip = {
      kind,
      anchorX: ax,
      anchorY: ay,
      enterT: 0,
      exitT: 0,
      exiting: false,
      ageSec: 0,
    };
    this.dirty = true;
    return true;
  }

  dismissGoalTip(): void {
    if (!this.goalTip || this.goalTip.exiting) return;
    this.goalTip.exiting = true;
    this.goalTip.exitT = 0;
    this.dirty = true;
  }

  clearGoalTipImmediate(): void {
    if (!this.goalTip) return;
    this.goalTip = null;
    this.dirty = true;
  }

  isGoalTipActive(): boolean {
    return this.goalTip !== null;
  }

  /** Deterministically snaps a Goal Tip popover open at full scale for automated visual QA captures. */
  snapGoalTipForQa(kind: GoalTipKind): void {
    const [ax, ay] = this.resolveGoalTipAnchor(kind);
    this.goalTip = {
      kind,
      anchorX: ax,
      anchorY: ay,
      enterT: 1,
      exitT: 0,
      exiting: false,
      ageSec: 0.45,
    };
    this.dirty = true;
  }

  /** Snaps smooth overlay fade envelopes to their current target state (for deterministic QA captures!). */
  snapOverlayEnvelopes(hasActiveTool: boolean, hasTutorial: boolean): void {
    this.toolHintAlpha = hasActiveTool ? 1 : 0;
    this.ftueArcAlpha = hasTutorial ? 1 : 0;
    this.idleHintAlpha = 0;
    this.lowSpaceAlpha = 0;
    this.dirty = true;
  }

  private canShowNarrator(st: HudRenderState): boolean {
    return !this.goalTip && !st.bannerToast && !st.activeTool && !this.vfx.hasCheer();
  }

  /** Steps Level Intro choreography, Shiba Narrator transitions, and smooth HUD overlay envelopes (ZERO hard cuts!). */
  stepOverlays(dt: number, st: HudRenderState): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));

    if (st.screen === 'gameplay') {
      if ((!this.tide.revealing || this.tide.progress >= 0.42) && this.intro.update(cdt, (it) => this.resolveIntroGoalTarget(it), this.uiW, this.uiH)) {
        this.dirty = true;
      }
      if ((!this.narrator.getCurrentId() || this.canShowNarrator(st)) && this.narrator.update(cdt)) {
        this.dirty = true;
      }
      if (this.goalTip) {
        const gt = this.goalTip;
        if (gt.exiting) {
          gt.exitT = Math.min(1, gt.exitT + cdt / 0.18);
          if (gt.exitT >= 1) this.goalTip = null;
        } else {
          if (gt.enterT < 1) gt.enterT = Math.min(1, gt.enterT + cdt / 0.24);
          gt.ageSec += cdt;
          if (gt.ageSec >= 5.6) {
            gt.exiting = true;
            gt.exitT = 0;
          }
        }
        this.dirty = true;
      }
    } else if (this.goalTip) {
      this.goalTip = null;
      this.dirty = true;
    }

    // The automatic weather cycle can change the selected card while this panel is open.
    if (st.screen === 'jukebox') {
      this.autoAmbience.setTarget(st.autoWeather ? 1 : 0);
      if (this.autoAmbience.step(cdt) || this.lastWeather !== st.weather) this.dirty = true;
      this.lastWeather = st.weather;
    } else {
      this.autoAmbience.snap(st.autoWeather ? 1 : 0);
    }

    // Smooth continuous tool hint / target box fade (0 <-> 1 over ~0.18s)
    const wantTool = st.screen === 'gameplay' && (st.activeTool === 'smash' || st.activeTool === 'clearCol');
    if (wantTool) {
      this.lastActiveTool = st.activeTool;
      if (st.toolTargetRect) this.lastToolTargetRect = st.toolTargetRect;
      if (this.toolHintAlpha < 1) {
        this.toolHintAlpha = Math.min(1, this.toolHintAlpha + cdt / 0.18);
        this.dirty = true;
      }
    } else if (this.toolHintAlpha > 0) {
      this.toolHintAlpha = Math.max(0, this.toolHintAlpha - cdt / 0.16);
      if (this.toolHintAlpha <= 0.001) {
        this.lastActiveTool = null;
        this.lastToolTargetRect = null;
      }
      this.dirty = true;
    }

    // Smooth continuous FTUE board glow & drag arc fade (waits cleanly until intro banner lifts!)
    const wantFtue =
      st.screen === 'gameplay' &&
      !wantTool &&
      !!st.tutorial?.active &&
      !this.intro.isBlockingBoardInput() &&
      this.intro.phase !== 'fly';
    if (wantFtue) {
      if (this.ftueArcAlpha < 1) {
        this.ftueArcAlpha = Math.min(1, this.ftueArcAlpha + cdt / 0.26);
        this.dirty = true;
      }
    } else if (this.ftueArcAlpha > 0) {
      this.ftueArcAlpha = Math.max(0, this.ftueArcAlpha - cdt / 0.18);
      this.dirty = true;
    }

    // Smooth idle hint fade
    const wantIdle = st.screen === 'gameplay' && !wantFtue && !!st.idleHint && !wantTool && !this.intro.isActive();
    if (wantIdle && st.idleHint) {
      this.lastIdleHint = st.idleHint;
      if (this.idleHintAlpha < 1) {
        this.idleHintAlpha = Math.min(1, this.idleHintAlpha + cdt / 0.35);
        this.dirty = true;
      }
    } else if (this.idleHintAlpha > 0) {
      this.idleHintAlpha = Math.max(0, this.idleHintAlpha - cdt / 0.18);
      if (this.idleHintAlpha <= 0.001) this.lastIdleHint = null;
      this.dirty = true;
    }

    // Smooth low-space warning pulse fade
    const wantLow = st.screen === 'gameplay' && !!st.lowSpaceCellPt && !wantTool && !wantFtue && !this.intro.isActive();
    if (wantLow && st.lowSpaceCellPt) {
      this.lastLowSpacePt = st.lowSpaceCellPt;
      if (this.lowSpaceAlpha < 1) {
        this.lowSpaceAlpha = Math.min(1, this.lowSpaceAlpha + cdt / 0.28);
        this.dirty = true;
      }
    } else if (this.lowSpaceAlpha > 0) {
      this.lowSpaceAlpha = Math.max(0, this.lowSpaceAlpha - cdt / 0.20);
      if (this.lowSpaceAlpha <= 0.001) this.lastLowSpacePt = null;
      this.dirty = true;
    }
  }

  stepMotion(dt: number, st: HudRenderState): void {
    const totalGoalNeed = Math.max(1, st.level.quotas.reduce((s, q) => s + q.need, 0));
    const totalGoalDone = Math.min(
      totalGoalNeed,
      st.level.quotas.reduce((s, q) => s + Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0), 0),
    );
    const totalCoolers = Math.max(0, st.initialBoxes);
    const openedCoolers = totalCoolers > 0 ? Math.max(0, totalCoolers - st.snap.boxesLeft) : 0;

    const moved = this.motion.step(dt, {
      screen: st.screen,
      levelId: st.level.id,
      goalDone: totalGoalDone,
      goalNeed: totalGoalNeed,
      coolersOpened: openedCoolers,
      skuDoneMap: st.snap.quotaDone,
      toolCounts: {
        tool_smash: st.snap.tools.smash,
        tool_reroll: st.snap.tools.reroll,
        tool_clearCol: st.snap.tools.clearCol,
      },
      bgmVolume: st.bgmVolume,
      sfxVolume: st.sfxVolume,
      muted: st.muted,
      hapticsOn: st.hapticsOn,
      chestFraction: starChest(st.totalStars, st.starChestTier).fraction,
      dailyCheckedCount: st.dailyCheckedDays.length,
      starTrackGeom: this.lastStarTrackGeom,
    });
    if (moved) this.dirty = true;
  }

  resize(w: number, h: number, dpr: number, safe: SafeArea): void {
    this.width = w;
    this.height = h;
    // Unified Canvas-Scaler: phones 350..425 CSS px stay 1:1, while larger 9:16 portrait viewports
    // (540x960, 720x1280, 1080x1920) & narrow viewports (<350) scale cleanly as ONE rigid UI group!
    this.uiScale = w > 425 ? w / 390 : w < 350 ? w / 360 : 1.0;
    this.uiW = w / this.uiScale;
    this.uiH = h / this.uiScale;
    this.dpr = Math.min(__DEV__ ? 3 : 2, Math.max(1, dpr));
    this.safe = safe;
    this.uiSafe = {
      top: safe.top / this.uiScale,
      bottom: safe.bottom / this.uiScale,
      left: safe.left / this.uiScale,
      right: safe.right / this.uiScale,
    };
    const cw = Math.max(2, Math.round(w * this.dpr));
    const ch = Math.max(2, Math.round(h * this.dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
      // Critical WebGL2 fix: dispose & recreate CanvasTexture whenever backing canvas size changes
      // so immutable texStorage2D NEVER renders stale smaller HUD copies or clipped offsets!
      this.tex.dispose();
      this.tex = this.createCanvasTexture();
      this.quadMat.map = this.tex;
      this.quadMat.needsUpdate = true;
    }
    this.dirty = true;
  }

  hitTest(cssX: number, cssY: number): HitRegion | null {
    const x = cssX / this.uiScale;
    const y = cssY / this.uiScale;
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const r = this.hits[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  getHits(): readonly HitRegion[] {
    if (this.uiScale === 1) return this.hits;
    const s = this.uiScale;
    return this.hits.map((r) => ({
      ...r,
      x: r.x * s,
      y: r.y * s,
      w: r.w * s,
      h: r.h * s,
    }));
  }

  getGoalChipScreenPos(sku: SkuId): [number, number] | null {
    const pt = this.goalChipCenters[sku] ?? this.primaryGoalCenter;
    return [pt[0] * this.uiScale, pt[1] * this.uiScale];
  }

  getCoolerGoalScreenPos(): [number, number] | null {
    const pt = this.coolerGoalCenter ?? this.primaryGoalCenter;
    return [pt[0] * this.uiScale, pt[1] * this.uiScale];
  }

  getGoalHudBottomY(): number {
    return this.goalHudBottomY * this.uiScale;
  }

  renderIfNeeded(state: HudRenderState): void {
    const hasWinAnim = state.screen === 'victory' && state.winAnimT < 2.6;
    const isAnimatedScreen =
      state.screen === 'splash' ||
      state.screen === 'lobby' ||
      state.screen === 'book' ||
      state.screen === 'daily' ||
      state.screen === 'ad' ||
      state.screen === 'rescue' ||
      !!state.tutorial?.active ||
      !!state.idleHint ||
      !!state.lowSpaceCellPt ||
      !!state.activeTool ||
      !!state.bannerToast ||
      (state.boardFullPulse ?? 0) > 0.01 ||
      this.vfx.hasActive() ||
      this.intro.isActive() ||
      this.narrator.isActive() ||
      this.goalTip !== null ||
      this.toolHintAlpha > 0.005 ||
      this.ftueArcAlpha > 0.005 ||
      this.idleHintAlpha > 0.005 ||
      this.lowSpaceAlpha > 0.005 ||
      this.motion.modalOpenT < 1 ||
      this.motion.sparkles.length > 0 ||
      hasWinAnim;

    const breezeTick =
      (state.screen === 'gameplay' || state.screen === 'victory') &&
      state.clock - this.lastBreezeTick >= 0.05;

    if (!this.dirty && !isAnimatedScreen && !breezeTick) return;
    this.dirty = false;
    if (breezeTick) this.lastBreezeTick = state.clock;
    if (!this.tide.covered) this.draw(state);
    if (this.tide.active) {
      const ctx = this.ctx;
      ctx.save();
      const scale = this.dpr * this.uiScale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      this.tide.draw(ctx, this.uiW, this.uiH);
      ctx.restore();
    }
    this.tex.needsUpdate = true;
  }

  private draw(st: HudRenderState): void {
    const ctx = this.ctx;
    const W = this.uiW;
    const H = this.uiH;
    this.hits = [];
    this.goalChipCenters = {};

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr * this.uiScale, 0, 0, this.dpr * this.uiScale, 0, 0);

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
      drawMetaScreen(ctx, W, H, this.uiSafe, this.kit, this.toMetaState(st), this.hits);
      ctx.restore();
      return;
    }

    // 2. Gameplay HUD (always drawn in gameplay, and kept cleanly behind U13/U14/U15 overlays!)
    const isModalOverGameplay = st.screen === 'ad' || st.screen === 'pause' || st.screen === 'victory' || st.screen === 'rescue';
    const gameplayHits: HitRegion[] = isModalOverGameplay ? [] : this.hits;
    if (st.screen !== 'victory' && (st.screen !== 'pause' || st.returnScreen !== 'lobby')) {
      ctx.save();
      if (st.winAnimT < 0) ctx.globalAlpha *= Math.min(1, -st.winAnimT / 0.34);
      this.drawGameplayHud(ctx, W, H, st, gameplayHits, isModalOverGameplay);
      ctx.restore();
    }

    // 2.5 Soft pre-rescue coral edge glow when board is completely full (lets player see why before Rescue pops!)
    if (!isModalOverGameplay && (st.boardFullPulse ?? 0) > 0.01) {
      const p = st.boardFullPulse ?? 0;
      const wave = 0.45 + 0.55 * Math.sin(st.clock * 11.0);
      ctx.save();
      ctx.strokeStyle = `rgba(242, 108, 92, ${p * (0.28 + 0.36 * wave)})`;
      ctx.lineWidth = 7;
      roundRectPath(
        ctx,
        8,
        Math.max(8, this.uiSafe.top + 6),
        W - 16,
        H - Math.max(16, this.uiSafe.top + this.uiSafe.bottom + 12),
        26,
      );
      ctx.stroke();
      ctx.restore();
    }

    // 3. 2D Floating ACNH VFX Stickers & Particles + local HUD Sparkles!
    if (!isModalOverGameplay) {
      if (this.vfx.hasActive()) this.vfx.draw(ctx, this.kit);
      this.motion.drawSparkles(ctx);
      // 3.5 Pure-ACNH Level-Start Goal Showcase, Difficulty Sweep & Comet Flights!
      if (this.intro.isActive()) {
        this.intro.draw(ctx, W, H, this.kit, this.skuIcons);
      }
      // 3.8 ABSOLUTE HIGHEST Z-LAYER: Non-Interrupting Animal Narrator (店长阿柴 + 说话气泡 strictly above all HUD/VFX/guides!)
      if (this.narrator.isActive() && this.canShowNarrator(st)) {
        const padX = Math.max(10, Math.min(14, W * 0.028));
        this.narrator.draw(ctx, W, H, this.goalHudBottomY + 6, padX, this.kit, gameplayHits);
      }
      // 3.9 Interactive Tap-on-Goal Concise Rich-Text Tips Popover (anchored cleanly under tapped goal badge!)
      if (this.goalTip && !this.intro.isBlockingBoardInput()) {
        this.drawGoalTipPopover(ctx, W, H, st, gameplayHits);
      }
    }

    // 4. Optional Modal Over Gameplay (U13 Pause, U14 Victory, U15 Rescue)
    if (st.screen === 'ad' && st.ad) {
      drawAdModal(ctx, this.kit, this.motion, st.ad, W, H, this.hits);
    } else if (isModalOverGameplay) {
      drawMetaScreen(ctx, W, H, this.uiSafe, this.kit, this.toMetaState(st), this.hits);
    }

    if (st.screen === 'victory' || (st.screen === 'gameplay' && st.winAnimT < 0)) {
      drawVictoryStars(ctx, W, H, this.uiSafe, this.kit, st.winAnimT, st.lastEarnedStars);
    }

    // Friendly banner toast inside gameplay with smooth elastic slide-in/fade-out + rich-text bouncy keywords!
    if (!isModalOverGameplay && !this.goalTip && st.bannerToast && st.bannerToast.alpha > 0.02) {
      const a = Math.min(1, st.bannerToast.alpha);
      const liftY = (1 - a) * -12;
      const sc = 0.92 + 0.08 * a;
      ctx.save();
      ctx.globalAlpha = a;
      const tw = Math.min(W * 0.90, 336);
      const th = 46;
      const tx = (W - tw) * 0.5;
      const ty = Math.max(this.goalHudBottomY + 6, H * 0.235) + liftY;
      ctx.translate(W * 0.5, ty + th * 0.5);
      ctx.scale(sc, sc);
      ctx.translate(-W * 0.5, -(ty + th * 0.5));
      this.kit.drawNineSlice(ctx, 'strip_tasting_mint', tx, ty, tw, th, 0.14, 0.24);
      drawRichText(ctx, st.bannerToast.text, W * 0.5, ty + th * 0.488, {
        weight: 800,
        keywordWeight: 900,
        size: 13.0,
        baseColor: '#4f3828',
        align: 'center',
        valign: 'middle',
        maxWidth: tw - 26,
        maxLines: 2,
        lineHeight: 16,
        preferBalancedTwoLines: true,
        clock: st.clock,
        keywordHaloColor: 'rgba(255, 253, 245, 0.72)',
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private toMetaState(st: HudRenderState): MetaRenderState {
    return {
      progress: st.progress,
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
      starChestTier: st.starChestTier,
      levelPage: st.levelPage,
      bookTab: st.bookTab,
      bookSelectedSku: st.bookSelectedSku,
      guestBook: st.guestBook,
      bookGuest: st.bookGuest,
      guestArt: st.guestArt,
      stampedVisit: st.stampedVisit,
      skuServedCounts: st.skuServedCounts,
      scoreAdded: st.scoreAdded,
      dailyBonus: st.dailyBonus,
      pendingToolSets: st.pendingToolSets,
      victoryOffer: st.rewards.victoryOffer,
      canRescue: st.rewards.canRescue && st.snap.status === 'lost' && st.snap.lossReason === 'full',
      weather: st.weather,
      vistaTheme: st.vistaTheme,
      tableTheme: st.tableTheme,
      jukeboxTab: st.jukeboxTab,
      musicState: st.musicState,
      unlockedItem: st.unlockedItem,
      autoWeather: st.autoWeather,
      autoAmbience: this.autoAmbience.value,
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
      motion: this.motion,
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
    const padX = Math.max(10, Math.min(14, W * 0.028));
    const hasCoolers = st.initialBoxes > 0;
    const isFtue = !!st.tutorial?.active;
    const useModeB =
      !isFtue &&
      (st.goalDisplayOverride === 'modeB' ||
        (st.goalDisplayOverride !== 'modeA' && !hasCoolers && st.level.quotas.length >= 2 && st.level.id > 1));

    this.coolerGoalCenter = null;
    const totalGoalNeed = Math.max(1, st.level.quotas.reduce((s, q) => s + q.need, 0));
    const totalGoalDone = Math.min(
      totalGoalNeed,
      st.level.quotas.reduce((s, q) => s + Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0), 0),
    );

    // ── 1-3. Open-Sky Floating Island Top HUD (100% Bespoke Hand-Painted NB3 Sprites, Locked Native Aspect Ratios) ──
    const rowY = Math.max(8, this.uiSafe.top + 6);
    const maxBarW = Math.min(W - padX * 2, 412);
    const barLeft = (W - maxBarW) * 0.5;
    const visit = st.level.visit;
    const lvText = visit ? GUESTS[visit.guest].name + ' ' + visit.number + '/' + STAMPS_PER_GIFT : st.level.tasting ? '新品试做' : st.level.id === 999 ? '每日挑战' : `第${st.level.id}关`;

    this.goalHudBottomY = rowY + 50;
    if (!hideInteractiveChrome) {
      this.drawTopHudLivelyB(ctx, barLeft, maxBarW, rowY, lvText, totalGoalDone, totalGoalNeed, hasCoolers, useModeB, st, hits);

      // One stable position per order. Stars are a soft move target, never a loss condition.
      const moveLimit = this.computeMoveLimit(st.level, st.snap);
      const sc = Math.max(.88, Math.min(1.04, maxBarW / 368));
      const pillY = rowY + Math.round(53 * sc);
      const rowHeight = 30 * sc;
      this.moveLimitCenter = null;
      const rowX = barLeft + 111 * sc;
      if (moveLimit) {
        this.drawMoveLimitPill(ctx, barLeft, pillY, sc, moveLimit.remaining, st.clock, hits);
        this.moveLimitCenter = [barLeft + 48 * sc, pillY + 15 * sc];
      } else if (!isFtue && !this.intro.isBlockingBoardInput()) {
        this.drawStarTarget(ctx, st, barLeft, pillY, sc, hits);
      }
      if (!isFtue && !this.intro.isBlockingBoardInput()) {
        const closing = !moveLimit && !this.intro.isActive() && !this.narrator.isActive() && !this.goalTip
          ? this.motion.getClosingGoals(st.level, st.snap) : null;
        const details = useModeB ? st.level.quotas.slice(2) : st.level.quotas;
        const space = barLeft + maxBarW - rowX;
        if (closing) {
          this.drawClosingGoals(ctx, closing, rowX, pillY + rowHeight / 2, space);
        } else if (details.length) {
          const w = Math.min(space, (details.length * 66 + 10) * sc);
          const x = rowX + (space - w) * .5;
          ctx.save();
          ctx.globalAlpha *= this.intro.getHudSlotReveal(useModeB ? `sku:${details[0].sku}` : 'primary');
          drawOrderStrip(ctx, this.kit, this.skuIcons, details, x, pillY, w, rowHeight, {
            done: sku => this.motion.getDisplayedSkuDone(sku, st.snap.quotaDone[sku] ?? 0),
            bounce: sku => 1 + .16 * jellyWave(this.motion.getSkuCardBounce(sku), 2.3, 4.4),
            onSlot: (sku, cx, width) => {
              this.goalChipCenters[sku] = [cx, pillY + rowHeight / 2];
              hits.push({ id: 'goal_tip', payload: `sku:${sku}`, x: cx - width / 2, y: pillY - 2, w: width, h: rowHeight + 6 });
            },
          });
          ctx.restore();
        }
        this.goalHudBottomY = pillY + rowHeight;
      }
    }

    // FTUE On-Board Glow & Drag Arc cleanly faded (NEVER hard-blinks!)
    if (!hideInteractiveChrome && st.tutorial?.active && !st.activeTool && this.ftueArcAlpha > 0.01) {
      this.drawFtueBoardGuide(ctx, st, this.ftueArcAlpha);
    }

    // ── 4. Active Tool Board Targeting Ring (U06, smoothly faded!) ──
    const toolRect = st.toolTargetRect ?? this.lastToolTargetRect;
    if (!hideInteractiveChrome && this.toolHintAlpha > 0.01 && toolRect) {
      const [rx, ry, rw, rh] = this.toUiRect(toolRect);
      // A single frame follows the actual footprint, even for a full-height column.
      const pad = 3 + Math.sin(st.clock * 5.2) * 1.25;
      ctx.save();
      ctx.globalAlpha *= this.toolHintAlpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      roundRectPath(ctx, rx - pad, ry - pad, rw + pad * 2, rh + pad * 2, Math.min(15, rw * 0.17));
      ctx.strokeStyle = '#fff7db';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -st.clock * 18;
      ctx.strokeStyle = '#df503c';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // ── 5. Subtle Idle Hint Arc (smoothly faded in/out!) ──
    const idleH = st.idleHint ?? this.lastIdleHint;
    if (!hideInteractiveChrome && idleH && this.idleHintAlpha > 0.01) {
      this.drawDragArcGuide(ctx, this.toUiPt(idleH.fromPt), this.toUiPt(idleH.toPt), st.clock, 0.72 * this.idleHintAlpha);
    }

    // ── 6. Subtle Low-Space Pulse Ring on last empty cell (smoothly faded!) ──
    const lowPt = st.lowSpaceCellPt ?? this.lastLowSpacePt;
    if (!hideInteractiveChrome && lowPt && this.lowSpaceAlpha > 0.01) {
      const [lx, ly] = this.toUiPt(lowPt);
      const pulse = 0.5 + 0.5 * Math.sin(st.clock * 5.2);
      ctx.save();
      ctx.strokeStyle = `rgba(242, 118, 98, ${(0.35 + pulse * 0.45) * this.lowSpaceAlpha})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([7, 5]);
      roundRectPath(ctx, lx - 38, ly - 26, 76, 52, 14);
      ctx.stroke();
      ctx.restore();
    }

    // ── 7. Bottom 4-Tool ACNH Pebble Dock (+ optional U06 Active Tool Hint Cloud, smoothly tucked during intro!) ──
    const isShort = W / Math.max(1, H) > 0.51;
    const dockPadX = Math.max(10, W * 0.028);
    const dockGap = Math.max(6, W * 0.017);
    const dockW = Math.min(W - dockPadX * 2, 412);
    const dockX = (W - dockW) * 0.5;
    const btnW = (dockW - dockGap * 3) / 4;
    // Lock strictly to tool_pebble_wave_blank's native 316x240 aspect ratio (plump tactile proportions, ZERO squash!)
    const btnH = Math.min(isShort ? 68 : 78, btnW * (240 / 316));
    const drawBtnW = btnH * (316 / 240);
    const dockSoften = this.intro.getBackdropState().dockSoften01;
    const dockY = H - this.uiSafe.bottom - btnH - Math.max(8, H * 0.012) + dockSoften * 10;

    // A single line fits in the wooden apron on short screens without hiding reserve trays.
    const shownTool = st.activeTool ?? this.lastActiveTool;
    if (!hideInteractiveChrome && this.toolHintAlpha > 0.01 && (shownTool === 'smash' || shownTool === 'clearCol')) {
      const isHammer = shownTool === 'smash';
      const hintW = Math.min(W * 0.92, isHammer ? 310 : 292);
      const hintH = isShort ? 32 : 38;
      const hintY = dockY - hintH - 12 + (1 - easeOutBack(this.toolHintAlpha, 1.25)) * 6;
      ctx.save();
      ctx.globalAlpha *= this.toolHintAlpha;
      this.kit.drawPill(ctx, 'pill_secondary_cream', (W - hintW) / 2, hintY, hintW, hintH, 0.32);
      const copy = isHammer
        ? '点{amber:冰桶}、玻璃罩或托盘 · 再点{teal:锤子}取消'
        : '点一列清除 · {coral:不计订单} · 再点{teal:魔棒}取消';
      drawRichText(ctx, copy, W * 0.5, hintY + hintH * 0.46, {
        weight: 800, keywordWeight: 900, size: isShort ? 13 : 14, baseColor: '#5a3d29',
        align: 'center', valign: 'middle', maxWidth: hintW - 26, maxLines: 1, clock: st.clock,
      });
      ctx.restore();
    }
    if (!hideInteractiveChrome && st.selectedTray >= 0 && !shownTool && !st.tutorial?.active) {
      const w = Math.min(237, W * .68);
      const h = isShort ? 28 : 32;
      const y = dockY - h - 7;
      this.kit.drawPill(ctx, 'pill_secondary_cream', (W - w) / 2, y, w, h, .32);
      drawRoundedText(ctx, '点空格放下 · 再点托盘取消', W / 2, y + h * .46, {
        weight: 900, size: 13, color: '#17695d',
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
        count: st.rewards.undos,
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

    if (st.level.strictScript) {
      tools.length = 1;
      const trays = st.snap.grid.reduce((n, row) => n + row.filter(c => c.kind === 'placed').length, 0);
      const x = dockX + btnW + dockGap;
      const w = dockW - btnW - dockGap;
      const cy = dockY + btnH * .48;
      ctx.save();
      ctx.globalAlpha *= 1 - dockSoften * .5;
      this.kit.drawPill(ctx, 'pill_secondary_cream', x, cy - btnH * .41, w, btnH * .82, .32);
      drawRoundedText(ctx, `清空桌面 · 桌上 ${trays} 盘`, x + w * .5, cy - btnH * .15, {
        weight: 900, size: 15, color: '#5a3d29',
      });
      drawRoundedText(ctx, '托盘固定，可自由撤回', x + w * .5, cy + btnH * .13, {
        weight: 800, size: 12, color: '#17695d',
      });
      ctx.restore();
    }
    for (let i = 0; i < tools.length; i++) {
      const t = tools[i];
      const refill = t.count === 0 && t.id !== 'undo' && st.rewards.canRefill(t.id.slice(5) as ToolId);
      const slotX = dockX + i * (btnW + dockGap);
      const bx = slotX + (btnW - drawBtnW) * 0.5;
      const activeBob = Math.sin(st.clock * 5.2) * 1.5;
      const highlighted = shownTool && t.id === 'tool_' + shownTool;
      const lift = highlighted ? (-4 + activeBob) * this.toolHintAlpha : 0;
      const by = dockY + lift;
      const btnCx = bx + drawBtnW * 0.5;
      const btnCy = by + btnH * 0.5;

      this.motion.withButtonTransform(ctx, t.id, btnCx, btnCy, () => {
        ctx.save();
        const baseAlpha = !refill && !t.enabled && !t.active ? 0.70 : 1.0;
        const dockDim = Math.max(dockSoften * 0.52, this.ftueArcAlpha * 0.34);
        ctx.globalAlpha *= baseAlpha * (1 - dockDim);
        ctx.shadowColor = 'rgba(66, 42, 20, 0.24)';
        ctx.shadowBlur = 9;
        ctx.shadowOffsetY = 3;
        if (highlighted && this.toolHintAlpha > 0) {
          // The old ring sprite also contained a second count badge.
          const pad = (2 + Math.sin(st.clock * 6) * .8) * this.toolHintAlpha;
          roundRectPath(ctx, bx - pad, by - pad, drawBtnW + pad * 2, btnH + pad * 2, btnH * .5 + pad);
          ctx.fillStyle = `rgba(242, 105, 86, ${this.toolHintAlpha})`;
          ctx.fill();
          ctx.shadowColor = 'transparent';
        }
        this.kit.draw(ctx, 'tool_pebble_wave_blank', bx, by, drawBtnW, btnH);
        ctx.shadowColor = 'transparent';

        const icSize = Math.min(drawBtnW * 0.54, btnH * 0.54);
        ctx.save();
        ctx.shadowColor = 'rgba(84, 52, 24, 0.28)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2.5;
        this.kit.drawContain(ctx, t.icon, btnCx, by + btnH * 0.34, icSize, icSize);
        ctx.restore();
        drawRoundedText(ctx, t.label, btnCx, by + btnH * 0.715, {
          weight: 900,
          size: Math.max(11.5, Math.min(13.5, drawBtnW * 0.155)),
          color: '#5a3d29',
        });
        ctx.restore();

        // Count badge top-right with crisp Q-bounce pop whenever count changes!
        if (t.count !== null) {
          const dotX = bx + drawBtnW - 9;
          const dotY = by + 9;
          const popT = this.motion.getToolBadgePop(t.id);
          const badgeSc = popT < 1 ? 1 + jellyWave(popT, 2.2, 4.4) * 0.42 : 1;
          ctx.save();
          ctx.globalAlpha *= 1 - dockDim;
          ctx.translate(dotX, dotY);
          ctx.scale(badgeSc, badgeSc);
          if (refill) {
            drawVideoBadge(ctx, 0, 0, .95);
          } else if (t.count > 0) {
            ctx.fillStyle = '#f26956';
            ctx.shadowColor = 'rgba(130, 42, 30, 0.26)';
            ctx.shadowBlur = 4;
            ctx.shadowOffsetY = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = '#fff9ea';
            ctx.lineWidth = 2;
            ctx.stroke();
            drawRoundedText(ctx, String(t.count), 0, 0, {
              weight: 900,
              size: 12,
              color: '#fffef8',
            });
          } else {
            ctx.fillStyle = '#957c65';
            ctx.beginPath();
            ctx.arc(0, 0, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff9ea';
            ctx.lineWidth = 2;
            ctx.stroke();
            drawRoundedText(ctx, '0', 0, 0, { weight: 900, size: 13, color: '#fffef8' });
          }
          ctx.restore();
        }
      });

      hits.push({ id: t.id, x: slotX, y: dockY - 8, w: btnW, h: btnH + 12 });
    }
  }

  /** Computes exact remaining move/tray count ONLY for levels with a finite move limit (`strictScript`). */
  private computeMoveLimit(level: LevelDef, snap: Readonly<GameSnapshot>): { total: number; remaining: number } | null {
    if (!level.strictScript || !level.scriptedDeals) return null;
    let total = 0;
    for (const deal of level.scriptedDeals) {
      for (const t of deal) {
        if (t && t.length > 0) total++;
      }
    }
    if (total <= 0) return null;
    let remaining = 0;
    for (const h of snap.hand) {
      if (!h.used && h.items.length > 0) remaining++;
    }
    for (let d = snap.dealIndex; d < level.scriptedDeals.length; d++) {
      for (const t of level.scriptedDeals[d]) {
        if (t && t.length > 0) remaining++;
      }
    }
    return { total, remaining };
  }

  /** Renders our approved sculpted ACNH step-limit pill (`剩 N 步`), smoothly shifting to pulsing coral when <= 2! */
  private drawMoveLimitPill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    remaining: number,
    clock: number,
    hits: HitRegion[],
  ): void {
    const urgent = remaining <= 2;
    const w = 96 * s;
    const h = 30 * s;
    const r = h * 0.5;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const pulse = urgent ? 1 + Math.sin(clock * 6.5) * 0.036 : 1;

    this.motion.withButtonTransform(ctx, 'goal_tip:moves', cx, cy, () => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);

      // Optional soft coral breathing halo when <= 2 steps left
      if (urgent) {
        const hAlpha = 0.42 + 0.30 * Math.sin(clock * 6.5);
        ctx.save();
        roundRectPath(ctx, -w * 0.5 - 3.5 * s, -h * 0.5 - 3.5 * s, w + 7 * s, h + 7 * s, r + 3.5 * s);
        ctx.strokeStyle = `rgba(242, 102, 86, ${hAlpha})`;
        ctx.lineWidth = 2.2 * s;
        ctx.stroke();
        ctx.restore();
      }

      // Drop shadow + matte cream/coral body
      ctx.shadowColor = urgent ? 'rgba(130, 44, 30, 0.24)' : 'rgba(74, 48, 22, 0.18)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2.5;
      roundRectPath(ctx, -w * 0.5, -h * 0.5, w, h, r);
      ctx.fillStyle = urgent ? '#ffece6' : '#fffaee';
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Subtle pastel bottom tint wave clipped inside capsule
      ctx.save();
      roundRectPath(ctx, -w * 0.5 + 1.5, -h * 0.5 + 1.5, w - 3, h - 3, r - 1.5);
      ctx.clip();
      ctx.fillStyle = urgent ? 'rgba(252, 204, 194, 0.65)' : 'rgba(250, 230, 178, 0.65)';
      ctx.fillRect(-w * 0.5, h * 0.20, w, h * 0.35);
      ctx.restore();

      // Crisp rim border
      roundRectPath(ctx, -w * 0.5, -h * 0.5, w, h, r);
      ctx.lineWidth = 2.2 * s;
      ctx.strokeStyle = urgent ? '#ee6656' : '#eec054';
      ctx.stroke();

      // Left cute hourglass circle emblem
      const icX = -w * 0.5 + 16 * s;
      const icR = 8.8 * s;
      ctx.fillStyle = urgent ? '#ee6656' : '#ecb034';
      ctx.beginPath();
      ctx.arc(icX, 0, icR, 0, Math.PI * 2);
      ctx.fill();
      const hp = 3.9 * s;
      ctx.fillStyle = '#fffdf5';
      ctx.beginPath();
      ctx.moveTo(icX - hp, -hp);
      ctx.lineTo(icX + hp, -hp);
      ctx.lineTo(icX, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(icX - hp, hp);
      ctx.lineTo(icX + hp, hp);
      ctx.lineTo(icX, 0);
      ctx.closePath();
      ctx.fill();

      drawRoundedText(ctx, `剩 ${remaining} 步`, 10 * s, 0.5 * s, {
        weight: 900,
        size: 13.5 * s,
        color: urgent ? '#ce3a2a' : '#5c3c26',
      });

      ctx.restore();
    });
    hits.push({ id: 'goal_tip', x: x - 4, y: y - 4, w: w + 8, h: h + 8, payload: 'moves' });
  }

  private drawStarTarget(ctx: CanvasRenderingContext2D, st: HudRenderState, x: number, y: number, s: number, hits: HitRegion[]): void {
    const { par3, par2 } = getStarTargets(st.level);
    const moves = st.snap.moves;
    // A hammer or wand can finish the last cooler without another placement.
    const needTray = st.level.quotas.some(q => (st.snap.quotaDone[q.sku] ?? 0) < q.need);
    const nextMove = moves + (needTray ? 1 : 0);
    const stars = nextMove <= par3 ? 3 : nextMove <= par2 ? 2 : 1;
    const label = stars === 1 ? `${moves} 步` : `${moves}/${stars === 3 ? par3 : par2} 步`;
    const w = 104 * s;
    const h = 30 * s;
    const cx = x + w / 2;
    const cy = y + h / 2;
    this.moveLimitCenter = [cx, cy];
    this.motion.withButtonTransform(ctx, 'goal_tip:stars', cx, cy, () => {
      this.kit.drawPill(ctx, 'pill_secondary_cream', x, y, w, h, .32);
      for (let i = 0; i < 3; i++) {
        this.kit.drawContain(ctx, i < stars ? 'icon_star_filled' : 'icon_star_empty',
          x + (13 + i * 12) * s, cy - (i === 1 ? 2.8 : .3) * s, 14.5 * s, 14.5 * s);
      }
      drawRoundedText(ctx, label, x + 71 * s, cy - .6 * s, {
        weight: 900, size: 12.4 * s, color: '#684629', maxWidth: 50 * s,
      });
    });
    hits.push({ id: 'goal_tip', payload: 'stars', x: x - 3, y: y - 3, w: w + 6, h: h + 6 });
  }

  private drawClosingGoals(ctx: CanvasRenderingContext2D, goals: (SkuId | 'cooler')[], x: number, cy: number, barW: number): void {
    const [first, second] = goals;
    let text = '还差 2 盒';
    if (goals.length === 1) {
      text = first === 'cooler' ? '最后一个冰桶' : '最后一盒 · ' + SKU_BY_ID[first].name;
    } else if (first === 'cooler') {
      text = '还差 2 个冰桶';
    } else if (second === 'cooler') {
      text = '还差 1 盒和 1 个冰桶';
    }
    const iconsW = goals.length * 22;
    const w = Math.min(barW, 26 + iconsW + text.replace(/ /g, '').length * 13 + 8);
    const t = Math.min(this.motion.goalCardBounceT, this.motion.coolerCardBounceT);
    const scale = 1 + 0.06 * jellyWave(t, 2, 4);
    ctx.save();
    const cx = x + barW / 2;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2, 0);
    this.kit.drawPill(ctx, 'pill_secondary_cream', 0, -14, w, 28, 0.32);
    goals.forEach((goal, i) => {
      const px = 21 + i * 22;
      if (goal === 'cooler') this.kit.drawContain(ctx, 'icon_goal_cooler', px, -1, 23, 22);
      else {
        this.drawSkuPortrait(ctx, goal, px, -1, 23);
        if (!this.goalChipCenters[goal]) this.goalChipCenters[goal] = [cx - w / 2 + px, cy];
      }
    });
    drawRoundedText(ctx, text, (w + iconsW) * 0.5, -1, {
      size: 13, weight: 900, color: goals.length === 1 ? '#b75025' : '#17695d', maxWidth: w - iconsW - 24,
    });
    ctx.restore();
  }

  /** Renders a crisp miniature SKU portrait (NB3 painted or live 3D icon). */
  private drawSkuPortrait(ctx: CanvasRenderingContext2D, sku: SkuId, cx: number, cy: number, sz: number): void {
    drawDish(ctx, this.kit, this.skuIcons, sku, cx, cy, sz);
  }

  /** Hand-painted NB3 recessed toasted-sand clay groove + mathematically concentric spring-animated tiled striped fill! */
  private drawNb3ProgressTrack(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frac: number,
    trailFrac?: number,
  ): void {
    this.kit.drawProgressTrack(ctx, x, y, w, h);
    const { ix, iy, iw, ih } = this.kit.getProgressInnerRect(x, y, w, h);

    const clamped = Math.max(0, Math.min(1, frac));
    const trail = Math.max(0, Math.min(1, trailFrac ?? clamped));

    // Luminous sunlit honey-mint catch-up trail when bar is actively springing forward or back!
    if (trail > clamped + 0.012 && trail > 0.02) {
      const tw = Math.min(iw, Math.max(ih, iw * trail));
      ctx.save();
      roundRectPath(ctx, ix, iy, tw, ih, ih * 0.5);
      ctx.fillStyle = 'rgba(255, 232, 134, 0.78)';
      ctx.fill();
      ctx.restore();
    }

    if (clamped > 0.012) {
      const fillW = Math.min(iw, Math.max(ih, iw * clamped));
      this.kit.drawStripedFill(ctx, 'bar_loading_fill_stripe', ix, iy, fillW, ih);

      // Soft glossy pearl highlight at the leading tip while moving or near full
      if (Math.abs(trail - clamped) > 0.008 || clamped > 0.96) {
        ctx.save();
        const tipX = ix + fillW - ih * 0.45;
        const tipY = iy + ih * 0.5;
        const g = ctx.createRadialGradient(tipX, tipY, 0.5, tipX, tipY, ih * 0.95);
        g.addColorStop(0, 'rgba(255, 254, 240, 0.92)');
        g.addColorStop(1, 'rgba(255, 254, 240, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tipX, tipY, ih * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Hand-painted NB3 recessed sand stamp wells (`hud_bplus_dot_empty`) & Q-bouncy emerald check seals (`icon_check_green`). */
  private drawNb3StampDots(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    y: number,
    total: number,
    done: number,
    dotSz: number,
    gap: number,
    popTimers?: readonly number[],
  ): void {
    const show = Math.min(5, total);
    const totalW = show * dotSz + Math.max(0, show - 1) * gap;
    const startX = centerX - totalW * 0.5 + dotSz * 0.5;
    for (let i = 0; i < show; i++) {
      const dx = startX + i * (dotSz + gap);
      if (i < done) {
        const pt = popTimers?.[i] ?? 1;
        const popSc = pt < 1 ? 1 + jellyWave(pt, 2.2, 4.0) * 0.52 : 1;
        const sz = (dotSz + 1.8) * popSc;
        this.kit.drawContain(ctx, 'icon_check_green', dx, y, sz, sz);
      } else {
        this.kit.drawContain(ctx, 'hud_bplus_dot_empty', dx, y, dotSz, dotSz);
      }
    }
  }

  // ── Production Open-Sky Floating Island Top HUD (Bespoke NB3 Scheme B+, 100% Locked Native Aspect Ratios) ──
  private drawTopHudLivelyB(
    ctx: CanvasRenderingContext2D,
    barLeft: number,
    barW: number,
    rowY: number,
    lvText: string,
    doneAll: number,
    needAll: number,
    hasCoolers: boolean,
    useModeB: boolean,
    st: HudRenderState,
    hits: HitRegion[],
  ): void {
    const t = st.clock;
    const bob0 = Math.sin(t * 1.75) * 1.05;
    const bob1 = Math.sin(t * 1.75 + 1.35) * 1.15;
    const bob2 = Math.sin(t * 1.75 + 2.7) * 1.15;
    const bob3 = Math.sin(t * 1.75 + 4.0) * 1.05;
    const iconSway = Math.sin(t * 2.15) * 0.04;
    const sparklePulse = 0.72 + 0.28 * Math.sin(t * 3.6);

    const s = Math.max(0.88, Math.min(1.08, barW / 354));
    const rowH = 48 * s;
    const cy = rowY + rowH * 0.5;

    // 1. Hand-painted plump beach-pebble Pause button (locked native 162x127 ratio, playful -2.5° tilt + Q-bounce press!)
    const pauseH = 30 * s;
    const pauseW = pauseH * this.kit.aspect('btn_pause_pebble');
    const pauseCx = barLeft + pauseW * 0.5;
    const pauseCy = cy - 0.5 + bob0;
    this.motion.withButtonTransform(ctx, 'open_pause', pauseCx, pauseCy, () => {
      ctx.save();
      ctx.shadowColor = 'rgba(42, 96, 134, 0.20)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2.5;
      ctx.translate(pauseCx, pauseCy);
      ctx.rotate(-0.044);
      this.kit.draw(ctx, 'btn_pause_pebble', -pauseW * 0.5, -pauseH * 0.5, pauseW, pauseH);
      ctx.restore();
    });
    hits.push({ id: 'open_pause', x: barLeft - 4, y: rowY - 2, w: pauseW + 8, h: rowH + 4 });

    // 2. Escalated Bespoke NB3 Level Pebble (strictly grouped with exact measured capsule centers!)
    const lvX = barLeft + pauseW + 4.5 * s;
    const isSuperHard = st.level.difficulty === 'super_hard';
    const isHard = st.level.difficulty === 'hard';
    const plaqueMeta = isSuperHard
      ? { id: 'intro_plaque_super_blue' as BrimSpriteId, cx: 0.467, cy: 0.607, bodyHFrac: 0.745, textPadX: 0.22 }
      : isHard
        ? { id: 'intro_plaque_hard_coral' as BrimSpriteId, cx: 0.487, cy: 0.512, bodyHFrac: 0.925, textPadX: 0.22 }
        : { id: 'hud_bplus_level_pebble' as BrimSpriteId, cx: 0.498, cy: 0.513, bodyHFrac: 0.942, textPadX: 0.16 };
    const plaqueAsp = this.kit.aspect(plaqueMeta.id);
    const targetBodyH = 30.5 * s;
    const rawLvH = targetBodyH / plaqueMeta.bodyHFrac;
    // Preserve 100% native sprite aspect ratio (ZERO horizontal squashing!)
    const lvW = Math.min(72 * s, rawLvH * plaqueAsp);
    const lvH = lvW / plaqueAsp;
    const bodyH = lvH * plaqueMeta.bodyHFrac;
    const lvCx = lvX + lvW * 0.5;
    // Align the visual pill body's midline with `cy` so protruding ornaments (crown!) rise cleanly above the row!
    const lvCy = cy - (plaqueMeta.cy - 0.5) * lvH + bob1;
    const plaqueIntroPop =
      (isHard || isSuperHard) && this.intro.phase === 'enter'
        ? 0.82 + 0.18 * easeOutBack(Math.min(1, this.intro.totalT / 0.34), 1.8)
        : 1;
    ctx.save();
    ctx.shadowColor = 'rgba(42, 96, 134, 0.18)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2.5;
    ctx.translate(lvCx, lvCy);
    ctx.rotate(0.032);
    ctx.scale(plaqueIntroPop, plaqueIntroPop);
    this.kit.draw(ctx, plaqueMeta.id, -lvW * 0.5, -lvH * 0.5, lvW, lvH);
    ctx.shadowColor = 'transparent';
    drawRoundedText(
      ctx,
      lvText,
      (plaqueMeta.cx - 0.5) * lvW,
      (plaqueMeta.cy - 0.5) * lvH,
      {
        weight: 900,
        size: Math.max(11.2, Math.min(13.2 * s, bodyH * 0.44)),
        color: isHard || isSuperHard ? '#fffef8' : '#5a3d29',
        maxWidth: lvW * (1 - plaqueMeta.textPadX),
      },
    );
    ctx.restore();

    const goalsStartX = lvX + lvW + 10 * s;
    const availW = Math.max(120, barLeft + barW - goalsStartX);
    const cardGap = 11 * s;

    if (useModeB) {
      // Mode B+ Lively Bespoke NB3 Peach-Coral & Seafoam-Mint Order Cards (locked native ratios!)
      // Other dishes have their own compact slots, so a delivery or undo never relocates a target.
      const pair = st.level.quotas.slice(0, 2);
      const sprites: [BrimSpriteId, BrimSpriteId] = ['hud_bplus_order_coral', 'hud_bplus_goal_mint'];
      const asp0 = this.kit.aspect(sprites[0]);
      const asp1 = this.kit.aspect(sprites[1]);
      const cardH = Math.min(47 * s, (availW - cardGap) / (asp0 + asp1));
      const widths = [cardH * asp0, cardH * asp1];
      const totalPairW = widths[0] + cardGap + widths[1];
      const startX = goalsStartX + Math.max(0, (availW - totalPairW) * 0.5);
      this.primaryGoalCenter = [startX + totalPairW * 0.5, cy];

      this.lastStarTrackGeom = null;
      let curX = startX;
      for (let i = 0; i < pair.length; i++) {
        const q = pair[i];
        const cardW = widths[i];
        const realDone = Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0);
        const qDone = Math.min(q.need, this.motion.getDisplayedSkuDone(q.sku, realDone));
        const cardBounceT = this.motion.getSkuCardBounce(q.sku);
        const cardWave = cardBounceT < 1 ? jellyWave(cardBounceT, 2.3, 4.4) : 0;
        const popSc = 1 + cardWave * 0.18;
        const cardCx = curX + cardW * 0.5;
        const cardCy = cy + (i === 0 ? -0.5 + bob2 : 1.0 + bob3);
        const tilt = i === 0 ? -0.022 : 0.024;

        const slotReveal = this.intro.getHudSlotReveal(`sku:${q.sku}`);
        ctx.save();
        ctx.translate(cardCx, cardCy);
        ctx.rotate(tilt);
        ctx.scale(1 + cardWave * 0.11, 1 - cardWave * 0.13);
        ctx.shadowColor = 'rgba(38, 92, 128, 0.20)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        this.kit.draw(ctx, sprites[i], -cardW * 0.5, -cardH * 0.5, cardW, cardH);
        ctx.shadowColor = 'transparent';

        if (slotReveal < 0.99) {
          this.drawWaitingGoalDashedInset(ctx, cardW, cardH, 1 - slotReveal, t);
        }

        if (slotReveal > 0.01) {
          const revScale = 0.84 + 0.16 * easeOutBack(slotReveal, 1.3);
          ctx.save();
          ctx.globalAlpha *= slotReveal;
          ctx.scale(revScale, revScale);

          const tx = 13 * s;
          drawRoundedText(ctx, `${qDone} / ${q.need}`, tx, -6.5 * s, {
            weight: 900,
            size: 16 * s * (1 + Math.max(0, cardWave) * 0.18),
            color: qDone >= q.need ? '#209884' : '#5a3d29',
            strokeColor: '#fffdf4',
            strokeWidth: 2.2,
          });

          const dotPops = Array.from({ length: Math.min(5, q.need) }, (_, d) => this.motion.getSkuDotPop(q.sku, d));
          this.drawNb3StampDots(ctx, tx, 10.5 * s, q.need, qDone, 11.5 * s, 4.2 * s, dotPops);

          // Generous 41px NB3 drink/dessert POPPING OUT past the left shoulder with breeze sway!
          ctx.save();
          ctx.translate(-cardW * 0.5 + 11 * s, -2.5 * s);
          ctx.rotate((i === 0 ? -0.10 : 0.08) + iconSway);
          ctx.shadowColor = 'rgba(72, 46, 26, 0.22)';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;
          this.drawSkuPortrait(ctx, q.sku, 0, 0, 41 * s * popSc);
          ctx.restore();

          // Twinkling painted star charm on upper-right curve
          ctx.save();
          ctx.globalAlpha *= sparklePulse;
          this.kit.drawContain(ctx, 'vfx_pt_star_gold', cardW * 0.44, -cardH * 0.36, 11 * s, 11 * s);
          ctx.restore();
          ctx.restore();
        }
        ctx.restore();

        this.goalChipCenters[q.sku] = [cardCx, cardCy];
        hits.push({
          id: 'goal_tip',
          x: curX - 4,
          y: cardCy - cardH * 0.5 - 4,
          w: cardW + 8,
          h: cardH + 8,
          payload: `sku:${q.sku}`,
        });
        curX += cardW + cardGap;
      }
    } else if (hasCoolers) {
      // Mode A+ Bespoke NB3 Mint Wave Cup Card + Golden Sand Wave Cooler Card (100% locked native ratios!)
      const mintAsp = this.kit.aspect('hud_bplus_goal_mint');
      const yelAsp = this.kit.aspect('hud_bplus_goal_yellow');
      const cardH = Math.min(48.5 * s, (availW - cardGap) / (mintAsp + yelAsp));
      const leftW = cardH * mintAsp;
      const rightW = cardH * yelAsp;
      const totalPairW = leftW + cardGap + rightW;
      const lx = goalsStartX + Math.max(0, (availW - totalPairW) * 0.5);

      // ── Left Card: Bespoke Hand-Painted Mint Wave Cup Goal (Smooth Spring Bar + Star Milestone Pops!) ──
      const lCx = lx + leftW * 0.5;
      const lCy = cy - 0.5 + bob2;
      const dispDone = this.motion.getDisplayedGoalDone(doneAll);
      const smoothFrac = Math.max(0, Math.min(1, this.motion.goalFrac.value));
      const trailFrac = Math.max(0, Math.min(1, this.motion.goalTrailFrac));
      const gWave = this.motion.goalCardBounceT < 1 ? jellyWave(this.motion.goalCardBounceT, 2.3, 4.4) : 0;
      const numPop = this.motion.goalNumberPopT < 1 ? 1 + Math.max(0, jellyWave(this.motion.goalNumberPopT, 2.0, 4.2)) * 0.24 : 1;

      const primReveal = this.intro.getHudSlotReveal('primary');
      ctx.save();
      ctx.translate(lCx, lCy);
      ctx.rotate(-0.018);
      ctx.scale(1 + gWave * 0.11, 1 - gWave * 0.13);
      ctx.shadowColor = 'rgba(38, 92, 128, 0.20)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      this.kit.draw(ctx, 'hud_bplus_goal_mint', -leftW * 0.5, -cardH * 0.5, leftW, cardH);
      ctx.shadowColor = 'transparent';

      if (primReveal < 0.99) {
        this.drawWaitingGoalDashedInset(ctx, leftW, cardH, 1 - primReveal, t);
      }

      const pX = -leftW * 0.5 + 34 * s;
      const pW = leftW - 44 * s;
      const progY = 4.5 * s;
      const progH = 11.5 * s;
      this.lastStarTrackGeom = { x: lCx + pX, y: lCy + progY + progH * 0.5, w: pW };

      if (primReveal > 0.01) {
        const revScale = 0.84 + 0.16 * easeOutBack(primReveal, 1.3);
        ctx.save();
        ctx.globalAlpha *= primReveal;
        ctx.scale(revScale, revScale);

        drawRoundedText(ctx, `${dispDone} / ${needAll}`, pX + pW * 0.5, -8.5 * s, {
          weight: 900,
          size: 16 * s * numPop,
          color: dispDone >= needAll ? '#1d9680' : '#5a3d29',
          strokeColor: '#fffdf4',
          strokeWidth: 2.2,
        });

        this.drawNb3ProgressTrack(ctx, pX, progY, pW, progH, smoothFrac, trailFrac);

        // Generous 50x42px 6-Pack Tray Goal Icon POPPING OUT over the upper-left curve!
        ctx.save();
        ctx.translate(-leftW * 0.5 + 14.5 * s, -2 * s);
        ctx.rotate(-0.07 + iconSway + gWave * 0.22);
        ctx.scale(1 + Math.max(0, gWave) * 0.22, 1 + Math.max(0, gWave) * 0.22);
        ctx.shadowColor = 'rgba(72, 46, 26, 0.22)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        this.kit.drawContain(ctx, 'icon_goal_cocktail', 0, 0, 46 * s, 38 * s);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha *= sparklePulse;
        this.kit.drawContain(ctx, 'vfx_pt_star_gold', -leftW * 0.5 + 27 * s, -cardH * 0.40, 10 * s, 10 * s);
        ctx.restore();
        ctx.restore();
      }
      ctx.restore();

      this.primaryGoalCenter = [lCx, lCy];
      for (const q of st.level.quotas) {
        this.goalChipCenters[q.sku] = this.primaryGoalCenter;
      }
      hits.push({
        id: 'goal_tip',
        x: lx - 4,
        y: lCy - cardH * 0.5 - 4,
        w: leftW + 8,
        h: cardH + 8,
        payload: 'pack',
      });

      // ── Right Card: Bespoke Hand-Painted Golden Sand Wave Cooler Goal (Q-bouncy Arrival + Check Slam!) ──
      const rx = lx + leftW + cardGap;
      const rCx = rx + rightW * 0.5;
      const rCy = cy + 1.0 + bob3;
      const totalCoolers = Math.max(1, st.initialBoxes);
      const realOpened = Math.max(0, totalCoolers - st.snap.boxesLeft);
      const openedCoolers = this.motion.getDisplayedCoolersOpened(realOpened);
      const cWave = this.motion.coolerCardBounceT < 1 ? jellyWave(this.motion.coolerCardBounceT, 2.3, 4.4) : 0;
      const coolerReveal = this.intro.getHudSlotReveal('cooler');
      this.coolerGoalCenter = [rCx, rCy];

      ctx.save();
      ctx.translate(rCx, rCy);
      ctx.rotate(0.024 + cWave * 0.08);
      ctx.scale(1 + cWave * 0.12, 1 - cWave * 0.14);
      ctx.shadowColor = 'rgba(38, 92, 128, 0.20)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      this.kit.draw(ctx, 'hud_bplus_goal_yellow', -rightW * 0.5, -cardH * 0.5, rightW, cardH);
      ctx.shadowColor = 'transparent';

      if (coolerReveal < 0.99) {
        this.drawWaitingGoalDashedInset(ctx, rightW, cardH, 1 - coolerReveal, t + 1.2);
      }

      if (coolerReveal > 0.01) {
        const revScale = 0.84 + 0.16 * easeOutBack(coolerReveal, 1.3);
        ctx.save();
        ctx.globalAlpha *= coolerReveal;
        ctx.scale(revScale, revScale);

        const rTx = 12 * s;
        drawRoundedText(ctx, `${openedCoolers} / ${totalCoolers}`, rTx, -7.5 * s, {
          weight: 900,
          size: 16 * s * (1 + Math.max(0, cWave) * 0.18),
          color: openedCoolers >= totalCoolers ? '#1d9680' : '#5a3d29',
          strokeColor: '#fffdf4',
          strokeWidth: 2.2,
        });

        this.drawNb3StampDots(
          ctx,
          rTx,
          10.5 * s,
          Math.min(4, totalCoolers),
          openedCoolers,
          12.2 * s,
          4.4 * s,
          this.motion.coolerDotPopT,
        );

        // Generous 38x32px Beach Cooler POPPING OUT past the left shoulder with playful tilt!
        ctx.save();
        ctx.translate(-rightW * 0.5 + 9 * s, -4 * s);
        ctx.rotate(0.095 - iconSway - cWave * 0.26);
        ctx.scale(1 + Math.max(0, cWave) * 0.22, 1 + Math.max(0, cWave) * 0.22);
        ctx.shadowColor = 'rgba(72, 46, 26, 0.22)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        this.kit.drawContain(ctx, 'icon_goal_cooler', 0, 0, 42 * s, 32 * s);
        ctx.restore();
        ctx.restore();
      }
      ctx.restore();
      hits.push({
        id: 'goal_tip',
        x: rx - 4,
        y: rCy - cardH * 0.5 - 4,
        w: rightW + 8,
        h: cardH + 8,
        payload: 'cooler',
      });
    } else {
      // Single-Goal Lively Mint Wave Card (FTUE Lv.1 / 0 coolers) using smooth spring progress!
      const mintAsp = this.kit.aspect('hud_bplus_goal_mint');
      const singleH = Math.min(50 * s, (availW - 8) / mintAsp);
      const singleW = singleH * mintAsp;
      const sx = goalsStartX + (availW - singleW) * 0.5;
      const sCx = sx + singleW * 0.5;
      const sCy = cy + bob2;
      const dispDone = this.motion.getDisplayedGoalDone(doneAll);
      const smoothFrac = Math.max(0, Math.min(1, this.motion.goalFrac.value));
      const trailFrac = Math.max(0, Math.min(1, this.motion.goalTrailFrac));
      const gWave = this.motion.goalCardBounceT < 1 ? jellyWave(this.motion.goalCardBounceT, 2.3, 4.4) : 0;
      const numPop = this.motion.goalNumberPopT < 1 ? 1 + Math.max(0, jellyWave(this.motion.goalNumberPopT, 2.0, 4.2)) * 0.24 : 1;

      const singleReveal = this.intro.getHudSlotReveal('primary');
      ctx.save();
      ctx.translate(sCx, sCy);
      ctx.rotate(-0.015);
      ctx.scale(1 + gWave * 0.11, 1 - gWave * 0.13);
      ctx.shadowColor = 'rgba(38, 92, 128, 0.20)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      this.kit.draw(ctx, 'hud_bplus_goal_mint', -singleW * 0.5, -singleH * 0.5, singleW, singleH);
      ctx.shadowColor = 'transparent';

      if (singleReveal < 0.99) {
        this.drawWaitingGoalDashedInset(ctx, singleW, singleH, 1 - singleReveal, t);
      }

      const pX = -singleW * 0.5 + 34 * s;
      const pW = singleW - 45 * s;
      this.lastStarTrackGeom = { x: sCx + pX, y: sCy + 4.5 * s + 5.75 * s, w: pW };

      if (singleReveal > 0.01) {
        const revScale = 0.84 + 0.16 * easeOutBack(singleReveal, 1.3);
        ctx.save();
        ctx.globalAlpha *= singleReveal;
        ctx.scale(revScale, revScale);

        drawRoundedText(ctx, `打包  ${dispDone} / ${needAll}`, pX + pW * 0.5, -8.5 * s, {
          weight: 900,
          size: 14.8 * s * numPop,
          color: dispDone >= needAll ? '#1d9680' : '#5a3d29',
          strokeColor: '#fffdf4',
          strokeWidth: 2.2,
        });

        this.drawNb3ProgressTrack(ctx, pX, 4.5 * s, pW, 11.5 * s, smoothFrac, trailFrac);

        // Overflowing 52x42px 6-Pack Tray Goal Icon seated playfully on the left curve!
        ctx.save();
        ctx.translate(-singleW * 0.5 + 12 * s, -2 * s);
        ctx.rotate(-0.07 + iconSway + gWave * 0.22);
        ctx.scale(1 + Math.max(0, gWave) * 0.22, 1 + Math.max(0, gWave) * 0.22);
        ctx.shadowColor = 'rgba(72, 46, 26, 0.22)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        this.kit.drawContain(ctx, 'icon_goal_cocktail', 0, 0, 52 * s, 42 * s);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha *= sparklePulse;
        this.kit.drawContain(ctx, 'vfx_pt_star_gold', -singleW * 0.5 + 27 * s, -singleH * 0.40, 10 * s, 10 * s);
        ctx.restore();
        ctx.restore();
      }
      ctx.restore();

      this.primaryGoalCenter = [sCx, sCy];
      for (const q of st.level.quotas) {
        this.goalChipCenters[q.sku] = this.primaryGoalCenter;
      }
      hits.push({
        id: 'goal_tip',
        x: sx - 4,
        y: sCy - singleH * 0.5 - 4,
        w: singleW + 8,
        h: singleH + 8,
        payload: 'pack',
      });
    }
  }

  /** Renders a concise, ACNH-styled interactive Goal Tips popover with colored & gently Q-bouncing rich-text keywords! */
  private drawGoalTipPopover(
    ctx: CanvasRenderingContext2D,
    W: number,
    _H: number,
    st: HudRenderState,
    hits: HitRegion[],
  ): void {
    const tip = this.goalTip;
    if (!tip) return;

    const enterE = easeOutBack(tip.enterT, 1.45);
    const exitE = tip.exiting ? easeOutCubic(tip.exitT) : 0;
    const alpha = Math.min(1, tip.enterT / 0.35) * (1 - exitE);
    if (alpha <= 0.01) return;

    const s = Math.max(0.88, Math.min(1.06, W / 390));
    const padX = Math.max(12, W * 0.032);
    const cardW = Math.min(W - padX * 2, 308 * s);
    const cardH = Math.round(80 * s);

    // Resolve live anchor coordinate (tracks gentle HUD bobbing cleanly!)
    const [liveAx, liveAy] = this.resolveGoalTipAnchor(tip.kind);
    const topY = Math.max(this.goalHudBottomY + 10 * s, liveAy + 8 * s);
    const cardX = Math.max(padX, Math.min(W - padX - cardW, liveAx - cardW * 0.5));
    const pointerX = Math.max(cardX + 24 * s, Math.min(cardX + cardW - 24 * s, liveAx));

    // Build concise domain-specific rich-text copy + progress pill + palette
    const totalNeed = Math.max(1, st.level.quotas.reduce((acc, q) => acc + q.need, 0));
    const totalDone = Math.min(
      totalNeed,
      st.level.quotas.reduce((acc, q) => acc + Math.min(q.need, st.snap.quotaDone[q.sku] ?? 0), 0),
    );
    const totalCoolers = Math.max(1, st.initialBoxes);
    const openedCoolers = Math.max(0, totalCoolers - st.snap.boxesLeft);

    let title = '打包目标';
    let badgeText = `${this.motion.getDisplayedGoalDone(totalDone)}/${totalNeed} 盒`;
    let richCopy = '上下左右同款凑满{amber:6 份}打包一盒。\n只算{teal:订单还需要的}餐品哦！';
    let waveCol = '#c8f0e6';
    let borderCol = '#7fd2c0';
    let badgeBg = '#24b49f';
    let wellBg = '#e4f8f3';
    let iconMode: { type: 'sprite'; id: BrimSpriteId } | { type: 'sku'; sku: SkuId } | { type: 'hourglass' } = {
      type: 'sprite',
      id: 'icon_goal_cocktail',
    };

    if (tip.kind === 'cooler') {
      title = '绑带海滩冰桶';
      badgeText = `${this.motion.getDisplayedCoolersOpened(openedCoolers)}/${totalCoolers} 个`;
      richCopy = '在冰桶{teal:上下左右}打包，\n每次{coral:解开一层绑带}，斜角不算。';
      waveCol = '#fae8b6';
      borderCol = '#e7b848';
      badgeBg = '#e49a22';
      wellBg = '#fcf2d8';
      iconMode = { type: 'sprite', id: 'icon_goal_cooler' };
    } else if (tip.kind === 'stars') {
      const { par2, par3 } = getStarTargets(st.level);
      title = '通关星级';
      badgeText = `已用 ${st.snap.moves} 步`;
      richCopy = `{amber:${par3} 步}内三星，{teal:${par2} 步}内两星。\n只算放盘，超过也能通关！`;
      iconMode = { type: 'sprite', id: 'icon_star_filled' };
      wellBg = '#fcf2d8';
    } else if (tip.kind === 'moves') {
      const ml = this.computeMoveLimit(st.level, st.snap);
      const rem = ml?.remaining ?? 0;
      title = '限定步数';
      badgeText = `剩 ${rem} 步`;
      richCopy = `还剩{coral:${rem}个托盘}，本关可自由撤回。\n完成订单后还要{teal:清空桌面}哦！`;
      waveCol = '#fccdc2';
      borderCol = '#ee7b6a';
      badgeBg = '#e45848';
      wellBg = '#fde8e2';
      iconMode = { type: 'hourglass' };
    } else if (tip.kind.startsWith('sku:')) {
      const sku = tip.kind.slice(4) as SkuId;
      const meta = SKU_BY_ID[sku];
      const q = st.level.quotas.find((it) => it.sku === sku);
      const need = q?.need ?? 1;
      const done = Math.min(need, st.snap.quotaDone[sku] ?? 0);
      const name = meta?.name ?? '特色点单';
      title = `${name}点单`;
      const shown = this.motion.getDisplayedSkuDone(sku, done);
      badgeText = `${shown}/${need} 盒`;
      richCopy = shown === need
        ? '这份订单{teal:已完成}！再打包同款\n能得分，但不会增加订单进度。'
        : `同款上下左右相邻，{amber:6 份}装一盒。\n这份订单还需要{teal:${need - shown} 盒}。`;
      waveCol = '#fddad0';
      borderCol = '#f09b84';
      badgeBg = '#e36e54';
      wellBg = '#feebe5';
      iconMode = { type: 'sku', sku };
    }

    const r = 18 * s;
    const sc = (0.78 + 0.22 * enterE) * (1 - exitE * 0.08);
    const liftY = -exitE * 8 * s;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(pointerX, topY + liftY);
    ctx.scale(sc, sc);
    ctx.translate(-pointerX, -topY);

    // Drop shadow + matte cream body + upward speech pointer triangle
    ctx.save();
    ctx.shadowColor = 'rgba(42, 78, 102, 0.24)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, cardX, topY, cardW, cardH, r);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.restore();

    // Clipped pastel coastal bottom wave inside tip card
    ctx.save();
    roundRectPath(ctx, cardX, topY, cardW, cardH, r);
    ctx.clip();
    ctx.fillStyle = waveCol;
    const wy = topY + cardH * 0.80;
    ctx.beginPath();
    ctx.moveTo(cardX - 4, wy);
    ctx.bezierCurveTo(
      cardX + cardW * 0.30,
      wy - 5 * s,
      cardX + cardW * 0.70,
      wy + 5 * s,
      cardX + cardW + 4,
      wy - 2 * s,
    );
    ctx.lineTo(cardX + cardW + 4, topY + cardH + 4);
    ctx.lineTo(cardX - 4, topY + cardH + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp warm pastel rim border
    roundRectPath(ctx, cardX, topY, cardW, cardH, r);
    ctx.lineWidth = 2.2 * s;
    ctx.strokeStyle = borderCol;
    ctx.stroke();

    // Clean upward cream speech pointer sitting seamlessly atop the border!
    const ptrW = 14 * s;
    const ptrH = 9 * s;
    ctx.beginPath();
    ctx.moveTo(pointerX - ptrW * 0.5, topY + 1.5);
    ctx.quadraticCurveTo(pointerX, topY - ptrH * 1.15, pointerX, topY - ptrH);
    ctx.quadraticCurveTo(pointerX, topY - ptrH * 1.15, pointerX + ptrW * 0.5, topY + 1.5);
    ctx.closePath();
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pointerX - ptrW * 0.5, topY + 0.5);
    ctx.lineTo(pointerX, topY - ptrH);
    ctx.lineTo(pointerX + ptrW * 0.5, topY + 0.5);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2 * s;
    ctx.strokeStyle = borderCol;
    ctx.stroke();

    // Left soft circular emblem well + miniature icon
    const wellR = 23 * s;
    const wellCx = cardX + 12 * s + wellR;
    const wellCy = topY + cardH * 0.47;
    ctx.fillStyle = wellBg;
    ctx.beginPath();
    ctx.arc(wellCx, wellCy, wellR, 0, Math.PI * 2);
    ctx.fill();

    if (iconMode.type === 'sprite') {
      this.kit.drawContain(ctx, iconMode.id, wellCx, wellCy, 36 * s, 32 * s);
    } else if (iconMode.type === 'sku') {
      this.drawSkuPortrait(ctx, iconMode.sku, wellCx, wellCy, 36 * s);
    } else {
      const hr = 11 * s;
      ctx.fillStyle = '#ee6656';
      ctx.beginPath();
      ctx.arc(wellCx, wellCy, hr + 4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf5';
      ctx.beginPath();
      ctx.moveTo(wellCx - hr * 0.55, wellCy - hr * 0.55);
      ctx.lineTo(wellCx + hr * 0.55, wellCy - hr * 0.55);
      ctx.lineTo(wellCx, wellCy);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(wellCx - hr * 0.55, wellCy + hr * 0.55);
      ctx.lineTo(wellCx + hr * 0.55, wellCy + hr * 0.55);
      ctx.lineTo(wellCx, wellCy);
      ctx.closePath();
      ctx.fill();
    }

    // Top row: crisp title + compact progress pill
    const textX = wellCx + wellR + 10 * s;
    const textW = cardX + cardW - textX - 12 * s;
    const titleY = topY + 19 * s;
    drawRoundedText(ctx, title, textX, titleY, {
      weight: 900,
      size: 13.5 * s,
      color: '#5a3d29',
      align: 'left',
      maxWidth: textW - 64 * s,
    });

    const pillW = 58 * s;
    const pillH = 19 * s;
    const pillX = cardX + cardW - 11 * s - pillW;
    const pillY = titleY - pillH * 0.5;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    drawRoundedText(ctx, badgeText, pillX + pillW * 0.5, titleY, {
      weight: 900,
      size: 10.6 * s,
      color: '#fffef8',
    });

    // Concise 2-line rich-text rule explanation with colored keywords + subtle looping Q-弹 bounce!
    drawRichText(ctx, richCopy, textX, topY + cardH * 0.62, {
      size: 11.4 * s,
      weight: 800,
      keywordWeight: 900,
      baseColor: '#664935',
      align: 'left',
      valign: 'middle',
      maxWidth: textW,
      lineHeight: 15.6 * s,
      maxLines: 2,
      clock: st.clock,
      keywordHaloColor: 'rgba(255, 253, 245, 0.72)',
    });

    ctx.restore();

    if (!tip.exiting) {
      hits.push({
        id: 'dismiss_goal_tip',
        x: cardX,
        y: topY - ptrH,
        w: cardW,
        h: cardH + ptrH,
      });
    }
  }

  /** Renders the crisp ACNH dashed waiting-socket state inside top goal islands while opening tokens are en route! */
  private drawWaitingGoalDashedInset(
    ctx: CanvasRenderingContext2D,
    cardW: number,
    cardH: number,
    alpha: number,
    clock: number,
  ): void {
    if (alpha <= 0.01) return;
    const padX = Math.max(7, cardW * 0.075);
    const padY = Math.max(6, cardH * 0.14);
    const iw = cardW - padX * 2;
    const ih = cardH - padY * 2 - 4;
    const pulse = 0.65 + 0.35 * Math.sin(clock * 4.8);
    ctx.save();
    ctx.globalAlpha *= alpha * (0.68 + 0.28 * pulse);
    ctx.strokeStyle = '#c8aa80';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -clock * 10;
    roundRectPath(ctx, -iw * 0.5, -ih * 0.5 - 2, iw, ih, ih * 0.46);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // ── U03A: On-Board FTUE Glowing Target Slot + Animated Dashed Drag Arc (faded smoothly, narrator is in NarratorOverlay!) ──
  private drawFtueBoardGuide(
    ctx: CanvasRenderingContext2D,
    st: HudRenderState,
    alpha: number,
  ): void {
    const tut = st.tutorial;
    if (!tut) return;
    if (tut.targetRect) {
      const [rx, ry, rw, rh] = this.toUiRect(tut.targetRect);
      const pulse = 1 + Math.sin(tut.clock * 5.2) * 0.035;
      const pad = 8;
      const fw = (rw + pad * 2) * pulse;
      const fh = (rh + pad * 2) * pulse;
      this.kit.draw(ctx, 'ftue_slot_glow_frame', rx + rw * 0.5 - fw * 0.5, ry + rh * 0.5 - fh * 0.5, fw, fh, alpha);
    }
    if (tut.fromPt && tut.toPt) {
      this.drawDragArcGuide(ctx, this.toUiPt(tut.fromPt), this.toUiPt(tut.toPt), tut.clock, alpha);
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
