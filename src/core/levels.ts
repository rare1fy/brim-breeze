// 100-Level Classic Puzzle Progression (《微醺甜品室》 / Patisserie Pack).
// Strictly follows the classic puzzle sawtooth cadence across 20 themed 5-level chapters:
//   Pos 1: 简单 (Easy) -> Pos 2: 简单 (Easy) -> Pos 3: 中等 (Medium) -> Pos 4: 困难 (Hard) -> Pos 5: 极难 (Super Hard Boss)
// Layout codes: -9 = carved void, 0 = open empty slot, -2/-3/-4 = 1/2/3-layer ribbon gift box, >0 = pack-charge glass cloche lock.

import type { SkuId } from './skus';
import { SKU_LIST } from './skus';
import { Rng } from './rng';
import type { DifficultyTier, LevelDef, LevelWave, PresetTray, QuotaTarget, ToolId } from './types';

export const TOTAL_LEVELS = 100;

/** Classic 2-Easy, 1-Medium, 1-Hard, 1-Super Hard sawtooth rhythm. */
export function getDifficultyForLevel(id: number): DifficultyTier {
  const pos = (id - 1) % 5;
  if (pos === 0 || pos === 1) return 'easy';
  if (pos === 2) return 'medium';
  if (pos === 3) return 'hard';
  return 'super_hard';
}

const CHAPTER_THEMES: readonly string[] = [
  '海风序曲',
  '玻璃秘境',
  '樱花茶会',
  '抹茶工坊',
  '椰林微醺',
  '焦糖钟楼',
  '蓝莓花园',
  '蜜桃日落',
  '星月露台',
  '薄荷雨季',
  '奶油栈道',
  '草莓庄园',
  '琥珀烘焙',
  '贝壳港湾',
  '云朵书屋',
  '青柠海岸',
  '可可夜曲',
  '珍珠灯塔',
  '繁花长廊',
  '大师终章',
];

const TIER_SUFFIXES: Record<DifficultyTier, readonly string[]> = {
  easy: ['微风轻尝', '悠闲午茶', '甜香小憩', '海盐舒芙蕾', '清爽小调', '日光松饼'],
  medium: ['双味交响', '缎带圆舞', '海湾拼盘', '茶歇连击', '香草阶梯', '果香变奏'],
  hard: ['多层谜盒', '暗香迷廊', '高定甜塔', '回廊巧思', '星光叠影', '风铃试炼'],
  super_hard: ['甜品大考', '主厨臻选', '黄金满贯', '极难盛宴', '星辰巅峰', '终极茶会'],
};

const TIER_TIPS: Record<DifficultyTier, readonly string[]> = {
  easy: [
    '轻松舒缓关卡：顺手把同款摆在相邻格，享受连消满箱的治愈手感',
    '多留出中央空位做中转，很容易触发一盘同时引爆双箱的连锁',
  ],
  medium: [
    '先贴邻拆开丝带礼盒或点亮玻璃罩，把桌面空间盘活后再冲刺订单',
    '盘面出现非目标口味时，凑满 6 个照样能腾位兼帮礼盒拆层',
  ],
  hard: [
    '困难关口味更多：优先集中收纳接近满 6 的品类，避免桌面被零散盘占满',
    '巧妙利用“换一批”与“小木锤”打破僵局，顺势引爆多盘连锁',
  ],
  super_hard: [
    '每 5 关极难 Boss！开局优先解锁玻璃罩与多层礼盒，善用撤回与三件道具',
    '极难挑战：先稳扎稳打腾出 2 个以上中转空位，再配合连消一口气收割订单',
  ],
};

// ── Handcrafted Chapter 1 (Lv.1–5) & Chapter 2 (Lv.6–10) Onboarding & Milestone Levels ──
const HANDCRAFTED_FIRST_10: LevelDef[] = [
  // Lv.1 (Easy 1/2) — Interactive Tutorial Level (brisk 4 boxes: 2 guided instant packs + 2 free-play packs!)
  {
    id: 1,
    chapter: 1,
    difficulty: 'easy',
    assistBias: 0.82,
    title: '海岛初见面',
    subtitle: '新手引导 · 拖放托盘自动归类满六装箱',
    tip: '将下方托盘拖到相邻空格，同款会自动吸附凑满 6 个打包装箱！',
    rows: 3,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 1, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 2, items: ['berry_cake', 'berry_cake', 'berry_cake'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 2 },
      { sku: 'berry_cake', need: 2 },
    ],
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini'],
        ['berry_cake', 'berry_cake', 'berry_cake'],
        ['rose_martini', 'berry_cake', 'rose_martini'],
      ],
      [
        ['rose_martini', 'rose_martini', 'rose_martini'],
        ['berry_cake', 'berry_cake', 'berry_cake'],
        ['rose_martini', 'berry_cake', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.70, rate2: 0.78 },
    ],
    tools: { smash: 0, reroll: 1, clearCol: 0 },
    seed: 101,
  },

  // Lv.2 (Easy 2/2) — Double-Pack Domino Intro (6 boxes, juicy cascade!)
  {
    id: 2,
    chapter: 1,
    difficulty: 'easy',
    assistBias: 0.78,
    title: '双响甜心链',
    subtitle: '一盘居中 · 同时引爆两侧装箱',
    tip: '把双色托盘放到正中空位，体验一次落盘同时双箱齐发的治愈连击！',
    rows: 3,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 1, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 2, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 0, col: 1, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 2 },
      { sku: 'blue_mojito', need: 2 },
      { sku: 'berry_cake', need: 2 },
    ],
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'blue_mojito', 'blue_mojito'],
        ['berry_cake', 'berry_cake'],
        ['rose_martini', 'blue_mojito', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'blue_mojito', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.62, rate2: 0.72 },
    ],
    tools: { smash: 0, reroll: 1, clearCol: 0 },
    seed: 202,
  },

  // Lv.3 (Medium 3/5) — Ribbon Gift Box Debut! (9 boxes + clear 2 boxes)
  {
    id: 3,
    chapter: 1,
    difficulty: 'medium',
    assistBias: 0.56,
    title: '初拆蝴蝶结',
    subtitle: '新机制 · 贴邻满六装箱解开丝带',
    tip: '在粉蝴蝶结礼盒上下左右任意一格凑满 6 个打包，即可拆开 1 层丝带！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -2, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 3, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'rose_martini', need: 3 },
      { sku: 'berry_cake', need: 3 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['caramel_pudding', 'rose_martini', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.54, rate2: 0.66 },
      { fromPacks: 5, skus: ['caramel_pudding', 'rose_martini', 'berry_cake', 'blue_mojito'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.48, rate2: 0.60 },
    ],
    tools: { smash: 1, reroll: 1, clearCol: 0 },
    seed: 303,
  },

  // Lv.4 (Hard 4/5) — Layered Ribbon Towers (11 boxes, 4 SKUs, multi-layer boxes)
  {
    id: 4,
    chapter: 1,
    difficulty: 'hard',
    assistBias: 0.36,
    title: '丝带双塔',
    subtitle: '困难关 · 四味混装围拆双层礼盒',
    tip: '中央双层礼盒需贴邻打包两次解封，优先腾出通道串联两侧口味',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -3, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 3, col: 1, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
    ],
    quotas: [
      { sku: 'blue_mojito', need: 3 },
      { sku: 'matcha_mousse', need: 3 },
      { sku: 'rose_martini', need: 3 },
      { sku: 'berry_cake', need: 2 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['blue_mojito', 'matcha_mousse', 'rose_martini', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.42, rate2: 0.54 },
      { fromPacks: 6, skus: ['blue_mojito', 'matcha_mousse', 'rose_martini', 'berry_cake'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.34, rate2: 0.48 },
    ],
    tools: { smash: 1, reroll: 1, clearCol: 1 },
    seed: 404,
  },

  // Lv.5 (Super Hard 5/5 — Chapter 1 Boss!) — Triple Layered Boxes + 14 boxes!
  {
    id: 5,
    chapter: 1,
    difficulty: 'super_hard',
    assistBias: 0.38,
    title: '甜品室初考',
    subtitle: '第 1 极难 Boss · 三重礼盒大连锁',
    tip: '每 5 关迎来极难 Boss！先拆两侧薄礼盒打开局面，再用道具突破三层高定盒',
    rows: 4,
    cols: 3,
    layout: [
      [0, -2, 0],
      [0, -4, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 0, items: ['peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 3, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 4 },
      { sku: 'caramel_pudding', need: 4 },
      { sku: 'rose_martini', need: 3 },
      { sku: 'matcha_mousse', need: 3 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['peach_bellini', 'caramel_pudding', 'rose_martini', 'matcha_mousse'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.44, rate2: 0.54 },
      { fromPacks: 6, skus: ['peach_bellini', 'caramel_pudding', 'rose_martini', 'matcha_mousse', 'berry_cake'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 2], rate1: 0.36, rate2: 0.48 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 505,
  },

  // Lv.6 (Easy 1/2 — Chapter 2!) — Glass Cloche Debut (gentle & refreshing!)
  {
    id: 6,
    chapter: 2,
    difficulty: 'easy',
    assistBias: 0.78,
    title: '玻璃罩初体验',
    subtitle: '新机制 · 累计装箱自动揭罩扩桌',
    tip: '玻璃罩上标有数字，每满 6 打包一次数字减 1，归零自动解锁新空位！',
    rows: 4,
    cols: 3,
    layout: [
      [2, 0, 2],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 1, col: 1, items: ['peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 3, col: 1, items: ['violet_fizz', 'violet_fizz', 'violet_fizz'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 3 },
      { sku: 'violet_fizz', need: 3 },
      { sku: 'berry_cake', need: 2 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['peach_bellini', 'violet_fizz', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.64, rate2: 0.72 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 0 },
    seed: 606,
  },

  // Lv.7 (Easy 2/2) — Breezy Seaside Terrace (9 boxes, smooth flow)
  {
    id: 7,
    chapter: 2,
    difficulty: 'easy',
    assistBias: 0.75,
    title: '海岸微风茶座',
    subtitle: '宽敞大盘 · 畅快连消放松节奏',
    tip: '宽敞的 4×3 海景桌面，尽情铺开四款口味触发酣畅连击吧！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 2, col: 1, items: ['choco_cupcake', 'choco_cupcake', 'choco_cupcake'] },
    ],
    quotas: [
      { sku: 'blue_mojito', need: 3 },
      { sku: 'choco_cupcake', need: 3 },
      { sku: 'caramel_pudding', need: 3 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['blue_mojito', 'choco_cupcake', 'caramel_pudding', 'rose_martini'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.60, rate2: 0.70 },
    ],
    tools: { smash: 1, reroll: 1, clearCol: 1 },
    seed: 707,
  },

  // Lv.8 (Medium 3/5) — Wooden Island Bridge (11 boxes)
  {
    id: 8,
    chapter: 2,
    difficulty: 'medium',
    assistBias: 0.54,
    title: '小岛木桥',
    subtitle: '上下分区 · 巧用中桥跨岸连锁',
    tip: '上下小岛由中央木桥连通，把主力口味摆在桥头就能同时接应两边！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [-9, 0, -9],
      [0, -3, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['violet_fizz', 'violet_fizz', 'violet_fizz'] },
      { row: 3, col: 1, items: ['berry_cake', 'berry_cake', 'berry_cake'] },
    ],
    quotas: [
      { sku: 'violet_fizz', need: 4 },
      { sku: 'berry_cake', need: 4 },
      { sku: 'blue_mojito', need: 3 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['violet_fizz', 'berry_cake', 'blue_mojito', 'matcha_mousse'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.52, rate2: 0.62 },
      { fromPacks: 6, skus: ['violet_fizz', 'berry_cake', 'blue_mojito', 'matcha_mousse'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 2], rate1: 0.46, rate2: 0.56 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 808,
  },

  // Lv.9 (Hard 4/5) — Caramel Cloche Corridor (13 boxes, 5 SKUs)
  {
    id: 9,
    chapter: 2,
    difficulty: 'hard',
    assistBias: 0.34,
    title: '焦糖迷廊',
    subtitle: '困难关 · 玻璃罩与双盒齐下',
    tip: '先完成前 3 次打包揭开顶角玻璃罩，立刻大幅缓解 5 口味并发压力',
    rows: 4,
    cols: 3,
    layout: [
      [3, 0, 3],
      [0, 0, 0],
      [0, -3, 0],
      [0, -2, 0],
    ],
    presets: [
      { row: 1, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 2, col: 0, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 4 },
      { sku: 'matcha_mousse', need: 3 },
      { sku: 'rose_martini', need: 3 },
      { sku: 'choco_cupcake', need: 3 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['caramel_pudding', 'matcha_mousse', 'rose_martini', 'choco_cupcake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.44, rate2: 0.56 },
      { fromPacks: 6, skus: ['caramel_pudding', 'matcha_mousse', 'rose_martini', 'choco_cupcake', 'peach_bellini'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.34, rate2: 0.48 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 909,
  },

  // Lv.10 (Super Hard 5/5 — Chapter 2 Boss!) — Sunset Grand Slam (16 boxes, 5 SKUs, cloches + 3-layer box!)
  {
    id: 10,
    chapter: 2,
    difficulty: 'super_hard',
    assistBias: 0.22,
    title: '落日大满贯',
    subtitle: '第 2 极难 Boss · 玻璃罩 × 三层高定盒',
    tip: '极难大考！优先集中解决同色盘解锁玻璃罩，再用魔法棒横扫中列礼盒',
    rows: 4,
    cols: 3,
    layout: [
      [2, -2, 2],
      [0, -4, 0],
      [0, 0, 0],
      [4, 0, 0],
    ],
    presets: [
      { row: 2, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 2, col: 0, items: ['blue_mojito', 'blue_mojito', 'blue_mojito'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 4 },
      { sku: 'blue_mojito', need: 4 },
      { sku: 'peach_bellini', need: 4 },
      { sku: 'choco_cupcake', need: 4 },
    ],
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'blue_mojito', 'peach_bellini', 'choco_cupcake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.42, rate2: 0.54 },
      { fromPacks: 6, skus: ['rose_martini', 'blue_mojito', 'peach_bellini', 'choco_cupcake', 'violet_fizz'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.30, rate2: 0.44 },
      { fromPacks: 11, skus: ['rose_martini', 'blue_mojito', 'peach_bellini', 'choco_cupcake', 'violet_fizz'], outputNum: [8, 12], outputMax: 4, outputKind: [1, 3], rate1: 0.26, rate2: 0.40 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 1010,
  },
];

// ── Curated 4×3 Architectural Templates for Levels 11–100 (all guarantee >= 7 open starting slots!) ──
// Template codes: 0 = open, -9 = void, -2..-4 = gift box placeholder, 101/102 = cloche charge placeholder
interface LayoutTemplate {
  grid: number[][];
  presetSpots: Array<[number, number]>;
}

const EASY_TEMPLATES: readonly LayoutTemplate[] = [
  {
    grid: [
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [2, 1]],
  },
  {
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 1], [3, 1]],
  },
  {
    grid: [
      [0, 0, 0],
      [0, -2, 0],
      [0, -9, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
  {
    grid: [
      [0, 0, 0],
      [0, 0, 0],
      [101, -2, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [1, 2]],
  },
];

const MEDIUM_TEMPLATES: readonly LayoutTemplate[] = [
  {
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -3, 0],
      [0, -2, 0],
    ],
    presetSpots: [[1, 1], [2, 0]],
  },
  {
    grid: [
      [0, 0, 0],
      [-9, 0, -9],
      [0, -2, 0],
      [0, -3, 0],
    ],
    presetSpots: [[0, 1], [2, 0]],
  },
  {
    grid: [
      [0, 0, 101],
      [0, -3, 0],
      [0, 0, 0],
      [101, -2, 0],
    ],
    presetSpots: [[0, 1], [2, 1]],
  },
  {
    grid: [
      [0, 0, 0],
      [-2, 0, -2],
      [0, 101, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
];

const HARD_TEMPLATES: readonly LayoutTemplate[] = [
  {
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -3, 0],
      [102, -3, 0],
    ],
    presetSpots: [[1, 1], [2, 2]],
  },
  {
    grid: [
      [101, 0, 0],
      [0, -3, 0],
      [0, -3, 101],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
  {
    grid: [
      [101, -2, 0],
      [0, -3, 0],
      [0, 0, 0],
      [0, -2, 102],
    ],
    presetSpots: [[2, 1], [1, 0]],
  },
  {
    grid: [
      [0, 0, 101],
      [0, -3, 0],
      [0, -3, 0],
      [102, -2, 0],
    ],
    presetSpots: [[0, 1], [2, 2]],
  },
];

const SUPER_HARD_TEMPLATES: readonly LayoutTemplate[] = [
  {
    grid: [
      [101, -3, 101],
      [0, -4, 0],
      [0, 0, 0],
      [102, -2, 0],
    ],
    presetSpots: [[2, 0], [2, 1]],
  },
  {
    grid: [
      [101, 0, 102],
      [0, 0, 0],
      [-2, -4, -3],
      [0, 0, 0],
    ],
    presetSpots: [[1, 1], [3, 1]],
  },
  {
    grid: [
      [0, 0, 101],
      [0, -4, -2],
      [101, -3, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
  {
    grid: [
      [101, -2, 101],
      [0, -4, 0],
      [0, -3, 0],
      [0, 0, 102],
    ],
    presetSpots: [[1, 0], [3, 1]],
  },
];

// ── Curated 4×4 Grand Boss & Late-Chapter Hard Templates (16 cells for deep 5–6 SKU tactical arenas!) ──
const GRAND_4X4_TEMPLATES: readonly LayoutTemplate[] = [
  {
    grid: [
      [101, 0, 0, 101],
      [0, -3, -2, 0],
      [0, -2, -4, 0],
      [102, 0, 0, 102],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
  {
    grid: [
      [101, -2, -2, 101],
      [0, 0, 0, 0],
      [0, -4, -3, 0],
      [0, 0, 0, 102],
    ],
    presetSpots: [[1, 1], [3, 1]],
  },
  {
    grid: [
      [101, 0, 0, 0],
      [0, -3, -3, 101],
      [0, 0, -4, 0],
      [102, -2, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
  {
    grid: [
      [101, 0, 0, 101],
      [0, -3, -2, 0],
      [0, -2, -3, 0],
      [0, 0, 0, 102],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
];

function buildCuratedLevel(id: number): LevelDef {
  const chapter = Math.floor((id - 1) / 5) + 1; // 3..20
  const pos = (id - 1) % 5; // 0,1=easy, 2=medium, 3=hard, 4=super_hard
  const difficulty = getDifficultyForLevel(id);
  const t = (chapter - 1) / 19; // 0..1 macro progression across 20 chapters
  const seed = id * 131 + chapter * 977 + 4201;
  const rng = new Rng(seed);

  const allSkus = SKU_LIST.map((s) => s.id);
  // Use grand 4×4 (16-cell) arenas for late-chapter Medium (Ch.11+ 5-SKU), Hard (Ch.9+), & Super Hard Bosses (Ch.6+)!
  const useGrand4x4 =
    (difficulty === 'super_hard' && chapter >= 6) ||
    (difficulty === 'hard' && chapter >= 9) ||
    (difficulty === 'medium' && chapter >= 11);

  // Pigeonhole-safe simultaneous SKU budget:
  // - 4×3 (12 cells): 4 SKUs on Easy/Medium, 5 SKUs on early Hard/Boss
  // - 4×4 (16 cells): 5 SKUs on late Medium/Hard, 5..6 SKUs on grand Boss arenas!
  let poolSize: number;
  if (difficulty === 'easy') {
    poolSize = 4;
  } else if (difficulty === 'medium') {
    poolSize = useGrand4x4 ? 5 : 4;
  } else if (difficulty === 'hard') {
    poolSize = useGrand4x4 ? (chapter >= 16 ? 6 : 5) : 5;
  } else {
    poolSize = useGrand4x4 ? (chapter >= 12 ? 6 : 5) : 5;
  }
  const pool = rng.sampleUnique(allSkus, poolSize);

  // Meatier, classic puzzle-length box target curve (rises smoothly from ~9 boxes early to ~26 boxes late!)
  let totalTarget: number;
  if (difficulty === 'easy') {
    totalTarget = Math.round(9 + t * 7) + (pos === 1 ? 1 : 0); // 9..17 boxes
  } else if (difficulty === 'medium') {
    totalTarget = Math.round(11 + t * 9); // 11..20 boxes
  } else if (difficulty === 'hard') {
    totalTarget = Math.round(13 + t * 10); // 13..23 boxes
  } else {
    totalTarget = Math.round(15 + t * 12); // 15..27 boxes
  }

  // Cap displayed HUD quotas to 3 (easy/medium) or 4 (hard/super_hard) so the top birch pill stays crisp & readable!
  const quotaKinds = difficulty === 'easy' ? 3 : difficulty === 'medium' ? (chapter >= 8 ? 4 : 3) : 4;
  const quotaSkus = pool.slice(0, Math.min(quotaKinds, pool.length));
  const quotas: QuotaTarget[] = [];
  let rem = totalTarget;
  for (let i = 0; i < quotaSkus.length; i++) {
    const left = quotaSkus.length - i;
    const need = i === quotaSkus.length - 1 ? Math.max(2, rem) : Math.max(2, Math.ceil(rem / left));
    quotas.push({ sku: quotaSkus[i], need });
    rem = Math.max(0, rem - need);
  }

  // Pick architectural template cleanly without back-to-back repeats
  const bank = useGrand4x4
    ? GRAND_4X4_TEMPLATES
    : difficulty === 'easy'
      ? EASY_TEMPLATES
      : difficulty === 'medium'
        ? MEDIUM_TEMPLATES
        : difficulty === 'hard'
          ? HARD_TEMPLATES
          : SUPER_HARD_TEMPLATES;
  const tmpl = bank[(chapter + pos) % bank.length];
  const rows = tmpl.grid.length;
  const cols = tmpl.grid[0].length;

  // Resolve cloche charge numbers so locks open briskly during early-mid level (rewarding spatial expansion!)
  const clocheLo = Math.max(2, Math.min(4, Math.round(totalTarget * 0.18)));
  const clocheHi = Math.max(clocheLo + 2, Math.min(7, Math.round(totalTarget * 0.30)));

  let hasGiftBox = false;
  const layout = tmpl.grid.map((row) =>
    row.map((code) => {
      if (code === 101) return clocheLo;
      if (code === 102) return clocheHi;
      if (code <= -2 && code >= -4) {
        hasGiftBox = true;
        if (chapter >= 10 && difficulty === 'super_hard' && code === -2) return -3;
        return code;
      }
      return code;
    }),
  );

  // Give 2 friendly starter preset trays on the board so move 1 immediately feels juicy & interactive!
  const presets: PresetTray[] = [];
  for (let i = 0; i < tmpl.presetSpots.length; i++) {
    const [pr, pc] = tmpl.presetSpots[i];
    if (layout[pr]?.[pc] === 0) {
      const pSku = quotaSkus[i % quotaSkus.length];
      presets.push({ row: pr, col: pc, items: [pSku, pSku, pSku] });
    }
  }

  // Multi-wave intra-level pacing: open cleanly on quota SKUs while unwrapping boxes & cloches, then ramp intensity!
  const waves: LevelWave[] = [];
  if (difficulty === 'easy') {
    waves.push({
      fromPacks: 0,
      skus: pool,
      outputNum: [7, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.66,
      rate2: 0.74,
    });
  } else if (difficulty === 'medium') {
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [7, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.56,
      rate2: 0.66,
    });
    if (pool.length > w1Skus.length) {
      waves.push({
        fromPacks: Math.max(4, Math.floor(totalTarget * 0.42)),
        skus: pool,
        outputNum: [8, 11],
        outputMax: 4,
        outputKind: [1, 2],
        rate1: 0.50,
        rate2: 0.60,
      });
    }
  } else if (difficulty === 'hard') {
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    const w2Skus = pool.slice(0, Math.min(5, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [7, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.50,
      rate2: 0.60,
    });
    waves.push({
      fromPacks: Math.max(4, Math.floor(totalTarget * 0.32)),
      skus: w2Skus,
      outputNum: [8, 11],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.44,
      rate2: 0.54,
    });
    if (pool.length > w2Skus.length) {
      waves.push({
        fromPacks: Math.max(8, Math.floor(totalTarget * 0.62)),
        skus: pool,
        outputNum: [8, 11],
        outputMax: 4,
        outputKind: [1, 2],
        rate1: 0.42,
        rate2: 0.52,
      });
    }
  } else {
    // Super Hard Boss: 3 waves ramping from 4 SKUs -> full pool -> high-density mixed climax!
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    const w2Skus = pool.slice(0, Math.min(5, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [7, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.46,
      rate2: 0.56,
    });
    waves.push({
      fromPacks: Math.max(4, Math.floor(totalTarget * 0.30)),
      skus: w2Skus,
      outputNum: [8, 11],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.38,
      rate2: 0.50,
    });
    waves.push({
      fromPacks: Math.max(8, Math.floor(totalTarget * 0.60)),
      skus: pool,
      outputNum: [8, 12],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.38,
      rate2: 0.50,
    });
  }

  const assistBias =
    difficulty === 'easy'
      ? 0.78
      : difficulty === 'medium'
        ? 0.60
        : difficulty === 'hard'
          ? 0.50
          : poolSize >= 6
            ? 0.48
            : 0.44;

  const tools: Record<ToolId, number> =
    difficulty === 'easy'
      ? { smash: 1, reroll: 2, clearCol: 1 }
      : difficulty === 'medium'
        ? { smash: 1, reroll: 2, clearCol: 1 }
        : difficulty === 'hard'
          ? { smash: 2, reroll: 2, clearCol: 1 }
          : { smash: 2, reroll: 3, clearCol: 2 };

  const chapterName = CHAPTER_THEMES[(chapter - 1) % CHAPTER_THEMES.length];
  const suffixes = TIER_SUFFIXES[difficulty];
  const suffix = suffixes[(chapter + pos) % suffixes.length];
  const tips = TIER_TIPS[difficulty];

  return {
    id,
    chapter,
    difficulty,
    assistBias,
    title: `${chapterName} · ${suffix}`,
    subtitle:
      difficulty === 'super_hard'
        ? `第 ${chapter} 章极难 Boss · ${poolSize} 口味 ${totalTarget} 盒挑战`
        : `第 ${chapter} 章 · ${poolSize} 口味 · 目标 ${totalTarget} 盒`,
    tip: tips[(id + chapter) % tips.length],
    rows,
    cols,
    layout,
    presets,
    quotas,
    clearAllBoxes: hasGiftBox,
    waves,
    tools,
    seed,
  };
}

function buildAll100Levels(): LevelDef[] {
  const list: LevelDef[] = [...HANDCRAFTED_FIRST_10];
  for (let id = 11; id <= TOTAL_LEVELS; id++) {
    list.push(buildCuratedLevel(id));
  }
  return list;
}

export const LEVELS: readonly LevelDef[] = buildAll100Levels();

/** Builds a fair, chunky 4×3 replayable seeded challenge level (Daily / Endless Puzzle mode, id = 999). */
export function buildRandomChallengeLevel(seed: number): LevelDef {
  const rng = new Rng(seed);
  const allIds = SKU_LIST.map((s) => s.id);
  const picked = rng.sampleUnique(allIds, 5);
  const templates: number[][][] = [
    [
      [3, 0, 3],
      [0, -2, 0],
      [0, -3, 0],
      [0, 0, 0],
    ],
    [
      [0, 0, 0],
      [0, -3, 0],
      [0, -9, 0],
      [3, 0, 3],
    ],
    [
      [-9, 0, -9],
      [0, -2, 0],
      [0, -3, 0],
      [0, 0, 0],
    ],
  ];
  const layout = rng.pick(templates).map((row) => row.slice());
  return {
    id: 999,
    difficulty: 'medium',
    assistBias: 0.48,
    title: `今日特调 #${seed % 1000}`,
    subtitle: '随机种子挑战 · 公平发牌拼最高连击',
    tip: '固定随机种子生成，随时可重开刷更高连击与更少步数',
    rows: 4,
    cols: 3,
    layout,
    quotas: picked.slice(0, 4).map((sku) => ({ sku, need: 3 })),
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: picked.slice(0, 4), outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.54, rate2: 0.64 },
      { fromPacks: 5, skus: picked, outputNum: [8, 11], outputMax: 4, outputKind: [1, 2], rate1: 0.46, rate2: 0.58 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed,
  };
}
