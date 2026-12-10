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
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private bgmSrc: AudioBufferSourceNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly variantsByPrefix = new Map<string, string[]>();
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
  }
}
