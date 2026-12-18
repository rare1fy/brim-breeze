import { RoundLife, stamina, spendStamina } from '../src/core/stamina';
import { retryOnLaunch, retryVisit } from '../src/core/retry';
import { REGULARS, STAMPS_PER_GIFT } from '../src/core/regulars';

describe('daily starts and revives', () => {
  const noon = new Date(2026, 11, 31, 12);
  const midnight = new Date(2027, 0, 1);
  it('allows three losses until local midnight, without banking', () => {
    let left = stamina(undefined, noon);
    expect(left.points).toBe(3);
    for (const points of [2, 1, 0]) {
      left = spendStamina(left, noon)!;
      expect(left.points).toBe(points);
    }
    expect(spendStamina(left, new Date(2026, 11, 31, 23, 59, 59))).toBeNull();
    expect(spendStamina(left, midnight)).toEqual({ day: '2027-1-1', points: 2 });
    expect(stamina({ ...left, points: 2 }, midnight).points).toBe(3);
  });
  it('can win repeatedly on the last life, including an ad-funded start', () => {
    let balance = { day: '2026-12-31', points: 0 };
    const life = new RoundLife();
    expect(life.settle(balance, true, noon).points).toBe(0);
    life.enter(balance); // completed ad
    for (let i = 0; i < 10; i++) {
      balance = life.settle(balance, true, noon);
      expect(balance.points).toBe(1);
      expect(life.settle(balance, true, noon).points).toBe(1);
      balance = spendStamina(balance, noon)!;
      expect(balance.points).toBe(0);
      life.enter(balance);
    }
  });
  it('loses the original stake on failure and returns only the successful revive', () => {
    const life = new RoundLife();
    let balance = spendStamina(null, noon)!;
    life.enter(balance);
    balance = life.settle(balance, false, noon);
    expect(balance.points).toBe(2);
    balance = spendStamina(balance, noon)!;
    life.enter(balance);
    expect(life.settle(balance, true, noon).points).toBe(2);
  });
  it('cannot reclaim a closed round or add yesterday’s life to today’s balance', () => {
    const life = new RoundLife();
    const balance = spendStamina(null, noon)!;
    life.enter(balance);
    const reloaded = new RoundLife();
    expect(reloaded.settle(balance, true, noon).points).toBe(2);
    const today = spendStamina(balance, midnight)!;
    expect(life.settle(today, true, midnight)).toEqual(today);
    life.enter(today);
    expect(life.settle(stamina(null, midnight), true, midnight).points).toBe(3);
  });
  it('bounds old or malformed values', () => {
    expect(stamina({ day: '2026-12-31', points: 9 }, noon).points).toBe(3);
    expect(stamina({ day: '2026-12-31', points: -1 }, noon).points).toBe(0);
  });
});

describe('cold launch', () => {
  const day = '2026-12-31';
  const read = (id: number, date = '') => retryOnLaunch({ id, date }, {}, 0, 5, day);
  it('keeps the original order, including replays and visits', () => {
    for (const id of [2, 5, 1001, 1102]) expect(read(id)).toEqual({ id, date: '' });
    expect(retryVisit(1101 + STAMPS_PER_GIFT)).toEqual({ guest: REGULARS[1], number: 1 });
    expect(read(999, day)).toEqual({ id: 999, date: day });
    for (const id of [0, 6, 999, 1000, 1100, 1500]) expect(read(id)).toBeUndefined();
  });
  it('migrates only the identity of an older suspended round', () => {
    const old = { date: '', bonus: 1, moves: 3, commands: [], lost: false, digest: 1 };
    expect(retryOnLaunch(undefined, { 2: old, 4: old }, 1, 5, day)).toEqual({ id: 2, date: '' });
  });
});
