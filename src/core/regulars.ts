import type { GuestAnimalId } from '../assets/animalModelsData';
import type { SkuId } from './skus';

export const STAMPS_PER_GIFT = 5;
export const REGULARS = ['red_panda', 'fox', 'cat', 'puppy', 'bunny', 'bear'] as const;
export interface Visit { guest: GuestAnimalId; number: number }
export interface GuestBook {
  stamps: Record<GuestAnimalId, number>;
  display: GuestAnimalId | null;
}
interface Profile {
  name: string;
  gift: string;
  favorite: SkuId;
  sides: [SkuId, SkuId, SkuId, SkuId];
  lines: [string, string, string, string, string];
  thanks: string;
}

export const GUESTS: Record<GuestAnimalId, Profile> = {
  red_panda: {
    name: '阿栗', gift: '小竹盆栽', favorite: 'nori_onigiri',
    sides: ['shrimp_sushi', 'matcha_mousse', 'watermelon_pop', 'honey_pancakes'],
    lines: [
      '饭团要带走，我在山上种了几棵竹子。',
      '又来啦！今天冒出了第一片小叶子。',
      '竹林里好凉快，带上冰棒去野餐吧！',
      '想挖一棵送你，挑了半天才挑好。',
      '小竹子搬来啦！窗边有空位吗？',
    ],
    thanks: '听，竹叶也在跟你打招呼。',
  },
  fox: {
    name: '小满', gift: '金色小皇冠', favorite: 'tomato_pizza',
    sides: ['rose_martini', 'cheese_burger', 'caramel_pudding', 'violet_fizz'],
    lines: [
      '今天我请客！舞台就在沙滩上。',
      '风把台词吹走了，好在我都记得。',
      '彩排结束，分一块披萨给鼓手吧。',
      '明晚开演，第一排给你留个座。',
      '谢幕时，掌声最响的那位是你吧？',
    ],
    thanks: '今天，皇冠归大厨！',
  },
  cat: {
    name: '阿橘', gift: '小鱼摆件', favorite: 'shrimp_sushi',
    sides: ['blue_mojito', 'caramel_pudding', 'nori_onigiri', 'berry_cake'],
    lines: [
      '靠海的位置空着吗？我在等一条鱼。',
      '昨天那条小鱼，尾巴像个小扇子。',
      '我一举起画笔，它就钻到船底下。',
      '总算画好了，照着它做个小玩具吧。',
      '猜猜看，今天谁跟我一起来了？',
    ],
    thanks: '这条小鱼就留在这里陪你啦。',
  },
  puppy: {
    name: '椰子', gift: '小帆船', favorite: 'cheese_burger',
    sides: ['watermelon_pop', 'tomato_pizza', 'blue_mojito', 'choco_cupcake'],
    lines: [
      '汉堡装好了吗？我要去码头造船！',
      '船底做好了，能装下两只小螃蟹。',
      '我把旧手帕剪成了帆。好看吧？',
      '今天试航！你猜它能漂多远？',
      '它绕了一大圈，停在了你家门口。',
    ],
    thanks: '船长说，这里就是它的家。',
  },
  bunny: {
    name: '晚风', gift: '胡萝卜盆栽', favorite: 'blueberry_donut',
    sides: ['peach_bellini', 'berry_cake', 'sea_salt_sundae', 'matcha_mousse'],
    lines: [
      '我在花园挖的坑，和甜甜圈一样圆。',
      '只种了一颗种子，早晚都想去看看。',
      '小叶子露头了，比我的耳朵还直！',
      '土里冒出一点橘色，快要成熟啦。',
      '今天不用拔，我连盆一起带来了！',
    ],
    thanks: '等它长大，我们一起做蛋糕。',
  },
  bear: {
    name: '青柠', gift: '蜂蜜罐', favorite: 'honey_pancakes',
    sides: ['caramel_pudding', 'choco_cupcake', 'blueberry_donut', 'sea_salt_sundae'],
    lines: [
      '松饼多留个角，给我尝尝新收的蜜。',
      '有点橘子香。你也尝出来了吗？',
      '小蜜蜂又飞去东边的花田啦。',
      '我装了六罐蜜，最香的一罐留给你。',
      '快打开闻闻，满满一罐都是春天。',
    ],
    thanks: '下次来，我还想吃这个味道。',
  },
};

export function readGuestBook(raw?: Partial<GuestBook> | null): GuestBook {
  const stamps = {} as GuestBook['stamps'];
  for (const id of REGULARS) {
    const n = raw?.stamps?.[id];
    stamps[id] = n && Number.isInteger(n) && n > 0 ? Math.min(STAMPS_PER_GIFT, n) : 0;
  }
  const id = raw?.display;
  return { stamps, display: id && stamps[id] === STAMPS_PER_GIFT ? id : null };
}

/** A replay carries its original visit number. Never stamp a retry twice or replace a chosen gift. */
export function completeVisit(book: GuestBook, visit: Visit): GuestBook {
  const { guest, number } = visit;
  if (number !== book.stamps[guest] + 1 || number > STAMPS_PER_GIFT) return book;
  return {
    stamps: { ...book.stamps, [guest]: number },
    display: number === STAMPS_PER_GIFT ? guest : book.display,
  };
}

export function toggleGift(book: GuestBook, id: GuestAnimalId): GuestBook {
  if (book.stamps[id] !== STAMPS_PER_GIFT) return book;
  return { ...book, display: book.display === id ? null : id };
}

export function nextVisit(book: GuestBook, guest: GuestAnimalId): Visit {
  return { guest, number: Math.min(STAMPS_PER_GIFT, book.stamps[guest] + 1) };
}

export function visitMenu({ guest, number }: Visit): SkuId[] {
  const { favorite, sides: [a, b, c, d] } = GUESTS[guest];
  switch (number) {
    case 1: return [favorite, a];
    case 2: return [favorite, b];
    case 3: return [favorite, c];
    case 4: return [favorite, d, a];
    default: return [favorite, c, d];
  }
}
