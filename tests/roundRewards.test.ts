import { dailyToolSets, readDailyStamps } from '../src/present/ui/dailyCalendar';
import { PuzzleEngine } from '../src/core/engine';
import { LEVELS, buildTastingLevel, buildRandomChallengeLevel } from '../src/core/levels';
import { takeToolSets } from '../src/core/lobbyRewards';
import { bankScore, OrderLedger, RoundRewards } from '../src/core/roundRewards';
import { SKU_LIST, type SkuId } from '../src/core/skus';

describe('Player rewards', () => {
  it('keeps onboarding, tasting and fixed puzzles ad-free, without spending banked tools on a fixed puzzle', () => {
    for (const level of [...LEVELS.slice(0, 3), ...LEVELS.filter(l => l.strictScript), buildTastingLevel('tomato_pizza')]) {
      const run = new RoundRewards(level);
      expect(run.canRescue).toBe(false);
      expect(run.canRefill('smash')).toBe(false);
      expect(run.undos).toBeNull();
    }
    const save = { pendingToolSets: 1 };
    expect(takeToolSets(LEVELS[11], save)).toBe(LEVELS[11]);
    const daily = buildRandomChallengeLevel(20261213);
    expect(takeToolSets(daily, save)).toBe(daily);
    expect(save.pendingToolSets).toBe(1);
    expect(takeToolSets(LEVELS[12], save).tools.smash).toBe(LEVELS[12].tools.smash + 1);
    expect(save.pendingToolSets).toBe(0);
  });

  it('limits refills by tool and round, with a separate rescue opportunity', () => {
    for (const level of [LEVELS[3], buildRandomChallengeLevel(20261213)]) {
      const run = new RoundRewards(level);
      expect(run.undos).toBe(2);
      expect(run.canRefill('smash')).toBe(true);
      run.refills.add('smash');
      expect(run.canRefill('smash')).toBe(false);
      expect(run.canRefill('reroll')).toBe(true);
      run.refills.add('reroll');
      expect(run.canRefill('clearCol')).toBe(false);
      expect(run.canRescue).toBe(true);
      run.rescued = true;
      expect(run.canRescue).toBe(false);
    }
  });

  it('rewinds combo, points and sales without revoking or duplicating a video reward', () => {
    const game = new PuzzleEngine(LEVELS[1]);
    const ledger = new OrderLedger();
    const counts = Object.fromEntries(SKU_LIST.map(s => [s.id, 0])) as Record<SkuId, number>;
    const starting = game.getState().tools.smash;
    ledger.record(game.placeTray(0, 1, 1)!, 1);
    expect(ledger.points).toBeGreaterThan(0);
    game.grantBonusTool('smash');
    expect(game.undo()).toBe(true);
    ledger.undo();
    expect(game.getState().tools.smash).toBe(starting + 1);
    expect(ledger.points).toBe(0);
    expect(ledger.bestCombo).toBe(1);
    ledger.record(game.placeTray(0, 1, 1)!, 1);
    ledger.settleSales(counts);
    expect(counts.rose_martini).toBe(1);
  });

  it('removes dated legacy demo stamps without dropping a confirmed win or new profile stamps', () => {
    const samples = [1,2,3,4,5,6,7,8,9];
    expect(readDailyStamps(samples, '', true)).toEqual([]);
    expect(readDailyStamps(samples, '2026-12-6', true)).toEqual([6]);
    expect(readDailyStamps([...samples, 12], '2026-12-12', true)).toEqual([12]);
    expect(readDailyStamps(samples, '2026-12-9', false)).toEqual(samples);
    expect(readDailyStamps([3, 7, 11], '2026-12-11', true)).toEqual([3, 7, 11]);
  });

  it('banks monthly supplies once, including in a short month', () => {
    expect(dailyToolSets(6, 7, 31)).toBe(1);
    expect(dailyToolSets(7, 7, 31)).toBe(0);
    expect(dailyToolSets(14, 15, 30)).toBe(2);
    expect(dailyToolSets(27, 28, 28)).toBe(3);
    expect(dailyToolSets(29, 30, 31)).toBe(3);
    expect(dailyToolSets(30, 31, 31)).toBe(0);
  });

  it('credits only campaign improvements and one daily score per date', () => {
    const save = { totalScore: 0, bestScores: {}, dailyLastDate: '' };
    const day = '2026-12-13';
    expect(bankScore(save, 5, 2000, false, day)).toBe(2000);
    expect(bankScore(save, 5, 1800, false, day)).toBe(0);
    expect(bankScore(save, 5, 2150, false, day)).toBe(150);
    expect(bankScore(save, 999, 4000, true, day)).toBe(4000);
    save.dailyLastDate = day;
    expect(bankScore(save, 999, 4400, true, day)).toBe(0);
    expect(bankScore(save, 999, 3900, true, '2026-12-14')).toBe(3900);
    expect(save.totalScore).toBe(10050);
  });
});
