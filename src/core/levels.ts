// 100-Level Commercial Puzzle Campaign (《满杯海风》 / Brim & Breeze).
// Engineered with the puzzle-level-design methodology (Trefry / Adams & Kim / King & Playrix GDC / Thinky Puzzles):
//   - First 20 levels: early challenge, recovery, then a gradual ramp. Lv.21+ retain the original five-level chapters.
//   - Handcrafted Golden Lv.1-15 onboarding (single-variable introductions, deterministic scripted openers, unified beach-bar copy)
//   - 6 Back-Designed Zero-RNG Set-Piece Brain-Teasers (Lv.12 / 27 / 42 / 57 / 72 / 87) verified by Exact Solver
//   - 32 curated single-component board silhouettes (Cross Hubs, Chokepoint Bridges, Onion-Peel Cooler Islands, Cocoon Cloches, Diagonal Corridors)
//   - Compact 3-Act micro-curves (Clarity -> Mid-Game Bottleneck -> Cascade Payoff) eliminating Dead-Time Tail
// Layout codes: -9 = carved void, AD_LOCK = optional video expansion, 0 = open empty slot,
// -2/-3/-4 = 1/2/3-layer hemp-rope beach cooler, >0 = pack-charge glass cloche lock.

import type { SkuId } from './skus';
import { CLASSIC_MENU, NEW_MENU, SKU_LIST, type NewDish } from './skus';
import { GUESTS, REGULARS, STAMPS_PER_GIFT, visitMenu, type Visit } from './regulars';
import { Rng } from './rng';
import { AD_LOCK } from './types';
import type { DifficultyTier, GameSnapshot, LevelArchetype, LevelDef, LevelWave, PresetTray, QuotaTarget, ToolId } from './types';

export const TOTAL_LEVELS = 100;

/** Side orders reuse campaign layouts, and custom boards can reuse their IDs. */
export function usesPackTotal(level: LevelDef): boolean {
  return level.goalMode === 'total' && level.id >= 1 && level.id <= TOTAL_LEVELS &&
    !level.strictScript && !level.clearBoard && !level.visit && !level.tasting;
}

export function packTarget(level: LevelDef): number {
  return level.quotas.reduce((n, q) => n + q.need, 0);
}

export function packsDone(level: LevelDef, snap: Pick<GameSnapshot, 'quotaDone' | 'totalPacks'>): number {
  if (usesPackTotal(level)) return Math.min(packTarget(level), snap.totalPacks);
  return level.quotas.reduce((n, q) => n + Math.min(q.need, snap.quotaDone[q.sku] ?? 0), 0);
}

/** Keep the pilot confined to the first 20 levels. Chapters are still five levels long. */
export function getDifficultyForLevel(id: number): DifficultyTier {
  if (id >= 1 && id <= HANDCRAFTED_FIRST_15.length) return HANDCRAFTED_FIRST_15[id - 1].difficulty;
  if (id >= 16 && id <= 19) return 'hard';
  const pos = (id - 1) % 5;
  if (pos === 0 || pos === 1) return 'easy';
  if (pos === 2) return 'medium';
  if (pos === 3) return 'hard';
  return 'super_hard';
}

export const CHAPTER_THEMES: readonly string[] = [
  '海风序曲',
  '玻璃秘境',
  '樱花茶会',
  '抹茶工坊',
  '椰林冰沙',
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
  easy: ['海风轻拂', '悠闲下午', '海边小憩', '海盐舒芙蕾', '清爽甜点', '日光果饮'],
  medium: ['冰桶派对', '绑带解扣', '海湾木桥', '海边连消', '香草阶梯', '玻璃扩桌'],
  hard: ['多层冰桶', '暗香迷廊', '夏日甜品', '回廊巧思', '星光叠影', '风铃试炼'],
  super_hard: ['旺季大考', '美味臻选', '黄金满贯', '极难盛宴', '星辰巅峰', '终极海风'],
};

const ARCHETYPE_TIPS: Record<LevelArchetype, readonly string[]> = {
  tutorial: ['将下方托盘拖到相邻空格，同款会自动聚拢凑满 6 份自动打包！'],
  domino: [
    '开局双响彩蛋！把首盘双色托盘放到中心空位，一子引爆连续打包！',
    '爽快多米诺开局：先触发中央连续打包，再顺势收割剩余订单～',
  ],
  order: [
    '轻松解压节奏：留好中央四通空位作中转，随时触发连续打包连击！',
    '把接近满 6 份的托盘集中放在相邻格，畅享丝滑打包手感',
  ],
  ribbon_sweep: [
    '冰桶大扫除！贴着绑带冰桶上下左右满 6 打包，层层解扣腾出大空间',
    '优先围绕中央冰桶群凑 6 打包，一次打包可同时震开相邻多座冰桶！',
  ],
  cloche_expand: [
    '先紧后松扩桌局！完成前几次打包揭开玻璃罩，桌面立刻豁然开朗',
    '玻璃罩数字归零自动扩桌，前期集中同款避免混色占满中心格',
  ],
  boss: [
    '章节极难 Boss！稳住中央中转位，先破冰桶、揭玻璃罩再冲刺收官！',
    '海边旺季终极大考：开局先清外围冰桶腾空间，关键时刻善用三件道具！',
  ],
};

/** Shared by the live move counter and settlement. */
export function getStarTargets(level: LevelDef): { par2: number; par3: number } {
  const totalBoxes = Math.max(4, packTarget(level));
  const par3 = level.parMoves ?? Math.round(totalBoxes * 2.1 + 3);
  const par2 = Math.max(par3 + 3, Math.round(par3 * 1.32));
  return { par2, par3 };
}

export function computeLevelStars(level: LevelDef, moves: number): 1 | 2 | 3 {
  const { par2, par3 } = getStarTargets(level);
  if (moves <= par3) return 3;
  if (moves <= par2) return 2;
  return 1;
}

// ── Handcrafted Golden Chapters 1–3 (Lv.1–15): Single-Variable Onboarding, Scripted Openers & First Set-Piece ──
const HANDCRAFTED_FIRST_15: LevelDef[] = [
  // Lv.1 (Ch.1 Pos 1 — Easy Tutorial) — Interactive 2-step FTUE (preserves exact main.ts tutorial coords!)
  {
    id: 1,
    chapter: 1,
    difficulty: 'easy',
    archetype: 'tutorial',
    assistBias: 0.85,
    title: '海岛初见面',
    subtitle: '新手引导 · 拖放托盘自动归类满六打包',
    tip: '将下方托盘拖到相邻空格，同款会自动吸附凑满 6 份打包！',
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
      { sku: 'berry_cake', need: 3 },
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
      { fromPacks: 0, skus: ['rose_martini', 'berry_cake'], outputNum: [7, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.78, rate2: 0.84 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 101,
  },

  // Lv.2 (Ch.1 Pos 2 — Easy Domino Opener) — Teaches dual-SKU tray as a combo bridge on center 4-degree hub!
  {
    id: 2,
    chapter: 1,
    difficulty: 'easy',
    archetype: 'domino',
    assistBias: 0.82,
    title: '双响甜心链',
    subtitle: '一盘居中 · 同时引爆两侧连续打包',
    tip: '把首盘双色托盘放到正中空位，体验一次落盘连续打包的治愈连击！',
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
      { sku: 'berry_cake', need: 3 },
    ],
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'blue_mojito', 'blue_mojito'],
        ['berry_cake', 'berry_cake'],
        ['rose_martini', 'blue_mojito', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'blue_mojito', 'berry_cake'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.72, rate2: 0.80 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 205,
  },

  // Lv.3: the two guaranteed packs open a narrow waist before mixed trays arrive.
  {
    id: 3,
    chapter: 1,
    difficulty: 'hard',
    archetype: 'ribbon_sweep',
    assistBias: 0.45,
    title: '初解绑带桶',
    subtitle: '新机制 · 贴邻满六打包震开绑带冰桶',
    tip: '在绑带冰桶上下左右任意一格凑满 6 份打包，即可震开 1 层绑带腾出空位！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -2, -9],
      [0, -2, -9],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 3, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'rose_martini', need: 3 },
      { sku: 'berry_cake', need: 2 },
      { sku: 'blue_mojito', need: 3 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['caramel_pudding', 'caramel_pudding'],
        ['rose_martini', 'rose_martini'],
        ['berry_cake', 'berry_cake', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['caramel_pudding', 'rose_martini', 'berry_cake', 'blue_mojito'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 5, skus: ['caramel_pudding', 'rose_martini', 'berry_cake', 'blue_mojito'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.32, rate2: 0.46 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 1293,
  },

  // Lv.4: an extra working space and one fewer order ease the first double-layer cooler.
  {
    id: 4,
    chapter: 1,
    difficulty: 'medium',
    archetype: 'ribbon_sweep',
    assistBias: 0.48,
    title: '双层冰桶塔',
    subtitle: '进阶演练 · 围拆双层绑带冰桶',
    tip: '中央双层冰桶需贴邻打包两次解扣，先破下方冰桶打开南北通道！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -3, 0],
      [0, -2, -9],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 3, col: 1, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
    ],
    quotas: [
      { sku: 'blue_mojito', need: 3 },
      { sku: 'matcha_mousse', need: 3 },
      { sku: 'rose_martini', need: 2 },
      { sku: 'berry_cake', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['blue_mojito', 'blue_mojito'],
        ['matcha_mousse', 'matcha_mousse'],
        ['rose_martini', 'rose_martini', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['blue_mojito', 'matcha_mousse', 'rose_martini', 'berry_cake'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 4, skus: ['blue_mojito', 'matcha_mousse', 'rose_martini', 'berry_cake'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.32, rate2: 0.46 },
    ],
    tools: { smash: 1, reroll: 1, clearCol: 1 },
    seed: 534,
  },

  // Lv.5: keep the three signature coolers, now all single-layer.
  {
    id: 5,
    chapter: 1,
    difficulty: 'easy',
    archetype: 'ribbon_sweep',
    assistBias: 0.62,
    title: '海滩小铺连消',
    subtitle: '三座单层冰桶 · 连续打包',
    tip: '贴着冰桶打包，解开中间的绑带，就能连通两边的托盘！',
    rows: 4,
    cols: 3,
    layout: [
      [0, -2, 0],
      [0, -2, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 0, items: ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 3, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 2 },
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'rose_martini', need: 2 },
      { sku: 'matcha_mousse', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['peach_bellini', 'peach_bellini'],
        ['caramel_pudding', 'caramel_pudding'],
        ['rose_martini', 'rose_martini', 'matcha_mousse'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['peach_bellini', 'caramel_pudding', 'rose_martini', 'matcha_mousse'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.54, rate2: 0.64 },
      { fromPacks: 5, skus: ['peach_bellini', 'caramel_pudding', 'rose_martini', 'matcha_mousse'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 2], rate1: 0.42, rate2: 0.54 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 506,
  },

  // Lv.6 (Ch.2 Pos 1 — Easy Relief Dip + Pure Single-Variable Glass Cloche Debut, ZERO coolers!)
  {
    id: 6,
    chapter: 2,
    difficulty: 'easy',
    archetype: 'cloche_expand',
    assistBias: 0.80,
    title: '玻璃罩初揭幕',
    subtitle: '新机制 · 累计打包自动揭罩扩桌',
    tip: '玻璃罩上标有数字，全盘任意位置每打包一次数字减 1，归零自动扩桌！',
    rows: 4,
    cols: 3,
    layout: [
      [2, 0, 2],
      [0, 0, 0],
      [0, 0, 0],
      [4, 0, 4],
    ],
    presets: [
      { row: 1, col: 0, items: ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 1, col: 2, items: ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 3 },
      { sku: 'violet_fizz', need: 3 },
      { sku: 'berry_cake', need: 2 },
    ],
    scriptedDeals: [
      [
        ['peach_bellini', 'peach_bellini', 'violet_fizz', 'violet_fizz'],
        ['berry_cake', 'berry_cake', 'berry_cake'],
        ['peach_bellini', 'peach_bellini', 'violet_fizz'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['peach_bellini', 'violet_fizz', 'berry_cake'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.72, rate2: 0.80 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 0 },
    seed: 609,
  },

  // Lv.7: a dramatic preview with an easy double-pack and no blockers.
  {
    id: 7,
    chapter: 2,
    difficulty: 'easy',
    archetype: 'domino',
    assistBias: 0.88,
    title: '贝壳十字岛',
    subtitle: '异形桌面 · 四向中心畅快连消',
    tip: '十字海景桌的四角是空的！把双色盘放正中，两盘一起打包！',
    rows: 4,
    cols: 3,
    layout: [
      [-9, 0, -9],
      [0, 0, 0],
      [0, 0, 0],
      [-9, 0, -9],
    ],
    presets: [
      { row: 1, col: 0, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 1, col: 2, items: ['choco_cupcake', 'choco_cupcake', 'choco_cupcake', 'choco_cupcake'] },
    ],
    quotas: [
      { sku: 'blue_mojito', need: 2 },
      { sku: 'choco_cupcake', need: 3 },
      { sku: 'caramel_pudding', need: 2 },
    ],
    scriptedDeals: [
      [
        ['blue_mojito', 'blue_mojito', 'choco_cupcake', 'choco_cupcake'],
        ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'],
        ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['blue_mojito', 'choco_cupcake', 'caramel_pudding'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.80, rate2: 0.86 },
    ],
    tools: { smash: 1, reroll: 1, clearCol: 1 },
    seed: 707,
  },

  // Lv.8 (Ch.2 Pos 3 — Medium, Chokepoint Bridge Topology Debut + Side Cooler Bypass!)
  {
    id: 8,
    chapter: 2,
    difficulty: 'medium',
    archetype: 'ribbon_sweep',
    assistBias: 0.76,
    title: '海湾独木桥',
    subtitle: '海湾木桥 · 贴着冰桶打包就能拓宽通道',
    tip: '贴着冰桶打包就能开路。点播放图标看完广告，还能多开一格。',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [AD_LOCK, 0, -9],
      [-2, 0, -2],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'] },
      { row: 3, col: 1, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
    ],
    quotas: [
      { sku: 'violet_fizz', need: 3 },
      { sku: 'berry_cake', need: 3 },
      { sku: 'blue_mojito', need: 3 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['violet_fizz', 'violet_fizz'],
        ['berry_cake', 'berry_cake'],
        ['blue_mojito', 'blue_mojito', 'violet_fizz'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['violet_fizz', 'berry_cake', 'blue_mojito'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.68, rate2: 0.78 },
      { fromPacks: 4, skus: ['violet_fizz', 'berry_cake', 'blue_mojito'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 2], rate1: 0.52, rate2: 0.62 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 819,
  },

  // Lv.9: first combination of coolers and two-stage cloches.
  {
    id: 9,
    chapter: 2,
    difficulty: 'medium',
    archetype: 'cloche_expand',
    assistBias: 0.40,
    title: '焦糖玻璃迷廊',
    subtitle: '双机制合体 · 冰桶与玻璃罩双线并进',
    tip: '贴冰桶打包同时给玻璃罩充能一箭双雕！先开 3 盒顶罩，再破中轴双层冰桶！',
    rows: 4,
    cols: 3,
    layout: [
      [3, 0, 3],
      [0, 0, 0],
      [0, -3, 0],
      [5, -2, 0],
    ],
    presets: [
      { row: 1, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 2, col: 0, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'matcha_mousse', need: 4 },
      { sku: 'rose_martini', need: 2 },
      { sku: 'choco_cupcake', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['caramel_pudding', 'caramel_pudding', 'caramel_pudding'],
        ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'],
        ['rose_martini', 'choco_cupcake', 'caramel_pudding'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['caramel_pudding', 'matcha_mousse', 'rose_martini', 'choco_cupcake'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.48, rate2: 0.58 },
      { fromPacks: 5, skus: ['caramel_pudding', 'matcha_mousse', 'rose_martini', 'choco_cupcake', 'peach_bellini'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.34, rate2: 0.48 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 901,
  },

  // Lv.10: introduce the three-layer cooler with two opening packs.
  {
    id: 10,
    chapter: 2,
    difficulty: 'medium',
    archetype: 'cloche_expand',
    assistBias: 0.60,
    title: '落日美食大满贯',
    subtitle: '玻璃罩与三层冰桶',
    tip: '首座三层重冰桶登场！先打包 3 盒揭顶角玻璃罩，再集中火力围拆中央重桶！',
    rows: 4,
    cols: 3,
    layout: [
      [3, -2, 3],
      [0, -4, 0],
      [0, 0, 0],
      [6, 0, 0],
    ],
    presets: [
      { row: 2, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 2, col: 0, items: ['blue_mojito', 'blue_mojito', 'blue_mojito'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 3 },
      { sku: 'blue_mojito', need: 4 },
      { sku: 'peach_bellini', need: 2 },
      { sku: 'choco_cupcake', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'blue_mojito'],
        ['blue_mojito', 'blue_mojito', 'blue_mojito'],
        ['choco_cupcake', 'choco_cupcake', 'peach_bellini'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'blue_mojito', 'peach_bellini', 'choco_cupcake'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 5, skus: ['rose_martini', 'blue_mojito', 'peach_bellini', 'choco_cupcake', 'violet_fizz'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.42, rate2: 0.56 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 1048,
  },

  // Lv.11: let the two new recipes shine on the opening tray, then defend the narrow center.
  {
    id: 11,
    chapter: 3,
    difficulty: 'medium',
    archetype: 'domino',
    assistBias: 0.48,
    title: '樱花茶会双响',
    subtitle: '新品登场 · 中央连消',
    tip: '先把双色盘放在正中，留出中间一列给混色盘。',
    rows: 4,
    cols: 3,
    layout: [
      [-9, 0, -9],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, -9],
    ],
    presets: [
      { row: 1, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 2, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 4 },
      { sku: 'berry_cake', need: 3 },
      { sku: 'matcha_mousse', need: 2 },
      { sku: 'peach_bellini', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'berry_cake', 'berry_cake'],
        ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'],
        ['rose_martini', 'matcha_mousse', 'berry_cake'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['rose_martini', 'berry_cake', 'matcha_mousse', 'peach_bellini'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 4, skus: ['rose_martini', 'berry_cake', 'matcha_mousse', 'peach_bellini'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.32, rate2: 0.46 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 1260,
  },

  // Lv.12 (Ch.3 Pos 2 — Easy ZERO-RNG SET-PIECE #1! Exact 6-move brain-teaser verified by Exact Solver!)
  {
    id: 12,
    chapter: 3,
    difficulty: 'easy',
    archetype: 'domino',
    parMoves: 6,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearBoard: true,
    title: '巧手六步绝杀',
    subtitle: '零随机残局 #1 · 6 手一气呵成清空全盘',
    tip: '零随机脑筋急转弯！把首盘双色放到正中连续引爆双响，6 步全清可随时撤回！',
    rows: 3,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 0, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 1, col: 2, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
      { row: 2, col: 1, items: ['rose_martini', 'rose_martini', 'rose_martini'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 2 },
      { sku: 'blue_mojito', need: 2 },
      { sku: 'berry_cake', need: 2 },
    ],
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'blue_mojito', 'blue_mojito'],
        ['berry_cake', 'berry_cake', 'rose_martini', 'rose_martini'],
        ['rose_martini', 'blue_mojito', 'blue_mojito'],
      ],
      [
        ['blue_mojito', 'blue_mojito', 'berry_cake', 'berry_cake'],
        ['berry_cake', 'berry_cake', 'berry_cake'],
        ['blue_mojito', 'blue_mojito', 'berry_cake'],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 1212,
  },

  // Lv.13 (Ch.3 Pos 3 — Medium, Onion-Peel Center Cooler Island!)
  {
    id: 13,
    chapter: 3,
    difficulty: 'medium',
    archetype: 'ribbon_sweep',
    assistBias: 0.38,
    title: '樱花冰桶环岛',
    subtitle: '外环剥洋葱 · 围攻中央冰桶岛',
    tip: '绕着中央三座冰桶外环贴边打包，打通中心后立刻释放大片连消空地！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -2, 0],
      [0, -3, 0],
      [0, -2, -9],
    ],
    presets: [
      { row: 0, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 2, col: 0, items: ['violet_fizz', 'violet_fizz', 'violet_fizz'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'violet_fizz', need: 3 },
      { sku: 'berry_cake', need: 3 },
      { sku: 'matcha_mousse', need: 3 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['caramel_pudding', 'caramel_pudding'],
        ['violet_fizz', 'violet_fizz', 'violet_fizz'],
        ['berry_cake', 'berry_cake', 'caramel_pudding'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['caramel_pudding', 'violet_fizz', 'berry_cake', 'matcha_mousse'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.52, rate2: 0.62 },
      { fromPacks: 4, skus: ['caramel_pudding', 'violet_fizz', 'berry_cake', 'matcha_mousse', 'blue_mojito'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.20, rate2: 0.34 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: 1365,
  },

  // Lv.14 (Ch.3 Pos 4 — Hard, Asymmetric Diagonal Corridor + Twin Cloches!)
  {
    id: 14,
    chapter: 3,
    difficulty: 'hard',
    archetype: 'cloche_expand',
    assistBias: 0.30,
    title: '斜廊玻璃秘阶',
    subtitle: '困难关 · 不对称斜廊与双档扩桌',
    tip: '先打包 3 盒揭开右上方玻璃罩，再贴着中央冰桶打包。',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 3],
      [0, -3, 0],
      [0, 0, 0],
      [6, -2, AD_LOCK],
    ],
    presets: [
      { row: 1, col: 0, items: ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 2, col: 1, items: ['choco_cupcake', 'choco_cupcake', 'choco_cupcake'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 4 },
      { sku: 'choco_cupcake', need: 3 },
      { sku: 'blue_mojito', need: 3 },
      { sku: 'rose_martini', need: 2 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['peach_bellini', 'peach_bellini'],
        ['choco_cupcake', 'choco_cupcake', 'choco_cupcake'],
        ['blue_mojito', 'blue_mojito', 'rose_martini'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['peach_bellini', 'choco_cupcake', 'blue_mojito', 'rose_martini'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 4, skus: ['peach_bellini', 'choco_cupcake', 'blue_mojito', 'rose_martini', 'matcha_mousse'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.20, rate2: 0.34 },
    ],
    tools: { smash: 2, reroll: 2, clearCol: 1 },
    seed: 1522,
  },

  // Lv.15: the heavy center cooler returns, with an extra opening pack.
  {
    id: 15,
    chapter: 3,
    difficulty: 'hard',
    archetype: 'cloche_expand',
    assistBias: 0.45,
    title: '樱花露台挑战',
    subtitle: '三层冰桶与双档玻璃罩',
    tip: '先借开局连消揭开顶角的玻璃罩，给底部留一个中转格！',
    rows: 4,
    cols: 3,
    layout: [
      [3, -3, 0],
      [0, -4, 0],
      [0, 0, 0],
      [7, -2, 0],
    ],
    presets: [
      { row: 2, col: 0, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
      { row: 2, col: 1, items: ['violet_fizz', 'violet_fizz', 'violet_fizz'] },
    ],
    quotas: [
      { sku: 'berry_cake', need: 3 },
      { sku: 'violet_fizz', need: 4 },
      { sku: 'caramel_pudding', need: 3 },
      { sku: 'matcha_mousse', need: 3 },
    ],
    clearAllBoxes: true,
    scriptedDeals: [
      [
        ['berry_cake', 'berry_cake', 'violet_fizz'],
        ['violet_fizz', 'violet_fizz', 'violet_fizz'],
        ['matcha_mousse', 'matcha_mousse', 'caramel_pudding'],
      ],
    ],
    waves: [
      { fromPacks: 0, skus: ['berry_cake', 'violet_fizz', 'caramel_pudding', 'matcha_mousse'], outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.55, rate2: 0.65 },
      { fromPacks: 4, skus: ['berry_cake', 'violet_fizz', 'caramel_pudding', 'matcha_mousse', 'rose_martini'], outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.36, rate2: 0.50 },
    ],
    tools: { smash: 2, reroll: 3, clearCol: 2 },
    seed: 1621,
  },
];

// ── 5 Additional Handcrafted Zero-RNG Set-Piece Brain-Teasers (Lv.27 / 42 / 57 / 72 / 87) ──
// Every 15 levels on Pos 2 (Easy), players get a signature "A Break While Still Playing" Aha! gem!
const EXTRA_SET_PIECES: Record<number, LevelDef> = {
  // Set-Piece #2 (Lv.27 — Ch.6 Pos 2): One Move-1 dual-pack shatters BOTH side bridge coolers simultaneously!
  27: {
    id: 27,
    chapter: 6,
    difficulty: 'easy',
    archetype: 'ribbon_sweep',
    parMoves: 6,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearAllBoxes: true,
    clearBoard: true,
    title: '焦糖钟楼 · 破冰独木桥',
    subtitle: '零随机残局 #2 · 一子双响震碎两岸冰桶',
    tip: '零随机脑筋急转弯！把首盘双色放进底排正中，一举双响震开两座冰桶！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [-9, 0, -9],
      [-2, 0, -2],
      [0, 0, 0],
    ],
    presets: [
      { row: 0, col: 1, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 3, col: 0, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
      { row: 3, col: 2, items: ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'] },
    ],
    quotas: [
      { sku: 'caramel_pudding', need: 2 },
      { sku: 'matcha_mousse', need: 2 },
      { sku: 'violet_fizz', need: 2 },
    ],
    scriptedDeals: [
      [
        ['matcha_mousse', 'matcha_mousse', 'violet_fizz', 'violet_fizz'],
        ['caramel_pudding', 'caramel_pudding', 'matcha_mousse', 'matcha_mousse'],
        ['matcha_mousse', 'matcha_mousse', 'violet_fizz', 'violet_fizz'],
      ],
      [
        ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'],
        ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'],
        ['caramel_pudding', 'caramel_pudding', 'matcha_mousse', 'matcha_mousse'],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 2727,
  },

  // Set-Piece #3 (Lv.42 — Ch.9 Pos 2): Double-pop unlocks twin cloches AND opens path to shatter the bottom cooler!
  42: {
    id: 42,
    chapter: 9,
    difficulty: 'easy',
    archetype: 'cloche_expand',
    parMoves: 6,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearAllBoxes: true,
    clearBoard: true,
    title: '星月露台 · 揭罩连环计',
    subtitle: '零随机残局 #3 · 先双响揭罩再破冰清台',
    tip: '零随机脑筋急转弯！首手双响瞬间揭开双玻璃罩，6 步巧解清台！',
    rows: 4,
    cols: 3,
    layout: [
      [2, 0, 2],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 1, col: 0, items: ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'] },
      { row: 1, col: 2, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 2, col: 0, items: ['choco_cupcake', 'choco_cupcake', 'choco_cupcake', 'choco_cupcake'] },
    ],
    quotas: [
      { sku: 'peach_bellini', need: 2 },
      { sku: 'blue_mojito', need: 2 },
      { sku: 'choco_cupcake', need: 2 },
    ],
    scriptedDeals: [
      [
        ['peach_bellini', 'peach_bellini', 'blue_mojito', 'blue_mojito'],
        ['choco_cupcake', 'choco_cupcake', 'peach_bellini', 'peach_bellini'],
        ['blue_mojito', 'blue_mojito', 'choco_cupcake', 'choco_cupcake'],
      ],
      [
        ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'],
        ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'],
        ['choco_cupcake', 'choco_cupcake', 'choco_cupcake', 'choco_cupcake'],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 4242,
  },

  // Set-Piece #4 (Lv.57 — Ch.12 Pos 2): Four-flavor Twin Double-Pop Symphony!
  57: {
    id: 57,
    chapter: 12,
    difficulty: 'easy',
    archetype: 'domino',
    parMoves: 5,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearBoard: true,
    title: '草莓庄园 · 五步四连响',
    subtitle: '零随机残局 #4 · 两手连续引爆四杯连锁',
    tip: '零随机脑筋急转弯！把两盘双色依次送入中轴上下位，连爆四杯 5 步清台！',
    rows: 4,
    cols: 3,
    layout: [
      [-9, 0, -9],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    presets: [
      { row: 1, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 2, items: ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'] },
      { row: 2, col: 0, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
      { row: 2, col: 2, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 2 },
      { sku: 'berry_cake', need: 2 },
      { sku: 'matcha_mousse', need: 1 },
      { sku: 'caramel_pudding', need: 1 },
    ],
    scriptedDeals: [
      [
        ['rose_martini', 'rose_martini', 'berry_cake', 'berry_cake'],
        ['matcha_mousse', 'matcha_mousse', 'caramel_pudding', 'caramel_pudding'],
        ['rose_martini', 'rose_martini', 'berry_cake', 'berry_cake'],
      ],
      [
        ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'],
        ['berry_cake', 'berry_cake', 'berry_cake', 'berry_cake'],
        [],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 5757,
  },

  // Set-Piece #5 (Lv.72 — Ch.15 Pos 2): One single corner double-pop shatters a 2-LAYER center cooler & unlocks twin cloches!
  72: {
    id: 72,
    chapter: 15,
    difficulty: 'easy',
    archetype: 'ribbon_sweep',
    parMoves: 6,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearAllBoxes: true,
    clearBoard: true,
    title: '云朵书屋 · 一子破双层',
    subtitle: '零随机残局 #5 · 巧落转角瞬破双层冰桶',
    tip: '零随机脑筋急转弯！把首盘落到左下方转角格，一举双响瞬碎中央双层冰桶！',
    rows: 4,
    cols: 3,
    layout: [
      [0, 0, 0],
      [0, -3, 0],
      [0, 0, 0],
      [2, 0, 2],
    ],
    presets: [
      { row: 0, col: 1, items: ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'] },
      { row: 1, col: 0, items: ['blue_mojito', 'blue_mojito', 'blue_mojito', 'blue_mojito'] },
      { row: 2, col: 1, items: ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'] },
    ],
    quotas: [
      { sku: 'violet_fizz', need: 2 },
      { sku: 'blue_mojito', need: 2 },
      { sku: 'peach_bellini', need: 2 },
    ],
    scriptedDeals: [
      [
        ['blue_mojito', 'blue_mojito', 'peach_bellini', 'peach_bellini'],
        ['violet_fizz', 'violet_fizz', 'blue_mojito', 'blue_mojito'],
        ['blue_mojito', 'blue_mojito', 'peach_bellini', 'peach_bellini'],
      ],
      [
        ['violet_fizz', 'violet_fizz', 'violet_fizz', 'violet_fizz'],
        ['peach_bellini', 'peach_bellini', 'peach_bellini', 'peach_bellini'],
        ['blue_mojito', 'blue_mojito', 'violet_fizz', 'violet_fizz'],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 7272,
  },

  // Set-Piece #6 (Lv.87 — Ch.18 Pos 2): Grand 7-move Finale Brain-Teaser! 2-layer + 1-layer cooler + twin cloches + 7 packs!
  87: {
    id: 87,
    chapter: 18,
    difficulty: 'easy',
    archetype: 'domino',
    parMoves: 7,
    assistBias: 0,
    isPuzzleSetPiece: true,
    strictScript: true,
    clearAllBoxes: true,
    clearBoard: true,
    title: '珍珠灯塔 · 大师七步清台',
    subtitle: '零随机残局 #6 · 终极连锁 7 步清空全盘',
    tip: '终极零随机残局！先双响瞬碎双层冰桶再趁势打通顶桶，7 步完美清台！',
    rows: 4,
    cols: 3,
    layout: [
      [0, -2, 0],
      [0, -3, 0],
      [0, 0, 0],
      [2, 0, 2],
    ],
    presets: [
      { row: 0, col: 2, items: ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'] },
      { row: 1, col: 0, items: ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'] },
      { row: 2, col: 2, items: ['matcha_mousse', 'matcha_mousse', 'matcha_mousse', 'matcha_mousse'] },
      { row: 2, col: 1, items: ['choco_cupcake', 'choco_cupcake', 'choco_cupcake', 'choco_cupcake'] },
    ],
    quotas: [
      { sku: 'rose_martini', need: 2 },
      { sku: 'caramel_pudding', need: 2 },
      { sku: 'matcha_mousse', need: 2 },
      { sku: 'choco_cupcake', need: 1 },
    ],
    scriptedDeals: [
      [
        ['caramel_pudding', 'caramel_pudding', 'choco_cupcake', 'choco_cupcake'],
        ['rose_martini', 'rose_martini', 'matcha_mousse', 'matcha_mousse'],
        ['rose_martini', 'rose_martini', 'caramel_pudding', 'caramel_pudding'],
      ],
      [
        ['rose_martini', 'rose_martini', 'rose_martini', 'rose_martini'],
        ['caramel_pudding', 'caramel_pudding', 'caramel_pudding', 'caramel_pudding'],
        ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'],
      ],
      [
        ['matcha_mousse', 'matcha_mousse', 'matcha_mousse'],
        [],
        [],
      ],
    ],
    tools: { smash: 0, reroll: 0, clearCol: 0 },
    seed: 8787,
  },
};

// ── 30 Curated Single-Component Board Silhouettes (Zero Isolated Cells, High Topological Variety!) ──
interface LayoutTemplate {
  name: string;
  grid: number[][];
  presetSpots: Array<[number, number]>;
  /** Optional center spot for Domino Opener double-pack drop (with orthogonal neighbors!) */
  dominoCenter?: [number, number];
  /** Optional Domino neighbor offsets relative to dominoCenter (defaults to left/right [0,-1] & [0,1]) */
  dominoPair?: [[number, number], [number, number]];
}

// 8 Breezy Easy Silhouettes (4×3, 7–11 open cells — relief dips, cross hubs, domino openers & diagonal terraces)
const EASY_TEMPLATES: readonly LayoutTemplate[] = [
  {
    name: 'Open Terrace Hub',
    grid: [
      [0, 0, 0],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
  {
    name: 'Twin Cloche Balcony',
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
  {
    name: 'Shell Cross Island',
    grid: [
      [-9, 0, -9],
      [0, 0, 0],
      [0, 0, 0],
      [-9, 0, -9],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
  {
    name: 'Diagonal Sun Lounge',
    grid: [
      [-9, 0, 0],
      [0, 0, 0],
      [0, -2, 0],
      [0, 0, -9],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
  {
    name: 'Winged Cloche Deck',
    grid: [
      [101, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 101],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
  {
    name: 'Central Cove Arch',
    grid: [
      [0, 0, 0],
      [0, -2, 0],
      [0, -9, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
  {
    name: 'Twin Side Coolers',
    grid: [
      [0, 0, 0],
      [-2, 0, 0],
      [0, 0, -2],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [2, 1]],
    dominoCenter: [1, 1],
    dominoPair: [[-1, 0], [1, 0]],
  },
  {
    name: 'Corner Cloche Breeze',
    grid: [
      [0, -2, 0],
      [0, 0, 0],
      [101, 0, 101],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [1, 2]],
    dominoCenter: [1, 1],
  },
];

// 6 Engaging Medium Silhouettes (4×3, bridges, onion islands, cloche cocoons — F ≈ 5..7)
const MEDIUM_TEMPLATES: readonly LayoutTemplate[] = [
  {
    name: 'Cloche Twin Towers',
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -3, 0],
      [102, -2, 0],
    ],
    presetSpots: [[1, 1], [2, 0]],
  },
  {
    name: 'Wooden Island Bridge',
    grid: [
      [0, 0, 0],
      [3, 0, 5],
      [-2, 0, -3],
      [0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 1]],
  },
  {
    name: 'Diagonal Cloche Steps',
    grid: [
      [0, 0, 101],
      [0, -3, 0],
      [0, 0, 0],
      [102, -2, 0],
    ],
    presetSpots: [[1, 0], [2, 1]],
  },
  {
    name: 'Cocoon Four-Corner',
    grid: [
      [101, 0, 101],
      [-2, 0, -2],
      [0, 0, 0],
      [0, 0, 102],
    ],
    presetSpots: [[0, 1], [2, 1]],
  },
  {
    name: 'Spine Cooler Parade',
    grid: [
      [101, -2, 0],
      [0, -3, 0],
      [0, -2, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [3, 1]],
  },
  {
    name: 'Split Pier Gateway',
    grid: [
      [101, 0, 0],
      [-2, 0, -9],
      [0, 0, 0],
      [0, -3, 102],
    ],
    presetSpots: [[0, 1], [2, 1]],
  },
];

// 6 Tactical Hard Silhouettes (4×3, 100% single-component verified, 7–8 open cells -> F = 5–6!)
const HARD_TEMPLATES: readonly LayoutTemplate[] = [
  {
    name: 'Twin Vault Corridor',
    grid: [
      [101, 0, 101],
      [0, 0, 0],
      [0, -3, 0],
      [102, -3, 0],
    ],
    presetSpots: [[1, 1], [2, 2]],
  },
  {
    name: 'Chokepoint Bridge',
    grid: [
      [0, 0, 101],
      [-9, 0, -3],
      [0, 0, 0],
      [102, -3, 0],
    ],
    presetSpots: [[0, 1], [2, 1]],
  },
  {
    name: 'Spiral Cooler Alley',
    grid: [
      [101, -2, 0],
      [0, -3, 0],
      [0, 0, 0],
      [0, -3, 102],
    ],
    presetSpots: [[1, 0], [2, 1]],
  },
  {
    name: 'Asymmetric Vault',
    grid: [
      [101, 0, 0],
      [0, 0, 0],
      [0, -3, 0],
      [102, -3, -2],
    ],
    presetSpots: [[1, 1], [2, 0]],
  },
  {
    name: 'Double Bridge Squeeze',
    grid: [
      [0, -3, 0],
      [0, -2, 0],
      [0, 0, 0],
      [101, 0, 102],
    ],
    presetSpots: [[0, 0], [2, 1]],
  },
  {
    name: 'Cloche Diamond Lock',
    grid: [
      [2, 0, 0],
      [-2, -3, 0],
      [0, 0, 0],
      [0, -2, 102],
    ],
    presetSpots: [[0, 2], [2, 1]],
  },
];

// 4 Early Super-Hard Boss Silhouettes (4×3, Ch.4–5 — 100% single-component verified, 7–8 open cells -> F = 5–6!)
const SUPER_HARD_TEMPLATES: readonly LayoutTemplate[] = [
  {
    name: 'Citadel Spine',
    grid: [
      [101, -3, 0],
      [0, -4, 0],
      [0, 0, 0],
      [102, -2, 0],
    ],
    presetSpots: [[2, 0], [2, 1]],
  },
  {
    name: 'Twin Crown Cloche',
    grid: [
      [101, 0, 102],
      [0, 0, 0],
      [0, -4, 0],
      [-2, -3, 0],
    ],
    presetSpots: [[1, 1], [2, 2]],
  },
  {
    name: 'Harbor Bottleneck Boss',
    grid: [
      [0, 0, 101],
      [0, -4, -2],
      [0, -3, 0],
      [0, 0, 0],
    ],
    presetSpots: [[0, 0], [3, 1]],
  },
  {
    name: 'Triple Tower Keep',
    grid: [
      [101, -2, 101],
      [0, -4, 0],
      [0, -3, 0],
      [0, 0, 0],
    ],
    presetSpots: [[1, 0], [3, 1]],
  },
];

// 6 Grand 4×4 Cocoon & Void Arenas (100% single-component verified, 8–9 open -> F = 6–7, Ch.6+ Boss & Ch.11+ Hard!)
const GRAND_4X4_TEMPLATES: readonly LayoutTemplate[] = [
  {
    name: 'Royal Ring Courtyard',
    grid: [
      [0, 0, 0, 101],
      [0, -3, -2, 101],
      [0, -2, -4, 102],
      [0, 0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
  {
    name: 'Twin Bridge Citadel',
    grid: [
      [101, -2, -2, 101],
      [0, 0, 0, 0],
      [-9, -4, 0, -9],
      [102, 0, 0, 0],
    ],
    presetSpots: [[1, 1], [3, 1]],
  },
  {
    name: 'Diagonal Starlight Promenade',
    grid: [
      [101, 0, 0, -9],
      [101, 0, -3, 102],
      [0, 0, -4, 0],
      [102, 0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
  {
    name: 'Grand Patisserie Cocoon',
    grid: [
      [101, 0, 0, 102],
      [101, 0, -3, 102],
      [-2, 0, -4, 0],
      [0, 0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
  {
    name: 'Crown Terrace Plaza',
    grid: [
      [-9, -3, -2, -9],
      [0, 0, 0, 0],
      [0, -4, -3, 101],
      [0, 0, 0, 102],
    ],
    presetSpots: [[1, 1], [3, 1]],
  },
  {
    name: 'Crown Colosseum Finale',
    grid: [
      [101, 0, 0, 0],
      [102, -4, -3, 0],
      [102, -3, -4, 0],
      [0, 0, 0, 0],
    ],
    presetSpots: [[0, 1], [3, 2]],
  },
];

// Keep deal seeds independent of recipe sampling so balancing a hand doesn't change the menu.
const CHAPTER_FOUR: readonly (LayoutTemplate & { targets: number; assist: number; dealSeed: number })[] = [
  {
    name: '双塔冰桶', targets: 13, assist: 0.28, dealSeed: 10197,
    grid: [[3, 0, 3], [0, 0, 0], [0, -3, 0], [6, -4, 0]],
    presetSpots: [[1, 1], [2, 2]],
  },
  {
    name: '海湾木桥', targets: 13, assist: 0.32, dealSeed: 11219,
    grid: [[0, 0, 3], [AD_LOCK, 0, -2], [0, 0, 0], [6, -3, 0]],
    presetSpots: [[0, 1], [2, 1]],
  },
  {
    name: '回廊巧思', targets: 14, assist: 0.24, dealSeed: 10533,
    grid: [[3, -3, 0], [0, -3, 0], [0, 0, 0], [0, -3, 6]],
    presetSpots: [[1, 0], [2, 1]],
  },
  {
    name: '多层冰桶', targets: 14, assist: 0.22, dealSeed: 10832,
    grid: [[3, 0, 0], [0, 0, 0], [0, -4, 0], [6, -3, -2]],
    presetSpots: [[1, 1], [2, 0]],
  },
  {
    name: '黄金满贯', targets: 15, assist: 0.20, dealSeed: 10820,
    grid: [[3, 0, 7], [0, 0, 0], [0, -4, 0], [-3, -4, 0]],
    presetSpots: [[1, 1], [2, 2]],
  },
];

// Optional seats leave at least five free spaces after the presets.
const AD_EXPANSIONS: Partial<Record<number, {
  seats: [row: number, col: number][];
  assist?: number;
}>> = {
  23: { seats: [[1, 2]] },
  28: { seats: [[3, 2]] },
  33: { seats: [[1, 2]] },
  38: { seats: [[0, 2]] },
  40: { seats: [[0, 0]] },
  43: { seats: [[0, 0]] },
  48: { seats: [[3, 2]] },
  53: { seats: [[1, 2]], assist: 0.48 },
  55: { seats: [[2, 3]] },
  59: { seats: [[2, 3]] },
  63: { seats: [[1, 2]], assist: 0.48 },
  65: { seats: [[2, 0], [2, 3]], assist: 0.22 },
  68: { seats: [[3, 0]], assist: 0.48 },
  73: { seats: [[1, 2]], assist: 0.48 },
  75: { seats: [[0, 0], [0, 3]], assist: 0.22 },
  79: { seats: [[2, 3]] },
  83: { seats: [[1, 2]], assist: 0.48 },
  85: { seats: [[0, 3], [2, 3]], assist: 0.22 },
  89: { seats: [[2, 3]] },
  93: { seats: [[1, 2]], assist: 0.48 },
  95: { seats: [[2, 0], [2, 3]], assist: 0.22 },
  99: { seats: [[2, 3]] },
};

// Each chapter from L21 has five [board index, deal seed] pairs. A null
// entry uses a scripted puzzle. Keep board rotation and deals independent
// from the recipe RNG, so a new menu never changes the solution.
const CHAPTER_BOARDS = [
  [[0, 11837], [1, 11968], [5, 12100], [0, 12241], [3, 12383]],
  [[3, 13469], null,       [2, 13782], [1, 13886], [4, 14015]],
  [[5, 15102], [4, 15232], [1, 15376], [2, 15501], [1, 15635]],
  [[6, 16733], [7, 16864], [0, 17020], [3, 17145], [2, 17278]],
  [[2, 18365], null,       [4, 18702], [4, 18767], [3, 18988]],
  [[5, 19999], [1, 20128], [3, 20263], [5, 20440], [0, 20569]],
  [[3, 21630], [6, 21760], [5, 21913], [2, 22050], [1, 22177]],
  [[7, 23262], null,       [1, 23536], [3, 23689], [2, 23880]],
  [[0, 24893], [4, 25024], [2, 25168], [0, 25288], [1, 25454]],
  [[2, 26525], [1, 26660], [0, 26795], [4, 26949], [3, 27173]],
  [[6, 28157], null,       [1, 28466], [2, 28560], [4, 28741]],
  [[3, 29789], [7, 29920], [4, 30055], [1, 30217], [0, 30343]],
  [[5, 31421], [2, 31559], [5, 31683], [4, 31841], [2, 32018]],
  [[4, 33053], null,       [3, 33322], [3, 33455], [4, 33617]],
  [[1, 34685], [6, 34817], [2, 34970], [0, 35088], [3, 35230]],
  [[5, 36317], [4, 36452], [0, 36601], [2, 36746], [5, 36843]],
] as const;

function buildCuratedLevel(id: number): LevelDef {
  // Handcrafted Zero-RNG Set-Piece Brain-Teasers at Lv.27, 42, 57, 72, 87
  if (EXTRA_SET_PIECES[id]) {
    return EXTRA_SET_PIECES[id];
  }

  const chapter = Math.floor((id - 1) / 5) + 1; // 4..20
  const pos = (id - 1) % 5;
  const pilot = chapter === 4 ? CHAPTER_FOUR[pos] : undefined;
  const expansion = AD_EXPANSIONS[id];
  const difficulty = getDifficultyForLevel(id);
  const t = (chapter - 1) / 19; // 0..1 macro progression across 20 chapters
  const seed = id * 131 + chapter * 977 + 4201;
  const rng = new Rng(seed);

  const allSkus = CLASSIC_MENU.map((s) => s.id);

  // Use grand 4×4 arenas for Ch.6+ Boss & Ch.11+ Hard (keeps 4×3 crisp for Easy/Medium & early Hard!)
  const useGrand4x4 =
    (difficulty === 'super_hard' && chapter >= 6) ||
    (difficulty === 'hard' && chapter >= 11);

  // Rotate archetypes cleanly across every chapter (never cluster identical archetypes back-to-back)
  let archetype: LevelArchetype;
  if (difficulty === 'super_hard') {
    archetype = 'boss';
  } else if (difficulty === 'easy') {
    // Pos 0 (Relief Dip) rotates order/domino; Pos 1 rotates domino/cloche_expand/order
    archetype =
      pos === 0
        ? chapter % 3 === 0
          ? 'domino'
          : 'order'
        : chapter % 2 === 1
          ? 'domino'
          : 'cloche_expand';
  } else if (difficulty === 'medium') {
    archetype = chapter % 2 === 1 ? 'ribbon_sweep' : 'cloche_expand';
  } else {
    archetype = chapter % 2 === 0 ? 'cloche_expand' : 'ribbon_sweep';
  }

  // Calibrated SKU pool sizes aligned with free buffer F (smooth Ch.6+ 4×4 scaling, zero cliff at Ch.10!):
  let poolSize: number;
  if (difficulty === 'easy') {
    poolSize = chapter >= 14 ? 4 : 3;
  } else if (difficulty === 'medium') {
    poolSize = chapter >= 10 ? 5 : 4;
  } else if (difficulty === 'hard') {
    poolSize = useGrand4x4 ? 6 : 5;
  } else {
    poolSize = useGrand4x4 ? 6 : 5;
  }
  const pool = rng.sampleUnique(allSkus, poolSize);

  // Compact, cleanly-separated sawtooth box targets (strictly Easy < Medium < Hard < Super Hard, 60-165s!):
  let totalTarget: number;
  if (pilot) {
    totalTarget = pilot.targets;
  } else if (difficulty === 'easy') {
    totalTarget = Math.round(7 + t * 2) + (pos === 1 ? 1 : 0); // 7..10 boxes
  } else if (difficulty === 'medium') {
    totalTarget = Math.round(9 + t * 2.5); // 9..11..12 boxes
  } else if (difficulty === 'hard') {
    totalTarget = Math.round(11 + t * 3); // 11..14 boxes
  } else {
    totalTarget = Math.round(13 + t * 3); // 13..16 boxes (17 on Lv.100 finale!)
    if (id === 100) totalTarget = 17;
  }

  // Keep HUD quota pill super clean (2–4 SKUs)
  const quotaKinds =
    difficulty === 'easy'
      ? Math.min(3, pool.length)
      : difficulty === 'medium'
        ? chapter >= 10
          ? 4
          : 3
        : 4;
  const quotaSkus = pool.slice(0, Math.min(quotaKinds, pool.length));
  const quotas: QuotaTarget[] = [];
  let rem = totalTarget;
  for (let i = 0; i < quotaSkus.length; i++) {
    const left = quotaSkus.length - i;
    const need = i === quotaSkus.length - 1 ? Math.max(2, rem) : Math.max(2, Math.ceil(rem / left));
    quotas.push({ sku: quotaSkus[i], need });
    rem = Math.max(0, rem - need);
  }

  // Pick curated silhouette with high diversity (avoid repeating templates in nearby chapters)
  const bank = useGrand4x4
    ? GRAND_4X4_TEMPLATES
    : difficulty === 'easy'
      ? EASY_TEMPLATES
      : difficulty === 'medium'
        ? MEDIUM_TEMPLATES
        : difficulty === 'hard'
          ? HARD_TEMPLATES
          : SUPER_HARD_TEMPLATES;

  const board = CHAPTER_BOARDS[chapter - 5]?.[pos];
  const tmpl = pilot ?? bank[board![0]];
  const rows = tmpl.grid.length;
  const cols = tmpl.grid[0].length;

  // Two-stage cloche charge thresholds aligned to Act 1 end (25-30%) & Act 2 midpoint (52-60%)!
  const clocheLo = Math.max(2, Math.min(4, Math.round(totalTarget * 0.26)));
  const clocheHi = Math.max(clocheLo + 2, Math.min(8, Math.round(totalTarget * 0.54)));

  let hasGiftBox = false;
  let totalBoxLayers = 0;
  const layout = tmpl.grid.map((row) =>
    row.map((code) => {
      if (code === 101) return clocheLo;
      if (code === 102) return clocheHi;
      if (code <= -2 && code >= -4) {
        hasGiftBox = true;
        // Scale cooler durability gently in late chapters while staying aligned with target length
        const adj = chapter >= 12 && difficulty === 'super_hard' && code === -2 ? -3 : code;
        totalBoxLayers += Math.abs(adj) - 1;
        return adj;
      }
      return code;
    }),
  );

  // Bridge boards have very few links between the two halves. Give
  // players a new route after their third pack. The wide boss boards
  // instead hold back one extra edge seat for the early game.
  if (useGrand4x4 && difficulty === 'hard') {
    if (tmpl === GRAND_4X4_TEMPLATES[2]) layout[0][3] = 3;
    if (tmpl === GRAND_4X4_TEMPLATES[4]) {
      layout[0][0] = 3;
      layout[0][3] = 7;
    }
  }
  if (useGrand4x4 && difficulty === 'super_hard') {
    if (tmpl === GRAND_4X4_TEMPLATES[0]) layout[3][3] = 4;
    if (tmpl === GRAND_4X4_TEMPLATES[3] || id === 60) layout[2][3] = 4;
  }
  if (expansion) {
    for (const [row, col] of expansion.seats) layout[row][col] = AD_LOCK;
  }
  if (archetype === 'cloche_expand' && !layout.some(row => row.some(code => code > 0))) {
    archetype = hasGiftBox ? 'ribbon_sweep' : 'order';
  }

  // Scripted 1-round Act-1 opener on EVERY curated level -> near-0% Early-Dead + immediate Hook!
  const presets: PresetTray[] = [];
  let scriptedDeals: SkuId[][][] | undefined;

  if (archetype === 'domino' && tmpl.dominoCenter) {
    const [dr, dc] = tmpl.dominoCenter;
    const [[d1r, d1c], [d2r, d2c]] = tmpl.dominoPair ?? [
      [0, -1],
      [0, 1],
    ];
    if (layout[dr + d1r]?.[dc + d1c] === 0 && layout[dr + d2r]?.[dc + d2c] === 0 && layout[dr]?.[dc] === 0) {
      const sA = quotaSkus[0];
      const sB = quotaSkus[1] ?? pool[1];
      const sC = quotaSkus[2] ?? pool[2];
      presets.push({ row: dr + d1r, col: dc + d1c, items: [sA, sA, sA, sA] });
      presets.push({ row: dr + d2r, col: dc + d2c, items: [sB, sB, sB, sB] });
      scriptedDeals = [
        [
          [sA, sA, sB, sB],
          [sC, sC, sC],
          [sA, sC, sB],
        ],
      ];
    }
  }
  if (presets.length === 0) {
    const p0Sku = quotaSkus[0];
    const p1Sku = quotaSkus[1] ?? pool[1];
    const p2Sku = quotaSkus[2] ?? pool[2] ?? p0Sku;
    for (let i = 0; i < tmpl.presetSpots.length; i++) {
      const [pr, pc] = tmpl.presetSpots[i];
      if (layout[pr]?.[pc] === 0) {
        const pSku = i === 0 ? p0Sku : p1Sku;
        presets.push({ row: pr, col: pc, items: i === 0 ? [pSku, pSku, pSku, pSku] : [pSku, pSku, pSku] });
      }
    }
    // Fair Act-1 scripted opener guarantees Move 1-3 momentum & eliminates unfair early dead-boards!
    if (presets.length >= 2) {
      scriptedDeals = [
        [
          [p0Sku, p0Sku, p1Sku],
          [p1Sku, p1Sku, p2Sku],
          [p2Sku, p2Sku, p0Sku],
        ],
      ];
    }
  }

  // True 3-Act Intra-Level Waves:
  //   Act 1 (fromPacks 0): clean, readable start (0% EarlyDead!)
  //   Act 2 (~34-38%): smooth mid-game tension buildup
  //   Act 3 (~56-62%): high-stakes endgame pushing Hard/Boss failures into Close-Fail zone (>=75% progress)!
  const waves: LevelWave[] = [];
  if (pilot) {
    // Leave one more pack of simple trays on the tighter boards before mixed trays arrive.
    const finale = id === 20;
    const mixedFrom = id === 17 || id === 19 || finale ? 5 : 4;
    waves.push(
      { fromPacks: 0, skus: pool.slice(0, 4), outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: finale ? 0.64 : 0.42, rate2: finale ? 0.74 : 0.52 },
      { fromPacks: mixedFrom, skus: pool, outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.16, rate2: 0.30 },
      { fromPacks: id === 17 || finale ? 8 : 7, skus: pool, outputNum: [9, 12], outputMax: 5, outputKind: [2, 3], rate1: 0.10, rate2: 0.22 },
    );
  } else if (difficulty === 'easy') {
    const w1Skus = pool.slice(0, Math.min(3, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [8, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.74,
      rate2: 0.82,
    });
    if (pool.length > w1Skus.length) {
      waves.push({
        fromPacks: Math.max(3, Math.floor(totalTarget * 0.48)),
        skus: pool,
        outputNum: [8, 10],
        outputMax: 4,
        outputKind: [1, 2],
        rate1: 0.68,
        rate2: 0.78,
      });
    }
  } else if (difficulty === 'medium') {
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [8, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.48,
      rate2: 0.58,
    });
    waves.push({
      fromPacks: Math.max(3, Math.floor(totalTarget * 0.36)),
      skus: pool,
      outputNum: [8, 11],
      outputMax: 4,
      outputKind: chapter >= 6 ? [1, 3] : [1, 2],
      rate1: 0.28,
      rate2: 0.42,
    });
  } else if (difficulty === 'hard') {
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    const w2Skus = pool.slice(0, Math.min(5, pool.length));
    // The narrow bridge needs one more clean pack before the mixed trays.
    const advance = !useGrand4x4 && tmpl !== HARD_TEMPLATES[1] ? 1 : 0;
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [8, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.42,
      rate2: 0.52,
    });
    waves.push({
      fromPacks: Math.max(3, Math.floor(totalTarget * 0.28)) - advance,
      skus: w2Skus,
      outputNum: [9, 11],
      outputMax: 5,
      outputKind: [1, 3],
      rate1: 0.16,
      rate2: 0.30,
    });
    waves.push({
      fromPacks: Math.max(6, Math.floor(totalTarget * 0.52)) - advance,
      skus: pool,
      outputNum: [9, 12],
      outputMax: 5,
      outputKind: [2, 3],
      rate1: 0.10,
      rate2: 0.22,
    });
  } else {
    // Super Hard Boss: fair Act-1 opener -> intense Act-2 -> thrilling 5/6-SKU Act-3 Close-Fail climax!
    const w1Skus = pool.slice(0, Math.min(4, pool.length));
    const w2Skus = pool.slice(0, Math.min(5, pool.length));
    waves.push({
      fromPacks: 0,
      skus: w1Skus,
      outputNum: [8, 10],
      outputMax: 4,
      outputKind: [1, 2],
      rate1: 0.40,
      rate2: 0.50,
    });
    waves.push({
      fromPacks: Math.max(3, Math.floor(totalTarget * 0.28)),
      skus: w2Skus,
      outputNum: [9, 12],
      outputMax: 5,
      outputKind: [1, 3],
      rate1: 0.16,
      rate2: 0.30,
    });
    waves.push({
      fromPacks: Math.max(6, Math.floor(totalTarget * 0.50)),
      skus: pool,
      outputNum: [9, 12],
      outputMax: 5,
      outputKind: chapter <= 11 && useGrand4x4 ? [2, 3] : [1, 3],
      rate1: 0.10,
      rate2: 0.22,
    });
  }

  // Strictly monotonic tier assistBias tuned per board scale (zero 4×4 Boss cliff or inversion!)
  const assistBias =
    difficulty === 'easy'
      ? 0.80
      : difficulty === 'medium'
        ? poolSize >= 5
          ? 0.42
          : 0.38
        : difficulty === 'hard'
          ? useGrand4x4
            ? 0.18
            : 0.16
          : useGrand4x4
            ? chapter <= 11
              ? 0.14
              : 0.19
            : 0.22;

  const tools: Record<ToolId, number> =
    difficulty === 'easy'
      ? { smash: 1, reroll: 2, clearCol: 1 }
      : difficulty === 'medium'
        ? { smash: 1, reroll: 2, clearCol: 1 }
        : difficulty === 'hard'
          ? { smash: 2, reroll: 2, clearCol: 1 }
          : { smash: 2, reroll: 3, clearCol: 2 };

  // Tight initial parMoves estimate (calibrated further via Tactical Bot P35/P40 telemetry in Step 5!)
  const parMoves = Math.round(totalTarget * 2.05 + totalBoxLayers * 0.45 + (difficulty === 'easy' ? 2 : 3));

  const chapterName = CHAPTER_THEMES[(chapter - 1) % CHAPTER_THEMES.length];
  const suffixes = TIER_SUFFIXES[difficulty];
  const suffix = id === 100 ? '百关大圆满' : suffixes[(chapter + pos) % suffixes.length];
  const tips = ARCHETYPE_TIPS[archetype];

  return {
    id,
    chapter,
    difficulty,
    archetype,
    parMoves,
    assistBias: expansion?.assist ?? pilot?.assist ?? assistBias,
    title: `${chapterName} · ${pilot?.name ?? suffix}`,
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
    scriptedDeals,
    waves,
    tools,
    seed: pilot?.dealSeed ?? board![1],
  };
}

// Three-star thresholds calibrated with video seats still blocked.
const CALIBRATED_PAR_MOVES: readonly number[] = [
  9, 13, 26, 24, 23, 17, 14, 21, 26, 28,
  25, 6, 28, 30, 31, 30, 29, 31, 33, 35,
  15, 16, 22, 25, 30, 16, 6, 24, 26, 32,
  17, 19, 23, 27, 32, 16, 19, 24, 27, 30,
  18, 6, 22, 26, 30, 16, 19, 23, 29, 30,
  16, 19, 23, 28, 34, 16, 5, 23, 29, 33,
  17, 19, 26, 32, 35, 17, 20, 27, 29, 35,
  16, 6, 26, 33, 32, 18, 22, 26, 29, 35,
  20, 22, 28, 32, 35, 19, 7, 26, 29, 38,
  21, 22, 26, 35, 36, 19, 22, 29, 32, 41,
];

// Apply a one-to-one recipe change only after generating the calibrated board.
function serveMenu(level: LevelDef, menuSwaps: NonNullable<LevelDef['menuSwaps']>): LevelDef {
  const dish = (id: SkuId) => menuSwaps[id] ?? id;
  return {
    ...level, menuSwaps,
    quotas: level.quotas.map(q => ({ ...q, sku: dish(q.sku) })),
    presets: level.presets?.map(p => ({ ...p, items: p.items.map(dish) })),
    scriptedDeals: level.scriptedDeals?.map(hand => hand.map(tray => tray.map(dish))),
    waves: level.waves?.map(w => ({ ...w, skus: w.skus.map(dish) })),
  };
}

function rotateMenu(level: LevelDef): LevelDef {
  const { id, quotas } = level;
  const available = NEW_MENU.filter(d => d.debut <= id);
  if (!available.length || !quotas.length || level.strictScript) return level;

  // Debut pairs get both visible order slots. Alternate later slots to keep classics in play.
  const debut = available.filter(d => d.debut === id);
  const count = Math.min(quotas.length, debut.length || Math.ceil(quotas.length / 2), available.length);
  const swaps: NonNullable<LevelDef['menuSwaps']> = {};
  for (let i = 0; i < count; i++) {
    const slot = debut.length ? i : (id + i) % quotas.length;
    swaps[quotas[slot].sku] = debut[i]?.id ?? available[(id + i) % available.length].id;
  }
  return serveMenu(level, swaps);
}

function buildAll100Levels(): LevelDef[] {
  const list: LevelDef[] = [...HANDCRAFTED_FIRST_15];
  for (let id = 16; id <= TOTAL_LEVELS; id++) {
    list.push(buildCuratedLevel(id));
  }
  for (let i = 0; i < list.length; i++) {
    const cal = CALIBRATED_PAR_MOVES[i];
    if (cal !== undefined) {
      list[i] = { ...list[i], parMoves: cal };
    }
  }
  return list.map(rotateMenu).map(level =>
    level.strictScript || level.clearBoard ? level : { ...level, goalMode: 'total' },
  );
}

export const LEVELS: readonly LevelDef[] = buildAll100Levels();

// Side orders borrow the opening layouts and deals but keep their short menus and star thresholds.
function sideOrderTemplate(id: 1 | 2 | 6): LevelDef {
  const base = LEVELS[id - 1];
  return {
    ...base,
    goalMode: 'recipe',
    quotas: base.quotas.map((q, i) => ({ ...q, need: id === 6 && i === 0 ? 3 : 2 })),
    parMoves: { 1: 7, 2: 11, 6: 14 }[id],
  };
}

/** A short, two-plate tasting. The chosen dish is always the first order. */
export function buildTastingLevel(dish: NewDish): LevelDef {
  const selected = NEW_MENU.find(d => d.id === dish)!;
  const pairing = NEW_MENU.find(d => d.debut === selected.debut && d.id !== dish)!;
  const board = serveMenu(sideOrderTemplate(1), { rose_martini: dish, berry_cake: pairing.id });
  return {
    ...board, id: 1001 + NEW_MENU.indexOf(selected), chapter: undefined, tasting: dish,
    title: '新品试做 · ' + selected.name, subtitle: selected.name + ' × ' + pairing.name,
    tip: '同款凑满 6 份打包，两种餐品各做 2 盒。', archetype: 'order',
  };
}

/** Start with a two-box welcome order, then introduce mixed trays, locks and a third dish. */
export function buildVisitLevel(visit: Visit): LevelDef {
  const { guest, number } = visit;
  const dishes = visitMenu(visit);
  const index = REGULARS.indexOf(guest);
  const base = sideOrderTemplate(number === 5 ? 6 : number === 4 ? 2 : 1);
  const board = serveMenu(base, Object.fromEntries(base.quotas.map((q, i) => [q.sku, dishes[i]])));
  // Seat each pair around an open space. Only move trays, never rotate the food.
  if (number <= 2) {
    const pairs = [[3, 5], [1, 7], [0, 2], [0, 6], [2, 8], [6, 8]];
    const seats = pairs[(index + number - 1) % pairs.length];
    board.presets?.forEach((p, i) => {
      p.row = Math.floor(seats[i] / board.cols);
      p.col = seats[i] % board.cols;
    });
  }
  if (number === 1) {
    board.quotas.forEach(q => { q.need = 1; });
    board.parMoves = 3;
  } else if (number === 3) {
    const lock = [4, 4, 3, 1, 5, 7][index];
    board.layout = base.layout.map((row, r) => row.map((_, c) => r * 3 + c === lock ? 2 : 0));
    board.presets = [
      { row: 0, col: index % 2 ? 2 : 0, items: Array(4).fill(dishes[0]) },
      { row: 2, col: index % 2 ? 0 : 2, items: Array(3).fill(dishes[1]) },
    ];
    board.quotas[0].need = 3;
    board.parMoves = 10;
  } else if (number === 4) {
    board.presets?.forEach(p => {
      for (let i = 0; i < index % 4; i++) [p.row, p.col] = [p.col, 2 - p.row];
    });
  } else if (number === 5) {
    // Keep the two preset seats and their central link free in all six finales.
    const locks = [
      [0, 2, 9, 11], [1, 10, 6, 8], [6, 8, 0, 2],
      [0, 11, 1, 10], [2, 9, 0, 11], [6, 8, 1, 10],
    ][index];
    board.layout = base.layout.map((row, r) => row.map((_, c) => {
      const slot = locks.indexOf(r * 3 + c);
      return slot < 0 ? 0 : slot < 2 ? 2 : 4;
    }));
  }
  return {
    ...board, visit,
    // Keep the last order calibrated for each guest's lock positions.
    seed: number === 5 ? [608, 646, 682, 720, 757, 794][index] : board.seed + index * 37,
    id: 1100 + index * STAMPS_PER_GIFT + number,
    chapter: undefined, archetype: 'order',
    title: GUESTS[guest].name + '的第' + number + '次来访',
    subtitle: GUESTS[guest].lines[number - 1],
    tip: '每完成一次来访就收下一颗星星，集满五颗就能收到礼物。',
  };
}

// Daily orders rotate between six boards and three distinct openings.
// Each board has twelve verified deal sequences. The calendar seed still
// selects from the entire menu, with one-to-one substitutions to keep the
// intended stack order and a reachable three-star line for every date.
const DAILY_BOARDS = [
  {
    layout: [[3, 0, 3], [0, 0, 0], [0, -2, 0], [0, -3, 0]],
    seats: [3, 5], opening: 0, par: 29,
    seeds: [10, 13, 17, 19, 21, 28, 29, 30, 34, 37, 38, 41],
  },
  {
    layout: [[0, 0, 0], [0, -3, 0], [0, -9, 0], [3, 0, 3]],
    seats: [3, 5], opening: 1, par: 29,
    seeds: [132, 133, 135, 139, 146, 156, 165, 170, 171, 172, 173, 175],
  },
  {
    layout: [[-9, 0, -9], [0, 0, 0], [0, -2, 0], [0, -3, 0]],
    seats: [3, 5], opening: 2, par: 28,
    seeds: [250, 251, 254, 256, 257, 258, 261, 270, 272, 274, 278, 280],
  },
  {
    layout: [[0, 0, 3], [0, -3, 0], [0, 0, 0], [6, -2, 0]],
    seats: [3, 7], opening: 0, par: 30,
    seeds: [370, 371, 374, 375, 379, 380, 385, 387, 391, 392, 393, 394],
  },
  {
    layout: [[0, -2, 0], [0, -3, 0], [0, 0, 0], [0, 0, 0]],
    seats: [0, 2], opening: 1, par: 29,
    seeds: [493, 494, 498, 499, 501, 504, 509, 514, 515, 516, 517, 518],
  },
  {
    layout: [[3, 0, 3], [-2, 0, -2], [0, 0, 0], [0, 0, 6]],
    seats: [6, 8], opening: 2, par: 28,
    seeds: [613, 617, 621, 625, 626, 629, 630, 633, 636, 638, 639, 640],
  },
];

export function buildRandomChallengeLevel(seed: number): LevelDef {
  const rng = new Rng(seed);
  const picked = rng.sampleUnique(SKU_LIST.map(s => s.id), 5);
  const board = rng.pick(DAILY_BOARDS);
  const pool = CLASSIC_MENU.map(s => s.id).sort().slice(0, 5);
  const [a, b, c, d] = pool;
  const openings = [
    [[a, a, b, b], [c, c, c], [d, d, c]],
    [[a, a], [b, b, b], [c, c, d, d]],
    [[a, a, b], [b, b, c], [d, c, d, d]],
  ];
  return serveMenu({
    id: 999,
    difficulty: 'medium',
    archetype: 'order',
    parMoves: board.par,
    assistBias: 0.48,
    title: '今日挑战',
    subtitle: '每日首胜双倍积分，同日重玩不重复计分',
    tip: '今天的订单不变，再来一局，试试用更少步数完成！',
    rows: 4,
    cols: 3,
    layout: board.layout.map(row => row.slice()),
    presets: board.seats.map((seat, i) => ({
      row: Math.floor(seat / 3), col: seat % 3,
      items: Array(i === 1 && board.opening !== 0 ? 3 : 4).fill(pool[i]),
    })),
    scriptedDeals: [openings[board.opening]],
    quotas: pool.slice(0, 4).map(sku => ({ sku, need: 3 })),
    clearAllBoxes: true,
    waves: [
      { fromPacks: 0, skus: pool.slice(0, 4), outputNum: [8, 10], outputMax: 4, outputKind: [1, 2], rate1: 0.54, rate2: 0.64 },
      { fromPacks: 4, skus: pool, outputNum: [8, 11], outputMax: 4, outputKind: [1, 3], rate1: 0.38, rate2: 0.50 },
    ],
    tools: { smash: 1, reroll: 2, clearCol: 1 },
    seed: rng.pick(board.seeds),
  }, Object.fromEntries(pool.map((dish, i) => [dish, picked[i]])));
}
