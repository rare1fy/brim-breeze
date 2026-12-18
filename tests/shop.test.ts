// Uses Vitest globals (enabled in vite.config.ts) so symlinked node_modules shares one runner instance.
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
    expect(business.panel.winsBefore).toBe(0);
    expect(business.panel.suggestion).toContain('遮阳伞');
    business.settle(LEVELS[0], 1, 3, '', 'cat');
    expect(business.panel.winsBefore).toBe(1);
    expect(business.panel.income).toBe(30);
    business.settle(LEVELS[0], 3, 3, '', 'cat');
    expect(shop.shells).toBe(130);
    expect(shop.friendship.cat).toBe(1);
  });

  it('keeps deferred handovers separate from the keepsake on display', () => {
    const { business, save, shop } = fixture(5);
    save.guestBook.stamps.cat = save.guestBook.stamps.fox = 5;
    shop.pendingGift = 'fox';
    business.home();
    business.home(false);
    expect(business.panel).toMatchObject({ page: 'lobby', hasGift: true });
    expect(save.guestBook.display).toBeNull();
    business.home();
    expect(business.placeGift()).toBeTruthy();
    expect(save.guestBook.display).toBe('fox');
    expect(shop.pendingGift).toBe('cat');
    expect(business.panel.page).toBe('lobby');
    business.home();
    expect(business.placeGift()).toBeTruthy();
    expect(shop.gifts).toEqual(['fox', 'cat']);
    expect(business.panel.hasGift).toBe(false);
  });

  it('takes a fresh first win through a preview, one paid reveal and the next recommendation', () => {
    const { business, shop, ids } = fixture();
    const { panel } = business;
    expect(panel.canBuild).toBe(false);
    business.settle(LEVELS[0], 0, 1, '', 'cat');
    ids.add(1);
    business.refresh();
    expect(panel).toMatchObject({ goal: { id: 'umbrella' }, canBuild: true, shells: 100 });
    business.browse();
    panel.style = 2;
    business.refresh();
    expect(business.frame(0)).toMatchObject({ focus: 'build', built: { umbrella: 2 } });
    expect(shop.shells).toBe(100);
    expect(shop.built).toEqual({});

    expect(business.purchase()).toBe('');
    expect(shop.built).toEqual({ umbrella: 2 });
    expect(panel).toMatchObject({
      page: 'lobby', shells: 0, goal: { id: 'sign' }, canBuild: false,
      reveal: { project: { id: 'umbrella' }, elapsed: 0, upgraded: false },
    });
    expect(business.frame(2.7).party).toBe(true);
    expect(business.frame(0.2).party).toBe(false);
    expect(panel.reveal).toBeUndefined();

    business.browse('umbrella');
    expect(panel.style).toBe(2);
    expect(business.purchase()).toBe('已换上');
    panel.style = 0;
    expect(business.purchase()).toBe('');
    expect(shop).toMatchObject({ shells: 0, built: { umbrella: 0 } });
    expect(panel.reveal).toBeUndefined();
    expect(business.frame(0).party).toBe(false);

    business.settle(LEVELS[1], 0, 1, '', 'cat');
    ids.add(2);
    business.refresh();
    expect(panel.canBuild).toBe(true);
    business.browse();
    expect(panel.selection).toBe('sign');
  });

  it('keeps an unaffordable project in preview without charging or revealing it', () => {
    const { business, shop } = fixture(1);
    shop.shells = 50;
    business.browse();
    expect(business.panel).toMatchObject({ selection: 'umbrella', canBuild: false, shells: 50 });
    expect(business.purchase()).toContain('50 贝壳');
    expect(shop.shells).toBe(50);
    expect(business.panel.reveal).toBeUndefined();
    expect(business.frame(0)).toMatchObject({ focus: 'build', built: { umbrella: 0 } });
    business.home();
    expect(business.frame(0).built.umbrella).toBeUndefined();
  });

  it('keeps the tier upgrade party running after the project reveal ends', () => {
    const { business } = fixture(20);
    business.browse('counter');
    expect(business.frame(0).tier).toBe(2);
    expect(business.panel.tier).toBe(1);
    expect(business.purchase()).toBe('');
    expect(business.panel).toMatchObject({ tier: 2, reveal: { upgraded: true } });
    expect(business.frame(3).party).toBe(true);
    expect(business.panel.reveal).toBeUndefined();
    expect(business.frame(3).party).toBe(false);
  });

  it('unlocks the first signature after the first win and keeps locked slots from changing it', () => {
    const { business, save, shop, ids } = fixture();
    business.menu('berry_cake', 'book');
    expect(business.chooseSlot(0)).toContain('第一关');
    expect(business.equip()).toContain('第一关');
    business.settle(LEVELS[0], 0, 1, '', 'cat');
    save.skuServedCounts.berry_cake = 1;
    ids.add(1);
    business.refresh();
    business.menu('berry_cake', 'book');
    expect(business.panel).toMatchObject({ slot: 0, picking: true, menuOrigin: 'book' });
    expect(business.equip()).toBe('');
    expect(business.chooseSlot(1)).toContain('甜品柜');
    expect(business.chooseSlot(2)).toContain('饮品架');
    expect(business.panel).toMatchObject({ slot: 0, picking: false, dish: 'berry_cake' });
    expect(business.equip()).toBe('已换上');
    expect(shop.dishes).toEqual(['berry_cake', null, null]);
    expect(business.frame(0).dishes).toEqual(['berry_cake']);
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
