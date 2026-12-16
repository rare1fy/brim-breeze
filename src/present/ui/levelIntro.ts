// 《满杯海风》 (Brim & Breeze) Pure-ACNH Level-Start Goal Choreography & Difficulty Escalation VFX Engine
// Strictly follows Nintendo Animal Crossing flat-matte graphic design (Nook Miles+ cards, tilted two-tone
// diagonal candy-striped sweep bands, flat solid zero-outline typography, 4-point diamond sparkles) with
// continuous overlapping motion curves — ZERO dead pauses and ZERO hard cuts!

import type { SkuId } from '../../core/skus';
import type { DifficultyTier, LevelDef } from '../../core/types';
import {
  drawArcedRoundedText,
  drawRoundedText,
  roundRectPath,
  setRoundedFont,
  type BrimSpriteId,
  type BrimSpriteKit,
} from './spriteKit';
import { easeOutBack, easeOutCubic, easeOutQuart, jellyWave } from './uiMotion';
import { drawOrderCard, drawOrderIcon, orderGoals, orderIconY, type OrderGoal } from './orderGoals';

export type IntroTier = 'normal' | 'hard' | 'super_hard';
export type IntroPhase = 'idle' | 'enter' | 'hold' | 'fly' | 'done';

export interface IntroGoalItem extends OrderGoal {
  trailColorA: string;
  trailColorB: string;
  // Screen-space card center recorded during draw so flight launches from the EXACT pixel of the card!
  cardX: number;
  cardY: number;
  // Launch snapshot & flight progress
  launchX: number;
  launchY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  flightDelay: number;
  flightT: number; // 0..1
  launched: boolean;
  landed: boolean;
}

interface IntroBurstParticle {
  kind: 'diamond' | 'confetti' | 'leaf' | 'bubble';
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  rot: number;
  vRot: number;
  t: number;
  dur: number;
}

interface IntroRippleRing {
  x: number;
  y: number;
  r0: number;
  r1: number;
  color: string;
  lineW: number;
  t: number;
  dur: number;
}

export interface LevelIntroCallbacks {
  onRevealSound?: (tier: IntroTier) => void;
  onCameraPunch?: (intensity: number) => void;
  onGoalLaunch?: (idx: number) => void;
  onGoalLand?: (item: IntroGoalItem, idx: number, toX: number, toY: number) => void;
  onIntroComplete?: (tier: IntroTier, levelId: number) => void;
}

export interface IntroBackdropState {
  blur01: number;
  tintRgb: readonly [number, number, number];
  tintAmt: number;
  dockSoften01: number; // 0 = normal crisp bottom dock, 1 = gently softened/tucked during showcase
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
}

function drawFourPointDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  rot = 0,
  alpha = 1,
): void {
  if (r <= 0.4 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
  ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
  ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
  ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class LevelIntroController {
  phase: IntroPhase = 'done';
  tier: IntroTier = 'normal';
  levelId = 1;
  chapter = 1;
  subtitle = '';
  moveLimitTotal: number | null = null;
  clock = 0;
  phaseT = 0;
  totalT = 0;

  readonly items: IntroGoalItem[] = [];
  private readonly particles: IntroBurstParticle[] = [];
  private readonly ripples: IntroRippleRing[] = [];

  // Smooth continuous envelope states (ZERO hard cuts!)
  private blurEnv = 0;
  private bannerExitT = 0; // 0 = visible, 1 = gracefully dissolved
  private stampFired = false;
  private readonly slotReveal = new Map<string, number>(); // 0 = hidden, 1 = full active HUD card
  private readonly slotLanded = new Set<string>();

  callbacks: LevelIntroCallbacks = {};

  private getEnterEndSec(): number {
    if (this.tier === 'super_hard') return 0.48;
    if (this.tier === 'hard') return 0.42;
    return 0.34;
  }

  isBlockingBoardInput(): boolean {
    // Only gently holds accidental board drags while the banner is actively on screen;
    // the moment goals begin flying upward, input unlocks smoothly so gameplay feels snappy!
    return this.phase === 'enter' || this.phase === 'hold';
  }

  isActive(): boolean {
    if (this.phase !== 'done' && this.phase !== 'idle') return true;
    if (this.blurEnv > 0.004) return true;
    if (this.particles.length > 0 || this.ripples.length > 0) return true;
    for (const v of this.slotReveal.values()) {
      if (v < 0.998) return true;
    }
    return false;
  }

  /** Returns 0..1 smooth reveal factor for a top HUD goal slot (0 = hidden, 1 = active). */
  getHudSlotReveal(key: string): number {
    if (this.phase === 'done' || this.phase === 'idle') {
      return this.slotReveal.get(key) ?? 1;
    }
    return this.slotReveal.get(key) ?? 0;
  }

  /** Returns real-time WebGL shallow-DOF blur & ACNH atmospheric glaze parameters. */
  getBackdropState(): IntroBackdropState {
    const b = clamp01(this.blurEnv);
    if (this.tier === 'super_hard') {
      return {
        blur01: b * 1.04,
        tintRgb: [0.24, 0.34, 0.62], // Serene ACNH coastal evening blue
        tintAmt: b * 0.24,
        dockSoften01: b,
      };
    }
    if (this.tier === 'hard') {
      return {
        blur01: b * 0.96,
        tintRgb: [0.97, 0.70, 0.60], // Airy warm coral-peach sunlit glaze
        tintAmt: b * 0.13,
        dockSoften01: b,
      };
    }
    return {
      blur01: b * 0.90,
      tintRgb: [1.0, 0.985, 0.94], // Clean airy sunlit cream mist
      tintAmt: b * 0.06,
      dockSoften01: b,
    };
  }

  /** Starts a fresh choreographed opening for a newly loaded level! */
  start(
    level: LevelDef,
    initialBoxes: number,
    viewW: number,
    viewH: number,
  ): void {
    const diff: DifficultyTier = level.difficulty;
    this.tier = diff === 'super_hard' ? 'super_hard' : diff === 'hard' ? 'hard' : 'normal';
    this.levelId = level.id;
    this.chapter = level.chapter ?? Math.max(1, Math.ceil(level.id / 5));
    this.subtitle = this.pickSubtitle(level, initialBoxes);
    if (level.strictScript && level.scriptedDeals) {
      let totalTrays = 0;
      for (const deal of level.scriptedDeals) {
        for (const t of deal) {
          if (t && t.length > 0) totalTrays++;
        }
      }
      this.moveLimitTotal = totalTrays > 0 ? totalTrays : null;
    } else {
      this.moveLimitTotal = null;
    }
    this.phase = 'enter';
    this.phaseT = 0;
    this.totalT = 0;
    this.clock = 0;
    this.blurEnv = 0;
    this.bannerExitT = 0;
    this.stampFired = false;
    this.items.length = 0;
    this.particles.length = 0;
    this.ripples.length = 0;
    this.slotReveal.clear();
    this.slotLanded.clear();

    const goals = orderGoals(level, initialBoxes);
    goals.forEach((goal, i) => {
      const x = viewW * ((i + .5) / goals.length);
      this.slotReveal.set(goal.key, 0);
      this.items.push({
        ...goal,
        trailColorA: '#35c7b5', trailColorB: '#ffe26d',
        cardX: x, cardY: viewH * .50, launchX: x, launchY: viewH * .50,
        ctrlX: x, ctrlY: viewH * .25, toX: x, toY: 56,
        flightDelay: i * Math.min(.10, .18 / Math.max(1, goals.length - 1)),
        flightT: 0, launched: false, landed: false,
      });
    });

    this.spawnInitialEntranceParticles(viewW, viewH);
  }

  // The seventh opening borrows the coral banner while retaining normal goals, sound and timing.
  private get isDifficultyPreview(): boolean {
    return this.levelId === 7 && this.tier === 'normal';
  }

  private pickSubtitle(level: LevelDef, initialBoxes: number): string {
    if (this.isDifficultyPreview) return '首盘放中间，一次打包两盒！';
    const ch = level.chapter ?? Math.max(1, Math.ceil(level.id / 5));
    if (level.difficulty === 'super_hard') {
      return `第${ch}章 · 旺季挑战`;
    }
    if (level.difficulty === 'hard') {
      if (level.archetype === 'cloche_expand' && level.layout.some(row => row.some(v => v > 0))) return '玻璃罩局 · 巧思破局';
      if (level.archetype === 'ribbon_sweep' && initialBoxes > 0) return '在冰桶旁凑满 6 份，解开绑带！';
      return `${level.title} · 挑战升级`;
    }
    return level.title;
  }

  /** Allows players to tap anywhere once cards pop in to smoothly launch goals up into the top HUD! */
  accelerateToFly(
    resolveTarget: (item: IntroGoalItem) => [number, number],
    viewW: number,
    viewH: number,
  ): boolean {
    if ((this.phase === 'enter' || this.phase === 'hold') && this.totalT >= 0.24) {
      this.beginFlyPhase(resolveTarget, viewW, viewH);
      return true;
    }
    return false;
  }

  /** Instant deterministic settle (for QA screen jumps / replay tests). */
  skipToDone(): void {
    this.phase = 'done';
    this.blurEnv = 0;
    this.bannerExitT = 1;
    this.particles.length = 0;
    this.ripples.length = 0;
    for (const item of this.items) {
      item.launched = true;
      item.landed = true;
      item.flightT = 1;
      this.slotReveal.set(item.key, 1);
      this.slotLanded.add(item.key);
    }
  }

  /** Deterministic QA preview jumper: jumps directly to a specific intro moment for visual inspection! */
  jumpForQa(
    stage: 'showcase' | 'fly',
    resolveTarget: (item: IntroGoalItem) => [number, number],
    viewW: number,
    viewH: number,
  ): void {
    if (this.items.length === 0) return;
    if (stage === 'showcase') {
      this.phase = 'hold';
      this.totalT = this.getEnterEndSec() + 0.26;
      this.phaseT = 0.26;
      this.blurEnv = 1.0;
      this.bannerExitT = 0;
      this.stampFired = true;
      this.ripples.length = 0;
      if (this.tier === 'super_hard') {
        this.ripples.push({
          x: viewW * 0.5,
          y: viewH * 0.30,
          r0: 36,
          r1: 112,
          color: 'rgba(255, 253, 245, 0.72)',
          lineW: 3.5,
          t: 0.16,
          dur: 0.65,
        });
      }
      for (const item of this.items) {
        item.launched = false;
        item.landed = false;
        item.flightT = 0;
        this.slotReveal.set(item.key, 0);
      }
      this.slotLanded.clear();
    } else {
      this.beginFlyPhase(resolveTarget, viewW, viewH);
      this.phaseT = 0.28;
      this.blurEnv = 0.20;
      this.bannerExitT = 1;
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        it.launched = true;
        it.landed = false;
        it.flightT = clamp01(.56 - it.flightDelay / .62);
        this.slotReveal.set(it.key, 0.12);
      }
    }
  }

  private spawnInitialEntranceParticles(W: number, H: number): void {
    const cx = W * 0.5;
    const cy = H * (this.tier === 'normal' ? 0.42 : 0.39);
    const palette =
      this.tier === 'super_hard'
        ? ['#fffdf5', '#ffe16b', '#f2786a', '#7be3d2', '#7da2f7']
        : this.tier === 'hard'
          ? ['#fffdf5', '#ffe16b', '#f48472', '#82d878']
          : ['#fffdf5', '#ffe16b', '#6be0d0', '#84d87c'];

    const count = this.tier === 'super_hard' ? 18 : this.tier === 'hard' ? 13 : 8;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (80 + Math.random() * 145) * (this.tier === 'super_hard' ? 1.18 : 1.0);
      this.particles.push({
        kind: i % 3 === 0 ? 'diamond' : i % 3 === 1 ? 'confetti' : 'leaf',
        x: cx + Math.cos(ang) * 26,
        y: cy + Math.sin(ang) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        gravity: 135,
        size: i % 3 === 0 ? 7 + Math.random() * 6 : 6 + Math.random() * 5,
        color: palette[i % palette.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 6.5,
        t: 0,
        dur: 0.68 + Math.random() * 0.36,
      });
    }
  }

  private spawnStampBurst(x: number, y: number): void {
    const isSuper = this.tier === 'super_hard';
    this.ripples.push({
      x,
      y,
      r0: 26,
      r1: isSuper ? 128 : 96,
      color: 'rgba(255, 253, 245, 0.85)',
      lineW: isSuper ? 4.0 : 3.0,
      t: 0,
      dur: 0.56,
    });
    if (isSuper) {
      this.ripples.push({
        x,
        y,
        r0: 14,
        r1: 92,
        color: 'rgba(246, 201, 59, 0.72)',
        lineW: 3.0,
        t: -0.07,
        dur: 0.52,
      });
    }
    const colors = isSuper
      ? ['#fffdf5', '#f6c93b', '#ee6a59', '#5bc9b9']
      : ['#fffdf5', '#f6c93b', '#ee6a59', '#68bf5b'];
    const n = isSuper ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      const spd = 72 + Math.random() * 125;
      this.particles.push({
        kind: i % 2 === 0 ? 'diamond' : 'confetti',
        x: x + Math.cos(a) * 16,
        y: y + Math.sin(a) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 36,
        gravity: 120,
        size: 6 + Math.random() * 5.5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7.2,
        t: 0,
        dur: 0.56 + Math.random() * 0.28,
      });
    }
  }

  private beginFlyPhase(
    resolveTarget: (item: IntroGoalItem) => [number, number],
    viewW: number,
    viewH: number,
  ): void {
    this.phase = 'fly';
    this.phaseT = 0;
    this.bannerExitT = 0;

    // Airy seafoam wind-ripple burst right where the showcase dissolves!
    const midX = viewW * 0.5;
    const midY = this.items.length > 0 ? this.items[0].cardY - 18 : viewH * 0.44;
    this.ripples.push({
      x: midX,
      y: midY,
      r0: 18,
      r1: 78,
      color: 'rgba(130, 232, 218, 0.72)',
      lineW: 3.2,
      t: 0,
      dur: 0.44,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      this.particles.push({
        kind: i % 2 === 0 ? 'bubble' : 'confetti',
        x: midX + Math.cos(a) * 12,
        y: midY + Math.sin(a) * 12,
        vx: Math.cos(a) * (62 + Math.random() * 68),
        vy: Math.sin(a) * (54 + Math.random() * 56) - 24,
        gravity: 65,
        size: 5 + Math.random() * 4.5,
        color: i % 2 === 0 ? '#dffaf6' : '#ffe16b',
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 5,
        t: 0,
        dur: 0.45 + Math.random() * 0.2,
      });
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const [tx, ty] = resolveTarget(it);
      it.launchX = it.cardX;
      it.launchY = it.cardY;
      it.toX = tx;
      it.toY = ty;
      const sideSign = this.items.length === 1 ? 1 : i * 2 / (this.items.length - 1) - 1;
      it.ctrlX = (it.launchX + tx) * 0.5 + sideSign * Math.min(64, viewW * 0.14);
      it.ctrlY = Math.min(it.launchY, ty) + (it.launchY - ty) * 0.36;
      it.flightT = 0;
      it.launched = false;
      it.landed = false;
    }
  }

  update(
    dt: number,
    resolveTarget: (item: IntroGoalItem) => [number, number],
    viewW: number,
    viewH: number,
  ): boolean {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;

    let changed = false;

    // Smoothly step HUD slot cross-fade reveal whenever a token lands
    for (const [k, v] of this.slotReveal) {
      if (this.slotLanded.has(k) && v < 1) {
        const next = Math.min(1, v + cdt / 0.20);
        this.slotReveal.set(k, next);
        changed = true;
      }
    }

    // Step particles & ripples continuously even after phase reaches 'done' (ZERO hard cut!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += cdt;
      if (p.t >= p.dur) {
        this.particles.splice(i, 1);
      } else {
        p.vy += p.gravity * cdt;
        p.vx *= Math.pow(0.42, cdt);
        p.x += p.vx * cdt;
        p.y += p.vy * cdt;
        p.rot += p.vRot * cdt;
      }
      changed = true;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += cdt;
      if (r.t >= r.dur) {
        this.ripples.splice(i, 1);
      }
      changed = true;
    }

    if (this.phase === 'idle' || this.phase === 'done') {
      if (this.blurEnv > 0.002) {
        this.blurEnv = Math.max(0, this.blurEnv - cdt * 3.2);
        changed = true;
      }
      return changed;
    }

    if (this.phase === 'enter' && this.totalT === 0) this.callbacks.onRevealSound?.(this.tier);
    this.totalT += cdt;
    this.phaseT += cdt;
    changed = true;

    const enterEnd = this.getEnterEndSec();

    if (this.phase === 'enter') {
      // Smooth continuous shallow-DOF blur ramp in
      this.blurEnv = easeOutCubic(clamp01(this.totalT / 0.24));

      // Trigger tactile crest stamp burst + subtle 3D camera punch right when Hard/Super Hard seal hits!
      const stampAt = this.tier === 'super_hard' ? 0.22 : this.tier === 'hard' ? 0.18 : 99;
      if (!this.stampFired && this.totalT >= stampAt) {
        this.stampFired = true;
        this.spawnStampBurst(viewW * 0.5, viewH * (this.tier === 'super_hard' ? 0.29 : 0.31));
        this.callbacks.onCameraPunch?.(this.tier === 'super_hard' ? 0.62 : 0.36);
      }

      if (this.totalT >= enterEnd) {
        this.phase = 'hold';
        this.phaseT = 0;
        this.blurEnv = 1.0;
      }
    } else if (this.phase === 'hold') {
      // Stay cleanly in hold until the player taps blank space to continue (never auto-dismiss before they can read!)
      this.blurEnv = 1.0;
    } else if (this.phase === 'fly') {
      // Smoothly dissolve center showcase & unwind 3D shallow-DOF blur back to crisp 0!
      this.bannerExitT = clamp01(this.phaseT / 0.26);
      this.blurEnv = Math.max(0, 1 - easeOutCubic(clamp01((this.phaseT - 0.04) / 0.42)));

      const flyDur = 0.62;
      let allLanded = true;
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        const localT = this.phaseT - it.flightDelay;
        if (localT < 0) {
          allLanded = false;
          continue;
        }
        if (!it.launched) {
          it.launched = true;
          this.callbacks.onGoalLaunch?.(i);
        }
        // Keep destination continuously synced with live HUD layout (resize-safe!)
        const [tx, ty] = resolveTarget(it);
        it.toX = tx;
        it.toY = ty;

        it.flightT = clamp01(localT / flyDur);

        // Spawn silky trail sparkles continuously along the arc
        if (it.flightT > 0.05 && it.flightT < 0.88 && Math.random() < cdt * 26) {
          const pos = this.evalArc(it, it.flightT);
          this.particles.push({
            kind: Math.random() < 0.65 ? 'diamond' : 'bubble',
            x: pos[0] + (Math.random() - 0.5) * 10,
            y: pos[1] + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 26,
            vy: 14 + Math.random() * 24,
            gravity: 30,
            size: 3.5 + Math.random() * 3.8,
            color: Math.random() < 0.5 ? '#fffdf5' : it.trailColorB,
            rot: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 5,
            t: 0,
            dur: 0.34 + Math.random() * 0.16,
          });
        }

        if (!it.landed && it.flightT >= 0.88) {
          it.landed = true;
          this.slotLanded.add(it.key);
          this.slotReveal.set(it.key, 0.25);
          // Juicy arrival impact halo ring + diamond sparkle burst on top HUD!
          this.ripples.push({
            x: it.toX,
            y: it.toY,
            r0: 10,
            r1: 42,
            color: 'rgba(255, 226, 108, 0.90)',
            lineW: 3.0,
            t: 0,
            dur: 0.36,
          });
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2 + 0.3;
            this.particles.push({
              kind: 'diamond',
              x: it.toX + Math.cos(a) * 8,
              y: it.toY + Math.sin(a) * 6,
              vx: Math.cos(a) * (46 + Math.random() * 54),
              vy: Math.sin(a) * (40 + Math.random() * 44),
              gravity: 80,
              size: 4.5 + Math.random() * 3.5,
              color: k % 2 === 0 ? '#ffe16b' : '#fffdf5',
              rot: a,
              vRot: 4.2,
              t: 0,
              dur: 0.38,
            });
          }
          this.callbacks.onGoalLand?.(it, i, it.toX, it.toY);
        }

        if (it.flightT < 1) allLanded = false;
      }

      if (allLanded && this.blurEnv <= 0.01) {
        this.phase = 'done';
        this.blurEnv = 0;
        for (const it of this.items) this.slotLanded.add(it.key);
        this.callbacks.onIntroComplete?.(this.tier, this.levelId);
      }
    }

    return changed;
  }

  private evalArc(it: IntroGoalItem, rawU: number): [number, number] {
    const e = easeInOutCubic(rawU);
    const inv = 1 - e;
    const x = inv * inv * it.launchX + 2 * inv * e * it.ctrlX + e * e * it.toX;
    const y = inv * inv * it.launchY + 2 * inv * e * it.ctrlY + e * e * it.toY;
    return [x, y];
  }

  /** Renders the entire pure-ACNH opening showcase, difficulty sweeps, comet flights & arrival ripples! */
  draw(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    kit: BrimSpriteKit,
    skuIcons: Record<SkuId, HTMLCanvasElement> | null,
  ): void {
    if (!this.isActive()) return;

    const s = Math.max(0.84, Math.min(1.12, Math.min(W / 390, H / 760)));

    // 1. Expanding crisp ACNH flat ripple rings & entrance burst confetti BEHIND banner text (ZERO stray confetti crossing headline!)
    for (const r of this.ripples) {
      if (r.t < 0) continue;
      const u = clamp01(r.t / r.dur);
      const rad = r.r0 + (r.r1 - r.r0) * easeOutCubic(u);
      const alpha = (1 - u) * (1 - u * 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineW * (1 - u * 0.45);
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.phase === 'enter' || this.phase === 'hold') {
      this.drawBurstParticles(ctx);
    }

    // 2. Center Showcase Banner + Goal Cards (rendered cleanly on top of burst particles!)
    if (this.phase === 'enter' || this.phase === 'hold' || (this.phase === 'fly' && this.bannerExitT < 0.995)) {
      const exitE = this.phase === 'fly' ? easeOutCubic(this.bannerExitT) : 0;
      const masterAlpha = 1 - exitE;
      const exitLiftY = -exitE * 20 * s;
      const exitScale = 1 - exitE * 0.14;

      ctx.save();
      ctx.globalAlpha = masterAlpha;
      let promptAnchorY = H * 0.72;
      if (this.tier === 'super_hard') {
        promptAnchorY = this.drawSuperHardShowcase(ctx, W, H, s, exitLiftY, exitScale, kit, skuIcons);
      } else if (this.tier === 'hard' || this.isDifficultyPreview) {
        promptAnchorY = this.drawHardShowcase(ctx, W, H, s, exitLiftY, exitScale, kit, skuIcons);
      } else {
        promptAnchorY = this.drawNormalShowcase(ctx, W, H, s, exitLiftY, exitScale, kit, skuIcons);
      }
      this.drawTapToContinuePrompt(ctx, W, H, s, promptAnchorY, -exitE * 20 * s);
      ctx.restore();
    }

    // 3. Flying Goal Tokens with Smooth Tapered Glowing Comet Ribbons (during fly phase!)
    if (this.phase === 'fly') {
      this.drawFlyingGoalTokens(ctx, s, kit, skuIcons);
    }

    // 4. Flight-trail & HUD-arrival Sparkles/Bubbles cleanly on top during fly/done!
    if (this.phase === 'fly' || this.phase === 'done') {
      this.drawBurstParticles(ctx);
    }
  }

  /** Draws a clean tilted full-width two-tone ACNH diagonal candy-striped sweep band in the caller's local group! */
  private drawCandyBandLocal(
    ctx: CanvasRenderingContext2D,
    W: number,
    bandH: number,
    baseColor: string,
    stripeColor: string,
    slideOffsetX: number,
    stitched: boolean,
  ): void {
    const overscanW = W + 160;
    const stripePeriod = 34;
    const stripeW = 16;
    const scroll = (this.clock * 22) % stripePeriod;

    ctx.save();
    ctx.translate(slideOffsetX, 0);

    // Subtle soft paper-shadow beneath the flat graphic band
    ctx.shadowColor = 'rgba(54, 38, 28, 0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = baseColor;
    ctx.fillRect(-overscanW * 0.5, -bandH * 0.5, overscanW, bandH);
    ctx.shadowColor = 'transparent';

    // Clip to band interior & paint lively gliding 45-deg ACNH candy stripes
    ctx.save();
    ctx.beginPath();
    ctx.rect(-overscanW * 0.5, -bandH * 0.5, overscanW, bandH);
    ctx.clip();
    ctx.fillStyle = stripeColor;
    const span = overscanW + bandH * 2;
    for (let x = -span * 0.5 + scroll; x < span * 0.5; x += stripePeriod) {
      ctx.beginPath();
      ctx.moveTo(x, bandH * 0.5 + 4);
      ctx.lineTo(x + stripeW, bandH * 0.5 + 4);
      ctx.lineTo(x + stripeW + bandH * 0.72, -bandH * 0.5 - 4);
      ctx.lineTo(x + bandH * 0.72, -bandH * 0.5 - 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Optional delicate ACNH cream stitched trim lines along top & bottom edges (Hard band!)
    if (stitched) {
      ctx.strokeStyle = 'rgba(255, 253, 245, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -this.clock * 14;
      ctx.beginPath();
      ctx.moveTo(-overscanW * 0.5, -bandH * 0.5 + 7);
      ctx.lineTo(overscanW * 0.5, -bandH * 0.5 + 7);
      ctx.moveTo(-overscanW * 0.5, bandH * 0.5 - 7);
      ctx.lineTo(overscanW * 0.5, bandH * 0.5 - 7);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /** Every difficulty uses one row and one completion rule. Only the banner changes. */
  private drawOrderRow(
    ctx: CanvasRenderingContext2D, W: number, s: number, top: number, exitScale: number,
    kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null, delay: number,
  ): number {
    const n = this.items.length;
    const gap = (n > 4 ? 5 : 9) * s;
    const w = Math.min(98 * s, (W * .935 - (n - 1) * gap) / Math.max(1, n));
    const h = w * 1.31;
    const cy = top + h / 2;
    this.items.forEach((it, i) => {
      const cx = W / 2 + (i - (n - 1) / 2) * (w + gap);
      const dissolve = it.launched ? clamp01(it.flightT / .22) : 0;
      const pop = clamp01((this.totalT - delay - i * .04) / .29);
      const scale = (.46 + .54 * easeOutBack(pop, 1.55)) * exitScale * (1 - .38 * dissolve);
      if (this.phase !== 'fly') {
        it.cardX = cx;
        it.cardY = orderIconY(cy, h * scale);
      }
      ctx.save();
      ctx.globalAlpha *= Math.min(1, pop * 4) * (1 - dissolve);
      drawOrderCard(ctx, kit, icons, it, cx, cy, w * scale, h * scale, 0);
      ctx.restore();
    });
    return top + h + 34 * s;
  }

  /** Draws a cozy, gently pulsing ACNH "点击空白处继续" pill cleanly below the goal cards. */
  private drawTapToContinuePrompt(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    s: number,
    anchorY: number,
    exitLiftY: number,
  ): void {
    const enterEnd = this.getEnterEndSec();
    const fadeIn = clamp01((this.totalT - enterEnd * 0.75) / 0.28);
    if (fadeIn <= 0.01) return;

    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3.4);
    const bob = Math.sin(this.clock * 3.4) * 3.0 * s;
    const py = Math.min(H - 104 * s, anchorY) + bob + exitLiftY * 0.6;
    const cx = W * 0.5;
    const label = '点击空白处继续';
    const fontSize = Math.max(13, 14.5 * s);
    const pillH = Math.max(32, 35 * s);

    setRoundedFont(ctx, 800, fontSize);
    const textW = ctx.measureText(label).width;
    const pillW = textW + 44 * s;

    ctx.save();
    ctx.globalAlpha *= easeOutCubic(fadeIn) * (0.82 + 0.18 * pulse);

    // Soft warm ACNH cream capsule pill so the prompt stays 100% readable over any weather & blurred 3D board!
    ctx.shadowColor = this.tier === 'super_hard' ? 'rgba(26, 40, 88, 0.28)' : 'rgba(68, 46, 28, 0.20)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    roundRectPath(ctx, cx - pillW * 0.5, py - pillH * 0.5, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = 'rgba(255, 252, 242, 0.94)';
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.lineWidth = 1.8;
    ctx.strokeStyle = this.tier === 'super_hard' ? 'rgba(246, 201, 59, 0.85)' : 'rgba(130, 212, 198, 0.82)';
    ctx.stroke();

    // Twin delicate twinkling ACNH 4-point diamonds flanking the prompt copy
    const dColor = this.tier === 'super_hard' ? '#f2b824' : '#35b8a4';
    const dR = (4.8 + 1.2 * pulse) * s;
    drawFourPointDiamond(ctx, cx - pillW * 0.5 + 14 * s, py, dR, dColor, 0, 0.92);
    drawFourPointDiamond(ctx, cx + pillW * 0.5 - 14 * s, py, dR, dColor, 0, 0.92);

    drawRoundedText(ctx, label, cx, py, {
      weight: 800,
      size: fontSize,
      color: '#5a3d29',
    });
    ctx.restore();
  }

  // ── TIER 1: Normal / Medium Level Goal Showcase (Grouped Sea-Mint Ribbon + Peanut Pebble Cards!) ──
  private drawNormalShowcase(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    s: number,
    exitLiftY: number,
    exitScale: number,
    kit: BrimSpriteKit,
    skuIcons: Record<SkuId, HTMLCanvasElement> | null,
  ): number {
    const cx = W * 0.5;
    const ribbonY = H * 0.30 + exitLiftY;
    const ribU = clamp01((this.totalT - 0.02) / 0.30);
    const ribPop = easeOutBack(ribU, 1.55);

    // 1. Curved Sea-Mint Diagonal-Striped Ribbon + `"本局目标"` locked to exact measured ribbon body center (mid_cy = 0.350)!
    const ribW = Math.min(W * 0.72, 276 * s);
    const ribH = ribW / kit.aspect('intro_ribbon_mint');
    ctx.save();
    ctx.translate(cx, ribbonY);
    ctx.scale((0.45 + 0.55 * ribPop) * exitScale, (0.62 + 0.38 * ribPop) * exitScale);
    ctx.shadowColor = 'rgba(42, 118, 108, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    kit.draw(ctx, 'intro_ribbon_mint', -ribW * 0.5, -ribH * 0.5, ribW, ribH);
    ctx.shadowColor = 'transparent';
    drawArcedRoundedText(ctx, '本局目标', 0, (0.352 - 0.5) * ribH, ribH * 0.088, {
      weight: 900,
      size: ribH * 0.30,
      color: '#fffef8',
    });
    ctx.restore();

    // 1.5 Optional Amber Move-Limit Pill (`本关限 N 步`) cleanly below ribbon on finite-move puzzle levels!
    let extraCardShift = 0;
    if (this.moveLimitTotal !== null) {
      extraCardShift = 30 * s;
      const pillY = ribbonY + ribH * 0.42 + 16 * s;
      const pillU = clamp01((this.totalT - 0.08) / 0.28);
      const pillPop = easeOutBack(pillU, 1.6);
      const pw = 178 * s;
      const ph = 30 * s;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, pillU / 0.35);
      ctx.translate(cx, pillY);
      ctx.scale((0.55 + 0.45 * pillPop) * exitScale, (0.55 + 0.45 * pillPop) * exitScale);
      ctx.shadowColor = 'rgba(92, 54, 24, 0.18)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2.5;
      roundRectPath(ctx, -pw * 0.5, -ph * 0.5, pw, ph, ph * 0.5);
      ctx.fillStyle = '#fff6e0';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2.2 * s;
      ctx.strokeStyle = '#f2b238';
      ctx.stroke();

      // Cute warm-amber hourglass badge dot on left
      const icX = -pw * 0.5 + 18 * s;
      const icR = 8.5 * s;
      ctx.fillStyle = '#f29834';
      ctx.beginPath();
      ctx.arc(icX, 0, icR, 0, Math.PI * 2);
      ctx.fill();
      const hp = 3.8 * s;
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

      drawRoundedText(ctx, `限 ${this.moveLimitTotal} 步`, 10 * s, 0.5 * s, {
        weight: 900,
        size: 13.8 * s,
        color: '#784218',
      });
      ctx.restore();
    }

    return this.drawOrderRow(ctx, W, s, ribbonY + ribH * .42 + extraCardShift + 14 * s, exitScale, kit, skuIcons, .1);
  }

  // ── TIER 2: Hard Level Opening (100% Unified Component Group — Band + Seal + Tag + Headline + Sub-Pill!) ──
  private drawHardShowcase(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    s: number,
    exitLiftY: number,
    exitScale: number,
    kit: BrimSpriteKit,
    skuIcons: Record<SkuId, HTMLCanvasElement> | null,
  ): number {
    const cx = W * 0.5;
    const bandCy = H * 0.425 + exitLiftY;
    const bandH = 144 * s;
    const angle = -0.048; // Shared unified tilt for the entire Hard header group!

    const sweepU = clamp01(this.totalT / 0.30);
    const slideX = (1 - easeOutQuart(sweepU)) * (W * 0.95);
    const textU = clamp01((this.totalT - 0.06) / 0.26);
    const textPop = easeOutBack(textU, 1.45);
    const sealU = clamp01((this.totalT - 0.14) / 0.30);

    // 1. Unified Header Group (Band + Headline + Sub-Pill + Double-Leaf Cloud + "难度提升" Tag + Sparkles!)
    ctx.save();
    ctx.translate(cx, bandCy);
    ctx.rotate(angle);
    ctx.scale(exitScale, exitScale);

    // 1a. Full-width Coral-Red Candy-Striped Sweep Band
    this.drawCandyBandLocal(ctx, W, bandH, '#ee6a59', '#f47e6e', slideX, true);

    // 1b. Flat Pure-White Headline (`困难关卡`) + Auto-Fitted Cream Sub-Pill locked inside bandH!
    ctx.save();
    ctx.translate(slideX * 0.22, 0);
    ctx.scale(0.65 + 0.35 * textPop, 0.65 + 0.35 * textPop);
    ctx.globalAlpha *= Math.min(1, textU / 0.35);

    const headSize = bandH * 0.275;
    drawRoundedText(ctx, this.isDifficultyPreview ? '难度暴涨？' : '困难关卡', 0, -bandH * 0.11, {
      weight: 900,
      size: headSize,
      color: '#fffef8',
    });

    const subSize = bandH * 0.102;
    const pillH = bandH * 0.215;
    setRoundedFont(ctx, 800, subSize);
    const measuredSubW = ctx.measureText(this.subtitle).width;
    const pillW = Math.min(W * 0.72, Math.max(158 * s, measuredSubW + 34 * s));
    const pillY = bandH * 0.215;
    roundRectPath(ctx, -pillW * 0.5, pillY - pillH * 0.5, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = '#faf5e4';
    ctx.fill();
    drawRoundedText(ctx, this.subtitle, 0, pillY, {
      weight: 800,
      size: subSize,
      color: '#5a3d29',
      maxWidth: pillW - 18,
    });

    // Flanking ACNH diamond sparkles anchored strictly to bandH (never drifts on wide/narrow screens!)
    const tw = 0.72 + 0.28 * Math.sin(this.clock * 6.0);
    const spX = Math.max(pillW * 0.56, headSize * (this.isDifficultyPreview ? 2.95 : 2.45));
    drawFourPointDiamond(ctx, -spX, bandH * 0.12, 10.5 * s * tw, '#fffdf5', 0, 0.95);
    drawFourPointDiamond(ctx, -spX - 18 * s, -bandH * 0.18, 7.2 * s, '#ffe16b', 0, 0.92);
    drawFourPointDiamond(ctx, spX, -bandH * 0.15, 11.5 * s * (1.2 - tw * 0.3), '#fffdf5', 0, 0.95);
    drawFourPointDiamond(ctx, spX + 18 * s, bandH * 0.10, 7.2 * s * tw, '#ffe16b', 0, 0.92);
    ctx.restore();

    // 1c. Top-Center Double-Leaf Cloud Seal + Tilted Coral `难度提升` Tag grouped right onto band top rim!
    if (sealU > 0) {
      const sealPop = easeOutBack(sealU, 2.0);
      const jw = jellyWave(sealU, 2.4, 4.6);
      const sealW = bandH * 0.62;
      const sealH = sealW / kit.aspect('intro_seal_double_leaf');
      const sealY = -bandH * 0.52 - (1 - easeOutCubic(sealU)) * 24 * s;

      ctx.save();
      ctx.translate(0, sealY);
      ctx.rotate(-angle * 0.45); // Slight organic counter-settle while staying anchored to band rim!
      ctx.scale((0.35 + 0.65 * sealPop) * (1 + jw * 0.12), (0.35 + 0.65 * sealPop) * (1 - jw * 0.13));
      ctx.shadowColor = 'rgba(72, 46, 30, 0.16)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      kit.draw(ctx, 'intro_seal_double_leaf', -sealW * 0.5, -sealH * 0.5, sealW, sealH);
      ctx.shadowColor = 'transparent';

      // Coral "难度提升" pill tag — text locked 100% dead-center inside `intro_tag_coral`!
      const tagH = sealH * 0.32;
      const tagW = tagH * 2.85;
      ctx.save();
      ctx.translate(sealW * 0.42, -sealH * 0.34);
      ctx.rotate(0.11);
      kit.drawPill(ctx, 'intro_tag_coral', -tagW * 0.5, -tagH * 0.5, tagW, tagH, 0.32);
      drawRoundedText(ctx, this.isDifficultyPreview ? '海风预告' : '难度提升', 0, (0.494 - 0.5) * tagH, {
        weight: 900,
        size: tagH * 0.48,
        color: '#fffef8',
      });
      ctx.restore();
      ctx.restore();
    }

    ctx.restore();

    return this.drawOrderRow(ctx, W, s, bandCy + bandH * .5 * exitScale + 14 * s, exitScale, kit, skuIcons, .18);
  }

  // ── TIER 3: Super Hard / Chapter Boss Opening (100% Unified Component Group!) ──
  private drawSuperHardShowcase(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    s: number,
    exitLiftY: number,
    exitScale: number,
    kit: BrimSpriteKit,
    skuIcons: Record<SkuId, HTMLCanvasElement> | null,
  ): number {
    const cx = W * 0.5;
    const bandCy = H * 0.405 + exitLiftY;
    const bandH = 152 * s;
    const angle = -0.048; // Shared unified tilt for the entire Super Hard header group!

    const yelU = clamp01(this.totalT / 0.30);
    const yelSlideX = -(1 - easeOutQuart(yelU)) * (W * 0.95);
    const blueU = clamp01((this.totalT - 0.06) / 0.32);
    const sealU = clamp01((this.totalT - 0.16) / 0.30);

    // 1. Unified Header Group (Yellow Band + Crown Seal + Royal-Blue Ribbon + `"极难挑战"` + `"极难"` Tag + Sub-Pill!)
    ctx.save();
    ctx.translate(cx, bandCy);
    ctx.rotate(angle);
    ctx.scale(exitScale, exitScale);

    // 1a. Broad Full-Width Butter-Yellow Diagonal-Striped Sweep Band
    this.drawCandyBandLocal(ctx, W, bandH, '#f6c93b', '#fbe178', yelSlideX, false);

    // 1b. Top-Center Flat-Gold Crown Cloud Medallion anchored directly to band top rim!
    const sealW = bandH * 0.64;
    const sealH = sealW / kit.aspect('intro_seal_crown');
    const sealY = -bandH * 0.56 - (sealU > 0 ? (1 - easeOutCubic(sealU)) * 28 * s : 28 * s);
    if (sealU > 0) {
      const sealPop = easeOutBack(sealU, 2.1);
      const jw = jellyWave(sealU, 2.5, 4.5);

      // Subtle concentric static-breathing halo behind the crown cloud
      const haloR = sealW * (0.62 + 0.04 * Math.sin(this.clock * 4.2));
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 253, 245, 0.48)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, sealY, haloR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 253, 245, 0.24)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, sealY, haloR + 13 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(0, sealY);
      ctx.rotate(-angle * 0.45);
      ctx.scale((0.32 + 0.68 * sealPop) * (1 + jw * 0.14), (0.32 + 0.68 * sealPop) * (1 - jw * 0.14));
      ctx.shadowColor = 'rgba(40, 56, 110, 0.22)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      kit.draw(ctx, 'intro_seal_crown', -sealW * 0.5, -sealH * 0.5, sealW, sealH);
      ctx.shadowColor = 'transparent';
      ctx.restore();
    }

    // 1c. Royal-Blue Curved Hero Ribbon + `"极难挑战"` locked to EXACT measured ribbon center (mid_cy = 0.347)!
    if (blueU > 0) {
      const blueSlideX = (1 - easeOutQuart(blueU)) * (W * 0.72);
      const bluePop = easeOutBack(blueU, 1.55);
      const ribW = Math.min(W * 0.84, 326 * s);
      const ribH = ribW / kit.aspect('intro_ribbon_blue');
      const ribCenterY = -bandH * 0.01;

      ctx.save();
      ctx.translate(blueSlideX, ribCenterY);
      ctx.scale(0.62 + 0.38 * bluePop, 0.70 + 0.30 * bluePop);
      ctx.shadowColor = 'rgba(42, 62, 126, 0.24)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      kit.draw(ctx, 'intro_ribbon_blue', -ribW * 0.5, -ribH * 0.5, ribW, ribH);
      ctx.shadowColor = 'transparent';

      // Exact arched optical alignment following the rainbow curve of `intro_ribbon_blue`!
      drawArcedRoundedText(ctx, '极难挑战', 0, (0.352 - 0.5) * ribH, ribH * 0.088, {
        weight: 900,
        size: ribH * 0.355,
        color: '#fffef8',
      });

      // Coral `"极难"` mini tag seated cleanly on the upper-right shoulder (zero collision with headline!)
      const tagH = ribH * 0.275;
      const tagW = tagH * 2.28;
      ctx.save();
      ctx.translate(ribW * 0.255, -ribH * 0.49);
      ctx.rotate(0.08);
      kit.drawPill(ctx, 'intro_tag_coral', -tagW * 0.5, -tagH * 0.5, tagW, tagH, 0.35);
      drawRoundedText(ctx, '极难', 0, (0.494 - 0.5) * tagH, {
        weight: 900,
        size: tagH * 0.53,
        color: '#fffef8',
      });
      ctx.restore();
      ctx.restore();

      // Auto-fitted Cream Chapter Exam sub-pill nestled cleanly on the lower yellow stripe!
      const subSize = bandH * 0.098;
      const pillH = bandH * 0.205;
      setRoundedFont(ctx, 900, subSize);
      const measuredSubW = ctx.measureText(this.subtitle).width;
      const pillW = Math.min(W * 0.68, Math.max(154 * s, measuredSubW + 34 * s));
      const pillY = bandH * 0.335;
      ctx.save();
      ctx.translate(yelSlideX * 0.18, pillY);
      ctx.globalAlpha *= clamp01((this.totalT - 0.14) / 0.22);
      roundRectPath(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = '#faf5e4';
      ctx.fill();
      drawRoundedText(ctx, this.subtitle, 0, 0, {
        weight: 900,
        size: subSize,
        color: '#5a3d29',
        maxWidth: pillW - 18,
      });
      ctx.restore();
    }

    // Twinkling ACNH 4-point diamond sparkles anchored relative to bandH
    const tw = 0.7 + 0.3 * Math.sin(this.clock * 6.4);
    drawFourPointDiamond(ctx, -bandH * 0.94, -bandH * 0.56, 9.5 * s * tw, '#fffdf5', 0, 0.95);
    drawFourPointDiamond(ctx, bandH * 0.52, -bandH * 0.86, 12 * s * (1.2 - tw * 0.3), '#fffdf5', 0, 0.95);
    drawFourPointDiamond(ctx, bandH * 1.02, -bandH * 0.36, 9.5 * s * tw, '#fffdf5', 0, 0.92);

    ctx.restore();

    return this.drawOrderRow(ctx, W, s, bandCy + bandH * .5 * exitScale + 14 * s, exitScale, kit, skuIcons, .22);
  }

  /** Renders silky smooth curved comet ribbons + glowing flying goal tokens locking into the top HUD! */
  private drawFlyingGoalTokens(
    ctx: CanvasRenderingContext2D,
    s: number,
    kit: BrimSpriteKit,
    skuIcons: Record<SkuId, HTMLCanvasElement> | null,
  ): void {
    for (const it of this.items) {
      if (!it.launched || it.flightT >= 0.995) continue;
      const u = it.flightT;

      // 1. Continuous 16-segment tapered glowing comet ribbon behind the flying icon (silky liquid light against sky & sea!)
      const tailSamples = 16;
      const tailLen = 0.34;
      const pts: Array<[number, number]> = [];
      for (let k = 0; k <= tailSamples; k++) {
        const su = Math.max(0, u - (k / tailSamples) * tailLen);
        pts.push(this.evalArc(it, su));
      }

      const fadeEnd = u > 0.84 ? Math.max(0, 1 - (u - 0.84) / 0.16) : 1;
      for (let k = 0; k < tailSamples; k++) {
        const frac = 1 - k / tailSamples; // 1 at head, 0 at tip
        const [x0, y0] = pts[k];
        const [x1, y1] = pts[k + 1];
        // Outer luminous colored sea-mint / warm-gold ribbon
        ctx.save();
        ctx.strokeStyle = it.trailColorA;
        ctx.globalAlpha = frac * frac * 0.68 * fadeEnd;
        ctx.lineWidth = (4 + frac * 21) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // Inner sunlit butter-gold streak
        ctx.strokeStyle = it.trailColorB;
        ctx.globalAlpha = frac * frac * 0.88 * fadeEnd;
        ctx.lineWidth = (2 + frac * 11) * s;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // Crisp bright cream highlight spine
        ctx.strokeStyle = '#fffdf5';
        ctx.globalAlpha = frac * frac * 0.82 * fadeEnd;
        ctx.lineWidth = (1 + frac * 4.2) * s;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.restore();
      }

      // A single matching emblem flies from the large card into its live slot.
      const [px, py] = pts[0];
      const [pxPrev, pyPrev] = pts[1];
      const bankRot = Math.max(-0.28, Math.min(0.28, (px - pxPrev) * 0.015));

      let tokenScale = 1.0;
      if (u < 0.18) {
        tokenScale = 0.78 + 0.34 * easeOutBack(u / 0.18, 1.8);
      } else if (u < 0.82) {
        tokenScale = 1.08 - ((u - 0.18) / 0.64) * 0.34;
      } else {
        const k = (u - 0.82) / 0.18;
        tokenScale = Math.max(0.42, 0.74 - k * 0.32);
      }

      ctx.save();
      ctx.globalAlpha = fadeEnd;
      ctx.translate(px, py);
      ctx.rotate(bankRot);
      ctx.scale(tokenScale, tokenScale);

      // Soft warm glowing aura disc behind flying icon
      const auraR = 30 * s;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, auraR);
      g.addColorStop(0, 'rgba(255, 253, 240, 0.92)');
      g.addColorStop(0.55, 'rgba(255, 232, 138, 0.42)');
      g.addColorStop(1, 'rgba(255, 232, 138, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      drawOrderIcon(ctx, kit, skuIcons, it, 0, 0, 46 * s);
      ctx.restore();
    }
  }

  private drawBurstParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const u = clamp01(p.t / p.dur);
      const pop = u < 0.16 ? easeOutBack(u / 0.16, 1.4) : 1 - Math.max(0, (u - 0.62) / 0.38);
      const alpha = u > 0.65 ? Math.max(0, 1 - (u - 0.65) / 0.35) : 0.95;
      if (pop <= 0.02 || alpha <= 0.01) continue;

      if (p.kind === 'diamond') {
        drawFourPointDiamond(ctx, p.x, p.y, p.size * pop, p.color, p.rot * 0.3, alpha);
      } else if (p.kind === 'bubble') {
        ctx.save();
        ctx.globalAlpha = alpha * 0.78;
        ctx.strokeStyle = '#fffdf5';
        ctx.fillStyle = 'rgba(220, 252, 248, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.7 * pop, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'leaf') {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(pop, pop);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.9, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Crisp flat ACNH confetti triangle / ribbon bar
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(pop, pop);
        ctx.fillStyle = p.color;
        roundRectPath(ctx, -p.size * 0.75, -p.size * 0.32, p.size * 1.5, p.size * 0.64, 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
