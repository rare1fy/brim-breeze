// 《满杯海风》 (Brim & Breeze) ASMR Foley & Spinning Beach Vinyl Turntable Audio Engine.
// Decodes inline Base64 MP3 samples cleanly with zero external network calls (strict CSP & WeChat Mini-Game safe!),
// layers natural pitch/gain micro-jitter across multi-take ASMR clips, and drives the seamless vinyl BGM loop!

import { SFX_BASE64 } from '../assets/sfxData';
import { G } from '../platform/index';

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export class SalonAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private activeVoiceSrc: AudioBufferSourceNode | null = null;
  private activeVoiceGain: GainNode | null = null;
  private lastVoiceTime = -10;
  private lastVoicePriority = 0;
  private singlePackVoiceCount = 0;
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private bgmSrc: AudioBufferSourceNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly variantsByPrefix = new Map<string, string[]>();
  private noiseBuf: AudioBuffer | null = null;
  private decodingStarted = false;
  private _muted = false;
  private _bgmVolume = 0.8;
  private _sfxVolume = 1.0;
  private _trackIdx = 0;

  constructor() {
    for (const key of Object.keys(SFX_BASE64)) {
      const m = key.match(/^(.+)_\d+$/);
      if (m) {
        const prefix = m[1];
        const arr = this.variantsByPrefix.get(prefix) ?? [];
        arr.push(key);
        this.variantsByPrefix.set(prefix, arr);
      }
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  get bgmVolume(): number {
    return this._bgmVolume;
  }

  get sfxVolume(): number {
    return this._sfxVolume;
  }

  get trackIdx(): number {
    return this._trackIdx;
  }

  setBgmVolume(vol: number): void {
    this._bgmVolume = Math.max(0, Math.min(1, vol));
    if (this._bgmVolume > 0.01 && this._muted) this._muted = false;
    if (this.ctx && this.musicBus) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(this._muted ? 0.0 : 0.42 * this._bgmVolume, t, 0.08);
    }
  }

  setSfxVolume(vol: number): void {
    this._sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.sfxBus) {
      const t = this.ctx.currentTime;
      this.sfxBus.gain.cancelScheduledValues(t);
      this.sfxBus.gain.setTargetAtTime(this._muted ? 0.0 : 0.95 * this._sfxVolume, t, 0.05);
    }
    if (this.ctx && this.voiceBus) {
      const t = this.ctx.currentTime;
      this.voiceBus.gain.cancelScheduledValues(t);
      this.voiceBus.gain.setTargetAtTime(this._muted ? 0.0 : 0.92 * this._sfxVolume, t, 0.05);
    }
  }

  setTrack(idx: number): void {
    this._trackIdx = ((idx % 3) + 3) % 3;
    const rates = [1.0, 0.92, 1.06];
    const freqs = [9600, 6200, 11400];
    if (this.bgmSrc) {
      try {
        this.bgmSrc.playbackRate.value = rates[this._trackIdx];
      } catch {
        /* ignore */
      }
    }
    if (this.musicFilter && this.ctx) {
      this.musicFilter.frequency.setTargetAtTime(freqs[this._trackIdx], this.ctx.currentTime, 0.12);
    }
  }

  set muted(val: boolean) {
    this._muted = val;
    if (this.ctx && this.musicBus) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(val ? 0.0 : 0.42 * this._bgmVolume, t, 0.14);
      if (!val && !this.bgmSrc && this.buffers.has('turntable_lofi')) {
        this.startBgmLoop();
      }
    }
    if (this.ctx && this.sfxBus) {
      const t = this.ctx.currentTime;
      this.sfxBus.gain.cancelScheduledValues(t);
      this.sfxBus.gain.setTargetAtTime(val ? 0.0 : 0.95 * this._sfxVolume, t, 0.08);
    }
    if (this.ctx && this.voiceBus) {
      const t = this.ctx.currentTime;
      this.voiceBus.gain.cancelScheduledValues(t);
      this.voiceBus.gain.setTargetAtTime(val ? 0.0 : 0.92 * this._sfxVolume, t, 0.08);
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      try {
        if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
          this.ctx = wx.createWebAudioContext();
        } else {
          const Ctor = G.AudioContext || G.webkitAudioContext;
          if (Ctor) this.ctx = new Ctor();
        }
        if (this.ctx) {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -10;
          comp.knee.value = 8;
          comp.ratio.value = 6;
          comp.attack.value = 0.004;
          comp.release.value = 0.18;

          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.92;
          this.masterGain.connect(comp);
          comp.connect(this.ctx.destination);

          this.sfxBus = this.ctx.createGain();
          this.sfxBus.gain.value = this._muted ? 0.0 : 0.95 * this._sfxVolume;
          this.sfxBus.connect(this.masterGain);

          this.voiceBus = this.ctx.createGain();
          this.voiceBus.gain.value = this._muted ? 0.0 : 0.92 * this._sfxVolume;
          this.voiceBus.connect(this.masterGain);

          // Warm vinyl shelf filter on turntable BGM so ASMR foley transients cut cleanly on top
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = [9600, 6200, 11400][this._trackIdx] ?? 9600;
          this.musicFilter = lp;
          this.musicBus = this.ctx.createGain();
          this.musicBus.gain.value = this._muted ? 0.0 : 0.42 * this._bgmVolume;
          this.musicBus.connect(lp);
          lp.connect(this.masterGain);
        }
      } catch {
        return null;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.ctx && !this.decodingStarted) {
      this.decodingStarted = true;
      void this.decodeAllSamples(this.ctx);
    }

    return this.ctx;
  }

  private async decodeAllSamples(ctx: AudioContext): Promise<void> {
    const jobs = Object.entries(SFX_BASE64).map(async ([name, b64]) => {
      try {
        const ab = decodeBase64ToArrayBuffer(b64);
        const audioBuf = await ctx.decodeAudioData(ab);
        this.buffers.set(name, audioBuf);
        if (name === 'turntable_lofi' && !this.bgmSrc) {
          this.startBgmLoop();
        }
      } catch {
        /* ignore decode failure on unsupported runtime */
      }
    });
    await Promise.all(jobs);
  }

  private startBgmLoop(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    const buf = this.buffers.get('turntable_lofi');
    if (!ctx || !bus || !buf || this.bgmSrc) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = [1.0, 0.92, 1.06][this._trackIdx] ?? 1.0;
      const fadeGain = ctx.createGain();
      const t = ctx.currentTime;
      fadeGain.gain.setValueAtTime(0.0001, t);
      fadeGain.gain.linearRampToValueAtTime(1.0, t + 0.9);
      src.connect(fadeGain);
      fadeGain.connect(bus);
      src.start(t);
      this.bgmSrc = src;
    } catch {
      /* ignore */
    }
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && !this._muted && !this.bgmSrc && this.buffers.has('turntable_lofi')) {
      this.startBgmLoop();
    }
  }

  private playSample(prefix: string, gain = 0.85, rate = 1.0, delay = 0, jitter = 0.055): boolean {
    if (this._muted) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return false;

    const list = this.variantsByPrefix.get(prefix);
    const key = list && list.length > 0 ? list[Math.floor(Math.random() * list.length)] : prefix;
    const buf = this.buffers.get(key);
    if (!buf) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, rate * (1 + (Math.random() * 2 - 1) * jitter));

    const g = ctx.createGain();
    g.gain.value = gain * (1 + (Math.random() * 2 - 1) * jitter * 0.5);

    src.connect(g);
    g.connect(this.sfxBus);
    src.start(ctx.currentTime + delay);
    return true;
  }

  private fallbackTone(freq: number, dur: number, vol: number, delay = 0): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playPick(): void {
    if (!this.playSample('asmr_pick', 0.82, 1.02, 0, 0.06)) {
      this.fallbackTone(560, 0.06, 0.08);
    }
  }

  playDrop(): void {
    if (!this.playSample('asmr_drop', 0.94, 1.0, 0, 0.05)) {
      this.fallbackTone(240, 0.08, 0.12);
    }
  }

  playClink(count = 1): void {
    const n = Math.min(3, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const rate = 0.96 + i * 0.06;
      if (!this.playSample('asmr_clink', 0.78 - i * 0.08, rate, i * 0.055, 0.04)) {
        this.fallbackTone(1480 * rate, 0.12, 0.06, i * 0.055);
      }
    }
  }

  playCakePop(count = 1): void {
    const n = Math.min(3, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const rate = 0.95 + i * 0.055;
      if (!this.playSample('asmr_cake_pop', 0.82 - i * 0.08, rate, i * 0.05, 0.05)) {
        this.fallbackTone(420 * rate, 0.08, 0.07, i * 0.05);
      }
    }
  }

  playPack(combo = 1): void {
    if (combo >= 2) {
      const rate = combo >= 3 ? 1.06 : 1.0;
      if (this.playSample('asmr_combo', 0.92, rate, 0, 0.02)) return;
    }
    if (!this.playSample('asmr_pack', 0.90, 1.0, 0, 0.03)) {
      this.fallbackTone(660, 0.24, 0.10);
    }
  }

  playRibbon(): void {
    if (!this.playSample('asmr_ribbon', 0.86, 1.0, 0, 0.04)) {
      this.fallbackTone(980, 0.12, 0.07);
    }
  }

  playBoxOpen(): void {
    if (!this.playSample('asmr_box_open', 0.90, 1.0, 0, 0.03)) {
      this.fallbackTone(740, 0.18, 0.09);
    }
  }

  playUnlock(): void {
    if (!this.playSample('asmr_cloche', 0.88, 1.0, 0, 0.02)) {
      this.fallbackTone(1120, 0.26, 0.08);
    }
  }

  playUndo(): void {
    if (!this.playSample('asmr_undo', 0.78, 1.0, 0, 0.03)) {
      this.fallbackTone(420, 0.08, 0.07);
    }
  }

  playWin(): void {
    if (!this.playSample('asmr_win', 0.98, 1.0, 0.08, 0.01)) {
      this.fallbackTone(880, 0.35, 0.10, 0.08);
    }
    this.playWinVoice();
  }

  // ── Breeze TTS 2 Expressive Chinese Voiceovers (Non-Overlapping Priority Voice Channel!) ──

  private playVoiceClip(key: string, priority: number, gain = 0.95, delay = 0): boolean {
    if (this._muted || this._sfxVolume <= 0.01) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.voiceBus) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;

    const now = ctx.currentTime;
    if (now - this.lastVoiceTime < 0.32 && priority < this.lastVoicePriority) {
      return false;
    }

    // Smoothly fade out any currently speaking clip so voices NEVER talk over each other!
    if (this.activeVoiceSrc && this.activeVoiceGain) {
      try {
        this.activeVoiceGain.gain.cancelScheduledValues(now);
        this.activeVoiceGain.gain.setTargetAtTime(0.0001, now, 0.018);
        this.activeVoiceSrc.stop(now + 0.06);
      } catch {
        /* ignore */
      }
      this.activeVoiceSrc = null;
      this.activeVoiceGain = null;
    }

    const t0 = now + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // Tiny natural playback micro-variation (+/- 1.5%) keeps repeated lines organic
    src.playbackRate.value = 0.985 + Math.random() * 0.03;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);

    src.connect(g);
    g.connect(this.voiceBus);
    src.start(t0);
    src.onended = () => {
      if (this.activeVoiceSrc === src) {
        this.activeVoiceSrc = null;
        this.activeVoiceGain = null;
      }
    };
    this.activeVoiceSrc = src;
    this.activeVoiceGain = g;
    this.lastVoiceTime = now;
    this.lastVoicePriority = priority;
    return true;
  }

  /** Plays expressive Breeze TTS 2 Chinese elimination voiceover scaled to combo level & perfect clear! */
  playPackVoice(comboLevel: number, isPerfectClear = false, delay = 0.06): void {
    if (isPerfectClear) {
      this.playVoiceClip('vo_clear', 4, 1.0, delay);
      return;
    }
    if (comboLevel >= 5) {
      this.playVoiceClip('vo_combo_5', 4, 1.0, delay);
    } else if (comboLevel === 4) {
      this.playVoiceClip('vo_combo_4', 3, 0.98, delay);
    } else if (comboLevel === 3) {
      this.playVoiceClip('vo_combo_3', 3, 0.96, delay);
    } else if (comboLevel === 2) {
      this.playVoiceClip('vo_combo_2', 2, 0.94, delay);
    } else {
      // Single-pack tasteful cadence: speaks on pack #1, #3, #5... so it feels bright & joyful, never spammy
      this.singlePackVoiceCount++;
      if (this.singlePackVoiceCount === 1 || this.singlePackVoiceCount % 2 === 1) {
        const key = this.singlePackVoiceCount % 4 === 1 ? 'vo_pack_1' : 'vo_pack_2';
        this.playVoiceClip(key, 1, 0.88, delay);
      }
    }
  }

  /** Plays celebratory Breeze TTS 2 Chinese victory voiceover! */
  playWinVoice(): void {
    this.playVoiceClip('vo_win', 5, 1.0, 0.22);
  }

  // ── Bespoke Nintendo-ACNH Acoustic-Modeled Intro, Difficulty & Narrator Audio Suite ──

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Soft pink-tinted beach breeze noise (warm, never harsh static)
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      ch[i] = last * 1.4;
    }
    this.noiseBuf = buf;
    return buf;
  }

  /** Warm wooden marimba note with soft mallet transient & harmonic body (ACNH island timber). */
  private playMarimbaNote(freq: number, dur: number, vol: number, delay = 0, bright = 0.24): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.006, t0);
    osc1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.018);

    // Classic marimba 4th harmonic (2 octaves up) decays faster for woody knock
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 3.98, t0);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(5400, freq * 5.2), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.0), t0 + dur);

    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(vol * bright, t0 + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.09, dur * 0.32));

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(this.sfxBus);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.03);
    osc2.stop(t0 + Math.min(0.11, dur * 0.35) + 0.02);
  }

  /** Crystalline harmonic Nook-Miles bell chime for goal arrival & star milestones. */
  private playSoftBell(freq: number, dur: number, vol: number, delay = 0): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;

    const partials: Array<[number, number, number]> = [
      [1.0, 1.0, dur],
      [2.0, 0.34, dur * 0.62],
      [3.01, 0.14, dur * 0.36],
    ];
    for (const [mult, amp, pdur] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol * amp, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + pdur);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + pdur + 0.02);
    }
  }

  /** Silky coastal sea-breeze filtered whoosh for banner sweeps and goal comet flights. */
  private playBreezeWhoosh(dur: number, fStart: number, fEnd: number, vol: number, delay = 0): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(fStart, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, fEnd), t0 + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  /** Warm woody coastal stamp-thud (for ACNH double-leaf / golden crown seal slam!). */
  private playStampThud(pitch = 155, vol = 0.24, delay = 0): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 1.45, t0);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.56, t0 + 0.11);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  }

  /** Adorable ACNH-style Animalese soft formant voice chirp for 店长阿柴! */
  private playAnimaleseChirp(f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.72);
    osc.frequency.exponentialRampToValueAtTime(f1 * 0.94, t0 + dur);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.min(2600, f1 * 2.1), t0);
    bp.Q.value = 1.6;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.18);
    g.gain.setValueAtTime(vol * 0.85, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Stage 1: Cozy sunlit marimba arpeggio + breeze lift when level goals pop open! */
  playIntroGoalReveal(): void {
    this.playBreezeWhoosh(0.24, 520, 1450, 0.085, 0);
    this.playMarimbaNote(523.25, 0.24, 0.17, 0.02, 0.22); // C5
    this.playMarimbaNote(659.25, 0.26, 0.18, 0.085, 0.24); // E5
    this.playMarimbaNote(783.99, 0.30, 0.19, 0.15, 0.26); // G5
    this.playSoftBell(1046.5, 0.38, 0.11, 0.21); // C6 sparkle
  }

  /** Stage 2: Silky sea-breeze comet whoosh as each goal token launches toward top HUD! */
  playIntroGoalWhoosh(idx = 0): void {
    const step = Math.pow(1.122, idx);
    this.playBreezeWhoosh(0.28, 620 * step, 2100 * step, 0.11, 0);
    this.playMarimbaNote(783.99 * step, 0.16, 0.11, 0.02, 0.20);
    this.playSoftBell(1174.66 * step, 0.22, 0.08, 0.08);
  }

  /** Stage 2 Arrival: Crisp clay-pop + bright ascending Nook-Miles bell lock-in on top HUD! */
  playIntroGoalLand(idx = 0): void {
    const notes = [1046.5, 1318.5, 1567.98]; // C6 -> E6 -> G6
    const freq = notes[Math.min(notes.length - 1, idx)];
    this.playStampThud(190 + idx * 25, 0.14, 0);
    this.playSoftBell(freq, 0.34, 0.16, 0.01);
    this.playSample('asmr_clink', 0.45, 1.04 + idx * 0.08, 0.01, 0.03);
  }

  /** Hard Level Opening: Upbeat Nintendo island-challenge percussion + coral sweep + double-leaf stamp! */
  playIntroHardFanfare(): void {
    this.playBreezeWhoosh(0.32, 420, 1900, 0.15, 0);
    // Crisp wooden bongo double-tap + warm rising D-major island sting
    this.playStampThud(145, 0.22, 0.02);
    this.playStampThud(196, 0.26, 0.12);
    this.playMarimbaNote(587.33, 0.24, 0.20, 0.04, 0.28); // D5
    this.playMarimbaNote(739.99, 0.24, 0.20, 0.11, 0.28); // F#5
    this.playMarimbaNote(880.0, 0.28, 0.22, 0.18, 0.30); // A5
    this.playMarimbaNote(1174.66, 0.42, 0.23, 0.25, 0.24); // D6
    this.playSoftBell(1174.66, 0.48, 0.14, 0.26);
    this.playSoftBell(1479.98, 0.44, 0.11, 0.33); // F#6 sparkle
    this.playSample('asmr_ribbon', 0.55, 1.08, 0.10, 0.03);
  }

  /** Super Hard / Chapter Boss Opening: Grand ACNH festival exam drum bloom + heroic island fanfare + crown stamp! */
  playIntroSuperHardFanfare(): void {
    this.playBreezeWhoosh(0.42, 340, 2400, 0.17, 0);
    // Resonant double island-taiko bloom + crown stamp slam
    this.playStampThud(112, 0.30, 0.01);
    this.playStampThud(148, 0.24, 0.13);
    this.playStampThud(196, 0.32, 0.26);
    // Lush major-9th celebratory Nintendo island fanfare (C5 -> E5 -> G5 -> B5 -> D6 -> G6!)
    this.playMarimbaNote(523.25, 0.28, 0.21, 0.03, 0.30); // C5
    this.playMarimbaNote(659.25, 0.28, 0.21, 0.10, 0.30); // E5
    this.playMarimbaNote(783.99, 0.32, 0.23, 0.17, 0.32); // G5
    this.playMarimbaNote(987.77, 0.36, 0.22, 0.25, 0.30); // B5
    this.playMarimbaNote(1174.66, 0.44, 0.23, 0.32, 0.28); // D6
    // Sparkling crown bell chord bloom on top!
    this.playSoftBell(1046.5, 0.56, 0.15, 0.34); // C6
    this.playSoftBell(1318.5, 0.56, 0.14, 0.37); // E6
    this.playSoftBell(1567.98, 0.62, 0.16, 0.41); // G6
    this.playSample('asmr_combo', 0.52, 1.06, 0.24, 0.02);
  }

  /** Cute non-interrupting ACNH bubble-pop cue when 店长阿柴 opens a speech bubble! */
  playNarratorPop(mood: 'guide' | 'cheer' | 'wink' | 'alert' = 'guide'): void {
    this.playStampThud(240, 0.09, 0);
    if (mood === 'cheer') {
      this.playSoftBell(1318.5, 0.22, 0.075, 0.04);
    } else if (mood === 'alert') {
      this.playMarimbaNote(880, 0.16, 0.095, 0.02, 0.24);
    }
  }

  /** Expressive non-verbal Animalese vowel speech chirp synced to typewriter text reveal (ZERO spoken words!). */
  playDialogueChirp(mood: 'guide' | 'cheer' | 'wink' | 'alert', charIndex: number): void {
    if (this._muted || this._sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    // Deterministic gentle syllable contour hash so each phrase has musical conversational prosody!
    const h = Math.abs(Math.sin(charIndex * 12.9898 + 4.1414) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(charIndex * 78.233 + 1.37) * 19341.23) % 1;

    let baseF = 445;
    let glide = 1.24;
    let dur = 0.056;
    let vol = 0.115;

    if (mood === 'cheer') {
      baseF = 530 + h * 155;
      glide = 1.22 + h2 * 0.18;
      dur = 0.054 + h2 * 0.014;
      vol = 0.125;
    } else if (mood === 'alert') {
      baseF = 475 + h * 130;
      glide = charIndex % 2 === 0 ? 1.28 : 0.88;
      dur = 0.046 + h2 * 0.012;
      vol = 0.125;
    } else if (mood === 'wink') {
      baseF = 460 + h * 125;
      glide = 1.15 + (h2 - 0.3) * 0.26;
      dur = 0.056 + h2 * 0.016;
      vol = 0.115;
    } else {
      // guide: warm gentle friendly Shiba cadence
      baseF = 410 + h * 115;
      glide = 1.14 + h2 * 0.16;
      dur = 0.054 + h2 * 0.014;
      vol = 0.11;
    }

    this.playAnimaleseChirp(baseF, baseF * glide, dur, vol, 0);
  }

  /** Soft gentle paper-dismiss sound when skipping/closing narrator bubble. */
  playNarratorSkip(): void {
    this.playMarimbaNote(587.33, 0.10, 0.10, 0, 0.16);
    this.playMarimbaNote(440.0, 0.12, 0.09, 0.05, 0.14);
  }
}
