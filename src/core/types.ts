import type { Visit } from './regulars';
import type { SkuId } from './skus';

export const TRAY_CAPACITY = 6;
export const HAND_SIZE = 3;
export const AD_LOCK = -5;

export type ToolId = 'smash' | 'reroll' | 'clearCol';

export type DifficultyTier = 'easy' | 'medium' | 'hard' | 'super_hard';

export type LevelArchetype = 'tutorial' | 'domino' | 'order' | 'ribbon_sweep' | 'cloche_expand' | 'boss';

export interface DifficultyTuning {
  /** Multiplier on quota pack targets (0.5 .. 2.0, default 1.0) */
  targetScale: number;
  /** Offset on active SKU count (-2 .. +2, clamped to 2..8, default 0) */
  skuDelta: number;
  /** Board grid override ('auto' keeps level layout; '3x3' | '4x3' | '4x4' overrides dimensions) */
  boardMode: 'auto' | '3x3' | '4x3' | '4x4';
  /** Dealer smart-assist override: -1 = use level default, 0..100 = explicit percentage */
  assistPercent: number;
  /** Tray mixing shift (-40..+40%): positive = more mixed multi-SKU trays (harder), negative = purer trays */
  mixShift: number;
  /** Obstacle intensity ('none' | 'light' | 'normal' | 'heavy') */
  obstacleMode: 'none' | 'light' | 'normal' | 'heavy';
  /** Tool availability ('none' | 'normal' | 'generous') */
  toolMode: 'none' | 'normal' | 'generous';
}

export interface ItemUnit {
  uid: number;
  sku: SkuId;
}

export type CellKind = 'void' | 'empty' | 'placed' | 'giftbox' | 'chargelock' | 'adlock';

export interface BoardCell {
  row: number;
  col: number;
  kind: CellKind;
  /** Length-6 array of placed items when kind === 'placed' */
  slots: (ItemUnit | null)[];
  /** Remaining ribbon layers (1..3) when kind === 'giftbox' */
  boxLayers: number;
  /** Required total level packs to unlock when kind === 'chargelock' */
  needPacks: number;
}

export interface HandTray {
  index: number;
  used: boolean;
  items: ItemUnit[];
}

export interface QuotaTarget {
  sku: SkuId;
  need: number;
}

export interface LevelWave {
  /** Cumulative packs threshold at which this wave activates */
  fromPacks: number;
  skus: SkuId[];
  /** Total items across the 3 dealt trays [min, max] */
  outputNum: [number, number];
  /** Max items per single tray (1..6) */
  outputMax: number;
  /** Distinct SKU kinds per tray [min, max] */
  outputKind: [number, number];
  /** Probability of 1-kind tray when count >= 3 */
  rate1: number;
  /** Probability of 1-kind tray when count === 2 */
  rate2: number;
}

export interface PresetTray {
  row: number;
  col: number;
  items: SkuId[];
}

export interface LevelDef {
  /** Campaign recipe substitutions, keyed by original recipe, preserve calibrated deal order. */
  menuSwaps?: Partial<Record<SkuId, SkuId>>;
  /** Practice orders have no campaign or daily rewards. */
  tasting?: SkuId;
  /** Numbered return order, separate from the campaign and daily challenge. */
  visit?: Visit;
  id: number;
  title: string;
  subtitle: string;
  /** Short 1-line puzzle hint shown cleanly in header/intro */
  tip: string;
  /** Actual challenge tier used by the campaign map and level intro. */
  difficulty: DifficultyTier;
  /** Pacing archetype for rhythmic variety across the 100-level campaign */
  archetype?: LevelArchetype;
  /** Chapter number (1..20) */
  chapter?: number;
  /** Target move count for 3-star mastery rating */
  parMoves?: number;
  /** Dealer fair-assist strength (0..1; higher = more helpful bias toward active board SKUs) */
  assistBias?: number;
  rows: number;
  cols: number;
  /**
   * Grid layout codes (rows × cols):
   *  -9       = carved void (no slot)
   *  -5       = optional slot unlocked by a completed rewarded video
   *   0       = open empty slot
   *  -2/-3/-4 = ribbon gift box with 1/2/3 layers
   *  >0       = pack-charge locked slot (unlocks at N total packs)
   */
  layout: number[][];
  /** Optional pre-placed trays on the board (for tutorials & handcrafted set-piece puzzles) */
  presets?: PresetTray[];
  /** Hand-authored and special orders use the exact recipe unless explicitly marked. */
  goalMode?: 'total' | 'recipe';
  /** Distribution for dealing. A total goal needs the sum, a recipe needs each SKU. */
  quotas: QuotaTarget[];
  /** Goal: if true, all gift boxes on the board must also be unwrapped to win */
  clearAllBoxes?: boolean;
  /** Goal: if true, all placed trays on the board must be packed/cleared to win (set-piece puzzles) */
  clearBoard?: boolean;
  /** Handcrafted deterministic deal queue: each entry is up to 3 trays of SkuIds */
  scriptedDeals?: SkuId[][][];
  /** If true, running out of scripted deals without meeting goal loses the puzzle */
  strictScript?: boolean;
  /** Wave config used after scriptedDeals are exhausted (or for wave levels) */
  waves?: LevelWave[];
  /** Tool charges provided for this level */
  tools: Record<ToolId, number>;
  /** Default deterministic seed for fair wave dealing */
  seed: number;
  /** Whether this is a pure brain-teaser set-piece (highlights undo & zero randomness) */
  isPuzzleSetPiece?: boolean;
}

export interface GameSnapshot {
  rows: number;
  cols: number;
  grid: BoardCell[][];
  hand: HandTray[];
  /** Per-SKU progress stays capped for deterministic dealing, even for total goals. */
  quotaDone: Record<string, number>;
  totalPacks: number;
  boxesLeft: number;
  moves: number;
  combo: number;
  tools: Record<ToolId, number>;
  dealIndex: number;
  nextUid: number;
  rngState: number;
  status: 'playing' | 'won' | 'lost';
  lossReason: 'full' | 'out_of_deals' | null;
}

export interface TransferStep {
  uid: number;
  sku: SkuId;
  fromRow: number;
  fromCol: number;
  fromSlot: number;
  toRow: number;
  toCol: number;
  toSlot: number;
  wave: number;
}

export interface PackEvent {
  row: number;
  col: number;
  sku: SkuId;
  itemUids: number[];
  /** True only for the packs that advance this order, including in a cascade. */
  matchedQuota: boolean;
}

export interface BoxUnwrapEvent {
  row: number;
  col: number;
  prevLayers: number;
  newLayers: number;
  opened: boolean;
}

export interface ChargeUnlockEvent {
  row: number;
  col: number;
  needPacks: number;
}

export interface MoveResult {
  action: 'place' | 'smash' | 'reroll' | 'clearCol';
  placedAt?: { row: number; col: number; trayIndex: number };
  transfers: TransferStep[];
  emptiedPlates: Array<{ row: number; col: number }>;
  packedPlates: PackEvent[];
  unwrappedBoxes: BoxUnwrapEvent[];
  unlockedCharges: ChargeUnlockEvent[];
  dealtNewHand: boolean;
  comboLevel: number; // 0..3
  status: 'playing' | 'won' | 'lost';
  lossReason: 'full' | 'out_of_deals' | null;
}

export interface PreviewResult {
  valid: boolean;
  /** Individual item transfers that will happen immediately on drop */
  transfers: TransferStep[];
  /** Plates that will complete a full 6-pack */
  willPack: Array<{ row: number; col: number; sku: SkuId }>;
  /** Plates that will empty out */
  willEmpty: Array<{ row: number; col: number }>;
  /** Gift boxes that will lose a ribbon layer */
  willUnwrap: Array<{ row: number; col: number; opened: boolean }>;
  /** Charge-lock cells that will unlock */
  willUnlock: Array<{ row: number; col: number }>;
}
