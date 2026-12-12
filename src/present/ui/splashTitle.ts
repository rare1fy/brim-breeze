import { drawRoundedText, type BrimSpriteKit } from './spriteKit';

export const SPLASH_SECONDS = 1.35;

// Source rectangles in the 1086 × 362 atlas. Only the cream rims overlap
// when assembled. Each piece pivots on its own contact point.
const flan = { rect: [929, 249, 132, 106], dx: -116, impact: .75, tilt: -.22 } as const;
const stem = { rect: [946, 59, 138, 190], dx: -105, impact: flan.impact, tilt: .18 } as const;
const pieces = [
  { rect: [  3,  0, 327, 356], dx:   -9, impact: .23, tilt: -.13 }, // 满
  { rect: [330,  0, 302, 356], dx:  -46, impact: .34, tilt:  .09 }, // 盘
  { rect: [632,  0, 311, 350], dx:  -74, impact: .45, tilt:  .14 }, // 啦
  stem,
  flan,
] as const;

// One contact sound for the stem and dot, which land together.
export const TITLE_BEATS = [pieces[0].impact, pieces[1].impact, pieces[2].impact, flan.impact];

export function drawSplashTitle(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit,
  cx: number, cy: number, width: number, progress: number,
): void {
  const atlas = kit.get('logo_manpan');
  if (!atlas) {
    if (kit.isReady()) drawRoundedText(ctx, '满盘啦！', cx, cy, {
      weight: 900, size: width * .21, color: '#ffb338', strokeColor: '#913222', strokeWidth: width * .022,
    });
    return;
  }
  const time = progress * SPLASH_SECONDS;
  const scale = width / 970;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-485, -180);
  for (const piece of pieces) {
    const { rect: [x, y, w, h], dx, impact, tilt } = piece;
    const t = time - impact;
    const punctuation = piece === flan || piece === stem;
    const fall = piece === flan ? .32 : .23;
    if (t < -fall) continue;
    const u = Math.min(1, 1 + t / fall);
    // Gravity on entry, then a short, much lower second arc after contact.
    const bounce = Math.min(1, Math.max(0, t / (punctuation ? .19 : .14)));
    const lift = (1 - u * u) * (piece === stem ? 200 : piece === flan ? 166 : 116)
      + 4 * bounce * (1 - bounce) * (punctuation ? 31 : 17);
    const angle = t < 0 ? tilt * (1 - u)
      : -tilt * Math.sin(36 * t) * Math.exp(-12 * t);
    ctx.save();
    ctx.globalAlpha *= Math.min(1, u * 3);
    ctx.translate(x + w / 2 + dx + (piece === flan ? 106 * (1 - u) : 0), y + h - lift);
    ctx.rotate(angle);
    ctx.drawImage(atlas, x, y, w, h, -w / 2, -h, w, h);
    ctx.restore();
  }
  const flash = (time - flan.impact) / .38;
  if (flash > 0 && flash < 1) {
    const size = 44 * Math.sin(Math.PI * flash);
    kit.drawContain(ctx, 'vfx_pt_star_gold', 958 + flash * 50, 270 - flash * 84, size, size, flash);
    kit.drawContain(ctx, 'vfx_pt_star_gold', 955 + flash * 30, 306 + flash * 28, size * .6, size * .6, -flash);
  }
  ctx.restore();
}
