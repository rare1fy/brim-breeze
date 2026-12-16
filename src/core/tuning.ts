// Live Difficulty Tuning Core (pure logic, zero DOM/Three.js).
// Transforms any base LevelDef non-destructively using on-page designer parameters & presets.

import { CLASSIC_MENU, SKU_LIST, type SkuId } from './skus';
import { AD_LOCK } from './types';
import type { DifficultyTier, DifficultyTuning, LevelDef, LevelWave } from './types';

export const DEFAULT_TUNING: DifficultyTuning = {
  targetScale: 1.0,
  skuDelta: 0,
  boardMode: 'auto',
  assistPercent: -1,
  mixShift: 0,
  obstacleMode: 'normal',
  toolMode: 'normal',
};

export interface TuningPreset {
  id: string;
  label: string;
  desc: string;
  tuning: DifficultyTuning;
}

export const TUNING_PRESETS: readonly TuningPreset[] = typeof __DEV__ !== 'undefined' && !__DEV__ ? [] : [
  {
    id: 'standard',
    label: '标准原版',
    desc: '第3关初考 · 第8关起逐步加难',
    tuning: { ...DEFAULT_TUNING },
  },
  {
    id: 'cozy',
    label: '轻松解压',
    desc: '目标缩减 · 发牌友好 · 道具充裕',
    tuning: {
      targetScale: 0.7,
      skuDelta: -1,
      boardMode: 'auto',
      assistPercent: 85,
      mixShift: -25,
      obstacleMode: 'light',
      toolMode: 'generous',
    },
  },
  {
    id: 'hardcore',
    label: '硬核烧脑',
    desc: '多口味混装 · 低辅助 · 重障碍',
    tuning: {
      targetScale: 1.3,
      skuDelta: 1,
      boardMode: 'auto',
      assistPercent: 10,
      mixShift: 25,
      obstacleMode: 'heavy',
      toolMode: 'none',
    },
  },
  {
    id: 'quick',
    label: '速通试玩',
    desc: '半数箱数 · 快速体验多关节奏',
    tuning: {
      targetScale: 0.5,
      skuDelta: 0,
      boardMode: 'auto',
      assistPercent: 75,
      mixShift: -15,
      obstacleMode: 'light',
      toolMode: 'normal',
    },
  },
];

export const DIFFICULTY_META: Record<
  DifficultyTier,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  easy: {
    label: '简单',
    short: '简',
    color: '#2d936c',
    bg: '#e2f7ee',
    border: '#7bd0ae',
  },
  medium: {
    label: '中等',
    short: '中',
    color: '#b8721a',
    bg: '#fdf1d6',
    border: '#e5b563',
  },
  hard: {
    label: '困难',
    short: '难',
    color: '#c84b36',
    bg: '#fde6df',
    border: '#ea8f7c',
  },
  super_hard: {
    label: '极难',
    short: '极',
    color: '#8f3985',
    bg: '#f8e2f6',
    border: '#cb7ec2',
  },
};

export function isTuningDefault(t: DifficultyTuning): boolean {
  return (
    Math.abs(t.targetScale - 1.0) < 0.001 &&
    t.skuDelta === 0 &&
    t.boardMode === 'auto' &&
    t.assistPercent === -1 &&
    t.mixShift === 0 &&
    t.obstacleMode === 'normal' &&
    t.toolMode === 'normal'
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function resizeLayout(
  src: number[][],
  targetRows: number,
  targetCols: number,
): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < targetRows; r++) {
    const row: number[] = [];
    for (let c = 0; c < targetCols; c++) {
      if (r < src.length && c < src[r].length) {
        row.push(src[r][c]);
      } else {
        row.push(0);
      }
    }
    out.push(row);
  }
  // Ensure at least 6 open playable cells so the board is never clogged
  let open = 0;
  for (const row of out) for (const v of row) if (v === 0) open++;
  if (open < 6) {
    for (let r = out.length - 1; r >= 0 && open < 6; r--) {
      for (let c = 0; c < out[r].length && open < 6; c++) {
        if (out[r][c] !== 0) {
          out[r][c] = 0;
          open++;
        }
      }
    }
  }
  return out;
}

function applyObstacleMode(
  layout: number[][],
  mode: DifficultyTuning['obstacleMode'],
  totalTargets: number,
): number[][] {
  const out = layout.map((r) => r.slice());
  if (mode === 'normal') return out;

  if (mode === 'none') {
    for (let r = 0; r < out.length; r++) {
      for (let c = 0; c < out[r].length; c++) {
        if (out[r][c] !== -9) out[r][c] = 0;
      }
    }
    return out;
  }

  if (mode === 'light') {
    let boxSeen = 0;
    for (let r = 0; r < out.length; r++) {
      for (let c = 0; c < out[r].length; c++) {
        const v = out[r][c];
        if (v === AD_LOCK) {
          out[r][c] = 0;
        } else if (v <= -2 && v >= -4) {
          boxSeen++;
          out[r][c] = boxSeen % 2 === 0 ? 0 : Math.min(-2, v + 1);
        } else if (v > 0) {
          out[r][c] = Math.max(1, Math.floor(v * 0.5));
        }
      }
    }
    return out;
  }

  // 'heavy': deepen existing gift boxes (+1 layer up to -4) & cloches, or add a central gift box if none
  let hasObstacle = false;
  let openCount = 0;
  for (let r = 0; r < out.length; r++) {
    for (let c = 0; c < out[r].length; c++) {
      const v = out[r][c];
      if (v === 0) openCount++;
      if (v <= -2 && v >= -4) {
        hasObstacle = true;
        out[r][c] = Math.max(-4, v - 1);
      } else if (v > 0) {
        hasObstacle = true;
        out[r][c] = Math.min(Math.max(2, totalTargets - 1), v + 2);
      }
    }
  }
  if (!hasObstacle && openCount >= 7) {
    const mr = Math.floor(out.length / 2);
    const mc = Math.floor(out[0].length / 2);
    if (out[mr]?.[mc] === 0) out[mr][mc] = -3;
  }
  return out;
}

/** Non-destructively applies live on-page DifficultyTuning parameters to any LevelDef. */
export function applyDifficultyTuning(base: LevelDef, tuning: DifficultyTuning): LevelDef {
  if (isTuningDefault(tuning) || base.strictScript || base.visit) {
    return base;
  }

  const pool = base.id === 999 ? SKU_LIST : CLASSIC_MENU;
  const allSkus = pool.map(s => base.menuSwaps?.[s.id] ?? s.id);
  const scale = clamp(tuning.targetScale, 0.5, 2.0);
  const quotas = base.quotas.map((q) => ({
    sku: q.sku,
    need: Math.max(1, Math.round(q.need * scale)),
  }));
  const totalTargets = quotas.reduce((s, q) => s + q.need, 0);

  let rows = base.rows;
  let cols = base.cols;
  let layout = base.layout.map((r) => r.slice());

  if (tuning.boardMode === '3x3') {
    rows = 3;
    cols = 3;
    layout = resizeLayout(layout, 3, 3);
  } else if (tuning.boardMode === '4x3') {
    rows = 4;
    cols = 3;
    layout = resizeLayout(layout, 4, 3);
  } else if (tuning.boardMode === '4x4') {
    rows = 4;
    cols = 4;
    layout = resizeLayout(layout, 4, 4);
  }

  layout = applyObstacleMode(layout, tuning.obstacleMode, Math.max(3, totalTargets));

  // Keep only presets that still sit on an open empty cell in the resized/adjusted layout
  const presets = base.presets?.filter(
    (p) => p.row < rows && p.col < cols && layout[p.row]?.[p.col] === 0,
  );

  // Check if any gift box remains after obstacleMode adjustment
  let hasGiftBox = false;
  for (const row of layout) {
    for (const v of row) {
      if (v <= -2 && v >= -4) hasGiftBox = true;
    }
  }

  const mixDelta = clamp(tuning.mixShift, -40, 40) / 100;
  const quotaSkuSet = new Set<SkuId>(quotas.map((q) => q.sku));

  const waves: LevelWave[] | undefined = base.waves?.map((w) => {
    const desiredCount = clamp(w.skus.length + tuning.skuDelta, Math.max(2, quotaSkuSet.size), Math.min(8, allSkus.length));
    let skus = w.skus.slice();
    if (skus.length < desiredCount) {
      for (const candidate of allSkus) {
        if (!skus.includes(candidate)) {
          skus.push(candidate);
          if (skus.length >= desiredCount) break;
        }
      }
    } else if (skus.length > desiredCount) {
      // Remove non-quota SKUs from the tail first so quotas always stay satisfiable
      const keep: SkuId[] = [];
      for (const s of skus) if (quotaSkuSet.has(s)) keep.push(s);
      for (const s of skus) {
        if (keep.length >= desiredCount) break;
        if (!keep.includes(s)) keep.push(s);
      }
      skus = keep;
    }

    const r1 = clamp(w.rate1 - mixDelta, 0.08, 0.94);
    const r2 = clamp(w.rate2 - mixDelta * 0.85, 0.12, 0.96);
    const maxKind =
      mixDelta >= 0.18 && skus.length >= 3
        ? Math.min(3, w.outputMax)
        : mixDelta <= -0.22
          ? Math.min(2, w.outputKind[1])
          : w.outputKind[1];

    return {
      ...w,
      fromPacks: Math.max(0, Math.round(w.fromPacks * scale)),
      skus,
      outputKind: [w.outputKind[0], Math.max(w.outputKind[0], maxKind)],
      rate1: r1,
      rate2: r2,
    };
  });

  const tools =
    tuning.toolMode === 'none'
      ? { smash: 0, reroll: 0, clearCol: 0 }
      : tuning.toolMode === 'generous'
        ? {
            smash: Math.min(9, base.tools.smash + 2),
            reroll: Math.min(9, base.tools.reroll + 2),
            clearCol: Math.min(9, base.tools.clearCol + 2),
          }
        : { ...base.tools };

  const assistBias =
    tuning.assistPercent >= 0
      ? clamp(tuning.assistPercent / 100, 0, 1)
      : (base.assistBias ?? 0.5);

  return {
    ...base,
    rows,
    cols,
    layout,
    presets,
    quotas,
    clearAllBoxes: base.clearAllBoxes && hasGiftBox,
    waves,
    tools,
    assistBias,
  };
}

export interface LevelMetricsSummary {
  difficultyLabel: string;
  totalTargets: number;
  skuCount: number;
  rows: number;
  cols: number;
  playableCells: number;
  boxCount: number;
  clocheCount: number;
  adLockCount: number;
  assistPct: number;
  pureTrayPct: number;
  toolTotal: number;
}

export function summarizeLevelMetrics(lv: LevelDef): LevelMetricsSummary {
  let playableCells = 0;
  let boxCount = 0;
  let clocheCount = 0;
  let adLockCount = 0;
  for (const row of lv.layout) {
    for (const v of row) {
      if (v === 0) playableCells++;
      else if (v === AD_LOCK) adLockCount++;
      else if (v <= -2 && v >= -4) boxCount++;
      else if (v > 0) clocheCount++;
    }
  }
  const skuSet = new Set<SkuId>();
  for (const q of lv.quotas) skuSet.add(q.sku);
  if (lv.waves) {
    for (const w of lv.waves) for (const s of w.skus) skuSet.add(s);
  }
  const lastWave = lv.waves?.[lv.waves.length - 1];
  const pureTrayPct = lastWave ? Math.round(lastWave.rate1 * 100) : 50;
  return {
    difficultyLabel: DIFFICULTY_META[lv.difficulty].label,
    totalTargets: lv.quotas.reduce((s, q) => s + q.need, 0),
    skuCount: Math.max(skuSet.size, 2),
    rows: lv.rows,
    cols: lv.cols,
    playableCells,
    boxCount,
    clocheCount,
    adLockCount,
    assistPct: Math.round((lv.assistBias ?? 0.5) * 100),
    pureTrayPct,
    toolTotal: lv.tools.smash + lv.tools.reroll + lv.tools.clearCol,
  };
}
