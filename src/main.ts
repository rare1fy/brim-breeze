// 《满盘啦！》 — Main Bootstrap, 15-Screen Meta & Gameplay State Machine,
// Live 3D Beach Diorama + 3D Beach-Bar Board, Interactive FTUE, Live Audio/Haptics & QA Bus.

import { readDailyStamps, dailyToolSets, dailyProgress, daysInMonth, daysThisMonth, recordDailyStamp } from './present/ui/dailyCalendar';
import * as THREE from 'three';
import { SalonAudio } from './audio/sfx';
import { IS_DEV_BUILD } from './platform/dev';
import { hasRewardedAdProvider, showRewardedAd, type RewardedAdResult } from './platform/rewardedAd';
import { IAA_RULES, bankScore, OrderLedger, RoundRewards, type AdReward } from './core/roundRewards';
import type { AdSession } from './present/ui/adModal';
import { PuzzleEngine } from './core/engine';
import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, computeLevelStars, LEVELS, TOTAL_LEVELS } from './core/levels';
import { starChest, takeToolSets } from './core/lobbyRewards';
import { CLASSIC_MENU, NEW_MENU, SKU_LIST, type SkuId } from './core/skus';
import { completeVisit, nextVisit, readGuestBook, REGULARS, toggleGift, type GuestBook } from './core/regulars';
import { GuestArt } from './present/models/guestIcons';
import { highestUnlockedLevel, type BookTab } from './present/ui/metaScreens';
import { SPLASH_SECONDS, TITLE_BEATS } from './present/ui/splashTitle';
import { applyDifficultyTuning, DEFAULT_TUNING } from './core/tuning';
import type { DifficultyTuning, LevelDef, MoveResult, ToolId } from './core/types';
import { G, HAS_DOM, initPlatform, VIBE } from './platform/index';
import { SalonBoardView } from './present/boardView';
import {
  defaultTableForLevel,
  TABLE_THEME_ORDER,
  type TableThemeId,
} from './present/look/materials';
import { MiamiPostPipeline } from './present/look/postfx';
import {
  defaultVistaForLevel,
  VISTA_THEME_ORDER,
  type VistaThemeId,
} from './present/look/seasideVista';
import {
  DAY_CYCLE_ORDER,
  defaultWeatherForLevel,
  sampleBackdropCss,
  type WeatherId,
} from './present/look/weather';
import {
  SalonHud,
  type GoalTipKind,
  type IdleHintState,
  type TutorialOverlayState,
  type UiScreenId,
} from './present/ui/hud';
import type { NarratorMood, NarratorTheme } from './present/ui/narratorOverlay';
import type { CafeGuestState, GuestAnimalId } from './present/models/animalActors3d';
import { clearOpticalMiddleCache } from './present/ui/spriteKit';
import { DifficultyTuningPanel } from './present/ui/tuningPanel';

const SAVE_KEY = IS_DEV_BUILD ? 'brim_breeze_dev' : 'brim_breeze_v1';

interface SaveData {
  levelIdx: number;
  completed: number[];
  levelStars: Record<number, number>;
  totalScore: number;
  bestScores: Record<number, number>;
  streak: number;
  guestBook: GuestBook;
  skuServedCounts: Record<SkuId, number>;
  dailyCheckedDays: number[];
  dailyLastDate: string;
  supplyLastDate: string;
  starChestTier: number;
  pendingToolSets: number;
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
  hapticsOn: boolean;
  autoWeather: boolean;
  weather: WeatherId;
  vistaTheme: VistaThemeId;
  tableTheme: TableThemeId;
  trackIdx: number;
  tutorialDone: boolean;
  tuning: DifficultyTuning;
}

function defaultSkuCounts(): Record<SkuId, number> {
  return Object.fromEntries(SKU_LIST.map(s => [s.id, 0])) as Record<SkuId, number>;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function loadSave(plat: ReturnType<typeof initPlatform>): SaveData {
  const defaults: SaveData = {
    levelIdx: 0,
    completed: [],
    levelStars: {},
    totalScore: 0,
    bestScores: {},
    streak: 0,
    guestBook: readGuestBook(),
    skuServedCounts: defaultSkuCounts(),
    dailyCheckedDays: [],
    dailyLastDate: '',
    supplyLastDate: '',
    starChestTier: 0,
    pendingToolSets: 0,
    bgmVolume: 0.8,
    sfxVolume: 1.0,
    muted: false,
    hapticsOn: true,
    autoWeather: true,
    weather: 'sunny',
    vistaTheme: 'palm_cove',
    tableTheme: 'honey_wood',
    trackIdx: 0,
    tutorialDone: false,
    tuning: { ...DEFAULT_TUNING },
  };
  try {
    const raw = plat.readStore(SAVE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw);
    const completed = LEVELS.map(l => l.id).filter(id => Array.isArray(p.completed) && p.completed.includes(id));
    const levelStars: Record<number, number> = {};
    for (const id of completed) levelStars[id] = Math.max(1, Math.min(3, Math.trunc(p.levelStars?.[id]) || 1));
    // v1 prefilled sales, points, a streak and nine stamps even on a new device.
    const legacy = !p.bestScores;
    const sampleSales = [12, 9, 10, 7, 4, 0, 5];
    const skuServedCounts = defaultSkuCounts();
    for (const [i, sku] of CLASSIC_MENU.entries()) {
      skuServedCounts[sku.id] = Math.max(0, (Number(p.skuServedCounts?.[sku.id]) || 0) - (legacy ? sampleSales[i] || 0 : 0));
    }
    for (const sku of NEW_MENU) skuServedCounts[sku.id] = Math.max(0, Number(p.skuServedCounts?.[sku.id]) || 0);
    return {
      levelIdx: typeof p.levelIdx === 'number' ? Math.max(0, Math.min(LEVELS.length - 1, p.levelIdx)) : 0,
      completed,
      levelStars,
      totalScore: Math.max(0, (Number(p.totalScore) || 0) - (legacy ? 12480 : 0)),
      bestScores: { ...p.bestScores },
      streak: Math.max(0, (Number(p.streak) || 0) - (legacy ? 3 : 0)),
      guestBook: readGuestBook(p.guestBook),
      skuServedCounts,
      dailyCheckedDays: readDailyStamps(p.dailyCheckedDays, typeof p.dailyLastDate === 'string' ? p.dailyLastDate : '', legacy),
      dailyLastDate: typeof p.dailyLastDate === 'string' ? p.dailyLastDate : '',
      supplyLastDate: typeof p.supplyLastDate === 'string' ? p.supplyLastDate : '',
      starChestTier: typeof p.starChestTier === 'number' && p.starChestTier >= 0 ? Math.floor(p.starChestTier) : 0,
      pendingToolSets: Number.isSafeInteger(p.pendingToolSets) && p.pendingToolSets > 0 ? p.pendingToolSets : 0,
      bgmVolume: typeof p.bgmVolume === 'number' ? Math.max(0, Math.min(1, p.bgmVolume)) : 0.8,
      sfxVolume: typeof p.sfxVolume === 'number' ? Math.max(0, Math.min(1, p.sfxVolume)) : 1.0,
      muted: Boolean(p.muted),
      hapticsOn: p.hapticsOn !== false,
      autoWeather: p.autoWeather !== false,
      weather: (DAY_CYCLE_ORDER.includes(p.weather) ? p.weather : 'sunny') as WeatherId,
      vistaTheme: (VISTA_THEME_ORDER.includes(p.vistaTheme) ? p.vistaTheme : 'palm_cove') as VistaThemeId,
      tableTheme: (TABLE_THEME_ORDER.includes(p.tableTheme) ? p.tableTheme : 'honey_wood') as TableThemeId,
      trackIdx: typeof p.trackIdx === 'number' ? ((p.trackIdx % 3) + 3) % 3 : 0,
      tutorialDone: Boolean(p.tutorialDone),
      tuning: IS_DEV_BUILD && p.tuning ? { ...DEFAULT_TUNING, ...p.tuning } : { ...DEFAULT_TUNING },
    };
  } catch {
    return defaults;
  }
}

function persistSave(plat: ReturnType<typeof initPlatform>, data: SaveData): void {
  try {
    plat.writeStore(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

function countLayoutBoxes(lv: LevelDef): number {
  let n = 0;
  for (const row of lv.layout) {
    for (const v of row) if (v <= -2 && v >= -4) n++;
  }
  return n;
}

function bootstrap(): void {
  const plat = initPlatform();
  const save = loadSave(plat);
  VIBE.on = save.hapticsOn;

  const completedIds = new Set<number>(save.completed);
  const levelStars: Record<number, number> = { ...save.levelStars };
  let curTuning: DifficultyTuning = { ...save.tuning };

  const computeTotalStars = (): number => {
    let sum = 0;
    for (let id = 1; id <= TOTAL_LEVELS; id++) sum += levelStars[id] ?? 0;
    return sum;
  };

  // Direct scene links are for development and automated captures only.
  let startLevelIdx = save.levelIdx;
  let customBaseLevel: LevelDef | null = null;
  let initialScreen: UiScreenId = 'splash';
  let bookTab: BookTab = 'specials';
  let bookGuest: GuestAnimalId = save.guestBook.display ?? 'red_panda';
  let guestArt: GuestArt | undefined;
  let stampedVisit = false;

  if (__DEV__ && IS_DEV_BUILD && HAS_DOM && typeof location !== 'undefined') {
    const qs = new URLSearchParams(location.search);
    const lvParam = qs.get('level');
    const rndParam = qs.get('random');
    if (qs.get('play') === '1') initialScreen = 'gameplay';
    if (qs.get('lobby') === '1') initialScreen = 'lobby';
    if (qs.get('tutorial') === '1') {
      save.tutorialDone = false;
      startLevelIdx = 0;
      initialScreen = 'gameplay';
    }
    const dish = NEW_MENU.find(item => item.id === qs.get('dish'));
    const guest = REGULARS.find(id => id === qs.get('guest'));
    if (guest || qs.get('guests') === '1') {
      bookTab = 'guests';
      if (guest) bookGuest = guest;
      initialScreen = 'book';
    } else if (dish) {
      customBaseLevel = buildTastingLevel(dish.id);
      initialScreen = 'gameplay';
    } else if (qs.get('menu') === '1') {
      initialScreen = 'book';
    } else if (rndParam !== null) {
      customBaseLevel = buildRandomChallengeLevel(parseInt(rndParam, 10) || 20261210);
      initialScreen = 'gameplay';
    } else if (lvParam !== null) {
      const n = parseInt(lvParam, 10);
      if (n >= 1 && n <= LEVELS.length) {
        startLevelIdx = n - 1;
        initialScreen = 'gameplay';
      }
    }
  }

  // WebGLRenderer with HDR Post Pipeline + Live 3D Beach Diorama
  const renderer = new THREE.WebGLRenderer({
    canvas: plat.canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const isMobile =
    plat.name !== 'browser' ||
    (HAS_DOM && typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  const shadowSize = plat.name !== 'browser' ? 1024 : 2048;

  const audio = new SalonAudio();
  audio.setBgmVolume(save.bgmVolume);
  audio.setSfxVolume(save.sfxVolume);
  audio.setTrack(save.trackIdx);
  audio.muted = save.muted;

  const boardView = new SalonBoardView(renderer, shadowSize);
  boardView.setMusicPlaying(!audio.muted && save.bgmVolume > 0.01);

  const hud = new SalonHud();
  const loader = HAS_DOM ? document.getElementById('sea-loader') : null;
  hud.tide.externalMark = !!loader;
  hud.setSkuIcons(boardView.renderSkuIcons(renderer));

  // Preload & wake real rounded Chinese webfont immediately for crisp Canvas2D rendering
  let fontReady = !HAS_DOM || typeof document === 'undefined' || !document.fonts;
  if (HAS_DOM && typeof document !== 'undefined' && document.fonts) {
    Promise.allSettled([
      document.fonts.load('500 16px BrimBreezeRounded'),
      document.fonts.load('700 18px BrimBreezeRounded'),
      document.fonts.load('800 22px BrimBreezeRounded'),
      document.fonts.load('900 28px BrimBreezeRounded'),
      document.fonts.ready,
    ]).then(() => {
      fontReady = true;
      clearOpticalMiddleCache();
      hud.markDirty();
    });
  }

  const initW = plat.width();
  const initH = plat.height();
  const initDpr = Math.min(2, Math.max(1, plat.dpr()));
  const postfx = new MiamiPostPipeline(
    renderer,
    () => ({
      scene: boardView.vista.scene,
      camera: boardView.vista.camera,
      frac: boardView.vistaFraction,
    }),
    boardView.scene,
    boardView.camera,
    initW,
    initH,
    initDpr,
  );

  postfx.scenePass.drawBackdrop = (r) => boardView.renderActiveBackdrop(r);

  boardView.setGoalTargetResolver((sku) => hud.getGoalChipScreenPos(sku));
  let packVoice: { combo: number; clear: boolean } | null = null;
  let lastRibbon = -1, lastBox = -1, lastUnlock = -1;
  boardView.setAudioHooks({
    onPick: () => {
      audio.playPick();
      plat.vibrate('light');
    },
    onDrop: () => {
      audio.playDrop();
      plat.vibrate('light');
    },
    onHoverCell: (row, col, willPack) => {
      audio.playHoverCell(row, col, willPack);
    },
    onClink: (n) => audio.playClink(n),
    onCakePop: (n) => audio.playCakePop(n),
    onPack: (index, total) => {
      if (screen === 'gameplay') audio.playPack(index, total);
    },
    onLatch: (index, total) => {
      if (screen !== 'gameplay') return;
      if (index === 1 && packVoice) {
        audio.playPackVoice(packVoice.combo, packVoice.clear, 0);
        packVoice = null;
      }
      if (index === total) plat.vibrate(total >= 3 ? 'heavy' : 'medium');
    },
    onRibbon: () => {
      if (lastRibbon === clock) return;
      lastRibbon = clock;
      audio.playRibbon();
    },
    onBoxOpen: () => {
      if (lastBox === clock) return;
      lastBox = clock;
      audio.playBoxOpen();
      plat.vibrate('medium');
    },
    onUnlock: () => {
      if (lastUnlock === clock) return;
      lastUnlock = clock;
      audio.playUnlock();
    },
    onToolReroll: () => {
      audio.playRerollShuffle();
      plat.vibrate('light');
    },
    onToolSmash: () => {
      audio.playHammerSmash();
      plat.vibrate('heavy');
    },
    onToolClearCol: () => {
      audio.playWandClear();
      plat.vibrate('heavy');
    },
  });
  hud.onGoalArcArrive = (kind) => {
    audio.playGoalArcArrive(kind);
  };
  hud.motion.onStarLit = (starIdx) => {
    audio.playStarMilestone(starIdx);
    plat.vibrate('light');
  };

  let curLevelIdx = startLevelIdx;
  let curBaseLevel: LevelDef = customBaseLevel ?? LEVELS[curLevelIdx];
  const initialLevel = applyDifficultyTuning(curBaseLevel, curTuning);
  // The board behind the splash or lobby is only a preview.
  const firstRound = initialScreen === 'gameplay' ? takeToolSets(initialLevel, save) : initialLevel;
  const engine = new PuzzleEngine(firstRound);
  if (firstRound !== initialLevel) persistSave(plat, save);
  let initialBoxes = countLayoutBoxes(engine.getLevel());

  let screen: UiScreenId = initialScreen;
  let returnScreen: 'lobby' | 'gameplay' = initialScreen === 'gameplay' ? 'gameplay' : 'lobby';
  let splashProgress = initialScreen === 'splash' ? 0 : 1;
  let goalDisplayOverride: 'auto' | 'modeA' | 'modeB' = 'auto';

  let activeTool: ToolId | null = null;
  let activeSlider: 'bgm' | 'sfx' | null = null;
  let activeSliderGeom: { left: number; width: number } | null = null;
  let hoveredToolCell: { row: number; col: number } | null = null;

  let levelPage = Math.floor(curLevelIdx / 20);
  let bookSelectedSku: SkuId = NEW_MENU[0].id;
  let jukeboxTab: 'weather' | 'vista' | 'table' = 'weather';

  let clock = 0;
  let idleClock = 0;
  let cachedIdleMove: { trayIndex: number; row: number; col: number } | null = null;
  const victoryLead = 1.42;
  let winAnimT = 0;
  let winStarChimesPlayed = 0;
  let lastEarnedStars = 3;
  let lastLevelScore = 2680;
  let ledger = new OrderLedger();
  let rewards = new RoundRewards(firstRound);
  let scoreAdded = 0;
  let dailyBonus = 0;
  let ad: AdSession | null = null;
  let foreground = true;
  if (typeof wx !== 'undefined') {
    wx.onHide?.(() => { foreground = false; });
    wx.onShow?.(() => { foreground = true; });
  }
  let lastComboBarkClock = -99;
  let isDailyRun = false;
  let bannerToast: { text: string; alpha: number; t: number } | null = null;
  let pendingOutcome: {
    kind: 'won' | 'lost';
    stage: 'board_anim' | 'goal_settle' | 'finale';
    elapsed: number;
    stageElapsed: number;
    celebrationFired: boolean;
    alreadyShowedClearBanner?: boolean;
    lossReason?: string;
  } | null = null;

  const showToast = (text: string) => {
    bannerToast = { text, alpha: 0.02, t: 0 };
    hud.markDirty();
  };

  /** Shows contextual non-interrupting 店长阿柴 dialogue cleanly right after opening goals lock into the top HUD! */
  const triggerPostIntroNarrator = (tier: 'normal' | 'hard' | 'super_hard', lv: LevelDef) => {
    if (screen !== 'gameplay') return;
    if (lv.id === 1 && !save.tutorialDone) {
      hud.narrator.show({
        id: 'ftue_step1',
        mood: 'guide',
        theme: 'mint',
        text: '把左下{berry:「红粉佳人」}拖到{teal:发光格}，同款自动聚拢，满{amber:6份}自动打包！',
        canSkip: true,
      });
    } else if (lv.id === 2) {
      hud.narrator.show({
        id: 'lv2_domino',
        mood: 'wink',
        theme: 'mint',
        text: '试试把首盘{amber:双色托盘}放到{teal:正中空格}，一次触发{coral:连续打包}超解压！',
        autoHideSec: 4.5,
      });
    } else if (lv.id === 3) {
      hud.narrator.show({
        id: 'lv3_cooler',
        mood: 'guide',
        theme: 'mint',
        text: '客人带来{amber:绑带冰桶}啦！{teal:贴邻满6打包}就能{coral:解开绑带}腾空位～',
        autoHideSec: 4.8,
      });
    } else if (lv.id === 8 && engine.getState().grid.some(row => row.some(c => c.kind === 'adlock'))) {
      hud.narrator.show({
        id: 'video_slot', mood: 'guide', theme: 'mint',
        text: '点{teal:播放图标}看完广告，能多用{amber:一个空位}。也可以直接完成订单！',
        autoHideSec: 4.8,
      });
    } else if (tier === 'super_hard') {
      hud.narrator.show({
        id: `boss_${lv.id}`,
        mood: 'alert',
        theme: 'coral',
        text: '{coral:章节大考}来啦！稳住{teal:中央中转位}，危急时善用底部{amber:海风道具}哦！',
        autoHideSec: 4.8,
      });
    } else if (tier === 'hard') {
      const shortTip =
        lv.archetype === 'cloche_expand'
          ? '注意！优先完成前几次打包{blue:揭开玻璃罩}，桌面会立刻{teal:豁然开朗}！'
          : '注意！{amber:双层绑带冰桶}需贴邻打包{coral:两次}，先破外围打开通道吧！';
      hud.narrator.show({
        id: `hard_${lv.id}`,
        mood: 'alert',
        theme: 'coral',
        text: shortTip,
        autoHideSec: 4.5,
      });
    }
    hud.markDirty();
  };

  // Wire Pure-ACNH Level-Start Choreography Audio, Camera Punch, HUD Arrival Bounce & Post-Intro Narrator!
  hud.intro.callbacks = {
    onRevealSound: (tier) => {
      if (tier === 'super_hard') {
        audio.playIntroSuperHardFanfare();
        plat.vibrate('heavy');
      } else if (tier === 'hard') {
        audio.playIntroHardFanfare();
        plat.vibrate('medium');
      } else {
        audio.playIntroGoalReveal();
      }
    },
    onCameraPunch: (intensity) => {
      boardView.triggerCameraPunch(intensity);
    },
    onGoalLaunch: (idx) => {
      audio.playIntroGoalWhoosh(idx);
    },
    onGoalLand: (item, idx, toX, toY) => {
      audio.playIntroGoalLand(idx);
      plat.vibrate('light');
      hud.motion.triggerGoalImpactBounce(item.kind, item.sku, toX, toY);
      hud.markDirty();
    },
    onIntroComplete: (tier) => {
      triggerPostIntroNarrator(tier, engine.getLevel());
    },
  };
  hud.narrator.onPopSound = (mood) => {
    audio.playNarratorPop(mood);
  };
  hud.narrator.onSpeakChirp = (mood, charIdx) => {
    audio.playDialogueChirp(mood, charIdx);
  };

  const syncSave = () => {
    save.levelIdx = curLevelIdx;
    save.completed = Array.from(completedIds).sort((a, b) => a - b);
    save.levelStars = { ...levelStars };
    save.muted = audio.muted;
    save.bgmVolume = audio.bgmVolume;
    save.sfxVolume = audio.sfxVolume;
    save.trackIdx = audio.trackIdx;
    save.tuning = { ...curTuning };
    persistSave(plat, save);
  };

  const syncBackdropStage = () => {
    if (screen === 'splash') {
      boardView.setBackdropStage('splash');
    } else if (
      screen === 'lobby' ||
      screen === 'levels' ||
      screen === 'book' ||
      screen === 'daily' ||
      screen === 'leaderboard' ||
      screen === 'jukebox'
    ) {
      boardView.setBackdropStage('lobby');
    } else if (screen === 'pause' && returnScreen === 'lobby') {
      boardView.setBackdropStage('lobby');
    } else {
      boardView.setBackdropStage('gameplay');
      boardView.setTitleMode(false, true);
    }
    hud.markDirty();
  };

  const applyWeatherMood = (id: WeatherId, instant = false) => {
    save.weather = id;
    boardView.setWeather(id, instant);
    audio.setWeatherAmbience(id);
    hud.markDirty();
  };

  const tuningPanel = __DEV__ && IS_DEV_BUILD
    ? new DifficultyTuningPanel({
        getTuning: () => curTuning,
        getBaseLevel: () => curBaseLevel,
        getEffectiveLevel: () => engine.getLevel(),
        getTimeCycleSpeed: () => boardView.getTimeCycleSpeed(),
        onApplyTuning: (next) => {
          curTuning = { ...next };
          openLevel(curLevelIdx, curBaseLevel.id > TOTAL_LEVELS ? curBaseLevel : undefined);
          syncSave();
        },
        onTimeCycleSpeed: (spd) => {
          boardView.setTimeCycleSpeed(spd);
        },
        onJumpLevel: (lvId) => {
          openLevel(Math.max(0, Math.min(LEVELS.length - 1, lvId - 1)));
        },
        onReplayTutorial: () => {
          save.tutorialDone = false;
          openLevel(0);
          syncSave();
        },
      })
    : null;

  const openLevel = (idx: number, customLevel?: LevelDef, dailyMode = false, skipIntro = false) => {
    curLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    curBaseLevel = customLevel ?? LEVELS[curLevelIdx];
    isDailyRun = dailyMode;
    stampedVisit = false;
    const effective = takeToolSets(applyDifficultyTuning(curBaseLevel, curTuning), save);
    engine.loadLevel(effective);
    initialBoxes = countLayoutBoxes(effective);
    goalDisplayOverride = 'auto';
    activeTool = null;
    hoveredToolCell = null;
    ad = null;
    rewards = new RoundRewards(effective);
    ledger = new OrderLedger();
    scoreAdded = 0;
    dailyBonus = 0;
    idleClock = 0;
    cachedIdleMove = null;
    winAnimT = 0;
    winStarChimesPlayed = 0;
    packVoice = null;
    pendingOutcome = null;
    hud.vfx.clear();
    hud.narrator.clearImmediate();
    hud.motion.resetForLevel(effective.id, 0, 0);

    boardView.setToolMode('none');

    if (save.autoWeather) {
      applyWeatherMood(dailyMode ? 'sakura_sunset' : defaultWeatherForLevel(effective.id), false);
      boardView.setVistaTheme(dailyMode ? 'sakura_lighthouse' : defaultVistaForLevel(effective.id));
      boardView.setTableTheme(defaultTableForLevel(effective.id));
    } else {
      applyWeatherMood(save.weather, false);
      boardView.setVistaTheme(save.vistaTheme);
      boardView.setTableTheme(save.tableTheme);
    }
    boardView.setLevelGuest(effective.id, !skipIntro, effective.visit?.guest);
    boardView.syncSnapshot(engine.getState(), !skipIntro);

    screen = 'gameplay';
    returnScreen = 'gameplay';
    levelPage = Math.floor(curLevelIdx / 20);

    const useModeB =
      !(effective.id === 1 && !save.tutorialDone) &&
      (effective.archetype === 'order' || (initialBoxes === 0 && effective.quotas.length >= 2 && effective.id > 1));
    if (skipIntro) {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
    } else {
      hud.startIntro(effective, initialBoxes, useModeB);
    }

    syncBackdropStage();
    tuningPanel?.sync();
    syncSave();
  };

  // Initialize board snapshot, weather, vista & tabletop cleanly behind splash/lobby
  boardView.setKeepsake(save.guestBook.display);
  boardView.setLevelGuest(engine.getLevel().id, false, engine.getLevel().visit?.guest);
  boardView.syncSnapshot(engine.getState(), false);
  boardView.setVistaTheme(save.autoWeather ? defaultVistaForLevel(engine.getLevel().id) : save.vistaTheme);
  boardView.setTableTheme(save.autoWeather ? defaultTableForLevel(engine.getLevel().id) : save.tableTheme);
  boardView.setTimeCycleSpeed(save.autoWeather ? 1 : 0);
  applyWeatherMood(save.autoWeather ? defaultWeatherForLevel(engine.getLevel().id) : save.weather, true);
  syncBackdropStage();

  let curW = initW;
  let curH = initH;
  let curDpr = Math.min(isMobile ? 1.75 : 2, Math.max(1, plat.dpr()));
  const applySize = (w: number, h: number, dpr: number) => {
    curW = Math.max(2, Math.round(w));
    curH = Math.max(2, Math.round(h));
    const clampedDpr = Math.min(isMobile ? 1.75 : 2, Math.max(1, dpr));
    curDpr = clampedDpr;
    renderer.setPixelRatio(clampedDpr);
    renderer.setSize(curW, curH, false);
    renderer.setViewport(0, 0, curW, curH);
    boardView.resize(curW, curH);
    postfx.resize(curW, curH, clampedDpr);
    hud.resize(curW, curH, clampedDpr, plat.safeArea());
  };
  applySize(plat.width(), plat.height(), plat.dpr());
  plat.onResize((w, h, dpr) => applySize(w, h, dpr));

  // If launched directly into gameplay via URL (?play=1 / ?level=N / ?tutorial=1), kick off the opening choreography!
  if (screen === 'gameplay') {
    const lv0 = engine.getLevel();
    const useModeB0 =
      !(lv0.id === 1 && !save.tutorialDone) &&
      (lv0.archetype === 'order' || (initialBoxes === 0 && lv0.quotas.length >= 2 && lv0.id > 1));
    hud.startIntro(lv0, initialBoxes, useModeB0);
  }

  const findDefaultToolTarget = (): { row: number; col: number } | null => {
    const snap = engine.getState();
    // Prefer center-most beach ice cooler first (clean framing away from top HUD & combo banner!), then any placed tray!
    let bestBox: { row: number; col: number; dist: number } | null = null;
    const midR = (snap.rows - 1) * 0.5;
    const midC = (snap.cols - 1) * 0.5;
    for (let r = 0; r < snap.rows; r++) {
      for (let c = 0; c < snap.cols; c++) {
        if (snap.grid[r][c].kind === 'giftbox') {
          const dist = Math.abs(r - midR) + Math.abs(c - midC) * 0.5;
          if (!bestBox || dist < bestBox.dist) bestBox = { row: r, col: c, dist };
        }
      }
    }
    if (bestBox) return { row: bestBox.row, col: bestBox.col };
    for (let r = 0; r < snap.rows; r++) {
      for (let c = 0; c < snap.cols; c++) {
        const k = snap.grid[r][c].kind;
        if (k === 'placed' || k === 'chargelock') return { row: r, col: c };
      }
    }
    return null;
  };

  const handleMoveResult = (res: MoveResult | null) => {
    if (!res) return;
    const snap = engine.getState();
    const animTiming = boardView.playMoveResult(res, snap);
    idleClock = 0;
    cachedIdleMove = null;


    // Tally served counts & live score + schedule 2D VFX in EXACT SYNC with 3D item flights & pack bursts!
    const mult = isDailyRun ? 2 : 1;
    const pts = ledger.record(res, mult);
    const openedBoxes = res.unwrappedBoxes.filter((b) => b.opened);
    const packVfxDelay = animTiming.hasAnims ? Math.max(0.06, animTiming.maxFlightEnd + 0.14) : 0;

    // The engine caps quotaDone, so the capped total cannot tell us how many packs counted.
    const matched = res.packedPlates.filter(pk => pk.matchedQuota).map(pk => pk.sku);
    hud.motion.holdIncomingGoal(matched.length, matched, openedBoxes.length);

    const vistaCenterY = Math.max(
      hud.getGoalHudBottomY() + (curH < 720 ? 34 : 42),
      curH * (curH < 720 ? 0.165 : 0.175),
    );

    let showedPerfectClearBanner = false;
    if (res.packedPlates.length > 0) {
      const first = res.packedPlates[0];
      const firstPt = boardView.getCellScreenPos(first.row, first.col) ?? [curW * 0.5, curH * 0.42];
      const firstGoalPt = hud.getGoalChipScreenPos(first.sku) ?? [curW * 0.30, 82];
      let remainingPlaced = 0;
      for (const row of snap.grid) for (const c of row) if (c.kind === 'placed') remainingPlaced++;

      if (remainingPlaced === 0 && snap.totalPacks >= 2) {
        showedPerfectClearBanner = true;
        const caption = res.status === 'won' ? '订单完成！' : '继续加油！';
        hud.spawnVfx('perfect_clear', curW * 0.5, vistaCenterY, caption, null, { delay: packVfxDelay + 0.05 });
      } else if (res.comboLevel >= 2) {
        hud.spawnVfx(res.comboLevel >= 3 ? 'combo3' : 'combo2', curW * 0.5, vistaCenterY, `+${pts}`, null, {
          delay: packVfxDelay + 0.04,
          comboCount: res.comboLevel,
        });
      }
      // Trigger speech from the actual latch, so a cancelled move cannot speak later.
      packVoice = { combo: res.comboLevel, clear: showedPerfectClearBanner };

      // Stagger a crisp non-blocking score pill per packed plate, launching right as its 3D gift box pops!
      for (let i = 0; i < res.packedPlates.length; i++) {
        const pk = res.packedPlates[i];
        const cellPt = boardView.getCellScreenPos(pk.row, pk.col) ?? firstPt;
        const goalPt = pk.matchedQuota ? hud.getGoalChipScreenPos(pk.sku) ?? firstGoalPt : null;
        // Combo totals appear once on the sticker. Individual portions must still add up exactly.
        const portion = Math.floor(pts / res.packedPlates.length) + (i < pts % res.packedPlates.length ? 1 : 0);
        hud.spawnVfx('pack_single', cellPt[0], cellPt[1] - 10, `+${portion}`, goalPt, {
          delay: packVfxDelay + i * 0.09,
          sku: pk.sku,
        });
      }
    }

    if (openedBoxes.length > 0) {
      const coolerPt = hud.getCoolerGoalScreenPos() ?? [curW * 0.72, 82];
      const coolerDelay = animTiming.hasAnims ? Math.max(0.08, animTiming.maxFlightEnd + 0.24) : 0;
      for (let i = 0; i < openedBoxes.length; i++) {
        const b = openedBoxes[i];
        const bp = boardView.getCellScreenPos(b.row, b.col) ?? [curW * 0.5, curH * 0.44];
        hud.spawnVfx('cooler_open', bp[0], bp[1] - 12, `开冰桶 +${80 * mult}`, coolerPt, {
          delay: coolerDelay + i * 0.08,
        });
      }
    }

    if (
      res.action === 'smash' &&
      (res.emptiedPlates.length > 0 || res.unwrappedBoxes.length > 0 || res.unlockedCharges.length > 0)
    ) {
      const t = res.emptiedPlates[0] ?? res.unwrappedBoxes[0] ?? res.unlockedCharges[0];
      const pt = boardView.getCellScreenPos(t.row, t.col) ?? [curW * 0.5, curH * 0.44];
      hud.spawnVfx('hammer_boom', pt[0], pt[1]);
    } else if (res.action === 'clearCol') {
      hud.spawnVfx('wand_clear', curW * 0.5, curH * 0.40);
    }

    // Subtle low-moves / 1-empty-slot tactile audio cue so players notice urgent turns immediately!
    if (res.status === 'playing' && res.placedAt) {
      const lv = engine.getLevel();
      let movesLeft: number | null = null;
      if (lv.strictScript && lv.scriptedDeals) {
        let rem = 0;
        for (const h of snap.hand) if (!h.used && h.items.length > 0) rem++;
        for (let d = snap.dealIndex; d < lv.scriptedDeals.length; d++) {
          for (const t of lv.scriptedDeals[d]) if (t && t.length > 0) rem++;
        }
        movesLeft = rem;
      }
      const emptyLeft = engine.countEmptySlots();
      if (movesLeft !== null && movesLeft >= 1 && movesLeft <= 3) {
        audio.playLowMovesPulse(movesLeft === 1 ? 3 : movesLeft === 2 ? 2 : 1);
      } else if (emptyLeft === 1 && res.packedPlates.length === 0) {
        audio.playLowMovesPulse(2);
      }
    }

    // ── Seamless Non-Interrupting 店长阿柴 Dialogue Progression (ZERO hard cuts!) ──
    const curLv = engine.getLevel();
    if (res.status === 'playing') {
      if (curLv.id === 1 && !save.tutorialDone) {
        if (snap.moves === 1 && !snap.hand[1]?.used && snap.grid[1]?.[1]?.kind === 'empty') {
          hud.narrator.show({
            id: 'ftue_step2',
            mood: 'cheer',
            theme: 'gold',
            text: '太棒啦！再把{berry:「草莓奶油」}拖到{teal:中间}，凑满{amber:6份}完成第二单～',
            canSkip: true,
          });
        } else if (snap.moves >= 2 && (hud.narrator.getCurrentId() === 'ftue_step1' || hud.narrator.getCurrentId() === 'ftue_step2')) {
          hud.narrator.show({
            id: 'ftue_step3',
            mood: 'wink',
            theme: 'gold',
            text: '学得真快！剩下的{teal:打包目标}就交给你{amber:大显身手}啦～',
            autoHideSec: 3.2,
          });
        }
      } else if (res.comboLevel >= 3 && clock - lastComboBarkClock >= 14 && !hud.narrator.isActive()) {
        lastComboBarkClock = clock;
        hud.narrator.show({
          id: `combo3_${Math.floor(clock)}`,
          mood: 'cheer',
          theme: 'gold',
          text: '哇塞！{coral:连续打包}太丝滑啦，客人们都开心得{amber:拍手叫好}！',
          autoHideSec: 2.8,
        });
      }
    } else {
      hud.narrator.dismiss();
    }

    // ── End-of-Level Choreography (NEVER hard-cut to modal on frame 0!) ──
    // Persist progress safely right away, lock board input, and let 3D flights -> 6-pack boxes -> flying pills ->
    // progress bar 100% fill -> 3D fireworks payoff play completely BEFORE bouncing open the Victory/Rescue modal!
    if (res.status === 'won') {
      const lv = engine.getLevel();
      const earned = computeLevelStars(lv, snap.moves);
      lastEarnedStars = earned;
      const moveBonus = Math.max(120, 680 - snap.moves * 15) * mult;
      const starBonus = earned * 400 * mult;
      lastLevelScore = Math.max(800, ledger.points + moveBonus + starBonus);
      if (lv.visit) {
        const updated = completeVisit(save.guestBook, lv.visit);
        stampedVisit = updated !== save.guestBook;
        save.guestBook = updated;
        boardView.setKeepsake(updated.display);
      } else if (!lv.tasting) {
        const firstClear = lv.id <= TOTAL_LEVELS && !completedIds.has(lv.id);
        scoreAdded = bankScore(save, lv.id, lastLevelScore, isDailyRun, todayKey());
        if (firstClear) save.streak++;
        rewards.victoryOffer = firstClear && rewards.eligible;
        ledger.settleSales(save.skuServedCounts);
      }

      if (lv.id <= TOTAL_LEVELS) {
        completedIds.add(lv.id);
        levelStars[lv.id] = Math.max(levelStars[lv.id] ?? 0, earned);
      }
      if (lv.id === 1) save.tutorialDone = true;
      if (isDailyRun) {
        const today = todayKey();
        const before = daysThisMonth(save.dailyCheckedDays, save.dailyLastDate, today).length;
        save.dailyCheckedDays = recordDailyStamp(save.dailyCheckedDays, save.dailyLastDate, today);
        dailyBonus = dailyToolSets(before, save.dailyCheckedDays.length, daysInMonth(new Date()));
        save.pendingToolSets += dailyBonus;
        save.dailyLastDate = today;
      }
      syncSave();

      pendingOutcome = {
        kind: 'won',
        stage: 'board_anim',
        elapsed: 0,
        stageElapsed: 0,
        celebrationFired: false,
        alreadyShowedClearBanner: showedPerfectClearBanner,
      };
    } else if (res.status === 'lost') {
      if (curLv.id <= TOTAL_LEVELS && !completedIds.has(curLv.id)) {
        save.streak = 0;
        syncSave();
      }
      pendingOutcome = {
        kind: 'lost',
        stage: 'board_anim',
        elapsed: 0,
        stageElapsed: 0,
        celebrationFired: false,
        lossReason: snap.lossReason ?? undefined,
      };
    }
    hud.markDirty();
  };

  const setSliderFromX = (which: 'bgm' | 'sfx', cssX: number, geom: { left: number; width: number }) => {
    const uiX = hud.toUiX(cssX);
    const val = Math.max(0, Math.min(1, (uiX - geom.left) / Math.max(1, geom.width)));
    if (which === 'bgm') {
      audio.setBgmVolume(val);
      boardView.setMusicPlaying(!audio.muted && val > 0.01);
    } else {
      audio.setSfxVolume(val);
    }
    audio.playSliderTick(val);
    syncSave();
    hud.markDirty();
  };

  // Admit one navigation request. The HUD draws a fully opaque frame before the scene swap.
  const travel = (action: () => void, style: 'enter' | 'return' | 'retry' = 'enter') => {
    if (!hud.tide.start(() => {
      bannerToast = null;
      hud.clearGoalTipImmediate();
      action();
    }, style)) return;
    audio.playTide(style === 'return', style === 'retry');
    hud.markDirty();
  };

  const undoAction = (rescue = false) => {
    if ((!rescue && rewards.undos === 0) || !engine.undo()) return false;
    if (!rescue && rewards.undos !== null) rewards.undos--;
    ledger.undo();
    pendingOutcome = null;
    packVoice = null;
    activeTool = hoveredToolCell = null;
    idleClock = 0;
    cachedIdleMove = null;
    hud.vfx.clear();
    hud.motion.flushPendingHolds();
    boardView.setToolMode('none');
    boardView.syncSnapshot(engine.getState());
    screen = 'gameplay';
    syncBackdropStage();
    audio.playUndo();
    return true;
  };

  const offerAd = (reward: AdReward) => {
    if (ad || pendingOutcome || (screen !== 'gameplay' && screen !== 'victory' && screen !== 'rescue')) return;
    ad = { reward, from: screen, phase: 'confirm', elapsed: 0, external: hasRewardedAdProvider() };
    bannerToast = null;
    screen = 'ad';
    activeTool = hoveredToolCell = null;
    boardView.setToolMode('none');
    boardView.selectHandTray(-1);
    hud.narrator.clearImmediate();
    hud.clearGoalTipImmediate();
    audio.playModalOpen();
    hud.markDirty();
  };

  const finishAd = (session: AdSession, result: RewardedAdResult) => {
    // Identity, not just level number, matters if a delayed SDK callback follows a retry.
    if (ad !== session || screen !== 'ad') return;
    ad = null;
    screen = session.from;
    hud.markDirty();
    if (result !== 'completed') {
      audio.playModalClose();
      if (session.phase !== 'confirm') {
        showToast(result === 'cancelled' ? '未看完广告，未领取奖励' : '广告暂时无法播放，请稍后再试');
      }
      return;
    }
    const reward = session.reward;
    switch (reward.kind) {
      case 'cell':
        if (!engine.unlockAdCell(reward.row, reward.col)) return;
        boardView.playAdUnlock(reward.row, reward.col, engine.getState());
        showToast('已解锁空位，本局可用');
        break;
      case 'refill':
        if (!rewards.canRefill(reward.tool) || engine.getState().status !== 'playing') return;
        rewards.refills.add(reward.tool);
        engine.grantBonusTool(reward.tool);
        audio.playRewardChest();
        showToast('道具已补充，点选即可使用');
        break;
      case 'rescue':
        if (!rewards.canRescue || !undoAction(true)) return;
        rewards.rescued = true;
        engine.grantBonusTool('smash');
        showToast('已撤回一步，碎盘锤 +1');
        break;
      case 'victory':
        if (!rewards.victoryOffer) return;
        rewards.victoryOffer = false;
        save.pendingToolSets++;
        syncSave();
        audio.playRewardChest();
        showToast('已领取！下个主线普通关道具各 +1');
        break;
    }
    plat.vibrate('medium');
  };

  const playAd = async (session: AdSession) => {
    if (session.phase !== 'confirm') return;
    audio.playUiTap();
    session.phase = session.external ? 'provider' : 'promo';
    hud.markDirty();
    if (!session.external) return;
    const muted = audio.muted;
    audio.muted = true;
    const result = await showRewardedAd();
    audio.muted = muted;
    finishAd(session, result);
  };

  const handleHudTap = (hit: { id: string; payload?: any }, tapX: number): boolean => {
    audio.unlock();

    if (__DEV__ && IS_DEV_BUILD && screen === 'pause' && hit.id === 'open_gm') {
      tuningPanel?.setOpen(true);
      return true;
    }
    switch (hit.id) {
      case 'ad_victory':
        if (screen === 'victory' && rewards.victoryOffer) offerAd({ kind: 'victory' });
        return true;
      case 'ad_rescue':
        if (screen === 'rescue' && rewards.canRescue && engine.canUndo()) offerAd({ kind: 'rescue' });
        return true;
      case 'splash_continue':
        if (fontReady && hud.isReady()) {
          audio.playUiTap();
          screen = 'lobby';
          syncBackdropStage();
        }
        return true;

      case 'start_play': {
        audio.playUiTap();
        const highest = highestUnlockedLevel(completedIds);
        travel(() => openLevel(highest - 1));
        return true;
      }

      case 'open_levels':
        audio.playModalOpen();
        if (screen !== 'leaderboard') levelPage = Math.floor((highestUnlockedLevel(completedIds) - 1) / 20);
        screen = 'levels';
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_book':
        audio.playModalOpen();
        screen = 'book';
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_daily':
        audio.playModalOpen();
        screen = 'daily';
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_leaderboard':
        audio.playModalOpen();
        screen = 'leaderboard';
        levelPage = Math.floor((highestUnlockedLevel(completedIds) - 1) / 20);
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_jukebox':
        audio.playModalOpen();
        screen = 'jukebox';
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_pause':
        audio.playModalOpen();
        returnScreen = screen === 'gameplay' ? 'gameplay' : 'lobby';
        screen = 'pause';
        activeTool = null;
        boardView.setToolMode('none');
        syncBackdropStage();
        return true;

      case 'claim_supply': {
        const tk = todayKey();
        if (save.supplyLastDate === tk) {
          audio.playUiTap();
          showToast(save.pendingToolSets ? '下个主线普通关道具各 +' + save.pendingToolSets : '补给已领，明天再来吧！');
        } else {
          save.supplyLastDate = tk;
          save.pendingToolSets += 1;
          audio.playRewardChest();
          plat.vibrate('medium');
          showToast('补给到啦！下个主线普通关道具各 +1');
          syncSave();
        }
        return true;
      }

      case 'claim_star_chest': {
        const chest = starChest(computeTotalStars(), save.starChestTier);
        if (chest.finished) {
          audio.playUiTap();
          showToast('全部星星礼盒已领取！');
        } else if (chest.ready) {
          save.starChestTier += 1;
          save.pendingToolSets += 1;
          audio.playRewardChest();
          plat.vibrate('medium');
          showToast(chest.last ? '已领完！下个主线普通关道具各 +1' : '开箱啦！下个主线普通关道具各 +1');
          syncSave();
        } else {
          audio.playInvalidDrop();
          showToast(`再集 ${chest.remaining} 颗星就能开礼盒`);
        }
        hud.markDirty();
        return true;
      }

      case 'close_modal':
        audio.playModalClose();
        screen = returnScreen;
        syncBackdropStage();
        return true;

      case 'go_lobby': {
        audio.playModalClose();
        const leave = () => {
          pendingOutcome = null;
          hud.vfx.clear();
          hud.intro.skipToDone();
          hud.narrator.clearImmediate();
          postfx.setBackdropFocus(0);
          hud.motion.flushPendingHolds();
          screen = returnScreen = 'lobby';
          activeTool = null;
          boardView.setToolMode('none');
          syncBackdropStage();
        };
        if (returnScreen === 'gameplay') travel(leave, 'return');
        else leave();
        return true;
      }

      case 'levels_page':
        audio.playUiTab();
        levelPage = Math.max(0, Math.min(4, Number(hit.payload) || 0));
        hud.markDirty();
        return true;

      case 'select_level': {
        audio.playUiTap();
        const lvId = Number(hit.payload) || 1;
        if (!Number.isInteger(lvId) || lvId < 1 || lvId > highestUnlockedLevel(completedIds)) {
          showToast('先完成前一关吧！');
          return true;
        }
        travel(() => openLevel(lvId - 1));
        return true;
      }

      case 'book_tab':
        audio.playUiTab();
        bookTab = hit.payload;
        if (bookTab === 'specials' && !NEW_MENU.some(s => s.id === bookSelectedSku)) {
          bookSelectedSku = NEW_MENU[0].id;
        } else if (bookTab === 'skus' && !CLASSIC_MENU.some(s => s.id === bookSelectedSku)) {
          bookSelectedSku = CLASSIC_MENU[0].id;
        }
        hud.markDirty();
        return true;

      case 'book_guest':
        if (!REGULARS.includes(hit.payload)) return false;
        audio.playUiTap();
        bookGuest = hit.payload;
        hud.markDirty();
        return true;

      case 'visit_guest': {
        if (bookTab !== 'guests') return false;
        const visit = nextVisit(save.guestBook, bookGuest);
        audio.playUiTap();
        travel(() => openLevel(curLevelIdx, buildVisitLevel(visit)));
        return true;
      }

      case 'display_gift':
        save.guestBook = toggleGift(save.guestBook, bookGuest);
        boardView.setKeepsake(save.guestBook.display);
        audio.playUiTap();
        syncSave();
        hud.markDirty();
        return true;

      case 'taste_sku': {
        const dish = NEW_MENU.find(item => item.id === bookSelectedSku);
        if (!dish || bookTab !== 'specials') return false;
        audio.playUiTap();
        travel(() => openLevel(curLevelIdx, buildTastingLevel(dish.id)));
        return true;
      }

      case 'book_select_sku':
        bookSelectedSku = hit.payload as SkuId;
        audio.playUiTap();
        hud.markDirty();
        return true;

      case 'start_daily': {
        audio.playUiTap();
        const seed = todayKey().split('-').reduce((n, part) => n * 100 + Number(part), 0);
        travel(() => openLevel(curLevelIdx, buildRandomChallengeLevel(seed), true));
        return true;
      }

      case 'jukebox_tab': {
        const nextTab = hit.payload;
        if (nextTab === 'weather' || nextTab === 'vista' || nextTab === 'table') {
          jukeboxTab = nextTab;
          audio.playUiTab();
          hud.markDirty();
        }
        return true;
      }

      case 'set_weather': {
        const wid = hit.payload as WeatherId;
        save.autoWeather = false;
        boardView.setTimeCycleSpeed(0);
        applyWeatherMood(wid, false);
        audio.playThemeSwitch('weather', wid);
        syncSave();
        return true;
      }

      case 'set_vista': {
        const vid = hit.payload as VistaThemeId;
        if (VISTA_THEME_ORDER.includes(vid)) {
          save.autoWeather = false;
          boardView.setTimeCycleSpeed(0);
          save.weather = boardView.getWeather();
          save.vistaTheme = vid;
          boardView.setVistaTheme(vid);
          audio.playThemeSwitch('vista', vid);
          syncSave();
          hud.markDirty();
        }
        return true;
      }

      case 'set_table': {
        const tid = hit.payload as TableThemeId;
        if (TABLE_THEME_ORDER.includes(tid)) {
          save.autoWeather = false;
          boardView.setTimeCycleSpeed(0);
          save.weather = boardView.getWeather();
          save.tableTheme = tid;
          boardView.setTableTheme(tid);
          audio.playThemeSwitch('table', tid);
          syncSave();
          hud.markDirty();
        }
        return true;
      }

      case 'cycle_weather_mode': {
        if (save.autoWeather) {
          save.autoWeather = false;
          boardView.setTimeCycleSpeed(0);
          applyWeatherMood('sunny', false);
        } else {
          const curIdx = DAY_CYCLE_ORDER.indexOf(boardView.getWeather());
          if (curIdx >= DAY_CYCLE_ORDER.length - 1) {
            save.autoWeather = true;
            boardView.setTimeCycleSpeed(1.0);
          } else {
            applyWeatherMood(DAY_CYCLE_ORDER[curIdx + 1], false);
          }
        }
        audio.playThemeSwitch('weather', boardView.getWeather());
        syncSave();
        return true;
      }

      case 'toggle_auto_weather':
        save.autoWeather = !save.autoWeather;
        if (!save.autoWeather) save.weather = boardView.getWeather();
        boardView.setTimeCycleSpeed(save.autoWeather ? 1.0 : 0);
        audio.playToggle(save.autoWeather);
        syncSave();
        hud.markDirty();
        return true;

      case 'track_prev':
        audio.setTrack(audio.trackIdx - 1);
        audio.playVinylSwitch(-1);
        syncSave();
        hud.markDirty();
        return true;

      case 'track_next':
        audio.setTrack(audio.trackIdx + 1);
        audio.playVinylSwitch(1);
        syncSave();
        hud.markDirty();
        return true;

      case 'toggle_mute':
        if (!audio.muted) {
          audio.playToggle(false);
          audio.muted = true;
        } else {
          audio.muted = false;
          audio.playToggle(true);
        }
        boardView.setMusicPlaying(!audio.muted && audio.bgmVolume > 0.01);
        syncSave();
        hud.markDirty();
        return true;

      case 'toggle_haptics':
        save.hapticsOn = !save.hapticsOn;
        VIBE.on = save.hapticsOn;
        audio.playToggle(save.hapticsOn);
        if (VIBE.on) plat.vibrate('light');
        syncSave();
        hud.markDirty();
        return true;

      case 'slider_bgm':
        activeSlider = 'bgm';
        activeSliderGeom = hit.payload;
        setSliderFromX('bgm', tapX, hit.payload);
        return true;

      case 'slider_sfx':
        activeSlider = 'sfx';
        activeSliderGeom = hit.payload;
        setSliderFromX('sfx', tapX, hit.payload);
        return true;

      case 'restart_level':
        audio.playUiTap();
        travel(() => openLevel(curLevelIdx, curBaseLevel.id > TOTAL_LEVELS ? curBaseLevel : undefined, isDailyRun), 'retry');
        return true;

      case 'next_level':
        audio.playUiTap();
        if (curBaseLevel.tasting || curBaseLevel.visit) {
          const { tasting, visit } = curBaseLevel;
          travel(() => {
            if (visit) {
              bookGuest = visit.guest;
              bookTab = 'guests';
            } else if (tasting) {
              bookSelectedSku = tasting;
              bookTab = 'specials';
            }
            screen = 'book';
            returnScreen = 'lobby';
            syncBackdropStage();
          }, 'return');
        } else if (curBaseLevel.id !== 999 && curLevelIdx + 1 < LEVELS.length) {
          travel(() => openLevel(curLevelIdx + 1));
        } else {
          travel(() => {
            screen = curBaseLevel.id === 999 ? 'daily' : 'levels';
            returnScreen = 'lobby';
            syncBackdropStage();
          }, 'return');
        }
        return true;

      case 'replay_ftue':
        audio.playUiTap();
        travel(() => {
          save.tutorialDone = false;
          openLevel(0);
        });
        return true;

      case 'skip_tutorial':
        save.tutorialDone = true;
        hud.narrator.dismiss();
        audio.playNarratorSkip();
        syncSave();
        hud.markDirty();
        return true;

      case 'dismiss_narrator':
        hud.narrator.dismiss();
        audio.playNarratorSkip();
        hud.markDirty();
        return true;

      case 'goal_tip': {
        const kind = (hit.payload ?? 'pack') as GoalTipKind;
        hud.motion.pressButton(`goal_tip:${kind}`);
        const opened = hud.toggleGoalTip(kind);
        if (opened) {
          audio.playTipPop();
          plat.vibrate('light');
        } else {
          audio.playNarratorSkip();
        }
        hud.markDirty();
        return true;
      }

      case 'dismiss_goal_tip':
        hud.dismissGoalTip();
        audio.playNarratorSkip();
        hud.markDirty();
        return true;

      case 'rescue_undo':
      case 'undo': {
        if (pendingOutcome || (screen !== 'gameplay' && screen !== 'rescue')) return true;
        if (!undoAction()) {
          audio.playInvalidDrop();
          showToast(rewards.undos === 0 ? '本局撤回次数已用完' : '先放一盘再撤回吧！');
        }
        return true;
      }
      case 'tool_smash':
      case 'tool_reroll':
      case 'tool_clearCol': {
        if (screen !== 'gameplay' || pendingOutcome || boardView.isAnimating()) return true;
        const tool = hit.id.slice(5) as ToolId;
        if (activeTool === tool) {
          activeTool = hoveredToolCell = null;
          boardView.setToolMode('none');
          audio.playToolSelect(tool, false);
        } else if (engine.getLevel().strictScript) {
          showToast('定式解谜关不使用道具，可自由撤回');
        } else if (engine.getState().tools[tool] <= 0) {
          if (rewards.canRefill(tool)) offerAd({ kind: 'refill', tool });
          else showToast('本局该道具已用完');
        } else if (tool === 'reroll') {
          const res = engine.useToolReroll();
          if (res) {
            activeTool = hoveredToolCell = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
            plat.vibrate('light');
            showToast('已换上一批新餐盘！');
          }
        } else {
          const target = findDefaultToolTarget();
          if (!target) {
            audio.playInvalidDrop();
            showToast('桌面上没有可清理的冰桶或托盘');
          } else {
            activeTool = tool;
            hoveredToolCell = target;
            boardView.selectHandTray(-1);
            boardView.setToolMode(tool);
            audio.playToolSelect(tool, true);
          }
        }
        hud.markDirty();
        return true;
      }
    }

    return false;
  };

  // Pointer input state (with Sushi Drop / Block Blast ergonomic mobile touch offset!)
  let downX = 0;
  let downY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let pointerIsDown = false;
  let draggingHand = false;
  let downHandIndex = -1;
  let movedFar = false;
  let downIsTouch = false;
  let dragElapsed = 0;

  /**
   * Sushi Drop / Block Blast mobile drag mapping:
   * - Touch: instantly springs the tray ~94px ABOVE the thumb over ~95ms so the thumb NEVER covers
   *   the held tray or target board cell, with 1.20x vertical / 1.06x horizontal reach gain for effortless
   *   one-handed play across all 4 board rows, plus a safe cancel-to-dock zone when dragged back down!
   * - Desktop mouse: crisp 1:1 exact tracking with a subtle 6px lift.
   */
  const computeDragScreenPos = (
    x: number,
    y: number,
    isTouch: boolean,
    elapsed: number,
  ): { sx: number; sy: number; inCancelDock: boolean; liftPx: number } => {
    const cancelLineY = boardView.getHandDockCancelScreenY();
    if (!isTouch) {
      return {
        sx: Math.max(18, Math.min(curW - 18, x)),
        sy: Math.max(24, y - 6),
        inCancelDock: y >= cancelLineY + 12,
        liftPx: 6,
      };
    }
    const targetLift = Math.round(Math.max(66, Math.min(82, curH * 0.094)));
    const timeRamp = 1 - Math.pow(1 - Math.min(1, elapsed / 0.09), 3);
    const distRamp = Math.min(1, Math.hypot(x - downX, y - downY) / 24);
    const liftPx = targetLift * Math.max(timeRamp, distRamp);

    const dx = x - downX;
    const dy = y - downY;
    const sx = Math.max(20, Math.min(curW - 20, downX + dx * 1.05));
    const sy = Math.max(24, Math.min(curH - 20, downY + dy * 1.14 - liftPx));
    // Pulling thumb back down into the hand dock area cleanly cancels placement (zero misdrop on row 3!)
    const inCancelDock = y >= cancelLineY - 6 && dy > -18;
    return { sx, sy, inCancelDock, liftPx };
  };

  const applyActiveDragUpdate = (x: number, y: number): { row: number; col: number } | null => {
    const mapped = computeDragScreenPos(x, y, downIsTouch, dragElapsed);
    if (mapped.inCancelDock) {
      boardView.clearDragHover(mapped.sx, mapped.sy);
      return null;
    }
    return boardView.updateDrag(
      mapped.sx,
      mapped.sy,
      engine.getState(),
      (ti, r, c) => engine.previewPlace(ti, r, c),
      0,
    );
  };

  plat.onPointer((type, pt) => {
    const x = pt.x;
    const y = pt.y;
    const isTouch = pt.pointerType === 'touch' || (pt.pointerType !== 'mouse' && isMobile);

    if (tuningPanel?.isOpen() && (type === 'down' || type === 'move')) return;
    if (ad) {
      if (type === 'down') {
        const hit = hud.hitTest(x, y);
        if (hit?.id === 'ad_watch' && ad.phase === 'confirm') {
          hud.motion.pressButton(hit.id);
          void playAd(ad);
        } else if (hit?.id === 'ad_close' && ad.phase !== 'provider') {
          finishAd(ad, 'cancelled');
        }
      } else if (type === 'up' || type === 'cancel') {
        hud.motion.releaseButton(type === 'up');
        pointerIsDown = false;
      }
      return;
    }
    if (hud.tide.active) {
      if (type === 'up' || type === 'cancel') {
        hud.motion.releaseButton(type === 'up');
        pointerIsDown = false;
      }
      return;
    }
    if (type === 'down') {
      pointerIsDown = true;
      downX = x;
      downY = y;
      lastPtrX = x;
      lastPtrY = y;
      movedFar = false;
      draggingHand = false;
      downHandIndex = -1;
      downIsTouch = isTouch;
      dragElapsed = 0;
      activeSlider = null;
      audio.unlock();

      // 0. While opening Goal Showcase is active, any tap anywhere (except top-left Pause) cleanly launches
      // the goal cards into the top HUD — prevents accidental tool misfires while tapping blank space to continue!
      const hit = hud.hitTest(x, y);
      if (screen === 'gameplay' && hud.intro.isBlockingBoardInput() && hit?.id !== 'open_pause') {
        if (hud.accelerateIntroToFly()) {
          audio.playUiTap();
          plat.vibrate('light');
        }
        hud.markDirty();
        return;
      }

      // 1. HUD Hit Regions Always Take Priority (with Q-bouncy marshmallow press squish!)
      if (hit) {
        if (hit.id === 'ad_watch' || hit.id === 'ad_close') return;
        // Lock gameplay HUD buttons cleanly during end-of-level celebration finale!
        if (pendingOutcome && screen === 'gameplay') return;
        if (hit.id !== 'goal_tip' && hit.id !== 'dismiss_goal_tip' && hud.isGoalTipActive()) {
          hud.dismissGoalTip();
        }
        hud.motion.pressButton(hit.id);
        hud.markDirty();
        if (handleHudTap(hit, x)) return;
      } else if (screen === 'gameplay' && hud.isGoalTipActive()) {
        // Tapping outside the Goal Tip cleanly tucks it away without blocking board play!
        hud.dismissGoalTip();
        audio.playNarratorSkip();
      }

      // Easter egg: tapping the patrolling 3D coral crab on the beach makes it jump & wave!
      if ((screen === 'lobby' || screen === 'splash') && boardView.hitTestBeachCrab(x, y)) {
        boardView.pokeBeachCrab();
        audio.playCrabTap();
        plat.vibrate('light');
        return;
      }

      // Ignore board interaction on non-gameplay screens or while end-of-level celebration plays out!
      if (screen !== 'gameplay') return;
      if (pendingOutcome) return;
      // Tap anywhere during opening hold cleanly launches goals into the top HUD!
      if (hud.intro.isBlockingBoardInput()) {
        if (hud.accelerateIntroToFly()) {
          audio.playUiTap();
          plat.vibrate('light');
        }
        hud.markDirty();
        return;
      }
      if (boardView.isAnimating()) return;

      // 2. Tap spinning turquoise vinyl turntable -> opens U11 Ambience & Vinyl Jukebox!
      if (activeTool === null && boardView.hitTestTurntable(x, y)) {
        screen = 'jukebox';
        returnScreen = 'gameplay';
        audio.playModalOpen();
        hud.markDirty();
        return;
      }

      // 2B. Tap the café guest peeking behind the bar counter -> cheerful paw wave + personalized animal chirp!
      if (activeTool === null && boardView.hitTestGuest(x, y)) {
        boardView.pokeGuest();
        audio.playGuestPoke(boardView.getGuestInfo()?.id);
        plat.vibrate('light');
        return;
      }

      const snap = engine.getState();

      if (snap.status !== 'playing') return;
      if (!activeTool && boardView.getSelectedHandIndex() < 0) {
        const cell = boardView.hitTestBoardCell(x, y, false, snap);
        if (cell && snap.grid[cell.row][cell.col].kind === 'adlock') {
          offerAd({ kind: 'cell', ...cell });
          return;
        }
      }

      // 3. Active Tool Target Application
      if (activeTool === 'smash') {
        const cell = boardView.hitTestBoardCell(x, y, false, snap);
        if (cell) {
          const res = engine.useToolSmash(cell.row, cell.col);
          if (res) {
            activeTool = null;
            hoveredToolCell = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
          } else {
            audio.playInvalidDrop();
            showToast(snap.grid[cell.row][cell.col].kind === 'adlock'
              ? '播放图标格只能看广告解锁' : '请点选有冰桶、玻璃罩或托盘的格子哦～');
          }
        } else {
          audio.playInvalidDrop();
          showToast('请点选棋盘上的冰桶或托盘，或再点碎盘锤取消');
        }
        return;
      }
      if (activeTool === 'clearCol') {
        const cell = boardView.hitTestBoardCell(x, y, false, snap);
        if (cell) {
          const res = engine.useToolClearCol(cell.col);
          if (res) {
            activeTool = null;
            hoveredToolCell = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
          } else {
            audio.playInvalidDrop();
            showToast('这一列已经是空的啦，请点选其他有冰桶或托盘的列～');
          }
        } else {
          audio.playInvalidDrop();
          showToast('请点选棋盘上要清空的那一列，或再点清整列取消');
        }
        return;
      }

      // 4. Hand tray drag pickup OR tap-to-place
      const handIdx = boardView.hitTestHandTray(x, y);
      if (handIdx >= 0) {
        downHandIndex = handIdx;
        draggingHand = true;
        dragElapsed = 0;
        const mapped = computeDragScreenPos(x, y, downIsTouch, 0.016);
        boardView.beginDrag(handIdx, mapped.sx, mapped.sy, 0);
        boardView.touchHandTray(handIdx);
        hud.markDirty();
        return;
      }

      // Tap-to-place onto open board cell when a hand tray is selected
      const selIdx = boardView.getSelectedHandIndex();
      if (selIdx >= 0) {
        const cell = boardView.hitTestBoardCell(x, y, true, snap);
        if (cell) {
          boardView.selectHandTray(-1);
          const res = engine.placeTray(selIdx, cell.row, cell.col);
          if (res) handleMoveResult(res);
          return;
        }
        boardView.selectHandTray(-1);
        hud.markDirty();
      }
    } else if (type === 'move') {
      if (pointerIsDown && activeSlider && activeSliderGeom) {
        setSliderFromX(activeSlider, x, activeSliderGeom);
        return;
      }
      if (screen !== 'gameplay') return;

      if (draggingHand && pointerIsDown) {
        lastPtrX = x;
        lastPtrY = y;
        if (Math.hypot(x - downX, y - downY) > 10) movedFar = true;
        applyActiveDragUpdate(x, y);
      } else if (activeTool === 'smash' || activeTool === 'clearCol') {
        boardView.updateToolHover(x, y);
        const hCell = boardView.hitTestBoardCell(x, y, false, engine.getState());
        if (hCell && engine.getState().grid[hCell.row][hCell.col].kind !== 'adlock') {
          hoveredToolCell = hCell;
          hud.markDirty();
        }
      } else if (boardView.getSelectedHandIndex() >= 0) {
        boardView.updateSelectHover(x, y, engine.getState(), (ti, r, c) => engine.previewPlace(ti, r, c));
      }
    } else if (type === 'up' || type === 'cancel') {
      hud.motion.releaseButton(type === 'up');
      hud.markDirty();
      activeSlider = null;
      activeSliderGeom = null;
      if (draggingHand && pointerIsDown) {
        const mappedRelease = movedFar ? computeDragScreenPos(x, y, downIsTouch, dragElapsed) : null;
        const dropCell = movedFar ? applyActiveDragUpdate(x, y) : null;
        const idx = downHandIndex;
        boardView.cancelDrag();
        if (movedFar && dropCell && idx >= 0) {
          boardView.selectHandTray(-1);
          const res = engine.placeTray(idx, dropCell.row, dropCell.col);
          if (res) handleMoveResult(res);
        } else if (movedFar && !dropCell && idx >= 0) {
          if (mappedRelease && !mappedRelease.inCancelDock) {
            audio.playInvalidDrop();
            plat.vibrate('light');
          } else {
            audio.playModalClose();
          }
        } else if (!movedFar && idx >= 0) {
          const curSel = boardView.getSelectedHandIndex();
          boardView.selectHandTray(curSel === idx ? -1 : idx);
          if (curSel === idx) audio.playModalClose();
        }
        hud.markDirty();
      }
      pointerIsDown = false;
      draggingHand = false;
      downHandIndex = -1;
    }
  });

  // Keyboard shortcuts (Escape toggles Pause, Z undo, R restart)
  plat.onKey((type, code) => {
    if (type !== 'down' || hud.tide.active || draggingHand) return;
    if (tuningPanel?.isOpen()) {
      if (code === 'Escape') tuningPanel.setOpen(false);
      return;
    }
    if (ad) {
      if (code === 'Escape' && ad.phase !== 'provider') finishAd(ad, 'cancelled');
      return;
    }
    if (code === 'Escape') {
      if (screen === 'gameplay' && !pendingOutcome) {
        audio.playModalOpen();
        returnScreen = 'gameplay';
        screen = 'pause';
        syncBackdropStage();
      } else if (screen === 'pause' || screen === 'levels' || screen === 'book' || screen === 'daily' || screen === 'leaderboard' || screen === 'jukebox') {
        audio.playModalClose();
        screen = returnScreen;
        syncBackdropStage();
      }
    } else if (screen === 'gameplay' && hud.intro.isBlockingBoardInput() && (code === 'Space' || code === 'Enter')) {
      if (hud.accelerateIntroToFly()) audio.playUiTap();
      hud.markDirty();
    } else if (screen === 'gameplay' && !pendingOutcome && !hud.intro.isBlockingBoardInput() && (code === 'KeyZ' || code === 'KeyR')) {
      handleHudTap({ id: code === 'KeyZ' ? 'undo' : 'restart_level' }, 0);
    }
  });

  // Build interactive Lv.1 FTUE overlay state (U03A)
  const buildTutorialState = (): TutorialOverlayState | null => {
    if (screen !== 'gameplay' || save.tutorialDone) return null;
    const lv = engine.getLevel();
    const snap = engine.getState();
    if (lv.id !== 1 || snap.status !== 'playing') return null;

    if (snap.moves === 0 && !snap.hand[0]?.used && snap.grid[1]?.[1]?.kind === 'empty') {
      return {
        active: true,
        text: '把左下「红粉佳人」拖到发光空格',
        subText: '相邻同款自动聚拢，满6份自动打包！',
        fromPt: draggingHand ? null : boardView.getHandTrayScreenPos(0),
        toPt: draggingHand ? null : boardView.getCellScreenPos(1, 1),
        targetRect: boardView.cellScreenRect(1, 1),
        clock,
        canSkip: true,
      };
    }
    if (snap.moves === 1 && !snap.hand[1]?.used && snap.grid[1]?.[1]?.kind === 'empty') {
      return {
        active: true,
        text: '干得漂亮！再拖「草莓奶油」到中间',
        subText: '凑满 6 份就能完成第二单啦～',
        fromPt: draggingHand ? null : boardView.getHandTrayScreenPos(1),
        toPt: draggingHand ? null : boardView.getCellScreenPos(1, 1),
        targetRect: boardView.cellScreenRect(1, 1),
        clock,
        canSkip: true,
      };
    }
    return null;
  };

  let warmup: 'start' | 'pending' | 'ready' = initialScreen === 'gameplay' ? 'ready' : 'start';
  let fullyCoveredAt = 0;
  let lastTs = plat.now();
  let lastBoardCalls = 0;
  let lastBoardTris = 0;

  let backdrop = '';
  const frame = (ts: number) => {
    // Pace the wipe by wall time, separately from the capped physics step.
    const uiDt = Math.max(.001, Math.min(.10, (ts - lastTs) / 1000));
    const dt = Math.min(.05, uiDt);
    lastTs = ts;
    clock += dt;

    // Live safety guard: catch any programmatic/DevTools/split-screen viewport or DPR change cleanly!
    const liveW = plat.width();
    const liveH = plat.height();
    const liveDpr = Math.min(isMobile ? 1.75 : 2, Math.max(1, plat.dpr()));
    if (Math.round(liveW) !== curW || Math.round(liveH) !== curH || Math.abs(liveDpr - curDpr) > 0.01) {
      applySize(liveW, liveH, plat.dpr());
    }

    if (hud.tide.active) {
      if (!hud.tide.covered) fullyCoveredAt = ts;
      // A driver that never reports completion must not trap navigation.
      hud.tide.step(uiDt, warmup !== 'pending' || ts - fullyCoveredAt > 1500);
      hud.markDirty();
    }

    // Do not play the title behind the WebGL boot cover. Tapping can skip as soon as assets are ready.
    if (screen === 'splash') {
      const ready = hud.isReady() && fontReady;
      const targetP = ready ? 1 : hud.kit.progress() * .08;
      const prev = splashProgress * SPLASH_SECONDS;
      splashProgress = Math.min(targetP, splashProgress + uiDt / SPLASH_SECONDS);
      const beat = TITLE_BEATS.findIndex(t => prev < t && t <= splashProgress * SPLASH_SECONDS);
      if (beat >= 0) audio.playTitleBeat(beat);
      hud.markDirty();
      if (splashProgress >= 1 && ready) {
        screen = 'lobby';
        syncBackdropStage();
      }
    }

    if (draggingHand && pointerIsDown && downIsTouch && screen === 'gameplay') {
      const prevEl = dragElapsed;
      dragElapsed = Math.min(1.0, dragElapsed + dt);
      if (prevEl < 0.14) {
        applyActiveDragUpdate(lastPtrX, lastPtrY);
      }
    }

    boardView.update(dt);
    if (HAS_DOM && window.innerWidth > curW) {
      const css = sampleBackdropCss(boardView.weatherState);
      if (css !== backdrop) document.body.style.background = backdrop = css;
    }
    if (ad?.phase === 'promo' && foreground && (!HAS_DOM || !document.hidden)) {
      // Capped render deltas prevent backgrounding or a stalled frame from skipping the spot.
      const before = ad.elapsed;
      ad.elapsed = Math.min(IAA_RULES.promoSeconds, before + uiDt);
      if (before < 2 && ad.elapsed >= 2) audio.playUiTap();
      if (before < 3.1 && ad.elapsed >= 3.1) audio.playBoxOpen();
      if (before < 4.4 && ad.elapsed >= 4.4) audio.playStarMilestone(1);
    }
    const liveWeather = boardView.getWeather();
    if (liveWeather !== audio.weatherAmbience) {
      audio.setWeatherAmbience(liveWeather);
    }
    hud.stepVfx(dt);

    // Advance End-of-Level Choreography State Machine (board_anim -> goal_settle -> finale -> modal!)
    if (pendingOutcome) {
      pendingOutcome.elapsed += dt;
      pendingOutcome.stageElapsed += dt;

      if (pendingOutcome.stage === 'board_anim') {
        if (!boardView.isAnimating() || pendingOutcome.stageElapsed >= 2.2) {
          pendingOutcome.stage = 'goal_settle';
          pendingOutcome.stageElapsed = 0;
        }
      } else if (pendingOutcome.stage === 'goal_settle') {
        if (pendingOutcome.kind === 'won') {
          const arcsDone = !hud.vfx.hasActiveArcs();
          const barVisuallyFull = Math.abs(hud.motion.goalFrac.target - hud.motion.goalFrac.value) < 0.015;
          if ((arcsDone && barVisuallyFull && pendingOutcome.stageElapsed >= 0.24) || pendingOutcome.stageElapsed >= 1.75) {
            hud.motion.flushPendingHolds();
            pendingOutcome.stage = 'finale';
            pendingOutcome.stageElapsed = 0;
          }
        } else {
          if (!hud.vfx.hasActiveArcs() && pendingOutcome.stageElapsed >= 0.20) {
            pendingOutcome.stage = 'finale';
            pendingOutcome.stageElapsed = 0;
          }
        }
      } else if (pendingOutcome.stage === 'finale') {
        if (!pendingOutcome.celebrationFired) {
          pendingOutcome.celebrationFired = true;
          if (pendingOutcome.kind === 'won') {
            audio.playWin();
            plat.vibrate('heavy');
            boardView.celebrateWin(lastEarnedStars);
            if (!pendingOutcome.alreadyShowedClearBanner) {
              const vistaY = Math.max(
                hud.getGoalHudBottomY() + (curH < 720 ? 36 : 46),
                curH * (curH < 720 ? 0.175 : 0.185),
              );
              hud.spawnVfx('level_clear', curW * 0.5, vistaY);
            }
          } else {
            audio.playRescuePrompt();
            plat.vibrate('medium');
            showToast(
              pendingOutcome.lossReason === 'out_of_deals'
                ? '发牌已用完，来看看解围方案～'
                : '桌面已满，看看还有哪些选择吧！',
            );
          }
        }
        const holdDur = pendingOutcome.kind === 'won' ? victoryLead : 0.82;
        if (pendingOutcome.stageElapsed >= holdDur) {
          const outcome = pendingOutcome;
          pendingOutcome = null;
          if (outcome.kind === 'won') {
            winAnimT = 0;
            winStarChimesPlayed = 0;
            screen = 'victory';
          } else {
            screen = 'rescue';
          }
          hud.markDirty();
        }
      }
      hud.markDirty();
    }

    if (bannerToast) {
      bannerToast.t += dt;
      if (bannerToast.t < 0.26) {
        bannerToast.alpha = Math.min(1, bannerToast.t / 0.26);
      } else if (bannerToast.t < 2.65) {
        bannerToast.alpha = 1;
      } else {
        bannerToast.alpha = Math.max(0, 1 - (bannerToast.t - 2.65) / 0.55);
      }
      if (bannerToast.t >= 3.20) bannerToast = null;
      hud.markDirty();
    }

    if (screen === 'victory') {
      winAnimT = Math.min(2.8, winAnimT + dt);
      const starsDue = Math.min(lastEarnedStars, Math.floor((winAnimT - 0.28) / 0.24) + 1);
      if (starsDue > winStarChimesPlayed && winAnimT >= 0.28 + winStarChimesPlayed * 0.24) {
        winStarChimesPlayed++;
        audio.playVictoryStarStamp(Math.min(3, Math.max(1, winStarChimesPlayed)) as 1 | 2 | 3);
      }
      hud.markDirty();
    }

    const snap = engine.getState();
    const tutorial = buildTutorialState();

    // Gentle 8.5s Idle Hint during active gameplay
    let idleHint: IdleHintState | null = null;
    const canIdleHint =
      screen === 'gameplay' &&
      !pendingOutcome &&
      !tutorial?.active &&
      snap.status === 'playing' &&
      !boardView.isAnimating() &&
      boardView.getDraggingIndex() < 0 &&
      activeTool === null;
    if (canIdleHint) {
      idleClock += dt;
      if (idleClock >= 8.5) {
        if (!cachedIdleMove) cachedIdleMove = engine.pickBestMove();
        if (cachedIdleMove) {
          const fp = boardView.getHandTrayScreenPos(cachedIdleMove.trayIndex);
          const tp = boardView.getCellScreenPos(cachedIdleMove.row, cachedIdleMove.col);
          if (fp && tp) idleHint = { fromPt: fp, toPt: tp, clock };
        }
      }
    } else {
      idleClock = 0;
      cachedIdleMove = null;
    }

    // Low-space 1-slot warning pulse & nervous café guest cue
    const isNearFull =
      (screen === 'gameplay' && snap.status === 'playing' && engine.countEmptySlots() <= 1) ||
      screen === 'rescue' ||
      pendingOutcome?.kind === 'lost';
    boardView.setGuestWorried(isNearFull);

    let lowSpaceCellPt: [number, number] | null = null;
    if (canIdleHint && engine.countEmptySlots() === 1) {
      for (let r = 0; r < snap.rows && !lowSpaceCellPt; r++) {
        for (let c = 0; c < snap.cols && !lowSpaceCellPt; c++) {
          if (snap.grid[r][c].kind === 'empty') lowSpaceCellPt = boardView.getCellScreenPos(r, c);
        }
      }
    }

    // Compute active tool target rect on 3D board
    let toolTargetRect: [number, number, number, number] | null = null;
    if (screen === 'gameplay' && (activeTool === 'smash' || activeTool === 'clearCol')) {
      const target = hoveredToolCell ?? findDefaultToolTarget();
      if (target) toolTargetRect = boardView.cellScreenRect(target.row, target.col);
    }

    const today = todayKey();
    if (screen === 'book' && bookTab === 'guests') {
      guestArt ??= new GuestArt();
      if (guestArt.prepare(renderer, boardView.mats)) hud.markDirty();
    }
    const hudState = {
      screen,
      returnScreen,
      clock,
      splashProgress,
      level: engine.getLevel(),
      snap,
      initialBoxes,
      goalDisplayOverride,
      canUndo: engine.canUndo() && rewards.undos !== 0,
      activeTool,
      toolTargetRect,
      selectedTray: boardView.getSelectedHandIndex(),
      muted: audio.muted,
      bgmVolume: audio.bgmVolume,
      sfxVolume: audio.sfxVolume,
      hapticsOn: save.hapticsOn,
      weather: boardView.getWeather(),
      vistaTheme: boardView.getVistaTheme(),
      tableTheme: boardView.getTableTheme(),
      jukeboxTab,
      autoWeather: save.autoWeather,
      trackIdx: audio.trackIdx,
      allLevels: LEVELS,
      completedIds,
      levelStars,
      totalStars: computeTotalStars(),
      totalScore: save.totalScore,
      lastLevelScore,
      streak: save.streak,
      dailyCheckedDays: daysThisMonth(save.dailyCheckedDays, save.dailyLastDate, today),
      dailyPlayedToday: save.dailyLastDate === today,
      supplyClaimedToday: save.supplyLastDate === today,
      starChestTier: save.starChestTier,
      levelPage,
      bookTab,
      bookSelectedSku,
      guestBook: save.guestBook, bookGuest, guestArt, stampedVisit,
      skuServedCounts: save.skuServedCounts,
      ad, rewards, scoreAdded, dailyBonus, pendingToolSets: save.pendingToolSets,
      tutorial,
      idleHint,
      lowSpaceCellPt,
      // Negative time carries the earned stars from the board into the victory card.
      winAnimT: pendingOutcome?.kind === 'won' && pendingOutcome.stage === 'finale'
        ? pendingOutcome.stageElapsed - victoryLead : winAnimT,
      lastEarnedStars,
      maxComboThisLevel: ledger.bestCombo,
      bannerToast,
      boardFullPulse:
        pendingOutcome?.kind === 'lost' && pendingOutcome.stage === 'finale'
          ? Math.min(1, pendingOutcome.stageElapsed / 0.22)
          : 0,
    };

    hud.stepOverlays(dt, hudState);
    hud.stepMotion(dt, hudState);
    hud.renderIfNeeded(hudState);

    // Drive real-time shallow-DOF optical blur & ACNH atmospheric glaze during level-start intro OR gentle FTUE spotlight!
    if (screen === 'gameplay') {
      const bd = hud.intro.getBackdropState();
      postfx.setBackdropFocus(bd.blur01, bd.tintRgb, bd.tintAmt);

      const ftueA = hud.getFtueAlpha();
      if (ftueA > 0.004 && tutorial?.active && curW > 1 && curH > 1) {
        const spots: Array<[number, number, number, number]> = [];
        const pushRectUv = (x: number, y: number, w: number, h: number, padX = 14, padY = 14) => {
          const cx = (x + w * 0.5) / curW;
          const cy = 1 - (y + h * 0.5) / curH; // WebGL UV y=0 bottom, y=1 top
          const hx = Math.max(0.04, (w * 0.5 + padX) / curW);
          const hy = Math.max(0.03, (h * 0.5 + padY) / curH);
          spots.push([cx, cy, hx, hy]);
        };
        const isStep2 = snap.moves === 1;
        const handIdx = isStep2 ? 1 : 0;
        const handPt = draggingHand
          ? ([lastPtrX, lastPtrY - (downIsTouch ? Math.min(82, Math.max(66, curH * 0.094)) : 0)] as [number, number])
          : boardView.getHandTrayScreenPos(handIdx);
        if (handPt) {
          const hw = Math.min(curW * 0.28, 114);
          const hh = Math.min(curH * 0.115, 96);
          pushRectUv(handPt[0] - hw * 0.5, handPt[1] - hh * 0.55, hw, hh, 10, 12);
        }
        const targetRc = boardView.cellScreenRect(1, 1);
        if (targetRc) pushRectUv(targetRc[0], targetRc[1], targetRc[2], targetRc[3], 14, 14);
        const matchRc = boardView.cellScreenRect(1, isStep2 ? 2 : 0);
        if (matchRc) pushRectUv(matchRc[0], matchRc[1], matchRc[2], matchRc[3], 14, 18);
        postfx.setTutorialSpotlight(ftueA, spots);
      } else {
        postfx.setTutorialSpotlight(0, []);
      }
    } else {
      postfx.setBackdropFocus(screen === 'victory' ? Math.min(0.42, winAnimT * 1.5) : 0);
      postfx.setTutorialSpotlight(0, []);
    }

    // Render active 3D scene (Live 3D Beach Diorama for U01/U02/Meta OR Live 3D Beach-Bar Board for Gameplay!)
    postfx.applyWeather(boardView.weatherState);
    // Three normally clears its counters after shadows and again at every pass.
    // Accumulate the whole frame, including the vista, bloom, grade and HUD.
    const autoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    // A fully opaque tide can animate without drawing or blurring the scene behind it.
    if (!hud.tide.covered) postfx.render();

    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, curW, curH);
    renderer.clearDepth();
    renderer.render(hud.scene, hud.camera);
    if (ad?.phase === 'promo' && ad.elapsed >= IAA_RULES.promoSeconds) finishAd(ad, 'completed');
    lastBoardCalls = renderer.info.render.calls;
    lastBoardTris = renderer.info.render.triangles;
    renderer.info.autoReset = autoReset;

    if (loader && (hud.tide.active || !loader.hidden) && hud.isReady() && fontReady) {
      if (loader.classList.contains('boot')) loader.classList.remove('boot');
      const opacity = hud.tide.markOpacity;
      if (opacity > 0) {
        loader.hidden = false;
        loader.style.opacity = String(opacity);
      } else {
        loader.hidden = true;
      }
    }
    if (warmup === 'start') {
      warmup = 'pending';
      boardView.preparePlay(renderer, postfx.composer.readBuffer)
        .catch(err => console.warn('Shader warmup deferred to first draw', err))
        .finally(() => { warmup = 'ready'; });
    }

    plat.raf(frame);
  };
  plat.raf(frame);

  // Automated QA & 15-Screen Verification Bus (window.__dh)
  if (!__DEV__ || !IS_DEV_BUILD) return;
  G.__dh = {
    ready: () => hud.isReady() && fontReady,
    warmup: () => warmup,
    travelInfo: () => ({ screen, active: hud.tide.active, revealing: hud.tide.revealing, progress: hud.tide.progress }),
    screen: (code: string) => {
      ad = null;
      hud.tide.reset();
      bannerToast = null;
      activeTool = null;
      hoveredToolCell = null;
      pendingOutcome = null;
      boardView.setToolMode('none');
      hud.vfx.clear();
      hud.motion.flushPendingHolds();
      goalDisplayOverride = 'auto';

      switch (code) {
        case 'U01':
          screen = 'splash';
          // Capture the assembled title after the pudding has landed.
          splashProgress = .54;
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U02':
          for (let id = 1; id <= 4; id++) {
            completedIds.add(id);
            levelStars[id] = 3;
          }
          screen = 'lobby';
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U03A':
          save.tutorialDone = false;
          openLevel(0, undefined, false, true);
          applyWeatherMood('sunny', true);
          hud.narrator.show({
            id: 'ftue_step1',
            mood: 'guide',
            theme: 'mint',
            text: '把左下「红粉佳人」拖到发光格，同款会自动聚拢，满6份就能打包哦！',
            canSkip: true,
          });
          hud.narrator.snapVisibleForQa();
          break;
        case 'U04':
          save.tutorialDone = true;
          openLevel(4, undefined, false, true); // Lv.5 Boss with 3 turquoise hemp-rope beach ice coolers!
          goalDisplayOverride = 'modeA';
          applyWeatherMood('sunny', true);
          break;
        case 'U05':
          save.tutorialDone = true;
          openLevel(2, undefined, false, true); // Lv.3 Mode B+ Guest Orders!
          goalDisplayOverride = 'modeB';
          applyWeatherMood('sunny', true);
          break;
        case 'U06': {
          save.tutorialDone = true;
          openLevel(4, undefined, false, true);
          goalDisplayOverride = 'modeA';
          applyWeatherMood('sakura_sunset', true);
          activeTool = 'smash';
          hoveredToolCell = findDefaultToolTarget();
          boardView.setToolMode('smash');
          const vistaY = Math.max(
            hud.getGoalHudBottomY() + (curH < 720 ? 34 : 42),
            curH * (curH < 720 ? 0.165 : 0.175),
          );
          hud.spawnPinnedComboDemo(vistaY);
          // Also showcase a sleek Plan A fly-to-goal +100 arc zipping cleanly up toward the left goal card!
          const c00 = boardView.getCellScreenPos(0, 0) ?? [curW * 0.25, curH * 0.36];
          const gPt = hud.getGoalChipScreenPos('peach_bellini') ?? [curW * 0.28, 76];
          hud.spawnPinnedFlyArcDemo(c00[0], c00[1], gPt[0], gPt[1]);
          boardView.snapGuestStateForQa('combo', 0.35);
          break;
        }
        case 'U07':
          for (let id = 1; id <= 4; id++) {
            completedIds.add(id);
            levelStars[id] = 3;
          }
          screen = 'levels';
          returnScreen = 'lobby';
          levelPage = 0;
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U08':
          screen = 'book';
          returnScreen = 'lobby';
          bookTab = 'specials';
          bookSelectedSku = NEW_MENU[0].id;
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U09':
          screen = 'daily';
          returnScreen = 'lobby';
          applyWeatherMood('sakura_sunset', true);
          syncBackdropStage();
          break;
        case 'U10':
          screen = 'leaderboard';
          returnScreen = 'lobby';
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U11':
          screen = 'jukebox';
          returnScreen = 'lobby';
          applyWeatherMood('sakura_sunset', true);
          syncBackdropStage();
          break;
        case 'U13':
          save.tutorialDone = true;
          openLevel(4, undefined, false, true);
          returnScreen = 'gameplay';
          screen = 'pause';
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U14':
          save.tutorialDone = true;
          openLevel(4, undefined, false, true);
          applyWeatherMood('sakura_sunset', true);
          lastEarnedStars = 3;
          lastLevelScore = 2680;
          rewards.victoryOffer = true;
          winAnimT = 1.8;
          screen = 'victory';
          syncBackdropStage();
          break;
        case 'U15':
          save.tutorialDone = true;
          openLevel(4, undefined, false, true);
          // Arrange a genuine full-board loss so the recovery actions can be exercised.
          for (let i = 0; i < 80 && engine.getState().status === 'playing'; i++) {
            const state = engine.getState();
            const tray = state.hand.find(h => !h.used && h.items.length);
            const cell = state.grid.flat().find(c => c.kind === 'empty');
            if (!tray || !cell) break;
            const move = engine.placeTray(tray.index, cell.row, cell.col);
            if (move) ledger.record(move, 1);
          }
          boardView.syncSnapshot(engine.getState());
          applyWeatherMood('starry_breeze', true);
          screen = 'rescue';
          syncBackdropStage();
          break;
      }
      const stSnap = engine.getState();
      const lvDef = engine.getLevel();
      const gNeed = Math.max(1, lvDef.quotas.reduce((s, q) => s + q.need, 0));
      const gDone = lvDef.quotas.reduce((s, q) => s + Math.min(q.need, stSnap.quotaDone[q.sku] ?? 0), 0);
      hud.motion.snapAll(screen, Math.min(1, gDone / gNeed), dailyProgress(daysThisMonth(save.dailyCheckedDays, save.dailyLastDate, todayKey()).length, daysInMonth(new Date())));
      hud.snapOverlayEnvelopes(activeTool === 'smash' || activeTool === 'clearCol', code === 'U03A');
      hud.markDirty();
      return screen;
    },
    pendingOutcome: () => (pendingOutcome ? { ...pendingOutcome } : null),
    motionInfo: () => ({
      goalFrac: hud.motion.goalFrac.value,
      goalTarget: hud.motion.goalFrac.target,
      goalTrail: hud.motion.goalTrailFrac,
      modalOpenT: hud.motion.modalOpenT,
      winAnimT,
      boardAnimating: boardView.isAnimating(),
      hasActiveArcs: hud.vfx.hasActiveArcs(),
    }),
    bestMove: () => engine.pickBestMove(),
    level: (n: number, skipIntro = false) => openLevel(n - 1, undefined, false, skipIntro),
    /** Deterministic QA preview of Pure-ACNH Level-Start Showcase & Fly-To-HUD states! */
    previewIntro: (levelNum: number, stage: 'showcase' | 'fly' = 'showcase', goalMode: 'auto' | 'modeA' | 'modeB' = 'modeA') => {
      save.tutorialDone = true;
      openLevel(Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1)), undefined, false, false);
      goalDisplayOverride = goalMode;
      applyWeatherMood('sunny', true);
      hud.jumpIntroForQa(stage);
      hud.markDirty();
      return { level: engine.getLevel().id, tier: hud.intro.tier, phase: hud.intro.phase, blur: hud.intro.getBackdropState().blur01 };
    },
    /** Deterministic QA preview of Non-Interrupting 店长阿柴 Narrator states! */
    previewNarrator: (mood: NarratorMood, theme: NarratorTheme, text: string, canSkip = false) => {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
      hud.clearGoalTipImmediate();
      hud.narrator.show({ id: `qa_${mood}`, mood, theme, text, canSkip });
      hud.narrator.snapVisibleForQa();
      hud.markDirty();
      return { mood, theme };
    },
    /** Deterministic QA preview of interactive Tap-on-Goal Rich-Text Tips popover! */
    showGoalTip: (kind: GoalTipKind | null) => {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
      hud.narrator.clearImmediate();
      if (kind) hud.snapGoalTipForQa(kind);
      else hud.clearGoalTipImmediate();
      hud.markDirty();
      return { kind };
    },
    introState: () => ({
      phase: hud.intro.phase,
      tier: hud.intro.tier,
      blur: hud.intro.getBackdropState().blur01,
      narratorId: hud.narrator.getCurrentId(),
    }),
    weather: (id: WeatherId, instant = true) => {
      save.autoWeather = false;
      boardView.setTimeCycleSpeed(0);
      applyWeatherMood(id, instant);
      return boardView.getWeather();
    },
    vista: (id: VistaThemeId) => {
      save.autoWeather = false;
      boardView.setTimeCycleSpeed(0);
      save.weather = boardView.getWeather();
      save.vistaTheme = id;
      boardView.setVistaTheme(id);
      hud.markDirty();
      return boardView.getVistaTheme();
    },
    table: (id: TableThemeId) => {
      save.autoWeather = false;
      boardView.setTimeCycleSpeed(0);
      save.weather = boardView.getWeather();
      save.tableTheme = id;
      boardView.setTableTheme(id);
      hud.markDirty();
      return boardView.getTableTheme();
    },
    jukeboxTab: (tab: 'weather' | 'vista' | 'table') => {
      jukeboxTab = tab;
      hud.markDirty();
      return jukeboxTab;
    },
    dayPhase: (p: number) => {
      boardView.setTimeCycleSpeed(0);
      boardView.setDayPhaseInstant(p);
      return p;
    },
    setVolumes: (bgm: number, sfx: number) => {
      audio.setBgmVolume(bgm);
      audio.setSfxVolume(sfx);
      hud.markDirty();
    },
    state: () => engine.getState(),
    hits: () => hud.getHits(),
    handPos: (idx: number) => boardView.getHandTrayScreenPos(idx),
    cellPos: (r: number, c: number) => boardView.getCellScreenPos(r, c),
    /** Computes the exact Sushi-Drop mobile touch finger coordinate needed to land a hand tray cleanly on (r, c). */
    touchFingerTarget: (handIdx: number, r: number, c: number) => {
      const hp = boardView.getHandTrayScreenPos(handIdx);
      const cp = boardView.getCellScreenPos(r, c);
      if (!hp || !cp) return null;
      const lift = Math.round(Math.max(66, Math.min(82, curH * 0.094)));
      return [
        hp[0] + (cp[0] - hp[0]) / 1.05,
        hp[1] + (cp[1] - hp[1] + lift) / 1.14,
      ];
    },
    /** Puts a hand tray into a live held Sushi-Drop drag state for visual screenshot inspection! */
    previewTouchDrag: (handIdx: number, r: number, c: number) => {
      const hp = boardView.getHandTrayScreenPos(handIdx);
      const cp = boardView.getCellScreenPos(r, c);
      if (!hp || !cp) return null;
      const lift = Math.round(Math.max(66, Math.min(82, curH * 0.094)));
      const fx = hp[0] + (cp[0] - hp[0]) / 1.05;
      const fy = hp[1] + (cp[1] - hp[1] + lift) / 1.14;
      downX = hp[0];
      downY = hp[1];
      lastPtrX = fx;
      lastPtrY = fy;
      downHandIndex = handIdx;
      draggingHand = true;
      pointerIsDown = true;
      downIsTouch = true;
      movedFar = true;
      dragElapsed = 0.25;
      const mapped = computeDragScreenPos(fx, fy, true, 0.25);
      boardView.beginDrag(handIdx, mapped.sx, mapped.sy, 0);
      const hover = boardView.updateDrag(
        mapped.sx,
        mapped.sy,
        engine.getState(),
        (ti, rr, cc) => engine.previewPlace(ti, rr, cc),
        0,
      );
      hud.markDirty();
      return { finger: [fx, fy], trayVisual: [mapped.sx, mapped.sy], liftPx: mapped.liftPx, hover };
    },
    endPreviewDrag: () => {
      pointerIsDown = false;
      draggingHand = false;
      downHandIndex = -1;
      boardView.cancelDrag();
      hud.markDirty();
    },
    place: (trayIdx: number, r: number, c: number) => {
      const res = engine.placeTray(trayIdx, r, c);
      handleMoveResult(res);
      return res;
    },
    guest: (id?: GuestAnimalId) => {
      if (id) boardView.setGuestById(id);
      return boardView.getGuestInfo();
    },
    guestReact: (st: CafeGuestState, progress = 0.35) => {
      boardView.snapGuestStateForQa(st, progress);
      return boardView.getGuestInfo();
    },
    previewCooler: (row: number, col: number, mode: 'layers' | 'unwrap' | 'open', param: number) =>
      boardView.previewCoolerPoseForQa(row, col, mode, param),
    crabPos: () => boardView.getCrabScreenPos(),
    pokeCrab: () => {
      boardView.pokeBeachCrab();
      return boardView.getCrabScreenPos();
    },
    stats: () => ({
      calls: lastBoardCalls,
      triangles: lastBoardTris,
      level: engine.getLevel().id,
      screen,
      spritesReady: hud.isReady(),
      titleReady: !!hud.kit.get('logo_manpan'),
      fontReady,
    }),
  };
  G.__dhready = true;
}

// Let the browser present the animated loading mark before creating the GPU resources.
if (HAS_DOM) requestAnimationFrame(() => requestAnimationFrame(bootstrap));
else bootstrap();
