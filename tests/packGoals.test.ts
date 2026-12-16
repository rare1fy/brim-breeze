import { PuzzleEngine } from '../src/core/engine';
import {
  buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, LEVELS,
  packsDone, packTarget, usesPackTotal,
} from '../src/core/levels';
import { RoundSession, type JournalBook } from '../src/core/roundJournal';
import { applyDifficultyTuning, DEFAULT_TUNING } from '../src/core/tuning';
import type { LevelDef } from '../src/core/types';
import type { SkuId } from '../src/core/skus';

// A repeated drink and an off-menu drink can fill this order without any cake.
const board: LevelDef = {
  ...LEVELS[0], presets: [],
  quotas: [{ sku: 'rose_martini', need: 1 }, { sku: 'berry_cake', need: 2 }],
  scriptedDeals: [[Array(6).fill('rose_martini'), Array(6).fill('rose_martini'), Array(6).fill('blue_mojito')]],
};

describe('pack goals', () => {
  it('uses totals for the 94 regular campaign levels, even when tuned', () => {
    expect(LEVELS.filter(usesPackTotal)).toHaveLength(94);
    expect(LEVELS.filter(level => !usesPackTotal(level)).map(l => l.id)).toEqual([12, 27, 42, 57, 72, 87]);
    const tuned = applyDifficultyTuning(LEVELS[0], { ...DEFAULT_TUNING, targetScale: 2 });
    expect(usesPackTotal(tuned)).toBe(true);
    expect(packTarget(tuned)).toBe(10);
  });

  it('keeps custom boards, daily challenges, tastings, visits and puzzles on recipe goals', () => {
    const { goalMode, ...custom } = board;
    for (const level of [
      custom, { ...board, clearBoard: true }, { ...board, strictScript: true },
      buildRandomChallengeLevel(20261216), buildTastingLevel('tomato_pizza'), buildVisitLevel({ guest: 'cat', number: 2 }),
    ]) {
      expect(usesPackTotal(level)).toBe(false);
      const game = new PuzzleEngine({ ...level, quotas: board.quotas, scriptedDeals: board.scriptedDeals, presets: [] });
      for (let i = 0; i < 3; i++) {
        const seat = game.getState().grid.flat().find(c => c.kind === 'empty')!;
        game.placeTray(i, seat.row, seat.col);
      }
      expect(game.getState().totalPacks).toBe(3);
      expect(packsDone(game.getLevel(), game.getState())).toBe(1);
      expect(game.getState().status).not.toBe('won');
    }
  });

  it('counts repeated and off-menu packs after undo and reload, but banks each actual dish', () => {
    const original = new RoundSession(board);
    original.move(['place', 0, 0, 0]);
    expect(original.move(['place', 1, 0, 0])?.packedPlates[0].matchedQuota).toBe(true);
    const book: JournalBook = {};
    original.saveInto(book);
    const round = RoundSession.resume(board, book[1])!;
    expect(packsDone(board, round.engine.getState())).toBe(2);
    expect(round.undo()).toBe(true);
    expect(packsDone(board, round.engine.getState())).toBe(1);
    round.move(['place', 1, 0, 0]);
    const last = round.move(['place', 2, 0, 0])!;
    expect(last.packedPlates[0]).toMatchObject({ sku: 'blue_mojito', matchedQuota: true });
    expect(last.status).toBe('won');
    expect(round.engine.getState().quotaDone).toEqual({ rose_martini: 1, berry_cake: 0 });
    const sales = { rose_martini: 0, berry_cake: 0, blue_mojito: 0 };
    round.ledger.settleSales(sales as Record<SkuId, number>);
    expect(sales).toEqual({ rose_martini: 2, berry_cake: 0, blue_mojito: 1 });
  });

  it('resumes a pre-change order when its moves still produce the same board', () => {
    const { goalMode, ...oldLevel } = board;
    const original = new RoundSession(oldLevel);
    original.move(['place', 0, 0, 0]);
    const book: JournalBook = {};
    original.saveInto(book);
    const resumed = RoundSession.resume(board, book[1])!;
    expect(resumed.engine.getState()).toEqual(original.engine.getState());
    expect(resumed.move(['place', 1, 0, 0])?.packedPlates[0].matchedQuota).toBe(true);
  });

  it('caps a double delivery at the last required box, without suppressing the second pack', () => {
    const level: LevelDef = { ...LEVELS[1], quotas: [{ sku: 'berry_cake', need: 1 }] };
    const game = new PuzzleEngine(level);
    const result = game.placeTray(0, 1, 1)!;
    expect(result.packedPlates.map(p => p.matchedQuota)).toEqual([true, false]);
    expect(game.getState().totalPacks).toBe(2);
    expect(packsDone(level, game.getState())).toBe(1);
    expect(result.status).toBe('won');
  });

  it('still needs every required cooler, even after surplus packs', () => {
    const level: LevelDef = {
      ...board, quotas: [{ sku: 'berry_cake', need: 1 }], clearAllBoxes: true,
      layout: [[0, 0, 0], [0, 0, 0], [0, 0, -2]],
    };
    const game = new PuzzleEngine(level);
    expect(game.placeTray(0, 0, 0)?.status).toBe('playing');
    expect(game.placeTray(1, 0, 0)?.packedPlates[0].matchedQuota).toBe(false);
    expect(game.useToolSmash(2, 2)?.status).toBe('won');
    expect(game.undo()).toBe(true);
    expect(game.placeTray(2, 2, 1)?.status).toBe('won');
  });
});
