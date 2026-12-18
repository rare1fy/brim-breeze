// 《满杯海风》 (Brim & Breeze) Non-Interrupting Animal Narrator System (店长阿柴 · 头像 + 气泡)
// - 100% NON-BLOCKING: zero modal backdrop, never intercepts board/tray drags!
// - ZERO HARD CUTS: smooth elastic enter, continuous expression/theme cross-fade + bounce on line swap,
//   crisp fast typewriter reveal, gentle alive breathing & head-tilt, and smooth tuck-out exit!
// - Renders using our 4 bespoke NB3 RGBA portraits of 店长阿柴 + live BrimBreezeRounded typography.

import type { HitRegion } from './metaScreens';
import type { GameSnapshot, LevelDef } from '../../core/types';
import { getMessages, isEn } from '../../i18n/index';
import {
  drawRoundedText,
  roundRectPath,
  type BrimSpriteId,
  type BrimSpriteKit,
} from './spriteKit';
import { drawRichText, stripRichText } from './richText';
import { easeOutBack, easeOutCubic, jellyWave } from './uiMotion';

export type NarratorMood = 'guide' | 'cheer' | 'wink' | 'alert';
export type NarratorTheme = 'mint' | 'gold' | 'coral';

export interface NarratorMessage {
  id: string;
  speaker?: string;
  mood: NarratorMood;
  theme: NarratorTheme;
  text: string;
  canSkip?: boolean;
  /** Seconds before gently tucking away automatically (0 or omitted = persistent until replaced/dismissed). */
  autoHideSec?: number;
}

/** The player can pick any tray, use a tool, or undo. Only advertise the two
 * guaranteed packs while both the link and the exact matching portions exist. */
export function getTutorialStep(snap: Readonly<GameSnapshot>): 0 | 1 | null {
  if (snap.status !== 'playing' || snap.grid[1]?.[1]?.kind !== 'empty') return null;
  const step = snap.moves;
  if (step !== 0 && step !== 1) return null;
  if (step === 1 && !snap.quotaDone.rose_martini) return null;
  const tray = snap.hand[step];
  const dish = step === 0 ? 'rose_martini' : 'berry_cake';
  const target = snap.grid[1][step === 0 ? 0 : 2];
  if (target?.kind !== 'placed' || !tray || tray.used || tray.items.some(it => it.sku !== dish)) return null;
  const matching = target.slots.filter(it => it?.sku === dish).length;
  return matching + tray.items.length === 6 ? step : null;
}

function openingTip(level: LevelDef, snap: Readonly<GameSnapshot>): string | null {
  if (level.strictScript) return null; // Fixed deals have persistent instructions beside undo.
  const n = getMessages().narrator;
  if (level.id === 2) return n.openingLv2;
  const cells = snap.grid.flat();
  const layers = Math.max(...cells.map(c => c.boxLayers));
  const cloches = cells.some(c => c.kind === 'chargelock');
  if (level.id === 3 && layers) return n.openingLv3;
  if (level.id === 4 && layers === 2) return n.openingLv4;
  if (level.id === 8 && cells.some(c => c.kind === 'adlock')) {
    return n.openingLv8;
  }
  if ((level.id === 6 || level.visit?.number === 3) && cloches) {
    return n.openingClocheIntro;
  }
  if (level.id === 10 && layers === 3) return n.openingLv10;
  if (level.difficulty !== 'hard' && level.difficulty !== 'super_hard') return null;
  if (cloches && layers) return n.openingHardBoth;
  if (cloches) return n.openingHardCloche;
  if (layers > 1) return n.openingHardMultiCooler(layers);
  if (layers) return n.openingHardCooler;
  return null;
}

const MOOD_SPRITE: Record<NarratorMood, BrimSpriteId> = {
  guide: 'shiba_narrator_guide',
  cheer: 'shiba_narrator_cheer',
  wink: 'shiba_narrator_wink',
  alert: 'shiba_narrator_alert',
};

interface ThemePalette {
  wave: [number, number, number];
  tag: [number, number, number];
  accent: string;
}

const THEME_PALETTES: Record<NarratorTheme, ThemePalette> = {
  mint: {
    wave: [164, 232, 222], // Soft seafoam mint wave
    tag: [52, 191, 176], // Island teal name pill
    accent: '#34bfb0',
  },
  gold: {
    wave: [252, 231, 152], // Sunlit butter-yellow wave
    tag: [238, 184, 52], // Warm honey name pill
    accent: '#f2be34',
  },
  coral: {
    wave: [252, 198, 186], // Warm coral-peach wave
    tag: [238, 106, 89], // Coral alert name pill
    accent: '#ee6a59',
  },
};

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): string {
  const u = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * u);
  const g = Math.round(a[1] + (b[1] - a[1]) * u);
  const bl = Math.round(a[2] + (b[2] - a[2]) * u);
  return `rgb(${r}, ${g}, ${bl})`;
}

export class NarratorOverlayController {
  private state: 'hidden' | 'entering' | 'visible' | 'exiting' = 'hidden';
  private activeMsg: NarratorMessage | null = null;
  private prevMood: NarratorMood = 'guide';
  private prevTheme: NarratorTheme = 'mint';

  private clock = 0;
  private enterT = 0; // 0..1
  private exitT = 0; // 0..1
  private swapT = 1; // 0..1 smooth expression/theme crossfade & bounce on line swap!
  private shownSec = 0;
  private revealedChars = 0;
  private lastSpokenCharIdx = -1;
  private chirpCooldown = 0;

  onPopSound: ((mood: NarratorMood) => void) | null = null;
  onSpeakChirp: ((mood: NarratorMood, charIdx: number) => void) | null = null;

  isActive(): boolean {
    return this.state !== 'hidden' && this.activeMsg !== null;
  }

  /** Keep the entire tutorial, including its exit animation, anchored to the HUD. */
  isTeaching(): boolean {
    return !!this.activeMsg?.id.startsWith('ftue_');
  }

  getCurrentId(): string | null {
    return this.state === 'hidden' || this.state === 'exiting' ? null : (this.activeMsg?.id ?? null);
  }

  showOpeningAdvice(level: LevelDef, snap: Readonly<GameSnapshot>, tutorialDone: boolean): void {
    if (level.id === 1 && !tutorialDone) return this.syncTutorial(snap);
    // Input unlocks while goals are in flight. Don't describe a board the player has already changed.
    if (snap.moves || snap.status !== 'playing') return;
    const text = openingTip(level, snap);
    if (!text) return;
    const challenge = level.id > 10 && !level.visit;
    this.show({
      id: `opening_${level.id}`, text, autoHideSec: 4.8,
      mood: challenge ? 'alert' : 'guide', theme: challenge ? 'coral' : 'mint',
    });
  }

  syncTutorial(snap: Readonly<GameSnapshot>): void {
    const step = getTutorialStep(snap);
    const n = getMessages().narrator;
    if (step === 0) {
      this.show({
        id: 'ftue_step1', mood: 'guide', theme: 'mint', canSkip: true,
        text: n.ftueStep1,
      });
    } else if (step === 1) {
      this.show({
        id: 'ftue_step2', mood: 'cheer', theme: 'gold', canSkip: true,
        text: n.ftueStep2,
      });
    } else if (snap.status === 'playing' && snap.moves <= 2) {
      const packed = snap.totalPacks >= 2;
      this.show({
        id: packed ? 'ftue_step3' : 'ftue_free', mood: 'wink', theme: 'mint', autoHideSec: 4.2,
        text: packed ? n.ftueStep3 : n.ftueFree,
      });
    } else if (this.getCurrentId()?.startsWith('ftue_')) {
      this.dismiss();
    }
  }

  /** Smoothly shows or updates a non-interrupting narrator message (ZERO hard cuts!). */
  show(msg: NarratorMessage): void {
    const sameId = this.activeMsg?.id === msg.id && (this.state === 'entering' || this.state === 'visible');
    if (sameId && this.activeMsg?.text === msg.text && this.activeMsg?.mood === msg.mood) {
      return;
    }

    const wasVisible = this.state === 'visible' || (this.state === 'entering' && this.enterT > 0.35);
    if (wasVisible && this.activeMsg) {
      // Seamless in-place expression/theme morph + cheerful bubble hop!
      this.prevMood = this.activeMsg.mood;
      this.prevTheme = this.activeMsg.theme;
      this.activeMsg = { ...msg };
      this.swapT = 0;
      this.shownSec = 0;
      this.revealedChars = 0;
      this.lastSpokenCharIdx = -1;
      this.chirpCooldown = 0;
      this.state = 'visible';
    } else {
      this.prevMood = msg.mood;
      this.prevTheme = msg.theme;
      this.activeMsg = { ...msg };
      this.enterT = 0;
      this.exitT = 0;
      this.swapT = 1;
      this.shownSec = 0;
      this.revealedChars = 0;
      this.lastSpokenCharIdx = -1;
      this.chirpCooldown = 0;
      this.state = 'entering';
    }
    this.onPopSound?.(msg.mood);
  }

  /** Smoothly tucks away the narrator bubble (never pops out in 1 frame!). */
  dismiss(onlyIfId?: string): void {
    if (this.state === 'hidden' || this.state === 'exiting') return;
    if (onlyIfId && this.activeMsg?.id !== onlyIfId) return;
    this.state = 'exiting';
    this.exitT = 0;
  }

  /** Immediate reset (used on screen switches / QA jumps). */
  clearImmediate(): void {
    this.state = 'hidden';
    this.activeMsg = null;
    this.enterT = 0;
    this.exitT = 0;
    this.swapT = 1;
    this.shownSec = 0;
    this.revealedChars = 0;
    this.lastSpokenCharIdx = -1;
    this.chirpCooldown = 0;
  }

  readonly capture = __DEV__ ? {
    /** Snaps current message to settled full-visible state (for deterministic QA captures!). */
    snapVisibleForQa: (): void => {
      if (!this.activeMsg) return;
      this.state = 'visible';
      this.enterT = 1;
      this.exitT = 0;
      this.swapT = 1;
      const len = Array.from(stripRichText(this.activeMsg.text)).length;
      this.revealedChars = len;
      this.lastSpokenCharIdx = len;
    },
  } : undefined;

  update(dt: number): boolean {
    if (this.state === 'hidden' || !this.activeMsg) return false;
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;

    if (this.state === 'entering') {
      this.enterT = Math.min(1, this.enterT + cdt / 0.30);
      if (this.enterT >= 1) this.state = 'visible';
    } else if (this.state === 'exiting') {
      this.exitT = Math.min(1, this.exitT + cdt / 0.24);
      if (this.exitT >= 1) {
        this.state = 'hidden';
        this.activeMsg = null;
      }
      return true;
    }

    if (this.swapT < 1) {
      this.swapT = Math.min(1, this.swapT + cdt / 0.28);
    }

    // Crisp readable typewriter reveal (faster in EN since English strings have more characters than Chinese!)
    const chars = Array.from(stripRichText(this.activeMsg.text));
    const totalChars = chars.length;
    if (this.chirpCooldown > 0) {
      this.chirpCooldown = Math.max(0, this.chirpCooldown - cdt);
    }
    if (this.revealedChars < totalChars) {
      const charsPerSec = isEn() ? 68 : 34;
      this.revealedChars = Math.min(totalChars, this.revealedChars + cdt * charsPerSec);
      const curIdx = Math.floor(this.revealedChars) - 1;
      if (curIdx > this.lastSpokenCharIdx && curIdx >= 0 && curIdx < totalChars) {
        const ch = chars[curIdx];
        const isPunct = /[\s，。！？：；、·「」『』（）()~～—…!?,.:;]/.test(ch);
        if (!isPunct && this.chirpCooldown <= 0 && (curIdx - this.lastSpokenCharIdx >= 2 || this.lastSpokenCharIdx < 0)) {
          this.onSpeakChirp?.(this.activeMsg.mood, curIdx);
          this.lastSpokenCharIdx = curIdx;
          this.chirpCooldown = 0.072;
        }
      }
    }

    // Auto-dismiss timer for non-persistent narrative/tactical tips
    if (this.state === 'visible' && (this.activeMsg.autoHideSec ?? 0) > 0) {
      this.shownSec += cdt;
      if (this.shownSec >= this.activeMsg.autoHideSec!) {
        this.dismiss();
      }
    }

    return true;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    topY: number,
    padX: number,
    kit: BrimSpriteKit,
    hits: HitRegion[],
    apronHeight?: number,
  ): void {
    if (this.state === 'hidden' || !this.activeMsg) return;
    const msg = this.activeMsg;

    const isShort = H < 720;
    const s = Math.max(0.86, Math.min(1.08, W / 390));

    // Master continuous entrance / exit transform (ZERO hard cuts!)
    const enterE = this.state === 'entering' ? easeOutBack(this.enterT, 1.45) : 1;
    const exitE = this.state === 'exiting' ? easeOutCubic(this.exitT) : 0;
    const masterAlpha =
      (this.state === 'entering' ? Math.min(1, this.enterT / 0.35) : 1) * (1 - exitE);
    const exitShiftY = apronHeight ? 0 : -exitE * 12 * s;
    const swapWave = this.swapT < 1 ? jellyWave(this.swapT, 2.3, 4.6) : 0;

    if (masterAlpha <= 0.01) return;

    const maxStripW = Math.min(W - padX * 2, 396);
    const stripLeft = (W - maxStripW) * 0.5;
    const en = isEn();
    // Four-row boards have just enough apron for a two-line tip. Leave out
    // the medallion here instead of shrinking the type or covering the guest.
    if (apronHeight && apronHeight < 65 && !msg.canSkip) {
      const h = Math.min(en ? 52 : 47, apronHeight - 3);
      const y = topY + apronHeight * 0.5;
      ctx.save();
      ctx.globalAlpha *= masterAlpha;
      ctx.translate(0, (1 - enterE) * 4);
      kit.drawPill(ctx, 'pill_secondary_cream', stripLeft, y - h / 2, maxStripW, h, 0.32);
      const compactSize = Math.min(en ? 12.0 : 13.2, h * (en ? 0.28 : 0.33));
      drawRichText(ctx, msg.text, W / 2, y - 0.5, {
        weight: 800,
        keywordWeight: 900,
        size: compactSize,
        baseColor: '#5a3d29',
        align: 'center',
        valign: 'middle',
        maxWidth: maxStripW - (en ? 26 : 36),
        lineHeight: compactSize * (en ? 1.24 : 1.32),
        maxLines: 2,
        preferBalancedTwoLines: true,
        revealChars: Math.floor(this.revealedChars),
        clock: this.clock,
      });
      ctx.restore();
      if (this.state !== 'exiting') {
        hits.push({ id: 'dismiss_narrator', x: stripLeft, y: y - h / 2, w: maxStripW, h });
      }
      return;
    }
    const avatarSz = Math.min(
      Math.round((isShort ? 66 : 74) * s),
      apronHeight ? Math.floor((apronHeight - 6) * 0.81) : Infinity,
    );
    const avatarCx = stripLeft + avatarSz * 0.49;
    const avatarCy = topY + (apronHeight ?? avatarSz) * 0.50 + exitShiftY;

    // The pointer ends at the portrait rim, outside the face even during a mood change.
    const bubbleX = stripLeft + avatarSz + 12 * s;
    const bubbleW = Math.max(172, stripLeft + maxStripW - bubbleX);
    const bubbleH = Math.min(
      Math.round((en ? (isShort ? 66 : 74) : (isShort ? 58 : 64)) * s),
      apronHeight ? apronHeight - 8 : Infinity,
    );
    const bubbleY = avatarCy - bubbleH * 0.46;

    // Smoothly interpolated theme palette on live expression/theme swap!
    const fromPal = THEME_PALETTES[this.prevTheme];
    const toPal = THEME_PALETTES[msg.theme];
    const themeBlend = this.swapT;
    const waveCss = lerpRgb(fromPal.wave, toPal.wave, themeBlend);
    const tagCss = lerpRgb(fromPal.tag, toPal.tag, themeBlend);

    ctx.save();
    ctx.globalAlpha *= masterAlpha;

    // ── 1. Expressive 店长阿柴 Circular Portrait Medallion + Speaker Name Tag (drawn UNDERNEATH the speech bubble!) ──
    const breatheY = Math.sin(this.clock * 2.8) * 1.8 * s;
    const headTilt = Math.sin(this.clock * 2.1) * 0.038 + swapWave * 0.12;
    const avScaleX = (0.42 + 0.58 * enterE) * (1 + swapWave * 0.12) * (1 - exitE * 0.12);
    const avScaleY = (0.42 + 0.58 * enterE) * (1 - swapWave * 0.11) * (1 - exitE * 0.12);

    ctx.save();
    ctx.translate(avatarCx, avatarCy + breatheY);

    ctx.save();
    ctx.rotate(headTilt);
    ctx.scale(avScaleX, avScaleY);
    ctx.shadowColor = 'rgba(42, 78, 102, 0.22)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3.5;

    if (this.swapT < 1 && this.prevMood !== msg.mood) {
      kit.drawContain(ctx, MOOD_SPRITE[this.prevMood], 0, 0, avatarSz, avatarSz, 0, 1 - this.swapT);
      kit.drawContain(ctx, MOOD_SPRITE[msg.mood], 0, 0, avatarSz, avatarSz, 0, this.swapT);
    } else {
      kit.drawContain(ctx, MOOD_SPRITE[msg.mood], 0, 0, avatarSz, avatarSz);
    }
    ctx.restore();

    // Tilted ACNH speaker name tag anchored strictly to avatarSz
    const speaker = msg.speaker ?? getMessages().narrator.speaker;
    const tagH = avatarSz * 0.275;
    const tagW = avatarSz * (en ? 1.02 : 0.86);
    ctx.save();
    ctx.translate(0, avatarSz * 0.44);
    ctx.rotate(-0.045);
    ctx.scale(0.5 + 0.5 * enterE, 0.5 + 0.5 * enterE);
    ctx.shadowColor = 'rgba(42, 78, 102, 0.18)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    roundRectPath(ctx, -tagW * 0.5, -tagH * 0.5, tagW, tagH, tagH * 0.5);
    ctx.fillStyle = tagCss;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#fffdf5';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    drawRoundedText(ctx, speaker, 0, 0, {
      weight: 900,
      size: tagH * 0.54,
      color: '#fffef8',
      maxWidth: tagW - 8,
    });
    ctx.restore();
    ctx.restore();

    // ── 2. Organic ACNH Wave-Bottom Speech Bubble (layered strictly ABOVE the speaking avatar!) ──
    const bubRawT = this.state === 'entering' ? Math.max(0, Math.min(1, (this.enterT - 0.14) / 0.86)) : 1;
    const bubPop = this.state === 'entering' ? easeOutBack(bubRawT, 1.35) : 1;
    const bubScaleX = (0.72 + 0.28 * bubPop) * (1 + swapWave * 0.045) * (1 - exitE * 0.06);
    const bubScaleY = (0.76 + 0.24 * bubPop) * (1 - swapWave * 0.065) * (1 - exitE * 0.06);
    const bubAlpha = this.state === 'entering' ? Math.min(1, bubRawT / 0.35) : 1;

    ctx.save();
    ctx.globalAlpha *= bubAlpha;
    const anchorX = bubbleX - 9 * s;
    const anchorY = bubbleY + bubbleH * 0.46;
    ctx.translate(anchorX, anchorY);
    ctx.scale(bubScaleX, bubScaleY);
    ctx.translate(-anchorX, -anchorY);

    // One closed contour casts one shadow. An overlapping triangle would leave
    // a straight seam and a second shadow inside the cream during a fade.
    const r = Math.min(20 * s, bubbleH * .30);
    const right = bubbleX + bubbleW, bottom = bubbleY + bubbleH;
    const cy = anchorY, tip = anchorX;
    ctx.beginPath();
    ctx.moveTo(bubbleX, cy - bubbleH * .15);
    ctx.arcTo(bubbleX, bubbleY, right, bubbleY, r);
    ctx.arcTo(right, bubbleY, right, bottom, r);
    ctx.arcTo(right, bottom, bubbleX, bottom, r);
    ctx.arcTo(bubbleX, bottom, bubbleX, bubbleY, r);
    ctx.lineTo(bubbleX, cy + bubbleH * .16);
    ctx.bezierCurveTo(bubbleX, cy + 5 * s, tip + 3 * s, cy + 4 * s, tip, cy + 1.5 * s);
    ctx.quadraticCurveTo(tip - 2 * s, cy, tip, cy - 1.5 * s);
    ctx.bezierCurveTo(tip + 3 * s, cy - 4 * s, bubbleX, cy - 5 * s, bubbleX, cy - bubbleH * .15);
    ctx.closePath();
    ctx.save();
    ctx.shadowColor = 'rgba(42, 78, 102, 0.22)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3.5;
    ctx.fillStyle = '#fffdf5';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = waveCss;
    ctx.beginPath();
    const wy = bubbleY + bubbleH * 0.80;
    ctx.moveTo(bubbleX - 4, wy);
    ctx.bezierCurveTo(
      bubbleX + bubbleW * 0.28,
      wy - 6 * s,
      bubbleX + bubbleW * 0.66,
      wy + 6 * s,
      bubbleX + bubbleW + 4,
      wy - 2 * s,
    );
    ctx.lineTo(bubbleX + bubbleW + 4, bubbleY + bubbleH + 4);
    ctx.lineTo(bubbleX - 4, bubbleY + bubbleH + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Tiny subtle sparkle accents on gold/coral bubbles (pure flat ACNH!)
    if (msg.theme === 'gold' || msg.theme === 'coral') {
      const spPulse = 0.65 + 0.35 * Math.sin(this.clock * 5.2);
      ctx.save();
      ctx.globalAlpha *= spPulse;
      ctx.fillStyle = msg.theme === 'gold' ? '#f4be34' : '#ee6a59';
      const sx = bubbleX + bubbleW - 14 * s;
      const sy = bubbleY + bubbleH * 0.72;
      const sr = 5.5 * s;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.quadraticCurveTo(sx + 1, sy - 1, sx + sr, sy);
      ctx.quadraticCurveTo(sx + 1, sy + 1, sx, sy + sr);
      ctx.quadraticCurveTo(sx - 1, sy + 1, sx - sr, sy);
      ctx.quadraticCurveTo(sx - 1, sy - 1, sx, sy - sr);
      ctx.fill();
      ctx.restore();
    }

    // Crisp live rounded Rich-Text copy with colored keywords + subtle looping Q-弹 bounce!
    const textPadL = 11 * s;
    const textPadR = 14 * s;
    const maxTextW = Math.max(110, bubbleW - textPadL - textPadR);
    const fontSize = en
      ? Math.max(11.2, Math.min(12.6, bubbleH * 0.175))
      : Math.max(11.4, Math.min(13.2, bubbleH * 0.205));
    const textCenterY = bubbleY + bubbleH * 0.42;

    drawRichText(ctx, msg.text, bubbleX + textPadL, textCenterY, {
      size: fontSize,
      weight: 800,
      keywordWeight: 900,
      baseColor: '#5a3d29',
      align: 'left',
      valign: 'middle',
      maxWidth: maxTextW,
      lineHeight: fontSize * (en ? 1.28 : 1.38),
      maxLines: en ? 3 : 2,
      preferBalancedTwoLines: true,
      revealChars: Math.floor(this.revealedChars),
      clock: this.clock,
      keywordHaloColor: 'rgba(255, 253, 245, 0.72)',
    });

    // Optional compact Skip cream pebble tucked neatly on the upper-right shoulder
    if (msg.canSkip) {
      const skipW = (en ? 50 : 48) * s;
      const skipH = 23 * s;
      const sx = bubbleX + bubbleW - skipW + 4 * s;
      const sy = bubbleY - skipH * 0.44;
      ctx.save();
      ctx.shadowColor = 'rgba(72, 48, 28, 0.14)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      kit.drawPill(ctx, 'pill_secondary_cream', sx, sy, skipW, skipH, 0.34);
      ctx.shadowColor = 'transparent';
      drawRoundedText(ctx, getMessages().narrator.skip, sx + skipW * 0.5, sy + skipH * 0.46, {
        weight: 800,
        size: skipH * 0.50,
        color: '#5a3d29',
      });
      ctx.restore();
      if (this.state !== 'exiting') {
        hits.push({ id: 'skip_tutorial', x: sx - 6, y: sy - 6, w: skipW + 12, h: skipH + 12 });
      }
    } else if (this.state !== 'exiting') {
      hits.push({
        id: 'dismiss_narrator',
        x: bubbleX,
        y: bubbleY,
        w: bubbleW,
        h: bubbleH,
      });
    }

    ctx.restore();
    ctx.restore();
  }
}
