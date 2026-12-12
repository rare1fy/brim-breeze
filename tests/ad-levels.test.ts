import { PuzzleEngine } from '../src/core/engine';
import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, LEVELS } from '../src/core/levels';
import { REGULARS, STAMPS_PER_GIFT } from '../src/core/regulars';
import { NEW_MENU } from '../src/core/skus';
import { applyDifficultyTuning, DEFAULT_TUNING, summarizeLevelMetrics } from '../src/core/tuning';
import { AD_LOCK } from '../src/core/types';
import { highestUnlockedLevel } from '../src/present/ui/metaScreens';

const videoLevels = LEVELS.filter(level => level.layout.flat().includes(AD_LOCK));

it('only opens the first unfinished campaign level, even with gaps in an old save', () => {
  expect(highestUnlockedLevel(new Set())).toBe(1);
  expect(highestUnlockedLevel(new Set([2, 3, 8]))).toBe(1);
  expect(highestUnlockedLevel(new Set([1, 3, 8, 999, 2]))).toBe(4);
  expect(highestUnlockedLevel(new Set(LEVELS.map(level => level.id)))).toBe(100);
});

describe('Optional video seats', () => {
  it('keeps the tutorial, exact puzzles and side orders free of video seats', () => {
    expect(videoLevels[0].id).toBe(8);
    expect(videoLevels.every(level => level.difficulty !== 'easy' && !level.strictScript)).toBe(true);
    const sideOrders = [
      buildRandomChallengeLevel(20261213),
      ...NEW_MENU.map(dish => buildTastingLevel(dish.id)),
      ...REGULARS.flatMap(guest => Array.from({ length: STAMPS_PER_GIFT }, (_, i) =>
        buildVisitLevel({ guest, number: i + 1 }))),
    ];
    for (const level of sideOrders) expect(level.layout.flat()).not.toContain(AD_LOCK);
  });

  it('can win every default deal without watching a video or using any tools', () => {
    for (const level of videoLevels) {
      const engine = new PuzzleEngine(level);
      const { adLockCount, boxCount } = summarizeLevelMetrics(level);
      expect(engine.countEmptySlots()).toBeGreaterThanOrEqual(5);
      expect(engine.getState().boxesLeft).toBe(boxCount);
      expect(adLockCount).toBe(level.id >= 65 && level.difficulty === 'super_hard' ? 2 : 1);
      for (let step = 0; step < 120 && engine.getState().status === 'playing'; step++) {
        const move = engine.pickBestMove();
        if (!move) break;
        engine.placeTray(move.trayIndex, move.row, move.col);
      }
      const state = engine.getState();
      expect(state.status, 'Level ' + level.id).toBe('won');
      expect(state.grid.flat().filter(c => c.kind === 'adlock')).toHaveLength(adLockCount);
    }
  });

  it('opens video seats in light and obstacle-free configurations only', () => {
    for (const level of videoLevels) {
      for (const obstacleMode of ['light', 'none', 'normal', 'heavy'] as const) {
        const tuned = applyDifficultyTuning(level, { ...DEFAULT_TUNING, obstacleMode });
        level.layout.forEach((row, r) => row.forEach((code, c) => {
          if (code === AD_LOCK) {
            expect(tuned.layout[r][c]).toBe(obstacleMode === 'light' || obstacleMode === 'none' ? 0 : AD_LOCK);
          }
        }));
      }
    }
  });
});
