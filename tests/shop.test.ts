import { describe, expect, it } from 'vitest';
import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, LEVELS } from '../src/core/levels';
import { GUESTS, readGuestBook, REGULARS } from '../src/core/regulars';
import { buyProject, FACILITIES, mastery, readShop, shopIncome, type ShopProgress } from '../src/core/shop';
import { SKU_LIST, type SkuId } from '../src/core/skus';
import { SeasideBusiness } from '../src/seasideBusiness';

const fixture = (n = 0, stars = 3) => {
  const completed = Array.from({ length: n }, (_, i) => i + 1);
  const stats: ShopProgress = {
    completed, levelStars: Object.fromEntries(completed.map(id => [id, stars])),
    guestBook: readGuestBook(), skuServedCounts: Object.fromEntries(SKU_LIST.map(s => [s.id, 0])) as Record<SkuId, number>,
  };
  const shop = readShop(undefined, stats, LEVELS, n > 0);
  const save = { ...stats, shop, dailyLastDate: '' };
  const ids = new Set(completed);
  return { business: new SeasideBusiness(save, ids), ids, save, shop };
};

describe('seaside business', () => {
  it('starts empty and pays exactly once for each step of the first order', () => {
    const { business, shop, ids } = fixture();
    expect(shop.opened).toBe(false);
    expect(shop.built).toEqual({});
    expect(business.purchase()).toContain('通关');
    business.settle(LEVELS[0], 0, 1, '', 'cat');
    ids.add(1);
    business.refresh();
    expect(shop.shells).toBe(100);
    expect(business.panel.suggestion).toContain('遮阳伞');
    business.settle(LEVELS[0], 1, 3, '', 'cat');
    expect(business.panel.income).toBe(30);
    business.settle(LEVELS[0], 3, 3, '', 'cat');
    expect(shop.shells).toBe(130);
    expect(shop.friendship.cat).toBe(1);
  });

  it('does not pay for side orders or a second daily success', () => {
    const { business, save, shop } = fixture();
    const daily = buildRandomChallengeLevel(20261216);
    business.settle(daily, 0, 3, '2026-12-16', 'fox');
    save.dailyLastDate = '2026-12-16';
    business.settle(daily, 0, 3, '2026-12-16', 'fox');
    business.settle(buildTastingLevel('watermelon_pop'), 0, 3, '', 'bunny');
    business.settle(buildVisitLevel({ guest: 'red_panda', number: 1 }), 0, 3, '', 'red_panda');
    expect(shop.shells).toBe(150);
    expect(business.panel.income).toBe(0);
    expect(Object.values(shop.friendship).every(n => !n)).toBe(true);
  });

  it('migrates campaign history once, keeps decorations and gifts, suppresses the opening on existing saves', () => {
    const { save } = fixture(8);
    save.guestBook.stamps.red_panda = 5;
    const old = readShop(undefined, save, LEVELS, true);
    expect(old.opened).toBe(true);
    expect(old.gifts).toEqual(['red_panda']);
    expect(old.shells).toBe(save.completed.reduce((n, i) => n + shopIncome(LEVELS[i - 1], 0, 3).income, 0));
    expect(buyProject(old, FACILITIES[0], 0, 8)).toBe(true);
    const loaded = readShop(JSON.parse(JSON.stringify(old)), save, LEVELS, true);
    expect(loaded).toEqual(old);
    expect(readShop({ shells: -11, built: { roof: 2, umbrella: 99 }, gifts: ['bear'] }, save, LEVELS, true))
      .toMatchObject({ shells: 0, built: {}, gifts: [] });
  });

  it('previews a color without charging, pays on placement, then recolors for free', () => {
    const { business, shop } = fixture(1);
    business.browse('umbrella');
    business.panel.style = 1;
    business.refresh();
    expect(business.frame(0).built.umbrella).toBe(1);
    expect(shop.built.umbrella).toBeUndefined();
    business.home();
    expect(business.frame(0).built.umbrella).toBeUndefined();
    business.browse('umbrella');
    expect(business.purchase()).toBe('');
    expect(shop.shells).toBe(30);
    business.browse('umbrella');
    business.panel.style = 2;
    expect(business.purchase()).toBe('');
    expect(shop.built.umbrella).toBe(2);
    expect(shop.shells).toBe(30);
    expect(buyProject(shop, FACILITIES[1], 0, 2)).toBe(false);
  });

  it('allows all five stages on first-clear rewards alone with no star grind or daily bonuses', () => {
    const { business, shop } = fixture(100, 1);
    const stages = new Set([business.panel.tier]);
    business.browse('stage');
    expect(business.frame(0).built).toMatchObject({ stage: 0, pier: 0, roof: 0, counter: 0 });
    expect(business.purchase()).toContain('海上栈桥');
    expect(shop.built).toEqual({});
    for (const f of FACILITIES) {
      business.browse(f.id);
      expect(business.purchase(), f.name).toBe('');
      stages.add(business.panel.tier);
    }
    expect([...stages]).toEqual([1, 2, 3, 4, 5]);
    expect(shop.shells).toBeGreaterThanOrEqual(0);
  });

  it('opens three slots, rejects unserved foods and swaps duplicates, preserving mastery', () => {
    const { business, shop, save } = fixture(21);
    const foods = ['berry_cake', 'caramel_pudding', 'blue_mojito'] as const;
    business.menu(foods[0]);
    expect(business.equip()).toContain('打包');
    expect(business.chooseSlot(1)).toContain('甜品柜');
    for (const f of ['case', 'shelf'] as const) {
      business.browse(f);
      expect(business.purchase()).toBe('');
    }
    foods.forEach((id, i) => {
      save.skuServedCounts[id] = 60;
      business.chooseSlot(i);
      business.panel.dish = id;
      expect(business.equip()).toBe('');
    });
    expect(shop.dishes).toEqual(foods);
    business.chooseSlot(0);
    business.panel.dish = foods[2];
    business.equip();
    expect(shop.dishes).toEqual([foods[2], foods[1], foods[0]]);
    expect(readShop(shop, save, LEVELS, true).dishes).toEqual(shop.dishes);
    expect([0, 1, 10, 30, 60, 120, 1000].map(n => mastery(n).rank)).toEqual([0, 1, 2, 3, 4, 5, 5]);
  });

  it('rotates regulars and seats fans of the signature dish first', () => {
    const { business, ids, save, shop } = fixture(8);
    for (const id of REGULARS) shop.friendship[id] = 5;
    business.refresh();
    const first = business.frame(0).visitors[0];
    ids.add(9);
    business.refresh();
    expect(business.frame(0).visitors[0]).not.toBe(first);
    const favorite = GUESTS[first].favorite;
    save.skuServedCounts[favorite] = 1;
    business.menu(favorite);
    expect(business.equip()).toBe('');
    business.home();
    expect(business.frame(0).visitors[0]).toBe(first);
  });

  it('places all six keepsakes independently and grows the bamboo across five new levels', () => {
    const { business, ids, save, shop } = fixture(7);
    for (const id of REGULARS) {
      save.guestBook.stamps[id] = 5;
      shop.pendingGift = id;
      business.home();
      expect(business.panel.page).toBe('guest');
      expect(business.placeGift()).toBeTruthy();
      expect(business.placeGift()).toBeUndefined();
      expect(business.panel.bonds[id]).toBe('最好的朋友');
    }
    expect(shop.gifts).toEqual(REGULARS);
    expect(business.frame(0).growth).toBe(0);
    for (let i = 8; i <= 12; i++) ids.add(i);
    business.refresh();
    expect(business.frame(0).growth).toBe(1);
    expect(business.frame(0).visitors).toHaveLength(6);
  });
});
