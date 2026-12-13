import { PuzzleEngine } from '../src/core/engine';
import { buildVisitLevel, LEVELS } from '../src/core/levels';
import {
  GUESTS, REGULARS, STAMPS_PER_GIFT, completeVisit, nextVisit, readGuestBook, toggleGift, visitMenu,
} from '../src/core/regulars';
import { SKU_BY_ID } from '../src/core/skus';
import { applyDifficultyTuning, DEFAULT_TUNING } from '../src/core/tuning';
import { buildGuestKeepsake } from '../src/present/models/guestKeepsakes';

describe('Café regulars', () => {
  it('accepts a pre-guest save and rejects invalid stamp counts and unearned displays', () => {
    const blank = readGuestBook();
    expect(Object.values(blank.stamps)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(blank.display).toBeNull();
    expect(toggleGift(blank, 'red_panda')).toBe(blank);
    const dirty = readGuestBook({
      stamps: { ...blank.stamps, puppy: -1, bunny: Infinity, fox: 10, red_panda: 2.7 },
      display: 'bunny',
    });
    expect(dirty).toEqual({ stamps: { ...blank.stamps, fox: STAMPS_PER_GIFT }, display: null });
  });

  it('can complete all thirty orders without tools, serving the pictured dishes', () => {
    const campaign = JSON.stringify(LEVELS);
    const ids = new Set<number>();
    for (const guest of REGULARS) {
      let book = readGuestBook();
      for (let n = 1; n <= STAMPS_PER_GIFT; n++) {
        const visit = nextVisit(book, guest);
        const level = buildVisitLevel(visit);
        expect(visit.number).toBe(n);
        expect(level.id).toBeGreaterThan(1008);
        ids.add(level.id);
        const dishes = visitMenu(visit);
        expect(new Set(dishes).size).toBe(dishes.length);
        expect(dishes[0]).toBe(GUESTS[guest].favorite);
        expect(level.quotas.map(q => q.sku)).toEqual(dishes);
        expect(level.quotas.reduce((total, q) => total + q.need, 0)).toBe([2, 4, 5, 6, 7][n - 1]);
        expect(level.subtitle).toBeTruthy();
        expect(applyDifficultyTuning(level, { ...DEFAULT_TUNING, skuDelta: 2 })).toBe(level);
        const engine = new PuzzleEngine(level);
        for (let i = 0; i < 40 && engine.getState().status === 'playing'; i++) {
          const snap = engine.getState();
          expect(snap.hand.every(t => t.items.every(u => dishes.includes(u.sku) && SKU_BY_ID[u.sku]))).toBe(true);
          const move = engine.pickBestMove()!;
          engine.placeTray(move.trayIndex, move.row, move.col);
        }
        expect(engine.getState().status).toBe('won');
        book = completeVisit(book, visit);
        expect(completeVisit(book, visit)).toBe(book);
        expect(book.stamps[guest]).toBe(n);
        expect(book.display).toBe(n === STAMPS_PER_GIFT ? guest : null);
      }
    }
    expect(ids.size).toBe(REGULARS.length * STAMPS_PER_GIFT);
    expect(JSON.stringify(LEVELS)).toBe(campaign);
  });

  it('preserves gift choice through replays, unequip and reload', () => {
    let book = readGuestBook();
    expect(completeVisit(book, { guest: 'fox', number: 5 })).toBe(book);
    for (const id of ['red_panda', 'fox'] as const) {
      for (let n = 0; n < STAMPS_PER_GIFT; n++) book = completeVisit(book, nextVisit(book, id));
    }
    expect(book.display).toBe('fox');
    book = toggleGift(book, 'red_panda');
    book = completeVisit(book, nextVisit(book, 'fox'));
    expect(readGuestBook(JSON.parse(JSON.stringify(book))).display).toBe('red_panda');
    expect(toggleGift(book, 'red_panda').display).toBeNull();
  });

  it('builds one compact grounded mesh for each regular', () => {
    for (const id of REGULARS) {
      const geo = buildGuestKeepsake(id);
      const { position, normal, color } = geo.attributes;
      expect((geo.index?.count ?? position.count) / 3).toBeLessThan(2000);
      expect([position, normal, color].every(a => a.array.every(Number.isFinite))).toBe(true);
      geo.computeBoundingBox();
      const { min, max } = geo.boundingBox!;
      expect(min.y).toBeCloseTo(0, 4);
      expect(max.y).toBeGreaterThan(.3);
      expect(Math.max(-min.x, max.x, -min.z, max.z) * 1.28).toBeLessThan(.24);
      geo.dispose();
    }
  });
});
