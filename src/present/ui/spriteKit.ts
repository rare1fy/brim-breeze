// 《满杯海风》 (Brim & Breeze) NB3 Reusable Sprite Kit & Real Rounded Typography Helpers
// Loads all 106 Google AI Studio Nano Banana 3 native RGBA sprites (inline @2x WebP)
// and provides crisp 3-slice, 9-slice, horizontal tiling, and live BrimBreezeRounded text rendering.

import {
  BRIM_SPRITE_META,
  BRIM_SPRITE_URIS,
  type BrimSpriteId,
} from '../../assets/brimBreezeSprites';
import type { SkuId } from '../../core/skus';
import { G } from '../../platform/index';

export type { BrimSpriteId };

export const SKU_NB3_SPRITE: Partial<Record<SkuId, BrimSpriteId>> = {
  rose_martini: 'sku_rose_martini',
  blue_mojito: 'sku_blue_mojito',
  berry_cake: 'sku_berry_cake',
  caramel_pudding: 'sku_caramel_pudding',
  peach_bellini: 'sku_peach_bellini',
  matcha_mousse: 'sku_matcha_mousse',
};

export function getBrimFontFamily(): string {
  const wxFont = typeof G.__BRIM_FONT__ === 'string' && G.__BRIM_FONT__ ? `"${G.__BRIM_FONT__}", ` : '';
  return `${wxFont}"BrimBreezeRounded", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`;
}

export function setRoundedFont(
  ctx: CanvasRenderingContext2D,
  weight: 500 | 700 | 800 | 900,
  px: number,
): void {
  ctx.font = `${weight} ${px.toFixed(1)}px ${getBrimFontFamily()}`;
}

export function fitAspectRect(
  maxW: number,
  maxH: number,
  aspect: number,
): { w: number; h: number } {
  const safeAsp = Math.max(0.1, aspect);
  let w = maxW;
  let h = w / safeAsp;
  if (h > maxH) {
    h = maxH;
    w = h * safeAsp;
  }
  return { w, h };
}

export function drawHorizontalWaveCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: 'mint' | 'peach' | 'yellow' | 'sky',
  selected = false,
): void {
  const palette = {
    mint: { bg: '#fffaf0', wave: '#d8f1e6', border: '#e9dcc2' },
    peach: { bg: '#fffaf0', wave: '#fde2d6', border: '#edd8c4' },
    yellow: { bg: '#fffaf0', wave: '#faecc2', border: '#ead7b2' },
    sky: { bg: '#fffaf0', wave: '#daf0fa', border: '#d8e4ea' },
  }[theme];
  const r = Math.min(18, h * 0.24);

  ctx.save();
  // Soft warm drop shadow
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = selected ? '#fff6d8' : palette.bg;
  ctx.shadowColor = 'rgba(92, 62, 34, 0.12)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2.5;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Clip inner organic pastel bottom wave
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = selected ? '#fae5a6' : palette.wave;
  ctx.beginPath();
  ctx.moveTo(x - 2, y + h * 0.66);
  ctx.bezierCurveTo(
    x + w * 0.28,
    y + h * 0.56,
    x + w * 0.66,
    y + h * 0.80,
    x + w + 2,
    y + h * 0.64,
  );
  ctx.lineTo(x + w + 2, y + h + 2);
  ctx.lineTo(x - 2, y + h + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp ACNH card rim
  roundRectPath(ctx, x, y, w, h, r);
  ctx.lineWidth = selected ? 2.8 : 1.6;
  ctx.strokeStyle = selected ? '#f2b830' : palette.border;
  ctx.stroke();
  ctx.restore();
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export interface TextOpts {
  weight?: 500 | 700 | 800 | 900;
  size: number;
  color: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowY?: number;
  maxWidth?: number;
}

export function drawRoundedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: TextOpts,
): void {
  ctx.save();
  setRoundedFont(ctx, opts.weight ?? 800, opts.size);
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = opts.baseline ?? 'middle';
  if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 4;
    ctx.shadowOffsetY = opts.shadowY ?? 2;
  }
  if (opts.strokeColor && (opts.strokeWidth ?? 0) > 0) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = opts.strokeColor;
    ctx.lineWidth = opts.strokeWidth!;
    if (opts.maxWidth) ctx.strokeText(text, x, y, opts.maxWidth);
    else ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = opts.color;
  if (opts.maxWidth) ctx.fillText(text, x, y, opts.maxWidth);
  else ctx.fillText(text, x, y);
  ctx.restore();
}

export class BrimSpriteKit {
  private readonly images: Partial<Record<BrimSpriteId, HTMLImageElement>> = {};
  private loaded = 0;
  readonly total: number;
  private onDirty: () => void;

  constructor(onDirty: () => void) {
    this.onDirty = onDirty;
    const entries = Object.entries(BRIM_SPRITE_URIS) as Array<[BrimSpriteId, string]>;
    this.total = entries.length;
    const ImgCtor = G.Image || Image;

    for (const [id, uri] of entries) {
      try {
        const img: HTMLImageElement = new ImgCtor();
        img.onload = () => {
          this.images[id] = img;
          this.loaded++;
          this.onDirty();
        };
        img.onerror = () => {
          this.loaded++;
        };
        img.src = uri;
      } catch {
        this.loaded++;
      }
    }
  }

  isReady(): boolean {
    return this.loaded >= this.total;
  }

  progress(): number {
    return this.total > 0 ? this.loaded / this.total : 1;
  }

  get(id: BrimSpriteId): HTMLImageElement | null {
    const im = this.images[id];
    return im && im.width > 0 && im.height > 0 ? im : null;
  }

  aspect(id: BrimSpriteId): number {
    const meta = BRIM_SPRITE_META[id];
    return meta ? meta.w / Math.max(1, meta.h) : 1;
  }

  /** Draws a sprite stretched into exact (x, y, w, h) rect. */
  draw(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 1,
  ): boolean {
    const im = this.get(id);
    if (!im || w <= 0.5 || h <= 0.5) return false;
    ctx.save();
    if (alpha < 0.999) ctx.globalAlpha *= alpha;
    ctx.drawImage(im, x, y, w, h);
    ctx.restore();
    return true;
  }

  /** Draws a sprite aspect-preserved centered inside (cx, cy, maxW, maxH). */
  drawContain(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    cx: number,
    cy: number,
    maxW: number,
    maxH: number,
    rot = 0,
    alpha = 1,
  ): { w: number; h: number } | null {
    const im = this.get(id);
    if (!im) return null;
    const scale = Math.min(maxW / im.width, maxH / im.height);
    const dw = im.width * scale;
    const dh = im.height * scale;
    ctx.save();
    if (alpha < 0.999) ctx.globalAlpha *= alpha;
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(im, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return { w: dw, h: dh };
  }

  /** Draws a sprite aspect-preserved filling horizontal width w, aligned vertically by anchorY (0=top,0.5=mid,1=bot). */
  drawFitWidth(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    cx: number,
    y: number,
    w: number,
    anchorY = 0.5,
  ): { x: number; y: number; w: number; h: number } | null {
    const im = this.get(id);
    const asp = im ? im.width / Math.max(1, im.height) : this.aspect(id);
    const h = w / asp;
    const dx = cx - w * 0.5;
    const dy = y - h * anchorY;
    if (im) ctx.drawImage(im, dx, dy, w, h);
    return { x: dx, y: dy, w, h };
  }

  /** Aspect-safe horizontal pill renderer: uses native draw when close to native ratio, or clean 3-slice preserving circular caps! */
  drawPill(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    x: number,
    y: number,
    w: number,
    h: number,
    capFrac = 0.34,
  ): boolean {
    const im = this.get(id);
    if (!im || w <= 1 || h <= 1) return false;
    const natAsp = im.width / Math.max(1, im.height);
    const dstAsp = w / Math.max(1, h);
    if (Math.abs(natAsp - dstAsp) / natAsp < 0.16) {
      ctx.drawImage(im, x, y, w, h);
      return true;
    }
    return this.drawThreeSlice(ctx, id, x, y, w, h, capFrac);
  }

  /** Clean horizontal 3-slice preserving organic pill end caps! */
  drawThreeSlice(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    x: number,
    y: number,
    w: number,
    h: number,
    capFrac = 0.34,
  ): boolean {
    const im = this.get(id);
    if (!im || w <= 1 || h <= 1) return false;
    const sw = im.width;
    const sh = im.height;
    const capSrc = Math.min(Math.floor(sw * capFrac), Math.floor(sh * 0.85));
    const capDst = Math.min(w * 0.45, (capSrc / sh) * h);
    const midSrc = Math.max(2, sw - capSrc * 2);
    const midDst = Math.max(0, w - capDst * 2);

    ctx.drawImage(im, 0, 0, capSrc, sh, x, y, capDst + 0.5, h);
    if (midDst > 0.5) {
      ctx.drawImage(im, capSrc, 0, midSrc, sh, x + capDst, y, midDst + 0.5, h);
    }
    ctx.drawImage(im, sw - capSrc, 0, capSrc, sh, x + w - capDst - 0.5, y, capDst + 0.5, h);
    return true;
  }

  /**
   * Draws `hud_bplus_track_empty` with its 3px outer chroma edge cleanly trimmed via 3-slice,
   * preserving perfectly circular recessed end caps at any width/height!
   */
  drawProgressTrack(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): boolean {
    const im = this.get('hud_bplus_track_empty');
    if (!im || w <= 1 || h <= 1) return false;
    const trim = 3;
    const sw = im.width - trim * 2;
    const sh = im.height - trim * 2;
    const capSrc = Math.min(Math.floor(sw * 0.22), Math.floor(sh * 0.85));
    const capDst = Math.min(w * 0.45, (capSrc / sh) * h);
    const midSrc = Math.max(2, sw - capSrc * 2);
    const midDst = Math.max(0, w - capDst * 2);

    ctx.drawImage(im, trim, trim, capSrc, sh, x, y, capDst + 0.5, h);
    if (midDst > 0.5) {
      ctx.drawImage(im, trim + capSrc, trim, midSrc, sh, x + capDst, y, midDst + 0.5, h);
    }
    ctx.drawImage(im, trim + sw - capSrc, trim, capSrc, sh, x + w - capDst - 0.5, y, capDst + 0.5, h);
    return true;
  }

  /**
   * Returns the mathematically concentric inner capsule rect inside `drawProgressTrack(x, y, w, h)`
   * (measured from `hud_bplus_track_empty`'s trimmed 84px height: inner well sits at y=18..66, x=19..sw-19).
   */
  getProgressInnerRect(x: number, y: number, w: number, h: number): { ix: number; iy: number; iw: number; ih: number } {
    const topFrac = 18 / 84; // 0.2143
    const botFrac = 18 / 84; // 0.2143
    const sideFrac = 18.5 / 84; // 0.2202 -> concentric semicircle caps!
    const iy = y + h * topFrac;
    const ih = Math.max(3, h * (1 - topFrac - botFrac));
    const ix = x + h * sideFrac;
    const iw = Math.max(4, w - h * sideFrac * 2);
    return { ix, iy, iw, ih };
  }

  /**
   * Unstretched, aspect-locked diagonal stripe fill (ZERO horizontal squash or bottom-padding clip!).
   * Samples strictly the 100% opaque interior band (y=8%..84%) of `bar_loading_fill_stripe` inside a concentric pill clip!
   */
  drawStripedFill(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    x: number,
    y: number,
    fillW: number,
    h: number,
  ): boolean {
    const im = this.get(id);
    if (!im || fillW <= 1 || h <= 1) return false;
    const sw = im.width;
    const sh = im.height;
    // Exact 6-cycle seamless interior diagonal stripe span + strictly opaque vertical band (y=5..57 of 68px!)
    const srcX = sw * 0.16;
    const srcW = sw * 0.675;
    const srcY = sh * 0.08;
    const srcH = sh * 0.76;
    // Preserve 1:1 native pixel aspect ratio so 45-deg stripes NEVER deform at any width or slider percentage!
    const tileDstW = Math.max(h * 2, (srcW / Math.max(1, srcH)) * h);

    ctx.save();
    roundRectPath(ctx, x, y, fillW, h, h * 0.5);
    ctx.clip();
    for (let dx = 0; dx < fillW + 1; dx += tileDstW) {
      ctx.drawImage(im, srcX, srcY, srcW, srcH, x + dx, y, tileDstW + 0.75, h);
    }
    // Delicate top gloss sheen & soft bottom depth rim so BOTH rounded corners feel plump & concentric
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x, y, fillW, Math.max(1.5, h * 0.24));
    ctx.fillStyle = 'rgba(14, 114, 98, 0.14)';
    ctx.fillRect(x, y + h - Math.max(1.2, h * 0.16), fillW, Math.max(1.2, h * 0.16));
    ctx.restore();
    return true;
  }

  /** Draws a smooth 9-slice preserving corner arcs, or clean aspect-fit if aspect is close to native. */
  drawNineSlice(
    ctx: CanvasRenderingContext2D,
    id: BrimSpriteId,
    x: number,
    y: number,
    w: number,
    h: number,
    insetX = 0.18,
    insetY = 0.18,
  ): boolean {
    const im = this.get(id);
    if (!im || w <= 2 || h <= 2) return false;
    const sw = im.width;
    const sh = im.height;
    const natAsp = sw / sh;
    const dstAsp = w / h;
    // When destination proportion is within ~24% of native scalloped cloud art, direct draw keeps organic waves 100% seamless!
    if (Math.abs(natAsp - dstAsp) / natAsp < 0.24) {
      ctx.drawImage(im, x, y, w, h);
      return true;
    }

    const sxL = Math.max(2, Math.floor(sw * insetX));
    const sxR = sxL;
    const syT = Math.max(2, Math.floor(sh * insetY));
    const syB = syT;

    const scaleBase = Math.min(w / sw, h / sh);
    const dxL = Math.min(w * 0.42, Math.max(8, sxL * scaleBase * 1.15));
    const dxR = dxL;
    const dyT = Math.min(h * 0.42, Math.max(8, syT * scaleBase * 1.15));
    const dyB = dyT;

    const smW = Math.max(1, sw - sxL - sxR);
    const smH = Math.max(1, sh - syT - syB);
    const dmW = Math.max(0, w - dxL - dxR);
    const dmH = Math.max(0, h - dyT - dyB);

    // 4 corners
    ctx.drawImage(im, 0, 0, sxL, syT, x, y, dxL + 0.5, dyT + 0.5);
    ctx.drawImage(im, sw - sxR, 0, sxR, syT, x + w - dxR - 0.5, y, dxR + 0.5, dyT + 0.5);
    ctx.drawImage(im, 0, sh - syB, sxL, syB, x, y + h - dyB - 0.5, dxL + 0.5, dyB + 0.5);
    ctx.drawImage(im, sw - sxR, sh - syB, sxR, syB, x + w - dxR - 0.5, y + h - dyB - 0.5, dxR + 0.5, dyB + 0.5);

    // 4 edges + center
    if (dmW > 0.5) {
      ctx.drawImage(im, sxL, 0, smW, syT, x + dxL, y, dmW + 0.5, dyT + 0.5);
      ctx.drawImage(im, sxL, sh - syB, smW, syB, x + dxL, y + h - dyB - 0.5, dmW + 0.5, dyB + 0.5);
    }
    if (dmH > 0.5) {
      ctx.drawImage(im, 0, syT, sxL, smH, x, y + dyT, dxL + 0.5, dmH + 0.5);
      ctx.drawImage(im, sw - sxR, syT, sxR, smH, x + w - dxR - 0.5, y + dyT, dxR + 0.5, dmH + 0.5);
    }
    if (dmW > 0.5 && dmH > 0.5) {
      ctx.drawImage(im, sxL, syT, smW, smH, x + dxL, y + dyT, dmW + 0.5, dmH + 0.5);
    }
    return true;
  }

  /** Draws full-width scalloped beach awning cleanly from y=0 down to awningH without vertical or horizontal squashing. */
  drawAwning(ctx: CanvasRenderingContext2D, width: number, awningH: number): void {
    const im = this.get('awning_top_strip');
    if (im) {
      const natAsp = im.width / Math.max(1, im.height);
      const drawW = Math.max(width, awningH * natAsp);
      const drawH = drawW / natAsp;
      const x = (width - drawW) * 0.5;
      // Anchor scallop bottom cleanly at awningH so awning never stretches vertically!
      const y = awningH - drawH;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, awningH + 2);
      ctx.clip();
      ctx.drawImage(im, x, y, drawW, drawH);
      ctx.restore();
    } else {
      // Crisp coral & cream fallback before image decodes
      const stripes = 11;
      const sw = width / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f0826b' : '#fff5e4';
        ctx.fillRect(i * sw, 0, sw + 0.5, awningH - 12);
        ctx.beginPath();
        ctx.arc(i * sw + sw * 0.5, awningH - 12, sw * 0.52, 0, Math.PI);
        ctx.fill();
      }
    }
  }
}
