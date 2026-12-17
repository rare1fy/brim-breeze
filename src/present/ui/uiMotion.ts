// 《满杯海风》 (Brim & Breeze) Cozy Q-Bouncy Spring & UI Motion Controller
// Provides tactile, playful, decompressing Nintendo/ACNH-grade motion for every UI element:
// - 2nd-order damped spring physics for progress bars (smooth elastic grow/shrink + luminous catch-up trail!)
// - Marshmallow press-squish & underdamped spring rebound for EVERY interactive button
// - Elastic pop-in choreography for ALL modals (Pause, Victory, Rescue, Map, Book, Daily, Leaderboard, Jukebox)
// - Goal-arrival card squish, star-milestone pop + mini HUD sparkle bursts, animated stamp dots, and smooth toggles!

import { dailyProgress, daysInMonth } from './dailyCalendar';
import type { ShopPanel } from '../../core/shop';
import type { SkuId } from '../../core/skus';
import type { UiScreenId } from './metaScreens';

/** Classic cute elastic pop-in with gentle overshoot (0 -> ~1.06 -> 1.0). */
export function easeOutBack(t: number, overshoot = 1.65): number {
  const u = Math.max(0, Math.min(1, t));
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + overshoot * Math.pow(u - 1, 2);
}

/** Crisp smooth cubic ease-out. */
export function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 3);
}

/** Smooth quartic ease-out (ideal for rolling score counters). */
export function easeOutQuart(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 4);
}

/** Underdamped Q-bouncy jelly wave (0 -> 1 over duration, returns signed oscillation decaying cleanly to 0). */
export function jellyWave(t: number, freq = 2.4, decay = 4.6): number {
  if (t <= 0 || t >= 1) return 0;
  return Math.sin(t * Math.PI * freq) * Math.exp(-t * decay);
}

/** Computes volume-preserving squash-and-stretch (sx, sy) from a scalar impulse (-1..+1). */
export function squashScale(impulse: number): [number, number] {
  const sx = 1 + impulse;
  const sy = Math.max(0.72, 1 - impulse * 1.12);
  return [sx, sy];
}

/** 2nd-order damped spring scalar for buttery progress bars, toggles, and sliders! */
export class SpringScalar {
  value: number;
  velocity = 0;
  target: number;
  private readonly stiffness: number;
  private readonly damping: number;

  constructor(initial: number, stiffness = 175, damping = 18) {
    this.value = initial;
    this.target = initial;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  snap(v: number): void {
    this.value = v;
    this.target = v;
    this.velocity = 0;
  }

  setTarget(v: number): void {
    this.target = v;
  }

  impulse(v: number): void {
    this.velocity += v;
  }

  step(dt: number): boolean {
    const cdt = Math.min(0.033, Math.max(0.001, dt));
    const disp = this.target - this.value;
    if (Math.abs(disp) < 0.0005 && Math.abs(this.velocity) < 0.0005) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    const force = disp * this.stiffness - this.velocity * this.damping;
    this.velocity += force * cdt;
    this.value += this.velocity * cdt;
    return true;
  }

  isMoving(): boolean {
    return Math.abs(this.target - this.value) >= 0.0005 || Math.abs(this.velocity) >= 0.0005;
  }
}

export interface HudSparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  t: number;
  dur: number;
}

interface ButtonAnim {
  pressed: boolean;
  pressAmt: number; // 0..1 smooth marshmallow squish when held
  bounceT: number; // 0..1 spring rebound after release/tap (1 = idle)
}

type Preview = Pick<ShopPanel, 'page' | 'selection' | 'style' | 'catalog'>;

export class ShopMotion {
  private current?: Preview;
  outgoing?: Preview;
  // First replace the part while keeping the lens still. Only then pan in:
  // moving a camera behind a frozen outgoing image doubles every edge.
  private previewTime = .28;
  get scene() { return Math.min(1, this.previewTime / .15); }
  get camera() { return Math.max(0, (this.previewTime - .15) / .13); }
  sheet = 1;
  item = 1;

  step(dt: number, panel?: Preview) {
    const last = this.current;
    if (!panel || panel.page === 'intro') {
      this.current = this.outgoing = undefined;
      this.previewTime = .28;
      this.sheet = this.item = 1;
      return;
    }
    const { page, selection, style, catalog } = panel;
    const build = page === 'build';
    const wasBuild = last?.page === 'build';
    const switched = build && wasBuild && (selection !== last.selection || catalog !== last.catalog);
    const changed = last && (build !== wasBuild || (build && (selection !== last.selection || style !== last.style)));
    this.previewTime = changed ? 0 : Math.min(.28, this.previewTime + dt);
    this.sheet = build && last && !wasBuild ? 0 : Math.min(1, this.sheet + dt / .26);
    this.item = switched ? 0 : Math.min(1, this.item + dt / .19);
    if (switched) this.outgoing = last;
    if (!build || this.item >= 1) this.outgoing = undefined;
    if (changed || !last || last.page !== page || switched)
      this.current = { page, selection, style, catalog };
  }
}

export class UiMotionController {
  readonly shop = new ShopMotion();
  // Smooth spring progress for primary Goal Bar (Mode A+ / FTUE)
  readonly goalFrac = new SpringScalar(0, 155, 16.5);
  goalTrailFrac = 0; // Luminous trailing surge bar
  goalCardBounceT = 1; // 0..1 marshmallow squish on flying pill arrival
  goalNumberPopT = 1; // 0..1 crisp counter number pop

  // Displayed vs real pending counters (synchronized with flying pill arrival so UI ticks on impact!)
  private pendingPackHold = 0;
  private pendingCoolerHold = 0;
  private pendingSkuHold: Partial<Record<SkuId, number>> = {};

  // Per-star milestone pop timers on the Mode A+ progress bar ([0.36, 0.67, 0.96])
  readonly starPopT = [1, 1, 1];
  private prevStarLit = [false, false, false];
  readonly starThresholds = [0.36, 0.67, 0.96] as const;

  // Cooler card & stamp dot slam timers
  coolerCardBounceT = 1;
  readonly coolerDotPopT = [1, 1, 1, 1, 1];
  private prevCoolersOpened = 0;

  // Order detail bounces
  private readonly skuCardBounceT: Partial<Record<SkuId, number>> = {};
  private readonly prevSkuDone: Partial<Record<SkuId, number>> = {};

  // Smooth spring sliders & toggle switches (U13 Pause / Settings + U09 Daily progress)
  readonly bgmBar = new SpringScalar(0.8, 220, 22);
  readonly sfxBar = new SpringScalar(1.0, 220, 22);
  readonly hapticsToggle = new SpringScalar(1, 240, 20);
  readonly chestBar = new SpringScalar(0, 158, 20);
  readonly dailyBar = new SpringScalar(0, 140, 16);
  readonly projectBar = new SpringScalar(0, 190, 23);

  // Modal entrance choreography (0 -> 1 over ~0.38s)
  private lastScreen: UiScreenId = 'splash';
  modalOpenT = 1;

  // Per-button marshmallow press squish & spring rebound
  private readonly buttons = new Map<string, ButtonAnim>();
  private activePressedKey: string | null = null;

  // Lightweight local HUD sparkle bursts (e.g. star threshold pop on goal track!)
  readonly sparkles: HudSparkle[] = [];

  /** Optional audio hook fired right when a gameplay goal star milestone (1, 2, or 3) illuminates! */
  onStarLit?: (starIdx: 1 | 2 | 3) => void;

  // Tool count change pop timers (undo, smash, reroll, clearCol)
  private readonly prevToolCounts: Record<string, number> = {};
  private readonly toolBadgePopT: Record<string, number> = {};

  private levelIdTracked = -1;

  /** Hard-resets gameplay progress springs cleanly when loading a new level or jumping screens in QA. */
  resetForLevel(levelId: number, initialFrac = 0, initialCoolersOpened = 0): void {
    this.levelIdTracked = levelId;
    this.goalFrac.snap(initialFrac);
    this.goalTrailFrac = initialFrac;
    this.goalCardBounceT = 1;
    this.goalNumberPopT = 1;
    this.coolerCardBounceT = 1;
    this.pendingPackHold = 0;
    this.pendingCoolerHold = 0;
    this.pendingSkuHold = {};
    this.prevCoolersOpened = initialCoolersOpened;
    for (let i = 0; i < 3; i++) {
      this.starPopT[i] = 1;
      this.prevStarLit[i] = initialFrac >= this.starThresholds[i] - 0.01;
    }
    for (let i = 0; i < this.coolerDotPopT.length; i++) this.coolerDotPopT[i] = 1;
    for (const k of Object.keys(this.skuCardBounceT) as SkuId[]) delete this.skuCardBounceT[k];
    for (const k of Object.keys(this.prevSkuDone) as SkuId[]) delete this.prevSkuDone[k];
    this.sparkles.length = 0;
  }

  readonly capture = __DEV__ ? {
    /** Instantly finishes modal/bar springs (used by deterministic QA screen jumps so screenshots are settled!). */
    snapAll: (screen: UiScreenId, goalFrac?: number, dailyFrac?: number): void => {
      this.lastScreen = screen;
      this.modalOpenT = 1;
      this.pendingPackHold = 0;
      this.pendingCoolerHold = 0;
      this.pendingSkuHold = {};
      if (goalFrac !== undefined) {
        this.goalFrac.snap(goalFrac);
        this.goalTrailFrac = goalFrac;
        for (let i = 0; i < 3; i++) {
          this.prevStarLit[i] = goalFrac >= this.starThresholds[i] - 0.01;
          this.starPopT[i] = 1;
        }
      }
      if (dailyFrac !== undefined) {
        this.dailyBar.snap(dailyFrac);
      }
    },
  } : undefined;

  /** Called right when a move produces packs/coolers so HUD holds visual increment until flying pills land! */
  holdIncomingGoal(packsCount: number, skus: readonly SkuId[], coolersOpened: number): void {
    if (packsCount > 0) this.pendingPackHold += packsCount;
    for (const sku of skus) {
      this.pendingSkuHold[sku] = (this.pendingSkuHold[sku] ?? 0) + 1;
    }
    if (coolersOpened > 0) this.pendingCoolerHold += coolersOpened;
  }

  /** Releases held counts & triggers juicy arrival squish-pop when a flying score/cooler pill lands on the Goal HUD! */
  onGoalPillArrive(kind: 'pack' | 'cooler', sku?: SkuId, hitX?: number, hitY?: number): void {
    if (kind === 'cooler') {
      this.pendingCoolerHold = Math.max(0, this.pendingCoolerHold - 1);
      this.coolerCardBounceT = 0;
      if (hitX !== undefined && hitY !== undefined) {
        this.spawnSparkles(hitX, hitY, ['#7ae8da', '#ffe16b', '#fffef8'], 7);
      }
    } else {
      this.pendingPackHold = Math.max(0, this.pendingPackHold - 1);
      if (sku) {
        this.pendingSkuHold[sku] = Math.max(0, (this.pendingSkuHold[sku] ?? 0) - 1);
        this.skuCardBounceT[sku] = 0;
      }
      this.goalCardBounceT = 0;
      this.goalNumberPopT = 0;
      this.goalFrac.impulse(0.32);
      if (hitX !== undefined && hitY !== undefined) {
        this.spawnSparkles(hitX, hitY, ['#ffe16b', '#5fe2cc', '#fffef8'], 7);
      }
    }
  }

  /** Triggers pure visual arrival bounce & HUD sparkles without touching gameplay hold counters (for Level Intro!). */
  triggerGoalImpactBounce(kind: 'pack' | 'cooler', sku?: SkuId, hitX?: number, hitY?: number): void {
    if (kind === 'cooler') {
      this.coolerCardBounceT = 0;
      if (hitX !== undefined && hitY !== undefined) {
        this.spawnSparkles(hitX, hitY, ['#7ae8da', '#ffe16b', '#fffef8'], 8);
      }
    } else {
      if (sku) this.skuCardBounceT[sku] = 0;
      this.goalCardBounceT = 0;
      this.goalNumberPopT = 0;
      if (hitX !== undefined && hitY !== undefined) {
        this.spawnSparkles(hitX, hitY, ['#ffe16b', '#5fe2cc', '#fffef8'], 8);
      }
    }
  }

  /** Releases any remaining held counts (safety valve when all flying arcs finish or on undo/sync). */
  flushPendingHolds(): void {
    this.pendingPackHold = 0;
    this.pendingCoolerHold = 0;
    this.pendingSkuHold = {};
  }

  getDisplayedGoalDone(realDone: number): number {
    return Math.max(0, realDone - this.pendingPackHold);
  }

  getDisplayedCoolersOpened(realOpened: number): number {
    return Math.max(0, realOpened - this.pendingCoolerHold);
  }

  getDisplayedSkuDone(sku: SkuId, realDone: number): number {
    return Math.max(0, realDone - (this.pendingSkuHold[sku] ?? 0));
  }

  /** Triggers tactile marshmallow press-squish on pointer down! */
  pressButton(key: string): void {
    if (this.activePressedKey && this.activePressedKey !== key) {
      const prev = this.buttons.get(this.activePressedKey);
      if (prev) prev.pressed = false;
    }
    this.activePressedKey = key;
    let b = this.buttons.get(key);
    if (!b) {
      b = { pressed: true, pressAmt: 0.35, bounceT: 1 };
      this.buttons.set(key, b);
    } else {
      b.pressed = true;
      b.pressAmt = Math.max(b.pressAmt, 0.35);
      b.bounceT = 1;
    }
  }

  /** Releases active pressed button into a crisp Q-bouncy spring rebound! */
  releaseButton(triggerBounce = true): void {
    if (!this.activePressedKey) return;
    const b = this.buttons.get(this.activePressedKey);
    if (b) {
      b.pressed = false;
      if (triggerBounce) b.bounceT = 0;
    }
    this.activePressedKey = null;
  }

  /** Immediately triggers a cute tap bounce on a button key (useful for instant tap triggers). */
  popButton(key: string): void {
    let b = this.buttons.get(key);
    if (!b) {
      b = { pressed: false, pressAmt: 0, bounceT: 0 };
      this.buttons.set(key, b);
    } else {
      b.pressed = false;
      b.bounceT = 0;
    }
  }

  /** Returns current marshmallow squash-stretch `(sx, sy)` for any interactive button key! */
  getButtonScale(key: string): [number, number] {
    const b = this.buttons.get(key);
    if (!b) return [1, 1];
    let sx = 1;
    let sy = 1;
    if (b.pressAmt > 0.002) {
      sx *= 1 + b.pressAmt * 0.068;
      sy *= 1 - b.pressAmt * 0.095;
    }
    if (b.bounceT < 1) {
      const w = jellyWave(b.bounceT, 2.5, 4.8);
      sx *= 1 + w * 0.11;
      sy *= 1 - w * 0.13;
    }
    return [sx, sy];
  }

  /** Convenience helper: wraps a canvas draw callback in Q-bouncy button squash-and-stretch around `(cx, cy)`! */
  withButtonTransform(
    ctx: CanvasRenderingContext2D,
    key: string,
    cx: number,
    cy: number,
    drawFn: () => void,
    extraScale = 1,
    extraRot = 0,
  ): void {
    const [sx, sy] = this.getButtonScale(key);
    const fx = sx * extraScale;
    const fy = sy * extraScale;
    if (Math.abs(fx - 1) < 0.001 && Math.abs(fy - 1) < 0.001 && Math.abs(extraRot) < 0.0005) {
      drawFn();
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    if (extraRot !== 0) ctx.rotate(extraRot);
    ctx.scale(fx, fy);
    ctx.translate(-cx, -cy);
    drawFn();
    ctx.restore();
  }

  /** Returns Q-bouncy modal card entrance `{ alpha, scaleX, scaleY, offsetY }`! */
  getModalEntrance(): { alpha: number; scaleX: number; scaleY: number; offsetY: number } {
    const u = Math.max(0, Math.min(1, this.modalOpenT));
    if (u >= 0.999) return { alpha: 1, scaleX: 1, scaleY: 1, offsetY: 0 };
    const alpha = Math.min(1, u / 0.35);
    const base = 0.78 + 0.22 * easeOutBack(u, 1.85);
    const squish = jellyWave(u, 2.0, 5.0) * 0.055;
    const offsetY = (1 - easeOutCubic(u)) * 22;
    return {
      alpha,
      scaleX: base * (1 + squish),
      scaleY: base * (1 - squish * 1.1),
      offsetY,
    };
  }

  getSkuCardBounce(sku: SkuId): number {
    return this.skuCardBounceT[sku] ?? 1;
  }

  getToolBadgePop(toolId: string): number {
    return this.toolBadgePopT[toolId] ?? 1;
  }

  spawnSparkles(x: number, y: number, palette: readonly string[], count = 6): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spd = 34 + Math.random() * 58;
      this.sparkles.push({
        x: x + Math.cos(a) * 4,
        y: y + Math.sin(a) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        size: 3.2 + Math.random() * 3.4,
        color: palette[i % palette.length],
        t: 0,
        dur: 0.38 + Math.random() * 0.20,
      });
    }
  }

  /** Steps every UI spring, button rebound, modal entrance, and star pop; returns true if HUD needs redraw. */
  step(
    dt: number,
    params: {
      screen: UiScreenId;
      levelId: number;
      goalDone: number;
      goalNeed: number;
      coolersOpened: number;
      skuDoneMap: Readonly<Partial<Record<SkuId, number>>>;
      toolCounts: Record<string, number>;
      bgmVolume: number;
      sfxVolume: number;
      muted: boolean;
      hapticsOn: boolean;
      chestFraction: number;
      dailyCheckedCount: number;
      starTrackGeom?: { x: number; y: number; w: number } | null;
    },
  ): boolean {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    let active = false;

    // 1. Detect screen transitions -> trigger crisp elastic modal entrance!
    if (params.screen !== this.lastScreen) {
      const isModal =
        params.screen === 'pause' ||
        params.screen === 'ad' ||
        params.screen === 'victory' ||
        params.screen === 'rescue' ||
        params.screen === 'levels' ||
        params.screen === 'book' ||
        params.screen === 'daily' ||
        params.screen === 'leaderboard' ||
        params.screen === 'jukebox';
      this.lastScreen = params.screen;
      if (isModal) {
        this.modalOpenT = 0;
        if (params.screen === 'daily') {
          this.dailyBar.snap(0);
        }
        active = true;
      } else {
        this.modalOpenT = 1;
      }
    }

    if (this.modalOpenT < 1) {
      this.modalOpenT = Math.min(1, this.modalOpenT + cdt / 0.36);
      active = true;
    }

    // 2. Auto-reset gameplay springs when level changes
    if (params.levelId !== this.levelIdTracked) {
      const initFrac = Math.min(1, params.goalDone / Math.max(1, params.goalNeed));
      this.resetForLevel(params.levelId, initFrac, params.coolersOpened);
    }

    // 3. Smooth spring Goal Progress Bar (synchronized with displayed count!)
    const dispDone = this.getDisplayedGoalDone(params.goalDone);
    const targetFrac = Math.max(0, Math.min(1, dispDone / Math.max(1, params.goalNeed)));
    this.goalFrac.setTarget(targetFrac);
    if (this.goalFrac.step(cdt)) active = true;
    this.goalFrac.value = Math.max(0, Math.min(1.03, this.goalFrac.value));

    // Luminous catch-up trail: leads ahead when growing, glides smoothly behind when shrinking
    if (targetFrac - this.goalTrailFrac > .002) {
      this.goalTrailFrac += (targetFrac - this.goalTrailFrac) * (1 - Math.exp(-18 * cdt));
      active = true;
    } else if (Math.abs(this.goalTrailFrac - this.goalFrac.value) > 0.002) {
      this.goalTrailFrac += (this.goalFrac.value - this.goalTrailFrac) * (1 - Math.exp(-9 * cdt));
      active = true;
    } else {
      this.goalTrailFrac = this.goalFrac.value;
    }

    // Use the landed quantity to gate milestones so spring overshoot cannot chime twice.
    for (let i = 0; i < 3; i++) {
      const litNow = targetFrac >= this.starThresholds[i] - .012;
      const reached = this.goalFrac.value >= this.starThresholds[i] - .012;
      if (litNow && reached && !this.prevStarLit[i] && params.screen === 'gameplay') {
        this.starPopT[i] = 0;
        active = true;
        this.onStarLit?.((i + 1) as 1 | 2 | 3);
        if (params.starTrackGeom) {
          const sx = params.starTrackGeom.x + params.starTrackGeom.w * this.starThresholds[i];
          const sy = params.starTrackGeom.y;
          this.spawnSparkles(sx, sy, ['#ffe266', '#fff8d4', '#ff9e78'], 6);
        }
      }
      this.prevStarLit[i] = litNow && (reached || this.prevStarLit[i]);
      if (this.starPopT[i] < 1) {
        this.starPopT[i] = Math.min(1, this.starPopT[i] + cdt * 2.5);
        active = true;
      }
    }

    // 4. Goal & Cooler card arrival bounces + stamp dot pops
    if (this.goalCardBounceT < 1) {
      this.goalCardBounceT = Math.min(1, this.goalCardBounceT + cdt * 2.8);
      active = true;
    }
    if (this.goalNumberPopT < 1) {
      this.goalNumberPopT = Math.min(1, this.goalNumberPopT + cdt * 3.1);
      active = true;
    }
    if (this.coolerCardBounceT < 1) {
      this.coolerCardBounceT = Math.min(1, this.coolerCardBounceT + cdt * 2.7);
      active = true;
    }

    const dispCoolers = this.getDisplayedCoolersOpened(params.coolersOpened);
    if (dispCoolers > this.prevCoolersOpened) {
      for (let i = this.prevCoolersOpened; i < Math.min(this.coolerDotPopT.length, dispCoolers); i++) {
        this.coolerDotPopT[i] = 0;
      }
      this.coolerCardBounceT = 0;
      active = true;
    }
    this.prevCoolersOpened = dispCoolers;
    for (let i = 0; i < this.coolerDotPopT.length; i++) {
      if (this.coolerDotPopT[i] < 1) {
        this.coolerDotPopT[i] = Math.min(1, this.coolerDotPopT[i] + cdt * 2.6);
        active = true;
      }
    }

    for (const sku of Object.keys(params.skuDoneMap) as SkuId[]) {
      const real = params.skuDoneMap[sku] ?? 0;
      const disp = this.getDisplayedSkuDone(sku, real);
      const prev = this.prevSkuDone[sku] ?? disp;
      if (disp > prev) {
        this.skuCardBounceT[sku] = 0;
        active = true;
      }
      this.prevSkuDone[sku] = disp;
    }
    for (const sku of Object.keys(this.skuCardBounceT) as SkuId[]) {
      const v = this.skuCardBounceT[sku];
      if (v !== undefined && v < 1) {
        this.skuCardBounceT[sku] = Math.min(1, v + cdt * 2.8);
        active = true;
      }
    }

    // 6. Tool badge count pop on change
    for (const [tid, cnt] of Object.entries(params.toolCounts)) {
      const prev = this.prevToolCounts[tid];
      if (prev !== undefined && prev !== cnt) {
        this.toolBadgePopT[tid] = 0;
        active = true;
      }
      this.prevToolCounts[tid] = cnt;
      const pt = this.toolBadgePopT[tid];
      if (pt !== undefined && pt < 1) {
        this.toolBadgePopT[tid] = Math.min(1, pt + cdt * 2.8);
        active = true;
      }
    }

    // 7. Smooth settings sliders, haptics toggle, and U09 daily check-in progress bar
    this.bgmBar.setTarget(params.muted ? 0 : params.bgmVolume);
    this.sfxBar.setTarget(params.muted ? 0 : params.sfxVolume);
    this.hapticsToggle.setTarget(params.hapticsOn ? 1 : 0);
    this.chestBar.setTarget(params.chestFraction);
    if (this.chestBar.step(cdt)) active = true;
    if (params.screen === 'daily') {
      this.dailyBar.setTarget(dailyProgress(params.dailyCheckedCount, daysInMonth(new Date())));
    }
    if (this.bgmBar.step(cdt)) active = true;
    if (this.sfxBar.step(cdt)) active = true;
    if (this.hapticsToggle.step(cdt)) active = true;
    if (this.dailyBar.step(cdt)) active = true;
    if (params.screen === 'victory' && this.projectBar.step(cdt)) active = true;

    // 8. Per-button marshmallow press squish & Q-bouncy spring rebound
    for (const [k, b] of this.buttons) {
      if (b.pressed) {
        if (b.pressAmt < 1) {
          b.pressAmt = Math.min(1, b.pressAmt + cdt * 14);
          active = true;
        }
      } else if (b.pressAmt > 0) {
        b.pressAmt = Math.max(0, b.pressAmt - cdt * 16);
        active = true;
      }
      if (b.bounceT < 1) {
        b.bounceT = Math.min(1, b.bounceT + cdt * 3.1);
        active = true;
      }
      if (!b.pressed && b.pressAmt <= 0 && b.bounceT >= 1) {
        this.buttons.delete(k);
      }
    }

    // 9. Local HUD sparkle bursts
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.t += cdt;
      sp.x += sp.vx * cdt;
      sp.y += sp.vy * cdt;
      sp.vy += 120 * cdt;
      if (sp.t >= sp.dur) {
        this.sparkles.splice(i, 1);
      } else {
        active = true;
      }
    }

    return active;
  }

  /** Renders crisp 4-point cute HUD sparkle bursts above the top HUD elements! */
  drawSparkles(ctx: CanvasRenderingContext2D): void {
    if (this.sparkles.length === 0) return;
    ctx.save();
    for (const sp of this.sparkles) {
      const u = sp.t / sp.dur;
      const alpha = u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75;
      const r = sp.size * (1 - u * 0.45);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = sp.color;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(u * 2.4);
      ctx.beginPath();
      // Cute 4-point star sparkle
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const rad = k % 2 === 0 ? r : r * 0.36;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
