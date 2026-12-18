// Development-only settings panel. WeChat uses native menus instead of the Web DOM.

import { LEVELS, TOTAL_LEVELS } from '../../core/levels';
import {
  applyDifficultyTuning,
  DEFAULT_TUNING,
  DIFFICULTY_META,
  summarizeLevelMetrics,
  TUNING_PRESETS,
} from '../../core/tuning';
import type { DifficultyTuning, LevelDef } from '../../core/types';
import { getMessages, localizedDifficulty, localizedLevelTitle } from '../../i18n/index';
import { HAS_DOM } from '../../platform/index';
import { IS_DEV_BUILD } from '../../platform/dev';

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

function adjacentLevel(current: number, step: -1 | 1): number {
  const next = current + step;
  return next >= 1 && next <= TOTAL_LEVELS ? next : step < 0 ? TOTAL_LEVELS : 1;
}

const STYLE_CSS = `
.pp-tune-panel {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(354px, calc(100vw - 24px));
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  z-index: 45;
  background: #fffdf6;
  border: 3.5px solid #96d8c3;
  border-radius: 24px;
  box-shadow: 0 0 0 100vmax rgba(44, 52, 57, 0.46), 0 18px 46px rgba(68, 96, 102, 0.24), inset 0 0 0 1.5px #ead8bc;
  padding: 13px 14px 14px;
  color: #5c4030;
  font-family: "BrimLatinRounded","BrimBreezeRounded","PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  user-select: none;
  scrollbar-width: thin;
}
.pp-tune-panel.pp-hidden { display: none; }
.pp-tune-panel button, .pp-tune-panel input { font-family: inherit; }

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
  private draft: DifficultyTuning = { ...DEFAULT_TUNING };
  private open = false;

  constructor(cb: TuningPanelCallbacks) {
    this.cb = cb;
  }

  isOpen(): boolean {
    return this.open;
  }

  setOpen(next: boolean): void {
    if (!IS_DEV_BUILD || next === this.open) return;
    this.open = next;
    if (!HAS_DOM) {
      if (next) void this.openWeChatMenu();
      return;
    }
    if (next) {
      if (!this.root) this.mount();
      this.root!.scrollTop = 0;
      this.draft = { ...this.cb.getTuning() };
      this.sync();
    }
    this.root?.classList.toggle('pp-hidden', !this.open);
  }

  private async openWeChatMenu(): Promise<void> {
    const choose = (itemList: string[]) => new Promise<number>(resolve => {
      wx.showActionSheet({
        itemList,
        success: ({ tapIndex }: { tapIndex: number }) => resolve(tapIndex),
        fail: () => resolve(-1),
      });
    });
    const tm = getMessages().tuning!;
    try {
      const action = await choose([tm.wxJump, tm.wxPrev, tm.wxNext, tm.wxPresets, tm.wxSpeed, tm.wxTutorial]);
      if (!this.open) return;
      const current = this.cb.getBaseLevel().id;
      if (action === 0) {
        const id = await new Promise<number>(resolve => {
          wx.showModal({
            title: tm.wxJump,
            editable: true,
            placeholderText: tm.wxJumpPlaceholder(TOTAL_LEVELS),
            success: ({ confirm, content }: { confirm: boolean; content?: string }) => resolve(confirm ? Number(content) : 0),
            fail: () => resolve(0),
          });
        });
        if (this.open && Number.isInteger(id) && id >= 1 && id <= TOTAL_LEVELS) this.cb.onJumpLevel(id);
      } else if (action === 1 || action === 2) {
        this.cb.onJumpLevel(adjacentLevel(current, action === 1 ? -1 : 1));
      } else if (action === 3) {
        const preset = TUNING_PRESETS[await choose(TUNING_PRESETS.map(p => tm.presets[p.id]?.label ?? p.label))];
        if (this.open && preset) this.cb.onApplyTuning({ ...preset.tuning });
      } else if (action === 4) {
        const speed = [0, 0.5, 1, 3][await choose([tm.speedStill, tm.speedSlow, tm.speedNatural, tm.speedFast])];
        if (this.open && speed !== undefined) this.cb.onTimeCycleSpeed(speed);
      } else if (action === 5) {
        this.cb.onReplayTutorial();
      }
    } catch {
      if (typeof wx !== 'undefined') wx.showToast?.({ title: tm.wxOpenFailed, icon: 'none' });
    } finally {
      this.setOpen(false);
    }
  }

  sync(): void {
    if (!this.root || !this.open) return;

    const base = this.cb.getBaseLevel();
    const preview = JSON.stringify(this.draft) !== JSON.stringify(this.cb.getTuning());
    const eff = preview ? applyDifficultyTuning(base, this.draft) : this.cb.getEffectiveLevel();
    const metrics = summarizeLevelMetrics(eff);
    const meta = DIFFICULTY_META[base.difficulty];
    const locMeta = localizedDifficulty(base.difficulty);
    const tm = getMessages().tuning!;
    const speed = this.cb.getTimeCycleSpeed();

    const $ = <T extends HTMLElement>(sel: string) => this.root!.querySelector<T>(sel)!;

    // Level navigator & current chapter
    const lvInp = $<HTMLInputElement>('[data-el="lvInput"]');
    if (document.activeElement !== lvInp) {
      lvInp.value = String(base.id <= TOTAL_LEVELS ? base.id : 1);
    }
    const badge = $('[data-el="diffBadge"]');
    badge.textContent = base.difficulty === 'super_hard' ? `👑 ${locMeta.label}` : locMeta.label;
    badge.style.color = meta.color;
    badge.style.background = meta.bg;
    badge.style.borderColor = meta.border;

    const cadence = $('.pp-cadence');
    cadence.style.display = base.id <= TOTAL_LEVELS ? 'flex' : 'none';
    if (base.id <= TOTAL_LEVELS) {
      const first = Math.floor((base.id - 1) / 5) * 5;
      cadence.querySelectorAll<HTMLElement>('.pp-cad-step').forEach((el, i) => {
        const level = LEVELS[first + i];
        const tier = DIFFICULTY_META[level.difficulty];
        const locTier = localizedDifficulty(level.difficulty);
        el.textContent = `${level.id}·${locTier.short}`;
        el.style.color = tier.color;
        el.classList.toggle('active', level.id === base.id);
      });
    }

    // Presets active state
    this.root.querySelectorAll<HTMLElement>('[data-preset]').forEach((el) => {
      const p = TUNING_PRESETS.find((x) => x.id === el.dataset.preset);
      const isMatch = p ? JSON.stringify(p.tuning) === JSON.stringify(this.draft) : false;
      el.classList.toggle('active', isMatch);
      if (p) {
        el.textContent = tm.presets[p.id]?.label ?? p.label;
        el.title = tm.presets[p.id]?.desc ?? p.desc;
      }
    });

    // Sliders & labels
    $<HTMLInputElement>('[data-el="targetScale"]').value = String(this.draft.targetScale);
    $('[data-el="targetScaleVal"]').textContent = `${this.draft.targetScale.toFixed(1)}×`;

    $<HTMLInputElement>('[data-el="skuDelta"]').value = String(this.draft.skuDelta);
    $('[data-el="skuDeltaVal"]').textContent =
      this.draft.skuDelta === 0 ? tm.defaultVal : tm.skuDeltaUnit(this.draft.skuDelta);

    const assistVal = this.draft.assistPercent < 0 ? Math.round((base.assistBias ?? 0.5) * 100) : this.draft.assistPercent;
    $<HTMLInputElement>('[data-el="assistPercent"]').value = String(assistVal);
    $('[data-el="assistVal"]').textContent =
      this.draft.assistPercent < 0 ? tm.defaultPct(assistVal) : `${this.draft.assistPercent}%`;

    $<HTMLInputElement>('[data-el="mixShift"]').value = String(this.draft.mixShift);
    $('[data-el="mixVal"]').textContent =
      this.draft.mixShift === 0 ? tm.defaultVal : `${this.draft.mixShift > 0 ? '+' : ''}${this.draft.mixShift}%`;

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
    const lvStr = base.id <= TOTAL_LEVELS ? String(base.id) : tm.challengeLabel;
    $('[data-el="metrics"]').innerHTML =
      `${preview ? tm.previewPrefix : ''}${tm.metricsLine1(lvStr, localizedLevelTitle(base))}<br>` +
      `${tm.metricsLine2(metrics.totalTargets, metrics.skuCount, metrics.rows, metrics.cols)}<br>` +
      `${tm.metricsLine3(metrics.assistPct, metrics.boxCount, metrics.clocheCount, metrics.adLockCount, metrics.toolTotal)}`;
  }

  private mount(): void {
    const style = document.createElement('style');
    style.textContent = STYLE_CSS;
    document.head.appendChild(style);

    const tm = getMessages().tuning!;
    const panel = document.createElement('div');
    panel.className = 'pp-tune-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', tm.ariaLabel);
    panel.innerHTML = `
      <div class="pp-hdr">
        <div class="pp-title">${tm.panelTitle}</div>
        <button type="button" class="pp-close" data-act="close" title="${tm.closeTitle}">✕</button>
      </div>

      <div class="pp-lv-bar">
        <div class="pp-lv-top">
          <div class="pp-lv-nav">
            <button type="button" class="pp-mini-btn" data-act="prev">◀</button>
            <input type="number" min="1" max="${TOTAL_LEVELS}" value="1" class="pp-lv-input" data-el="lvInput" />
            <span style="font-size:11px;color:#8a6a54;font-weight:700">/ ${TOTAL_LEVELS}</span>
            <button type="button" class="pp-mini-btn" data-act="next">▶</button>
          </div>
          <span class="pp-badge" data-el="diffBadge">${localizedDifficulty('easy').label}</span>
        </div>
        <div class="pp-cadence">
          ${'<span class="pp-cad-step"></span>'.repeat(5)}
        </div>
      </div>

      <div class="pp-presets">
        ${TUNING_PRESETS.map((p) => `<button type="button" class="pp-preset" data-preset="${p.id}" title="${tm.presets[p.id]?.desc ?? p.desc}">${tm.presets[p.id]?.label ?? p.label}</button>`).join('')}
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowTargetScale}</span><span class="pp-row-val" data-el="targetScaleVal">1.0×</span></div>
        <input type="range" min="0.5" max="2.0" step="0.1" value="1.0" class="pp-slider" data-el="targetScale" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowSkuDelta}</span><span class="pp-row-val" data-el="skuDeltaVal">${tm.defaultVal}</span></div>
        <input type="range" min="-2" max="2" step="1" value="0" class="pp-slider" data-el="skuDelta" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowAssist}</span><span class="pp-row-val" data-el="assistVal">${tm.defaultVal}</span></div>
        <input type="range" min="0" max="100" step="5" value="50" class="pp-slider" data-el="assistPercent" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowMix}</span><span class="pp-row-val" data-el="mixVal">${tm.defaultVal}</span></div>
        <input type="range" min="-40" max="40" step="5" value="0" class="pp-slider" data-el="mixShift" />
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowBoard}</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-board="auto">${tm.defaultVal}</button>
          <button type="button" class="pp-seg-btn" data-board="3x3">3×3</button>
          <button type="button" class="pp-seg-btn" data-board="4x3">4×3</button>
          <button type="button" class="pp-seg-btn" data-board="4x4">4×4</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowObstacles}</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-obs="none">${tm.obsNone}</button>
          <button type="button" class="pp-seg-btn" data-obs="light">${tm.obsLight}</button>
          <button type="button" class="pp-seg-btn" data-obs="normal">${tm.obsNormal}</button>
          <button type="button" class="pp-seg-btn" data-obs="heavy">${tm.obsHeavy}</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowTools}</span></div>
        <div class="pp-seg3">
          <button type="button" class="pp-seg-btn" data-tool="none">${tm.toolNone}</button>
          <button type="button" class="pp-seg-btn" data-tool="normal">${tm.toolNormal}</button>
          <button type="button" class="pp-seg-btn" data-tool="generous">${tm.toolGenerous}</button>
        </div>
      </div>

      <div class="pp-row">
        <div class="pp-row-lbl"><span>${tm.rowTimeSpeed}</span></div>
        <div class="pp-seg">
          <button type="button" class="pp-seg-btn" data-speed="0">${tm.speedStill}</button>
          <button type="button" class="pp-seg-btn" data-speed="0.5">${tm.speedSlow}</button>
          <button type="button" class="pp-seg-btn" data-speed="1">${tm.speedNatural}</button>
          <button type="button" class="pp-seg-btn" data-speed="3">${tm.speedFast}</button>
        </div>
      </div>

      <div class="pp-metrics" data-el="metrics"></div>

      <div class="pp-actions">
        <button type="button" class="pp-btn-primary" data-act="apply">${tm.btnApply}</button>
        <button type="button" class="pp-btn-secondary" data-act="reset">${tm.btnReset}</button>
      </div>
      <button type="button" class="pp-btn-tut" data-act="tutorial">${tm.btnTutorial}</button>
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
      if (act === 'prev' || act === 'next') {
        const cur = this.cb.getBaseLevel().id;
        this.setOpen(false);
        this.cb.onJumpLevel(adjacentLevel(cur, act === 'prev' ? -1 : 1));
        return;
      }
      if (act === 'apply') {
        this.setOpen(false);
        this.cb.onApplyTuning({ ...this.draft });
        return;
      }
      if (act === 'reset') {
        this.setOpen(false);
        this.draft = { ...DEFAULT_TUNING };
        this.cb.onApplyTuning({ ...DEFAULT_TUNING });
        return;
      }
      if (act === 'tutorial') {
        this.setOpen(false);
        this.cb.onReplayTutorial();
        return;
      }

      if (target.dataset.preset) {
        const p = TUNING_PRESETS.find((x) => x.id === target.dataset.preset);
        if (p) {
          this.draft = { ...p.tuning };
          this.sync();
        }
        return;
      }
      if (target.dataset.board) {
        this.draft.boardMode = target.dataset.board as DifficultyTuning['boardMode'];
        this.sync();
        return;
      }
      if (target.dataset.obs) {
        this.draft.obstacleMode = target.dataset.obs as DifficultyTuning['obstacleMode'];
        this.sync();
        return;
      }
      if (target.dataset.tool) {
        this.draft.toolMode = target.dataset.tool as DifficultyTuning['toolMode'];
        this.sync();
        return;
      }
      if (target.dataset.speed !== undefined) {
        this.cb.onTimeCycleSpeed(Number(target.dataset.speed));
        this.sync();
      }
    });

    const lvInp = panel.querySelector<HTMLInputElement>('[data-el="lvInput"]')!;
    lvInp.addEventListener('change', () => {
      if (!this.open) return;
      const n = Math.max(1, Math.min(TOTAL_LEVELS, parseInt(lvInp.value, 10) || 1));
      this.setOpen(false);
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
