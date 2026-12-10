// 《满杯海风》 (Brim & Breeze) 2D Floating Sticker & Modular Particle VFX Engine
// Uses the 16 lossless cut VFX sprites (8 ACNH candy-stripe floating stickers + 8 beach particles)
// with Fast-In overshoot (0 -> 1.18 -> 1.0 in 180ms) and Slow-Out buoyant drift!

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
  private readonly particles: BurstParticle[] = [];

  hasActive(): boolean {
    return this.stickers.length > 0 || this.particles.length > 0;
  }

  clear(): void {
    this.stickers.length = 0;
    this.particles.length = 0;
  }

  /** Spawns a choreographed ACNH floating sticker + matching themed particle shower! */
  spawn(
    kind: VfxEventKind,
    x: number,
    y: number,
    viewW: number,
    scoreText?: string,
  ): void {
    const scale = Math.max(0.85, Math.min(1.18, viewW / 412));

    if (kind === 'pack_single') {
      this.stickers.push({
        spriteId: 'vfx_sticker_plus100',
        x,
        y: y - 10 * scale,
        baseW: 112 * scale,
        t: 0,
        dur: 0.98,
        driftY: -54 * scale,
        rot: -0.05,
        subLabel: scoreText,
      });
      this.spawnParticles(x, y, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_water_splash'], 8, scale);
    } else if (kind === 'served_ok') {
      this.stickers.push({
        spriteId: 'vfx_stamp_served_ok',
        x,
        y,
        baseW: 88 * scale,
        t: 0,
        dur: 0.92,
        driftY: -36 * scale,
        rot: 0.08,
      });
      this.spawnParticles(x, y, ['vfx_pt_star_gold', 'vfx_pt_soap_bubble'], 5, scale);
    } else if (kind === 'combo2') {
      this.stickers.push({
        spriteId: 'vfx_sticker_combo2',
        x,
        y,
        baseW: 204 * scale,
        t: 0,
        dur: 1.32,
        driftY: -44 * scale,
        rot: -0.03,
        subLabel: scoreText ?? 'COMBO ×2 · +250',
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_mint_leaf', 'vfx_pt_water_splash'],
        14,
        scale * 1.12,
      );
    } else if (kind === 'combo3') {
      this.stickers.push({
        spriteId: 'vfx_sticker_combo3',
        x,
        y,
        baseW: 218 * scale,
        t: 0,
        dur: 1.48,
        driftY: -48 * scale,
        rot: 0.025,
        subLabel: scoreText ?? 'COMBO ×3 · +500',
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_wind_ring', 'vfx_pt_water_splash'],
        18,
        scale * 1.2,
      );
    } else if (kind === 'perfect_clear') {
      this.stickers.push({
        spriteId: 'vfx_sticker_perfect_clear',
        x,
        y,
        baseW: 236 * scale,
        t: 0,
        dur: 1.65,
        driftY: -40 * scale,
        rot: 0,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_soap_bubble', 'vfx_pt_mint_leaf'],
        22,
        scale * 1.25,
      );
    } else if (kind === 'cooler_open') {
      this.stickers.push({
        spriteId: 'vfx_sticker_cooler_open',
        x,
        y: y - 14 * scale,
        baseW: 102 * scale,
        t: 0,
        dur: 1.12,
        driftY: -48 * scale,
        rot: -0.06,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_hemp_rope', 'vfx_pt_ice_cube', 'vfx_pt_water_splash', 'vfx_pt_star_gold'],
        12,
        scale,
      );
    } else if (kind === 'hammer_boom') {
      this.stickers.push({
        spriteId: 'vfx_sticker_hammer_boom',
        x,
        y: y - 10 * scale,
        baseW: 118 * scale,
        t: 0,
        dur: 1.05,
        driftY: -42 * scale,
        rot: 0.05,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_ice_cube', 'vfx_pt_water_splash', 'vfx_pt_soap_bubble', 'vfx_pt_star_gold'],
        14,
        scale * 1.08,
      );
    } else if (kind === 'wand_clear') {
      this.stickers.push({
        spriteId: 'vfx_sticker_wand_clear',
        x,
        y,
        baseW: 128 * scale,
        t: 0,
        dur: 1.18,
        driftY: -50 * scale,
        rot: -0.04,
      });
      this.spawnParticles(
        x,
        y,
        ['vfx_pt_wind_ring', 'vfx_pt_star_gold', 'vfx_pt_confetti_quad', 'vfx_pt_mint_leaf'],
        16,
        scale * 1.12,
      );
    }
  }

  /** Pinned demo sticker for automated QA screenshots (U06) without waiting on timing! */
  spawnPinnedComboDemo(cx: number, cy: number, viewW: number): void {
    this.clear();
    const scale = Math.max(0.85, Math.min(1.18, viewW / 412));
    this.stickers.push({
      spriteId: 'vfx_sticker_combo2',
      x: cx,
      y: cy,
      baseW: 204 * scale,
      t: 0.24,
      dur: 6.0,
      driftY: -6 * scale,
      rot: -0.02,
      subLabel: '+250',
    });
    this.spawnParticles(cx, cy + 8, ['vfx_pt_star_gold', 'vfx_pt_mint_leaf', 'vfx_pt_confetti_quad'], 8, scale);
    // Advance particles slightly so they radiate prettily around the sticker
    for (let i = 0; i < 8; i++) this.update(0.016);
  }

  private spawnParticles(
    x: number,
    y: number,
    pool: readonly BrimSpriteId[],
    count: number,
    scale: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.48;
      const spd = (75 + Math.random() * 145) * scale;
      this.particles.push({
        spriteId: pool[i % pool.length],
        x: x + Math.cos(ang) * 14 * scale,
        y: y + Math.sin(ang) * 10 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (95 + Math.random() * 75) * scale,
        gravity: 340 * scale,
        size: (18 + Math.random() * 16) * scale,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7.5,
        t: 0,
        dur: 0.65 + Math.random() * 0.35,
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
    // 1. Modular ACNH Particles
    for (const p of this.particles) {
      const u = p.t / p.dur;
      const pop = u < 0.14 ? (u / 0.14) * 1.18 : u > 0.68 ? Math.max(0, 1 - (u - 0.68) / 0.32) : 1.0;
      const alpha = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1.0;
      const sz = p.size * pop;
      kit.drawContain(ctx, p.spriteId, p.x, p.y, sz, sz, p.rot, alpha);
    }

    // 2. Floating Candy-Stripe Stickers (Fast-In overshoot + Slow-Out drift)
    for (const s of this.stickers) {
      const u = Math.min(1, s.t / s.dur);
      let sc = 1.0;
      if (u < 0.14) {
        const k = u / 0.14;
        sc = 0.28 + 0.90 * (1 - Math.pow(1 - k, 3)); // 0.28 -> 1.18
      } else if (u < 0.26) {
        const k = (u - 0.14) / 0.12;
        sc = 1.18 - 0.18 * k; // settle smoothly to 1.0
      } else if (u > 0.78) {
        const k = (u - 0.78) / 0.22;
        sc = 1.0 + k * 0.08;
      }
      const alpha = u > 0.76 ? Math.max(0, 1 - (u - 0.76) / 0.24) : 1.0;
      const easeDrift = 1 - Math.pow(1 - u, 2.2);
      const cy = s.y + s.driftY * easeDrift;
      const dw = s.baseW * sc;
      const dh = (dw / kit.aspect(s.spriteId));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, cy);
      ctx.rotate(s.rot * (1 - easeDrift * 0.5));
      ctx.shadowColor = 'rgba(72, 48, 28, 0.22)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      kit.draw(ctx, s.spriteId, -dw * 0.5, -dh * 0.5, dw, dh, 1);

      // Optional live rounded dynamic score badge below sticker if custom score string provided
      if (s.subLabel && s.spriteId === 'vfx_sticker_plus100' && s.subLabel !== '+100') {
        drawRoundedText(ctx, s.subLabel, 0, dh * 0.44, {
          weight: 900,
          size: Math.max(13, dw * 0.16),
          color: '#fffef8',
          strokeColor: '#6b4528',
          strokeWidth: 4,
        });
      }
      ctx.restore();
    }
  }
}
