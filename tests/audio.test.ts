import { SalonAudio } from '../src/audio/sfx';
import { VINYL_HZ, renderVinyl, vinylLength } from '../src/audio/vinyl';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function audioHost() {
  const gains: Array<{ value: number }> = [];
  const clips: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; loop: boolean }> = [];
  const context = {
    currentTime: 1, state: 'suspended', sampleRate: VINYL_HZ, destination: {},
    resume: vi.fn(() => { context.state = 'running'; }),
    suspend: vi.fn(() => { context.state = 'suspended'; }),
    createGain() {
      const gain = {
        value: 0, cancelScheduledValues() {},
        setValueAtTime(n: number) { this.value = n; },
        setTargetAtTime(n: number) { this.value = n; },
        linearRampToValueAtTime(n: number) { this.value = n; },
      };
      gains.push(gain);
      return { gain, connect: vi.fn() };
    },
    createBufferSource() {
      const node = { loop: false, playbackRate: {}, start: vi.fn(), stop: vi.fn(), connect: vi.fn() };
      clips.push(node);
      return node;
    },
    createBuffer(_channels: number, length: number) {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    },
    decodeAudioData: vi.fn((bytes: ArrayBuffer, callback: (value: object) => void) => {
      callback({ length: bytes.byteLength });
    }),
  };
  vi.stubGlobal('wx', { createWebAudioContext: () => context });
  vi.stubGlobal('atob', undefined);
  return { context, clips, gains };
}

describe('SalonAudio studio foley & ambient suite', () => {
  it('supports callback decoding, synchronous resume and interruption without changing user settings', async () => {
    const { context, clips, gains } = audioHost();
    const audio = new SalonAudio();
    audio.unlock();
    await Promise.resolve();
    expect(context.decodeAudioData.mock.calls[0][0].byteLength).toBeGreaterThan(0);
    expect(clips.filter(c => c.loop)).toHaveLength(1);
    expect(() => audio.playUiTap()).not.toThrow();
    audio.playPick();
    const count = clips.length;
    audio.setForeground(false);
    audio.playPick();
    expect(clips).toHaveLength(count);
    expect(gains[0].value).toBe(0);
    expect(context.state).toBe('suspended');
    expect(audio.muted).toBe(false);
    audio.muted = true;
    audio.setForeground(true);
    expect(context.state).toBe('running');
    expect(audio.muted).toBe(true);
    audio.setBgmVolume(.6);
    expect(gains[1].value).toBeGreaterThan(0); // effects bus is audible again
    audio.muted = true;
    audio.setSfxVolume(.6);
    expect(audio.muted).toBe(false);
    expect(gains[3].value).toBeGreaterThan(0); // music bus is audible again
  });

  it('crossfades only to the last selected record, even after rapid changes', async () => {
    vi.useFakeTimers();
    const { clips } = audioHost();
    const audio = new SalonAudio();
    audio.unlock();
    await Promise.resolve();
    audio.setTrack(1);
    audio.setTrack(2);
    await vi.runAllTimersAsync();
    const loops = clips.filter(c => c.loop);
    expect(loops).toHaveLength(2);
    expect(loops[0].stop).toHaveBeenCalledOnce();
    expect(loops[1].stop).not.toHaveBeenCalled();
    audio.setTrack(1);
    expect(loops[1].stop).toHaveBeenCalledOnce();
    expect(clips.filter(c => c.loop)).toHaveLength(3);
  });

  it.each([1, 2])('renders record %d at a stable level with a smooth loop point', async side => {
    const pcm = new Float32Array(vinylLength(side));
    await renderVinyl(side, pcm);
    expect(pcm.length / VINYL_HZ).toBeGreaterThan(20);
    let peak = 0;
    let energy = 0;
    for (const value of pcm) {
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
    }
    expect(peak).toBeLessThan(.95);
    expect(Math.sqrt(energy / pcm.length)).toBeGreaterThan(.05);
    expect(Math.abs(pcm[pcm.length - 1] - pcm[0])).toBeLessThan(.01);
  });

  it('safely handles headless/Node runtime without AudioContext across all SFX cues', () => {
    const audio = new SalonAudio();
    expect(audio.muted).toBe(false);
    expect(audio.bgmVolume).toBeCloseTo(0.8, 3);
    expect(audio.sfxVolume).toBeCloseTo(1.0, 3);
    expect(audio.weatherAmbience).toBe('sunny');

    audio.setBgmVolume(0.65);
    audio.setSfxVolume(0.9);
    audio.setTrack(2);
    audio.setWeatherAmbience('rainy_mint');
    expect(audio.bgmVolume).toBeCloseTo(0.65, 3);
    expect(audio.sfxVolume).toBeCloseTo(0.9, 3);
    expect(audio.trackIdx).toBe(2);
    expect(audio.weatherAmbience).toBe('rainy_mint');

    // Exercise every gameplay, UI, tool, intro, narrator, and character audio hook cleanly
    expect(() => {
      audio.unlock();
      audio.playPick();
      audio.playDrop();
      audio.playClink(2);
      audio.playCakePop(2);
      audio.playPack(1);
      audio.playPack(3);
      audio.playPack(5);
      audio.playRibbon();
      audio.playBoxOpen();
      audio.playUnlock();
      audio.playUndo();
      audio.playWin();
      audio.playPackVoice(1, false);
      audio.playPackVoice(4, false);
      audio.playPackVoice(2, true);
      audio.playWinVoice();
      audio.playIntroGoalReveal();
      audio.playIntroGoalWhoosh(1);
      audio.playIntroGoalLand(2);
      audio.playIntroHardFanfare();
      audio.playIntroSuperHardFanfare();
      audio.playNarratorPop('cheer');
      audio.playDialogueChirp('guide', 3);
      audio.playNarratorSkip();

      // New fine-grained ACNH UI & tactile gameplay cues
      audio.playUiTap();
      audio.playUiTab();
      audio.playModalOpen();
      audio.playModalClose();
      audio.playToggle(true);
      audio.playToggle(false);
      audio.playSliderTick(0.45);
      audio.playTipPop();
      audio.playThemeSwitch('weather', 'rainy_mint');
      audio.playThemeSwitch('weather', 'starry_breeze');
      audio.playThemeSwitch('weather', 'sunny');
      audio.playThemeSwitch('vista', 'windmill_meadow');
      audio.playThemeSwitch('table', 'honey_wood');
      audio.playVinylSwitch(1);
      audio.playVinylSwitch(-1);
      audio.playRewardChest();
      audio.playHoverCell(1, 2, false);
      audio.playHoverCell(1, 2, true);
      audio.playInvalidDrop();
      audio.playToolSelect('smash', true);
      audio.playToolSelect('smash', false);
      audio.playToolSelect('clearCol', true);
      audio.playHammerSmash();
      audio.playRerollShuffle();
      audio.playWandClear();
      audio.playGoalArcArrive('pack');
      audio.playGoalArcArrive('cooler');
      audio.playStarMilestone(1);
      audio.playStarMilestone(2);
      audio.playStarMilestone(3);
      audio.playVictoryStarStamp(1);
      audio.playVictoryStarStamp(2);
      audio.playVictoryStarStamp(3);
      audio.playRescuePrompt();
      audio.playLowMovesPulse(1);
      audio.playLowMovesPulse(3);
      audio.playCrabTap();
      audio.playGuestPoke('bunny');
      audio.playGuestPoke('bear');
    }).not.toThrow();

    // Mute clamping & unmute behavior
    audio.muted = true;
    expect(audio.muted).toBe(true);
    audio.setBgmVolume(0.5);
    expect(audio.muted).toBe(false);
  });

  it('clamps volume bounds and wraps track index safely', () => {
    const audio = new SalonAudio();
    audio.setBgmVolume(2.5);
    expect(audio.bgmVolume).toBe(1);
    audio.setBgmVolume(-0.4);
    expect(audio.bgmVolume).toBe(0);

    audio.setSfxVolume(1.8);
    expect(audio.sfxVolume).toBe(1);
    audio.setSfxVolume(-1);
    expect(audio.sfxVolume).toBe(0);

    audio.setTrack(-1);
    expect(audio.trackIdx).toBe(2);
    audio.setTrack(5);
    expect(audio.trackIdx).toBe(2);
  });
});
