// 《满盘啦！》 ASMR Foley & Spinning Beach Vinyl Turntable Audio Engine.
// Decodes inline Base64 MP3 samples cleanly with zero external network calls (strict CSP & WeChat Mini-Game safe!),
// layers natural pitch/gain micro-jitter across multi-take ASMR clips, and drives the seamless vinyl BGM loop!

import { SFX_BASE64 } from '../assets/sfxData';
import type { ToolId } from '../core/types';
import { G } from '../platform/index';
import type { WeatherId } from '../present/look/weather';
import { decodeBase64 } from '../present/models/tinyInflate';
import { renderVinyl, VINYL_HZ, vinylLength } from './vinyl';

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
  private bgmFade: GainNode | null = null;
  private playingTrack = -1;
  private rendering = new Set<number>();
  private foreground = true;
  private ambientBus: GainNode | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private ambientStarted = false;
  private _weather: WeatherId = 'sunny';
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly variantsByPrefix = new Map<string, string[]>();
  private noiseBuf: AudioBuffer | null = null;
  private ambientNoiseBuf: AudioBuffer | null = null;
  private lastHoverTime = -10;
  private lastSliderTickTime = -10;
  private lastArcArriveTime = -10;
  private arcArriveStreak = 0;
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

  get weatherAmbience(): WeatherId {
    return this._weather;
  }

  /** Smoothly crossfades the subtle procedural ocean-surf / cozy-rain ambient bed to match live weather! */
  setWeatherAmbience(weather: WeatherId): void {
    this._weather = weather;
    this.applyWeatherAmbienceToGraph();
  }

  private applyWeatherAmbienceToGraph(): void {
    if (!this.ctx || !this.surfGain || !this.surfFilter || !this.rainGain) return;
    const t = this.ctx.currentTime;
    const isRain = this._weather === 'rainy_mint';
    const isEvening = this._weather === 'starry_breeze' || this._weather === 'lavender_dusk';
    const isSunset = this._weather === 'sakura_sunset';

    const targetSurf = isRain ? 0.34 : isEvening ? 0.68 : isSunset ? 0.80 : 0.90;
    const targetCutoff = isRain ? 310 : isEvening ? 330 : isSunset ? 410 : 490;
    const targetRain = isRain ? 0.68 : 0.0001;

    try {
      this.surfGain.gain.cancelScheduledValues(t);
      this.surfGain.gain.setTargetAtTime(targetSurf, t, 0.45);
      this.surfFilter.frequency.cancelScheduledValues(t);
      this.surfFilter.frequency.setTargetAtTime(targetCutoff, t, 0.45);
      this.rainGain.gain.cancelScheduledValues(t);
      this.rainGain.gain.setTargetAtTime(targetRain, t, 0.45);
    } catch {
      /* ignore runtime audio param scheduling quirks */
    }
  }

  setBgmVolume(vol: number): void {
    this._bgmVolume = Math.max(0, Math.min(1, vol));
    if (this._bgmVolume > 0.01 && this._muted) this.muted = false;
    if (this.ctx && this.musicBus) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(this._muted ? 0.0 : 0.42 * this._bgmVolume, t, 0.08);
    }
    if (this.ctx && this.ambientBus) {
      const t = this.ctx.currentTime;
      this.ambientBus.gain.cancelScheduledValues(t);
      this.ambientBus.gain.setTargetAtTime(this._muted ? 0.0 : 0.16 * this._bgmVolume, t, 0.14);
    }
  }

  setSfxVolume(vol: number): void {
    this._sfxVolume = Math.max(0, Math.min(1, vol));
    if (this._sfxVolume > 0.01 && this._muted) this.muted = false;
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
    this._trackIdx = ((Math.trunc(idx) % 3) + 3) % 3 || 0;
    const freqs = [9600, 6200, 11400];
    if (this.musicFilter && this.ctx) {
      this.musicFilter.frequency.setTargetAtTime(freqs[this._trackIdx], this.ctx.currentTime, 0.12);
    }
    this.startBgmLoop();
  }

  set muted(val: boolean) {
    this._muted = val;
    if (this.ctx && this.musicBus) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(val ? 0.0 : 0.42 * this._bgmVolume, t, 0.14);
      if (!val) this.startBgmLoop();
    }
    if (this.ctx && this.ambientBus) {
      const t = this.ctx.currentTime;
      this.ambientBus.gain.cancelScheduledValues(t);
      this.ambientBus.gain.setTargetAtTime(val ? 0.0 : 0.16 * this._bgmVolume, t, 0.14);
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

  // App suspension and the player's persistent mute preference are independent.
  setForeground(active: boolean): void {
    this.foreground = active;
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.masterGain) this.masterGain.gain.value = active ? .92 : 0;
    try {
      const op = active ? ctx.resume?.() : ctx.suspend?.();
      op?.catch(() => {}); // some mini-game implementations return void
    } catch { /* retry audio focus on the next tap */ }
    if (active) this.startBgmLoop();
  }

  private ensureContext(synthesis = true): AudioContext | null {
    if (!this.foreground) return null;
    if (!this.ctx) {
      try {
        if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
          this.ctx = wx.createWebAudioContext();
        } else {
          const Ctor = G.AudioContext || G.webkitAudioContext;
          if (Ctor) this.ctx = new Ctor();
        }
        if (this.ctx) {
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.92;
          const comp = this.ctx.createDynamicsCompressor?.();
          if (comp) {
            comp.threshold.value = -10;
            comp.knee.value = 8;
            comp.ratio.value = 6;
            comp.attack.value = 0.004;
            comp.release.value = 0.18;
            this.masterGain.connect(comp);
            comp.connect(this.ctx.destination);
          } else {
            this.masterGain.connect(this.ctx.destination);
          }

          this.sfxBus = this.ctx.createGain();
          this.sfxBus.gain.value = this._muted ? 0.0 : 0.95 * this._sfxVolume;
          this.sfxBus.connect(this.masterGain);

          this.voiceBus = this.ctx.createGain();
          this.voiceBus.gain.value = this._muted ? 0.0 : 0.92 * this._sfxVolume;
          this.voiceBus.connect(this.masterGain);

          // Warm vinyl shelf filter on turntable BGM so ASMR foley transients cut cleanly on top
          this.musicBus = this.ctx.createGain();
          this.musicBus.gain.value = this._muted ? 0.0 : 0.42 * this._bgmVolume;
          const lp = this.ctx.createBiquadFilter?.();
          if (lp) {
            lp.type = 'lowpass';
            lp.frequency.value = [9600, 6200, 11400][this._trackIdx] ?? 9600;
            this.musicFilter = lp;
            this.musicBus.connect(lp);
            lp.connect(this.masterGain);
          } else {
            this.musicBus.connect(this.masterGain);
          }

          // Dedicated coastal ambient soundscape bus (gentle ocean surf / rainy-mint patter, 0 KB bundle cost!)
          this.ambientBus = this.ctx.createGain();
          this.ambientBus.gain.value = this._muted ? 0.0 : 0.16 * this._bgmVolume;
          this.ambientBus.connect(this.masterGain);
          this.startAmbientBed(this.ctx);
        }
      } catch {
        return null;
      }
    }

    if (this.ctx && ['suspended', 'interrupted'].includes(this.ctx.state)) {
      try { this.ctx.resume?.()?.catch(() => {}); } catch { /* retry on next gesture */ }
    }

    if (this.ctx && !this.decodingStarted) {
      this.decodingStarted = true;
      void this.decodeAllSamples(this.ctx);
      this.startBgmLoop();
    }

    // Keep sample playback working on reduced mini-game audio implementations.
    if (synthesis && this.ctx && (!this.ctx.createOscillator || !this.ctx.createBiquadFilter || !this.ctx.createBuffer)) return null;
    return this.ctx;
  }

  private async decodeAllSamples(ctx: AudioContext): Promise<void> {
    const jobs = Object.entries(SFX_BASE64).map(async ([name, b64]) => {
      try {
        const ab = decodeBase64(b64).buffer;
        // Mini-games may lack atob and use the callback-only Web Audio API.
        const audioBuf = await new Promise<AudioBuffer>((resolve, reject) => {
          ctx.decodeAudioData(ab, resolve, reject)?.then(resolve, reject);
        });
        this.buffers.set(name, audioBuf);
        if (name === 'turntable_lofi') this.startBgmLoop();
      } catch {
        /* ignore decode failure on unsupported runtime */
      }
    });
    await Promise.all(jobs);
  }

  private startBgmLoop(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    const track = this._trackIdx;
    if (!ctx || !bus || !this.foreground || this._muted || track === this.playingTrack) return;
    const key = track === 0 ? 'turntable_lofi' : 'vinyl_' + track;
    const buf = this.buffers.get(key);
    try {
      if (!buf) {
        if (track && !this.rendering.has(track)) {
          const record = ctx.createBuffer(1, vinylLength(track), VINYL_HZ);
          this.rendering.add(track);
          void renderVinyl(track, record.getChannelData(0)).then(() => {
            this.buffers.set(key, record);
            if (track === this._trackIdx) this.startBgmLoop();
          }).catch(() => {}).finally(() => this.rendering.delete(track));
        }
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const fadeGain = ctx.createGain();
      const t = ctx.currentTime;
      fadeGain.gain.setValueAtTime(0.0001, t);
      fadeGain.gain.linearRampToValueAtTime(1, t + (this.bgmSrc ? .38 : .9));
      src.connect(fadeGain);
      fadeGain.connect(bus);
      if (this.bgmSrc && this.bgmFade) {
        const fade = this.bgmFade.gain;
        const level = fade.value;
        fade.cancelScheduledValues(t);
        fade.setValueAtTime(level, t);
        fade.linearRampToValueAtTime(0, t + .32);
        this.bgmSrc.stop(t + .33);
      }
      src.start(t);
      this.bgmSrc = src;
      this.bgmFade = fadeGain;
      this.playingTrack = track;
    } catch {
      /* ignore */
    }
  }

  private getAmbientNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.ambientNoiseBuf && this.ambientNoiseBuf.sampleRate === ctx.sampleRate) return this.ambientNoiseBuf;
    // Seamless 2.6s cross-faded warm pink-noise loop (zero seam clicks!)
    const len = Math.max(1, Math.floor(ctx.sampleRate * 2.6));
    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.16), Math.floor(len * 0.2));
    const raw = new Float32Array(len + fadeLen);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      raw[i] = (b0 + b1 + b2 + w * 0.06) * 0.95;
    }
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      if (i < fadeLen) {
        const u = i / fadeLen;
        ch[i] = raw[i] * u + raw[len + i] * (1 - u);
      } else {
        ch[i] = raw[i];
      }
    }
    this.ambientNoiseBuf = buf;
    return buf;
  }

  private startAmbientBed(ctx: AudioContext): void {
    if (this.ambientStarted || !this.ambientBus || !ctx.createBiquadFilter || !ctx.createOscillator) return;
    this.ambientStarted = true;
    try {
      const loopBuf = this.getAmbientNoiseBuffer(ctx);

      // Layer 1: Gentle sunlit ocean surf ebb & flow (~8.2s natural wave breathing!)
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = loopBuf;
      surfSrc.loop = true;

      const surfLp = ctx.createBiquadFilter();
      surfLp.type = 'lowpass';
      surfLp.frequency.value = 480;
      surfLp.Q.value = 0.55;

      const surfWaveGain = ctx.createGain();
      surfWaveGain.gain.value = 0.82;

      const surfOut = ctx.createGain();
      surfOut.gain.value = 0.85;

      // Ultra-slow wave LFO gently lifts & settles surf filter cutoff + tide swell
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.122;
      const lfoFilterDepth = ctx.createGain();
      lfoFilterDepth.gain.value = 210;
      const lfoAmpDepth = ctx.createGain();
      lfoAmpDepth.gain.value = 0.18;
      lfo.connect(lfoFilterDepth);
      lfoFilterDepth.connect(surfLp.frequency);
      lfo.connect(lfoAmpDepth);
      lfoAmpDepth.connect(surfWaveGain.gain);

      surfSrc.connect(surfLp);
      surfLp.connect(surfWaveGain);
      surfWaveGain.connect(surfOut);
      surfOut.connect(this.ambientBus);

      // Layer 2: Velvety rainy-mint coastal patter (crossfades in smoothly during rainy_mint weather!)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = loopBuf;
      rainSrc.loop = true;
      rainSrc.playbackRate.value = 1.38;

      const rainBp = ctx.createBiquadFilter();
      rainBp.type = 'bandpass';
      rainBp.frequency.value = 1880;
      rainBp.Q.value = 0.62;

      const rainOut = ctx.createGain();
      rainOut.gain.value = 0.0001;

      rainSrc.connect(rainBp);
      rainBp.connect(rainOut);
      rainOut.connect(this.ambientBus);

      const t = ctx.currentTime;
      surfSrc.start(t);
      lfo.start(t);
      rainSrc.start(t);

      this.surfFilter = surfLp;
      this.surfGain = surfOut;
      this.rainGain = rainOut;
      this.applyWeatherAmbienceToGraph();
    } catch {
      /* ignore if WebAudio environment omits LFO/loop modulation */
    }
  }

  unlock(): void {
    this.ensureContext(false);
  }

  playTitleBeat(beat: number): void {
    if (this._muted || this._sfxVolume === 0) return;
    // Never queue intro notes for later playback on browsers awaiting a gesture.
    if (!this.ctx && typeof wx === 'undefined' && !G.navigator?.userActivation?.hasBeenActive) return;
    if (this.ensureContext()?.state !== 'running') return;
    if (beat === 3) this.playSoftBell(1046.5, .33, .10, 0);
    else this.playMarimbaNote([523.25, 659.25, 783.99][beat], .16, .10, 0);
  }

  private playSample(prefix: string, gain = 0.85, rate = 1.0, delay = 0, jitter = 0.055): boolean {
    if (this._muted || !this._sfxVolume) return false;
    const ctx = this.ensureContext(false);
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

  playTide(returning: boolean, quick: boolean): void {
    this.playBreezeWhoosh(quick ? 0.18 : 0.31, returning ? 1350 : 430, returning ? 430 : 1350, 0.065);
  }

  playPack(combo = 1, total = combo): void {
    // Layer rising musical island marimba + sparkle bell scaled to combo level (1..5+) over the ASMR pack core!
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseNote = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, combo - 1))];
    this.playMarimbaNote(baseNote, 0.22, 0.13, 0.015, 0.26);
    if (combo > 1 && combo < total) return;
    if (combo >= 2) {
      this.playSoftBell(baseNote * 1.5, 0.34, 0.085 + Math.min(0.05, combo * 0.012), 0.055);
      if (combo >= 3) {
        this.playSoftBell(baseNote * 2.0, 0.42, 0.09, 0.11);
      }
      const rate = Math.min(1.14, 1.0 + (combo - 2) * 0.045);
      if (this.playSample('asmr_combo', 0.92, rate, 0, 0.02)) return;
    }
    if (!this.playSample('asmr_pack', 0.90, 1.0, 0, 0.03)) {
      this.fallbackTone(660, 0.24, 0.10);
    }
  }

  playRibbon(): void {
    // Crisp hemp-rope untie pluck layered over ASMR ribbon foley
    this.playMarimbaNote(349.23, 0.11, 0.09, 0, 0.28);
    this.playMarimbaNote(523.25, 0.13, 0.085, 0.042, 0.24);
    if (!this.playSample('asmr_ribbon', 0.86, 1.0, 0, 0.04)) {
      this.fallbackTone(980, 0.12, 0.07);
    }
  }

  playBoxOpen(): void {
    // Cooler latch pop + twin sparkling ice-cube tinkles layered over ASMR box open!
    this.playStampThud(210, 0.12, 0);
    this.playSoftBell(1760, 0.18, 0.055, 0.045);
    this.playSoftBell(2349.3, 0.22, 0.048, 0.095);
    if (!this.playSample('asmr_box_open', 0.90, 1.0, 0, 0.03)) {
      this.fallbackTone(740, 0.18, 0.09);
    }
  }

  playUnlock(): void {
    // Airy glass-cloche lift sparkle layered over ASMR cloche chime!
    this.playBreezeWhoosh(0.18, 900, 2200, 0.055, 0);
    this.playSoftBell(1318.5, 0.28, 0.07, 0.03);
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

  // ── Fish Audio Drama 3 Expressive Chinese Voiceovers (Non-Overlapping Priority Voice Channel!) ──

  private playVoiceClip(key: string, priority: number, gain = 0.95, delay = 0): boolean {
    if (this._muted || this._sfxVolume <= 0.01) return false;
    const ctx = this.ensureContext(false);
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

  /** Plays expressive Fish Audio Drama 3 Chinese elimination voiceover scaled to combo level & perfect clear! */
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

  /** Plays celebratory Fish Audio Drama 3 Chinese victory voiceover! */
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

  // ── Fine-Grained ACNH UI, Micro-Foley, Tool Signatures & Character Interaction Suite ──

  /** Crisp rounded ACNH bubble/wood button tap (replaces generic tray-pick on UI controls!). */
  playUiTap(): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, t0);
    osc.frequency.exponentialRampToValueAtTime(790, t0 + 0.028);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.125, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }

  /** Light wooden page/tab switch detent (for U07 page flips, U08/U10/U11 tabs). */
  playUiTab(): void {
    this.playMarimbaNote(659.25, 0.075, 0.09, 0, 0.22);
    this.playMarimbaNote(880.0, 0.09, 0.095, 0.028, 0.24);
  }

  /** Airy warm upward ACNH bubble-pop bloom when opening any overlay/modal card. */
  playModalOpen(): void {
    this.playBreezeWhoosh(0.14, 480, 1280, 0.055, 0);
    this.playMarimbaNote(440.0, 0.11, 0.10, 0, 0.18);
    this.playMarimbaNote(659.25, 0.14, 0.11, 0.04, 0.22);
    this.playSoftBell(987.77, 0.20, 0.055, 0.075);
  }

  /** Gentle downward wooden tuck when dismissing a modal or canceling a tray back to dock. */
  playModalClose(): void {
    this.playMarimbaNote(659.25, 0.095, 0.095, 0, 0.16);
    this.playMarimbaNote(493.88, 0.11, 0.09, 0.036, 0.14);
  }

  /** Tactile two-pitch Nintendo switch click for toggle controls (on = upward snap, off = downward tuck). */
  playToggle(on: boolean): void {
    if (on) {
      this.playMarimbaNote(523.25, 0.07, 0.10, 0, 0.24);
      this.playMarimbaNote(783.99, 0.10, 0.115, 0.032, 0.26);
    } else {
      this.playMarimbaNote(659.25, 0.07, 0.095, 0, 0.18);
      this.playMarimbaNote(440.0, 0.10, 0.095, 0.032, 0.16);
    }
  }

  /** Throttled subtle pitch-mapped wooden detent while sliding BGM/SFX volume sliders. */
  playSliderTick(val01: number): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    if (now - this.lastSliderTickTime < 0.052) return;
    this.lastSliderTickTime = now;
    const f = 390 + Math.max(0, Math.min(1, val01)) * 430;
    this.playMarimbaNote(f, 0.065, 0.08, 0, 0.20);
  }

  /** Bright curious coastal water-drop pop when tapping HUD goal icons for Rich-Text Tips. */
  playTipPop(): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(1180, t0 + 0.068);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.13, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + 0.11);
    this.playSoftBell(1567.98, 0.18, 0.045, 0.03);
  }

  /** Material-matched tactile cue when switching Weather / Seaside Vista / Cafe Tabletop in U11! */
  playThemeSwitch(kind: 'weather' | 'vista' | 'table', id?: string): void {
    if (kind === 'weather') {
      if (id === 'rainy_mint') {
        this.playBreezeWhoosh(0.22, 950, 2100, 0.07, 0);
        this.playSoftBell(1318.5, 0.18, 0.08, 0.02);
        this.playSoftBell(1760.0, 0.20, 0.075, 0.085);
      } else if (id === 'starry_breeze' || id === 'lavender_dusk') {
        this.playBreezeWhoosh(0.24, 520, 1280, 0.06, 0);
        this.playSoftBell(1046.5, 0.34, 0.09, 0.02);
        this.playSoftBell(1567.98, 0.38, 0.08, 0.085);
      } else {
        this.playBreezeWhoosh(0.22, 620, 1680, 0.07, 0);
        this.playMarimbaNote(659.25, 0.16, 0.11, 0.015, 0.22);
        this.playSoftBell(1318.5, 0.26, 0.08, 0.06);
      }
    } else if (kind === 'vista') {
      this.playBreezeWhoosh(0.26, 460, 1550, 0.085, 0);
      this.playMarimbaNote(523.25, 0.18, 0.11, 0.02, 0.20);
      this.playMarimbaNote(783.99, 0.22, 0.12, 0.075, 0.24);
    } else {
      // Tactile maple/ceramic/rattan tabletop knock!
      this.playStampThud(185, 0.14, 0);
      this.playMarimbaNote(392.0, 0.12, 0.12, 0.015, 0.30);
      this.playMarimbaNote(587.33, 0.14, 0.10, 0.065, 0.24);
    }
  }

  /** Cozy vinyl tonearm cue when switching BGM record tracks in U11! */
  playVinylSwitch(dir: 1 | -1 = 1): void {
    this.playStampThud(dir > 0 ? 195 : 165, 0.09, 0);
    this.playMarimbaNote(dir > 0 ? 523.25 : 659.25, 0.09, 0.095, 0.015, 0.20);
    this.playMarimbaNote(dir > 0 ? 698.46 : 493.88, 0.14, 0.105, 0.06, 0.22);
  }

  /** Joyful ACNH gift/chest reward fanfare (for Lobby Supply & Star Chest — never triggers level-win VO!). */
  playRewardChest(): void {
    this.playBreezeWhoosh(0.26, 540, 1850, 0.09, 0);
    this.playMarimbaNote(523.25, 0.20, 0.16, 0.02, 0.26); // C5
    this.playMarimbaNote(659.25, 0.20, 0.16, 0.085, 0.26); // E5
    this.playMarimbaNote(783.99, 0.24, 0.17, 0.15, 0.28); // G5
    this.playMarimbaNote(1046.5, 0.36, 0.19, 0.22, 0.24); // C6
    this.playSoftBell(1318.5, 0.42, 0.11, 0.24);
    this.playSoftBell(1567.98, 0.48, 0.10, 0.30);
    this.playSample('asmr_combo', 0.48, 1.08, 0.18, 0.02);
  }

  /** Ultra-subtle throttled marimba cell-hover tick while dragging a tray; glints softly if hovering a 6-pack match! */
  playHoverCell(row: number, col: number, willPack = false): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    if (now - this.lastHoverTime < 0.058) return;
    this.lastHoverTime = now;

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
    const idx = Math.abs(row * 2 + col) % scale.length;
    this.playMarimbaNote(scale[idx], 0.055, 0.048, 0, 0.18);
    if (willPack) {
      this.playSoftBell(1318.5, 0.16, 0.044, 0.015);
    }
  }

  /** Friendly soft wooden double-knock for invalid drops, empty tool taps, or unavailable undo. */
  playInvalidDrop(): void {
    this.playMarimbaNote(261.63, 0.085, 0.11, 0, 0.22);
    this.playMarimbaNote(207.65, 0.11, 0.11, 0.058, 0.18);
  }

  /** Distinct ready / cancel cue when arming or disarming Hammer or Column-Clear Wand. */
  playToolSelect(tool: ToolId, armed: boolean): void {
    if (!armed) {
      this.playModalClose();
      return;
    }
    if (tool === 'smash') {
      // Confident wooden mallet lift-clack
      this.playStampThud(220, 0.12, 0);
      this.playMarimbaNote(587.33, 0.11, 0.13, 0.02, 0.32);
      this.playMarimbaNote(880.0, 0.14, 0.12, 0.065, 0.28);
    } else if (tool === 'clearCol') {
      // Sparkling sea-wand chime ready cue
      this.playBreezeWhoosh(0.18, 780, 2100, 0.075, 0);
      this.playSoftBell(1046.5, 0.24, 0.095, 0.015);
      this.playSoftBell(1567.98, 0.28, 0.09, 0.07);
    } else {
      this.playUiTap();
    }
  }

  /** Signature chunky coastal wooden mallet smash + sparkling porcelain/ice shatter! */
  playHammerSmash(): void {
    this.playBreezeWhoosh(0.11, 1400, 380, 0.11, 0);
    this.playStampThud(140, 0.30, 0.035);
    this.playMarimbaNote(293.66, 0.14, 0.16, 0.04, 0.36);
    this.playSoftBell(1567.98, 0.24, 0.085, 0.085);
    this.playSoftBell(2093.0, 0.26, 0.07, 0.13);
    this.playSample('asmr_box_open', 0.88, 1.06, 0.04, 0.03);
    this.playSample('asmr_clink', 0.62, 1.14, 0.08, 0.04);
  }

  /** Signature coastal tray-deal shuffle: breezy sweep + 3 rising staggered ceramic tray slides! */
  playRerollShuffle(): void {
    this.playBreezeWhoosh(0.28, 520, 1780, 0.105, 0);
    const notes = [523.25, 659.25, 783.99];
    for (let i = 0; i < 3; i++) {
      const d = 0.035 + i * 0.068;
      this.playMarimbaNote(notes[i], 0.12, 0.115, d, 0.24);
      this.playSample('asmr_pick', 0.56, 0.96 + i * 0.07, d, 0.03);
    }
  }

  /** Signature sea-breeze magic wand column sweep: shimmering ascending celesta arpeggio! */
  playWandClear(): void {
    this.playBreezeWhoosh(0.36, 620, 2600, 0.13, 0);
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0];
    for (let i = 0; i < notes.length; i++) {
      this.playSoftBell(notes[i], 0.34, 0.095, 0.02 + i * 0.038);
    }
    this.playStampThud(190, 0.15, 0.04);
    this.playSample('asmr_cloche', 0.72, 1.08, 0.05, 0.02);
  }

  /** Crisp musical lock-in chime when a 2D flying +100 or cooler badge lands on the Top Goal Island! */
  playGoalArcArrive(kind: 'pack' | 'cooler'): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    if (now - this.lastArcArriveTime < 0.70) {
      this.arcArriveStreak = Math.min(5, this.arcArriveStreak + 1);
    } else {
      this.arcArriveStreak = 0;
    }
    this.lastArcArriveTime = now;

    const pent = [1046.5, 1174.66, 1318.5, 1567.98, 1760.0, 2093.0];
    const f = pent[this.arcArriveStreak];
    if (kind === 'cooler') {
      this.playSoftBell(f * 1.12, 0.28, 0.105, 0);
      this.playMarimbaNote(f * 0.5, 0.12, 0.085, 0.01, 0.28);
    } else {
      this.playSoftBell(f, 0.25, 0.095, 0);
      this.playSample('asmr_clink', 0.34, 1.04 + this.arcArriveStreak * 0.05, 0, 0.03);
    }
  }

  /** Ascending golden shimmer when the in-game goal bar crosses star milestone 1, 2, or 3! */
  playStarMilestone(starIdx: 1 | 2 | 3): void {
    const base = starIdx === 1 ? 1046.5 : starIdx === 2 ? 1318.5 : 1567.98;
    this.playSoftBell(base, 0.34, 0.11, 0);
    this.playSoftBell(base * 1.25, 0.38, 0.09, 0.055);
    if (starIdx === 3) {
      this.playSoftBell(base * 1.5, 0.46, 0.10, 0.11);
    }
  }

  /** Juicy ACNH wooden stamp-thud + ascending harmonic bell chord as each star pops on U14 Victory Card! */
  playVictoryStarStamp(starIdx: 1 | 2 | 3): void {
    const thudPitch = 165 + starIdx * 28;
    this.playStampThud(thudPitch, 0.20, 0);
    if (starIdx === 1) {
      this.playMarimbaNote(783.99, 0.24, 0.16, 0.01, 0.26);
      this.playSoftBell(1046.5, 0.40, 0.13, 0.02);
    } else if (starIdx === 2) {
      this.playMarimbaNote(987.77, 0.26, 0.17, 0.01, 0.28);
      this.playSoftBell(1318.5, 0.44, 0.14, 0.02);
    } else {
      this.playMarimbaNote(1174.66, 0.32, 0.18, 0.01, 0.30);
      this.playSoftBell(1567.98, 0.54, 0.15, 0.02);
      this.playSoftBell(2093.0, 0.60, 0.12, 0.065);
      this.playSample('asmr_clink', 0.48, 1.12, 0.02, 0.02);
    }
  }

  /** Cozy empathetic island marimba sigh when entering U15 Rescue Modal (encouraging, never a harsh buzzer!). */
  playRescuePrompt(): void {
    this.playMarimbaNote(659.25, 0.22, 0.14, 0.02, 0.18); // E5
    this.playMarimbaNote(587.33, 0.22, 0.13, 0.13, 0.16); // D5
    this.playMarimbaNote(523.25, 0.26, 0.13, 0.24, 0.16); // C5
    this.playMarimbaNote(440.0, 0.38, 0.14, 0.36, 0.14); // A4 warm settle
  }

  /** Subtle warm woody warning pulse when movesLeft <= 3 or only 1 empty board cell remains! */
  playLowMovesPulse(urgency: 1 | 2 | 3 = 1): void {
    const f = urgency >= 3 ? 659.25 : urgency === 2 ? 587.33 : 523.25;
    this.playMarimbaNote(f, 0.11, 0.095, 0, 0.22);
    if (urgency >= 2) {
      this.playMarimbaNote(f * 1.122, 0.13, 0.09, 0.095, 0.24);
    }
  }

  /** Playful dual coral-claw clack + cute upward beach chirp when poking the 3D crab in U01/U02! */
  playCrabTap(): void {
    // Two snappy wooden claw-clacks
    this.playMarimbaNote(1396.9, 0.045, 0.12, 0, 0.38);
    this.playMarimbaNote(1661.2, 0.05, 0.125, 0.052, 0.40);
    // Cute cheerful rising chirp
    this.playAnimaleseChirp(580, 940, 0.085, 0.12, 0.07);
  }

  /** Adorable personalized greeting twin-chirp when poking the café guest animal behind the bar! */
  playGuestPoke(animalId?: string): void {
    const pitchByAnimal: Record<string, number> = {
      bunny: 620,
      cat: 560,
      fox: 520,
      puppy: 470,
      bear: 365,
      red_panda: 445,
    };
    const base = (animalId && pitchByAnimal[animalId]) || 500;
    this.playAnimaleseChirp(base, base * 1.28, 0.068, 0.13, 0);
    this.playAnimaleseChirp(base * 1.12, base * 1.44, 0.076, 0.125, 0.082);
    this.playSoftBell(base * 2.4, 0.18, 0.045, 0.09);
  }
}
