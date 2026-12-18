import { getMessages, isEn } from '../../i18n/index';
import { drawRoundedText, type BrimSpriteKit } from './spriteKit';

export const SPLASH_SECONDS = 1.35;

interface TitlePiece {
  readonly rect: readonly [number, number, number, number];
  readonly dx: number;
  readonly impact: number;
  readonly tilt: number;
  readonly isPunct?: boolean;
  readonly isFlan?: boolean;
  readonly isStem?: boolean;
}

// Source rectangles in the 1086 × 362 ZH atlas (`manpan-title.webp`).
const zhFlan: TitlePiece = { rect: [929, 249, 132, 106], dx: -116, impact: .75, tilt: -.22, isPunct: true, isFlan: true };
const zhStem: TitlePiece = { rect: [946, 59, 138, 190], dx: -105, impact: zhFlan.impact, tilt: .18, isPunct: true, isStem: true };
const zhPieces: readonly TitlePiece[] = [
  { rect: [  3,  0, 327, 356], dx:   -9, impact: .23, tilt: -.13 }, // 满
  { rect: [330,  0, 302, 356], dx:  -46, impact: .34, tilt:  .09 }, // 盘
  { rect: [632,  0, 311, 350], dx:  -74, impact: .45, tilt:  .14 }, // 啦
  zhStem,
  zhFlan,
];

// Unified compact 960 × 484 EN die-cut emblem (`brim-breeze-title-en.webp`).
const EN_REF_W = 960;
const EN_REF_H = 484;

// One contact sound for the stem and dot, which land together.
export const TITLE_BEATS = [zhPieces[0].impact, zhPieces[1].impact, zhPieces[2].impact, zhFlan.impact];

export function drawSplashTitle(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit,
  cx: number, cy: number, width: number, progress: number,
): void {
  const en = isEn();
  const spriteId = en ? 'logo_brim_en' : 'logo_manpan';
  const atlas = kit.get(spriteId);
  if (!atlas) {
    if (kit.isReady()) drawRoundedText(ctx, getMessages().brand.title, cx, cy, {
      weight: 900,
      size: width * (en ? .165 : .21),
      color: '#ffb338',
      strokeColor: '#913222',
      strokeWidth: width * .022,
      maxWidth: width * .96,
    });
    return;
  }

  const time = progress * SPLASH_SECONDS;
  if (en) {
    const scale = width / EN_REF_W;
    const impact = zhPieces[0].impact;
    const fall = .24;
    const t = time - impact;
    if (t < -fall) return;
    const u = Math.min(1, 1 + t / fall);
    const bounce = Math.min(1, Math.max(0, t / .16));
    const lift = (1 - u * u) * 124 + 4 * bounce * (1 - bounce) * 18;
    const settle = t > 0 ? Math.sin(24 * t) * Math.exp(-9 * t) : 0;
    const midPulse = time > zhPieces[2].impact
      ? Math.sin(26 * (time - zhPieces[2].impact)) * Math.exp(-13 * (time - zhPieces[2].impact)) * .045
      : 0;
    const flanPulse = time > zhFlan.impact
      ? Math.sin(28 * (time - zhFlan.impact)) * Math.exp(-11 * (time - zhFlan.impact)) * .065
      : 0;
    const sx = (0.86 + 0.14 * u) * (1 + settle * .07 + midPulse + flanPulse);
    const sy = (0.86 + 0.14 * u) * (1 - settle * .075 + midPulse * .7 - flanPulse * .7);
    const angle = t < 0 ? -0.09 * (1 - u) : 0.045 * Math.sin(22 * t) * Math.exp(-10 * t);

    ctx.save();
    ctx.translate(cx, cy - lift * scale);
    ctx.scale(scale * sx, scale * sy);
    ctx.rotate(angle);
    ctx.globalAlpha *= Math.min(1, u * 3);
    ctx.drawImage(atlas, -EN_REF_W * 0.5, -EN_REF_H * 0.5, EN_REF_W, EN_REF_H);

    const flash = (time - zhFlan.impact) / .42;
    if (flash > 0 && flash < 1) {
      const sz = 46 * Math.sin(Math.PI * flash);
      const fx = EN_REF_W * 0.43;
      const fy = EN_REF_H * 0.24;
      kit.drawContain(ctx, 'vfx_pt_star_gold', fx + flash * 46, fy - flash * 78, sz, sz, flash);
      kit.drawContain(ctx, 'vfx_pt_star_gold', fx - 12 + flash * 26, fy + 44 + flash * 24, sz * .62, sz * .62, -flash);
      kit.drawContain(ctx, 'vfx_pt_star_gold', -EN_REF_W * 0.36 - flash * 24, -EN_REF_H * 0.26 - flash * 32, sz * .58, sz * .58, -flash * 1.2);
    }
    ctx.restore();
    return;
  }

  const pieces = zhPieces;
  const refW = 970;
  const refH = 360;
  const scale = width / refW;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-refW * 0.5, -refH * 0.5);

  for (const piece of pieces) {
    const { rect: [x, y, w, h], dx, impact, tilt, isPunct, isFlan, isStem } = piece;
    const t = time - impact;
    const fall = isFlan ? .32 : .23;
    if (t < -fall) continue;
    const u = Math.min(1, 1 + t / fall);
    // Gravity on entry, then a short, much lower second arc after contact.
    const bounce = Math.min(1, Math.max(0, t / (isPunct ? .19 : .14)));
    const lift = (1 - u * u) * (isStem ? 200 : isFlan ? 166 : 116)
      + 4 * bounce * (1 - bounce) * (isPunct ? 31 : 17);
    const angle = t < 0 ? tilt * (1 - u)
      : -tilt * Math.sin(36 * t) * Math.exp(-12 * t);
    ctx.save();
    ctx.globalAlpha *= Math.min(1, u * 3);
    ctx.translate(x + w / 2 + dx + (isFlan ? 106 * (1 - u) : 0), y + h - lift);
    ctx.rotate(angle);
    ctx.drawImage(atlas, x, y, w, h, -w / 2, -h, w, h);
    ctx.restore();
  }

  const flash = (time - zhFlan.impact) / .38;
  if (flash > 0 && flash < 1) {
    const size = 44 * Math.sin(Math.PI * flash);
    const fx = 958;
    const fy = 270;
    kit.drawContain(ctx, 'vfx_pt_star_gold', fx + flash * 50, fy - flash * 84, size, size, flash);
    kit.drawContain(ctx, 'vfx_pt_star_gold', fx - 3 + flash * 30, fy + 36 + flash * 28, size * .6, size * .6, -flash);
  }
  ctx.restore();
}
