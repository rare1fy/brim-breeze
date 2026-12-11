// 《满杯海风》 (Brim & Breeze) Non-Blocking 2D Floating VFX & Fly-To-Goal Feedback Engine
// Plan A Space-Layered Feedback:
//   1. Single pack (+100) / Cooler Open / Served stamps NEVER linger over the board:
//      sleek rounded score pills + golden star trails zip along a smooth Bezier arc straight into
//      the top Goal HUD card in ~0.56s, bursting cleanly on impact without blocking next moves!
//   2. Big Combo / Perfect Clear celebration banners float cleanly inside the open Seaside Vista
//      window ABOVE the wooden bar counter, with snappy 0.82–1.05s timing — zero board occlusion!

import { drawRoundedText, type BrimSpriteId, type BrimSpriteKit } from './spriteKit';

export type VfxEventKind =
  | 'pack_single'
  | 'combo2'
  | 'combo3'
  | 'perfect_clear'
  | 'served_ok'
  | 'cooler_open'
  | 'hammer_boom'
  | 'wand_clear';

interface FloatingSticker {
  spriteId: BrimSpriteId;
  x: number;
  y: number;
  baseW: number;
  t: number;
  dur: number;
  driftY: number;
  rot: number;
  subLabel?: string;
}

interface FlyingScoreArc {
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

export class BrimVfxOverlay {
  private readonly stickers: FloatingSticker[] = [];
  private readonly arcs: FlyingScoreArc[] = [];
  private readonly particles: BurstParticle[] = [];

  hasActive(): boolean {
    return this.stickers.length > 0 || this.arcs.length > 0 || this.particles.length > 0;
  }

  clear(): void {
    this.stickers.length = 0;
    this.arcs.length = 0;
    this.particles.length = 0;
  }

  /**
   * Spawns choreographed non-blocking feedback:
   * - pack_single / cooler_open / served_ok fly swiftly up to targetPt (the matching Goal HUD card!)
   * - combo2 / combo3 / perfect_clear float cleanly inside the open seaside vista window above the board!
   */
  spawn(
    kind: VfxEventKind,
    x: number,
    y: number,
    viewW: number,
    scoreText?: string,
    targetPt?: [number, number] | null,
  ): void {
    const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
    const gx = targetPt ? targetPt[0] : viewW * 0.5;
    const gy = targetPt ? targetPt[1] : 84;

    if (kind === 'pack_single') {
      const sideBias = x < viewW * 0.5 ? -36 * scale : 36 * scale;
      this.arcs.push({
        fromX: x,
        fromY: y - 8 * scale,
        ctrlX: (x + gx) * 0.5 + sideBias,
        ctrlY: Math.min(y, gy) - 24 * scale,
        toX: gx,
        toY: gy,
        label: scoreText ?? '+100',
        pillSprite: 'cta_primary_teal_arched',
        textColor: '#fffef8',
        iconId: 'vfx_pt_star_gold',
        scale,
        t: 0,
        dur: 0.56,
        arrived: false,
      });
      this.spawnParticles(x, y, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_water_splash'], 5, scale * 0.82);
    } else if (kind === 'cooler_open') {
      this.arcs.push({
        fromX: x,
        fromY: y - 10 * scale,
        ctrlX: (x + gx) * 0.5 + 34 * scale,
        ctrlY: Math.min(y, gy) - 18 * scale,
        toX: gx,
        toY: gy,
        label: scoreText ?? '开冰桶 +80',
        pillSprite: 'btn_cta_yellow_stripe',
        textColor: '#5a3d29',
        iconId: 'vfx_pt_ice_cube',
        scale,
        t: 0,
        dur: 0.58,
        arrived: false,
      });
      this.spawnParticles(x, y, ['vfx_pt_hemp_rope', 'vfx_pt_ice_cube', 'vfx_pt_star_gold'], 7, scale * 0.85);
    } else if (kind === 'served_ok') {
      this.arcs.push({
        fromX: x,
        fromY: y,
        ctrlX: (x + gx) * 0.5,
        ctrlY: Math.min(y, gy) - 18 * scale,
        toX: gx,
        toY: gy,
        label: '出杯完成!',
        pillSprite: 'tag_streak_coral',
        textColor: '#fffef8',
        iconId: 'vfx_pt_star_gold',
        scale,
        t: 0,
        dur: 0.54,
        arrived: false,
      });
      this.spawnParticles(gx, gy, ['vfx_pt_star_gold', 'vfx_pt_soap_bubble'], 5, scale * 0.82);
    } else if (kind === 'combo2') {
      this.stickers.push({
        spriteId: 'vfx_sticker_combo2',
        x,
        y,
        baseW: 152 * scale,
        t: 0,
        dur: 0.86,
        driftY: -22 * scale,
        rot: -0.025,
        subLabel: scoreText ?? '+250',
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_mint_leaf'],
        9,
        scale * 0.90,
      );
    } else if (kind === 'combo3') {
      this.stickers.push({
        spriteId: 'vfx_sticker_combo3',
        x,
        y,
        baseW: 174 * scale,
        t: 0,
        dur: 0.96,
        driftY: -24 * scale,
        rot: 0.02,
        subLabel: scoreText ?? '+500',
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_wind_ring'],
        11,
        scale * 0.94,
      );
    } else if (kind === 'perfect_clear') {
      this.stickers.push({
        spriteId: 'vfx_sticker_perfect_clear',
        x,
        y,
        baseW: 186 * scale,
        t: 0,
        dur: 1.08,
        driftY: -22 * scale,
        rot: 0,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_soap_bubble'],
        13,
        scale * 0.96,
      );
    } else if (kind === 'hammer_boom') {
      this.stickers.push({
        spriteId: 'vfx_sticker_hammer_boom',
        x,
        y: y - 14 * scale,
        baseW: 94 * scale,
        t: 0,
        dur: 0.68,
        driftY: -36 * scale,
        rot: 0.04,
      });
      this.spawnParticles(x, y, ['vfx_pt_ice_cube', 'vfx_pt_water_splash', 'vfx_pt_star_gold'], 9, scale * 0.85);
    } else if (kind === 'wand_clear') {
      this.stickers.push({
        spriteId: 'vfx_sticker_wand_clear',
        x,
        y,
        baseW: 108 * scale,
        t: 0,
        dur: 0.74,
        driftY: -34 * scale,
        rot: -0.03,
      });
      this.spawnParticles(x, y, ['vfx_pt_wind_ring', 'vfx_pt_star_gold', 'vfx_pt_mint_leaf'], 10, scale * 0.88);
    }
  }

  /** Pinned demo combo banner in the open Seaside Vista window for U06 QA screenshots! */
  spawnPinnedComboDemo(cx: number, cy: number, viewW: number): void {
    this.clear();
    const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
    this.stickers.push({
      spriteId: 'vfx_sticker_combo2',
      x: cx,
      y: cy,
      baseW: 154 * scale,
      t: 0.22,
      dur: 6.0,
      driftY: -4 * scale,
      rot: -0.02,
      subLabel: '+250',
    });
    this.spawnParticles(cx, cy + 4, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_confetti_quad'], 6, scale * 0.86);
    for (let i = 0; i < 6; i++) this.update(0.016);
  }

  /** Pinned mid-flight +100 score arc demo for visual verification of Plan A non-blocking fly-to-goal VFX! */
  spawnPinnedFlyArcDemo(fromX: number, fromY: number, toX: number, toY: number, viewW: number): void {
    const scale = Math.max(0.84, Math.min(1.12, viewW / 412));
    this.arcs.push({
      fromX,
      fromY,
      ctrlX: (fromX + toX) * 0.5 - 32 * scale,
      ctrlY: Math.min(fromY, toY) - 20 * scale,
      toX,
      toY,
      label: '+100',
      pillSprite: 'cta_primary_teal_arched',
      textColor: '#fffef8',
      iconId: 'vfx_pt_star_gold',
      scale,
      t: 0.26,
      dur: 6.0,
      arrived: false,
    });
    this.spawnParticles(fromX, fromY, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf'], 5, scale * 0.78);
    for (let i = 0; i < 4; i++) this.update(0.016);
  }

  private spawnParticles(
    x: number,
    y: number,
    pool: readonly BrimSpriteId[],
    count: number,
    scale: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (68 + Math.random() * 115) * scale;
      this.particles.push({
        spriteId: pool[i % pool.length],
        x: x + Math.cos(ang) * 10 * scale,
        y: y + Math.sin(ang) * 8 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (82 + Math.random() * 60) * scale,
        gravity: 320 * scale,
        size: (15 + Math.random() * 12) * scale,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7.0,
        t: 0,
        dur: 0.48 + Math.random() * 0.24,
      });
    }
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    for (let i = this.stickers.length - 1; i >= 0; i--) {
      const s = this.stickers[i];
      s.t += cdt;
      if (s.t >= s.dur) this.stickers.splice(i, 1);
    }
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t += cdt;
      if (!a.arrived && a.t >= a.dur * 0.88) {
        a.arrived = true;
        this.spawnParticles(a.toX, a.toY, ['vfx_pt_star_gold', 'vfx_pt_soap_bubble'], 4, a.scale * 0.72);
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
      const pop = u < 0.14 ? (u / 0.14) * 1.14 : u > 0.65 ? Math.max(0, 1 - (u - 0.65) / 0.35) : 1.0;
      const alpha = u > 0.68 ? Math.max(0, 1 - (u - 0.68) / 0.32) : 0.95;
      const sz = p.size * pop;
      kit.drawContain(ctx, p.spriteId, p.x, p.y, sz, sz, p.rot, alpha);
    }

    // 2. Non-Blocking Fly-To-Goal Score Pills (zipping cleanly from board to top Goal HUD!)
    for (const a of this.arcs) {
      const u = Math.min(1, a.t / a.dur);
      // Ease-in-out cubic along parabolic Bezier arc
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) * 0.5;
      const inv = 1 - e;
      const px = inv * inv * a.fromX + 2 * inv * e * a.ctrlX + e * e * a.toX;
      const py = inv * inv * a.fromY + 2 * inv * e * a.ctrlY + e * e * a.toY;

      // Hand-painted NB3 golden star breadcrumb trail behind the flying score badge!
      for (let tr = 1; tr <= 3; tr++) {
        const te = Math.max(0, e - tr * 0.065);
        const tinv = 1 - te;
        const tx = tinv * tinv * a.fromX + 2 * tinv * te * a.ctrlX + te * te * a.toX;
        const ty = tinv * tinv * a.fromY + 2 * tinv * te * a.ctrlY + te * te * a.toY;
        const sz = (12.5 - tr * 2.4) * a.scale;
        const ta = (0.72 - tr * 0.18) * (1 - Math.max(0, (u - 0.78) / 0.22));
        kit.drawContain(ctx, 'vfx_pt_star_gold', tx, ty, sz, sz, tr * 0.65 + u * 4.5, ta);
      }

      const sc =
        u < 0.16
          ? 0.45 + 0.67 * (1 - Math.pow(1 - u / 0.16, 3))
          : u < 0.80
            ? 1.0 - (u - 0.16) * 0.14
            : Math.max(0.35, 0.91 - ((u - 0.80) / 0.20) * 0.56);
      const alpha = u > 0.80 ? Math.max(0, 1 - (u - 0.80) / 0.20) : 0.97;

      const textChars = a.label.length;
      const pillW = Math.max(76, 36 + textChars * 11.5) * a.scale;
      const pillH = 29 * a.scale;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.scale(sc, sc);
      ctx.shadowColor = 'rgba(64, 42, 24, 0.22)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2.5;
      kit.drawPill(ctx, a.pillSprite, -pillW * 0.5, -pillH * 0.5, pillW, pillH, 0.28);
      ctx.shadowColor = 'transparent';

      kit.drawContain(ctx, a.iconId, -pillW * 0.5 + 16 * a.scale, 0, 17 * a.scale, 17 * a.scale);
      drawRoundedText(ctx, a.label, 8 * a.scale, 0.5, {
        weight: 900,
        size: 13 * a.scale,
        color: a.textColor,
      });
      ctx.restore();
    }

    // 3. Space-Layered Celebration Stickers (anchored in the open Seaside Vista window above the board!)
    for (const s of this.stickers) {
      const u = Math.min(1, s.t / s.dur);
      let sc = 1.0;
      if (u < 0.15) {
        const k = u / 0.15;
        sc = 0.35 + 0.78 * (1 - Math.pow(1 - k, 3)); // 0.35 -> 1.13
      } else if (u < 0.28) {
        const k = (u - 0.15) / 0.13;
        sc = 1.13 - 0.13 * k; // settle cleanly to 1.0
      } else if (u > 0.74) {
        const k = (u - 0.74) / 0.26;
        sc = 1.0 + k * 0.05;
      }
      const alpha = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 0.96;
      const easeDrift = 1 - Math.pow(1 - u, 2.2);
      const cy = s.y + s.driftY * easeDrift;
      const dw = s.baseW * sc;
      const dh = dw / kit.aspect(s.spriteId);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, cy);
      ctx.rotate(s.rot * (1 - easeDrift * 0.5));
      ctx.shadowColor = 'rgba(72, 48, 28, 0.20)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      kit.draw(ctx, s.spriteId, -dw * 0.5, -dh * 0.5, dw, dh, 1);

      if (s.subLabel && (s.spriteId === 'vfx_sticker_combo2' || s.spriteId === 'vfx_sticker_combo3')) {
        drawRoundedText(ctx, s.subLabel, 0, dh * 0.44, {
          weight: 900,
          size: Math.max(12, dw * 0.095),
          color: '#fffef8',
          strokeColor: '#6b4528',
          strokeWidth: 3.5,
        });
      }
      ctx.restore();
    }
  }
}
