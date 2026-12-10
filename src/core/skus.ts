// 12 visually distinct Sunlit Island Cocktail, Sparkling Drink & Patisserie SKUs.
// 8 crystal-clear translucent drinks/cocktails (each with a unique glass silhouette, jewel hue,
// submerged ice/fruit/straw & rising bubbles) + 4 tactile island desserts.

export type SkuId =
  | 'rose_martini'
  | 'blue_mojito'
  | 'emerald_mojito'
  | 'aperol_spritz'
  | 'peach_bellini'
  | 'violet_fizz'
  | 'mango_colada'
  | 'sakura_champagne'
  | 'berry_cake'
  | 'caramel_pudding'
  | 'matcha_mousse'
  | 'choco_cupcake';

export type SkuCategory = 'cocktail' | 'dessert';

export interface SkuMeta {
  id: SkuId;
  name: string;
  shortName: string;
  category: SkuCategory;
  /** Primary hue used for liquid / glaze / icon ring / gift box */
  colorHex: string;
  /** Secondary highlight or cream color */
  accentHex: string;
  /** Deeper shade for bottom gradient / ribbon / contrast */
  deepHex: string;
  /** Subtle luminous caustic & sparkle tint */
  glowHex: string;
}

export const SKU_LIST: readonly SkuMeta[] = [
  {
    id: 'rose_martini',
    name: '红粉佳人',
    shortName: '玫瑰',
    category: 'cocktail',
    colorHex: '#ff4f8b',
    accentHex: '#ffd1e4',
    deepHex: '#c81c5a',
    glowHex: '#ff8ab4',
  },
  {
    id: 'blue_mojito',
    name: '海盐蔚蓝特调',
    shortName: '海盐',
    category: 'cocktail',
    colorHex: '#1ec4f5',
    accentHex: '#c2f7ff',
    deepHex: '#0676b2',
    glowHex: '#6ce8ff',
  },
  {
    id: 'emerald_mojito',
    name: '青柠薄荷莫吉托',
    shortName: '青柠',
    category: 'cocktail',
    colorHex: '#24d67c',
    accentHex: '#ccfde2',
    deepHex: '#0a8a4b',
    glowHex: '#7efcb4',
  },
  {
    id: 'aperol_spritz',
    name: '日落血橙金酒',
    shortName: '血橙',
    category: 'cocktail',
    colorHex: '#ff5226',
    accentHex: '#ffd5b8',
    deepHex: '#ba1c08',
    glowHex: '#ff9668',
  },
  {
    id: 'peach_bellini',
    name: '蜜桃海风气泡',
    shortName: '蜜桃',
    category: 'cocktail',
    colorHex: '#ff9452',
    accentHex: '#ffe6cf',
    deepHex: '#d9541e',
    glowHex: '#ffc08c',
  },
  {
    id: 'violet_fizz',
    name: '紫罗兰星光饮',
    shortName: '紫罗兰',
    category: 'cocktail',
    colorHex: '#925cff',
    accentHex: '#e7d9ff',
    deepHex: '#5024ba',
    glowHex: '#c4a4ff',
  },
  {
    id: 'mango_colada',
    name: '海岛菠萝冰茶',
    shortName: '菠萝',
    category: 'cocktail',
    colorHex: '#ffc424',
    accentHex: '#fff4ba',
    deepHex: '#d97c06',
    glowHex: '#ffe478',
  },
  {
    id: 'sakura_champagne',
    name: '红宝石气泡香槟',
    shortName: '香槟',
    category: 'cocktail',
    colorHex: '#e62256',
    accentHex: '#ffc8d8',
    deepHex: '#92082e',
    glowHex: '#ff7ea4',
  },
  {
    id: 'berry_cake',
    name: '草莓奶油蛋糕',
    shortName: '草莓',
    category: 'dessert',
    colorHex: '#f5425d',
    accentHex: '#fff7ee',
    deepHex: '#b31f3b',
    glowHex: '#ff8da1',
  },
  {
    id: 'caramel_pudding',
    name: '焦糖布丁',
    shortName: '布丁',
    category: 'dessert',
    colorHex: '#f6b83b',
    accentHex: '#fff0be',
    deepHex: '#8d3f12',
    glowHex: '#ffd86b',
  },
  {
    id: 'matcha_mousse',
    name: '抹茶千层慕斯',
    shortName: '抹茶',
    category: 'dessert',
    colorHex: '#63b868',
    accentHex: '#e6f6df',
    deepHex: '#2f7238',
    glowHex: '#8be08f',
  },
  {
    id: 'choco_cupcake',
    name: '黑巧裱花杯',
    shortName: '黑巧',
    category: 'dessert',
    colorHex: '#7c4832',
    accentHex: '#f8bfd0',
    deepHex: '#432013',
    glowHex: '#d9967a',
  },
] as const;

export const SKU_BY_ID: Record<SkuId, SkuMeta> = Object.fromEntries(
  SKU_LIST.map((s) => [s.id, s]),
) as Record<SkuId, SkuMeta>;
