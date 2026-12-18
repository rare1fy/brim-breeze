// 《满杯海风》 (Brim & Breeze) Non-Blocking 2D Floating VFX & Fly-To-Goal Feedback Engine
// Synchronized with 3D Board Choreography:
//   1. Supports exact `delay` scheduling driven by `update(dt)` so flying pills, combo stickers, and
//      cooler opens fire at the exact millisecond the 3D transfers finish & packs pop!
//   2. Fires `onArcArrive(arcKind, sku, toX, toY)` when each flying pill hits the Top Goal Island so the
//      HUD counter & spring progress bar jump/squish-pop right on impact!
//   3. Preserves 100% of our original hand-painted NB3 die-cut stickers (`vfx_sticker_combo2`,
//      `vfx_sticker_combo3`, `vfx_sticker_perfect_clear`) with live BrimBreezeRounded cheerful
//      interjections and the current streak rendered right on the sticker!

import type { SkuId } from '../../core/skus';
import { getMessages, isEn } from '../../i18n/index';
import { drawArcedRoundedText, drawRoundedText, setRoundedFont, type BrimSpriteId, type BrimSpriteKit } from './spriteKit';
import { easeOutBack, jellyWave } from './uiMotion';

export type VfxEventKind =
  | 'pack_single'
  | 'combo2'
  | 'combo3'
  | 'perfect_clear'
  | 'level_clear'
  | 'cooler_open'
  | 'hammer_boom'
  | 'wand_clear';

export type ArcGoalKind = 'pack' | 'cooler';

export interface SpawnVfxOptions {
  delay?: number;
  sku?: SkuId;
  comboCount?: number;
}

interface DelayedSpawn {
  wait: number;
  kind: VfxEventKind;
  x: number;
  y: number;
  viewW: number;
  scoreText?: string;
  targetPt?: [number, number] | null;
  sku?: SkuId;
  comboCount?: number;
}

interface FloatingSticker {
  spriteId: BrimSpriteId;
  x: number;
  y: number;
  baseW: number;
  t: number;
  dur: number;
  driftY: number;
  rot: number;
  /** Optional live headline rendered in the exact tilted NB3 sticker style inside the blank original sticker! */
  liveHeadline?: string;
  /** A streak is distinct from the number of completed boxes and the score multiplier. */
  liveMult?: string;
  liveTextColor?: string;
  liveStrokeColor?: string;
  liveTextTilt?: number;
  /** Vertical offset fraction of dh for tool stickers whose icon sits at the top. */
  liveOffsetYFrac?: number;
  /** True for celebration banners (combos / clear) that reserve the upper-right cheer slot. */
  isCheer?: boolean;
  /** Optional score chip floating cleanly right below the sticker (e.g. "+250") */
  subLabel?: string;
  alwaysShowSubLabel?: boolean;
}

const ARC_IMPACT = 0.88;

interface FlyingScoreArc {
  arcKind: ArcGoalKind | 'bonus';
  sku?: SkuId;
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  label: string;
  pillSprite: BrimSpriteId;
  textColor: string;
  iconId: BrimSpriteId;
  scale: number;
  t: number;
  dur: number;
  arrived: boolean;
}

interface BurstParticle {
  spriteId: BrimSpriteId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  rot: number;
  vRot: number;
  t: number;
  dur: number;
}

/** Maps any combo streak >= 2 onto our exact original NB3 hand-painted sticker art + cheerful localized interjection! */
function getComboStickerSpec(comboCount: number): {
  spriteId: BrimSpriteId;
  headline: string;
  mult: string;
  textColor: string;
  strokeColor?: string;
  tilt: number;
  baseW: number;
} {
  const n = Math.max(2, Math.round(comboCount));
  const v = getMessages().vfx;
  if (n === 2) {
    return {
      spriteId: 'vfx_sticker_combo2',
      headline: v.combo2Head,
      mult: v.comboStreak(2),
      textColor: '#663a1a',
      strokeColor: '#fff8e2',
      tilt: -0.105,
      baseW: isEn() ? 168 : 162,
    };
  }
  if (n === 3) {
    return {
      spriteId: 'vfx_sticker_combo3',
      headline: v.combo3Head,
      mult: v.comboStreak(3),
      textColor: '#663a1a',
      strokeColor: '#fff8e4',
      tilt: -0.102,
      baseW: isEn() ? 176 : 172,
    };
  }
  if (n === 4) {
    return {
      spriteId: 'vfx_sticker_combo3',
      headline: v.combo4Head,
      mult: v.comboStreak(4),
      textColor: '#663a1a',
      strokeColor: '#fff8e4',
      tilt: -0.102,
      baseW: isEn() ? 182 : 178,
    };
  }
  return {
    spriteId: 'vfx_sticker_perfect_clear',
    headline: v.combo5Head,
    mult: v.comboStreak(n),
    textColor: '#fffdf2',
    strokeColor: undefined,
    tilt: -0.075,
    baseW: 192,
  };
}

export class BrimVfxOverlay {
  private readonly pending: DelayedSpawn[] = [];
  private readonly stickers: FloatingSticker[] = [];
  private readonly arcs: FlyingScoreArc[] = [];
  private readonly particles: BurstParticle[] = [];

  onArcArrive: ((kind: ArcGoalKind, sku: SkuId | undefined, toX: number, toY: number) => void) | null = null;

  hasActive(): boolean {
    return (
      this.pending.length > 0 ||
      this.stickers.length > 0 ||
      this.arcs.length > 0 ||
      this.particles.length > 0
    );
  }

  /** Keep the speech bubble out of the space reserved for a queued or playing celebration. */
  hasCheer(): boolean {
    return this.stickers.some(s => !!s.isCheer) || this.pending.some(d =>
      d.kind === 'combo2' || d.kind === 'combo3' || d.kind === 'perfect_clear' || d.kind === 'level_clear');
  }

  /** True while any flying goal pill is still queued or mid-flight toward the top Goal HUD! */
  hasActiveArcs(): boolean {
    if (this.arcs.length > 0) return true;
    for (const d of this.pending) {
      if (d.kind === 'pack_single' || d.kind === 'cooler_open') {
        return true;
      }
    }
    return false;
  }

  clear(): void {
    this.pending.length = 0;
    this.stickers.length = 0;
    this.arcs.length = 0;
    this.particles.length = 0;
  }

  spawn(
    kind: VfxEventKind,
    x: number,
    y: number,
    viewW: number,
    scoreText?: string,
    targetPt?: [number, number] | null,
    opts?: SpawnVfxOptions,
  ): void {
    const delay = opts?.delay ?? 0;
    if (delay > 0.004) {
      this.pending.push({
        wait: delay,
        kind,
        x,
        y,
        viewW,
        scoreText,
        targetPt,
        sku: opts?.sku,
        comboCount: opts?.comboCount,
      });
      return;
    }
    this.spawnImmediate(kind, x, y, viewW, scoreText, targetPt, opts?.sku, opts?.comboCount);
  }

  private clearCheer(): void {
    for (let i = this.stickers.length - 1; i >= 0; i--) {
      if (this.stickers[i].isCheer) this.stickers.splice(i, 1);
    }
  }

  private spawnImmediate(
    kind: VfxEventKind,
    x: number,
    y: number,
    viewW: number,
    scoreText?: string,
    targetPt?: [number, number] | null,
    sku?: SkuId,
    comboCount?: number,
  ): void {
    const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
    const gx = targetPt ? targetPt[0] : viewW * 0.5;
    const gy = targetPt ? targetPt[1] : 84;
    const v = getMessages().vfx;

    if (kind === 'pack_single') {
      const sideBias = x < viewW * 0.5 ? -58 * scale : 58 * scale;
      const bonus = !targetPt;
      this.arcs.push({
        arcKind: bonus ? 'bonus' : 'pack',
        sku,
        fromX: x,
        fromY: y - 35 * scale,
        ctrlX: bonus ? x : Math.max(32, Math.min(viewW - 32, (x + gx) * 0.5 + sideBias)),
        ctrlY: bonus ? y - 52 * scale : gy + (y - gy) * 0.22,
        toX: bonus ? x : gx,
        toY: bonus ? y - 65 * scale : gy,
        label: (bonus ? v.bonusPrefix : '') + (scoreText ?? '+100'),
        pillSprite: bonus ? 'btn_cta_yellow_stripe' : 'cta_primary_teal_arched',
        textColor: bonus ? '#5a3d29' : '#fffef8',
        iconId: 'vfx_pt_star_gold',
        scale,
        t: 0,
        // Gift box reaches its target at 0.78 s, the score starts at 0.14 s.
        dur: bonus ? 0.68 : (0.78 - 0.14) / ARC_IMPACT,
        arrived: false,
      });
      this.spawnParticles(x, y, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_water_splash'], 3, scale * 0.64);
    } else if (kind === 'cooler_open') {
      this.arcs.push({
        arcKind: 'cooler',
        fromX: x,
        fromY: y - 30 * scale,
        ctrlX: (x + gx) * 0.5 + 34 * scale,
        ctrlY: gy + (y - gy) * 0.22,
        toX: gx,
        toY: gy,
        label: scoreText ?? v.coolerOpenScore(80),
        pillSprite: 'btn_cta_yellow_stripe',
        textColor: '#5a3d29',
        iconId: 'vfx_pt_ice_cube',
        scale,
        t: 0,
        dur: 1.02,
        arrived: false,
      });
      this.spawnParticles(x, y, ['vfx_pt_hemp_rope', 'vfx_pt_ice_cube', 'vfx_pt_star_gold'], 5, scale * 0.73);
    } else if (kind === 'combo2' || kind === 'combo3') {
      const cnt = comboCount ?? (kind === 'combo3' ? 3 : 2);
      this.clearCheer();
      const spec = getComboStickerSpec(cnt);
      this.stickers.push({
        spriteId: spec.spriteId,
        x,
        y,
        baseW: Math.min(spec.baseW * scale, viewW * 0.282),
        t: 0,
        dur: cnt >= 3 ? 1.38 : 1.24,
        driftY: -5 * scale,
        rot: cnt % 2 === 0 ? -0.022 : 0.020,
        liveHeadline: spec.headline,
        liveMult: spec.mult,
        liveTextColor: spec.textColor,
        liveStrokeColor: spec.strokeColor,
        liveTextTilt: spec.tilt,
        isCheer: true,
        subLabel: scoreText,
        alwaysShowSubLabel: Boolean(scoreText),
      });
      this.spawnParticles(
        x,
        y,
        cnt >= 3
          ? ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_wind_ring']
          : ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_mint_leaf'],
        cnt >= 4 ? 15 : cnt === 3 ? 13 : 10,
        scale * (cnt >= 3 ? 0.96 : 0.92),
      );
    } else if (kind === 'perfect_clear') {
      this.clearCheer();
      this.stickers.push({
        spriteId: 'vfx_sticker_perfect_clear',
        x,
        y,
        baseW: viewW * 0.33,
        t: 0,
        dur: 2.02,
        driftY: -5 * scale,
        rot: 0,
        liveHeadline: v.perfectClearHead,
        liveMult: scoreText ?? v.perfectClearSub,
        liveTextColor: '#fffdf2',
        liveTextTilt: -0.072,
        isCheer: true,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_soap_bubble'],
        15,
        scale * 0.98,
      );
    } else if (kind === 'level_clear') {
      this.clearCheer();
      this.stickers.push({
        spriteId: 'vfx_sticker_perfect_clear',
        x,
        y,
        baseW: viewW * 0.33,
        t: 0,
        dur: 1.30,
        driftY: -5 * scale,
        rot: 0,
        liveHeadline: v.levelClearHead,
        liveMult: scoreText ?? v.levelClearSub,
        liveTextColor: '#fffdf2',
        liveTextTilt: -0.072,
        isCheer: true,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_soap_bubble', 'vfx_pt_mint_leaf'],
        20,
        scale * 1.05,
      );
    } else if (kind === 'hammer_boom') {
      const en = isEn();
      this.stickers.push({
        spriteId: en ? 'vfx_sticker_hammer_blank' : 'vfx_sticker_hammer_boom',
        x,
        y: y - 14 * scale,
        baseW: (en ? 108 : 96) * scale,
        t: 0,
        dur: 1.28,
        driftY: -38 * scale,
        rot: 0.04,
        liveHeadline: en ? v.hammerHead : undefined,
        liveMult: en ? v.hammerSub : undefined,
        liveTextColor: '#fffef4',
        liveStrokeColor: '#c44a38',
        liveTextTilt: -0.05,
        liveOffsetYFrac: 0.165,
      });
      this.spawnParticles(x, y, ['vfx_pt_ice_cube', 'vfx_pt_water_splash', 'vfx_pt_star_gold'], 10, scale * 0.88);
    } else if (kind === 'wand_clear') {
      const en = isEn();
      this.stickers.push({
        spriteId: en ? 'vfx_sticker_wand_blank' : 'vfx_sticker_wand_clear',
        x,
        y,
        baseW: (en ? 118 : 112) * scale,
        t: 0,
        dur: 1.34,
        driftY: -36 * scale,
        rot: -0.03,
        liveHeadline: en ? v.wandHead : undefined,
        liveMult: en ? v.wandSub : undefined,
        liveTextColor: '#5c381c',
        liveStrokeColor: '#e4fbf4',
        liveTextTilt: -0.04,
        liveOffsetYFrac: 0.165,
      });
      this.spawnParticles(x, y, ['vfx_pt_wind_ring', 'vfx_pt_star_gold', 'vfx_pt_mint_leaf'], 11, scale * 0.90);
    }
  }

  readonly capture = __DEV__ ? {
    /** Pinned demo combo banner in the open Seaside Vista window for U06 QA screenshots! */
    spawnPinnedComboDemo: (cx: number, cy: number, viewW: number, comboCount = 2): void => {
      this.clear();
      const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
      const spec = getComboStickerSpec(comboCount);
        this.stickers.push({
          spriteId: spec.spriteId,
          x: cx,
          y: cy,
          baseW: Math.min(spec.baseW * scale, viewW * 0.282),
          t: 0.24,
          dur: 6.0,
          driftY: -4 * scale,
          rot: -0.02,
          liveHeadline: spec.headline,
          liveMult: spec.mult,
          liveTextColor: spec.textColor,
          liveStrokeColor: spec.strokeColor,
          liveTextTilt: spec.tilt,
          isCheer: true,
          subLabel: '+250',
          alwaysShowSubLabel: true,
        });
      this.spawnParticles(cx, cy + 4, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_confetti_quad'], 6, scale * 0.86);
      for (let i = 0; i < 6; i++) this.update(0.016);
    },
    /** Pinned mid-flight +100 score arc demo for visual verification of Plan A non-blocking fly-to-goal VFX! */
    spawnPinnedFlyArcDemo: (fromX: number, fromY: number, toX: number, toY: number, viewW: number): void => {
      const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
      this.arcs.push({
        arcKind: 'pack',
        fromX,
        fromY,
        ctrlX: (fromX + toX) * 0.5 - 32 * scale,
        ctrlY: toY + (fromY - toY) * 0.22,
        toX,
        toY,
        label: '+100',
        pillSprite: 'cta_primary_teal_arched',
        textColor: '#fffef8',
        iconId: 'vfx_pt_star_gold',
        scale,
        t: 3.1,
        dur: 6.0,
        arrived: false,
      });
      this.spawnParticles(fromX, fromY, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf'], 5, scale * 0.78);
      for (let i = 0; i < 4; i++) this.update(0.016);
    },
  } : undefined;

  private spawnParticles(
    x: number,
    y: number,
    pool: readonly BrimSpriteId[],
    count: number,
    scale: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (56 + Math.random() * 98) * scale;
      this.particles.push({
        spriteId: pool[i % pool.length],
        x: x + Math.cos(ang) * 10 * scale,
        y: y + Math.sin(ang) * 8 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (76 + Math.random() * 54) * scale,
        gravity: 225 * scale,
        size: (15 + Math.random() * 12) * scale,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 5.2,
        t: 0,
        dur: 0.72 + Math.random() * 0.34,
      });
    }
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const d = this.pending[i];
      d.wait -= cdt;
      if (d.wait <= 0) {
        this.pending.splice(i, 1);
        this.spawnImmediate(d.kind, d.x, d.y, d.viewW, d.scoreText, d.targetPt, d.sku, d.comboCount);
      }
    }

    for (let i = this.stickers.length - 1; i >= 0; i--) {
      const s = this.stickers[i];
      s.t += cdt;
      if (s.t >= s.dur) this.stickers.splice(i, 1);
    }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t += cdt;
      if (a.arcKind !== 'bonus' && !a.arrived && a.t >= a.dur * ARC_IMPACT) {
        a.arrived = true;
        this.onArcArrive?.(a.arcKind, a.sku, a.toX, a.toY);
      }
      if (a.t >= a.dur) this.arcs.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += cdt;
      if (p.t >= p.dur) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * cdt;
      p.vx *= Math.pow(0.45, cdt);
      p.x += p.vx * cdt;
      p.y += p.vy * cdt;
      p.rot += p.vRot * cdt;
    }
  }

  draw(ctx: CanvasRenderingContext2D, kit: BrimSpriteKit): void {
    // 1. Modular Lightweight Beach Particles
    for (const p of this.particles) {
      const u = p.t / p.dur;
      const pop = u < 0.24 ? easeOutBack(u / 0.24, 1.75) : Math.min(1, (1 - u) / 0.35);
      const alpha = 0.95 * Math.min(1, (1 - u) / 0.32);
      const sz = p.size * pop;
      kit.drawContain(ctx, p.spriteId, p.x, p.y, sz, sz, p.rot, alpha);
    }

    // 2. Non-Blocking Fly-To-Goal Score Pills
    const evalArcPos = (a: FlyingScoreArc, uVal: number): [number, number, number] => {
      const bonus = a.arcKind === 'bonus';
      const f = Math.max(0, Math.min(1, (uVal - 0.27) / (ARC_IMPACT - 0.27)));
      const e = bonus ? 1 - (1 - uVal) ** 2 : f * f * (3 - 2 * f);
      const hoverLift = bonus ? 0 : -18 * a.scale * (1 - (1 - Math.min(1, uVal / 0.27)) ** 2) * (1 - e);
      const inv = 1 - e;
      const px = inv * inv * a.fromX + 2 * inv * e * a.ctrlX + e * e * a.toX;
      const py = inv * inv * a.fromY + 2 * inv * e * a.ctrlY + e * e * a.toY + hoverLift;
      return [px, py, e];
    };

    for (const a of this.arcs) {
      const u = Math.min(1, a.t / a.dur);
      const [px, py, e] = evalArcPos(a, u);

      const fadeEnd = u > 0.85 ? Math.max(0, 1 - (u - 0.85) / 0.15) : 1;
      const ribbonOuter =
        a.arcKind === 'cooler' ? '#f6c93b' : '#34bfb0';
      const ribbonCore = '#fff8cf';

      const segs = 10;
      const trailSpan = 0.115;
      const trailVis = a.arcKind === 'bonus' ? 0 : Math.min(1, Math.max(0, (u - 0.24) / 0.14)) * fadeEnd;
      let prevX = px;
      let prevY = py;
      if (trailVis > 0.01) {
        for (let tr = 1; tr <= segs; tr++) {
          const tu = Math.max(0, u - (tr / segs) * trailSpan);
          const [tx, ty] = evalArcPos(a, tu);
          const frac = 1 - tr / segs;

          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = ribbonOuter;
          ctx.globalAlpha = frac * frac * 0.44 * trailVis;
          ctx.lineWidth = (1.5 + frac * 6) * a.scale;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          ctx.strokeStyle = ribbonCore;
          ctx.globalAlpha = frac * frac * 0.72 * trailVis;
          ctx.lineWidth = (0.8 + frac * 3) * a.scale;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();

          prevX = tx;
          prevY = ty;
        }
      }

      if (trailVis > 0.05) {
        for (let tr = 1; tr <= 2; tr++) {
          const [tx, ty] = evalArcPos(a, Math.max(0, u - tr * 0.044));
          const sz = (11.5 - tr * 2.5) * a.scale;
          const ta = (0.78 - tr * 0.22) * trailVis;
          kit.drawContain(ctx, 'vfx_pt_star_gold', tx, ty, sz, sz, tr * 0.7 + u * 4.2, ta);
        }
      }

      const pop = 0.5 + 0.5 * easeOutBack(Math.min(1, u / 0.19), 1.65);
      const fly = a.arcKind === 'bonus' ? 0 : e;
      const sx = pop * (1 - fly * 0.56);
      const sy = sx;
      const alpha = a.arcKind === 'bonus' ? Math.min(1, (1 - u) / 0.34) : fadeEnd;

      setRoundedFont(ctx, 900, 13 * a.scale);
      const measuredW = ctx.measureText(a.label).width;
      const pillW = Math.max(66 * a.scale, measuredW + 38 * a.scale);
      const pillH = 29 * a.scale;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.scale(sx, sy);
      // Collapse the score to a single glint before it crosses the character and counter.
      const labelOpacity = Math.max(0, Math.min(1, (0.66 - fly) / 0.28));
      if (labelOpacity > 0) {
        ctx.save();
        ctx.globalAlpha *= labelOpacity;
        ctx.shadowColor = 'rgba(64, 42, 24, 0.22)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2.5;
        kit.drawPill(ctx, a.pillSprite, -pillW * 0.5, -pillH * 0.5, pillW, pillH, 0.28);
        ctx.shadowColor = 'transparent';

        const faceY = a.pillSprite === 'btn_cta_yellow_stripe' ? 0 : -pillH * 0.042;
        kit.drawContain(ctx, a.iconId, -pillW * 0.5 + 16 * a.scale, faceY, 17 * a.scale, 17 * a.scale);
        drawRoundedText(ctx, a.label, 8 * a.scale, faceY, {
          weight: 900,
          size: 13 * a.scale,
          color: a.textColor,
          maxWidth: pillW - 30 * a.scale,
        });
        ctx.restore();
      }
      if (labelOpacity < 1) {
        const sz = 34 * a.scale;
        kit.drawContain(ctx, a.iconId, 0, 0, sz, sz, (fly - 1) * 2.4, 1 - labelOpacity);
      }
      ctx.restore();
    }

    // 3. Original hand-painted celebration stickers + live rounded cheer text
    for (const s of this.stickers) {
      const u = Math.min(1, s.t / s.dur);
      let sx = 1.0;
      let sy = 1.0;
      if (u < 0.18) {
        const pop = easeOutBack(u / 0.18, 1.9);
        const w = jellyWave(u / 0.18, 2.0, 4.2);
        sx = (0.40 + 0.60 * pop) * (1 + w * 0.07);
        sy = (0.40 + 0.60 * pop) * (1 - w * 0.08);
      } else if (u > 0.78) {
        const k = (u - 0.78) / 0.22;
        sx = 1.0 + k * 0.05;
        sy = 1.0 + k * 0.05;
      }
      const alpha = u > 0.78 ? Math.max(0, 1 - (u - 0.78) / 0.22) : 0.98;
      const easeDrift = 1 - Math.pow(1 - u, 1.85);
      const cy = s.y + s.driftY * easeDrift;
      const dw = s.baseW;
      const dh = dw / kit.aspect(s.spriteId);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, cy);
      ctx.rotate(s.rot * (1 - easeDrift * 0.5));
      ctx.scale(sx, sy);
      ctx.shadowColor = 'rgba(72, 48, 28, 0.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      kit.draw(ctx, s.spriteId, -dw * 0.5, -dh * 0.5, dw, dh, 1);
      ctx.shadowColor = 'transparent';

      // Render crisp live rounded copy inside the hand-painted sticker (curving cleanly on ribbon banners!)
      if (s.liveHeadline) {
        ctx.save();
        if (s.liveOffsetYFrac) ctx.translate(0, dh * s.liveOffsetYFrac);
        ctx.rotate(s.liveTextTilt ?? -0.10);
        const isToolPlate = Boolean(s.liveOffsetYFrac);
        const len = s.liveHeadline.length;
        const headSz = isToolPlate
          ? dh * 0.165
          : dh * (len <= 3 ? 0.34 : len <= 5 ? 0.29 : 0.235);
        const multSz = isToolPlate
          ? dh * 0.125
          : dh * (s.liveMult && s.liveMult.length <= 4 ? 0.22 : 0.16);
        const headY = s.liveMult ? (isToolPlate ? -dh * 0.065 : -dh * 0.09) : 0;
        const multY = isToolPlate ? dh * 0.09 : dh * 0.21;
        const isRibbon = s.spriteId === 'vfx_sticker_perfect_clear';
        const headOpts = {
          weight: 900 as const,
          size: headSz,
          color: s.liveTextColor ?? '#663a1a',
          strokeColor: s.liveStrokeColor,
          strokeWidth: s.liveStrokeColor ? Math.max(isToolPlate ? 3.2 : 4.6, dh * (isToolPlate ? 0.055 : 0.115)) : 0,
          shadowColor: s.liveStrokeColor ? undefined : 'rgba(24, 48, 128, 0.28)',
          shadowBlur: s.liveStrokeColor ? 0 : 4,
          shadowY: s.liveStrokeColor ? 0 : 2,
          maxWidth: dw * (isToolPlate ? 0.72 : 0.78),
        };
        if (isRibbon) {
          drawArcedRoundedText(ctx, s.liveHeadline, 0, headY, dh * 0.045, headOpts);
        } else {
          drawRoundedText(ctx, s.liveHeadline, 0, headY, headOpts);
        }
        if (s.liveMult) {
          drawRoundedText(ctx, s.liveMult, 0, multY, {
            weight: 900,
            size: multSz,
            color: s.liveTextColor ?? '#663a1a',
            strokeColor: s.liveStrokeColor,
            strokeWidth: s.liveStrokeColor ? Math.max(isToolPlate ? 2.6 : 3.6, dh * (isToolPlate ? 0.045 : 0.088)) : 0,
            shadowColor: s.liveStrokeColor ? undefined : 'rgba(24, 48, 128, 0.24)',
            shadowBlur: s.liveStrokeColor ? 0 : 3,
            shadowY: s.liveStrokeColor ? 0 : 1.5,
            maxWidth: dw * (isToolPlate ? 0.72 : 0.72),
          });
        }
        ctx.restore();
      }

      if (s.subLabel && s.alwaysShowSubLabel) {
        drawRoundedText(ctx, s.subLabel, 0, dh * 0.50, {
          weight: 900,
          size: Math.max(12.5, dw * 0.086),
          color: '#fffef8',
          strokeColor: '#6b4528',
          strokeWidth: 3.8,
        });
      }
      ctx.restore();
    }
  }
}
