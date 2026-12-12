import { buildTastingLevel, buildVisitLevel, LEVELS, TOTAL_LEVELS } from '../src/core/levels';
import { nextVisit, readGuestBook } from '../src/core/regulars';
import { NEW_MENU } from '../src/core/skus';
import { starChest, takeToolSets } from '../src/core/lobbyRewards';

describe('Lobby star chest', () => {
  it('uses the same progress for the meter, caption and claim button', () => {
    expect(starChest(0, 0)).toMatchObject({ count: 0, remaining: 15, fraction: 0, ready: false });
    expect(starChest(14, 0)).toMatchObject({ count: 14, remaining: 1, fraction: 14 / 15, ready: false });
    expect(starChest(15, 0)).toMatchObject({ count: 15, remaining: 0, fraction: 1, ready: true });
    expect(starChest(15, 1)).toMatchObject({ count: 0, remaining: 15, fraction: 0, ready: false });
  });

  it('lets players collect banked rewards one at a time', () => {
    expect(starChest(31, 0)).toMatchObject({ count: 15, ready: true });
    expect(starChest(31, 1)).toMatchObject({ count: 15, ready: true });
    expect(starChest(31, 2)).toMatchObject({ count: 1, remaining: 14, ready: false });
  });

  it('keeps the final bar full without offering another reward', () => {
    const cap = TOTAL_LEVELS * 3;
    const tiers = Math.ceil(cap / 15);
    expect(starChest(cap - 1, tiers - 1)).toMatchObject({ remaining: 1, ready: false });
    expect(starChest(cap, tiers - 1)).toMatchObject({ ready: true, last: true, finished: false });
    expect(starChest(cap, tiers)).toMatchObject({ ready: false, finished: true, remaining: 0, fraction: 1 });
  });
});

describe('Banked lobby supplies', () => {
  it('carries rewards past specials and spends them once without changing the level on retry', () => {
    const save = { pendingToolSets: 2 };
    const tasting = buildTastingLevel(NEW_MENU[0].id);
    const visit = buildVisitLevel(nextVisit(readGuestBook(), 'red_panda'));
    expect(takeToolSets(tasting, save)).toBe(tasting);
    expect(takeToolSets(visit, save)).toBe(visit);
    expect(save.pendingToolSets).toBe(2);
    const template = LEVELS[5];
    const original = { ...template.tools };
    const round = takeToolSets(template, save);
    expect(round.tools).toEqual({
      smash: original.smash + 2, clearCol: original.clearCol + 2, reroll: original.reroll + 2,
    });
    expect(save.pendingToolSets).toBe(0);
    expect(takeToolSets(template, save).tools).toEqual(original);
  });
});
