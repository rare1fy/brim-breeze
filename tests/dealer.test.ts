import { PuzzleEngine } from '../src/core/engine';
import { LEVELS, buildRandomChallengeLevel, computeLevelStars, getStarTargets } from '../src/core/levels';
import type { LevelDef } from '../src/core/types';

function followHints(level: LevelDef): number {
  const engine = new PuzzleEngine(level);
  const state = engine.getState();
  while (state.status === 'playing' && state.moves < 120) {
    const next = engine.pickBestMove()!;
    const result = engine.placeTray(next.trayIndex, next.row, next.col)!;
    if (!result.dealtNewHand || state.dealIndex <= (level.scriptedDeals?.length ?? 0)) continue;
    const wave = level.waves!.filter(w => w.fromPacks <= state.totalPacks).pop()!;
    const dishes = state.hand.flatMap(t => t.items.map(item => item.sku));
    expect(dishes.length).toBeGreaterThanOrEqual(wave.outputNum[0]);
    expect(dishes.length).toBeLessThanOrEqual(wave.outputNum[1]);
    const outstanding = level.quotas.filter(q => state.quotaDone[q.sku] < q.need && wave.skus.includes(q.sku));
    if (outstanding.length) expect(outstanding.some(q => dishes.includes(q.sku))).toBe(true);
  }
  expect(state.status, 'Level ' + level.id + ', seed ' + level.seed).toBe('won');
  return state.moves;
}

it('keeps the hint route playable across all campaign levels without ad seats or tools', () => {
  for (const level of LEVELS) {
    followHints(level);
    const { par2, par3 } = getStarTargets(level);
    expect([par3, par3 + 1, par2, par2 + 1].map(moves => computeLevelStars(level, moves))).toEqual([3, 2, 2, 1]);
  }
}, 20000);

it('rotates through six daily boards with a free three-star route on every deal', () => {
  const deals = new Map<number, LevelDef>();
  for (let offset = 0; offset < 365; offset++) {
    const date = new Date(Date.UTC(2027, 0, 1 + offset));
    const level = buildRandomChallengeLevel(Number(date.toISOString().slice(0, 10).replace(/-/g, '')));
    deals.set(level.seed, level);
  }
  expect(deals.size).toBe(72);
  expect(new Set([...deals.values()].map(l => JSON.stringify(l.layout))).size).toBe(6);
  for (const level of deals.values()) {
    expect(computeLevelStars(level, followHints(level))).toBe(3);
  }
}, 20000);

const tightBoard: LevelDef = {
  ...LEVELS[0], goalMode: 'recipe', seed: 1, rows: 1, cols: 2, layout: [[0, 0]], assistBias: 0,
  presets: [{ row: 0, col: 0, items: Array(5).fill('rose_martini') }],
  scriptedDeals: [[['berry_cake'], ['berry_cake'], ['berry_cake']]],
  waves: [{ ...LEVELS[0].waves![0], outputMax: 1, outputNum: [3, 3] }],
  quotas: [{ sku: 'berry_cake', need: 1 }],
};

it('gives a real way out on the final seat and reproduces the same rescue after undo', () => {
  const engine = new PuzzleEngine(tightBoard);
  const before = JSON.stringify(engine.getState());
  expect(engine.hasSafePlacement()).toBe(false);
  expect(engine.useToolReroll()).not.toBeNull();
  const after = JSON.stringify(engine.getState());
  expect(engine.hasSafePlacement()).toBe(true);
  expect(engine.undo()).toBe(true);
  expect(JSON.stringify(engine.getState())).toBe(before);
  engine.useToolReroll();
  expect(JSON.stringify(engine.getState())).toBe(after);
  const move = engine.pickBestMove()!;
  expect(engine.placeTray(move.trayIndex, move.row, move.col)?.status).toBe('playing');
});

it('charges nothing and preserves RNG and undo history when a seat is isolated', () => {
  const engine = new PuzzleEngine({ ...tightBoard, cols: 3, layout: [[0, -9, 0]] });
  const before = JSON.stringify(engine.getState());
  expect(engine.hasSafePlacement()).toBe(false);
  expect(engine.useToolReroll()).toBeNull();
  expect(JSON.stringify(engine.getState())).toBe(before);
  expect(engine.canUndo()).toBe(false);
});
