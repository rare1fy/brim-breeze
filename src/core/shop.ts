import type { GuestAnimalId } from '../assets/animalModelsData';
import { getMessages } from '../i18n/index';
import { REGULARS, STAMPS_PER_GIFT, type GuestBook } from './regulars';
import { SKU_LIST, type SkuId } from './skus';
import type { LevelDef } from './types';

export const SHOP_NAMES = ['海风小摊', '海滩吧台', '椰林咖啡屋', '日落露台', '海风餐厅'];
const colors = ['薄荷绿', '草莓红', '奶油黄'];
const wood = ['蜂蜜原木', '胡桃木', '白沙漂流木'];
const bulbs = ['暖黄', '蜜桃', '薄荷'];
export type Facility = 'umbrella' | 'sign' | 'stool' | 'counter' | 'planter' | 'lights' | 'vinyl'
  | 'case' | 'shelf' | 'seats' | 'roof' | 'garden' | 'pier' | 'lantern' | 'stage';
export interface Project {
  id: Facility;
  name: string;
  price: number;
  level: number;
  styles: string[];
  note: string;
}
export const FACILITIES: Project[] = [
  { id: 'umbrella', name: '遮阳伞', price: 100, level: 1, styles: colors, note: '为第一位客人撑把伞' },
  { id: 'sign', name: '菜单牌', price: 100, level: 2, styles: colors, note: '把最爱的味道写在门口' },
  { id: 'stool', name: '高脚凳', price: 150, level: 3, styles: wood, note: '给常客留个位置' },
  { id: 'counter', name: '木吧台', price: 150, level: 4, styles: wood, note: '让吧台换上新颜色' },
  { id: 'planter', name: '小花盆', price: 200, level: 6, styles: colors, note: '让鲜花陪你开店' },
  { id: 'lights', name: '海风灯串', price: 300, level: 7, styles: bulbs, note: '傍晚点亮一串小灯' },
  { id: 'vinyl', name: '唱片机', price: 400, level: 8, styles: colors, note: '轻触唱片机选曲' },
  { id: 'case', name: '甜品柜', price: 500, level: 12, styles: colors, note: '增加第二个招牌展示位' },
  { id: 'shelf', name: '饮品架', price: 650, level: 20, styles: wood, note: '增加第三个招牌展示位' },
  { id: 'seats', name: '露天餐桌', price: 900, level: 28, styles: colors, note: '让朋友一起看海' },
  { id: 'roof', name: '椰林小屋', price: 1200, level: 40, styles: colors, note: '在椰叶下喝下午茶' },
  { id: 'garden', name: '海边花园', price: 1500, level: 50, styles: colors, note: '把海风留在花园里' },
  { id: 'pier', name: '海上栈桥', price: 1700, level: 60, styles: wood, note: '沿着海面铺开露台' },
  { id: 'lantern', name: '日落提灯', price: 1800, level: 70, styles: bulbs, note: '给归来的小船照亮路' },
  { id: 'stage', name: '音乐舞台', price: 2200, level: 80, styles: colors, note: '来听海边音乐会' },
];

const requires: Partial<Record<Facility, Facility>> = {
  shelf: 'case', roof: 'counter', pier: 'roof', lantern: 'pier', stage: 'pier',
};

export function prerequisite(id: Facility, built: ShopSave['built']) {
  const other = requires[id];
  return other && built[other] == null ? FACILITIES.find(f => f.id === other) : undefined;
}

export function mastery(count: number) {
  const thresholds = [1, 10, 30, 60, 120];
  const rank = thresholds.filter(n => count >= n).length;
  return {
    rank, goal: thresholds[Math.min(rank, 4)],
    title: ['待制作', '初次制作', '熟练制作', '人气美食', '招牌美食', '海岛名物'][rank],
    reward: ['点亮图鉴', '精美展示盘', '人气印章', '金色招牌', '海岛名物', '已达最高等级'][rank],
  };
}

export interface ShopSave {
  shells: number;
  built: Partial<Record<Facility, number>>;
  dishes: (SkuId | null)[];
  gifts: GuestAnimalId[];
  opened: boolean;
  giftDay: number;
  /** Each animal may earn at most one friendship point per new main order. */
  friendship: Partial<Record<GuestAnimalId, number>>;
  pendingGift?: GuestAnimalId;
  celebration: number;
}

export interface ShopPanel extends Pick<ShopSave, 'shells' | 'built' | 'dishes' | 'gifts'> {
  page: 'lobby' | 'build' | 'menu' | 'guest' | 'intro';
  tier: number;
  selection: Facility;
  style: number;
  slot: number;
  dish: SkuId;
  guest: GuestAnimalId;
  intro: number;
  picking: boolean;
  catalog: boolean;
  party: boolean;
  income: number;
  incomeNote: string;
  winsBefore: number;
  suggestion: string;
  goal?: Project;
  canBuild: boolean;
  hasGift: boolean;
  rewardsOpen: boolean;
  reveal?: { project: Project; elapsed: number; upgraded: boolean };
  menuOrigin?: 'book' | 'build' | 'catalog';
  bonds: Record<GuestAnimalId, string>;
}

export interface ShopView {
  tier: number;
  built: ShopSave['built'];
  dishes: SkuId[];
  gifts: GuestAnimalId[];
  visitors: GuestAnimalId[];
  focus: ShopPanel['page'];
  selected: Facility;
  dish: SkuId;
  guest: GuestAnimalId;
  intro: number;
  growth: number;
  rank: number;
  party: boolean;
}

export function shopIncome(level: LevelDef, previous: number, stars: number) {
  const sh = getMessages().shop;
  const base = previous ? 0 : level.difficulty === 'super_hard' ? 200 : level.difficulty === 'hard' ? 150 : 100;
  const bonus = previous < 3 && stars >= 3 ? 30 : 0;
  return {
    income: base + bonus,
    incomeNote: [base && sh.incomeFirstClear(base), bonus && sh.incomeThreeStar].filter(Boolean).join(' · '),
  };
}

export interface ShopProgress {
  completed: number[];
  levelStars: Record<number, number>;
  guestBook: GuestBook;
  skuServedCounts: Record<SkuId, number>;
}

function validInt(n: unknown, fallback = 0): number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}

export function readShop(raw: Partial<ShopSave> | undefined, player: ShopProgress, levels: readonly LevelDef[], existing: boolean): ShopSave {
  const stamps = player.guestBook.stamps;
  const gifts = REGULARS.filter(id => stamps[id] === STAMPS_PER_GIFT && (!Array.isArray(raw?.gifts) || raw.gifts.includes(id)));
  const built: ShopSave['built'] = {};
  const friendship: ShopSave['friendship'] = {};
  for (const f of FACILITIES) {
    const i = validInt(raw?.built?.[f.id], -1);
    if (i >= 0 && i < f.styles.length && f.level <= player.completed.length && !prerequisite(f.id, built)) built[f.id] = i;
  }
  for (const id of REGULARS) friendship[id] = Math.min(5, validInt(raw?.friendship?.[id]));
  const dishes: ShopSave['dishes'] = [null, null, null];
  for (let i = 0; i < dishes.length; i++) {
    const id = raw?.dishes?.[i];
    if (id && SKU_LIST.some(s => s.id === id) && player.skuServedCounts[id] > 0 && !dishes.includes(id) && slotOpen(i, built, player.completed.length)) dishes[i] = id;
  }
  // Migration is based on unique campaign wins, never repeatable sales or the cached total score.
  const grant = player.completed.reduce((n, id) => n + shopIncome(levels[id - 1], 0, player.levelStars[id]).income, 0);
  const pending = raw?.pendingGift;
  return {
    shells: validInt(raw?.shells, raw ? 0 : grant), built, dishes, friendship, gifts,
    opened: raw?.opened === true || (!raw && existing) || player.completed.length > 0,
    giftDay: validInt(raw?.giftDay), celebration: validInt(raw?.celebration),
    pendingGift: pending && REGULARS.some(id => id === pending) && stamps[pending] === STAMPS_PER_GIFT && !gifts.includes(pending) ? pending : undefined,
  };
}

export function slotOpen(slot: number, built: ShopSave['built'], count: number): boolean {
  return slot === 0 ? count > 0 : slot === 1 ? built.case !== undefined : slot === 2 && built.shelf !== undefined;
}

export function equipDish(shop: ShopSave, slot: number, id: SkuId, count: number, sales: Record<SkuId, number>) {
  if (!slotOpen(slot, shop.built, count) || !(sales[id] > 0)) return false;
  const other = shop.dishes.indexOf(id);
  if (other >= 0) shop.dishes[other] = shop.dishes[slot];
  shop.dishes[slot] = id;
  return true;
}

export function buyProject(shop: ShopSave, f: Project, style: number, count: number) {
  if (count < f.level || !Number.isInteger(style) || !f.styles[style] || prerequisite(f.id, shop.built)) return false;
  const price = shop.built[f.id] === undefined ? f.price : 0;
  if (shop.shells < price) return false;
  shop.shells -= price;
  shop.built[f.id] = style;
  return true;
}
