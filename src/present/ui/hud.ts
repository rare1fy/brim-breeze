// Animal Crossing: New Horizons (动森) Canvas2D-over-WebGL HUD (100% Web single-file & WeChat Mini-Game compatible).
// Faithfully restores the NB3-designed matte milk-cream, birch-wood & pastel-mint ACNH UI sprite kit (3-slice wooden
// cream header capsules, pastel mint vinyl music & peach restart circular badges, pillowy mint-cream tool cards,
// storybook painted tool icons, strawberry-button ribbon bow & plump butter-yellow Star Fragments) + live 3D SKU portraits!

import * as THREE from 'three';
import { UI_SPRITE_URIS, type UiSpriteId } from '../../assets/uiSprites';
import { CHAPTER_THEMES } from '../../core/levels';
import { SKU_BY_ID, type SkuId } from '../../core/skus';
import { DIFFICULTY_META } from '../../core/tuning';
import type { GameSnapshot, LevelDef, ToolId } from '../../core/types';
import { G, makeCanvas, type SafeArea } from '../../platform/index';
import type { WeatherId } from '../look/weather';

export interface HitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  payload?: any;
}

export interface TutorialOverlayState {
  active: boolean;
  text: string;
  subText?: string;
  fromPt: [number, number] | null;
  toPt: [number, number] | null;
  clock: number;
  canSkip: boolean;
}

export interface IdleHintState {
  fromPt: [number, number];
  toPt: [number, number];
  clock: number;
}

export interface HudRenderState {
  level: LevelDef;
  snap: Readonly<GameSnapshot>;
  canUndo: boolean;
  activeTool: ToolId | null;
  selectedTray: number;
  muted: boolean;
  weather: WeatherId;
  showTitle: boolean;
  titleClock: number;
  drawerOpen: boolean;
  drawerPage: number;
  completedIds: Set<number>;
  levelStars: Record<number, number>;
  totalStars: number;
  allLevels: readonly LevelDef[];
  comboToast: { text: string; alpha: number; yOff: number } | null;
  tutorial: TutorialOverlayState | null;
  idleHint: IdleHintState | null;
  lowSpaceCellPt: [number, number] | null;
  goalPopTimers: Partial<Record<SkuId, number>>;
  winAnimT: number;
  lastEarnedStars: number;
  maxComboThisLevel: number;
  mechanicTip: string | null;
}

const FONT_UI = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export class SalonHud {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private readonly quad: THREE.Mesh;

  private readonly sprites: Partial<Record<UiSpriteId, HTMLImageElement>> = {};
  private skuIcons: Record<SkuId, HTMLCanvasElement> | null = null;
  private goalChipCenters: Partial<Record<SkuId, [number, number]>> = {};
  private width = 412;
  private height = 860;
  private dpr = 1;
  private safe: SafeArea = { top: 0, bottom: 0, left: 0, right: 0 };
  private hits: HitRegion[] = [];
  private dirty = true;

  constructor() {
    this.canvas = makeCanvas(512, 512);
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    const mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    // Preload all 10 inline NB3 Animal Crossing alpha-keyed UI sprites (Web + WeChat wx.createImage safe)
    const ImgCtor = G.Image || Image;
    for (const [key, uri] of Object.entries(UI_SPRITE_URIS) as Array<[UiSpriteId, string]>) {
      try {
        const img: HTMLImageElement = new ImgCtor();
        img.onload = () => {
          this.sprites[key] = img;
          this.dirty = true;
        };
        img.src = uri;
      } catch {
        /* fallback drawn gracefully */
      }
    }
  }

  setSkuIcons(icons: Record<SkuId, HTMLCanvasElement>): void {
    this.skuIcons = icons;
    this.dirty = true;
  }

  markDirty(): void {
    this.dirty = true;
  }

  resize(w: number, h: number, dpr: number, safe: SafeArea): void {
    this.width = w;
    this.height = h;
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.safe = safe;
    const cw = Math.max(2, Math.round(w * this.dpr));
    const ch = Math.max(2, Math.round(h * this.dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.dirty = true;
  }

  hitTest(x: number, y: number): HitRegion | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const r = this.hits[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  getHits(): readonly HitRegion[] {
    return this.hits;
  }

  getGoalChipScreenPos(sku: SkuId): [number, number] | null {
    return this.goalChipCenters[sku] ?? null;
  }

  renderIfNeeded(state: HudRenderState): void {
    const hasGoalPop = Object.values(state.goalPopTimers).some((v) => (v ?? 0) > 0);
    const hasWinAnim = state.snap.status === 'won' && state.winAnimT < 1.9;
    if (
      !this.dirty &&
      !state.comboToast &&
      !state.tutorial?.active &&
      !state.showTitle &&
      !state.idleHint &&
      !state.lowSpaceCellPt &&
      !hasGoalPop &&
      !hasWinAnim
    ) {
      return;
    }
    this.dirty = false;
    this.draw(state);
    this.tex.needsUpdate = true;
  }

  /** Crisp 3-slice horizontal drawer for the NB3 ACNH milk-cream & birch-wood pill sprite! */
  private drawNb3Pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    const sp = this.sprites.pill;
    ctx.save();
    ctx.shadowColor = 'rgba(98, 72, 48, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    if (sp && sp.width > 20 && sp.height > 10) {
      const sw = sp.width;
      const sh = sp.height;
      // Preserve full rounded wooden end-cap + cute turquoise rivet cleanly with zero slice seam!
      const capSrc = Math.floor(sh * 0.72);
      const capDst = Math.min(w * 0.44, (capSrc / sh) * h);
      const midSrc = Math.max(2, sw - capSrc * 2);
      const midDst = Math.max(0, w - capDst * 2);

      ctx.drawImage(sp, 0, 0, capSrc, sh, x, y, capDst + 0.5, h);
      if (midDst > 0.5) {
        ctx.drawImage(sp, capSrc, 0, midSrc, sh, x + capDst, y, midDst + 0.5, h);
      }
      ctx.drawImage(sp, sw - capSrc, 0, capSrc, sh, x + w - capDst - 0.5, y, capDst + 0.5, h);
    } else {
      roundRectPath(ctx, x, y, w, h, h / 2);
      ctx.fillStyle = '#fffaf0';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#d4a672';
      ctx.stroke();
    }
    ctx.restore();
  }

  private draw(st: HudRenderState): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    this.hits = [];
    this.goalChipCenters = {};

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const padX = Math.max(10, Math.min(20, W * 0.028));
    const topY = this.safe.top + 8;
    const botY = H - this.safe.bottom - 12;
    const compact = W < 540;

    // ── Live-3D Title Screen Mode (transparent over sunlit animated 3D cafe!) ──
    if (st.showTitle) {
      this.drawTitleScreen(ctx, W, H, topY, botY, padX, st);
      if (st.drawerOpen) {
        this.drawLevelDrawer(ctx, W, H, st);
      }
      ctx.restore();
      return;
    }

    const goalItems: Array<{ kind: 'sku' | 'box' | 'clear'; sku?: SkuId; done: number; need: number; ok: boolean }> = [];
    for (const q of st.level.quotas) {
      const done = st.snap.quotaDone[q.sku] ?? 0;
      goalItems.push({ kind: 'sku', sku: q.sku, done, need: q.need, ok: done >= q.need });
    }
    if (st.level.clearAllBoxes) {
      goalItems.push({ kind: 'box', done: st.snap.boxesLeft, need: 0, ok: st.snap.boxesLeft === 0 });
    }
    if (st.level.clearBoard) {
      let placed = 0;
      for (const row of st.snap.grid) for (const c of row) if (c.kind === 'placed') placed++;
      goalItems.push({ kind: 'clear', done: placed, need: 0, ok: placed === 0 });
    }

    // ── 1. Unified Single-Row Top ACNH Birch-Wood & Milk-Cream Header ──
    const hdrH = 44;
    const denseGoals = goalItems.length >= 5 && compact;
    const maxHudW = Math.min(W - padX * 2, 740);
    const hdrX = (W - maxHudW) / 2;

    // Left: NB3 3-Slice Birch-Wood Level Selector Pill (`Lv.5 ▾`) with color-coded difficulty badge!
    const lvTag = st.level.id === 999 ? '挑战' : denseGoals ? `L${st.level.id}` : `Lv.${st.level.id}`;
    const diffMeta = DIFFICULTY_META[st.level.difficulty];
    const tripleDigit = st.level.id >= 100 && st.level.id !== 999;
    const lvBtnW = denseGoals
      ? (tripleDigit ? 76 : 66)
      : compact
        ? (goalItems.length >= 4 ? (tripleDigit ? 90 : 82) : (tripleDigit ? 98 : 90))
        : 184;
    this.drawNb3Pill(ctx, hdrX, topY, lvBtnW, hdrH);

    // Subtle colored difficulty indicator dot / crown on the level pill!
    ctx.save();
    const dotX = hdrX + (denseGoals ? 13 : 17);
    const dotY = topY + hdrH / 2;
    ctx.fillStyle = diffMeta.color;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = st.level.difficulty === 'super_hard' ? '#8f3985' : '#6b4c3b';
    ctx.font = `800 ${denseGoals ? 11 : 12.5}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lvTag, dotX + 7, topY + hdrH / 2 + 0.5);
    if (!compact) {
      ctx.fillStyle = diffMeta.color;
      ctx.font = `800 11px ${FONT_UI}`;
      ctx.fillText(diffMeta.label, hdrX + 74, topY + hdrH / 2 + 0.5);
      ctx.fillStyle = '#8d6852';
      ctx.font = `600 11.5px ${FONT_UI}`;
      ctx.fillText(st.level.title, hdrX + 104, topY + hdrH / 2 + 0.5, lvBtnW - 126);
    }
    ctx.restore();
    this.drawChevronDown(ctx, hdrX + lvBtnW - (denseGoals ? 14 : 18), topY + hdrH / 2, '#9a7158');
    this.hits.push({ id: 'open_levels', x: hdrX, y: topY, w: lvBtnW, h: hdrH });

    // Right: 3 Cute Matte ACNH Circular Badges (Weather/Time Switcher + Vinyl Music + Restart!)
    const rightGap = denseGoals ? 3 : 4;
    const rightBtnS = denseGoals ? 33 : 38;
    const rightBtnY = topY + (hdrH - rightBtnS) * 0.5;
    const restartX = hdrX + maxHudW - rightBtnS;
    const muteX = restartX - rightBtnS - rightGap;
    const weatherX = muteX - rightBtnS - rightGap;

    // Weather / Time-of-Day ACNH circular badge
    this.drawWeatherBadge(ctx, weatherX, rightBtnY, rightBtnS, st.weather);
    this.hits.push({ id: 'toggle_weather', x: weatherX, y: rightBtnY, w: rightBtnS, h: rightBtnS });

    ctx.save();
    ctx.shadowColor = 'rgba(98, 72, 48, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    if (st.muted) ctx.globalAlpha = 0.62;
    if (this.sprites.btn_vinyl) {
      ctx.drawImage(this.sprites.btn_vinyl, muteX, rightBtnY, rightBtnS, rightBtnS);
    } else {
      this.drawNb3Pill(ctx, muteX, rightBtnY, rightBtnS, rightBtnS);
    }
    if (st.muted) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ef6a84';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(muteX + 10, rightBtnY + 10);
      ctx.lineTo(muteX + rightBtnS - 10, rightBtnY + rightBtnS - 10);
      ctx.stroke();
    }
    ctx.restore();
    this.hits.push({ id: 'toggle_mute', x: muteX, y: rightBtnY, w: rightBtnS, h: rightBtnS });

    ctx.save();
    ctx.shadowColor = 'rgba(98, 72, 48, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    if (this.sprites.btn_restart) {
      ctx.drawImage(this.sprites.btn_restart, restartX, rightBtnY, rightBtnS, rightBtnS);
    } else {
      this.drawNb3Pill(ctx, restartX, rightBtnY, rightBtnS, rightBtnS);
    }
    ctx.restore();
    this.hits.push({ id: 'restart', x: restartX, y: rightBtnY, w: rightBtnS, h: rightBtnS });

    // Center: Unified NB3 3-Slice Birch-Wood Goal Capsule nested cleanly between left pill & 3 right badges
    const availW = weatherX - (hdrX + lvBtnW) - (denseGoals ? 4 : 6);
    const chipGap = denseGoals ? 1 : 3;
    const padInner = denseGoals ? 36 : 40;
    const idealChipW = compact ? (denseGoals ? 30 : 46) : 64;
    const maxChipW = Math.floor(
      (availW - padInner - chipGap * Math.max(0, goalItems.length - 1)) / Math.max(1, goalItems.length),
    );
    const chipW = Math.min(idealChipW, Math.max(22, maxChipW));
    const stripInnerW = goalItems.length * chipW + Math.max(0, goalItems.length - 1) * chipGap;
    const stripW = Math.min(availW, Math.max(102, stripInnerW + padInner));
    const stripX = hdrX + lvBtnW + (denseGoals ? 2 : 3) + (availW - stripW) / 2;
    this.drawNb3Pill(ctx, stripX, topY, stripW, hdrH);

    const startChipX = stripX + (stripW - stripInnerW) / 2;
    const iconSz = chipW <= 34 ? 18 : chipW <= 44 ? 22 : 27;
    const txtFont = chipW <= 34 ? 9.5 : chipW <= 44 ? 10.5 : 12;
    for (let i = 0; i < goalItems.length; i++) {
      const item = goalItems[i];
      const cx = startChipX + i * (chipW + chipGap);
      const cy = topY + 7;
      const ch = hdrH - 14;

      if (item.ok) {
        roundRectPath(ctx, cx, cy, chipW, ch, 14);
        ctx.fillStyle = 'rgba(116, 212, 168, 0.24)';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(82, 188, 142, 0.72)';
        ctx.stroke();
      }

      if (item.kind === 'sku' && item.sku) {
        const chipCx = cx + chipW * 0.5;
        const chipCy = cy + ch * 0.5;
        this.goalChipCenters[item.sku] = [chipCx, chipCy];
        const popT = st.goalPopTimers[item.sku] ?? 0;
        const popScale = popT > 0 ? 1 + Math.sin(popT * Math.PI) * 0.24 : 1;

        ctx.save();
        if (popT > 0) {
          ctx.translate(chipCx, chipCy);
          ctx.scale(popScale, popScale);
          ctx.translate(-chipCx, -chipCy);
          // Soft celebratory butter-gold glow ring on gift arrival!
          ctx.beginPath();
          ctx.arc(cx + iconSz * 0.5, chipCy, iconSz * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 222, 102, ${popT * 0.55})`;
          ctx.fill();
        }
        const icon = this.skuIcons?.[item.sku];
        if (icon) {
          ctx.drawImage(icon, cx, cy + (ch - iconSz) / 2, iconSz, iconSz);
        } else {
          ctx.fillStyle = SKU_BY_ID[item.sku].colorHex;
          ctx.beginPath();
          ctx.arc(cx + iconSz * 0.5, cy + ch / 2, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        if (item.ok) {
          this.drawCheckmark(ctx, cx + chipW - 7, cy + ch / 2, '#3ca87a');
        } else {
          ctx.fillStyle = popT > 0 ? '#d85272' : '#6b4c3b';
          ctx.font = `800 ${txtFont}px ${FONT_UI}`;
          ctx.fillText(
            chipW <= 34 ? `${item.need - item.done}` : `${item.done}/${item.need}`,
            cx + chipW - 1,
            cy + ch / 2 + 0.5,
          );
        }
        ctx.restore();
      } else if (item.kind === 'box') {
        const bowSz = chipW <= 34 ? 16 : 22;
        if (this.sprites.icon_bow) {
          ctx.drawImage(this.sprites.icon_bow, cx + 1, cy + (ch - bowSz * 0.9) / 2, bowSz, bowSz * 0.9);
        } else {
          this.drawRibbonBoxIcon(ctx, cx + 11, cy + ch / 2);
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        if (item.ok) {
          this.drawCheckmark(ctx, cx + chipW - 7, cy + ch / 2, '#3ca87a');
        } else {
          ctx.fillStyle = '#d85e7e';
          ctx.font = `800 ${txtFont}px ${FONT_UI}`;
          ctx.fillText(`×${item.done}`, cx + chipW - 1, cy + ch / 2 + 0.5);
        }
      } else {
        const stSz = chipW <= 34 ? 16 : 22;
        if (this.sprites.icon_star) {
          ctx.drawImage(this.sprites.icon_star, cx + 1, cy + (ch - stSz) / 2, stSz, stSz);
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = item.ok ? '#3ca87a' : '#8d6442';
        ctx.font = `800 ${txtFont}px ${FONT_UI}`;
        ctx.fillText(item.ok ? '已清' : '全清', cx + chipW - 2, cy + ch / 2 + 0.5);
      }
    }

    // ── 2. Bottom ACNH Pillowy Cream & Mint Tool Dock (4 Cute NB3 Storybook Tool Cards!) ──
    const toolH = 70;
    const toolY = botY - toolH;

    // Contextual 1-Line Cozy Cream Speech-Bubble Hint Banner right above bottom tool buttons
    let bannerText = '';
    let bannerAccent = false;
    if (st.activeTool === 'smash') {
      bannerText = '请点选棋盘上要敲碎的托盘或礼盒 · 再点取消';
      bannerAccent = true;
    } else if (st.activeTool === 'clearCol') {
      bannerText = '请点选棋盘上要整列清空的列 · 再点取消';
      bannerAccent = true;
    } else if (st.selectedTray >= 0) {
      bannerText = '已选中托盘 · 点击棋盘任意空位落盘';
      bannerAccent = true;
    } else if (st.lowSpaceCellPt && !st.tutorial?.active) {
      bannerText = '⚠️ 仅剩最后 1 个空位！优先凑 6 打包或使用底部道具';
      bannerAccent = true;
    } else if (st.mechanicTip) {
      bannerText = st.mechanicTip;
    } else if (st.snap.moves === 0 && !st.tutorial?.active) {
      const dm = DIFFICULTY_META[st.level.difficulty];
      bannerText =
        st.level.difficulty === 'super_hard'
          ? `👑 第 ${st.level.id} 关 · 极难 Boss · ${st.level.tip}`
          : `第 ${st.level.id} 关 (${dm.label}) · ${st.level.tip}`;
    }

    if (bannerText) {
      const bannerY = toolY - 30;
      ctx.font = `700 11px ${FONT_UI}`;
      const tw = Math.min(W - padX * 2 - 12, ctx.measureText(bannerText).width + 28);
      const bx = (W - tw) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(110, 82, 56, 0.16)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      roundRectPath(ctx, bx, bannerY, tw, 24, 12);
      ctx.fillStyle = bannerAccent ? '#f27894' : 'rgba(255, 251, 240, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = bannerAccent ? '#fff5eb' : '#96d5c0';
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = bannerAccent ? '#ffffff' : '#6b4c3b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bannerText, W / 2, bannerY + 12, tw - 18);
    }

    const toolsSpec: Array<{
      id: string;
      label: string;
      spriteId: UiSpriteId;
      count?: number;
      enabled: boolean;
      active: boolean;
    }> = [
      { id: 'tool_undo', label: '撤回', spriteId: 'icon_undo', enabled: st.canUndo && st.snap.status === 'playing', active: false },
      {
        id: 'tool_smash',
        label: '碎盘锤',
        spriteId: 'icon_hammer',
        count: st.snap.tools.smash,
        enabled: st.snap.tools.smash > 0 && st.snap.status === 'playing',
        active: st.activeTool === 'smash',
      },
      {
        id: 'tool_reroll',
        label: '换一批',
        spriteId: 'icon_reroll',
        count: st.snap.tools.reroll,
        enabled: st.snap.tools.reroll > 0 && !st.level.strictScript && st.snap.status === 'playing',
        active: false,
      },
      {
        id: 'tool_clearCol',
        label: '清整列',
        spriteId: 'icon_wand',
        count: st.snap.tools.clearCol,
        enabled: st.snap.tools.clearCol > 0 && st.snap.status === 'playing',
        active: st.activeTool === 'clearCol',
      },
    ];

    const tGap = compact ? 10 : 14;
    const tBtnW = Math.min(compact ? 84 : 94, (W - padX * 2 - tGap * 3) / 4);
    const totalToolW = tBtnW * 4 + tGap * 3;
    const startToolX = (W - totalToolW) / 2;

    for (let i = 0; i < toolsSpec.length; i++) {
      const tb = toolsSpec[i];
      const bx = startToolX + i * (tBtnW + tGap);
      const by = tb.active ? toolY - 5 : toolY;

      ctx.save();
      if (!tb.enabled && !tb.active) ctx.globalAlpha = 0.56;

      // Soft warm pastel mint-honey selection ring behind active tool button
      if (tb.active) {
        ctx.save();
        ctx.shadowColor = 'rgba(242, 120, 148, 0.45)';
        ctx.shadowBlur = 12;
        roundRectPath(ctx, bx - 3, by - 3, tBtnW + 6, toolH + 6, 20);
        ctx.strokeStyle = '#f27894';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // Pillowy NB3 ACNH Cream & Pastel-Mint Rounded Square Button Frame
      ctx.save();
      ctx.shadowColor = 'rgba(112, 86, 60, 0.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      if (this.sprites.tool_btn) {
        ctx.drawImage(this.sprites.tool_btn, bx, by, tBtnW, toolH);
      } else {
        roundRectPath(ctx, bx, by, tBtnW, toolH, 16);
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#8ad2bc';
        ctx.stroke();
      }
      ctx.restore();

      // Cute Storybook NB3 Tool Icon inside the pillowy cream frame!
      const ic = this.sprites[tb.spriteId];
      if (ic) {
        const iconSize = 36;
        ctx.drawImage(ic, bx + (tBtnW - iconSize) / 2, by + 9, iconSize, iconSize);
      }

      // Warm cocoa-brown ACNH tool label along the bottom cushion
      ctx.fillStyle = tb.active ? '#d85272' : '#73513e';
      ctx.font = `700 11px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.label, bx + tBtnW / 2, by + toolH - 13);

      // Cheerful Strawberry-Coral Count Badge with milk-cream ring
      if (tb.count !== undefined && tb.count > 0) {
        const px = bx + tBtnW - 9;
        const py = by + 9;
        ctx.fillStyle = '#f2738c';
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fffbf2';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 11px ${FONT_UI}`;
        ctx.fillText(String(tb.count), px, py + 0.5);
      }
      ctx.restore();

      if (tb.enabled || tb.active) {
        this.hits.push({ id: tb.id, x: bx, y: toolY, w: tBtnW, h: toolH });
      }
    }

    // ── 3. Combo Floating Cute Storybook Toast ──
    if (st.comboToast && st.comboToast.alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = st.comboToast.alpha;
      const ty = H * 0.40 - st.comboToast.yOff;
      ctx.font = `800 26px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = '#fffaf0';
      ctx.strokeText(st.comboToast.text, W / 2, ty);
      const cg = ctx.createLinearGradient(0, ty - 14, 0, ty + 14);
      cg.addColorStop(0, '#f49a48');
      cg.addColorStop(1, '#ef6888');
      ctx.fillStyle = cg;
      ctx.fillText(st.comboToast.text, W / 2, ty);
      ctx.restore();
    }

    // ── 3.4. Subtle Low-Space Last-Slot Warning Pulse & 7.5s Smart Idle Hint ──
    if (!st.drawerOpen && st.snap.status === 'playing' && !st.tutorial?.active) {
      if (st.lowSpaceCellPt) {
        this.drawLowSpacePulse(ctx, st.lowSpaceCellPt, st.titleClock);
      }
      if (st.idleHint) {
        this.drawIdleHint(ctx, st.idleHint);
      }
    }

    // ── 3.5. Simple Delightful Interactive New-Player Tutorial Guide Overlay ──
    if (!st.drawerOpen && st.snap.status === 'playing' && st.tutorial?.active) {
      this.drawTutorialOverlay(ctx, W, H, topY, st.tutorial);
    }

    // ── 4. Cozy Milk-Cream ACNH 100-Level Paginated Selector Drawer ──
    if (st.drawerOpen) {
      this.drawLevelDrawer(ctx, W, H, st);
    }

    // ── 5. Cozy ACNH Win / Lose Celebration Card with Strawberry Bow & Butter-Yellow Stars ──
    if (!st.drawerOpen && (st.snap.status === 'won' || st.snap.status === 'lost')) {
      this.drawResultCard(ctx, W, H, st);
    }

    ctx.restore();
  }

  /** Transparent Live-3D Title Screen over the animated sunlit Animal Crossing seaside dessert bar! */
  private drawTitleScreen(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    topY: number,
    botY: number,
    padX: number,
    st: HudRenderState,
  ): void {
    const t = st.titleClock;
    const maxW = Math.min(W - padX * 2, 420);

    // Top-right quick mood controls (Weather/Time + Vinyl Music) stay live right on the title screen!
    const btnS = 38;
    const muteX = W - padX - btnS;
    const weatherX = muteX - btnS - 6;
    this.drawWeatherBadge(ctx, weatherX, topY, btnS, st.weather);
    this.hits.push({ id: 'toggle_weather', x: weatherX, y: topY, w: btnS, h: btnS });

    ctx.save();
    ctx.shadowColor = 'rgba(98, 72, 48, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    if (st.muted) ctx.globalAlpha = 0.62;
    if (this.sprites.btn_vinyl) {
      ctx.drawImage(this.sprites.btn_vinyl, muteX, topY, btnS, btnS);
    } else {
      this.drawNb3Pill(ctx, muteX, topY, btnS, btnS);
    }
    if (st.muted) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ef6a84';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(muteX + 10, topY + 10);
      ctx.lineTo(muteX + btnS - 10, topY + btnS - 10);
      ctx.stroke();
    }
    ctx.restore();
    this.hits.push({ id: 'toggle_mute', x: muteX, y: topY, w: btnS, h: btnS });

    // Top Floating Cozy Milk-Cream & Mint ACNH Emblem Plaque
    const floatY = Math.sin(t * 2.1) * 3.0;
    const plaqueW = Math.min(maxW - 12, 304);
    const plaqueH = 88;
    const px = (W - plaqueW) / 2;
    const py = topY + 46 + floatY;

    this.drawAcnhCard(ctx, px, py, plaqueW, plaqueH, 28);

    // Cute NB3 Strawberry Ribbon Bow perched on top of the emblem!
    if (this.sprites.icon_bow) {
      const bw = 68;
      const bh = 58;
      ctx.drawImage(this.sprites.icon_bow, W / 2 - bw / 2, py - 31, bw, bh);
    }

    // Twin subtle butter-yellow star accents flanking the title
    this.drawStar(ctx, px + 28, py + 38, 8.5, '#ffcb47');
    this.drawStar(ctx, px + plaqueW - 28, py + 38, 8.5, '#ffcb47');

    // Warm cocoa storybook Chinese title with cream halo
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 30px ${FONT_UI}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff9ec';
    ctx.strokeText('微醺甜品室', W / 2, py + 39);
    const tg = ctx.createLinearGradient(0, py + 20, 0, py + 54);
    tg.addColorStop(0, '#7d4d3a');
    tg.addColorStop(1, '#c45b72');
    ctx.fillStyle = tg;
    ctx.fillText('微醺甜品室', W / 2, py + 39);

    ctx.fillStyle = '#8b6a54';
    ctx.font = `700 11px ${FONT_UI}`;
    ctx.fillText('PATISSERIE PACK · 海岛甜品收纳物语', W / 2, py + 69);
    ctx.restore();

    // Compact Progress & Chapter Pill right below emblem (leaves middle 3D counter 100% open!)
    const chIdx = Math.max(0, Math.min(CHAPTER_THEMES.length - 1, (st.level.chapter ?? 1) - 1));
    const chName = CHAPTER_THEMES[chIdx];
    const progText =
      st.totalStars > 0
        ? `★ ${st.totalStars} / 300   ·   第 ${st.level.chapter} 章「${chName}」`
        : `海岛百关奇遇   ·   第 1 章「${CHAPTER_THEMES[0]}」`;
    ctx.font = `800 11.5px ${FONT_UI}`;
    const progW = Math.min(maxW - 10, ctx.measureText(progText).width + 34);
    const progX = (W - progW) / 2;
    const progY = py + plaqueH + 10;
    ctx.save();
    ctx.shadowColor = 'rgba(72, 102, 108, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    roundRectPath(ctx, progX, progY, progW, 28, 14);
    ctx.fillStyle = 'rgba(255, 251, 240, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#92d6c2';
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#6b4c3b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(progText, W / 2, progY + 14.5);

    // Bottom Docked Pillowy Mint Primary CTA (`开始营业`) + Twin Secondary Birch Pills!
    const secH = 42;
    const secY = botY - secH - 4;
    const ctaH = 56;
    const ctaY = secY - ctaH - 12;
    const ctaW = Math.min(maxW - 24, 276);
    const ctaX = (W - ctaW) / 2;
    const ctaPulse = 1 + Math.sin(t * 3.2) * 0.018;

    ctx.save();
    ctx.translate(W / 2, ctaY + ctaH / 2);
    ctx.scale(ctaPulse, ctaPulse);
    ctx.translate(-W / 2, -(ctaY + ctaH / 2));

    ctx.shadowColor = 'rgba(54, 152, 128, 0.36)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, ctaX, ctaY, ctaW, ctaH, 28);
    const cg = ctx.createLinearGradient(ctaX, ctaY, ctaX, ctaY + ctaH);
    cg.addColorStop(0, '#6cd6b6');
    cg.addColorStop(1, '#44b496');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#fffbf0';
    ctx.stroke();

    // Soft top glossy pill highlight
    ctx.shadowColor = 'transparent';
    roundRectPath(ctx, ctaX + 10, ctaY + 5, ctaW - 20, 14, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 18px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ctaLabel =
      st.completedIds.size === 0 && st.level.id === 1
        ? '开始营业 · 新手开张'
        : `继续营业 · 第 ${st.level.id} 关`;
    ctx.fillText(ctaLabel, W / 2, ctaY + ctaH / 2 + 1);
    ctx.restore();
    this.hits.push({ id: 'start_game', x: ctaX, y: ctaY, w: ctaW, h: ctaH });

    // Twin Secondary Birch-Wood Pills: `海岛百关` & `每日特调`
    const secGap = 12;
    const secW = (ctaW - secGap) / 2;
    const leftSecX = ctaX;
    const rightSecX = ctaX + secW + secGap;

    this.drawNb3Pill(ctx, leftSecX, secY, secW, secH);
    ctx.fillStyle = '#6b4c3b';
    ctx.font = `800 13.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('海岛百关', leftSecX + secW / 2, secY + secH / 2 + 0.5);
    this.hits.push({ id: 'open_levels', x: leftSecX, y: secY, w: secW, h: secH });

    this.drawNb3Pill(ctx, rightSecX, secY, secW, secH);
    ctx.fillStyle = '#c85876';
    ctx.font = `800 13.5px ${FONT_UI}`;
    ctx.fillText('每日特调', rightSecX + secW / 2, secY + secH / 2 + 0.5);
    this.hits.push({ id: 'pick_random', x: rightSecX, y: secY, w: secW, h: secH });

    // Subtle bottom micro-caption on taller viewports (warm cocoa + soft cream halo for instant legibility!)
    if (H >= 740) {
      ctx.save();
      ctx.font = `700 10.5px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(255, 252, 244, 0.90)';
      ctx.strokeText('点击上方唱盘或右上角可随时切换海岛时段与音乐', W / 2, botY + 3);
      ctx.fillStyle = '#7d5d48';
      ctx.fillText('点击上方唱盘或右上角可随时切换海岛时段与音乐', W / 2, botY + 3);
      ctx.restore();
    }
  }

  /** Gentle non-intrusive pulsing mint ring after 7.5s of idle play suggesting the highest-value drop! */
  private drawIdleHint(ctx: CanvasRenderingContext2D, hint: IdleHintState): void {
    const [fx, fy] = hint.fromPt;
    const [tx, ty] = hint.toPt;
    const pulse = 0.5 + 0.5 * Math.sin(hint.clock * 4.2);

    ctx.save();
    // Soft glowing source tray ring
    ctx.beginPath();
    ctx.arc(fx, fy, 26 + pulse * 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(92, 206, 170, ${0.62 - pulse * 0.22})`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft glowing destination cell ring
    ctx.beginPath();
    ctx.arc(tx, ty, 20 + pulse * 8, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 214, 96, ${0.72 - pulse * 0.28})`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Whisper-soft dashed guide arc
    const ctrlX = (fx + tx) * 0.5;
    const ctrlY = Math.min(fy, ty) - 34;
    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = -hint.clock * 28;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.72)';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  /** Warm coral-amber heartbeat ring on the final open board cell when only 1 slot remains! */
  private drawLowSpacePulse(ctx: CanvasRenderingContext2D, pt: [number, number], clock: number): void {
    const [cx, cy] = pt;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 6.4);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 22 + pulse * 10, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(242, 108, 128, ${0.78 - pulse * 0.34})`;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 162, 136, ${0.14 + pulse * 0.14})`;
    ctx.fill();
    ctx.restore();
  }

  private drawTutorialOverlay(
    ctx: CanvasRenderingContext2D,
    W: number,
    _H: number,
    topY: number,
    tut: TutorialOverlayState,
  ): void {
    const t = tut.clock;
    // 1. Pulsing mint-gold target ring + curved animated dashed guide trail + gliding pointer hand!
    if (tut.fromPt && tut.toPt) {
      const [fx, fy] = tut.fromPt;
      const [tx, ty] = tut.toPt;
      const ctrlX = (fx + tx) * 0.5 + (tx >= fx ? -36 : 36);
      const ctrlY = Math.min(fy, ty) - 46;

      // Soft pulsing target halo over destination board cell
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, 24 + pulse * 10, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(82, 206, 168, ${0.78 - pulse * 0.35})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 17, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 224, 102, ${0.26 + pulse * 0.16})`;
      ctx.fill();
      ctx.strokeStyle = '#ffcb47';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Animated curved dashed guide trail from hand tray -> board target
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -t * 36;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 250, 236, 0.94)';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
      ctx.stroke();

      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#4ec49f';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      // Gliding cute chibi pointer hand looping smoothly along the quadratic Bezier curve!
      const cycle = (t * 0.68) % 1.0;
      const moveU = cycle < 0.14 ? 0 : cycle > 0.80 ? 1 : (cycle - 0.14) / 0.66;
      const ease = moveU * moveU * (3 - 2 * moveU);
      const inv = 1 - ease;
      const hx = inv * inv * fx + 2 * inv * ease * ctrlX + ease * ease * tx;
      const hy = inv * inv * fy + 2 * inv * ease * ctrlY + ease * ease * ty;
      const pressScale = cycle < 0.14 || cycle > 0.80 ? 0.90 : 1.04;

      ctx.translate(hx + 6, hy + 8);
      ctx.scale(pressScale, pressScale);
      ctx.shadowColor = 'rgba(72, 54, 38, 0.32)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;

      // Cute plump white storybook pointing hand icon (zero emoji font variance across OS!)
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = '#755340';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -16);
      ctx.quadraticCurveTo(-6, -24, 0, -24);
      ctx.quadraticCurveTo(6, -24, 6, -16);
      ctx.lineTo(6, -4);
      ctx.quadraticCurveTo(13, -6, 15, 0);
      ctx.quadraticCurveTo(20, 0, 20, 7);
      ctx.lineTo(19, 15);
      ctx.quadraticCurveTo(18, 25, 6, 25);
      ctx.lineTo(-4, 25);
      ctx.quadraticCurveTo(-15, 25, -16, 14);
      ctx.lineTo(-18, 4);
      ctx.quadraticCurveTo(-19, -3, -12, -3);
      ctx.lineTo(-6, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cute mint-green cuff band at wrist
      ctx.shadowColor = 'transparent';
      roundRectPath(ctx, -11, 21, 22, 6, 3);
      ctx.fillStyle = '#68cca8';
      ctx.fill();
      ctx.strokeStyle = '#539e84';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Cozy milk-cream ACNH floating coach card right below top header bar
    const cardW = Math.min(W - 24, 368);
    const cardH = tut.subText ? 68 : 54;
    const cx = (W - cardW) / 2;
    const cy = topY + 54;
    ctx.save();
    this.drawAcnhCard(ctx, cx, cy, cardW, cardH, 20);

    // Cute butter-yellow star pip on left
    this.drawStar(ctx, cx + 24, cy + cardH / 2, 10, '#ffcb47');

    const skipW = tut.canSkip ? 60 : 0;
    const textMaxW = cardW - 44 - (skipW > 0 ? skipW + 14 : 16);
    ctx.fillStyle = '#5f4130';
    ctx.font = `800 12.5px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tut.text, cx + 40, cy + (tut.subText ? 24 : cardH / 2), textMaxW);
    if (tut.subText) {
      ctx.fillStyle = '#8b6852';
      ctx.font = `600 11px ${FONT_UI}`;
      ctx.fillText(tut.subText, cx + 40, cy + 46, textMaxW);
    }

    if (tut.canSkip) {
      const sx = cx + cardW - skipW - 10;
      const sy = cy + (cardH - 26) / 2;
      roundRectPath(ctx, sx, sy, skipW, 26, 13);
      ctx.fillStyle = '#f6ebd7';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#d7b78c';
      ctx.stroke();
      ctx.fillStyle = '#86624b';
      ctx.font = `700 11px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('跳过', sx + skipW / 2, sy + 13.5);
      this.hits.push({ id: 'skip_tutorial', x: sx - 4, y: sy - 4, w: skipW + 8, h: 34 });
    }
    ctx.restore();
  }

  private drawLevelDrawer(ctx: CanvasRenderingContext2D, W: number, H: number, st: HudRenderState): void {
    ctx.fillStyle = 'rgba(72, 108, 118, 0.42)';
    ctx.fillRect(0, 0, W, H);
    this.hits.push({ id: 'close_levels', x: 0, y: 0, w: W, h: H });

    const cardW = Math.min(W - 20, 398);
    const cardH = Math.min(H - 64, 540);
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;

    this.drawAcnhCard(ctx, cx, cy, cardW, cardH, 28);
    this.hits.push({ id: 'noop', x: cx, y: cy, w: cardW, h: cardH });

    const totalCount = st.allLevels.length;
    ctx.fillStyle = '#6b4c3b';
    ctx.font = `800 17px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`海岛百关（${st.completedIds.size}/${totalCount}）`, cx + 18, cy + 30);

    // Compact gold star counter badge beside close button (`★ 42/300`)
    const starPillW = 86;
    const starPillX = cx + cardW - 52 - starPillW;
    const starPillY = cy + 17;
    roundRectPath(ctx, starPillX, starPillY, starPillW, 26, 13);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#eac264';
    ctx.stroke();
    this.drawStar(ctx, starPillX + 15, starPillY + 13, 6.2, '#f2b82e');
    ctx.fillStyle = '#8b5c22';
    ctx.font = `800 11.5px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${st.totalStars}/300`, starPillX + 26, starPillY + 13.5);

    const closeX = cx + cardW - 44;
    const closeY = cy + 15;
    roundRectPath(ctx, closeX, closeY, 30, 30, 15);
    ctx.fillStyle = '#f6e9d4';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#d6ad7a';
    ctx.stroke();
    ctx.strokeStyle = '#7a5642';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(closeX + 10, closeY + 10);
    ctx.lineTo(closeX + 20, closeY + 20);
    ctx.moveTo(closeX + 20, closeY + 10);
    ctx.lineTo(closeX + 10, closeY + 20);
    ctx.stroke();
    this.hits.push({ id: 'close_levels', x: closeX - 4, y: closeY - 4, w: 38, h: 38 });

    // 5 Chapter-Range Pagination Tabs (20 levels per page -> 5 cols × 4 rows = 4 complete 5-level sawtooth cycles!)
    const perPage = 20;
    const numPages = Math.max(1, Math.ceil(totalCount / perPage));
    const page = Math.max(0, Math.min(numPages - 1, st.drawerPage));
    const pad = 14;
    const tabGap = 5;
    const tabW = (cardW - pad * 2 - tabGap * (numPages - 1)) / numPages;
    const tabY = cy + 54;
    const tabH = 28;
    for (let p = 0; p < numPages; p++) {
      const tx = cx + pad + p * (tabW + tabGap);
      const active = p === page;
      roundRectPath(ctx, tx, tabY, tabW, tabH, 12);
      ctx.fillStyle = active ? '#5cc4a4' : '#f7eedc';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = active ? '#44a889' : '#e0caa6';
      ctx.stroke();
      ctx.fillStyle = active ? '#ffffff' : '#7b5b47';
      ctx.font = `800 11px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fromN = p * perPage + 1;
      const toN = Math.min(totalCount, (p + 1) * perPage);
      ctx.fillText(`${fromN}-${toN}`, tx + tabW / 2, tabY + tabH / 2 + 0.5);
      this.hits.push({ id: 'drawer_page', x: tx, y: tabY, w: tabW, h: tabH, payload: p });
    }

    // Classic Sawtooth Cadence Column Header (each 5-column row = 2 简单 · 1 中等 · 1 困难 · 1 极难!)
    const cols = 5;
    const gap = 7;
    const tileW = (cardW - pad * 2 - gap * (cols - 1)) / cols;
    const legendY = tabY + tabH + 14;
    const colHeaders: Array<{ label: string; color: string }> = [
      { label: '简单', color: DIFFICULTY_META.easy.color },
      { label: '简单', color: DIFFICULTY_META.easy.color },
      { label: '中等', color: DIFFICULTY_META.medium.color },
      { label: '困难', color: DIFFICULTY_META.hard.color },
      { label: '👑极难', color: DIFFICULTY_META.super_hard.color },
    ];
    ctx.font = `800 10.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) {
      const lx = cx + pad + c * (tileW + gap) + tileW / 2;
      ctx.fillStyle = colHeaders[c].color;
      ctx.fillText(colHeaders[c].label, lx, legendY);
    }

    const gridTop = legendY + 13;
    const availGridH = cardH - (gridTop - cy) - 70;
    const tileH = Math.min(76, Math.floor((availGridH - gap * 3) / 4));

    const startIdx = page * perPage;
    const endIdx = Math.min(totalCount, startIdx + perPage);
    for (let i = startIdx; i < endIdx; i++) {
      const lv = st.allLevels[i];
      const local = i - startIdx;
      const r = Math.floor(local / cols);
      const c = local % cols;
      const tx = cx + pad + c * (tileW + gap);
      const ty = gridTop + r * (tileH + gap);
      const isCur = lv.id === st.level.id;
      const isDone = st.completedIds.has(lv.id);
      const dm = DIFFICULTY_META[lv.difficulty];

      roundRectPath(ctx, tx, ty, tileW, tileH, 14);
      ctx.fillStyle = isCur ? '#ffe8ef' : isDone ? '#e7f8ef' : dm.bg;
      ctx.fill();
      ctx.lineWidth = isCur ? 2.4 : 1.5;
      ctx.strokeStyle = isCur ? '#ef6e8c' : isDone ? '#6cc7a2' : dm.border;
      ctx.stroke();

      // Level number centered cleanly + tiny checkmark or Boss star
      ctx.fillStyle = isCur ? '#d84a6c' : dm.color;
      ctx.font = `800 15px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${lv.id}`, tx + tileW / 2, ty + tileH * 0.38);

      // Sub-row: earned 1-3 miniature gold stars if completed, else target box count ("14盒")
      const earnedStars = st.levelStars[lv.id] ?? (isDone ? 3 : 0);
      if (isDone && earnedStars > 0) {
        const sr = 4.4;
        const sStep = 10.5;
        const sx0 = tx + tileW / 2 - sStep;
        const sy0 = ty + tileH * 0.74;
        for (let k = 0; k < 3; k++) {
          this.drawStar(ctx, sx0 + k * sStep, sy0, sr, k < earnedStars ? '#f4bc2e' : '#dfd2be');
        }
      } else {
        const totalNeed = lv.quotas.reduce((s, q) => s + q.need, 0);
        ctx.fillStyle = '#7c5d48';
        ctx.font = `700 10px ${FONT_UI}`;
        ctx.fillText(`${totalNeed}盒`, tx + tileW / 2, ty + tileH * 0.74);
      }

      if (isDone) {
        this.drawCheckmark(ctx, tx + tileW - 11, ty + 11, '#32a374');
      } else if (lv.difficulty === 'super_hard') {
        this.drawStar(ctx, tx + tileW - 11, ty + 11, 5.2, '#f2b830');
      }

      this.hits.push({ id: 'pick_level', x: tx, y: ty, w: tileW, h: tileH, payload: i });
    }

    const randY = cy + cardH - 58;
    const footerGap = 8;
    const homeW = st.showTitle ? 0 : 92;
    const randX = cx + pad + (homeW > 0 ? homeW + footerGap : 0);
    const randW = cardW - pad * 2 - (homeW > 0 ? homeW + footerGap : 0);

    if (homeW > 0) {
      this.drawNb3Pill(ctx, cx + pad, randY, homeW, 42);
      ctx.fillStyle = '#6b4c3b';
      ctx.font = `800 12.5px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('返回主页', cx + pad + homeW / 2, randY + 21);
      this.hits.push({ id: 'open_title', x: cx + pad, y: randY, w: homeW, h: 42 });
    }

    roundRectPath(ctx, randX, randY, randW, 42, 21);
    const rg = ctx.createLinearGradient(randX, randY, randX + randW, randY);
    rg.addColorStop(0, '#62c8a8');
    rg.addColorStop(1, '#4db69e');
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fffbf0';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 13.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('每日特调 · 随机挑战', randX + randW / 2, randY + 21);
    this.hits.push({ id: 'pick_random', x: randX, y: randY, w: randW, h: 42 });
  }

  private drawResultCard(ctx: CanvasRenderingContext2D, W: number, H: number, st: HudRenderState): void {
    const won = st.snap.status === 'won';
    const isBossWin = won && st.level.difficulty === 'super_hard' && st.level.id <= 100;
    const isGrandFinale = won && st.level.id === 100;
    ctx.fillStyle = 'rgba(72, 108, 118, 0.38)';
    ctx.fillRect(0, 0, W, H);

    const cardW = Math.min(W - 32, 356);
    const cardH = isBossWin ? 306 : 280;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;

    this.drawAcnhCard(ctx, cx, cy, cardW, cardH, 30);

    // NB3 Adorable Strawberry-Button Ribbon Bow perched at the top of the cream ACNH card!
    if (this.sprites.icon_bow) {
      const bw = 82;
      const bh = 70;
      ctx.drawImage(this.sprites.icon_bow, W / 2 - bw / 2, cy - 36, bw, bh);
    }

    let yCursor = cy + 54;

    // Special Golden Chapter Milestone Ribbon for every 5th Super-Hard Boss Victory!
    if (isBossWin) {
      const chNum = st.level.chapter ?? Math.ceil(st.level.id / 5);
      const chIdx = Math.max(0, Math.min(CHAPTER_THEMES.length - 1, chNum - 1));
      const chName = CHAPTER_THEMES[chIdx];
      const ribbonText = isGrandFinale
        ? '👑 百关大圆满 · 海岛甜品传奇主厨！'
        : `🏆 第 ${chNum} 章「${chName}」Boss 制霸！`;
      const rw = cardW - 44;
      const rx = (W - rw) / 2;
      roundRectPath(ctx, rx, cy + 40, rw, 26, 13);
      const rg = ctx.createLinearGradient(rx, cy + 40, rx + rw, cy + 40);
      rg.addColorStop(0, '#ffe28a');
      rg.addColorStop(0.5, '#ffcf64');
      rg.addColorStop(1, '#ffb86e');
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#fff9e6';
      ctx.stroke();
      ctx.fillStyle = '#754418';
      ctx.font = `800 12px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ribbonText, W / 2, cy + 53.5);
      yCursor = cy + 84;
    }

    ctx.fillStyle = won ? '#6b4c3b' : '#c85e76';
    ctx.font = `800 22px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const earned = Math.max(1, Math.min(3, st.lastEarnedStars || 3));
    ctx.fillText(
      won
        ? earned === 3
          ? '三星完美 · 悠闲通关！'
          : '完美装箱 · 悠闲通关！'
        : st.snap.lossReason === 'out_of_deals'
          ? '残局手牌已用尽'
          : '桌面空位已满',
      W / 2,
      yCursor,
    );

    ctx.fillStyle = '#92705a';
    ctx.font = `600 12.5px ${FONT_UI}`;
    const comboStr = st.maxComboThisLevel >= 2 ? ` · 最高 ${st.maxComboThisLevel} 连击` : '';
    ctx.fillText(
      won
        ? `${st.level.title} · ${st.snap.moves} 步 · ${st.snap.totalPacks} 盒${comboStr}`
        : '可以撤回上一步调整落点，或直接重开本关',
      W / 2,
      yCursor + 30,
    );

    // 3 Plump Butter-Yellow NB3 Star Fragments with Elastic Sequential Pop-In!
    if (won) {
      const starY = yCursor + 82;
      const animT = st.winAnimT;
      for (let idx = 0; idx < 3; idx++) {
        const offset = idx - 1; // -1, 0, +1
        const isLit = idx < earned;
        const delay = idx * 0.22;
        const localT = Math.max(0, Math.min(1, (animT - delay) / 0.36));
        // Overshoot elastic ease-out for each earned star
        const popScale = isLit
          ? localT <= 0
            ? 0.01
            : 1 + Math.sin(localT * Math.PI) * 0.34 * (1 - localT * 0.35)
          : 0.88;
        const baseSz = offset === 0 ? 54 : 42;
        const cxStar = W / 2 + offset * 56;
        const cyStar = starY - (offset === 0 ? 7 : 0);

        ctx.save();
        ctx.translate(cxStar, cyStar);
        ctx.scale(popScale, popScale);
        if (!isLit) {
          ctx.globalAlpha = 0.24;
          ctx.filter = 'grayscale(1)';
        }
        if (this.sprites.icon_star) {
          ctx.drawImage(this.sprites.icon_star, -baseSz / 2, -baseSz / 2, baseSz, baseSz);
        } else {
          this.drawStar(ctx, 0, 0, offset === 0 ? 19 : 15, isLit ? '#f8cc4e' : '#d5cab8');
        }
        ctx.restore();
      }

      // Helpful par-moves sub-caption when < 3 stars
      if (earned < 3 && st.level.parMoves) {
        ctx.fillStyle = '#a88468';
        ctx.font = `700 11px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.fillText(`小贴士：${st.level.parMoves} 步内过关即可摘得满三星 ★`, W / 2, starY + 34);
      }
    }

    const btnY = cy + cardH - 66;
    const btnH = 46;
    const gap = 12;
    const leftW = (cardW - 40 - gap) * 0.44;
    const rightW = (cardW - 40 - gap) * 0.56;
    const leftX = cx + 20;
    const rightX = leftX + leftW + gap;

    this.drawNb3Pill(ctx, leftX, btnY, leftW, btnH);
    ctx.fillStyle = '#6b4c3b';
    ctx.font = `800 14px ${FONT_UI}`;
    const leftId = !won && st.canUndo ? 'tool_undo' : 'restart';
    const leftLabel = !won && st.canUndo ? '撤回一步' : '重玩本关';
    ctx.fillText(leftLabel, leftX + leftW / 2, btnY + btnH / 2);
    this.hits.push({ id: leftId, x: leftX, y: btnY, w: leftW, h: btnH });

    roundRectPath(ctx, rightX, btnY, rightW, btnH, 23);
    const g = ctx.createLinearGradient(rightX, btnY, rightX + rightW, btnY);
    g.addColorStop(0, '#62c8a8');
    g.addColorStop(1, '#4db69e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#fffaf0';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 15px ${FONT_UI}`;
    const rightId = won ? 'next_level' : 'restart';
    const rightLabel = won ? (isGrandFinale ? '每日特调' : '下一关') : '重开本关';
    ctx.fillText(rightLabel, rightX + rightW / 2, btnY + btnH / 2);
    this.hits.push({ id: rightId, x: rightX, y: btnY, w: rightW, h: btnH });
  }

  /** Cozy Animal Crossing pillowy milk-cream modal card with soft pastel-mint double border! */
  private drawAcnhCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.save();
    ctx.shadowColor = 'rgba(72, 102, 108, 0.28)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, x, y, w, h, r);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#92d6c2';
    ctx.stroke();

    roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(8, r - 5));
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#e6d2b4';
    ctx.stroke();
  }

  /** Draws a cute matte Animal Crossing circular Weather/Time badge matching the NB3 vinyl & restart buttons! */
  private drawWeatherBadge(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, weather: WeatherId): void {
    const cx = x + s / 2;
    const cy = y + s / 2;
    const r = s / 2 - 1;
    ctx.save();
    ctx.shadowColor = 'rgba(98, 72, 48, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;

    // Cream outer cushion ring + warm cocoa outline (matches NB3 btn_vinyl & btn_restart!)
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9eb';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#c99f72';
    ctx.stroke();
    ctx.shadowColor = 'transparent';

    // Pastel sky disc inside
    const ir = r - 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, ir, 0, Math.PI * 2);
    const bg = ctx.createLinearGradient(cx, cy - ir, cx, cy + ir);
    if (weather === 'sunny') {
      bg.addColorStop(0, '#8ad8ff');
      bg.addColorStop(1, '#d2f2ff');
    } else if (weather === 'sakura_sunset') {
      bg.addColorStop(0, '#f8a8be');
      bg.addColorStop(1, '#ffe0a4');
    } else if (weather === 'rainy_mint') {
      bg.addColorStop(0, '#8fc4d4');
      bg.addColorStop(1, '#c8e8e6');
    } else {
      bg.addColorStop(0, '#446aa8');
      bg.addColorStop(1, '#7ea8d4');
    }
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(138, 102, 74, 0.45)';
    ctx.stroke();

    // Cute centered storybook weather emblem
    if (weather === 'sunny') {
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#d48d36';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, ir * 0.40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffcf48';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * ir * 0.56, cy + Math.sin(a) * ir * 0.56);
        ctx.lineTo(cx + Math.cos(a) * ir * 0.74, cy + Math.sin(a) * ir * 0.74);
        ctx.stroke();
      }
    } else if (weather === 'sakura_sunset') {
      // Peach setting sun dipping behind cute pastel waves
      ctx.fillStyle = '#ffe588';
      ctx.strokeStyle = '#dc8c52';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, ir * 0.42, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - ir * 0.58, cy + 3.5);
      ctx.quadraticCurveTo(cx - ir * 0.25, cy + 1.2, cx, cy + 3.5);
      ctx.quadraticCurveTo(cx + ir * 0.25, cy + 5.8, cx + ir * 0.58, cy + 3.5);
      ctx.stroke();
    } else if (weather === 'rainy_mint') {
      // Cute fluffy cloud + 3 mint raindrops
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#6c98ab';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx - 3.5, cy - 1.5, 4.4, 0, Math.PI * 2);
      ctx.arc(cx + 3.2, cy - 1.2, 4.0, 0, Math.PI * 2);
      ctx.arc(cx, cy - 4.0, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#3d98ba';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      for (const dx of [-4.2, 0, 4.2]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + 4.5);
        ctx.lineTo(cx + dx - 1.2, cy + 7.8);
        ctx.stroke();
      }
    } else {
      // Cozy butter-yellow crescent moon + tiny star!
      ctx.fillStyle = '#ffea86';
      ctx.beginPath();
      ctx.arc(cx - 1, cy, ir * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5882bc';
      ctx.beginPath();
      ctx.arc(cx + 3.2, cy - 2.0, ir * 0.40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(cx + 5.5, cy + 4.0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawChevronDown(ctx: CanvasRenderingContext2D, cx: number, cy: number, col: string): void {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - 2);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx + 4, cy - 2);
    ctx.stroke();
  }

  private drawCheckmark(ctx: CanvasRenderingContext2D, cx: number, cy: number, col: string): void {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx - 1, cy + 4);
    ctx.lineTo(cx + 6, cy - 4);
    ctx.stroke();
  }

  private drawRibbonBoxIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    ctx.fillStyle = '#ffb8cc';
    roundRectPath(ctx, cx - 8, cy - 5, 16, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#ef6a88';
    ctx.fillRect(cx - 1.5, cy - 6, 3, 13);
    ctx.fillRect(cx - 8, cy - 1, 16, 3);
  }

  private drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string): void {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.48;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}
