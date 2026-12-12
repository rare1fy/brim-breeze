/** The outgoing frame must be fully covered before loading the next board.
 * No screenshots, render targets or browser timers: the live HUD carries the wave. */
export class TideTransition {
  private swap: (() => void) | null = null;
  private elapsed = 0;
  private duration = 0;
  private returning = false;
  private quick = false;

  get active(): boolean { return this.duration > 0; }
  get covered(): boolean { return this.active && this.elapsed === this.duration && !!this.swap; }
  get revealing(): boolean { return this.active && !this.swap; }
  get progress(): number { return this.duration ? this.elapsed / this.duration : 0; }

  start(swap: () => void, style: 'enter' | 'return' | 'retry'): boolean {
    if (this.active) return false;
    this.swap = swap;
    this.elapsed = 0;
    this.quick = style === 'retry';
    this.returning = style === 'return';
    this.duration = this.quick ? 0.16 : 0.27;
    return true;
  }

  step(dt: number): void {
    if (!this.active) return;
    if (this.covered) {
      const apply = this.swap!;
      this.swap = null;
      this.elapsed = 0;
      this.duration = this.quick ? 0.20 : 0.31;
      apply();
      return;
    }
    this.elapsed = Math.min(this.duration, this.elapsed + Math.max(0, dt));
    if (this.revealing && this.elapsed === this.duration) this.reset();
  }

  reset(): void {
    this.swap = null;
    this.elapsed = this.duration = 0;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.active) return;
    const t = this.progress;
    const u = t * t * (3 - 2 * t);
    const phase = (this.revealing ? 1 + t : t) * Math.PI;
    const rise = this.revealing ? 1 - u : u;
    const margin = w * 0.23;
    const edge = h + margin - (h + 2 * margin) * rise;
    const wave = (x: number, offset = 0) => edge + w * (
      0.060 * Math.sin(x / w * 5.9 + phase * 0.76 + offset)
      + 0.023 * Math.sin(x / w * 13 - phase + offset * 0.6));
    ctx.save();
    if (this.returning) { ctx.translate(0, h); ctx.scale(1, -1); }
    const fillWave = (dy: number, offset: number, fill: string | CanvasGradient) => {
      ctx.beginPath();
      ctx.moveTo(-2, h + 2);
      for (let i = 0; i <= 64; i++) {
        const x = (w + 4) * i / 64 - 2;
        ctx.lineTo(x, wave(x, offset) + dy);
      }
      ctx.lineTo(w + 2, h + 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    fillWave(-w * 0.042, -0.23, 'rgba(119,225,212,0.48)');
    fillWave(-w * 0.012, 0, '#fff7dc');
    for (let i = 0; i < 29; i++) {
      const x = w * (i / 28 + 0.008 * Math.sin(phase + i));
      const size = w * (0.023 + 0.011 * Math.cos(2.4 * i + phase));
      ctx.beginPath();
      ctx.arc(x, wave(x) - 0.005 * w, size, 0, Math.PI * 2);
      ctx.fill();
    }
    fillWave(w * 0.012, 0.14, '#9eead2');
    const water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#67ddc4');
    water.addColorStop(0.54, '#24b7b2');
    water.addColorStop(1, '#168ea4');
    fillWave(w * 0.037, 0.32, water);
    ctx.clip();

    // Filtered sunlight and suspended bubbles move independently of the foam.
    ctx.fillStyle = 'rgba(255,251,208,0.075)';
    for (let i = 0; i < 7; i++) {
      const x = (i * 0.29 - 0.23 + 0.034 * Math.cos(phase + i)) * w;
      const width = (i % 2 ? 0.035 : 0.12) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + width, 0);
      ctx.lineTo(x + width * 1.8 - h * 0.39, h); ctx.lineTo(x - h * 0.39, h);
      ctx.fill();
    }
    for (let i = 0; i < 32; i++) {
      const x = w * ((i * 0.618 + 0.018 * Math.sin(i + phase)) % 1);
      const y = h * ((i * 0.367) % 1.22) - w * phase * (0.027 + 0.012 * (i % 3));
      const r = w * (0.004 + (i % 5) * 0.004);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(234,255,237,0.16)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.73, 3.45, 4.85);
      ctx.strokeStyle = 'rgba(255,255,244,0.64)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    // Carry the sunrise-and-waves motif from the bottle and the gramophone.
    if (rise <= 0.66 || this.quick) return;
    const visibility = Math.min(1, (rise - 0.66) / 0.26);
    const s = w / 390 * (0.86 + visibility * 0.14);
    ctx.save();
    ctx.translate(w / 2, h / 2 + Math.sin(phase) * 12);
    ctx.globalAlpha *= visibility;
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff5d6';
    ctx.lineWidth = 5;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.08 + i * 0.14);
      const r = 47 + 2.5 * Math.sin(phase * 1.4 + i);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 37, Math.sin(a) * 37 - 4);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r - 4);
      ctx.stroke();
    }
    const sun = ctx.createLinearGradient(0, -33, 0, 4);
    sun.addColorStop(0, '#fff6ab');
    sun.addColorStop(1, '#ffb54f');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(0, -4, 28, Math.PI, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ['#fff7dd', '#bdf6db', '#7fe2cd'][i];
      ctx.lineWidth = 6 - i;
      ctx.beginPath();
      for (let x = -44 + i * 7; x <= 44 - i * 7; x++) {
        ctx.lineTo(x, 5 + i * 11 + Math.sin(x * 0.101 + phase + i * 0.68) * 3.2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
