import { TOTAL_LEVELS } from './levels';
import { REGULARS, STAMPS_PER_GIFT, type GuestBook } from './regulars';
import { NEW_MENU, SKU_LIST, type SkuId } from './skus';

const TRACKS = {
  dishes: { title: '海岛菜单', description: '主线或每日挑战中打包不同美食', goals: [4, 8, 12, SKU_LIST.length] },
  tasting: { title: '新品试做', description: '在图鉴里练习不同新品', goals: [1, 4, NEW_MENU.length] },
  guests: { title: '常客来信', description: '接待常客，集齐来访星星', goals: [1, 5, 15, REGULARS.length * STAMPS_PER_GIFT] },
  score: { title: '金牌小店', description: '累计海风总分', goals: [10000, 50000, 150000, 300000] },
} as const;

export type Track = keyof typeof TRACKS;
export const TRACK_IDS = Object.keys(TRACKS) as Track[];
export type Career = {
  claimed: Record<Track, number>;
  tasted: SkuId[];
};
export interface CareerProgress {
  career: Career;
  totalScore: number;
  skuServedCounts: Record<SkuId, number>;
  guestBook: GuestBook;
}

export function readCareer(raw?: Partial<Career>): Career {
  const claimed = {} as Career['claimed'];
  for (const key of TRACK_IDS) {
    const n = raw?.claimed?.[key] ?? 0;
    claimed[key] = Number.isInteger(n) ? Math.min(TRACKS[key].goals.length, Math.max(0, n)) : 0;
  }
  const tasted = NEW_MENU.map(d => d.id).filter(id => Array.isArray(raw?.tasted) && raw.tasted.includes(id));
  return { claimed, tasted };
}

export function milestones(player: CareerProgress) {
  const { guestBook, skuServedCounts, totalScore, career } = player;
  const progress = {
    dishes: SKU_LIST.filter(s => skuServedCounts[s.id] > 0).length,
    tasting: career.tasted.length,
    guests: REGULARS.reduce((n, id) => n + guestBook.stamps[id], 0),
    score: totalScore,
  };
  return TRACK_IDS.map(id => {
    const { title, goals, description } = TRACKS[id];
    const tier = career.claimed[id];
    const finished = tier >= goals.length;
    const goal = goals[Math.min(tier, goals.length - 1)];
    const count = progress[id];
    return { id, title, description, count, goal, tier, stages: goals.length, finished, ready: !finished && count >= goal };
  });
}

export function claimMilestone(player: CareerProgress & { pendingToolSets: number }, track: Track): boolean {
  const item = milestones(player).find(m => m.id === track);
  if (!item?.ready) return false;
  player.career.claimed[track]++;
  player.pendingToolSets++;
  return true;
}

export function campaignTarget(completed: ReadonlySet<number>, stars: Record<number, number>) {
  for (let i = 1; i <= TOTAL_LEVELS; i++) if (!completed.has(i)) return { id: i, mode: 'new' } as const;
  for (let i = 1; i <= TOTAL_LEVELS; i++) if ((stars[i] ?? 0) < 3) return { id: i, mode: 'perfect' } as const;
  return { id: TOTAL_LEVELS, mode: 'finished' } as const;
}
