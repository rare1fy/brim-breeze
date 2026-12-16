import { SalonAudio } from '../src/audio/sfx';
import { RecordPlayer } from '../src/audio/vinyl';

vi.mock('../src/assets/music', () => ({
  MUSIC_SOURCES: ['./audio/courtyard.mp3', './music/two.mp3', 'music/three.mp3', 'music2/four.mp3', 'music2/five.mp3'],
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function audioHost() {
  vi.useFakeTimers();
  const makePlayer = () => ({
    onPlay: vi.fn(), onError: vi.fn(),
    play: vi.fn(), pause: vi.fn(), destroy: vi.fn(),
    src: '', loop: false, volume: 0,
  });
  const records: ReturnType<typeof makePlayer>[] = [];
  const loadSubpackage = vi.fn();
  const gains: Array<{ value: number }> = [];
  const clips: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; loop: boolean }> = [];
  const context = {
    currentTime: 1, state: 'suspended', sampleRate: 44100, destination: {},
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
  vi.stubGlobal('wx', {
    createWebAudioContext: () => context,
    loadSubpackage,
    createInnerAudioContext() {
      const record = makePlayer();
      records.push(record);
      return record;
    },
  });
  vi.stubGlobal('atob', undefined);
  return { context, clips, gains, records, loadSubpackage };
}

describe('SalonAudio studio foley & ambient suite', () => {
  it('loads the seaside opening record from music2 on WeChat and shares that download with later tracks', async () => {
    const { loadSubpackage, records } = audioHost();
    const player = new RecordPlayer(['./music2/courtyard.mp3', './music2/dimsum.mp3'], () => {});
    player.update(0, .6, null);
    expect(loadSubpackage.mock.calls[0][0].name).toBe('music2');
    expect(records).toHaveLength(0);
    loadSubpackage.mock.calls[0][0].success();
    await vi.advanceTimersByTimeAsync(0);
    expect(records[0].src).toBe('music2/courtyard.mp3');
    records[0].onPlay.mock.calls[0][0]();
    player.update(1, .6, null);
    await vi.advanceTimersByTimeAsync(0);
    expect(records[1].src).toBe('music2/dimsum.mp3');
    expect(loadSubpackage).toHaveBeenCalledOnce();
  });

  it('supports callback decoding, synchronous resume and interruption without changing user settings', async () => {
    const { context, clips, gains, records, loadSubpackage } = audioHost();
    const audio = new SalonAudio();
    audio.playTitleBeat(0);
    audio.unlock();
    await Promise.resolve();
    expect(context.decodeAudioData.mock.calls[0][0].byteLength).toBeGreaterThan(0);
    expect(clips.filter(c => c.loop)).toHaveLength(0);
    expect(loadSubpackage).not.toHaveBeenCalled();
    expect(records).toHaveLength(1);
    expect(records[0].src).toBe('audio/courtyard.mp3');
    expect(records[0].loop).toBe(true);
    records[0].onPlay.mock.calls[0][0]();
    expect(audio.musicState).toBe('playing');
    expect(() => audio.playUiTap()).not.toThrow();
    audio.playPick();
    const count = clips.length;
    audio.setForeground(false);
    expect(records[0].pause).toHaveBeenCalledOnce();
    expect(audio.musicState).toBe('idle');
    audio.playPick();
    expect(clips).toHaveLength(count);
    expect(gains[0].value).toBe(0);
    expect(context.state).toBe('suspended');
    expect(audio.muted).toBe(false);
    audio.muted = true;
    audio.setForeground(true);
    expect(records[0].play).toHaveBeenCalledOnce();
    expect(context.state).toBe('running');
    expect(audio.muted).toBe(true);
    audio.setBgmVolume(.6);
    expect(records[0].play).toHaveBeenCalledTimes(2);
    records[0].onPlay.mock.calls[0][0]();
    vi.advanceTimersByTime(400);
    expect(records[0].volume).toBeGreaterThan(0);
    expect(gains[1].value).toBeGreaterThan(0); // effects bus is audible again
    audio.muted = true;
    audio.setSfxVolume(.6);
    expect(audio.muted).toBe(false);
    expect(gains[3].value).toBeGreaterThan(0); // ambience is audible again
  });

  it('loads each WeChat music package once and only starts the latest selected recording', async () => {
    const { records, loadSubpackage } = audioHost();
    const audio = new SalonAudio();
    const states: string[] = [];
    audio.onMusicStateChange = () => states.push(audio.musicState);
    audio.unlock();
    records[0].onPlay.mock.calls[0][0]();
    audio.setTrack(1);
    audio.setTrack(2);
    expect(loadSubpackage).toHaveBeenCalledOnce();
    const pkg = loadSubpackage.mock.calls[0][0];
    expect(pkg.name).toBe('music');
    pkg.success();
    await vi.advanceTimersByTimeAsync(0);
    expect(records).toHaveLength(2);
    expect(records[1].src).toBe('music/three.mp3');
    expect(records[0].destroy).not.toHaveBeenCalled();
    records[1].onPlay.mock.calls[0][0]();
    vi.advanceTimersByTime(180);
    expect(records[0].volume).toBeGreaterThan(0);
    expect(records[1].volume).toBeGreaterThan(0);
    vi.advanceTimersByTime(220);
    expect(records[0].destroy).toHaveBeenCalledOnce();
    expect(states).toEqual(['loading', 'playing', 'loading', 'playing']);
    audio.setTrack(3);
    expect(loadSubpackage.mock.calls[1][0].name).toBe('music2');
    loadSubpackage.mock.calls[1][0].success();
    await vi.advanceTimersByTimeAsync(0);
    audio.setTrack(4);
    await vi.advanceTimersByTimeAsync(0);
    expect(loadSubpackage).toHaveBeenCalledTimes(2);
    expect(records[3].src).toBe('music2/five.mp3');
    expect(records[2].destroy).toHaveBeenCalledOnce();
    records[2].onPlay.mock.calls[0][0]();
    expect(audio.musicState).toBe('loading');
    records[3].onPlay.mock.calls[0][0]();
    expect(audio.musicState).toBe('playing');
  });

  it('keeps the previous record audible if a package or player fails and permits retry', async () => {
    const { records, loadSubpackage } = audioHost();
    const audio = new SalonAudio();
    audio.unlock();
    records[0].onPlay.mock.calls[0][0]();
    audio.setTrack(2);
    loadSubpackage.mock.calls[0][0].fail(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.musicState).toBe('failed');
    expect(records[0].volume).toBeGreaterThan(0);
    audio.unlock();
    expect(loadSubpackage).toHaveBeenCalledOnce();
    audio.setTrack(2);
    loadSubpackage.mock.calls[1][0].success();
    await vi.advanceTimersByTimeAsync(0);
    records[1].onError.mock.calls[0][0]();
    expect(audio.musicState).toBe('failed');
    expect(records[0].destroy).not.toHaveBeenCalled();
    expect(records[1].destroy).toHaveBeenCalledOnce();
    audio.setTrack(0);
    expect(audio.musicState).toBe('playing');
  });

  it('does not autoplay after the app hides during a package load or hang on a stalled player', async () => {
    const { records, loadSubpackage } = audioHost();
    const audio = new SalonAudio();
    audio.setTrack(4);
    audio.unlock();
    audio.setForeground(false);
    loadSubpackage.mock.calls[0][0].success();
    await vi.advanceTimersByTimeAsync(0);
    expect(records).toHaveLength(0);
    audio.setForeground(true);
    await vi.advanceTimersByTimeAsync(16000);
    expect(records[0].destroy).toHaveBeenCalledOnce();
    expect(audio.musicState).toBe('failed');
    audio.unlock();
    expect(records).toHaveLength(1);
    vi.advanceTimersByTime(3000);
    audio.unlock();
    await vi.advanceTimersByTimeAsync(0);
    expect(records).toHaveLength(2);
  });

  it('does not treat a paused track as a playing fallback after changing records on mute', async () => {
    const { records, loadSubpackage } = audioHost();
    const audio = new SalonAudio();
    audio.unlock();
    records[0].onPlay.mock.calls[0][0]();
    audio.muted = true;
    audio.setTrack(1);
    expect(records[0].destroy).toHaveBeenCalledOnce();
    expect(loadSubpackage).not.toHaveBeenCalled();
    audio.muted = false;
    loadSubpackage.mock.calls[0][0].fail(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.musicState).toBe('failed');
    audio.setTrack(0);
    expect(records[1].play).toHaveBeenCalledOnce();
    records[1].onPlay.mock.calls[0][0]();
    expect(audio.musicState).toBe('playing');
  });

  it('plays the inline Web recording in the gesture, handles blocked playback and disposes replaced media', async () => {
    vi.useFakeTimers();
    const recordings = ['data:audio/mpeg;base64,QQ==', 'data:audio/mpeg;base64,Qg=='];
    const player = new RecordPlayer(recordings, () => {});
    const media: WebRecording[] = [];
    class WebRecording {
      constructor() { media.push(this); }
      src = '';
      loop = false;
      volume = 0;
      onplaying?: () => void;
      play = vi.fn(() => media.length === 1 ? Promise.reject(new Error('blocked')) : Promise.resolve());
      pause = vi.fn();
      removeAttribute = vi.fn();
      load = vi.fn();
    }
    vi.stubGlobal('Audio', WebRecording);
    player.update(0, .33, null);
    expect(media[0].play).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(player.state).toBe('failed');
    player.update(1, .33, null, true);
    expect(media[1].src).toBe(recordings[1]);
    expect(media[1].loop).toBe(true);
    media[1].onplaying!();
    vi.advanceTimersByTime(400);
    expect(media[1].volume).toBeCloseTo(.33);
    player.update(0, .33, null, true);
    media[2].onplaying!();
    vi.advanceTimersByTime(400);
    expect(media[1].removeAttribute).toHaveBeenCalledWith('src');
    expect(media[1].load).toHaveBeenCalledOnce();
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
    expect(audio.trackIdx).toBe(4);
    audio.setTrack(5);
    expect(audio.trackIdx).toBe(0);
  });
});
