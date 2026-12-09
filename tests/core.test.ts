import { PuzzleEngine } from '../src/core/engine';
import { buildRandomChallengeLevel, getDifficultyForLevel, LEVELS, TOTAL_LEVELS } from '../src/core/levels';
import { applyDifficultyTuning, DEFAULT_TUNING, summarizeLevelMetrics } from '../src/core/tuning';
import type { LevelDef } from '../src/core/types';

/** Plays a level with the lookahead bot, using the level's own tools smartly if the board gets tight. */
function playLevelWithBot(lvl: LevelDef, maxSteps = 260): 'won' | 'lost' | 'playing' {
  const eng = new PuzzleEngine(lvl);
  let steps = 0;
  while (eng.getState().status === 'playing' && steps < maxSteps) {
    const s = eng.getState();
    const empty = eng.countEmptySlots();

    // If critically tight (<= 1 empty slot), use a built-in level tool if available
    if (empty <= 1) {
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
        steps++;
        continue;
      }
    }

    const mv = eng.pickBestMove();
    if (!mv) break;
    eng.placeTray(mv.trayIndex, mv.row, mv.col);
    steps++;
  }
  return eng.getState().status;
}

describe('Patisserie Pack — 100-Level Puzzle Engine & Live Tuning', () => {
  it('Contains exactly 100 levels strictly following 2-Easy, 1-Medium, 1-Hard, 1-Super Hard cadence', () => {
    expect(LEVELS.length).toBe(TOTAL_LEVELS);
    expect(TOTAL_LEVELS).toBe(100);
    const counts = { easy: 0, medium: 0, hard: 0, super_hard: 0 };
    const expectedPattern = ['easy', 'easy', 'medium', 'hard', 'super_hard'] as const;

    for (let i = 0; i < LEVELS.length; i++) {
      const lv = LEVELS[i];
      expect(lv.id).toBe(i + 1);
      expect(lv.difficulty).toBe(expectedPattern[i % 5]);
      expect(getDifficultyForLevel(lv.id)).toBe(lv.difficulty);
      counts[lv.difficulty]++;
      // Ensure substantial play length (Lv.1 tutorial = 4 boxes, all other levels >= 6 boxes)
      const totalNeed = lv.quotas.reduce((s, q) => s + q.need, 0);
      expect(totalNeed).toBeGreaterThanOrEqual(lv.id === 1 ? 4 : 6);
      // Ensure zero trapped isolated starting open cells (every open cell has >= 1 open orthogonal neighbor)
      for (let r = 0; r < lv.rows; r++) {
        for (let c = 0; c < lv.cols; c++) {
          if (lv.layout[r][c] !== 0) continue;
          const hasOpenNeighbor = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(
            ([dr, dc]) => lv.layout[r + dr]?.[c + dc] === 0,
          );
          expect(hasOpenNeighbor, `Lv.${lv.id} cell (${r},${c}) is isolated!`).toBe(true);
        }
      }
    }
    expect(counts).toEqual({ easy: 40, medium: 20, hard: 20, super_hard: 20 });
  });

  it('L1 tutorial: step 1 packs rose martinis, step 2 packs berry cakes, bot finishes level cleanly', () => {
    const eng = new PuzzleEngine(LEVELS[0]);
    const prev = eng.previewPlace(0, 1, 1);
    expect(prev.valid).toBe(true);
    expect(prev.willPack.length).toBe(1);
    expect(prev.willPack[0].sku).toBe('rose_martini');

    const r1 = eng.placeTray(0, 1, 1);
    expect(r1).not.toBeNull();
    expect(r1!.packedPlates[0].sku).toBe('rose_martini');

    const r2 = eng.placeTray(1, 1, 1);
    expect(r2).not.toBeNull();
    expect(r2!.packedPlates[0].sku).toBe('berry_cake');
    expect(r2!.status).toBe('playing'); // Longer than 2 moves — continues for 2 more free packs!

    let steps = 0;
    while (eng.getState().status === 'playing' && steps < 40) {
      const mv = eng.pickBestMove();
      if (!mv) break;
      eng.placeTray(mv.trayIndex, mv.row, mv.col);
      steps++;
    }
    expect(eng.getState().status).toBe('won');
  });

  it('L2: single centered drop triggers simultaneous double-pack Combo 3', () => {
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
    const eng = new PuzzleEngine(LEVELS[4]); // L5 Boss has smash:2, reroll:2, clearCol:1
    const s0 = eng.getState();
    expect(s0.tools).toEqual({ smash: 2, reroll: 2, clearCol: 1 });

    // Smash giftbox at (0,1)
    const rSmash = eng.useToolSmash(0, 1);
    expect(rSmash).not.toBeNull();
    expect(eng.getState().grid[0][1].kind).toBe('empty');
    expect(eng.getState().tools.smash).toBe(1);

    // Reroll hand
    const prevFirstUid = eng.getState().hand[0].items[0].uid;
    const rReroll = eng.useToolReroll();
    expect(rReroll?.dealtNewHand).toBe(true);
    expect(eng.getState().hand[0].items[0].uid).not.toBe(prevFirstUid);

    // Clear column 1 (has multi-layer boxes at (1,1) & (2,1))
    const rCol = eng.useToolClearCol(1);
    expect(rCol).not.toBeNull();
    expect(rCol!.unwrappedBoxes.length).toBeGreaterThanOrEqual(1);
    expect(eng.getState().tools.clearCol).toBe(0);
  });

  it('Difficulty tuning non-destructively overrides target length, SKUs, board size, assist, obstacles & tools', () => {
    const base = LEVELS[9]; // L10 Boss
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

    expect(JSON.stringify(base)).toBe(baseCopy); // Base level never mutated!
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

  it('All 100 levels (Lv.1..Lv.100) are verified solvable with zero dead-on-arrival layouts', () => {
    const failures: string[] = [];
    for (const lvl of LEVELS) {
      const status = playLevelWithBot(lvl, 280);
      if (status !== 'won') {
        failures.push(`Lv.${lvl.id} (${lvl.difficulty}, ${lvl.title}): ${status}`);
      }
    }
    expect(failures, `Unsolvable levels:\n${failures.join('\n')}`).toEqual([]);
  });

  it('Seeded random challenge level (id 999) is deterministic and solvable by bot', () => {
    const lvlA = buildRandomChallengeLevel(20261209);
    const lvlB = buildRandomChallengeLevel(20261209);
    expect(lvlA.id).toBe(999);
    expect(lvlA).toEqual(lvlB);
    expect(playLevelWithBot(lvlA, 260)).toBe('won');
  });
});
