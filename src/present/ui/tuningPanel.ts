// Cozy Animal Crossing On-Page Difficulty & Atmosphere Tuning Panel (Web DOM only; skipped on WeChat Mini-Game).
// Docks neatly alongside the portrait phone viewport on desktop (or expands cleanly as a sheet on mobile),
// letting designers & players tweak difficulty curves, level length, SKU count, assist bias & day-cycle speed live!

import { TOTAL_LEVELS } from '../../core/levels';
import {
  DEFAULT_TUNING,
  DIFFICULTY_META,
  isTuningDefault,
  summarizeLevelMetrics,
  TUNING_PRESETS,
} from '../../core/tuning';
import type { DifficultyTuning, LevelDef } from '../../core/types';
import { HAS_DOM } from '../../platform/index';

export interface TuningPanelCallbacks {
  getTuning(): DifficultyTuning;
  getBaseLevel(): LevelDef;
  getEffectiveLevel(): LevelDef;
  getTimeCycleSpeed(): number;
  onApplyTuning(next: DifficultyTuning): void;
  onTimeCycleSpeed(speed: number): void;
  onJumpLevel(levelId: number): void;
  onReplayTutorial(): void;
}

const STYLE_CSS = `
.pp-tune-fab {
  position: fixed;
  right: 14px;
  bottom: 14px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 999px;
  border: 2.5px solid #d5ab7a;
  background: linear-gradient(180deg, #fffdf6 0%, #f9efd9 100%);
  color: #634433;
  font: 800 13px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  box-shadow: 0 8px 22px rgba(84, 62, 42, 0.22);
  cursor: pointer;
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.pp-tune-fab:hover { transform: translateY(-1px); box-shadow: 0 10px 26px rgba(84, 62, 42, 0.28); }
.pp-tune-fab:active { transform: scale(0.96); }
.pp-tune-fab .pp-dot {
  width: 8px; height: 8px; border-radius: 50%; background: #56c29f; display: inline-block;
}
.pp-tune-fab.pp-modified .pp-dot { background: #ef748e; }

.pp-tune-panel {
  position: fixed;
  right: 16px;
  top: 50%;
  transform: translateY(-50%);
  width: 286px;
  max-height: calc(100vh - 28px);
  overflow-y: auto;
  z-index: 45;
  background: #fffdf6;
  border: 3.5px solid #96d8c3;
  border-radius: 24px;
  box-shadow: 0 18px 46px rgba(68, 96, 102, 0.24), inset 0 0 0 1.5px #ead8bc;
  padding: 13px 14px 14px;
  color: #5c4030;
  font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  user-select: none;
  scrollbar-width: thin;
}
.pp-tune-panel.pp-hidden { display: none; }

@media (max-width: 879px) {
  .pp-tune-fab {
    right: 10px;
    bottom: 122px;
    padding: 5px 10px;
    font-size: 11px;
    border-width: 2px;
    opacity: 0.92;
  }
  .pp-tune-panel {
    right: 50%;
    transform: translate(50%, -50%);
    width: min(336px, calc(100vw - 24px));
    max-height: calc(100vh - 40px);
  }
}

.pp-hdr {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1.5px dashed #e7d8be;
}
.pp-title { font-size: 14.5px; font-weight: 800; color: #5b3e2e; display: flex; align-items: center; gap: 6px; }
.pp-close {
  width: 26px; height: 26px; border-radius: 50%; border: 1.5px solid #dfb98a;
  background: #fdf4e4; color: #7a5842; font-weight: 800; font-size: 13px; cursor: pointer;
}
.pp-close:hover { background: #fbe9cc; }

.pp-lv-bar {
  background: #faf2e2; border: 1.5px solid #e6d2b2; border-radius: 14px;
  padding: 8px 10px; margin-bottom: 10px;
}
.pp-lv-top {
  display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px;
}
.pp-lv-nav { display: flex; align-items: center; gap: 4px; }
.pp-mini-btn {
  padding: 3px 8px; border-radius: 9px; border: 1.5px solid #dcc098;
  background: #fffdf7; color: #674734; font-size: 11.5px; font-weight: 800; cursor: pointer;
}
.pp-mini-btn:hover { background: #f5ebd8; }
.pp-lv-input {
  width: 46px; text-align: center; padding: 3px 4px; border-radius: 8px;
  border: 1.5px solid #d8bc93; background: #ffffff; color: #5a3d2d;
  font-size: 12px; font-weight: 800;
}
.pp-badge {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px;
  border-radius: 999px; font-size: 11px; font-weight: 800; border: 1.2px solid;
}
.pp-cadence {
  display: flex; align-items: center; justify-content: space-between; gap: 3px;
  font-size: 10px; color: #8c6c56; font-weight: 700;
}
.pp-cad-step {
  flex: 1; text-align: center; padding: 2px 0; border-radius: 6px;
  background: #f1e6d2; opacity: 0.65;
}
.pp-cad-step.active { opacity: 1; outline: 1.8px solid #6b4c3b; font-weight: 800; }

.pp-presets {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-bottom: 10px;
}
.pp-preset {
  padding: 5px 2px; border-radius: 10px; border: 1.5px solid #dfcca9;
  background: #fbf5e7; color: #6d4f3d; font-size: 11px; font-weight: 800;
  cursor: pointer; text-align: center;
}
.pp-preset.active {
  background: #e2f7ee; border-color: #62c6a6; color: #267c5e;
}

.pp-row { margin-bottom: 8px; }
.pp-row-lbl {
  display: flex; justify-content: space-between; align-items: center;
  font-size: 11.5px; font-weight: 700; color: #6b4e3c; margin-bottom: 3px;
}
.pp-row-val { color: #318a6d; font-weight: 800; }
.pp-slider {
  width: 100%; accent-color: #54be9d; height: 5px; cursor: pointer;
}
.pp-seg {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
}
.pp-seg3 {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
}
.pp-seg-btn {
  padding: 4px 2px; border-radius: 8px; border: 1.4px solid #e1cfa9;
  background: #fcf7eb; color: #755642; font-size: 11px; font-weight: 700; cursor: pointer;
}
.pp-seg-btn.active {
  background: #5ec4a4; border-color: #48ad8e; color: #ffffff;
}

.pp-metrics {
  background: #f3faf6; border: 1.4px solid #b5e4d4; border-radius: 12px;
  padding: 7px 9px; margin: 9px 0 10px; font-size: 11px; line-height: 1.5; color: #3f6f60; font-weight: 700;
}

.pp-actions { display: flex; gap: 6px; margin-bottom: 7px; }
.pp-btn-primary {
  flex: 1.4; padding: 8px 10px; border-radius: 14px; border: 2px solid #fffaf0;
  background: linear-gradient(90deg, #5ec7a6, #4bb39b); color: #ffffff;
  font-size: 12.5px; font-weight: 800; cursor: pointer;
  box-shadow: 0 4px 12px rgba(74, 168, 142, 0.28);
}
.pp-btn-secondary {
  flex: 1; padding: 8px 8px; border-radius: 14px; border: 1.6px solid #d9b88e;
  background: #fbf3e2; color: #6c4d3a; font-size: 12px; font-weight: 800; cursor: pointer;
}
.pp-btn-tut {
  width: 100%; padding: 6px 10px; border-radius: 12px; border: 1.5px dashed #c8b08c;
  background: #fffaf0; color: #825f48; font-size: 11.5px; font-weight: 700; cursor: pointer;
}
.pp-btn-tut:hover { background: #f8eedc; }
`;

export class DifficultyTuningPanel {
  private readonly cb: TuningPanelCallbacks;
  private root: HTMLDivElement | null = null;
  private fab: HTMLButtonElement | null = null;
  private draft: DifficultyTuning = { ...DEFAULT_TUNING };
  private open = false;

  constructor(cb: TuningPanelCallbacks) {
    this.cb = cb;
    if (!HAS_DOM || typeof document === 'undefined') return;
    this.draft = { ...cb.getTuning() };
    // Auto-expand cleanly beside the phone viewport on wide desktops (hidden by default on narrow phones)
    this.open = typeof window !== 'undefined' && window.innerWidth >= 960;
    this.mount();
    this.sync();
  }

  isOpen(): boolean {
    return this.open;
  }

  setOpen(next: boolean): void {
    this.open = next;
    if (this.root) this.root.classList.toggle('pp-hidden', !this.open);
    if (this.open) {
      this.draft = { ...this.cb.getTuning() };
      this.sync();
    }
  }

  toggle(): void {
    this.setOpen(!this.open);
  }

  /** Cleanly hides the floating tuning FAB on narrow mobile Title Screen so CTA stays pure! */
  setFabVisible(visible: boolean): void {
    if (!this.fab) return;
    if (!visible && typeof window !== 'undefined' && window.innerWidth < 880) {
      this.fab.style.display = 'none';
    } else {
      this.fab.style.display = '';
    }
  }

  sync(): void {
    if (!this.root || !this.fab) return;
    const applied = this.cb.getTuning();
    const modified = !isTuningDefault(applied);
    this.fab.classList.toggle('pp-modified', modified);
    this.fab.innerHTML = `<span class="pp-dot"></span>${modified ? '调参中' : '难度调参'}`;
    if (!this.open) return;

    const base = this.cb.getBaseLevel();
    const eff = this.cb.getEffectiveLevel();
    const metrics = summarizeLevelMetrics(eff);
    const meta = DIFFICULTY_META[base.difficulty];
    const pos = base.id <= TOTAL_LEVELS ? (base.id - 1) % 5 : 2;
    const speed = this.cb.getTimeCycleSpeed();

    const $ = <T extends HTMLElement>(sel: string) => this.root!.querySelector<T>(sel)!;

    // Level navigator & sawtooth cadence readout
    const lvInp = $<HTMLInputElement>('[data-el="lvInput"]');
    if (document.activeElement !== lvInp) {
      lvInp.value = String(base.id <= TOTAL_LEVELS ? base.id : 1);
    }
    const badge = $('[data-el="diffBadge"]');
    badge.textContent = base.difficulty === 'super_hard' ? `👑 ${meta.label}` : meta.label;
    badge.style.color = meta.color;
    badge.style.background = meta.bg;
    badge.style.borderColor = meta.border;

    this.root.querySelectorAll<HTMLElement>('[data-cad]').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.cad) === pos);
    });

    // Presets active state
    this.root.querySelectorAll<HTMLElement>('[data-preset]').forEach((el) => {
      const p = TUNING_PRESETS.find((x) => x.id === el.dataset.preset);
      const isMatch = p ? JSON.stringify(p.tuning) === JSON.stringify(this.draft) : false;
      el.classList.toggle('active', isMatch);
    });

    // Sliders & labels
    $<HTMLInputElement>('[data-el="targetScale"]').value = String(this.draft.targetScale);
    $('[data-el="targetScaleVal"]').textContent = `${this.draft.targetScale.toFixed(1)}×`;

    $<HTMLInputElement>('[data-el="skuDelta"]').value = String(this.draft.skuDelta);
    $('[data-el="skuDeltaVal"]').textContent =
      this.draft.skuDelta === 0 ? '默认' : `${this.draft.skuDelta > 0 ? '+' : ''}${this.draft.skuDelta} 种`;

    const assistVal = this.draft.assistPercent < 0 ? Math.round((base.assistBias ?? 0.5) * 100) : this.draft.assistPercent;
    $<HTMLInputElement>('[data-el="assistPercent"]').value = String(assistVal);
    $('[data-el="assistVal"]').textContent =
      this.draft.assistPercent < 0 ? `默认 (${assistVal}%)` : `${this.draft.assistPercent}%`;

    $<HTMLInputElement>('[data-el="mixShift"]').value = String(this.draft.mixShift);
    $('[data-el="mixVal"]').textContent =
      this.draft.mixShift === 0 ? '默认' : `${this.draft.mixShift > 0 ? '+' : ''}${this.draft.mixShift}%`;

    // Segmented buttons
    this.root.querySelectorAll<HTMLElement>('[data-board]').forEach((el) => {
      el.classList.toggle('active', el.dataset.board === this.draft.boardMode);
    });
    this.root.querySelectorAll<HTMLElement>('[data-obs]').forEach((el) => {
      el.classList.toggle('active', el.dataset.obs === this.draft.obstacleMode);
    });
    this.root.querySelectorAll<HTMLElement>('[data-tool]').forEach((el) => {
      el.classList.toggle('active', el.dataset.tool === this.draft.toolMode);
    });
    this.root.querySelectorAll<HTMLElement>('[data-speed]').forEach((el) => {
      el.classList.toggle('active', Math.abs(Number(el.dataset.speed) - speed) < 0.05);
    });

    // Effective live metrics readout
    $('[data-el="metrics"]').innerHTML =
      `第 ${base.id <= TOTAL_LEVELS ? base.id : '挑战'} 关 · ${base.title}<br>` +
      `目标 <b>${metrics.totalTargets} 盒</b> · 口味 <b>${metrics.skuCount} 种</b> · 棋盘 <b>${metrics.rows}×${metrics.cols}</b><br>` +
      `发牌辅助 <b>${metrics.assistPct}%</b> · 礼盒 <b>${metrics.boxCount}</b> / 罩 <b>${metrics.clocheCount}</b> · 道具 <b>${metrics.toolTotal}</b>`;
  }

  private mount(): void {
    const style = document.createElement('style');
    style.textContent = STYLE_CSS;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'pp-tune-fab';
    fab.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    document.body.appendChild(fab);
    this.fab = fab;

    const panel = document.createElement('div');
    panel.className = `pp-tune-panel${this.open ? '' : ' pp-hidden'}`;
    panel.innerHTML = `
      <div class="pp-hdr">
        <div class="pp-title">🎛️ 关卡难度调参</div>
        <button type="button" class="pp-close" data-act="close" title="收起">✕</button>
      </div>

      <div class="pp-lv-bar">
        <div class="pp-lv-top">
          <div class="pp-lv-nav">
            <button type="button" class="pp-mini-btn" data-act="prev">◀</button>
            <input type="number" min="1" max="${TOTAL_LEVELS}" value="1" class="pp-lv-input" data-el="lvInput" />
            <span style="font-size:11px;color:#8a6a54;font-weight:700">/ ${TOTAL_LEVELS}</span>
            <button type="button" class="pp-mini-btn" data-act="next">▶</button>
          </div>
          <span class="pp-badge" data-el="diffBadge">简单</span>
        </div>
        <div class="pp-cadence">
          <span class="pp-cad-step" data-cad="0" style="color:#2d936c">1·简</span>
          <span class="pp-cad-step" data-cad="1" style="color:#2d936c">2·简</span>
          <span class="pp-cad-step" data-cad="2" style="color:#b8721a">3·中</span>
          <span class="pp-cad-step" data-cad="3" style="color:#c84b36">4·难</span>
          <span class="pp-cad-step" data-cad="4" style="color:#8f3985">5·极难</span>
        </div>
      </div>

      <div class="pp-presets">
        ${TUNING_PRESETS.map((p) => `<button type="button" class="pp-preset" data-preset="${p.id}" title="${p.desc}">${p.label}</button>`).join('')}
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>单关箱数倍率（时长）</span><span class="pp-row-val" data-el="targetScaleVal">1.0×</span></div>
        <input type="range" min="0.5" max="2.0" step="0.1" value="1.0" class="pp-slider" data-el="targetScale" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>口味种数偏移 (SKU)</span><span class="pp-row-val" data-el="skuDeltaVal">默认</span></div>
        <input type="range" min="-2" max="2" step="1" value="0" class="pp-slider" data-el="skuDelta" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>发牌智能凑对度</span><span class="pp-row-val" data-el="assistVal">默认</span></div>
        <input type="range" min="0" max="100" step="5" value="50" class="pp-slider" data-el="assistPercent" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>手牌混装复杂度</span><span class="pp-row-val" data-el="mixVal">默认</span></div>
        <input type="range" min="-40" max="40" step="5" value="0" class="pp-slider" data-el="mixShift" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>棋盘规格</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-board="auto">默认</button>
          <button type="button" class="pp-seg-btn" data-board="3x3">3×3</button>
          <button type="button" class="pp-seg-btn" data-board="4x3">4×3</button>
          <button type="button" class="pp-seg-btn" data-board="4x4">4×4</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>礼盒与玻璃罩障碍</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-obs="none">无障碍</button>
          <button type="button" class="pp-seg-btn" data-obs="light">轻度</button>
          <button type="button" class="pp-seg-btn" data-obs="normal">标准</button>
          <button type="button" class="pp-seg-btn" data-obs="heavy">加重</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>道具配置</span></div>
        <div class="pp-seg3">
          <button type="button" class="pp-seg-btn" data-tool="none">禁用</button>
          <button type="button" class="pp-seg-btn" data-tool="normal">标准</button>
          <button type="button" class="pp-seg-btn" data-tool="generous">充裕 +2</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>海岛时间光影流速</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-speed="0">静止</button>
          <button type="button" class="pp-seg-btn" data-speed="0.5">缓慢</button>
          <button type="button" class="pp-seg-btn" data-speed="1">自然</button>
          <button type="button" class="pp-seg-btn" data-speed="3">流光</button>
        </div>
      </div>

      <div class="pp-metrics" data-el="metrics"></div>

      <div class="pp-actions">
        <button type="button" class="pp-btn-primary" data-act="apply">应用并重开本关</button>
        <button type="button" class="pp-btn-secondary" data-act="reset">恢复默认</button>
      </div>
      <button type="button" class="pp-btn-tut" data-act="tutorial">✨ 重看第 1 关新手引导</button>
    `;

    // Prevent clicks inside tuning panel from bleeding into the 3D canvas
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    panel.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target as HTMLElement;
      const act = target.dataset.act;
      if (act === 'close') {
        this.setOpen(false);
        return;
      }
      if (act === 'prev') {
        const cur = this.cb.getBaseLevel().id;
        this.cb.onJumpLevel(cur > 1 && cur <= TOTAL_LEVELS ? cur - 1 : TOTAL_LEVELS);
        return;
      }
      if (act === 'next') {
        const cur = this.cb.getBaseLevel().id;
        this.cb.onJumpLevel(cur >= 1 && cur < TOTAL_LEVELS ? cur + 1 : 1);
        return;
      }
      if (act === 'apply') {
        this.cb.onApplyTuning({ ...this.draft });
        return;
      }
      if (act === 'reset') {
        this.draft = { ...DEFAULT_TUNING };
        this.cb.onApplyTuning({ ...DEFAULT_TUNING });
        return;
      }
      if (act === 'tutorial') {
        this.cb.onReplayTutorial();
        if (window.innerWidth < 880) this.setOpen(false);
        return;
      }

      if (target.dataset.preset) {
        const p = TUNING_PRESETS.find((x) => x.id === target.dataset.preset);
        if (p) {
          this.draft = { ...p.tuning };
          this.cb.onApplyTuning({ ...this.draft });
        }
        return;
      }
      if (target.dataset.board) {
        this.draft.boardMode = target.dataset.board as DifficultyTuning['boardMode'];
        this.cb.onApplyTuning({ ...this.draft });
        return;
      }
      if (target.dataset.obs) {
        this.draft.obstacleMode = target.dataset.obs as DifficultyTuning['obstacleMode'];
        this.cb.onApplyTuning({ ...this.draft });
        return;
      }
      if (target.dataset.tool) {
        this.draft.toolMode = target.dataset.tool as DifficultyTuning['toolMode'];
        this.cb.onApplyTuning({ ...this.draft });
        return;
      }
      if (target.dataset.speed !== undefined) {
        this.cb.onTimeCycleSpeed(Number(target.dataset.speed));
        this.sync();
      }
    });

    const lvInp = panel.querySelector<HTMLInputElement>('[data-el="lvInput"]')!;
    lvInp.addEventListener('change', () => {
      const n = Math.max(1, Math.min(TOTAL_LEVELS, parseInt(lvInp.value, 10) || 1));
      this.cb.onJumpLevel(n);
    });

    const bindRange = (sel: string, applyVal: (v: number) => void) => {
      const inp = panel.querySelector<HTMLInputElement>(sel)!;
      inp.addEventListener('input', () => {
        applyVal(Number(inp.value));
        this.sync();
      });
    };
    bindRange('[data-el="targetScale"]', (v) => {
      this.draft.targetScale = v;
    });
    bindRange('[data-el="skuDelta"]', (v) => {
      this.draft.skuDelta = Math.round(v);
    });
    bindRange('[data-el="assistPercent"]', (v) => {
      this.draft.assistPercent = Math.round(v);
    });
    bindRange('[data-el="mixShift"]', (v) => {
      this.draft.mixShift = Math.round(v);
    });

    document.body.appendChild(panel);
    this.root = panel;
  }
}
