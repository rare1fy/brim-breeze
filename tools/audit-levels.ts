// Industrial 3-Tier Puzzle Level Telemetry & Monte Carlo Audit Tool (Ch 8 of puzzle-level-design).
// Evaluates all 100 levels across multiple seeds with ZERO tools:
//   1) Casual Bot  (novice greedy heuristic)
//   2) Tactical Bot (hand-aware + adjacency-degree + quota-focused lookahead)
//   3) Exact Solver (deterministic DFS/beam proof for strictScript / isPuzzleSetPiece levels)
// --first20: restrict the audit to the pilot. For these boards also test the fixed
// deal seed with varied casual choices, then measure a single free rescue separately.
// Reports: No-tool win rates, Close-Fail rate (>=75% progress), Early-Dead rate (<=6 moves),
//          Dead-Time Tail (moves after all obstacles cleared), Move percentiles (P30/P50/P90),
//          Star calibration, Free Buffer F vs K, and Sawtooth inversion flags.

import { PuzzleEngine } from '../src/core/engine';
import { computeLevelStars, LEVELS, packsDone, packTarget, usesPackTotal } from '../src/core/levels';
import { Rng } from '../src/core/rng';
import { AD_LOCK } from '../src/core/types';
import type { BoardCell, DifficultyTier, GameSnapshot, LevelDef } from '../src/core/types';
import { isAllEmpty } from '../src/core/upgrade';

const DIRS: readonly [number, number][] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

function computeGoalProgress(lvl: LevelDef, s: Readonly<GameSnapshot>): { ratio: number; remBoxes: number; remQuotas: number } {
  const needSum = packTarget(lvl);
  const doneSum = packsDone(lvl, s);
  const remQuotas = Math.max(0, needSum - doneSum);
  const initBoxes = lvl.layout.flat().filter((v) => v <= -2 && v >= -4).length;
  const remBoxes = lvl.clearAllBoxes ? s.boxesLeft : 0;
  const denom = Math.max(1, needSum + (lvl.clearAllBoxes ? initBoxes : 0));
  const done = doneSum + (lvl.clearAllBoxes ? Math.max(0, initBoxes - s.boxesLeft) : 0);
  return { ratio: done / denom, remBoxes, remQuotas };
}

function countRemainingObstacles(s: Readonly<GameSnapshot>): number {
  let obs = 0;
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const k = s.grid[r][c].kind;
      if (k === 'giftbox' || k === 'chargelock') obs++;
    }
  }
  return obs;
}

function cellDegree(grid: readonly (readonly BoardCell[])[], r: number, c: number): number {
  let deg = 0;
  for (const [dr, dc] of DIRS) {
    const nb = grid[r + dr]?.[c + dc];
    if (nb && nb.kind !== 'void' && nb.kind !== 'adlock') deg++;
  }
  return deg;
}

function hasSharedNeighborSku(s: Readonly<GameSnapshot>, r: number, c: number, traySkus: Set<string>): boolean {
  for (const [dr, dc] of DIRS) {
    const nb = s.grid[r + dr]?.[c + dc];
    if (!nb || nb.kind !== 'placed') continue;
    for (const u of nb.slots) {
      if (u && traySkus.has(u.sku)) return true;
    }
  }
  return false;
}

/**
 * Realistic Casual Novice Bot:
 * - Sees obvious immediate 6-packs and adjacent same-color placements
 * - Prefers playing trays left-to-right (mild positional habit) instead of brute-forcing deep multi-plate cascades
 * - Doesn't optimize center-hub adjacency degree or multi-step stack purity
 */
function pickCasualMove(eng: PuzzleEngine, choices?: Rng): { trayIndex: number; row: number; col: number } | null {
  const s = eng.getState();
  if (s.status !== 'playing') return null;
  let best: { trayIndex: number; row: number; col: number; score: number } | null = null;

  for (let ti = 0; ti < s.hand.length; ti++) {
    const tray = s.hand[ti];
    if (tray.used || tray.items.length === 0) continue;
    const traySkus = new Set<string>(tray.items.map((u) => u.sku));

    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        if (s.grid[r][c].kind !== 'empty') continue;

        let score = 0;
        // Novice sees direct immediate 6-packs, doesn't calculate deep transfer chains
        if (hasSharedNeighborSku(s, r, c, traySkus) || tray.items.length >= 6) {
          const prev = eng.previewPlace(ti, r, c);
          if (!prev.valid) continue;
          score += prev.willPack.length * 360;
          score += prev.willUnwrap.length * 90;
          score += prev.willEmpty.length * 25;
        }

        // Basic instinct: drop next to a plate sharing any color (counts items loosely)
        for (const [dr, dc] of DIRS) {
          const nb = s.grid[r + dr]?.[c + dc];
          if (!nb) continue;
          if (nb.kind === 'placed') {
            for (const u of nb.slots) {
              if (u && traySkus.has(u.sku)) score += 9;
            }
          } else if (nb.kind === 'giftbox') {
            score += 5;
          }
        }
        // Mild novice habit: slight preference for left tray & top-to-bottom scanning
        score -= ti * 6;
        score -= (r * 0.5 + c * 0.2);
        // Perturb only similar placements, never the engine's deal RNG.
        if (choices) score += choices.next() * 12;

        if (!best || score > best.score) {
          best = { trayIndex: ti, row: r, col: c, score };
        }
      }
    }
  }
  return best ? { trayIndex: best.trayIndex, row: best.row, col: best.col } : null;
}

/** Unified board-state evaluator used identically across quiet and interactive moves. */
function evalBoardPurity(s: Readonly<GameSnapshot>, packWeight: (sku: string) => number): number {
  let score = 0;
  for (let rr = 0; rr < s.rows; rr++) {
    for (let cc = 0; cc < s.cols; cc++) {
      const cell = s.grid[rr][cc];
      if (cell.kind !== 'placed' || isAllEmpty(cell.slots)) continue;
      const counts = new Map<string, number>();
      for (const u of cell.slots) if (u) counts.set(u.sku, (counts.get(u.sku) ?? 0) + 1);
      if (counts.size === 1) {
        const [[sku, cnt]] = [...counts.entries()];
        score += cnt * cnt * packWeight(sku);
      } else {
        score -= counts.size * 14;
      }
    }
  }
  return score;
}

/** Tactical Experienced Player Bot: unified exact 1-ply evaluation + topology discipline. */
function pickTacticalMove(eng: PuzzleEngine): { trayIndex: number; row: number; col: number } | null {
  let s = eng.getState();
  const lvl = eng.getLevel();
  if (s.status !== 'playing') return null;

  // Score all candidate stacks against the same pre-move order.
  const anyDish = usesPackTotal(lvl);
  const boxesNeeded = s.totalPacks < packTarget(lvl);
  const unmet = new Set<string>(lvl.quotas.filter(q => (s.quotaDone[q.sku] ?? 0) < q.need).map(q => q.sku));
  const packWeight = (sku: string) => (anyDish ? boxesNeeded : unmet.has(sku)) ? 8 : 5;

  const baseEmpty = eng.countEmptySlots();
  const basePurity = evalBoardPurity(s, packWeight);
  const rows = s.rows;
  const cols = s.cols;
  const handLen = s.hand.length;

  let best: { trayIndex: number; row: number; col: number; score: number } | null = null;
  for (let ti = 0; ti < handLen; ti++) {
    s = eng.getState();
    const tray = s.hand[ti];
    if (tray.used || tray.items.length === 0) continue;
    const traySkus = new Set<string>(tray.items.map((u) => u.sku));
    const distinctInTray = traySkus.size;
    const trayLen = tray.items.length;
    const firstSku = tray.items[0].sku;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        s = eng.getState();
        if (s.grid[r][c].kind !== 'empty') continue;

        // Exact equivalent O(1) path when guaranteed zero cascade (identical formula to interactive path!)
        if (!hasSharedNeighborSku(s, r, c, traySkus) && trayLen < 6) {
          const emptyAfter = baseEmpty - 1;
          let score = basePurity + emptyAfter * 45;
          if (emptyAfter === 0) score -= 100000;
          else if (emptyAfter === 1) score -= 320;
          else if (emptyAfter === 2) score -= 80;

          if (distinctInTray === 1) {
            score += trayLen * trayLen * packWeight(firstSku);
          } else {
            score -= distinctInTray * 14;
          }

          const deg = cellDegree(s.grid, r, c);
          if (distinctInTray >= 2 && deg >= 3) score -= deg * 10;
          else if (distinctInTray === 1 && deg >= 3) score += 6;

          if (s.boxesLeft > 0) {
            for (const [dr, dc] of DIRS) {
              if (s.grid[r + dr]?.[c + dc]?.kind === 'giftbox') score += 20;
            }
          }

          if (!best || score > best.score) {
            best = { trayIndex: ti, row: r, col: c, score };
          }
          continue;
        }

        // Exact 1-ply simulation via undo only when cascade can occur!
        const res = eng.placeTray(ti, r, c);
        if (!res) continue;
        const nextS = eng.getState();

        let score = evalBoardPurity(nextS, packWeight);
        if (res.status === 'won') score += 200000;
        if (res.status === 'lost') score -= 100000;

        for (const pk of res.packedPlates) {
          score += pk.matchedQuota ? 560 : 250;
        }
        if (res.packedPlates.length >= 2) score += 240;
        score += res.unwrappedBoxes.length * 350;
        score += res.unwrappedBoxes.filter((b) => b.opened).length * 280;
        score += res.unlockedCharges.length * 190;
        score += res.emptiedPlates.length * 135;
        score += res.transfers.length * 26;

        const emptyAfter = eng.countEmptySlots();
        score += emptyAfter * 45;
        if (emptyAfter <= 1 && res.status === 'playing') score -= 320;
        else if (emptyAfter === 2 && res.status === 'playing') score -= 80;

        const placedCell = nextS.grid[r][c];
        if (placedCell.kind === 'placed' && !isAllEmpty(placedCell.slots)) {
          const deg = cellDegree(nextS.grid, r, c);
          const cellSkus = new Set<string>();
          for (const u of placedCell.slots) if (u) cellSkus.add(u.sku);
          if (cellSkus.size >= 2 && deg >= 3) score -= deg * 10;
          else if (cellSkus.size === 1 && deg >= 3) score += 6;
        }

        if (nextS.boxesLeft > 0) {
          for (const [dr, dc] of DIRS) {
            const nb = nextS.grid[r + dr]?.[c + dc];
            if (nb && nb.kind === 'giftbox') score += 20;
          }
        }

        eng.undo();

        if (!best || score > best.score) {
          best = { trayIndex: ti, row: r, col: c, score };
        }
      }
    }
  }
  return best ? { trayIndex: best.trayIndex, row: best.row, col: best.col } : null;
}

interface RunOutcome {
  won: boolean;
  moves: number;
  progress: number;
  remQuotas: number;
  remBoxes: number;
  stars: number;
  deadTimeTail: number;
  minEmpty: number;
  earlyDead: boolean;
}

function runSingleSim(baseLvl: LevelDef, seed: number, bot: 'casual' | 'tactical'): RunOutcome {
  return playToOutcome(new PuzzleEngine({ ...baseLvl, seed }), bot);
}

function playToOutcome(eng: PuzzleEngine, bot: 'casual' | 'tactical' | 'hint', choices?: Rng): RunOutcome {
  const lvl = eng.getLevel();
  const hadObstacles = countRemainingObstacles(eng.getState()) > 0;
  let obsClearMove: number | null = hadObstacles ? null : 0;
  let minEmpty = eng.countEmptySlots();

  while (eng.getState().status === 'playing' && eng.getState().moves < 220) {
    const mv = bot === 'hint' ? eng.pickBestMove() : bot === 'casual' ? pickCasualMove(eng, choices) : pickTacticalMove(eng);
    if (!mv) break;
    eng.placeTray(mv.trayIndex, mv.row, mv.col);
    const s = eng.getState();
    minEmpty = Math.min(minEmpty, eng.countEmptySlots());
    if (hadObstacles && obsClearMove === null && countRemainingObstacles(s) === 0) {
      obsClearMove = s.moves;
    }
  }

  const finalS = eng.getState();
  const prog = computeGoalProgress(lvl, finalS);
  const won = finalS.status === 'won';
  const deadTimeTail = won && hadObstacles && obsClearMove !== null ? Math.max(0, finalS.moves - obsClearMove) : 0;

  return {
    won,
    moves: finalS.moves,
    progress: prog.ratio,
    remQuotas: prog.remQuotas,
    remBoxes: prog.remBoxes,
    stars: won ? computeLevelStars(lvl, finalS.moves) : 0,
    deadTimeTail,
    minEmpty,
    earlyDead: !won && finalS.moves <= 6,
  };
}

/** Exact solver for deterministic strictScript Set-Piece puzzles (bounded DFS with transposition cache). */
export function solveSetPieceExact(lvl: LevelDef, maxNodes = 40000): {
  solvable: boolean;
  minMoves: number;
  nodesVisited: number;
  solutionPath: Array<{ trayIndex: number; row: number; col: number }>;
} {
  const eng = new PuzzleEngine(lvl);
  let nodes = 0;
  let bestPath: Array<{ trayIndex: number; row: number; col: number }> | null = null;
  const visited = new Map<string, number>();

  const hashState = (s: Readonly<GameSnapshot>): string => {
    const gridStr = s.grid
      .map((row) =>
        row
          .map((c) =>
            c.kind === 'placed'
              ? c.slots.map(u => u?.sku ?? '_').join('.')
              : c.kind === 'giftbox'
                ? `B${c.boxLayers}`
                : c.kind === 'chargelock'
                  ? `C${c.needPacks}`
                  : c.kind[0],
          )
          .join(','),
      )
      .join('|');
    const handStr = s.hand.map(h => h.used ? '-' : h.items.map(u => u.sku).join('.')).join('/');
    return `${s.dealIndex}#${s.totalPacks}#${Object.values(s.quotaDone)}#${gridStr}#${handStr}`;
  };

  const dfs = (path: Array<{ trayIndex: number; row: number; col: number }>) => {
    if (nodes >= maxNodes) return;
    const s = eng.getState();
    if (bestPath && path.length >= bestPath.length) return;
    if (s.status === 'won') {
      bestPath = path.slice();
      return;
    }
    if (s.status === 'lost') return;

    const h = hashState(s);
    const prevDepth = visited.get(h);
    if (prevDepth !== undefined && prevDepth <= path.length) return;
    visited.set(h, path.length);
    nodes++;

    // Order moves by immediate pack/unwrap priority for fast winning branch discovery
    const candidates: Array<{ ti: number; r: number; c: number; prio: number }> = [];
    for (let ti = 0; ti < s.hand.length; ti++) {
      const tray = s.hand[ti];
      if (tray.used || tray.items.length === 0) continue;
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          if (s.grid[r][c].kind !== 'empty') continue;
          const prev = eng.previewPlace(ti, r, c);
          if (!prev.valid) continue;
          const prio = prev.willPack.length * 100 + prev.willUnwrap.length * 40 + prev.willEmpty.length * 20 + prev.transfers.length * 5;
          candidates.push({ ti, r, c, prio });
        }
      }
    }
    candidates.sort((a, b) => b.prio - a.prio);

    for (const cand of candidates) {
      if (nodes >= maxNodes) break;
      eng.placeTray(cand.ti, cand.r, cand.c);
      path.push({ trayIndex: cand.ti, row: cand.r, col: cand.c });
      dfs(path);
      path.pop();
      eng.undo();
    }
  };

  dfs([]);
  return {
    solvable: bestPath !== null,
    minMoves: bestPath ? bestPath.length : -1,
    nodesVisited: nodes,
    solutionPath: bestPath ?? [],
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

// Replay only the losing branch, using the existing inventory. No bonus supply
// or ad is assumed. Choose the column that frees the most usable spaces.
function tryColumnRescue(eng: PuzzleEngine, choices: Rng): boolean {
  const lost = eng.getState();
  if (lost.lossReason !== 'full' || !lost.tools.clearCol || !eng.undo()) return false;
  const { cols, grid } = eng.getState();
  let bestCol = 0;
  let bestCount = 0;
  for (let c = 0; c < cols; c++) {
    const count = grid.filter(row => {
      const kind = row[c].kind;
      return kind === 'giftbox' || kind === 'chargelock' || kind === 'placed';
    }).length;
    if (count > bestCount) {
      bestCount = count;
      bestCol = c;
    }
  }
  return !!eng.useToolClearCol(bestCol) && playToOutcome(eng, 'casual', choices).won;
}

function auditDefaultSeed(lvl: LevelDef, runs: number) {
  let losses = 0;
  let lateLosses = 0;
  let rescued = 0;
  let winningMoves = 0;
  for (let i = 0; i < runs; i++) {
    const eng = new PuzzleEngine(lvl);
    const choices = new Rng(i + 1);
    const result = playToOutcome(eng, 'casual', choices);
    if (result.won) {
      winningMoves += result.moves;
      continue;
    }
    losses++;
    if (result.progress >= 0.75) lateLosses++;
    if (tryColumnRescue(eng, choices)) rescued++;
  }
  return {
    winPct: Math.round(100 * (runs - losses) / runs),
    avgWinMoves: runs > losses ? winningMoves / (runs - losses) : null,
    withRescuePct: Math.round(100 * (runs - losses + rescued) / runs),
    rescued,
    lateLossPct: losses ? Math.round(100 * lateLosses / losses) : null,
    losses,
    lateLosses,
  };
}

interface LevelAuditRow {
  id: number;
  chapter: number;
  difficulty: DifficultyTier;
  archetype: string;
  isSetPiece: boolean;
  title: string;
  F: number;
  K: number;
  targetBoxes: number;
  adLocks: number;
  parMoves: number;
  casualWinPct: number;
  tacticalWinPct: number;
  defaultCasualWon: boolean;
  defaultTacticalWon: boolean;
  defaultHintWon: boolean;
  defaultBestStars: number;
  variedChoices?: ReturnType<typeof auditDefaultSeed>;
  closeFailPct: number;
  earlyDeadPct: number;
  avgMoves: number;
  p30Moves: number;
  p50Moves: number;
  p90Moves: number;
  avgTail: number;
  avgStars: number;
  flags: string[];
}

// L12 is a deterministic six-move interlude. Judge the surrounding ramp by phase,
// not by the fixed five-level chapter cadence still used from L21 onward.
function auditOpening(rows: LevelAuditRow[], runs: number): string[] {
  const phases = [[1, 2], [3, 3], [4, 7], [8, 11], [13, 15], [16, 19], [20, 20]];
  let lastCasual = 0;
  let lastFixed = 0;
  return phases.map(([start, end]) => {
    const group = rows.slice(start - 1, end);
    const casual = group.reduce((sum, row) => sum + row.casualWinPct, 0) / group.length;
    const losses = group.reduce((sum, row) => sum + row.variedChoices!.losses, 0);
    const late = group.reduce((sum, row) => sum + row.variedChoices!.lateLosses, 0);
    const rescued = group.reduce((sum, row) => sum + row.variedChoices!.rescued, 0);
    const fixed = 100 * (1 - losses / (runs * group.length));
    if (start > 1) {
      // Only L4–7 should be easier than the preceding phase.
      const inverted = (curr: number, prev: number) => start === 4 ? curr <= prev : curr >= prev;
      if (inverted(casual, lastCasual)) group[0].flags.push('PHASE_CASUAL_INV');
      if (inverted(fixed, lastFixed)) group[0].flags.push('PHASE_FIXED_INV');
    }
    lastCasual = casual;
    lastFixed = fixed;
    const label = start === end ? `L${start}` : `L${start}-${end}`;
    return `${label.padEnd(7)} Cas ${casual.toFixed(1)}% | Fixed ${fixed.toFixed(1)}% | Late ${losses ? Math.round(100 * late / losses) + '%' : '-'} (${late}/${losses}) | Rescued ${rescued}/${losses}`;
  });
}

function main(): void {
  const args = process.argv.slice(2);
  const seedsArg = args.find((a) => a.startsWith('--seeds='));
  const seedsPerLevel = Math.max(5, parseInt(seedsArg?.split('=')[1] ?? '', 10) || 25);
  const levels = args.includes('--first20') ? LEVELS.slice(0, 20) : LEVELS;
  const verbose = args.includes('--verbose');
  const jsonOut = args.includes('--json');

  const rows: LevelAuditRow[] = [];

  // Target bands for WeChat Mini-Game breezy casual pacing (User Choice A2)
  const targetBands: Record<DifficultyTier, [number, number]> = {
    easy: [85, 100],
    medium: [65, 85],
    hard: [40, 60],
    super_hard: [22, 42],
  };

  for (const lvl of levels) {
    const openCount = lvl.layout.flat().filter((v) => v === 0).length;
    const presetCount = lvl.presets?.length ?? 0;
    const F = Math.max(0, openCount - presetCount);
    const K = lvl.waves?.[0]?.skus.length ?? new Set(lvl.quotas.map((q) => q.sku)).size;
    const targetBoxes = packTarget(lvl);
    const adLocks = lvl.layout.flat().filter(v => v === AD_LOCK).length;
    const variedChoices = lvl.id <= 20 ? auditDefaultSeed(lvl, seedsPerLevel) : undefined;
    const hint = playToOutcome(new PuzzleEngine(lvl), 'hint');

    if (lvl.strictScript) {
      const exact = solveSetPieceExact(lvl);
      const tac = runSingleSim(lvl, lvl.seed, 'tactical');
      const cas = runSingleSim(lvl, lvl.seed, 'casual');
      const flags: string[] = [];
      if (!exact.solvable) flags.push('UNSOLVABLE_SETPIECE');
      rows.push({
        id: lvl.id,
        chapter: lvl.chapter ?? Math.ceil(lvl.id / 5),
        difficulty: lvl.difficulty,
        archetype: lvl.archetype ?? 'setpiece',
        isSetPiece: true,
        title: lvl.title,
        F,
        K,
        targetBoxes,
        adLocks,
        parMoves: lvl.parMoves ?? 0,
        casualWinPct: cas.won ? 100 : 0,
        tacticalWinPct: exact.solvable ? 100 : 0,
        defaultCasualWon: cas.won,
        defaultTacticalWon: tac.won,
        defaultHintWon: hint.won,
        defaultBestStars: exact.solvable ? computeLevelStars(lvl, exact.minMoves) : 0,
        variedChoices,
        closeFailPct: 100,
        earlyDeadPct: 0,
        avgMoves: exact.solvable ? exact.minMoves : tac.moves,
        p30Moves: exact.minMoves,
        p50Moves: exact.minMoves,
        p90Moves: exact.minMoves,
        avgTail: 0,
        avgStars: exact.solvable ? computeLevelStars(lvl, exact.minMoves) : 0,
        flags,
      });
      continue;
    }

    let casWins = 0;
    let tacWins = 0;
    let defaultCasualWon = false;
    let defaultTacticalWon = false;
    let defaultBestStars = hint.stars;
    let tacLosses = 0;
    let closeFails = 0;
    let earlyDeads = 0;
    const winMoves: number[] = [];
    const tails: number[] = [];
    let starsSum = 0;

    for (let sIdx = 0; sIdx < seedsPerLevel; sIdx++) {
      const seed = lvl.seed + sIdx * 7919;
      const cas = runSingleSim(lvl, seed, 'casual');
      if (cas.won) casWins++;

      const tac = runSingleSim(lvl, seed, 'tactical');
      if (sIdx === 0) {
        defaultCasualWon = cas.won;
        defaultTacticalWon = tac.won;
        defaultBestStars = Math.max(hint.stars, tac.stars, cas.stars);
      }
      if (tac.won) {
        tacWins++;
        winMoves.push(tac.moves);
        tails.push(tac.deadTimeTail);
        starsSum += tac.stars;
      } else {
        tacLosses++;
        if (tac.progress >= 0.75 || tac.remQuotas <= 2) closeFails++;
        if (tac.earlyDead) earlyDeads++;
      }
    }

    winMoves.sort((a, b) => a - b);
    const casualWinPct = Math.round((casWins / seedsPerLevel) * 100);
    const tacticalWinPct = Math.round((tacWins / seedsPerLevel) * 100);
    const closeFailPct = tacLosses > 0 ? Math.round((closeFails / tacLosses) * 100) : 100;
    const earlyDeadPct = Math.round((earlyDeads / seedsPerLevel) * 100);
    const avgMoves = winMoves.length > 0 ? Number((winMoves.reduce((a, b) => a + b, 0) / winMoves.length).toFixed(1)) : 0;
    const avgTail = tails.length > 0 ? Number((tails.reduce((a, b) => a + b, 0) / tails.length).toFixed(1)) : 0;
    const avgStars = winMoves.length > 0 ? Number((starsSum / winMoves.length).toFixed(2)) : 0;

    const flags: string[] = [];
    const [lo, hi] = targetBands[lvl.difficulty];
    if (adLocks && !defaultTacticalWon) flags.push('NO_AD_DEFAULT_LOSS');
    if (lvl.id > 20 && tacticalWinPct < lo) flags.push('TOO_HARD');
    if (lvl.id > 20 && tacticalWinPct > hi && lvl.difficulty !== 'easy') flags.push('TOO_EASY');
    if (earlyDeadPct > 4) flags.push('EARLY_DEAD');
    if (tacLosses >= 3 && closeFailPct < 40) flags.push('LOW_CLOSE_FAIL');
    if (avgTail > 14) flags.push('TAIL_GRIND');
    if (avgMoves > 54) flags.push('MARATHON');
    if (lvl.difficulty !== 'easy' && avgStars > 2.75 && winMoves.length >= 3) flags.push('LOOSE_PAR');
    if (avgStars > 0 && avgStars < 1.6) flags.push('TIGHT_PAR');

    rows.push({
      id: lvl.id,
      chapter: lvl.chapter ?? Math.ceil(lvl.id / 5),
      difficulty: lvl.difficulty,
      archetype: lvl.archetype ?? 'order',
      isSetPiece: false,
      title: lvl.title,
      F,
      K,
      targetBoxes,
      adLocks,
      parMoves: lvl.parMoves ?? 0,
      casualWinPct,
      tacticalWinPct,
      defaultCasualWon,
      defaultTacticalWon,
      defaultHintWon: hint.won,
      defaultBestStars,
      variedChoices,
      closeFailPct,
      earlyDeadPct,
      avgMoves,
      p30Moves: percentile(winMoves, 0.3),
      p50Moves: percentile(winMoves, 0.5),
      p90Moves: percentile(winMoves, 0.9),
      avgTail,
      avgStars,
      flags,
    });
  }

  const opening = auditOpening(rows, seedsPerLevel);
  // Random-seed percentages guide tuning. The actual release deals must
  // always have a playable hint line and a verified three-star solution.
  const regressions = rows.filter(row => !row.defaultHintWon || row.defaultBestStars < 3);
  if (regressions.length) {
    console.error('Missing hint or three-star route on default deal:', regressions.map(row => row.id));
    process.exitCode = 1;
  }
  // Check per-chapter sawtooth inversions after the first 20 levels.
  let sawtoothInversions = 0;
  for (let ch = 5; ch <= 20; ch++) {
    const grp = rows.filter((r) => r.chapter === ch && !r.isSetPiece);
    const eAvg = grp.filter((r) => r.difficulty === 'easy').reduce((s, r) => s + r.tacticalWinPct, 0) / Math.max(1, grp.filter((r) => r.difficulty === 'easy').length);
    const hRow = grp.find((r) => r.difficulty === 'hard');
    const bRow = grp.find((r) => r.difficulty === 'super_hard');
    if (hRow && hRow.tacticalWinPct > eAvg + 5) {
      hRow.flags.push('SAWTOOTH_INV');
      sawtoothInversions++;
    }
    if (bRow && hRow && bRow.tacticalWinPct > hRow.tacticalWinPct + 12) {
      bRow.flags.push('BOSS_EASIER_THAN_HARD');
      sawtoothInversions++;
    }
  }

  if (jsonOut) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }

  // Tier summary table
  const tiers: DifficultyTier[] = ['easy', 'medium', 'hard', 'super_hard'];
  console.log(`\n=== PATISSERIE PACK ${rows.length}-LEVEL X-RAY AUDIT (${seedsPerLevel} seeds/level, 0 tools) ===\n`);
  console.log('Tier       | Count | CasWin% | TacWin% | CloseFail% | EarlyDead% | AvgMoves | AvgTail | AvgStars');
  console.log('-----------|-------|---------|---------|------------|------------|----------|---------|---------');
  for (const t of tiers) {
    const sub = rows.filter((r) => r.difficulty === t && !r.isSetPiece);
    const avg = (fn: (r: LevelAuditRow) => number) =>
      sub.length ? (sub.reduce((s, r) => s + fn(r), 0) / sub.length).toFixed(1) : '0.0';
    console.log(
      `${t.padEnd(10)} | ${String(sub.length).padStart(5)} | ${avg((r) => r.casualWinPct).padStart(6)}% | ${avg((r) => r.tacticalWinPct).padStart(6)}% | ${avg((r) => r.closeFailPct).padStart(9)}% | ${avg((r) => r.earlyDeadPct).padStart(9)}% | ${avg((r) => r.avgMoves).padStart(8)} | ${avg((r) => r.avgTail).padStart(7)} | ${avg((r) => r.avgStars).padStart(8)}`,
    );
  }

  const setPieces = rows.filter((r) => r.isSetPiece);
  console.log(`\nSet-Piece (Zero-RNG) levels: ${setPieces.length} | Sawtooth inversions: ${sawtoothInversions}`);
  const videoLevels = rows.filter(r => r.adLocks);
  const adLocks = videoLevels.reduce((sum, r) => sum + r.adLocks, 0);
  console.log(`Video seats left locked: ${adLocks} | Default tactical wins without ads or tools: ${videoLevels.filter(r => r.defaultTacticalWon).length}/${videoLevels.length}`);
  console.log(`Default deals, no ads or tools: hint wins ${rows.filter(r => r.defaultHintWon).length}/${rows.length} | verified three-star routes ${rows.filter(r => r.defaultBestStars === 3).length}/${rows.length}`);

  // Flag histogram
  const flagCounts = new Map<string, number>();
  for (const r of rows) {
    for (const f of r.flags) flagCounts.set(f, (flagCounts.get(f) ?? 0) + 1);
  }
  console.log('\nFlag Summary:');
  for (const [f, cnt] of [...flagCounts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${f.padEnd(22)}: ${cnt} levels`);
  }

  console.log('\nOpening phases (L12 interlude excluded). Cas = varied deal seeds. Fixed = default seed, varied casual choices.');
  console.log('Late = share of Fixed losses at >=75% progress. C/T = default seed, unmodified casual/tactical bots.');
  console.log('Rescued = extra wins among Fixed losses after one undo and one stocked column clear. +Tool = resulting win rate.');
  console.log(opening.join('\n'));
  console.log('\nLv  | Tier       | Arch          | F/K | Box | CasW% | TacW% | C/T | Fixed | +Tool | Late | CF% | ED% | Moves(P30/Avg) | Tail | Par | Stars | Flags');
  for (const r of rows.slice(0, 20)) {
    const ct = `${r.defaultCasualWon ? 'W' : 'L'}/${r.defaultTacticalWon ? 'W' : 'L'}`;
    const { winPct, withRescuePct, lateLossPct: late } = r.variedChoices!;
    const fixed = `${String(winPct).padStart(4)}% | ${String(withRescuePct).padStart(4)}% | ${(late === null ? '-' : late + '%').padStart(4)}`;
    console.log(
      `L${String(r.id).padEnd(2)} | ${r.difficulty.padEnd(10)} | ${r.archetype.padEnd(13)} | ${r.F}/${r.K} | ${String(r.targetBoxes).padStart(3)} | ${String(r.casualWinPct).padStart(4)}% | ${String(r.tacticalWinPct).padStart(4)}% | ${ct} | ${fixed} | ${String(r.closeFailPct).padStart(3)} | ${String(r.earlyDeadPct).padStart(3)} | ${String(r.p30Moves).padStart(3)}/${String(r.avgMoves).padStart(5)}      | ${String(r.avgTail).padStart(4)} | ${String(r.parMoves).padStart(3)} | ${r.avgStars.toFixed(2).padStart(5)} | ${r.flags.join(',')}`,
    );
  }

  if (rows.length <= 20) return;
  if (verbose) {
    console.log('\nAll Flagged Levels (Lv.21-100):');
    for (const r of rows.slice(20)) {
      if (r.flags.length === 0) continue;
      console.log(
        `L${String(r.id).padEnd(3)} | ${r.difficulty.padEnd(10)} | ${r.archetype.padEnd(13)} | F${r.F}/K${r.K} | Box:${String(r.targetBoxes).padStart(2)} | Cas:${String(r.casualWinPct).padStart(3)}% | Tac:${String(r.tacticalWinPct).padStart(3)}% | CF:${String(r.closeFailPct).padStart(3)}% | Mv:${String(r.avgMoves).padStart(4)} | Tail:${String(r.avgTail).padStart(4)} | Par:${String(r.parMoves).padStart(2)} | ★${r.avgStars.toFixed(2)} | ${r.flags.join(',')}`,
      );
    }
  } else {
    const worst = rows
      .slice(20)
      .filter((r) => r.flags.length > 0)
      .slice(0, 25);
    console.log(`\nSample Flagged Levels (Lv.21-100, showing ${worst.length} of ${rows.slice(20).filter((r) => r.flags.length > 0).length}):`);
    for (const r of worst) {
      console.log(
        `L${String(r.id).padEnd(3)} | ${r.difficulty.padEnd(10)} | ${r.archetype.padEnd(13)} | F${r.F}/K${r.K} | Box:${String(r.targetBoxes).padStart(2)} | Cas:${String(r.casualWinPct).padStart(3)}% | Tac:${String(r.tacticalWinPct).padStart(3)}% | CF:${String(r.closeFailPct).padStart(3)}% | Mv:${String(r.avgMoves).padStart(4)} | Tail:${String(r.avgTail).padStart(4)} | Par:${String(r.parMoves).padStart(2)} | ★${r.avgStars.toFixed(2)} | ${r.flags.join(',')}`,
      );
    }
  }
}

main();
