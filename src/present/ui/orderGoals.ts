import type { SkuId } from '../../core/skus';
import type { GameSnapshot, LevelDef } from '../../core/types';
import { drawRoundedText, roundRectPath, SKU_NB3_SPRITE, type BrimSpriteKit } from './spriteKit';

export function drawDish(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null,
  sku: SkuId, x: number, y: number, size: number,
): void {
  const sprite = SKU_NB3_SPRITE[sku];
  if (sprite && kit.get(sprite)) kit.drawContain(ctx, sprite, x, y, size, size);
  else if (icons?.[sku]) ctx.drawImage(icons[sku], x - size / 2, y - size / 2, size, size);
}

export interface OrderGoal {
  key: `sku:${SkuId}` | 'cooler' | 'board';
  kind: 'sku' | 'cooler' | 'board';
  sku?: SkuId;
  count: number;
}

/** Same order as PuzzleEngine.checkGoalMet. An obstacle alone isn't an order. */
export function orderGoals(level: LevelDef, initialBoxes: number): OrderGoal[] {
  const goals: OrderGoal[] = level.quotas.map(q => ({
    key: `sku:${q.sku}`, kind: 'sku', sku: q.sku, count: q.need,
  }));
  if (level.clearAllBoxes && initialBoxes > 0) goals.push({ key: 'cooler', kind: 'cooler', count: initialBoxes });
  if (level.clearBoard) goals.push({ key: 'board', kind: 'board', count: 1 });
  return goals;
}

/** A set piece checks the table at the end. The number of trays can rise again. */
export function remainingTrays(snap: Readonly<GameSnapshot>): number {
  let left = 0;
  for (const row of snap.grid) for (const cell of row) if (cell.kind === 'placed') left++;
  return left;
}

export function drawOrderIcon(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null,
  item: Pick<OrderGoal, 'kind' | 'sku'>, x: number, y: number, size: number,
) {
  if (item.kind === 'cooler') kit.drawContain(ctx, 'icon_goal_cooler', x, y, size, size);
  else if (item.sku) drawDish(ctx, kit, icons, item.sku, x, y, size);
  else {
    // An empty china plate and a glint distinguish the clear-table rule from a food quota.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 40, size / 40);
    for (const [cy, r, ink] of [[5, 18, '#50a899'], [2, 18, '#fffcf2'], [1, 13, '#60c4b4'], [2, 11, '#cef4ef']] as const) {
      ctx.beginPath();
      ctx.ellipse(0, cy, r, r * .64, 0, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
    }
    kit.drawContain(ctx, 'vfx_pt_star_gold', 9, -8, 16, 18);
    ctx.restore();
  }
}

/** One shared anchor keeps every flight aligned with the portrait, at either scale. */
export function orderIconY(center: number, height: number): number {
  return center - height * .189;
}

/** The introduction and all live counters draw this same ticket at different scales. */
export function drawOrderCard(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, icons: Record<SkuId, HTMLCanvasElement> | null,
  item: OrderGoal, x: number, y: number, w: number, h: number, done: number,
) {
  const complete = done >= item.count;
  const radius = Math.min(w, h) * .315;
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = '#123b5650';
  ctx.shadowBlur = h * .1;
  ctx.shadowOffsetY = Math.max(2, h * .045);
  roundRectPath(ctx, -w / 2, -h / 2, w, h, radius);
  ctx.fillStyle = '#fffaed';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#fffef9';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = '#cef1e6';
  ctx.beginPath();
  ctx.moveTo(-w / 2, h * .15);
  ctx.bezierCurveTo(-w * .19, h * .047, w * .20, h * .20, w / 2, h * .12);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(-w / 2, h / 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  const size = Math.min(h * .615, w * .82);
  drawOrderIcon(ctx, kit, icons, item, 0, orderIconY(0, h), size);
  if (complete) {
    kit.drawContain(ctx, 'icon_check_green', 0, h * .293, h * .355, h * .355);
  } else {
    drawRoundedText(ctx, item.kind === 'board' ? '清盘' : done + '/' + item.count, 0, h * .302, {
      weight: 900, color: '#47352a', size: Math.max(13, Math.min(h * .269, 24)), maxWidth: w * .86,
    });
  }
  ctx.restore();
}
