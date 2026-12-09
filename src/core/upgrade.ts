// 1:1 faithful port of 《心动的生活》 1.2.2 `SGUpgrade.js` orthogonal transfer/swap/cascade algorithm,
// cleanly decoupled from rendering and instrumented to emit per-item flight paths for 3D animations.

import type { SkuId } from './skus';
import { TRAY_CAPACITY, type BoardCell, type ItemUnit, type TransferStep } from './types';

const DIRS: readonly [number, number][] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

export interface UpgradeOutcome {
  touched: Array<{ row: number; col: number }>;
  transfers: TransferStep[];
  emptied: Array<{ row: number; col: number }>;
  packed: Array<{ row: number; col: number; sku: SkuId; itemUids: number[] }>;
}

export function compactSlots(slots: (ItemUnit | null)[]): void {
  let write = 0;
  for (let i = 0; i < slots.length; i++) {
    const v = slots[i];
    if (v !== null) {
      if (write !== i) {
        slots[write] = v;
        slots[i] = null;
      }
      write++;
    }
  }
}

export function isFullSameSku(slots: (ItemUnit | null)[]): boolean {
  const first = slots[0];
  if (!first) return false;
  for (let i = 1; i < TRAY_CAPACITY; i++) {
    const u = slots[i];
    if (!u || u.sku !== first.sku) return false;
  }
  return true;
}

export function isAllEmpty(slots: (ItemUnit | null)[]): boolean {
  for (let i = 0; i < TRAY_CAPACITY; i++) {
    if (slots[i] !== null) return false;
  }
  return true;
}

/**
 * Exact port of SGUpgrade.prototype._getJiaoHuanType.
 * Inspects slots around each occurrence of `sku` in a neighbor plate and determines:
 *   state = 1: push center's `sku` into neighbor[cindex] (swapping whatever was at neighbor[cindex] back to center)
 *   state = 2: pull neighbor[cindex] (`sku`) back into an empty slot in center
 *   state = 0: no beneficial move for this occurrence
 */
function getJiaoHuanType(
  slots: (ItemUnit | null)[],
  sku: SkuId,
): { state: 0 | 1 | 2; cindex: number } {
  for (let o = 0; o < TRAY_CAPACITY; o++) {
    const cur = slots[o];
    if (!cur || cur.sku !== sku) continue;

    const a = o - 2;
    const n = o - 1;
    const r = o + 1;
    const tag = (idx: number): '0' | 'y' | 'z' | 'x' => {
      if (idx < 0 || idx >= TRAY_CAPACITY) return '0';
      const u = slots[idx];
      if (u === null) return 'z';
      return u.sku === sku ? 'y' : 'x';
    };

    const s = tag(a);
    const l = tag(n);
    const c = tag(r);
    const p = s + l + c;

    let state: 0 | 1 | 2 = 1;
    let cindex = -1;

    if (s === 'z') cindex = a;
    else if (l === 'z') cindex = n;
    else if (p === '00y' || p === '0yy' || p === 'yyy') state = 0;
    else if (p === '00z' || p === '00x' || p === '0yx' || p === '0yz' || p === 'yyz') cindex = r;
    else if (p === '0xx' || p === '0xy' || p === '0xz') cindex = n;
    else if (s === 'x' || s === 'y') {
      cindex = o;
      state = 2;
    }

    if (state !== 0) return { state, cindex };
  }
  return { state: 0, cindex: -1 };
}

function inBounds(grid: BoardCell[][], r: number, c: number): boolean {
  return r >= 0 && r < grid.length && c >= 0 && c < grid[0].length;
}

function isCanUpgradeFour(grid: BoardCell[][], r: number, c: number): boolean {
  if (!inBounds(grid, r, c)) return false;
  const center = grid[r][c];
  if (center.kind !== 'placed') return false;
  if (isFullSameSku(center.slots)) return false;

  const present = new Set<SkuId>();
  for (let i = 0; i < TRAY_CAPACITY; i++) {
    const u = center.slots[i];
    if (u) present.add(u.sku);
  }
  if (present.size === 0) return false;

  for (let d = 0; d < DIRS.length; d++) {
    const nr = r + DIRS[d][0];
    const nc = c + DIRS[d][1];
    if (!inBounds(grid, nr, nc)) continue;
    const nb = grid[nr][nc];
    if (nb.kind !== 'placed' || isFullSameSku(nb.slots)) continue;
    for (let i = 0; i < TRAY_CAPACITY; i++) {
      const u = nb.slots[i];
      if (u && present.has(u.sku)) return true;
    }
  }
  return false;
}

function sortTabWay(
  grid: BoardCell[][],
  r: number,
  c: number,
  sku: SkuId,
): Array<{ row: number; col: number }> {
  const list: Array<{ row: number; col: number; sum: number }> = [];
  for (let d = 0; d < DIRS.length; d++) {
    const nr = r + DIRS[d][0];
    const nc = c + DIRS[d][1];
    if (!inBounds(grid, nr, nc)) continue;
    const nb = grid[nr][nc];
    if (nb.kind !== 'placed') continue;
    let sum = 0;
    for (let i = 0; i < TRAY_CAPACITY; i++) {
      const u = nb.slots[i];
      if (u && u.sku === sku) sum++;
    }
    if (sum > 0) list.push({ row: nr, col: nc, sum });
  }
  list.sort((a, b) => a.sum - b.sum);
  return list.map(({ row, col }) => ({ row, col }));
}

/**
 * Runs the complete SGUpgrade cascade starting from (startRow, startCol) in place on `grid`.
 * Emits all touched plates, exact item transfer arcs, emptied plates, and newly 6-packed plates.
 */
export function runUpgradeCascade(
  grid: BoardCell[][],
  startRow: number,
  startCol: number,
): UpgradeOutcome {
  // Record initial positions of every item on the board so we can compute exact animation trajectories
  const initialPos = new Map<number, { row: number; col: number; slot: number; sku: SkuId }>();
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const cell = grid[r][c];
      if (cell.kind !== 'placed') continue;
      for (let s = 0; s < TRAY_CAPACITY; s++) {
        const u = cell.slots[s];
        if (u) initialPos.set(u.uid, { row: r, col: c, slot: s, sku: u.sku });
      }
    }
  }

  const endTouchedSet = new Set<string>();
  const endTouched: Array<{ row: number; col: number }> = [];
  const itemWave = new Map<number, number>();
  let totalSteps = 0;
  const MAX_STEPS = 256;
  const MAX_DEPTH = 16;

  const addEndTouched = (list: Array<{ row: number; col: number }>) => {
    for (let i = 0; i < list.length; i++) {
      const k = `${list[i].row},${list[i].col}`;
      if (!endTouchedSet.has(k)) {
        endTouchedSet.add(k);
        endTouched.push(list[i]);
      }
    }
  };

  const expUpgradePlaceMove = (
    r: number,
    c: number,
    depth: number,
  ): Array<{ row: number; col: number }> => {
    if (depth > MAX_DEPTH || totalSteps >= MAX_STEPS) return [];

    const localSet = new Set<string>();
    const localTab: Array<{ row: number; col: number }> = [];
    const addLocal = (rr: number, cc: number) => {
      const k = `${rr},${cc}`;
      if (!localSet.has(k)) {
        localSet.add(k);
        localTab.push({ row: rr, col: cc });
      }
    };

    const expUpgradeThree = (
      srcRow: number,
      srcCol: number,
      sku: SkuId,
      way: Array<{ row: number; col: number }>,
      wayIdx: number,
    ) => {
      if (totalSteps >= MAX_STEPS) return;
      const slots = grid[srcRow][srcCol].slots;
      for (let n = 0; n < TRAY_CAPACITY; n++) {
        const u = slots[n];
        if (u && u.sku === sku) {
          expUpgradeTwo(srcRow, srcCol, n, sku, way, wayIdx);
        }
      }
    };

    const expUpgradeTwo = (
      srcRow: number,
      srcCol: number,
      ebIndex: number,
      sku: SkuId,
      way: Array<{ row: number; col: number }>,
      wayIdx: number,
    ) => {
      if (wayIdx >= way.length || totalSteps >= MAX_STEPS) return;
      const dstRow = way[wayIdx].row;
      const dstCol = way[wayIdx].col;
      const dstSlots = grid[dstRow][dstCol].slots;

      if (isFullSameSku(dstSlots)) return;
      if (isAllEmpty(dstSlots)) {
        expUpgradeTwo(srcRow, srcCol, ebIndex, sku, way, wayIdx + 1);
        return;
      }

      const jh = getJiaoHuanType(dstSlots, sku);
      const srcSlots = grid[srcRow][srcCol].slots;
      const p = srcSlots[ebIndex];

      if (jh.state === 1) {
        const d = jh.cindex;
        const u = dstSlots[d];
        srcSlots[ebIndex] = u;
        dstSlots[d] = p;
        if (p) itemWave.set(p.uid, Math.min(itemWave.get(p.uid) ?? depth, depth));
        if (u) itemWave.set(u.uid, Math.min(itemWave.get(u.uid) ?? depth, depth));
        if (p === null) compactSlots(dstSlots);
        totalSteps++;
        addLocal(srcRow, srcCol);
        addLocal(dstRow, dstCol);
        expUpgradeThree(dstRow, dstCol, sku, way, wayIdx + 1);
      } else if (jh.state === 2) {
        const d = jh.cindex;
        const u = dstSlots[d];
        let h = -1;
        for (let f = 0; f < TRAY_CAPACITY; f++) {
          if (srcSlots[f] === null) {
            h = f;
            break;
          }
        }
        if (h !== -1) {
          srcSlots[h] = u;
          dstSlots[d] = null;
          if (u) itemWave.set(u.uid, Math.min(itemWave.get(u.uid) ?? depth, depth));
          compactSlots(dstSlots);
          totalSteps++;
          addLocal(srcRow, srcCol);
          addLocal(dstRow, dstCol);
          expUpgradeThree(srcRow, srcCol, sku, way, wayIdx + 1);
        } else {
          expUpgradeThree(dstRow, dstCol, sku, way, wayIdx + 1);
        }
      } else {
        if (wayIdx + 1 < way.length) {
          expUpgradeTwo(srcRow, srcCol, ebIndex, sku, way, wayIdx + 1);
        } else {
          expUpgradeThree(dstRow, dstCol, sku, way, wayIdx + 1);
        }
      }
    };

    const expUpgradePlaceOne = (rr: number, cc: number) => {
      const slots = grid[rr][cc].slots;
      for (let o = 0; o < TRAY_CAPACITY; o++) {
        const u = slots[o];
        if (u !== null) {
          const way = sortTabWay(grid, rr, cc, u.sku);
          expUpgradeTwo(rr, cc, o, u.sku, way, 0);
        }
      }
    };

    if (isCanUpgradeFour(grid, r, c)) {
      expUpgradePlaceOne(r, c);
      for (let pass = 0; pass < 2 && isCanUpgradeFour(grid, r, c); pass++) {
        expUpgradePlaceOne(r, c);
      }
      addEndTouched(localTab);

      if (localTab.length > 0) {
        const nextNeighbors: Array<{ row: number; col: number }> = [];
        for (let d = 0; d < DIRS.length; d++) {
          const nr = r + DIRS[d][0];
          const nc = c + DIRS[d][1];
          if (isCanUpgradeFour(grid, nr, nc)) {
            nextNeighbors.push({ row: nr, col: nc });
          }
        }
        for (let i = 0; i < nextNeighbors.length; i++) {
          const sub = expUpgradePlaceMove(nextNeighbors[i].row, nextNeighbors[i].col, depth + 1);
          addEndTouched(sub);
        }
      }
    }

    return localTab;
  };

  expUpgradePlaceMove(startRow, startCol, 0);

  // Compact all touched plates (matches SGLevelViewBase.organizePlateDrinks)
  const emptied: Array<{ row: number; col: number }> = [];
  const packed: Array<{ row: number; col: number; sku: SkuId; itemUids: number[] }> = [];

  for (let i = 0; i < endTouched.length; i++) {
    const { row, col } = endTouched[i];
    const cell = grid[row][col];
    if (cell.kind !== 'placed') continue;
    compactSlots(cell.slots);
  }

  // Also check if the newly placed plate itself was already 6 identical items (e.g. pure 6-item tray!)
  if (
    inBounds(grid, startRow, startCol) &&
    grid[startRow][startCol].kind === 'placed' &&
    isFullSameSku(grid[startRow][startCol].slots)
  ) {
    addEndTouched([{ row: startRow, col: startCol }]);
  }

  // Build clean final transfer events (only items whose board coordinates or slots changed)
  const transfers: TransferStep[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const cell = grid[r][c];
      if (cell.kind !== 'placed') continue;
      for (let s = 0; s < TRAY_CAPACITY; s++) {
        const u = cell.slots[s];
        if (!u) continue;
        const orig = initialPos.get(u.uid);
        if (orig && (orig.row !== r || orig.col !== c || orig.slot !== s)) {
          transfers.push({
            uid: u.uid,
            sku: u.sku,
            fromRow: orig.row,
            fromCol: orig.col,
            fromSlot: orig.slot,
            toRow: r,
            toCol: c,
            toSlot: s,
            wave: itemWave.get(u.uid) ?? 0,
          });
        }
      }
    }
  }
  transfers.sort((a, b) => a.wave - b.wave || a.toRow - b.toRow || a.toCol - b.toCol);

  // Classify touched plates: emptied vs full 6-pack
  for (let i = 0; i < endTouched.length; i++) {
    const { row, col } = endTouched[i];
    const cell = grid[row][col];
    if (cell.kind !== 'placed') continue;
    if (isAllEmpty(cell.slots)) {
      emptied.push({ row, col });
    } else if (isFullSameSku(cell.slots)) {
      const first = cell.slots[0]!;
      const itemUids = cell.slots.map((u) => u!.uid);
      packed.push({ row, col, sku: first.sku, itemUids });
    }
  }

  return { touched: endTouched, transfers, emptied, packed };
}
