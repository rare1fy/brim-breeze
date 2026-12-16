import { packTarget, usesPackTotal } from '../../core/levels';
import type { SkuId } from '../../core/skus';
import type { QuotaTarget, GameSnapshot, LevelDef } from '../../core/types';
import { drawRoundedText, roundRectPath, SKU_NB3_SPRITE, type BrimSpriteKit } from './spriteKit';

export function drawDish(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null,
  sku: SkuId, x: number, y: number, size: number,
): void {
  const sprite = SKU_NB3_SPRITE[sku];
  if (sprite && kit.get(sprite)) kit.drawContain(ctx, sprite, x, y, size, size);
  else if (icons?.[sku]) ctx.drawImage(icons[sku], x - size / 2, y - size / 2, size, size);
}

/** Only the order's required boxes count. A decorative cooler isn't a win condition. */
export function orderGoals(level: LevelDef, initialBoxes: number) {
  return {
    total: packTarget(level),
    coolers: level.clearAllBoxes ? initialBoxes : 0,
    details: usesPackTotal(level) ? [] : level.quotas,
    clearBoard: !!level.clearBoard,
  };
}

export function remainingTrays(snap: Readonly<GameSnapshot>): number {
  let left = 0;
  for (const row of snap.grid) for (const cell of row) if (cell.kind === 'placed') left++;
  return left;
}

/** The opening ticket and the live counter use the same order and portraits.
 * Supplying live state switches the labels from required quantity to deliveries. */
export function drawOrderStrip(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null,
  orders: readonly QuotaTarget[], x: number, y: number, w: number, h: number,
  live?: {
    done: (sku: SkuId) => number;
    bounce: (sku: SkuId) => number;
    onSlot: (sku: SkuId, cx: number, width: number) => void;
  },
): void {
  if (!orders.length) return;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.shadowColor = 'rgba(40, 81, 102, .23)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#fffbef';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#9cdacd';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const pitch = (w - h * .28) / orders.length;
  const cy = y + h * .5;
  orders.forEach(({ sku, need }, index) => {
    const cx = x + h * .14 + (index + .5) * pitch;
    const done = live?.done(sku) ?? 0;
    if (index) {
      ctx.fillStyle = '#e3ddc6';
      ctx.fillRect(cx - pitch * .5, cy - h * .23, 1, h * .46);
    }
    const pop = live?.bounce(sku) ?? 1;
    const iconSize = Math.min(h * .92, pitch * .47);
    drawDish(ctx, kit, icons, sku, cx - pitch * .23, cy - 1, iconSize * pop);
    drawRoundedText(ctx, live ? `${done}/${need}` : `×${need}`, cx + pitch * .21, cy, {
      weight: 900, size: h * .43 * pop, color: done === need ? '#168372' : '#5a3d29',
      maxWidth: pitch * .48,
    });
    live?.onSlot(sku, cx, pitch);
  });
  ctx.restore();
}
