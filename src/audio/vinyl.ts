// Long recordings use the platform media decoder. Expanding several full
// stereo tracks into AudioBuffers would compete with the 3D scene for memory.
export type MusicState = 'idle' | 'loading' | 'playing' | 'failed';

interface Player {
  play(): void;
  pause(): void;
  volume(value: number): void;
  dispose(): void;
}

interface RecordSlot {
  index: number;
  player?: Player;
}

function webPlayer(
  url: string, output: GainNode | null, started: () => void, failed: () => void,
): Player {
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  let node: MediaElementAudioSourceNode | undefined;
  let gain: GainNode | undefined;
  if (output) {
    // Some mobile browsers ignore HTMLMediaElement.volume. The gain node
    // also routes the music through the game's master limiter.
    const ctx = output.context as AudioContext;
    if (ctx?.createMediaElementSource) {
      try {
        const channel = ctx.createGain();
        channel.gain.value = 0;
        channel.connect(output);
        node = ctx.createMediaElementSource(audio);
        node.connect(channel);
        gain = channel;
      } catch {
        node?.disconnect();
      }
    }
  }
  audio.src = url;
  audio.onerror = failed;
  audio.onplaying = started;
  let request = 0;
  return {
    play() {
      const id = ++request;
      audio.play()?.catch(() => { if (request === id) failed(); });
    },
    pause() { request++; audio.pause(); },
    volume(v) {
      if (!gain) audio.volume = v;
      else if (v === 0) gain.gain.setValueAtTime(0, gain.context.currentTime);
      else gain.gain.setTargetAtTime(v, gain.context.currentTime, .009);
    },
    dispose() {
      request++;
      audio.onerror = audio.onplaying = null;
      audio.pause();
      node?.disconnect();
      gain?.disconnect();
      audio.removeAttribute('src');
      audio.load();
    },
  };
}

function miniPlayer(path: string, started: () => void, failed: () => void): Player {
  const audio = wx.createInnerAudioContext();
  try {
    audio.loop = true;
    audio.autoplay = false;
    audio.volume = 0;
    audio.onPlay(started);
    audio.onError(failed);
    audio.src = path;
  } catch (err) {
    audio.destroy();
    throw err;
  }
  return {
    play() { audio.play(); },
    pause() { audio.pause(); },
    volume(v) {
      // A host invalidation during a fade must not re-enter the transition.
      try { audio.volume = v; } catch { void Promise.resolve().then(failed); }
    },
    dispose() {
      try {
        audio.offPlay?.(started);
        audio.offError?.(failed);
      } finally {
        audio.destroy();
      }
    },
  };
}

/** One playing record and at most one candidate. Never silence a good record
 * before the replacement has actually begun playing. */
export class RecordPlayer {
  state: MusicState = 'idle';
  private current?: RecordSlot;
  private pending?: RecordSlot;
  private outgoing?: RecordSlot;
  private readonly packages = new Map<string, Promise<void>>();
  private timeout?: ReturnType<typeof setTimeout>;
  private fade?: ReturnType<typeof setTimeout>;
  private mix = 1;
  private level = 0;
  private retryAt = 0;

  constructor(private readonly sources: readonly string[], private readonly changed: () => void) {}

  private status(value: MusicState) {
    if (this.state === value) return;
    this.state = value;
    this.changed();
  }

  private release(slot?: RecordSlot) {
    try { slot?.player?.dispose(); } catch { /* host already destroyed the player */ }
  }

  private applyVolume() {
    this.current?.player?.volume(this.level * this.mix);
    this.outgoing?.player?.volume(this.level * (1 - this.mix));
  }

  private finishFade() {
    clearTimeout(this.fade);
    const old = this.outgoing;
    this.outgoing = undefined;
    this.mix = 1;
    this.release(old);
    this.applyVolume();
  }

  private started(slot: RecordSlot) {
    if (slot !== this.pending) return;
    clearTimeout(this.timeout);
    this.pending = undefined;
    this.outgoing = this.current;
    this.current = slot;
    this.retryAt = 0;
    const begin = Date.now();
    const step = () => {
      this.mix = Math.min(1, Math.max(0, (Date.now() - begin) / 360));
      if (this.mix === 1) return this.finishFade();
      this.applyVolume();
      this.fade = setTimeout(step, 24);
    };
    step();
    this.status('playing');
  }

  private failed(slot: RecordSlot) {
    if (slot === this.pending) {
      clearTimeout(this.timeout);
      this.pending = undefined;
    } else if (slot === this.current) {
      this.current = this.outgoing;
      this.outgoing = undefined;
      this.finishFade();
    } else return;
    this.release(slot);
    this.retryAt = Date.now() + 3000;
    if (!this.pending && this.level > 0) this.status('failed');
  }

  private loadPackage(name: string): Promise<void> {
    let loading = this.packages.get(name);
    if (!loading) {
      loading = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Music package timeout')), 25000);
        try {
          wx.loadSubpackage({
            name,
            success: () => { clearTimeout(timeout); resolve(); },
            fail: (error: unknown) => { clearTimeout(timeout); reject(error); },
          });
        } catch (err) { clearTimeout(timeout); reject(err); }
      }).catch(err => {
        this.packages.delete(name);
        throw err;
      });
      this.packages.set(name, loading);
    }
    return loading;
  }

  private async start(slot: RecordSlot, output: GainNode | null) {
    const started = () => this.started(slot);
    const failed = () => this.failed(slot);
    try {
      if (!slot.player) {
        const src = this.sources[slot.index];
        if (!src) throw new Error('Missing recording');
        if (!src.startsWith('data:') && typeof wx !== 'undefined' && typeof wx.createInnerAudioContext === 'function') {
          const path = src.replace(/^\.?\//, '');
          const pkg = path.split('/')[0];
          if (pkg === 'music' || pkg === 'music2') await this.loadPackage(pkg);
          if (slot !== this.pending) return;
          slot.player = miniPlayer(path, started, failed);
        } else {
          // Keep play() in the initiating gesture, including on Safari.
          slot.player = webPlayer(src, output, started, failed);
        }
      }
      if (slot !== this.pending) return this.release(slot);
      slot.player.volume(0);
      this.timeout = setTimeout(failed, 15000);
      slot.player.play();
    } catch { failed(); }
  }

  update(index: number, volume: number, output: GainNode | null, force = false) {
    this.level = volume;
    if (volume > 0 && this.pending?.index === index) {
      this.applyVolume();
      return;
    }
    if (this.pending) {
      clearTimeout(this.timeout);
      const cancelled = this.pending;
      this.pending = undefined;
      this.release(cancelled);
    }
    if (!volume) {
      this.finishFade();
      // A different selection made while muted must not leave a paused
      // player that would be mistaken for a live fallback after a load error.
      if (this.current && this.current.index !== index) {
        const old = this.current;
        this.current = undefined;
        this.release(old);
      } else if (this.state !== 'idle') {
        try { this.current?.player?.pause(); } catch {
          const old = this.current;
          this.current = undefined;
          this.release(old);
        }
      }
      this.status('idle');
      return;
    }
    if (this.current?.index === index && this.state !== 'idle') {
      this.applyVolume();
      this.status('playing');
      return;
    }
    if (!force && this.state === 'failed' && Date.now() < this.retryAt) {
      this.applyVolume();
      return;
    }
    this.finishFade();
    if (this.current?.index === index) {
      this.pending = this.current;
      this.current = undefined;
    } else {
      this.pending = { index };
    }
    this.status('loading');
    void this.start(this.pending, output);
  }
}
