// Pure deterministic Puzzle Engine (zero Three.js / zero DOM).
// Implements 6x4 configurable board, exact SGUpgrade cascade, gift-box unwrapping,
// pack-charge unlocking, undo stack, fair wave dealing, hover dry-run preview, and lookahead bot.

import type { SkuId } from './skus';
import { packTarget, usesPackTotal } from './levels';
import { Rng } from './rng';
import {
  AD_LOCK,
  HAND_SIZE,
  TRAY_CAPACITY,
  type BoardCell,
  type BoxUnwrapEvent,
  type ChargeUnlockEvent,
  type GameSnapshot,
  type HandTray,
  type ItemUnit,
  type LevelDef,
  type LevelWave,
  type MoveResult,
  type PackEvent,
  type PreviewResult,
  type ToolId,
} from './types';
import { isAllEmpty, runUpgradeCascade } from './upgrade';

const DIRS: readonly [number, number][] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

function cloneCell(c: BoardCell): BoardCell {
  return {
    row: c.row,
    col: c.col,
    kind: c.kind,
    slots: c.slots.map((u) => (u ? { uid: u.uid, sku: u.sku } : null)),
    boxLayers: c.boxLayers,
    needPacks: c.needPacks,
  };
}

function cloneSnapshot(s: GameSnapshot): GameSnapshot {
  return {
    rows: s.rows,
    cols: s.cols,
    grid: s.grid.map((row) => row.map(cloneCell)),
    hand: s.hand.map((t) => ({
      index: t.index,
      used: t.used,
      items: t.items.map((u) => ({ uid: u.uid, sku: u.sku })),
    })),
    quotaDone: { ...s.quotaDone },
    totalPacks: s.totalPacks,
    boxesLeft: s.boxesLeft,
    moves: s.moves,
    combo: s.combo,
    tools: { ...s.tools },
    dealIndex: s.dealIndex,
    nextUid: s.nextUid,
    rngState: s.rngState,
    status: s.status,
    lossReason: s.lossReason,
  };
}

export class PuzzleEngine {
  private level!: LevelDef;
  private totalTarget: number | null = null;
  private compareDishes?: (a: SkuId, b: SkuId) => number;
  private state!: GameSnapshot;
  private undoStack: GameSnapshot[] = [];

  constructor(level: LevelDef) {
    this.loadLevel(level);
  }

  getLevel(): LevelDef {
    return this.level;
  }

  getState(): Readonly<GameSnapshot> {
    return this.state;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  loadLevel(level: LevelDef): void {
    this.level = level;
    this.totalTarget = usesPackTotal(level) ? packTarget(level) : null;
    // Preserve the original lexicographic tray ordering, including seeded rerolls.
    const originals = new Map(Object.entries(level.menuSwaps ?? {}).map(([from, to]) => [to, from]));
    this.compareDishes = originals.size ? (a, b) => {
      const left = originals.get(a) ?? a;
      const right = originals.get(b) ?? b;
      return left < right ? -1 : left > right ? 1 : 0;
    } : undefined;
    this.undoStack = [];
    let nextUid = 1;
    let boxesLeft = 0;

    const grid: BoardCell[][] = [];
    for (let r = 0; r < level.rows; r++) {
      const rowArr: BoardCell[] = [];
      for (let c = 0; c < level.cols; c++) {
        const code = level.layout[r]?.[c] ?? 0;
        const cell: BoardCell = {
          row: r,
          col: c,
          kind: 'empty',
          slots: Array(TRAY_CAPACITY).fill(null),
          boxLayers: 0,
          needPacks: 0,
        };
        if (code === -9) {
          cell.kind = 'void';
        } else if (code === AD_LOCK) {
          cell.kind = 'adlock';
        } else if (code <= -2 && code >= -4) {
          cell.kind = 'giftbox';
          cell.boxLayers = Math.abs(code) - 1;
          boxesLeft++;
        } else if (code > 0) {
          cell.kind = 'chargelock';
          cell.needPacks = code;
        }
        rowArr.push(cell);
      }
      grid.push(rowArr);
    }

    if (level.presets) {
      for (const p of level.presets) {
        const cell = grid[p.row]?.[p.col];
        if (!cell || cell.kind !== 'empty') continue;
        cell.kind = 'placed';
        for (let i = 0; i < Math.min(TRAY_CAPACITY, p.items.length); i++) {
          cell.slots[i] = { uid: nextUid++, sku: p.items[i] };
        }
      }
    }

    const quotaDone: Record<string, number> = {};
    for (const q of level.quotas) quotaDone[q.sku] = 0;

    const rng = new Rng(level.seed);
    this.state = {
      rows: level.rows,
      cols: level.cols,
      grid,
      hand: [],
      quotaDone,
      totalPacks: 0,
      boxesLeft,
      moves: 0,
      combo: 0,
      tools: { ...level.tools },
      dealIndex: 0,
      nextUid,
      rngState: rng.state,
      status: 'playing',
      lossReason: null,
    };

    this.dealNextHand(this.state);
  }

  restart(): void {
    this.loadLevel(this.level);
  }

  /** Called only after the video provider confirms completion. The reward lasts for this run. */
  unlockAdCell(row: number, col: number): boolean {
    const target = this.state.grid[row]?.[col];
    if (this.state.status !== 'playing' || target?.kind !== 'adlock') return false;
    target.kind = 'empty';
    // Undo rewinds moves, never a video the player has already watched.
    for (const previous of this.undoStack) {
      const cell = previous.grid[row][col];
      if (cell.kind === 'adlock') cell.kind = 'empty';
    }
    return true;
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.state = prev;
    return true;
  }

  private getActiveWave(s: GameSnapshot): LevelWave | null {
    const waves = this.level.waves;
    if (!waves || waves.length === 0) return null;
    let active = waves[0];
    for (let i = 0; i < waves.length; i++) {
      if (s.totalPacks >= waves[i].fromPacks) active = waves[i];
    }
    return active;
  }

  /** Finds SKUs sitting on plates ADJACENT to at least one empty slot that are close to 6-pack completion (fair anti-deadlock bias). */
  private findNearCompleteSkus(s: GameSnapshot): SkuId[] {
    const counts = new Map<SkuId, number>();
    const bestPlateCount = new Map<SkuId, number>();
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        const cell = s.grid[r][c];
        if (cell.kind !== 'placed') continue;
        // Must have at least one orthogonal empty neighbor so dealing this SKU can actually trigger a merge!
        let hasAdjEmpty = false;
        for (const [dr, dc] of DIRS) {
          if (s.grid[r + dr]?.[c + dc]?.kind === 'empty') {
            hasAdjEmpty = true;
            break;
          }
        }
        if (!hasAdjEmpty) continue;

        const local = new Map<SkuId, number>();
        for (const u of cell.slots) {
          if (u) {
            counts.set(u.sku, (counts.get(u.sku) ?? 0) + 1);
            local.set(u.sku, (local.get(u.sku) ?? 0) + 1);
          }
        }
        for (const [sku, lcnt] of local) {
          bestPlateCount.set(sku, Math.max(bestPlateCount.get(sku) ?? 0, lcnt));
        }
      }
    }
    // Prioritize SKUs with strong adjacent-accessible stacks and unmet quotas
    const ranked: Array<{ sku: SkuId; score: number }> = [];
    for (const [sku, cnt] of counts) {
      const rem = this.getRemainingQuota(s, sku);
      const peak = bestPlateCount.get(sku) ?? 1;
      ranked.push({
        sku,
        score: peak * 4 + (cnt % TRAY_CAPACITY) * 2 + (rem > 0 ? 7 : 0),
      });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.map((x) => x.sku);
  }

  private getRemainingQuota(s: GameSnapshot, sku: SkuId): number {
    const target = this.level.quotas.find((q) => q.sku === sku);
    if (!target) return 0;
    return Math.max(0, target.need - (s.quotaDone[sku] ?? 0));
  }

  /** Replace a failed drop with a playable checkpoint. No packs, points,
   * obstacle progress or video seats are granted by the cleanup itself. */
  rescueFullBoard(minSpaces: number): boolean {
    const previous = this.undoStack[this.undoStack.length - 1];
    if (this.state.status !== 'lost' || this.state.lossReason !== 'full' ||
        this.level.strictScript || !previous) return false;

    const s = cloneSnapshot(previous);
    const cells = s.grid.flat();
    const open = cells.filter(cell => cell.kind === 'empty');
    const plates = cells.filter(cell => cell.kind === 'placed');
    if (open.length + plates.length < minSpaces) return false;
    const desired = Math.min(open.length + plates.length, Math.max(minSpaces, s.cols + 1));
    const neighbors = (cell: BoardCell) => DIRS.map(([dr, dc]) => s.grid[cell.row + dr]?.[cell.col + dc]);
    const besideBox = (cell: BoardCell) => neighbors(cell).some(n => n?.kind === 'giftbox');

    // Open a useful edge of a cooler first. Then connect the free seats,
    // taking small off-order piles before nearly complete orders.
    while (open.length < desired) {
      const needBox = s.boxesLeft > 0 && !open.some(besideBox);
      let best = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < plates.length; i++) {
        const plate = plates[i];
        const links = neighbors(plate).filter(n => n?.kind === 'empty').length;
        const value = plate.slots.reduce((sum, u) =>
          u ? sum + (this.getRemainingQuota(s, u.sku) ? 3 : 1) : sum, 0);
        const score = (needBox && besideBox(plate) ? 40 : 0) + links * 5 - value;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
      const [plate] = plates.splice(best, 1);
      plate.kind = 'empty';
      plate.slots.fill(null);
      open.push(plate);
    }

    // A full tray packs on ANY empty seat, including a seat next to a
    // cooler. The other two trays pair up even if the player had no useful
    // stacks left. A whole hand can therefore never consume all free seats.
    const orders = this.level.quotas.filter(q => this.getRemainingQuota(s, q.sku));
    orders.sort((a, b) => this.getRemainingQuota(s, b.sku) - this.getRemainingQuota(s, a.sku));
    const first = orders[0]?.sku ?? this.getActiveWave(s)?.skus[0];
    if (!first) return false;
    const pair = orders[1]?.sku ?? first;
    s.hand = [first, pair, pair].map((sku, index) => ({
      index, used: false,
      items: Array.from({ length: index === 0 ? TRAY_CAPACITY : TRAY_CAPACITY / 2 },
        () => ({ uid: s.nextUid++, sku })),
    }));

    // The new board is the baseline for future undo. Rewinding across the
    // grant would erase the cleared seats and put the player back in a jam.
    this.state = s;
    this.undoStack = [];
    return true;
  }

  /** Grants extra tool charge(s) cleanly (used for Rescue Smash or Beach Emergency Supply refill). */
  grantBonusTool(tool: ToolId, amount = 1): void {
    // A rewarded refill survives undo, just like an opened video slot.
    for (const snap of [this.state, ...this.undoStack]) {
      snap.tools[tool] = Math.max(0, snap.tools[tool] + amount);
    }
  }

  private dealNextHand(s: GameSnapshot, skipScripted = false): boolean {
    const scripted = this.level.scriptedDeals;
    if (!skipScripted && scripted && s.dealIndex < scripted.length) {
      const spec = scripted[s.dealIndex++];
      const hand: HandTray[] = [];
      for (let i = 0; i < HAND_SIZE; i++) {
        const list = spec[i];
        if (list && list.length > 0) {
          hand.push({
            index: i,
            used: false,
            items: list.slice(0, TRAY_CAPACITY).map((sku) => ({ uid: s.nextUid++, sku })),
          });
        } else {
          hand.push({ index: i, used: true, items: [] });
        }
      }
      s.hand = hand;
      return true;
    }

    if (this.level.strictScript) {
      s.hand = Array.from({ length: HAND_SIZE }, (_, i) => ({ index: i, used: true, items: [] }));
      return false;
    }

    const wave = this.getActiveWave(s);
    if (!wave) {
      s.hand = Array.from({ length: HAND_SIZE }, (_, i) => ({ index: i, used: true, items: [] }));
      return false;
    }

    const rng = new Rng(s.rngState);
    const pool = wave.skus;

    // Count items currently sitting on the board per SKU & remaining quota progress for clean Act-3 Cascade Payoff
    const boardCounts = new Map<SkuId, number>();
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        const cell = s.grid[r][c];
        if (cell.kind !== 'placed') continue;
        for (const u of cell.slots) {
          if (u) boardCounts.set(u.sku, (boardCounts.get(u.sku) ?? 0) + 1);
        }
      }
    }
    let totalQuotaNeed = 0;
    let totalQuotaRem = 0;
    for (const q of this.level.quotas) {
      totalQuotaNeed += q.need;
      totalQuotaRem += Math.max(0, q.need - (s.quotaDone[q.sku] ?? 0));
    }
    // Act 3 Cascade Payoff: once all gift boxes are cleared AND <=35% quota remains, step back completed/distractor SKUs sharply!
    const inEndgameCleanup = s.boxesLeft === 0 && totalQuotaNeed > 0 && totalQuotaRem > 0 && totalQuotaRem <= Math.max(2, Math.ceil(totalQuotaNeed * 0.35));

    // Build quota-aware weighted pool (eliminates Dead-Time Tail while preserving mid-game multi-SKU tension!)
    const activePool: SkuId[] = [];
    for (const sku of pool) {
      const remQ = this.getRemainingQuota(s, sku);
      const onBoard = boardCounts.get(sku) ?? 0;
      let weightCopies: number;
      if (remQ > 0) {
        // Prioritize unfinished quotas strongly; boost even more in Act 3 cleanup
        weightCopies = inEndgameCleanup ? 7 + Math.min(3, remQ) : 5;
      } else {
        // Mid-game distractor / completed quota keeps board tension without drowning real objectives
        weightCopies = onBoard >= 3 ? 2 : 1;
      }
      for (let w = 0; w < weightCopies; w++) activePool.push(sku);
    }

    const rawTrays: SkuId[][] = [];
    let sum = 0;

    for (let i = 0; i < HAND_SIZE; i++) {
      let count = rng.int(wave.outputKind[0], wave.outputMax);
      if (i === HAND_SIZE - 1) {
        const hi = Math.min(wave.outputMax, Math.max(1, wave.outputNum[1] - sum));
        const lo = sum < wave.outputNum[0] ? Math.min(hi, wave.outputNum[0] - sum) : 1;
        count = rng.int(Math.max(1, lo), Math.max(1, hi));
      }

      const maxKinds = Math.max(wave.outputKind[0], Math.min(wave.outputKind[1], count));
      const minKinds = wave.outputKind[0];
      const weights: number[] = [];
      const span = Math.max(1, maxKinds - minKinds);
      for (let k = minKinds; k <= maxKinds; k++) {
        if (count >= 3) {
          weights.push(k === 1 ? 100 * wave.rate1 : (100 * (1 - wave.rate1)) / span);
        } else if (count === 2) {
          weights.push(k === 1 ? 100 * wave.rate2 : (100 * (1 - wave.rate2)) / span);
        } else {
          weights.push(100);
        }
      }

      const kindCount = Math.min(pool.length, minKinds + rng.weightedIndex(weights));
      const chosenKinds: SkuId[] = [];
      let tries = 0;
      while (chosenKinds.length < kindCount && tries < 24) {
        const pick = rng.pick(activePool);
        if (!chosenKinds.includes(pick)) chosenKinds.push(pick);
        tries++;
      }
      for (const fallback of pool) {
        if (chosenKinds.length >= kindCount) break;
        if (!chosenKinds.includes(fallback)) chosenKinds.push(fallback);
      }
      const traySkus: SkuId[] = [];
      // Guarantee every chosen kind appears at least once, then fill remainder
      for (let k = 0; k < kindCount && traySkus.length < count; k++) {
        traySkus.push(chosenKinds[k]);
      }
      while (traySkus.length < count) {
        traySkus.push(rng.pick(chosenKinds));
      }
      traySkus.sort(this.compareDishes);
      rawTrays.push(traySkus);
      sum += traySkus.length;
    }

    // The last tray alone cannot absorb a shortfall when both earlier draws
    // were small. Top up the smallest tray without adding extra dish types.
    while (sum < wave.outputNum[0]) {
      const shortest = rawTrays.reduce((a, b) => a.length <= b.length ? a : b);
      if (shortest.length >= wave.outputMax) break;
      shortest.push(shortest[shortest.length - 1]);
      sum++;
    }

    // Tunable fair anti-starvation assist driven by level.assistBias (0..1):
    // - Scales smoothly from 0% (pure hardcore RNG) up to 100% (cozy combo flow)
    // - Only rescues SKUs that are ACTUALLY adjacent to empty slots (never feeds boxed-in dead stacks)
    // - Calibrated so Hard/Boss keep real spatial tension & Close-Fail drama instead of 100% auto-saving!
    const assist = Math.max(0, Math.min(1, this.level.assistBias ?? 0.5));
    const emptyCount = this.countEmptySlots(s);
    const triggerEmpty = assist >= 0.72 ? 5 : assist >= 0.48 ? 4 : 3;
    if (assist > 0.01 && emptyCount <= triggerEmpty) {
      const helpful = this.findNearCompleteSkus(s).filter((id) => pool.includes(id));
      if (helpful.length > 0) {
        const rescueProb =
          emptyCount <= 2
            ? Math.min(0.95, assist * 1.25 + (assist >= 0.65 ? 0.10 : 0.0))
            : Math.min(0.88, assist * 0.95);
        if (rng.next() < rescueProb) {
          const helpSku = helpful[0];
          const tray = rawTrays[0];
          const replaceN =
            emptyCount <= 2 && assist >= 0.55
              ? Math.min(3, Math.max(2, tray.length))
              : Math.min(2, tray.length);
          while (tray.length < replaceN && sum < wave.outputNum[1]) {
            tray.push(helpSku);
            sum++;
          }
          for (let i = 0; i < Math.min(tray.length, replaceN); i++) tray[i] = helpSku;
          tray.sort(this.compareDishes);
          // Second-tray gentle boost reserved for cozy/Easy & forgiving Medium (never trivially bails out Hard/Boss!)
          if ((emptyCount <= 2 && assist >= 0.52) || (emptyCount <= 3 && assist >= 0.76)) {
            const help2 = helpful[1] ?? helpSku;
            const tray2 = rawTrays[1];
            for (let i = 0; i < Math.min(2, tray2.length); i++) tray2[i] = help2;
            tray2.sort(this.compareDishes);
          }
        }
      }
    }

    while (sum > wave.outputNum[1]) {
      const longest = rawTrays.reduce((a, b) => a.length >= b.length ? a : b);
      if (longest.length <= 1) break;
      longest.pop();
      sum--;
    }

    // Never spend a full hand waiting for an outstanding order. Preserve
    // scripted openings, wave progression and any rescue in the first tray.
    if (totalQuotaRem && !rawTrays.some(tray => tray.some(sku => this.getRemainingQuota(s, sku)))) {
      const missing = pool.find(sku => this.getRemainingQuota(s, sku));
      if (missing) {
        const tray = rawTrays[HAND_SIZE - 1];
        tray[0] = missing;
        tray.sort(this.compareDishes);
      }
    }

    rng.shuffle(rawTrays);
    s.dealIndex++;
    s.rngState = rng.state;
    s.hand = rawTrays.map((list, idx) => ({
      index: idx,
      used: false,
      items: list.map((sku) => ({ uid: s.nextUid++, sku })),
    }));
    return true;
  }

  countEmptySlots(s: GameSnapshot = this.state): number {
    let n = 0;
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        if (s.grid[r][c].kind === 'empty') n++;
      }
    }
    return n;
  }

  /** A move is safe if it wins or leaves space and a hand for the next turn. */
  hasSafePlacement(): boolean {
    const s = this.state;
    if (s.status !== 'playing') return false;
    const hand = s.hand.filter(t => !t.used && t.items.length);
    if (!hand.length) return false;
    const canDeal = s.dealIndex < (this.level.scriptedDeals?.length ?? 0)
      || (!this.level.strictScript && this.getActiveWave(s) !== null);
    if (this.countEmptySlots() > 1 && (hand.length > 1 || canDeal)) return true;
    for (const row of s.grid) for (const cell of row) {
      if (cell.kind !== 'empty') continue;
      for (const tray of hand) {
        if (this.executePlaceOnState(cloneSnapshot(s), tray.index, cell.row, cell.col).status !== 'lost') return true;
      }
    }
    return false;
  }

  private countPlacedTrays(s: GameSnapshot): number {
    let n = 0;
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        if (s.grid[r][c].kind === 'placed') n++;
      }
    }
    return n;
  }

  private checkGoalMet(s: GameSnapshot): boolean {
    if (this.totalTarget !== null) {
      if (s.totalPacks < this.totalTarget) return false;
    } else if (this.level.quotas.some(q => (s.quotaDone[q.sku] ?? 0) < q.need)) {
      return false;
    }
    if (this.level.clearAllBoxes && s.boxesLeft > 0) return false;
    if (this.level.clearBoard && this.countPlacedTrays(s) > 0) return false;
    return true;
  }

  /** Pure dry-run preview of dropping `trayIndex` onto `(row, col)` — drives 3D hover arcs & pack halos. */
  previewPlace(trayIndex: number, row: number, col: number): PreviewResult {
    const empty: PreviewResult = {
      valid: false,
      transfers: [],
      willPack: [],
      willEmpty: [],
      willUnwrap: [],
      willUnlock: [],
    };
    if (this.state.status !== 'playing') return empty;
    const tray = this.state.hand[trayIndex];
    if (!tray || tray.used || tray.items.length === 0) return empty;
    const cell = this.state.grid[row]?.[col];
    if (!cell || cell.kind !== 'empty') return empty;

    const sim = cloneSnapshot(this.state);
    const res = this.executePlaceOnState(sim, trayIndex, row, col);
    return {
      valid: true,
      transfers: res.transfers,
      willPack: res.packedPlates.map((p) => ({ row: p.row, col: p.col, sku: p.sku })),
      willEmpty: res.emptiedPlates,
      willUnwrap: res.unwrappedBoxes.map((b) => ({ row: b.row, col: b.col, opened: b.opened })),
      willUnlock: res.unlockedCharges.map((u) => ({ row: u.row, col: u.col })),
    };
  }

  placeTray(trayIndex: number, row: number, col: number): MoveResult | null {
    if (this.state.status !== 'playing') return null;
    const tray = this.state.hand[trayIndex];
    if (!tray || tray.used || tray.items.length === 0) return null;
    const cell = this.state.grid[row]?.[col];
    if (!cell || cell.kind !== 'empty') return null;

    this.undoStack.push(cloneSnapshot(this.state));
    return this.executePlaceOnState(this.state, trayIndex, row, col);
  }

  private executePlaceOnState(
    s: GameSnapshot,
    trayIndex: number,
    row: number,
    col: number,
  ): MoveResult {
    const tray = s.hand[trayIndex];
    const target = s.grid[row][col];

    // Place items into the empty cell
    target.kind = 'placed';
    target.slots = Array(TRAY_CAPACITY).fill(null);
    for (let i = 0; i < Math.min(TRAY_CAPACITY, tray.items.length); i++) {
      target.slots[i] = { uid: tray.items[i].uid, sku: tray.items[i].sku };
    }
    tray.used = true;
    s.moves++;

    // Run exact SGUpgrade cascade
    const outcome = runUpgradeCascade(s.grid, row, col);

    // Clear emptied plates
    for (const e of outcome.emptied) {
      const c = s.grid[e.row][e.col];
      c.kind = 'empty';
      c.slots = Array(TRAY_CAPACITY).fill(null);
    }

    // Resolve full 6-packs: clear plate, unwrap orthogonal gift boxes, record quota, check charge locks
    const packedPlates: PackEvent[] = [];
    const unwrappedBoxes: BoxUnwrapEvent[] = [];
    const unlockedCharges: ChargeUnlockEvent[] = [];

    for (const pk of outcome.packed) {
      const c = s.grid[pk.row][pk.col];
      c.kind = 'empty';
      c.slots = Array(TRAY_CAPACITY).fill(null);
      s.totalPacks++;

      const quota = this.level.quotas.find((q) => q.sku === pk.sku);
      const matchedQuota = this.totalTarget !== null
        ? s.totalPacks <= this.totalTarget
        : Boolean(quota && (s.quotaDone[pk.sku] ?? 0) < quota.need);
      // Retain the calibrated deal weights and the replayable RNG sequence.
      if (quota) {
        s.quotaDone[pk.sku] = Math.min(quota.need, (s.quotaDone[pk.sku] ?? 0) + 1);
      }

      packedPlates.push({
        row: pk.row,
        col: pk.col,
        sku: pk.sku,
        itemUids: pk.itemUids,
        matchedQuota,
      });

      // Unwrap orthogonal adjacent ribbon gift boxes (matches SGPlate.cutBoxTime)
      for (const [dr, dc] of DIRS) {
        const nr = pk.row + dr;
        const nc = pk.col + dc;
        const nb = s.grid[nr]?.[nc];
        if (!nb || nb.kind !== 'giftbox' || nb.boxLayers <= 0) continue;
        const prevLayers = nb.boxLayers;
        nb.boxLayers--;
        const opened = nb.boxLayers === 0;
        if (opened) {
          nb.kind = 'empty';
          nb.slots = Array(TRAY_CAPACITY).fill(null);
          s.boxesLeft = Math.max(0, s.boxesLeft - 1);
        }
        unwrappedBoxes.push({ row: nr, col: nc, prevLayers, newLayers: nb.boxLayers, opened });
      }
    }

    // Unlock any frosted cloche charge-lock tiles whose pack threshold is reached
    if (packedPlates.length > 0) {
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const cell = s.grid[r][c];
          if (cell.kind === 'chargelock' && s.totalPacks >= cell.needPacks) {
            cell.kind = 'empty';
            cell.slots = Array(TRAY_CAPACITY).fill(null);
            unlockedCharges.push({ row: r, col: c, needPacks: cell.needPacks });
          }
        }
      }
    }

    // Combo tracking: simultaneous multi-pack boosts streak (min 3 for instant domino opener); consecutive moves climb without cap!
    let comboLevel = 0;
    if (packedPlates.length >= 2) {
      s.combo = Math.max(s.combo + packedPlates.length, 3);
      comboLevel = s.combo;
    } else if (packedPlates.length === 1) {
      s.combo = s.combo + 1;
      comboLevel = s.combo;
    } else {
      s.combo = 0;
      comboLevel = 0;
    }

    // Deal fresh 3 trays if all hand trays have been placed (and not yet won)
    let dealtNewHand = false;
    const won = this.checkGoalMet(s);
    if (won) {
      s.status = 'won';
      s.lossReason = null;
    } else {
      const allUsed = s.hand.every((h) => h.used);
      if (allUsed) {
        dealtNewHand = this.dealNextHand(s);
      }
      const hasUsableTray = s.hand.some((h) => !h.used && h.items.length > 0);
      if (!hasUsableTray) {
        s.status = 'lost';
        s.lossReason = 'out_of_deals';
      } else if (this.countEmptySlots(s) === 0) {
        s.status = 'lost';
        s.lossReason = 'full';
      }
    }

    return {
      action: 'place',
      placedAt: { row, col, trayIndex },
      transfers: outcome.transfers,
      emptiedPlates: outcome.emptied,
      packedPlates,
      unwrappedBoxes,
      unlockedCharges,
      dealtNewHand,
      comboLevel,
      status: s.status,
      lossReason: s.lossReason,
    };
  }

  /** Tool 1: Smash a placed tray, ribbon ice cooler, or glass cloche open into an empty slot. */
  useToolSmash(row: number, col: number): MoveResult | null {
    if (this.level.strictScript || this.state.status !== 'playing' || this.state.tools.smash <= 0) return null;
    const cell = this.state.grid[row]?.[col];
    if (!cell) return null;
    if (cell.kind !== 'placed' && cell.kind !== 'giftbox' && cell.kind !== 'chargelock') return null;

    this.undoStack.push(cloneSnapshot(this.state));
    const s = this.state;
    s.tools.smash--;

    const unwrappedBoxes: BoxUnwrapEvent[] = [];
    const emptiedPlates: Array<{ row: number; col: number }> = [];
    const unlockedCharges: ChargeUnlockEvent[] = [];

    if (cell.kind === 'giftbox') {
      const prev = cell.boxLayers;
      cell.boxLayers = 0;
      cell.kind = 'empty';
      cell.slots = Array(TRAY_CAPACITY).fill(null);
      s.boxesLeft = Math.max(0, s.boxesLeft - 1);
      unwrappedBoxes.push({ row, col, prevLayers: prev, newLayers: 0, opened: true });
    } else if (cell.kind === 'chargelock') {
      const prevNeed = cell.needPacks;
      cell.needPacks = 0;
      cell.kind = 'empty';
      cell.slots = Array(TRAY_CAPACITY).fill(null);
      unlockedCharges.push({ row, col, needPacks: prevNeed });
    } else {
      cell.kind = 'empty';
      cell.slots = Array(TRAY_CAPACITY).fill(null);
      emptiedPlates.push({ row, col });
    }

    if (this.checkGoalMet(s)) {
      s.status = 'won';
      s.lossReason = null;
    }

    return {
      action: 'smash',
      transfers: [],
      emptiedPlates,
      packedPlates: [],
      unwrappedBoxes,
      unlockedCharges,
      dealtNewHand: false,
      comboLevel: 0,
      status: s.status,
      lossReason: s.lossReason,
    };
  }

  /** Tool 2: Reroll the 3 trays in the bottom hand dock (always deals a fresh varied hand!). */
  useToolReroll(): MoveResult | null {
    if (this.state.status !== 'playing' || this.state.tools.reroll <= 0) return null;
    if (this.level.strictScript) return null;

    const before = cloneSnapshot(this.state);
    const s = this.state;
    if (!this.dealNextHand(s, true)) {
      this.state = before;
      return null;
    }

    // A reroll on the last free seat must leave a real way out. Verify the
    // full cascade because a matching adjacent stack may itself be jammed.
    if (this.countEmptySlots() === 1 && !this.hasSafePlacement()) {
      const tray = s.hand.reduce((a, b) => a.items.length <= b.items.length ? a : b);
      const items = tray.items;
      let rescued = false;
      for (const sku of this.findNearCompleteSkus(s)) {
        for (let count = items.length; count >= 1; count--) {
          tray.items = items.slice(0, count).map(({ uid }) => ({ uid, sku }));
          if (this.hasSafePlacement()) {
            rescued = true;
            break;
          }
        }
        if (rescued) break;
      }
      if (!rescued) {
        this.state = before;
        return null;
      }
    }
    this.undoStack.push(before);
    s.tools.reroll--;

    return {
      action: 'reroll',
      transfers: [],
      emptiedPlates: [],
      packedPlates: [],
      unwrappedBoxes: [],
      unlockedCharges: [],
      dealtNewHand: true,
      comboLevel: 0,
      status: s.status,
      lossReason: s.lossReason,
    };
  }

  /** Tool 3: Clear an entire column of placed trays, ribbon ice coolers, and glass cloches. */
  useToolClearCol(col: number): MoveResult | null {
    if (this.level.strictScript || this.state.status !== 'playing' || this.state.tools.clearCol <= 0) return null;
    if (!Number.isInteger(col) || col < 0 || col >= this.state.cols) return null;

    let anyTarget = false;
    for (let r = 0; r < this.state.rows; r++) {
      const k = this.state.grid[r][col].kind;
      if (k === 'placed' || k === 'giftbox' || k === 'chargelock') anyTarget = true;
    }
    if (!anyTarget) return null;

    this.undoStack.push(cloneSnapshot(this.state));
    const s = this.state;
    s.tools.clearCol--;

    const emptiedPlates: Array<{ row: number; col: number }> = [];
    const unwrappedBoxes: BoxUnwrapEvent[] = [];
    const unlockedCharges: ChargeUnlockEvent[] = [];

    for (let r = 0; r < s.rows; r++) {
      const cell = s.grid[r][col];
      if (cell.kind === 'placed') {
        cell.kind = 'empty';
        cell.slots = Array(TRAY_CAPACITY).fill(null);
        emptiedPlates.push({ row: r, col });
      } else if (cell.kind === 'giftbox') {
        const prev = cell.boxLayers;
        cell.boxLayers = 0;
        cell.kind = 'empty';
        cell.slots = Array(TRAY_CAPACITY).fill(null);
        s.boxesLeft = Math.max(0, s.boxesLeft - 1);
        unwrappedBoxes.push({ row: r, col, prevLayers: prev, newLayers: 0, opened: true });
      } else if (cell.kind === 'chargelock') {
        const prevNeed = cell.needPacks;
        cell.needPacks = 0;
        cell.kind = 'empty';
        cell.slots = Array(TRAY_CAPACITY).fill(null);
        unlockedCharges.push({ row: r, col, needPacks: prevNeed });
      }
    }

    if (this.checkGoalMet(s)) {
      s.status = 'won';
      s.lossReason = null;
    }

    return {
      action: 'clearCol',
      transfers: [],
      emptiedPlates,
      packedPlates: [],
      unwrappedBoxes,
      unlockedCharges,
      dealtNewHand: false,
      comboLevel: 0,
      status: s.status,
      lossReason: s.lossReason,
    };
  }

  /** Smart heuristic bot for automated solvability testing & demo play. */
  pickBestMove(): { trayIndex: number; row: number; col: number } | null {
    if (this.state.status !== 'playing') return null;
    let best: { trayIndex: number; row: number; col: number; score: number } | null = null;

    for (let ti = 0; ti < this.state.hand.length; ti++) {
      const tray = this.state.hand[ti];
      if (tray.used || tray.items.length === 0) continue;

      for (let r = 0; r < this.state.rows; r++) {
        for (let c = 0; c < this.state.cols; c++) {
          if (this.state.grid[r][c].kind !== 'empty') continue;

          const sim = cloneSnapshot(this.state);
          const res = this.executePlaceOnState(sim, ti, r, c);
          let score = 0;
          if (res.status === 'won') score += 100000;
          if (res.status === 'lost') score -= 50000;

          // Reward quota packs, general packs, box unwraps, charge unlocks, transfers, and leaving empty space
          for (const pk of res.packedPlates) {
            score += pk.matchedQuota ? 500 : 260;
          }
          score += res.unwrappedBoxes.length * 320;
          score += res.unwrappedBoxes.filter((b) => b.opened).length * 250;
          score += res.unlockedCharges.length * 160;
          score += res.emptiedPlates.length * 110;
          score += res.transfers.length * 22;
          score += this.countEmptySlots(sim) * 35;

          // Prefer being adjacent to giftboxes when boxes still remain
          if (this.state.boxesLeft > 0) {
            for (const [dr, dc] of DIRS) {
              if (this.state.grid[r + dr]?.[c + dc]?.kind === 'giftbox') score += 18;
            }
          }

          // Prefer concentrating high-count single-SKU stacks
          for (let rr = 0; rr < sim.rows; rr++) {
            for (let cc = 0; cc < sim.cols; cc++) {
              const cell = sim.grid[rr][cc];
              if (cell.kind !== 'placed' || isAllEmpty(cell.slots)) continue;
              const counts = new Map<SkuId, number>();
              for (const u of cell.slots) {
                if (u) counts.set(u.sku, (counts.get(u.sku) ?? 0) + 1);
              }
              if (counts.size === 1) {
                const cnt = [...counts.values()][0];
                score += cnt * cnt * 6;
              } else {
                score -= counts.size * 12;
              }
            }
          }

          if (!best || score > best.score) {
            best = { trayIndex: ti, row: r, col: c, score };
          }
        }
      }
    }
    return best ? { trayIndex: best.trayIndex, row: best.row, col: best.col } : null;
  }
}
