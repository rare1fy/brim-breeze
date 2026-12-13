import { PuzzleEngine } from '../src/core/engine';
import {
  buildRandomChallengeLevel,
  computeLevelStars,
  getDifficultyForLevel,
  LEVELS,
  TOTAL_LEVELS,
} from '../src/core/levels';
import { applyDifficultyTuning, DEFAULT_TUNING, summarizeLevelMetrics } from '../src/core/tuning';
import type { DifficultyTier, LevelDef } from '../src/core/types';

interface BotRunStats {
  status: 'won' | 'lost' | 'playing';
  moves: number;
  minEmpty: number;
  toolsUsed: number;
  stars: number;
}

/** Plays a level with the lookahead bot, optionally using built-in tools when critically tight. */
function playLevelWithBot(lvl: LevelDef, allowTools = true, maxSteps = 280): BotRunStats {
  const eng = new PuzzleEngine(lvl);
  let steps = 0;
  let minEmpty = eng.countEmptySlots();
  let toolsUsed = 0;

  while (eng.getState().status === 'playing' && steps < maxSteps) {
    const s = eng.getState();
    const empty = eng.countEmptySlots();
    minEmpty = Math.min(minEmpty, empty);

    if (allowTools && empty <= 1) {
      let usedTool = false;
      if (s.tools.clearCol > 0) {
        let bestCol = 0;
        let bestScore = -1;
        for (let c = 0; c < s.cols; c++) {
          let sc = 0;
          for (let r = 0; r < s.rows; r++) {
            const cell = s.grid[r][c];
            if (cell.kind === 'giftbox') sc += 3;
            else if (cell.kind === 'placed') sc += 2;
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestCol = c;
          }
        }
        if (bestScore > 0 && eng.useToolClearCol(bestCol)) usedTool = true;
      }
      if (!usedTool && s.tools.smash > 0) {
        let target: { r: number; c: number } | null = null;
        for (let r = 0; r < s.rows && !target; r++) {
          for (let c = 0; c < s.cols && !target; c++) {
            if (s.grid[r][c].kind === 'giftbox') target = { r, c };
          }
        }
        for (let r = 0; r < s.rows && !target; r++) {
          for (let c = 0; c < s.cols && !target; c++) {
            if (s.grid[r][c].kind === 'placed') target = { r, c };
          }
        }
        if (target && eng.useToolSmash(target.r, target.c)) usedTool = true;
      }
      if (!usedTool && s.tools.reroll > 0) {
        const mvCheck = eng.pickBestMove();
        const willClear =
          mvCheck &&
          (eng.previewPlace(mvCheck.trayIndex, mvCheck.row, mvCheck.col).willPack.length > 0 ||
            eng.previewPlace(mvCheck.trayIndex, mvCheck.row, mvCheck.col).willEmpty.length > 0);
        if (!willClear && eng.useToolReroll()) usedTool = true;
      }
      if (usedTool) {
        toolsUsed++;
        steps++;
        continue;
      }
    }

    const mv = eng.pickBestMove();
    if (!mv) break;
    eng.placeTray(mv.trayIndex, mv.row, mv.col);
    steps++;
  }

  const finalState = eng.getState();
  return {
    status: finalState.status,
    moves: finalState.moves,
    minEmpty,
    toolsUsed,
    stars: finalState.status === 'won' ? computeLevelStars(lvl, finalState.moves) : 0,
  };
}

/** BFS verification that all open starting cells form a single connected component & every gift box is reachable. */
function checkLayoutTopology(lv: LevelDef): string | null {
  const openCells: Array<[number, number]> = [];
  for (let r = 0; r < lv.rows; r++) {
    for (let c = 0; c < lv.cols; c++) {
      if (lv.layout[r][c] === 0) openCells.push([r, c]);
    }
  }
  if (openCells.length < 6) return `Lv.${lv.id} has only ${openCells.length} open cells`;

  const visited = new Set<string>();
  const q: Array<[number, number]> = [openCells[0]];
  visited.add(`${openCells[0][0]},${openCells[0][1]}`);
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  while (q.length > 0) {
    const [r, c] = q.shift()!;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      const key = `${nr},${nc}`;
      if (lv.layout[nr]?.[nc] === 0 && !visited.has(key)) {
        visited.add(key);
        q.push([nr, nc]);
      }
    }
  }
  if (visited.size !== openCells.length) {
    return `Lv.${lv.id} open cells split into multiple disconnected islands (${visited.size}/${openCells.length})`;
  }
  for (let r = 0; r < lv.rows; r++) {
    for (let c = 0; c < lv.cols; c++) {
      const v = lv.layout[r][c];
      if (v <= -2 && v >= -4) {
        const adjOpen = dirs.some(([dr, dc]) => lv.layout[r + dr]?.[c + dc] === 0);
        const adjBox = dirs.some(([dr, dc]) => {
          const nb = lv.layout[r + dr]?.[c + dc];
          return nb !== undefined && nb <= -2 && nb >= -4;
        });
        if (!adjOpen && !adjBox) return `Lv.${lv.id} giftbox (${r},${c}) is unreachable`;
      }
    }
  }
  return null;
}

describe('Patisserie Pack — 100-Level Commercial Puzzle Engine, Pacing & Tuning', () => {
  it('keeps all boards connected and preserves the original chapter cadence after the 20-level pilot', () => {
    expect(LEVELS.length).toBe(TOTAL_LEVELS);
    expect(TOTAL_LEVELS).toBe(100);
    const pilot = [
      'easy', 'easy', 'hard', 'medium', 'easy',
      'easy', 'easy', 'medium', 'medium', 'medium',
      'medium', 'easy', 'medium', 'hard', 'hard',
      'hard', 'hard', 'hard', 'hard', 'super_hard',
    ];
    const expectedPattern = ['easy', 'easy', 'medium', 'hard', 'super_hard'] as const;

    for (let i = 0; i < LEVELS.length; i++) {
      const lv = LEVELS[i];
      expect(lv.id).toBe(i + 1);
      expect(lv.difficulty).toBe(pilot[i] ?? expectedPattern[i % 5]);
      expect(getDifficultyForLevel(lv.id)).toBe(lv.difficulty);
      expect(lv.chapter).toBe(Math.floor(i / 5) + 1);
      const totalNeed = lv.quotas.reduce((s, q) => s + q.need, 0);
      expect(totalNeed).toBeGreaterThanOrEqual(lv.id === 1 ? 4 : 6);
      const topoErr = checkLayoutTopology(lv);
      expect(topoErr).toBeNull();
    }
  });

  it('steps down after the first challenge and builds back up around the six-move puzzle', () => {
    const targets = LEVELS.slice(0, 20).map(l => l.quotas.reduce((sum, q) => sum + q.need, 0));
    expect(targets.slice(0, 7)).toEqual([5, 7, 11, 10, 9, 8, 7]);
    expect(targets[11]).toBe(6);
    const ramp = targets.slice(6, 11).concat(targets.slice(12));
    expect(ramp).toEqual([...ramp].sort((a, b) => a - b));
    expect(ramp[ramp.length - 1]).toBe(15);
    const first = new PuzzleEngine(LEVELS[2]);
    expect(first.countEmptySlots()).toBeLessThan(new PuzzleEngine(LEVELS[3]).countEmptySlots());
    expect(first.placeTray(0, 0, 0)?.unwrappedBoxes).toHaveLength(1);
    expect(first.placeTray(1, 3, 0)?.unwrappedBoxes).toHaveLength(1);
    expect(first.getState().boxesLeft).toBe(0);
    expect(LEVELS[2].waves![1].outputKind[1]).toBeGreaterThan(LEVELS[2].waves![0].outputKind[1]);
    expect(LEVELS[6].layout.flat().every(code => code === 0 || code === -9)).toBe(true);
  });

  it('L1 tutorial: step 1 packs rose martinis, step 2 packs berry cakes, bot finishes cleanly with 3 stars', () => {
    const eng = new PuzzleEngine(LEVELS[0]);
    const prev = eng.previewPlace(0, 1, 1);
    expect(prev.valid).toBe(true);
    expect(prev.willPack.length).toBe(1);
    expect(prev.willPack[0].sku).toBe('rose_martini');

    const r1 = eng.placeTray(0, 1, 1);
    expect(r1!.packedPlates[0].sku).toBe('rose_martini');

    const r2 = eng.placeTray(1, 1, 1);
    expect(r2!.packedPlates[0].sku).toBe('berry_cake');
    expect(r2!.status).toBe('playing');

    let steps = 0;
    while (eng.getState().status === 'playing' && steps < 40) {
      const mv = eng.pickBestMove();
      if (!mv) break;
      eng.placeTray(mv.trayIndex, mv.row, mv.col);
      steps++;
    }
    expect(eng.getState().status).toBe('won');
    expect(computeLevelStars(LEVELS[0], eng.getState().moves)).toBe(3);
  });

  it('L2 & Domino Openers: single centered drop triggers simultaneous double-pack Combo 3', () => {
    const eng = new PuzzleEngine(LEVELS[1]);
    const r1 = eng.placeTray(0, 1, 1);
    expect(r1).not.toBeNull();
    expect(r1!.packedPlates.length).toBe(2);
    expect(r1!.comboLevel).toBe(3);
  });

  it('Undo cleanly restores grid, hand, tools, quotas, and boxes', () => {
    const eng = new PuzzleEngine(LEVELS[2]);
    const before = JSON.stringify(eng.getState());
    const mv = eng.pickBestMove();
    expect(mv).not.toBeNull();
    eng.placeTray(mv!.trayIndex, mv!.row, mv!.col);
    expect(eng.canUndo()).toBe(true);
    expect(eng.undo()).toBe(true);
    expect(JSON.stringify(eng.getState())).toBe(before);
  });

  it('Tools (smash, reroll, clearCol) mutate board cleanly and decrement charges', () => {
    const eng = new PuzzleEngine(LEVELS[4]); // Three single-layer coolers
    expect(eng.getState().tools).toEqual({ smash: 2, reroll: 2, clearCol: 1 });

    const rSmash = eng.useToolSmash(0, 1);
    expect(rSmash).not.toBeNull();
    expect(eng.getState().grid[0][1].kind).toBe('empty');
    expect(eng.getState().tools.smash).toBe(1);

    const prevFirstUid = eng.getState().hand[0].items[0].uid;
    const rReroll = eng.useToolReroll();
    expect(rReroll?.dealtNewHand).toBe(true);
    expect(eng.getState().hand[0].items[0].uid).not.toBe(prevFirstUid);

    const rCol = eng.useToolClearCol(1);
    expect(rCol).not.toBeNull();
    expect(rCol!.unwrappedBoxes.length).toBeGreaterThanOrEqual(1);
    expect(eng.getState().tools.clearCol).toBe(0);
  });

  it('Difficulty tuning non-destructively overrides target length, SKUs, board size, assist, obstacles & tools', () => {
    const base = LEVELS[9];
    const baseCopy = JSON.stringify(base);
    const tuned = applyDifficultyTuning(base, {
      ...DEFAULT_TUNING,
      targetScale: 1.5,
      skuDelta: 2,
      boardMode: '4x4',
      assistPercent: 15,
      mixShift: 20,
      obstacleMode: 'none',
      toolMode: 'generous',
    });

    expect(JSON.stringify(base)).toBe(baseCopy);
    const mBase = summarizeLevelMetrics(base);
    const mTuned = summarizeLevelMetrics(tuned);
    expect(mTuned.totalTargets).toBeGreaterThan(mBase.totalTargets);
    expect(mTuned.skuCount).toBeGreaterThan(mBase.skuCount);
    expect(mTuned.rows).toBe(4);
    expect(mTuned.cols).toBe(4);
    expect(mTuned.boxCount).toBe(0);
    expect(mTuned.clocheCount).toBe(0);
    expect(mTuned.assistPct).toBe(15);
    expect(mTuned.toolTotal).toBe(mBase.toolTotal + 6);
  });

  it('All 100 levels are 100% solvable AND exhibit true sawtooth commercial difficulty escalation', () => {
    const failures: string[] = [];
    const byTier: Record<DifficultyTier, { n: number; moves: number; noToolWins: number; stars: number }> = {
      easy: { n: 0, moves: 0, noToolWins: 0, stars: 0 },
      medium: { n: 0, moves: 0, noToolWins: 0, stars: 0 },
      hard: { n: 0, moves: 0, noToolWins: 0, stars: 0 },
      super_hard: { n: 0, moves: 0, noToolWins: 0, stars: 0 },
    };

    for (const lvl of LEVELS) {
      const res = playLevelWithBot(lvl, true, 300);
      if (res.status !== 'won') {
        failures.push(`Lv.${lvl.id} (${lvl.difficulty}, ${lvl.title}): ${res.status}`);
      } else {
        const b = byTier[lvl.difficulty];
        b.n++;
        b.moves += res.moves;
        b.stars += res.stars;
        if (res.toolsUsed === 0) b.noToolWins++;
      }
    }

    expect(failures, `Unsolvable levels:\n${failures.join('\n')}`).toEqual([]);

    const avgMoves = {
      easy: byTier.easy.moves / byTier.easy.n,
      medium: byTier.medium.moves / byTier.medium.n,
      hard: byTier.hard.moves / byTier.hard.n,
      super_hard: byTier.super_hard.moves / byTier.super_hard.n,
    };
    console.log('[Pacing Telemetry 100 Levels]', {
      avgMoves: Object.fromEntries(Object.entries(avgMoves).map(([k, v]) => [k, Number(v.toFixed(1))])),
      avgStars: Object.fromEntries(Object.entries(byTier).map(([k, v]) => [k, Number((v.stars / v.n).toFixed(2))])),
      noToolWinPct: Object.fromEntries(
        Object.entries(byTier).map(([k, v]) => [k, `${Math.round((v.noToolWins / v.n) * 100)}%`]),
      ),
    });

    // Strict commercial sawtooth curve proof: Easy < Medium < Hard < Super Hard!
    expect(avgMoves.easy).toBeLessThan(avgMoves.medium);
    expect(avgMoves.medium).toBeLessThan(avgMoves.hard);
    expect(avgMoves.hard).toBeLessThan(avgMoves.super_hard);
    // Easy levels should feel breezy & relaxing (>= 95% 0-tool win rate)
    expect(byTier.easy.noToolWins / byTier.easy.n).toBeGreaterThanOrEqual(0.95);
  });

  it('Seeded random challenge level (id 999) is deterministic and solvable by bot', () => {
    const lvlA = buildRandomChallengeLevel(20261209);
    const lvlB = buildRandomChallengeLevel(20261209);
    expect(lvlA.id).toBe(999);
    expect(lvlA).toEqual(lvlB);
    expect(playLevelWithBot(lvlA, true, 260).status).toBe('won');
  });

  it('Golden onboarding L3 (cooler debut) & L6 (cloche debut) guarantee immediate single-variable scripted payoff', () => {
    // L3: Pure cooler debut — Move 1 packs caramel and shatters top cooler immediately!
    const eng3 = new PuzzleEngine(LEVELS[2]);
    const r3 = eng3.placeTray(0, 0, 0);
    expect(r3).not.toBeNull();
    expect(r3!.packedPlates.length).toBe(1);
    expect(r3!.unwrappedBoxes.length).toBeGreaterThanOrEqual(1);

    // L6: Pure cloche debut (zero coolers!) — Move 1 centered double-pop unlocks BOTH top cloches immediately!
    const eng6 = new PuzzleEngine(LEVELS[5]);
    expect(eng6.getState().boxesLeft).toBe(0);
    const r6 = eng6.placeTray(0, 1, 1);
    expect(r6).not.toBeNull();
    expect(r6!.packedPlates.length).toBe(2);
    expect(r6!.unlockedCharges.length).toBe(2);
  });

  it('All 6 Zero-RNG Set-Piece brain-teasers are mathematically balanced and 100% solvable with ZERO tools', () => {
    const setPieces = LEVELS.filter((l) => l.isPuzzleSetPiece);
    expect(setPieces.map((l) => l.id)).toEqual([12, 27, 42, 57, 72, 87]);

    for (const sp of setPieces) {
      expect(sp.strictScript).toBe(true);
      expect(sp.clearBoard).toBe(true);

      // Verify exact multiple-of-6 SKU conservation matching quotas
      const totals = new Map<string, number>();
      for (const p of sp.presets ?? []) {
        for (const sku of p.items) totals.set(sku, (totals.get(sku) ?? 0) + 1);
      }
      for (const deal of sp.scriptedDeals ?? []) {
        for (const tray of deal) {
          for (const sku of tray) totals.set(sku, (totals.get(sku) ?? 0) + 1);
        }
      }
      for (const q of sp.quotas) {
        expect(totals.get(q.sku), `Lv.${sp.id} SKU ${q.sku} count`).toBe(q.need * 6);
      }

      const res = playLevelWithBot(sp, false, 30);
      expect(res.status, `Lv.${sp.id} (${sp.title}) 0-tool solve`).toBe('won');
      expect(res.stars, `Lv.${sp.id} 3-star par`).toBe(3);
    }
  });

  it('Multi-seed 0-tool Monte Carlo gate: monotonic sawtooth win-rate ladder & near-zero early dead-boards', () => {
    const SEEDS = 5;
    const stats: Record<DifficultyTier, { runs: number; wins: number; earlyDeads: number }> = {
      easy: { runs: 0, wins: 0, earlyDeads: 0 },
      medium: { runs: 0, wins: 0, earlyDeads: 0 },
      hard: { runs: 0, wins: 0, earlyDeads: 0 },
      super_hard: { runs: 0, wins: 0, earlyDeads: 0 },
    };

    for (const base of LEVELS) {
      if (base.strictScript) continue;
      for (let s = 0; s < SEEDS; s++) {
        const res = playLevelWithBot({ ...base, seed: base.seed + s * 7919 }, false, 180);
        const st = stats[base.difficulty];
        st.runs++;
        if (res.status === 'won') st.wins++;
        else if (res.moves <= 6) st.earlyDeads++;
      }
    }

    const rate = (t: DifficultyTier) => stats[t].wins / stats[t].runs;
    const totalRuns = Object.values(stats).reduce((a, b) => a + b.runs, 0);
    const totalEarlyDeads = Object.values(stats).reduce((a, b) => a + b.earlyDeads, 0);

    expect(rate('easy')).toBeGreaterThanOrEqual(0.95);
    expect(rate('easy')).toBeGreaterThan(rate('medium'));
    expect(rate('medium')).toBeGreaterThan(rate('hard'));
    expect(rate('hard')).toBeGreaterThan(rate('super_hard'));
    expect(rate('super_hard')).toBeGreaterThanOrEqual(0.18);
    expect(totalEarlyDeads / totalRuns).toBeLessThanOrEqual(0.02);
  });
});
