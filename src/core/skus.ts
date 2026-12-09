// 8 visually distinct female-oriented Cocktail & Patisserie SKUs.
// Every SKU pairs a unique color family with a unique 3D silhouette (4 translucent sloshing cocktails + 4 tactile cakes/desserts).

export type SkuId =
  | 'rose_martini'
  | 'blue_mojito'
  | 'peach_bellini'
  | 'violet_fizz'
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
  /** Subtle emissive glow tint for cocktails & sparkles */
  glowHex: string;
}

export const SKU_LIST: readonly SkuMeta[] = [
  {
    id: 'rose_martini',
    name: '红粉佳人',
    shortName: '玫瑰',
    category: 'cocktail',
    colorHex: '#ff5c8d',
    accentHex: '#ffd1e0',
    deepHex: '#c8245c',
    glowHex: '#ff7ba4',
  },
  {
    id: 'blue_mojito',
    name: '海盐莫吉托',
    shortName: '海盐',
    category: 'cocktail',
    colorHex: '#2fc5f0',
    accentHex: '#c4f5ff',
    deepHex: '#0c7eb0',
    glowHex: '#5ee0ff',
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
    id: 'violet_fizz',
    name: '紫罗兰气泡',
    shortName: '紫罗兰',
    category: 'cocktail',
    colorHex: '#9c6bff',
    accentHex: '#e6d6ff',
    deepHex: '#5b2ec4',
    glowHex: '#b994ff',
  },
  {
    id: 'peach_bellini',
    name: '蜜桃贝里尼',
    shortName: '蜜桃',
    category: 'cocktail',
    colorHex: '#ff8c47',
    accentHex: '#ffe0c4',
    deepHex: '#cc4e14',
    glowHex: '#ffad75',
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
