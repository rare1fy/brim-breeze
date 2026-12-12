// One entry per playable recipe. Keep the original draw pool stable for calibrated boards.
export type NewDish =
  | 'nori_onigiri'
  | 'shrimp_sushi'
  | 'cheese_burger'
  | 'tomato_pizza'
  | 'blueberry_donut'
  | 'honey_pancakes'
  | 'sea_salt_sundae'
  | 'watermelon_pop';

export type SkuId =
  | 'rose_martini'
  | 'blue_mojito'
  | 'peach_bellini'
  | 'violet_fizz'
  | 'berry_cake'
  | 'caramel_pudding'
  | 'matcha_mousse'
  | 'choco_cupcake'
  | NewDish;

export type SkuCategory = 'cocktail' | 'dessert' | 'savory';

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

export const CLASSIC_MENU: readonly SkuMeta[] = [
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

export const NEW_MENU = [
  {
    id: 'nori_onigiri', name: '海苔饭团', shortName: '饭团', category: 'savory',
    colorHex: '#78ac86', accentHex: '#fffae8', deepHex: '#215450', glowHex: '#aed8ae',
    debut: 11, note: '海苔脆生生，米饭还暖着。',
  },
  {
    id: 'shrimp_sushi', name: '鲜虾寿司', shortName: '虾寿司', category: 'savory',
    colorHex: '#ff825c', accentHex: '#fff0d1', deepHex: '#b3432c', glowHex: '#ffbc89',
    debut: 11, note: '留着小尾巴，像停在米饭上的帆。',
  },
  {
    id: 'cheese_burger', name: '芝士汉堡', shortName: '汉堡', category: 'savory',
    colorHex: '#efa331', accentHex: '#ffe5a1', deepHex: '#894520', glowHex: '#ffc256',
    debut: 16, note: '芝士趁热盖上，四个角都软了。',
  },
  {
    id: 'tomato_pizza', name: '番茄披萨', shortName: '披萨', category: 'savory',
    colorHex: '#ef5635', accentHex: '#ffe98c', deepHex: '#a63619', glowHex: '#ff9562',
    debut: 16, note: '烤到饼边鼓起，撒几片嫩叶。',
  },
  {
    id: 'blueberry_donut', name: '蓝莓甜甜圈', shortName: '甜甜圈', category: 'dessert',
    colorHex: '#8666df', accentHex: '#e1d5ff', deepHex: '#493488', glowHex: '#c4acff',
    debut: 21, note: '糖衣里藏着一勺酸甜的蓝莓。',
  },
  {
    id: 'honey_pancakes', name: '蜂蜜松饼', shortName: '松饼', category: 'dessert',
    colorHex: '#e79824', accentHex: '#fff0a7', deepHex: '#9d4e19', glowHex: '#ffca51',
    debut: 21, note: '等黄油化开，让蜂蜜流到下一层。',
  },
  {
    id: 'sea_salt_sundae', name: '海盐甜筒', shortName: '甜筒', category: 'dessert',
    colorHex: '#53c8df', accentHex: '#e6fcff', deepHex: '#1769a0', glowHex: '#a1f1ff',
    debut: 31, note: '海盐只加一小撮，刚好尝到海风。',
  },
  {
    id: 'watermelon_pop', name: '西瓜冰棒', shortName: '冰棒', category: 'dessert',
    colorHex: '#ff5261', accentHex: '#dff9ac', deepHex: '#ad2742', glowHex: '#ff9b92',
    debut: 31, note: '咬一口，西瓜籽也跟着脆响。',
  },
] as const satisfies readonly (SkuMeta & { id: NewDish; debut: number; note: string })[];

export const SKU_LIST: readonly SkuMeta[] = [...CLASSIC_MENU, ...NEW_MENU];

export const SKU_BY_ID: Record<SkuId, SkuMeta> = Object.fromEntries(
  SKU_LIST.map((s) => [s.id, s]),
) as Record<SkuId, SkuMeta>;
