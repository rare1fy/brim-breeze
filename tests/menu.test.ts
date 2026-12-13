import { PuzzleEngine } from '../src/core/engine';
import { buildRandomChallengeLevel, buildTastingLevel, LEVELS, TOTAL_LEVELS } from '../src/core/levels';
import { CLASSIC_MENU, NEW_MENU, SKU_LIST } from '../src/core/skus';
import { applyDifficultyTuning, DEFAULT_TUNING } from '../src/core/tuning';
import { buildSavoryMenu } from '../src/present/models/savoryMenu';
import { buildSweetMenu } from '../src/present/models/sweetMenu';

describe('Island menu', () => {
  it('introduces each new recipe as a visible order with a matching tray and first hand', () => {
    expect(new Set(SKU_LIST.map(item => item.id)).size).toBe(16);
    for (const item of NEW_MENU) {
      const appearances = LEVELS.filter(l => l.quotas.some(q => q.sku === item.id));
      expect(appearances[0].id).toBe(item.debut);
      expect(appearances.length).toBeGreaterThan(10);
      const debut = appearances[0];
      expect(debut.quotas.slice(0, 2).map(q => q.sku)).toContain(item.id);
      expect(debut.presets?.flatMap(p => p.items)).toContain(item.id);
      const hand = new PuzzleEngine(debut).getState().hand;
      expect(hand.flatMap(t => t.items.map(unit => unit.sku))).toContain(item.id);
    }
  });

  it('keeps each swap consistent through every deal and difficulty override', () => {
    for (const level of LEVELS) {
      if (level.id <= 10 || level.strictScript) expect(level.menuSwaps).toBeUndefined();
      const pool = CLASSIC_MENU.map(s => level.menuSwaps?.[s.id] ?? s.id);
      expect(new Set(pool).size).toBe(CLASSIC_MENU.length);
      for (const skuDelta of [0, 2]) {
        const tuned = applyDifficultyTuning(level, { ...DEFAULT_TUNING, skuDelta });
        const goals = tuned.quotas.map(q => q.sku);
        expect(new Set(goals).size).toBe(goals.length);
        const all = [
          ...goals,
          ...(tuned.presets?.flatMap(p => p.items) ?? []),
          ...(tuned.scriptedDeals?.flat(2) ?? []),
          ...(tuned.waves?.flatMap(w => w.skus) ?? []),
        ];
        expect(all.every(id => pool.includes(id))).toBe(true);
        if (tuned.waves?.length) {
          const dealt = tuned.waves.flatMap(w => w.skus);
          expect(goals.every(id => dealt.includes(id))).toBe(true);
        }
      }
    }
  });

  it('offers the entire menu across seeded challenges', () => {
    const orders = Array.from({ length: 180 }, (_, i) => buildRandomChallengeLevel(20261001 + i).quotas);
    expect(new Set(orders.flat().map(q => q.sku))).toEqual(new Set(SKU_LIST.map(item => item.id)));
  });

  it('can complete every tasting without tools in a separate practice slot', () => {
    for (const dish of NEW_MENU) {
      const level = buildTastingLevel(dish.id);
      expect(level.id).toBeGreaterThan(TOTAL_LEVELS);
      expect(level.id).not.toBe(999);
      expect(level.tasting).toBe(dish.id);
      expect(level.quotas[0].sku).toBe(dish.id);
      expect(level.quotas.map(q => q.need)).toEqual([2, 2]);
      const engine = new PuzzleEngine(level);
      for (let step = 0; step < 8 && engine.getState().status === 'playing'; step++) {
        const move = engine.pickBestMove()!;
        engine.placeTray(move.trayIndex, move.row, move.col);
      }
      expect(engine.getState().status).toBe('won');
    }
  });

  it('keeps new food grounded, within the tray slots and below 2,000 triangles per portion', () => {
    const recipes = { ...buildSavoryMenu(), ...buildSweetMenu() };
    for (const { id } of NEW_MENU) {
      const { matte, gloss } = recipes[id];
      let triangles = 0;
      let floor = Infinity;
      let halfWidth = 0;
      let halfDepth = 0;
      for (const geo of [matte, gloss]) {
        if (!geo) continue;
        const { position, normal, color } = geo.attributes;
        for (const attr of [position, normal, color]) {
          expect(attr.count).toBe(position.count);
          expect(attr.array.every(Number.isFinite)).toBe(true);
        }
        triangles += (geo.index?.count ?? position.count) / 3;
        for (let i = 0; i < position.count; i++) {
          floor = Math.min(floor, position.getY(i));
          const x = position.getX(i), z = position.getZ(i);
          for (const yaw of [-0.37, -0.18, 0, 0.18, 0.37]) {
            const c = Math.cos(yaw), s = Math.sin(yaw);
            halfWidth = Math.max(halfWidth, Math.abs(x * c + z * s));
            halfDepth = Math.max(halfDepth, Math.abs(z * c - x * s));
          }
        }
        geo.dispose();
      }
      expect(floor).toBeCloseTo(0, 3);
      expect(halfWidth).toBeLessThan(0.176);
      expect(halfDepth).toBeLessThan(0.216);
      expect(triangles).toBeGreaterThan(0);
      expect(triangles).toBeLessThan(2000);
    }
  });
});
