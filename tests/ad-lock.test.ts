import { PuzzleEngine } from '../src/core/engine';
import { LEVELS } from '../src/core/levels';
import { AD_LOCK, type LevelDef } from '../src/core/types';

function board(overrides: Partial<LevelDef> = {}) {
  return new PuzzleEngine({
    ...LEVELS[0],
    layout: [
      [AD_LOCK, AD_LOCK, 1],
      [0, 0, 0],
      [-2, 0, 0],
    ],
    presets: [{ row: 1, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] }],
    scriptedDeals: [[['rose_martini', 'rose_martini'], ['berry_cake'], ['blue_mojito']]],
    quotas: [{ sku: 'rose_martini', need: 2 }],
    clearAllBoxes: true,
    clearBoard: true,
    ...overrides,
  });
}

describe('ad-locked cells', () => {
  it('rejects placement, the hammer and a column with only an ad lock, without spending anything', () => {
    const game = board();
    const before = structuredClone(game.getState());
    expect(AD_LOCK).toBe(-5);
    expect(before.grid[0][1].kind).toBe('adlock');
    expect(game.previewPlace(0, 0, 1).valid).toBe(false);
    expect(game.placeTray(0, 0, 1)).toBeNull();
    expect(game.useToolSmash(0, 1)).toBeNull();
    expect(game.useToolClearCol(1)).toBeNull();
    expect(game.getState()).toEqual(before);
    expect(game.canUndo()).toBe(false);
  });

  it('clears other targets in the same column and leaves the ad lock intact', () => {
    const game = board();
    const move = game.useToolClearCol(0);
    expect(move?.emptiedPlates).toEqual([{ row: 1, col: 0 }]);
    expect(move?.unwrappedBoxes).toMatchObject([{ row: 2, col: 0, opened: true }]);
    expect(game.getState().grid.map(row => row[0].kind)).toEqual(['adlock', 'empty', 'empty']);
  });

  it('allows victory with both locks still present after an adjacent pack opens a cooler and cloche', () => {
    const game = board({ quotas: [{ sku: 'rose_martini', need: 1 }] });
    expect(game.getState().boxesLeft).toBe(1);
    const move = game.placeTray(0, 1, 1);
    expect(move?.packedPlates).toMatchObject([{ row: 1, col: 0 }]);
    expect(move?.unwrappedBoxes).toMatchObject([{ row: 2, col: 0, opened: true }]);
    expect(move?.unlockedCharges).toEqual([{ row: 0, col: 2, needPacks: 1 }]);
    expect(game.getState().boxesLeft).toBe(0);
    expect(move?.status).toBe('won');
    expect(game.unlockAdCell(0, 0)).toBe(false);
    expect(game.getState().grid[0].map(cell => cell.kind)).toEqual(['adlock', 'adlock', 'empty']);
  });

  it('opens only the selected cell once without consuming a move, hand, tool or undo step', () => {
    const game = board();
    const expected = structuredClone(game.getState());
    const empty = game.countEmptySlots();
    for (const [row, col] of [[-1, 0], [0, 3], [1, 0], [1, 1], [2, 0], [0, 2]]) {
      expect(game.unlockAdCell(row, col)).toBe(false);
    }
    expect(game.unlockAdCell(0, 1)).toBe(true);
    expect(game.unlockAdCell(0, 1)).toBe(false);
    expected.grid[0][1].kind = 'empty';
    expect(game.getState()).toEqual(expected);
    expect(game.countEmptySlots()).toBe(empty + 1);
    expect(game.canUndo()).toBe(false);
    expect(game.previewPlace(0, 0, 1).valid).toBe(true);
    expect(game.placeTray(0, 0, 1)).not.toBeNull();
  });

  it('keeps the reward through undo across earlier moves and restores the lock on restart', () => {
    const game = board();
    const initial = structuredClone(game.getState());
    game.placeTray(0, 1, 1);
    game.placeTray(1, 2, 2);
    expect(game.unlockAdCell(0, 0)).toBe(true);
    game.placeTray(2, 0, 0);
    for (const moves of [2, 1, 0]) {
      expect(game.undo()).toBe(true);
      expect(game.getState().moves).toBe(moves);
      expect(game.getState().grid[0][0].kind).toBe('empty');
      expect(game.getState().grid[0][1].kind).toBe('adlock');
    }
    expect(game.undo()).toBe(false);
    game.restart();
    expect(game.getState()).toEqual(initial);
  });

  it('does not treat a locked slot as playable on a full board or accept a late reward after loss', () => {
    const game = board({ rows: 1, cols: 2, layout: [[AD_LOCK, 0]], presets: [] });
    expect(game.placeTray(0, 0, 1)).toMatchObject({ status: 'lost', lossReason: 'full' });
    expect(game.unlockAdCell(0, 0)).toBe(false);
    expect(game.getState().grid[0][0].kind).toBe('adlock');
  });
});
