import { SalonAudio } from '../src/audio/sfx';

describe('SalonAudio studio foley & ambient suite', () => {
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
