import { campaignTarget, claimMilestone, milestones, readCareer } from '../src/core/career';
import { readGuestBook } from '../src/core/regulars';
import { NEW_MENU, SKU_LIST, type SkuId } from '../src/core/skus';
import { TOTAL_LEVELS } from '../src/core/levels';

it('credits previous sales, guests and scores while keeping practice separate and each reward unique', () => {
  const player = {
    career: readCareer(), guestBook: readGuestBook(), totalScore: 12000, pendingToolSets: 0,
    skuServedCounts: Object.fromEntries(SKU_LIST.map((s, i) => [s.id, i < 4 ? 1 : 0])) as Record<SkuId, number>,
  };
  player.guestBook.stamps.fox = 1;
  expect(milestones(player).filter(m => m.ready).map(m => m.id)).toEqual(['dishes', 'guests', 'score']);
  expect(claimMilestone(player, 'tasting')).toBe(false);
  player.career.tasted.push(NEW_MENU[0].id);
  for (const item of milestones(player)) {
    expect(claimMilestone(player, item.id)).toBe(true);
    player.career = readCareer(JSON.parse(JSON.stringify(player.career)));
    expect(claimMilestone(player, item.id)).toBe(false);
  }
  expect(player.pendingToolSets).toBe(4);
});

it('limits each track to its defined milestones, even if many become available together', () => {
  const player = {
    career: readCareer({ tasted: [...NEW_MENU.map(d => d.id), NEW_MENU[0].id, 'rose_martini'] }),
    guestBook: readGuestBook(), totalScore: 0, pendingToolSets: 0,
    skuServedCounts: {} as Record<SkuId, number>,
  };
  expect(player.career.tasted).toHaveLength(NEW_MENU.length);
  for (let i = 0; i < 10; i++) claimMilestone(player, 'tasting');
  expect(player.pendingToolSets).toBe(3);
  expect(milestones(player).find(m => m.id === 'tasting')).toMatchObject({ finished: true, ready: false });
});

it('prioritizes the next open chapter, missing stars, then daily play after perfect completion', () => {
  const all = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);
  const stars = Object.fromEntries(all.map(id => [id, 3]));
  stars[12] = 2;
  expect(campaignTarget(new Set(all.slice(0, -1)), stars)).toEqual({ id: 100, mode: 'new' });
  expect(campaignTarget(new Set(all), stars)).toEqual({ id: 12, mode: 'perfect' });
  stars[12] = 3;
  expect(campaignTarget(new Set(all), stars).mode).toBe('finished');
});
