import type { LevelDef, MoveResult, ToolId } from './types';
import type { SkuId } from './skus';

export const IAA_RULES = {
  startLevel: 4,
  freeUndos: 2,
  refillsPerRound: 2, // at most one per tool
  rescueMinSpaces: 4,
  promoSeconds: 6,
} as const;

export type AdReward =
  | { kind: 'cell'; row: number; col: number }
  | { kind: 'refill'; tool: ToolId }
  | { kind: 'rescue' }
  | { kind: 'victory' };

/** Per-run offers are separate from the undoable moves. No ads in practice or fixed deals. */
export class RoundRewards {
  readonly eligible: boolean;
  readonly refills = new Set<ToolId>();
  undos: number | null;
  rescued = false;
  victoryOffer = false;

  constructor(level: LevelDef) {
    this.eligible = level.id >= IAA_RULES.startLevel && !level.strictScript && !level.tasting && !level.visit;
    this.undos = this.eligible ? IAA_RULES.freeUndos : null;
  }

  canRefill(tool: ToolId): boolean {
    return this.eligible && this.refills.size < IAA_RULES.refillsPerRound && !this.refills.has(tool);
  }

  get canRescue(): boolean {
    return this.eligible && !this.rescued;
  }
}

/** One entry per engine action, including rerolls. Sales are banked only on a winning order. */
export class OrderLedger {
  private actions: Array<{ pts: number; combo: number; sold: SkuId[] }> = [];

  record(res: MoveResult, multiplier: number): number {
    const count = res.packedPlates.length;
    const pts = !count ? 0 : (res.comboLevel >= 3 ? 500 : res.comboLevel === 2 ? 250 : 100 * count) * multiplier;
    const cooler = res.unwrappedBoxes.filter(b => b.opened).length * 80 * multiplier;
    this.actions.push({ pts: pts + cooler, combo: res.comboLevel, sold: res.packedPlates.map(p => p.sku) });
    return pts;
  }

  undo(): void {
    this.actions.pop();
  }

  get bestCombo(): number {
    return this.actions.reduce((best, a) => Math.max(best, a.combo), 1);
  }

  get points(): number {
    return this.actions.reduce((sum, a) => sum + a.pts, 0);
  }

  settleSales(counts: Record<SkuId, number>): void {
    for (const a of this.actions) for (const sku of a.sold) counts[sku]++;
  }
}

export function bankScore(
  save: { totalScore: number; bestScores: Record<number, number>; dailyLastDate: string },
  id: number, score: number, daily: boolean, today: string,
): number {
  const added = daily ? (save.dailyLastDate === today ? 0 : score) : Math.max(0, score - (save.bestScores[id] ?? 0));
  if (!daily && added > 0) save.bestScores[id] = score;
  save.totalScore += added;
  return added;
}
