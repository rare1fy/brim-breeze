// 《满盘啦！》 — Main Bootstrap, 15-Screen Meta & Gameplay State Machine,
// Live 3D Beach Diorama + 3D Beach-Bar Board, Interactive FTUE, Live Audio/Haptics & QA Bus.

import { readDailyStamps, dailyToolSets, dailyProgress, daysInMonth, daysThisMonth, recordDailyStamp } from './present/ui/dailyCalendar';
import * as THREE from 'three';
import { SalonAudio } from './audio/sfx';
import { IS_DEV_BUILD } from './platform/dev';
import { hasRewardedAdProvider, showRewardedAd, type RewardedAdResult } from './platform/rewardedAd';
import { IAA_RULES, bankScore } from './core/roundRewards';
import type { AdSession } from './present/ui/adModal';
import { retryOnLaunch, retryVisit, type Retry } from './core/retry';
import { RoundLife, spendStamina, stamina, type Stamina } from './core/stamina';
import { readJournals, RoundSession, type JournalBook } from './core/roundJournal';
import { campaignTarget, claimMilestone, milestones, readCareer, type Career } from './core/career';
import { getTutorialStep } from './present/ui/narratorOverlay';
import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, computeLevelStars, LEVELS, TOTAL_LEVELS, packTarget, packsDone } from './core/levels';
import { starChest } from './core/lobbyRewards';
import {
  collectionReward, isUnlocked, selectedTrack, stepTrack, usableTheme,
  TABLE_LEVELS, TRACKS, VISTA_LEVELS, type JukeboxTab,
} from './core/collection';
import { CLASSIC_MENU, NEW_MENU, SKU_LIST, type SkuId } from './core/skus';
import { completeVisit, nextVisit, readGuestBook, REGULARS, STAMPS_PER_GIFT, toggleGift, type GuestBook } from './core/regulars';
import { GuestArt } from './present/models/guestIcons';
import { FACILITIES, prerequisite, readShop, slotOpen, type ShopSave } from './core/shop';
import { OPENING, nextOpeningShot } from './core/opening';
import { SeasideBusiness } from './seasideBusiness';
import { highestUnlockedLevel, type BookTab } from './present/ui/metaScreens';
import { SPLASH_SECONDS, TITLE_BEATS } from './present/ui/splashTitle';
import { applyDifficultyTuning, DEFAULT_TUNING } from './core/tuning';
import type { DifficultyTuning, LevelDef, MoveResult, ToolId } from './core/types';
import { G, HAS_DOM, initPlatform, VIBE } from './platform/index';
import { SalonBoardView } from './present/boardView';
import {
  getLocale,
  getMessages,
  initLocale,
  isEn,
  localizedFacility,
  localizedTable,
  localizedTrackTitle,
  localizedVista,
  onLocaleChange,
  setLocale,
  syncDocumentLocale,
  type Locale,
} from './i18n/index';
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
import { clearRichTextOpticalCache } from './present/ui/richText';
import { clearOpticalMiddleCache } from './present/ui/spriteKit';
import { DifficultyTuningPanel } from './present/ui/tuningPanel';

const SAVE_KEY = __DEV__ && IS_DEV_BUILD ? 'brim_breeze_dev' : 'brim_breeze_v1';

interface SaveData {
  shop: ShopSave;
  rounds: JournalBook;
  retry?: Retry;
  stamina: Stamina;
  career: Career;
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
  unreadUnlock: number;
  tutorialDone: boolean;
  tuning?: DifficultyTuning;
}

function defaultSkuCounts(): Record<SkuId, number> {
  return Object.fromEntries(SKU_LIST.map(s => [s.id, 0])) as Record<SkuId, number>;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function loadSave(plat: ReturnType<typeof initPlatform>, preview = false): SaveData {
  const defaults: SaveData = {
    shop: readShop(undefined, { completed: [], levelStars: {}, guestBook: readGuestBook(), skuServedCounts: defaultSkuCounts() }, LEVELS, false),
    rounds: {},
    stamina: stamina(null),
    career: readCareer(),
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
    unreadUnlock: 0,
    tutorialDone: false,
  };
  // Preview shops must neither resume an old board nor inherit a skipped tutorial.
  if (preview) return defaults;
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
    const bestScores: Record<number, number> = {};
    for (const id of completed) {
      const score = p.bestScores?.[id];
      if (Number.isSafeInteger(score) && score > 0) bestScores[id] = score;
    }
    const guestBook = readGuestBook(p.guestBook);
    const today = todayKey();
    const retry = retryOnLaunch(p.retry, readJournals(p.rounds, today), p.levelIdx,
      highestUnlockedLevel(new Set(completed)), today);
    const lost = retry && retry.id <= TOTAL_LEVELS && !completed.includes(retry.id);
    return {
      shop: readShop(p.shop, { completed, levelStars, guestBook, skuServedCounts }, LEVELS, true),
      rounds: {},
      retry,
      stamina: stamina(p.stamina),
      career: readCareer(p.career),
      levelIdx: Number.isInteger(p.levelIdx) ? Math.max(0, Math.min(LEVELS.length - 1, p.levelIdx)) : 0,
      completed,
      levelStars,
      totalScore: Math.max(0, (Number(p.totalScore) || 0) - (legacy ? 12480 : 0)),
      bestScores,
      streak: lost ? 0 : Math.max(0, (Number(p.streak) || 0) - (legacy ? 3 : 0)),
      guestBook,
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
      trackIdx: Number.isInteger(p.trackIdx) ? p.trackIdx : 0,
      unreadUnlock: completed.includes(p.unreadUnlock) && collectionReward(p.unreadUnlock) ? p.unreadUnlock : 0,
      tutorialDone: Boolean(p.tutorialDone),
      ...(__DEV__ && IS_DEV_BUILD && p.tuning && { tuning: { ...DEFAULT_TUNING, ...p.tuning } }),
    };
  } catch {
    return defaults;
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
  initLocale(plat.readStore, plat.writeStore);
  syncDocumentLocale(getLocale(), getMessages().brand.title, getMessages().brand.loaderAria);
  const qs = __DEV__ && IS_DEV_BUILD && HAS_DOM && typeof location !== 'undefined'
    ? new URLSearchParams(location.search) : null;
  const previewShop = qs?.get('shop') ?? '';
  const save = loadSave(plat, !!previewShop);
  VIBE.on = save.hapticsOn;

  const completedIds = new Set<number>(save.completed);
  save.trackIdx = selectedTrack(completedIds, save.trackIdx);
  save.tableTheme = usableTheme(completedIds, TABLE_LEVELS, save.tableTheme);
  save.vistaTheme = usableTheme(completedIds, VISTA_LEVELS, save.vistaTheme);
  const unlockedLabel = (level: number) => {
    const item = collectionReward(level);
    if (!item) return null;
    const uk = getMessages().unlockKinds;
    if (item.tab === 'table') return uk.table(localizedTable(item.id));
    if (item.tab === 'vista') return uk.vista(localizedVista(item.id).label);
    return uk.music(localizedTrackTitle(item.id));
  };
  let justUnlockedLevel = 0;
  let justUnlocked: string | null = null;
  let unreadLabel = unlockedLabel(save.unreadUnlock);
  const levelStars: Record<number, number> = { ...save.levelStars };
  let curTuning = save.tuning;
  const playableLevel = (level: LevelDef) => __DEV__ && IS_DEV_BUILD && curTuning
    ? applyDifficultyTuning(level, curTuning) : level;

  const computeTotalStars = (): number => {
    let sum = 0;
    for (let id = 1; id <= TOTAL_LEVELS; id++) sum += levelStars[id] ?? 0;
    return sum;
  };

  // Direct scene links are for development and automated captures only.
  let startLevelIdx = save.levelIdx;
  let customBaseLevel: LevelDef | null = null;
  let initialScreen: UiScreenId = 'splash';
  let inspectRetina = false;
  let bookTab: BookTab = 'specials';
  let bookGuest: GuestAnimalId = save.guestBook.display ?? 'red_panda';
  let guestArt: GuestArt | undefined;
  let stampedVisit = false;
  const shop = new SeasideBusiness(save, completedIds);
  const panel = shop.panel;
  let replayOpening = false;
  let holdOpening = false;

  if (__DEV__ && qs) {
    if (previewShop === 'intro') {
      initialScreen = 'lobby';
      panel.page = 'intro';
      shop.refresh();
    } else if (previewShop) {
      initialScreen = 'lobby';
      const stage = Number(previewShop) || ({ ready: 1, build: 1, guest: 2, menu: 3 }[previewShop] ?? 1);
      const wins = [0, 1, 24, 45, 67, 97][stage] ?? 1;
      save.shop.opened = true;
      save.tutorialDone = true;
      save.skuServedCounts.berry_cake = 2;
      completedIds.clear();
      save.shop.built = panel.built = {};
      for (let id = 1; id <= wins; id++) { completedIds.add(id); levelStars[id] = 3; }
      for (const f of FACILITIES) if (f.level <= wins) panel.built[f.id] = 0;
      save.shop.shells = stage === 1 ? 30 : 1280;
      if (previewShop === 'ready') {
        delete panel.built.umbrella;
        save.shop.shells = 130;
      }
      save.shop.gifts = panel.gifts = stage >= 3 ? ['red_panda'] : [];
      if (stage >= 2) {
        Object.assign(save.guestBook.stamps, { red_panda: 5, cat: 3 });
        panel.dishes.splice(0, 3, 'berry_cake', 'blue_mojito', 'caramel_pudding');
        for (const id of panel.dishes) if (id) save.skuServedCounts[id] = 68;
      }
      if (previewShop === 'build') { shop.browse('umbrella'); panel.style = 1; }
      if (previewShop === 'menu') shop.menu();
      if (previewShop === 'guest') { save.shop.pendingGift = 'red_panda'; shop.home(); }
      shop.refresh();
    }
    inspectRetina = qs.get('retina') === '1';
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
  let graphicsLost = false;
  if (HAS_DOM) {
    plat.canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      graphicsLost = true;
      audio.setForeground(false);
      showStartupError(getMessages().errors.webglLost);
    });
  }
  audio.setBgmVolume(save.bgmVolume);
  audio.setSfxVolume(save.sfxVolume);
  audio.setTrack(save.trackIdx);
  audio.muted = save.muted;

  const boardView = new SalonBoardView(renderer, shadowSize);
  boardView.setMusicPlaying(!audio.muted && save.bgmVolume > 0.01);

  const hud = new SalonHud();
  audio.onMusicStateChange = () => hud.markDirty();
  const loader = HAS_DOM ? document.getElementById('sea-loader') : null;
  hud.tide.externalMark = !!loader;
  hud.setSkuIcons(boardView.renderSkuIcons(renderer));

  // Preload & wake real rounded Latin & Chinese webfonts immediately for crisp Canvas2D & 3D texture rendering
  let fontReady = !HAS_DOM || typeof document === 'undefined' || !document.fonts;
  if (HAS_DOM && typeof document !== 'undefined' && document.fonts) {
    Promise.allSettled([
      document.fonts.load('500 16px BrimLatinRounded'),
      document.fonts.load('700 18px BrimLatinRounded'),
      document.fonts.load('800 22px BrimLatinRounded'),
      document.fonts.load('900 28px BrimLatinRounded'),
      document.fonts.load('500 16px BrimBreezeRounded'),
      document.fonts.load('700 18px BrimBreezeRounded'),
      document.fonts.load('800 22px BrimBreezeRounded'),
      document.fonts.load('900 28px BrimBreezeRounded'),
      document.fonts.ready,
    ]).then(() => {
      fontReady = true;
      clearOpticalMiddleCache();
      clearRichTextOpticalCache();
      boardView.refreshLocale();
      hud.markDirty();
    });
  }

  const initW = plat.width();
  const initH = plat.height();
  const renderDpr = (value: number) => inspectRetina ? 3 : Math.min(isMobile ? 1.75 : 2, Math.max(1, value));
  const initDpr = renderDpr(plat.dpr());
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
  const initialLevel = playableLevel(curBaseLevel);
  // The board behind the splash or lobby is only a preview.
  let round = new RoundSession(initialLevel, '', initialScreen === 'gameplay' ? save : undefined);
  let life = new RoundLife();
  let { engine, ledger, rewards } = round;
  let initialBoxes = countLayoutBoxes(engine.getLevel());

  let screen: UiScreenId = initialScreen;
  let prevSettlementShown = false;
  let returnScreen: 'lobby' | 'gameplay' = initialScreen === 'gameplay' ? 'gameplay' : 'lobby';
  let splashProgress = initialScreen === 'splash' ? 0 : 1;

  let activeTool: ToolId | null = null;
  let activeSlider: 'bgm' | 'sfx' | null = null;
  let activeSliderGeom: { left: number; width: number } | null = null;
  let hoveredToolCell: { row: number; col: number } | null = null;

  let levelPage = Math.floor(curLevelIdx / 20);
  let bookSelectedSku: SkuId = NEW_MENU[0].id;
  let jukeboxTab: JukeboxTab = 'weather';

  let clock = 0;
  let idleClock = 0;
  let cachedIdleMove: { trayIndex: number; row: number; col: number } | null = null;
  const victoryLead = 1.42;
  let winAnimT = 0;
  let winStarChimesPlayed = 0;
  let lastEarnedStars = 3;
  let lastLevelScore = 2680;
  let careerOpen = false;
  let restartUntil = 0;
  let replayUntil = 0;
  let blockedHint = false;
  let warnedStorage = false;
  let day = todayKey();
  let scoreAdded = 0;
  let dailyBonus = 0;
  let ad: AdSession | null = null;
  let foreground = true;
  plat.onForegroundChange(active => {
    foreground = active;
    audio.setForeground(active && !graphicsLost);
    hud.markDirty();
  });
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
    onIntroComplete: () => {
      if (screen === 'gameplay') hud.narrator.showOpeningAdvice(engine.getLevel(), engine.getState(), save.tutorialDone);
      hud.markDirty();
    },
  };
  hud.narrator.onPopSound = (mood) => {
    audio.playNarratorPop(mood);
  };
  hud.narrator.onSpeakChirp = (mood, charIdx) => {
    audio.playDialogueChirp(mood, charIdx);
  };

  const syncSave = () => {
    if (previewShop) return;
    save.levelIdx = curLevelIdx;
    save.completed = Array.from(completedIds).sort((a, b) => a - b);
    save.levelStars = { ...levelStars };
    save.muted = audio.muted;
    save.bgmVolume = audio.bgmVolume;
    save.sfxVolume = audio.sfxVolume;
    save.trackIdx = audio.trackIdx;
    if (__DEV__ && IS_DEV_BUILD && curTuning) save.tuning = { ...curTuning };
    if (plat.writeStore(SAVE_KEY, JSON.stringify(save))) warnedStorage = false;
    else if (!warnedStorage) {
      showToast(getMessages().toasts.saveFailed);
      warnedStorage = true;
    }
  };

  const checkpoint = () => {
    save.retry = engine.getState().status === 'won' ? undefined : { id: engine.getLevel().id, date: round.date };
    round.saveInto(save.rounds, todayKey());
    syncSave();
  };
  const abandonOrder = () => {
    const id = save.retry?.id;
    if (id && id <= TOTAL_LEVELS && !completedIds.has(id)) save.streak = 0;
    save.rounds = {};
  };
  const syncBackdropStage = () => {
    restartUntil = 0;
    replayUntil = 0;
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

  const followLevel = (instant = false) => {
    save.autoWeather = true;
    boardView.setTimeCycleSpeed(1);
    const id = engine.getLevel().id;
    applyWeatherMood(isDailyRun ? 'sakura_sunset' : defaultWeatherForLevel(id), instant);
    const vista = isDailyRun ? 'sakura_lighthouse' : defaultVistaForLevel(id);
    boardView.setVistaTheme(usableTheme(completedIds, VISTA_LEVELS, vista, id));
    boardView.setTableTheme(usableTheme(completedIds, TABLE_LEVELS, defaultTableForLevel(id), id));
  };

  const tuningPanel = __DEV__ && IS_DEV_BUILD
    ? new DifficultyTuningPanel({
        getTuning: () => curTuning ?? DEFAULT_TUNING,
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

  const openLevel = (idx: number, customLevel?: LevelDef, options: {
    daily?: boolean; skipIntro?: boolean; tutorialReplay?: boolean;
  } = {}) => {
    const { daily: dailyMode = false, tutorialReplay } = options;
    panel.income = 0;
    panel.incomeNote = '';
    panel.page = 'lobby';
    const skipIntro = options.skipIntro ?? false;
    curLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    curBaseLevel = customLevel ?? LEVELS[curLevelIdx];
    isDailyRun = dailyMode;
    stampedVisit = false;
    justUnlockedLevel = 0;
    justUnlocked = null;
    const base = playableLevel(curBaseLevel);
    const date = dailyMode ? todayKey() : '';
    const supplies = tutorialReplay ? { pendingToolSets: save.rounds[1]?.bonus ?? 0 } : save;
    abandonOrder();
    round = new RoundSession(base, date, supplies);
    life = new RoundLife();
    ({ engine, ledger, rewards } = round);
    const effective = engine.getLevel();
    blockedHint = false;
    initialBoxes = countLayoutBoxes(effective);
    activeTool = null;
    hoveredToolCell = null;
    ad = null;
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

    if (save.autoWeather) followLevel();
    else {
      applyWeatherMood(save.weather, false);
      boardView.setVistaTheme(save.vistaTheme);
      boardView.setTableTheme(save.tableTheme);
    }
    boardView.setLevelGuest(effective.id, !skipIntro, effective.id === 1 ? 'cat' : effective.visit?.guest);
    boardView.syncSnapshot(engine.getState(), !skipIntro);

    screen = engine.getState().status === 'lost' ? 'rescue' : 'gameplay';
    returnScreen = 'gameplay';
    levelPage = Math.floor(curLevelIdx / 20);

    if (skipIntro) {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
    } else {
      hud.startIntro(effective, initialBoxes);
    }

    syncBackdropStage();
    tuningPanel?.sync();
    checkpoint();
  };

  onLocaleChange((loc) => {
    const msg = getMessages(loc);
    syncDocumentLocale(loc, msg.brand.title, msg.brand.loaderAria);
    clearOpticalMiddleCache();
    clearRichTextOpticalCache();
    boardView.refreshLocale();
    shop.refresh();
    justUnlocked = unlockedLabel(justUnlockedLevel);
    unreadLabel = unlockedLabel(save.unreadUnlock);
    if (screen === 'gameplay' && engine.getLevel().id === 1 && !save.tutorialDone) {
      if (hud.narrator.getCurrentId()?.startsWith('ftue_')) {
        hud.narrator.syncTutorial(engine.getState());
      }
    }
    tuningPanel?.sync();
    hud.markDirty();
  });

  if (initialScreen === 'gameplay') checkpoint();
  else if (save.retry) syncSave();

  // Initialize board snapshot, weather, vista & tabletop cleanly behind splash/lobby
  boardView.setKeepsake(save.guestBook.display);
  boardView.setLevelGuest(engine.getLevel().id, false, engine.getLevel().id === 1 ? 'cat' : engine.getLevel().visit?.guest);
  boardView.syncSnapshot(engine.getState(), false);
  if (save.autoWeather) followLevel(true);
  else {
    boardView.setVistaTheme(save.vistaTheme);
    boardView.setTableTheme(save.tableTheme);
    boardView.setTimeCycleSpeed(0);
    applyWeatherMood(save.weather, true);
  }
  if (__DEV__ && previewShop === '5') {
    boardView.setTimeCycleSpeed(0);
    applyWeatherMood('starry_breeze', true);
  }
  syncBackdropStage();

  let curW = initW;
  let curH = initH;
  let curDpr = renderDpr(plat.dpr());
  const applySize = (w: number, h: number, dpr: number) => {
    curW = Math.max(2, Math.round(w));
    curH = Math.max(2, Math.round(h));
    const clampedDpr = renderDpr(dpr);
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
    hud.startIntro(lv0, initialBoxes);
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
    restartUntil = 0;
    const mult = isDailyRun ? 2 : 1;
    const pts = round.lastPackPoints;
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
        const vfxMsg = getMessages().vfx;
        const caption = res.status === 'won' ? vfxMsg.levelClearSub : vfxMsg.perfectClearSub;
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
        hud.spawnVfx('cooler_open', bp[0], bp[1] - 12, getMessages().vfx.coolerOpenScore(80 * mult), coolerPt, {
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
        hud.narrator.syncTutorial(snap);
      } else if (res.comboLevel >= 3 && clock - lastComboBarkClock >= 14 && !hud.narrator.isActive()) {
        lastComboBarkClock = clock;
        hud.narrator.show({
          id: `combo3_${Math.floor(clock)}`,
          mood: 'cheer',
          theme: 'gold',
          text: getMessages().narrator.comboCheer,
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
      save.stamina = life.settle(save.stamina, true);
      const lv = engine.getLevel();
      const earned = computeLevelStars(lv, snap.moves);
      lastEarnedStars = earned;
      const moveBonus = Math.max(120, 680 - snap.moves * 15) * mult;
      const starBonus = earned * 400 * mult;
      lastLevelScore = Math.max(800, ledger.points + moveBonus + starBonus);
      shop.settle(lv, levelStars[lv.id] ?? 0, earned, round.date, boardView.getGuestInfo().id);
      if (lv.visit) {
        const updated = completeVisit(save.guestBook, lv.visit);
        stampedVisit = updated !== save.guestBook;
        if (stampedVisit && lv.visit.number === STAMPS_PER_GIFT) {
          // The player may leave the handover and keep their previous display.
          updated.display = save.guestBook.display;
          save.shop.pendingGift = lv.visit.guest;
        }
        save.guestBook = updated;
        boardView.setKeepsake(updated.display);
      } else if (lv.tasting) {
        if (!save.career.tasted.includes(lv.tasting)) save.career.tasted.push(lv.tasting);
      } else {
        const firstClear = lv.id <= TOTAL_LEVELS && !completedIds.has(lv.id);
        scoreAdded = bankScore(save, lv.id, lastLevelScore, isDailyRun, round.date);
        if (firstClear) {
          save.streak++;
          justUnlockedLevel = lv.id;
          justUnlocked = unlockedLabel(lv.id);
          if (justUnlocked) {
            save.unreadUnlock = lv.id;
            unreadLabel = justUnlocked;
          }
        }
        rewards.victoryOffer = firstClear && rewards.eligible;
        ledger.settleSales(save.skuServedCounts);
      }

      if (lv.id <= TOTAL_LEVELS) {
        completedIds.add(lv.id);
        levelStars[lv.id] = Math.max(levelStars[lv.id] ?? 0, earned);
      }
      if (lv.id === 1) save.tutorialDone = true;
      if (isDailyRun) {
        const today = round.date;
        const [year, month] = today.split('-').map(Number);
        const before = daysThisMonth(save.dailyCheckedDays, save.dailyLastDate, today).length;
        save.dailyCheckedDays = recordDailyStamp(save.dailyCheckedDays, save.dailyLastDate, today);
        dailyBonus = dailyToolSets(before, save.dailyCheckedDays.length, daysInMonth(new Date(year, month - 1, 1)));
        save.pendingToolSets += dailyBonus;
        save.dailyLastDate = today;
      }
      shop.refresh();

      pendingOutcome = {
        kind: 'won',
        stage: 'board_anim',
        elapsed: 0,
        stageElapsed: 0,
        celebrationFired: false,
        alreadyShowedClearBanner: showedPerfectClearBanner,
      };
    } else if (res.status === 'lost') {
      save.stamina = life.settle(save.stamina, false);
      if (curLv.id <= TOTAL_LEVELS && !completedIds.has(curLv.id)) {
        save.streak = 0;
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
    blockedHint = false;
    checkpoint();
    hud.markDirty();
  };

  const setSliderFromX = (which: 'bgm' | 'sfx', cssX: number, geom: { left: number; width: number }) => {
    const uiX = hud.toUiX(cssX);
    const val = Math.max(0, Math.min(1, (uiX - geom.left) / Math.max(1, geom.width)));
    if (which === 'bgm') {
      audio.setBgmVolume(val);
    } else {
      audio.setSfxVolume(val);
    }
    boardView.setMusicPlaying(!audio.muted && audio.bgmVolume > 0.01);
    audio.playSliderTick(val);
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

  const undoAction = (rescue = false, spent?: Stamina) => {
    const reviving = engine.getState().status === 'lost';
    if (!round.undo(rescue)) return false;
    if (reviving) {
      save.stamina = spent ?? stamina(save.stamina);
      life.enter(save.stamina);
    }
    blockedHint = false;
    checkpoint();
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
    if (engine.getLevel().id === 1 && !save.tutorialDone) hud.narrator.syncTutorial(engine.getState());
    else hud.narrator.clearImmediate();
    bannerToast = null;
    syncBackdropStage();
    audio.playUndo();
    return true;
  };

  const offerAd = (reward: AdSession['reward']) => {
    if (ad || pendingOutcome || screen === 'ad' || screen === 'splash') return;
    if (reward.kind !== 'stamina' && screen !== 'gameplay' && screen !== 'victory' && screen !== 'rescue') return;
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
        const tm = getMessages().toasts;
        showToast(result === 'cancelled' ? tm.adCancelled : tm.adUnavailable);
      }
      return;
    }
    const reward = session.reward;
    const tm = getMessages().toasts;
    switch (reward.kind) {
      case 'stamina':
        reward.run();
        return;
      case 'cell':
        if (!round.unlock(reward.row, reward.col)) return;
        blockedHint = false;
        checkpoint();
        boardView.playAdUnlock(reward.row, reward.col, engine.getState());
        showToast(tm.adCellUnlocked);
        break;
      case 'refill':
        if (!round.refill(reward.tool)) return;
        checkpoint();
        audio.playRewardChest();
        showToast(tm.adToolRefilled);
        break;
      case 'rescue':
        if (!rewards.canRescue || !undoAction(true)) return;
        showToast(tm.adRescued);
        break;
      case 'victory':
        if (!rewards.victoryOffer) return;
        rewards.victoryOffer = false;
        save.pendingToolSets++;
        syncSave();
        audio.playRewardChest();
        showToast(tm.adVictoryClaimed);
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

  const useManualAmbience = () => {
    // Pin all three choices. Changing only the music table must not reset the vista next round.
    save.weather = boardView.getWeather();
    save.vistaTheme = boardView.getVistaTheme();
    save.tableTheme = boardView.getTableTheme();
    save.autoWeather = false;
    boardView.setTimeCycleSpeed(0);
  };

  const openJukebox = (from: 'lobby' | 'gameplay') => {
    const item = collectionReward(save.unreadUnlock);
    if (item) {
      jukeboxTab = item.tab;
      unreadLabel = null;
      save.unreadUnlock = 0;
      syncSave();
    }
    screen = 'jukebox';
    returnScreen = from;
    audio.playModalOpen();
    if (from === 'lobby') syncBackdropStage();
    else hud.markDirty();
  };

  const checkUnlock = (level: number) => {
    if (isUnlocked(completedIds, level)) return true;
    audio.playUiTap();
    showToast(getMessages().toasts.unlockNeedLevel(level));
    hud.markDirty();
    return false;
  };

  const selectRecord = (idx: number, direction: -1 | 1) => {
    if (!Number.isInteger(idx) || !TRACKS[idx] || !checkUnlock(TRACKS[idx].level)) return;
    bannerToast = null;
    audio.setTrack(idx);
    audio.playVinylSwitch(direction);
    syncSave();
    hud.markDirty();
  };

  // Charge at the actual transition, never on a tap, an ad cancellation or a
  // failed undo. A completed spot only authorizes its original action.
  const beginOrder = (start: () => void, style: 'enter' | 'retry' = 'enter') => {
    if (ad || hud.tide.active || pendingOutcome) return;
    const enter = (paid?: Stamina) => travel(() => {
      // An earned ad pays for this attempt. Like a normal life it only
      // returns to the balance after a win, never on cancel or exit.
      save.stamina = paid ?? stamina(save.stamina);
      start();
      life.enter(save.stamina);
    }, style);
    const paid = spendStamina(save.stamina);
    if (paid) enter(paid);
    else offerAd({ kind: 'stamina', run: () => enter() });
  };

  const revive = (rescue: boolean) => {
    if (screen !== 'rescue' || pendingOutcome || !engine.canUndo() ||
        (rescue ? !rewards.canRescue || engine.getState().lossReason !== 'full' : rewards.undos === 0)) return;
    const paid = spendStamina(save.stamina);
    if (paid) {
      if (undoAction(rescue, paid) && rescue) showToast(getMessages().toasts.adRescued);
    } else if (rescue) offerAd({ kind: 'rescue' });
    else offerAd({ kind: 'stamina', revive: true, run: () => undoAction() });
  };

  const startDaily = () => {
    const seed = todayKey().split('-').reduce((n, part) => n * 100 + Number(part), 0);
    openLevel(curLevelIdx, buildRandomChallengeLevel(seed), { daily: true });
  };

  function enterBeach(replay = false) {
    holdOpening = false;
    screen = returnScreen = 'lobby';
    replayOpening = replay;
    shop.home();
    if (replay || !save.shop.opened) {
      panel.page = 'intro';
      panel.intro = 0;
      shop.refresh();
    }
    syncBackdropStage();
  }

  function finishOpening() {
    if (screen !== 'lobby' || panel.page !== 'intro' || hud.tide.active) return;
    if (replayOpening) {
      shop.home(false);
      hud.markDirty();
      return;
    }
    save.shop.opened = true;
    syncSave();
    // Skipping the film only skips the story. The level intro leads into the two guided moves.
    beginOrder(() => {
      shop.home();
      openLevel(0);
    });
  }

  const handleHudTap = (hit: { id: string; payload?: any }, tapX: number): boolean => {
    audio.unlock();

    if (__DEV__ && IS_DEV_BUILD && screen === 'pause' && hit.id === 'open_gm') {
      tuningPanel?.setOpen(true);
      return true;
    }
    switch (hit.id) {
      case 'intro_replay':
        audio.playUiTap();
        enterBeach(true);
        return true;
      case 'intro_skip':
        finishOpening();
        return true;
      case 'intro_next':
        holdOpening = false;
        panel.intro = nextOpeningShot(panel.intro);
        if (panel.intro >= OPENING.end) finishOpening();
        else audio.playUiTap();
        return true;
      case 'shop_build':
        if (screen === 'victory') return handleHudTap({ id: 'go_lobby', payload: 'build' }, tapX);
        if (panel.page === 'build') audio.playUiTab();
        else audio.playModalOpen();
        shop.browse(hit.payload);
        if (!hit.payload && !panel.goal) panel.catalog = true;
        break;
      case 'shop_rewards':
        panel.rewardsOpen = true;
        audio.playModalOpen();
        break;
      case 'shop_balance':
        audio.playUiTap();
        showToast(getMessages().toasts.earnShells);
        break;
      case 'shop_catalog':
        panel.catalog = true;
        audio.playUiTab();
        break;
      case 'shop_style':
        panel.style = hit.payload;
        shop.refresh();
        audio.playUiTab();
        break;
      case 'shop_buy': {
        if (panel.page !== 'build' || panel.catalog || panel.built[panel.selection] === panel.style) return true;
        const need = prerequisite(panel.selection, panel.built);
        if (need) {
          shop.browse(need.id);
          audio.playUiTab();
          break;
        }
        const error = shop.purchase();
        if (error) { showToast(error); audio.playInvalidDrop(); }
        else {
          audio.playRewardChest();
          plat.vibrate('medium');
          if (!panel.reveal) showToast(getMessages().toasts.styleSwapped(localizedFacility(panel.selection).styles[panel.style]));
          syncSave();
        }
        break;
      }
      case 'shop_menu':
        shop.menu(hit.payload, screen === 'book' ? 'book' : panel.catalog ? 'catalog' : panel.page === 'build' ? 'build' : undefined);
        screen = returnScreen = 'lobby';
        syncBackdropStage();
        audio.playModalOpen();
        break;
      case 'shop_slot': {
        const error = shop.chooseSlot(hit.payload);
        if (error) showToast(error);
        audio.playUiTab();
        break;
      }
      case 'shop_pick':
        if (!slotOpen(panel.slot, panel.built, completedIds.size)) return true;
        panel.picking = true;
        audio.playUiTab();
        break;
      case 'shop_dish':
        panel.dish = hit.payload;
        shop.refresh();
        audio.playUiTab();
        break;
      case 'shop_equip': {
        const error = shop.equip();
        if (error) { showToast(error); audio.playInvalidDrop(); }
        else { audio.playRewardChest(); showToast(getMessages().toasts.menuUpdated); syncSave(); }
        break;
      }
      case 'shop_guests':
        shop.home();
        if (panel.page === 'guest') { audio.playModalOpen(); break; }
        bookGuest = hit.payload ?? REGULARS.find(id => save.guestBook.stamps[id] < 5) ?? bookGuest;
        bookTab = 'guests';
        return handleHudTap({ id: 'open_book' }, tapX);
      case 'shop_gift': {
        const message = shop.placeGift();
        if (message) {
          boardView.setKeepsake(save.guestBook.display);
          audio.playRewardChest();
          showToast(message);
          syncSave();
        }
        break;
      }
      case 'shop_panel':
        return true;
      case 'dismiss_build':
        if (panel.page !== 'build') return true;
        shop.home(false);
        audio.playModalClose();
        break;
      case 'dismiss_rewards':
      case 'shop_back':
        if (panel.rewardsOpen) panel.rewardsOpen = false;
        else if (panel.page === 'guest') {
          // Only the explicit gift action places it. Return keeps the letter unread.
          shop.home(false);
        } else if (panel.catalog) panel.catalog = false;
        else if (panel.picking) {
          panel.picking = false;
          panel.dish = panel.dishes[panel.slot] ?? panel.dish;
          shop.refresh();
        } else if (panel.page === 'menu' && panel.menuOrigin === 'book') {
          shop.home(false);
          screen = 'book';
          syncBackdropStage();
        } else if (panel.page === 'menu' && (panel.menuOrigin === 'build' || panel.menuOrigin === 'catalog')) {
          const catalog = panel.menuOrigin === 'catalog';
          const style = panel.style;
          shop.browse(panel.selection);
          panel.catalog = catalog;
          panel.style = style;
          shop.refresh();
        } else shop.home(false);
        audio.playModalClose();
        break;
      case 'ad_victory':
        if (screen === 'victory' && rewards.victoryOffer) offerAd({ kind: 'victory' });
        return true;
      case 'ad_rescue':
        revive(true);
        return true;
      case 'splash_continue':
        if (fontReady && hud.isReady()) {
          audio.playUiTap();
          enterBeach();
        }
        return true;

      case 'start_play': {
        audio.playUiTap();
        const retry = save.retry;
        if (retry) {
          const { id } = retry;
          if (id === 999) beginOrder(startDaily);
          else if (id > 1100) beginOrder(() => openLevel(curLevelIdx, buildVisitLevel(retryVisit(id))));
          else if (id > 1000) beginOrder(() => openLevel(curLevelIdx, buildTastingLevel(NEW_MENU[id - 1001].id)));
          else beginOrder(() => openLevel(id - 1));
          return true;
        }
        const target = campaignTarget(completedIds, levelStars);
        if (target.mode === 'finished') return handleHudTap({ id: 'open_daily' }, tapX);
        beginOrder(() => openLevel(target.id - 1));
        return true;
      }

      case 'career_toggle':
        careerOpen = !careerOpen;
        audio.playUiTab();
        hud.markDirty();
        return true;

      case 'career_track': {
        const goal = milestones(save).find(m => m.id === hit.payload);
        if (!goal) return true;
        if (claimMilestone(save, goal.id)) {
          audio.playRewardChest();
          plat.vibrate('medium');
          showToast(getMessages().toasts.careerClaimed);
          syncSave();
        } else if (goal.finished) {
          showToast(getMessages().toasts.careerFinished);
        } else if (goal.id === 'guests' || goal.id === 'tasting') {
          bookTab = goal.id === 'guests' ? 'guests' : 'specials';
          bookGuest = REGULARS.find(id => save.guestBook.stamps[id] < 5) ?? bookGuest;
          bookSelectedSku = NEW_MENU.find(s => !save.career.tasted.includes(s.id))?.id ?? NEW_MENU[0].id;
          return handleHudTap({ id: 'open_book' }, tapX);
        } else return handleHudTap({ id: 'open_levels' }, tapX);
        hud.markDirty();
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
        if (hit.payload === 'skus') {
          bookTab = 'skus';
          if (!CLASSIC_MENU.some(s => s.id === bookSelectedSku)) bookSelectedSku = CLASSIC_MENU[0].id;
        }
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
        careerOpen = milestones(save).some(m => m.ready);
        screen = 'leaderboard';
        levelPage = Math.floor((highestUnlockedLevel(completedIds) - 1) / 20);
        returnScreen = 'lobby';
        syncBackdropStage();
        return true;

      case 'open_jukebox':
        openJukebox('lobby');
        return true;

      case 'open_pause':
        audio.playModalOpen();
        returnScreen = screen === 'gameplay' ? 'gameplay' : 'lobby';
        screen = 'pause';
        activeTool = hoveredToolCell = null;
        boardView.selectHandTray(-1);
        boardView.setToolMode('none');
        syncBackdropStage();
        return true;

      case 'claim_supply': {
        const tk = todayKey();
        const tm = getMessages().toasts;
        if (save.supplyLastDate === tk) {
          audio.playUiTap();
          showToast(save.pendingToolSets ? tm.supplyPending(save.pendingToolSets) : tm.supplyDone);
        } else {
          save.supplyLastDate = tk;
          save.pendingToolSets += 1;
          audio.playRewardChest();
          plat.vibrate('medium');
          showToast(tm.supplyClaimed);
          syncSave();
        }
        return true;
      }

      case 'claim_star_chest': {
        const chest = starChest(computeTotalStars(), save.starChestTier);
        const tm = getMessages().toasts;
        if (chest.finished) {
          audio.playUiTap();
          showToast(tm.chestAllClaimed);
        } else if (chest.ready) {
          save.starChestTier += 1;
          save.pendingToolSets += 1;
          audio.playRewardChest();
          plat.vibrate('medium');
          showToast(chest.last ? tm.chestClaimedLast : tm.chestClaimed);
          syncSave();
        } else {
          audio.playInvalidDrop();
          showToast(tm.chestNeedStars(chest.remaining));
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
        const newGift = screen === 'victory' && stampedVisit && curBaseLevel.visit?.number === STAMPS_PER_GIFT
          && save.shop.pendingGift === curBaseLevel.visit?.guest;
        const leave = () => {
          if (returnScreen === 'gameplay' && save.retry) {
            abandonOrder();
            syncSave();
          }
          pendingOutcome = null;
          hud.vfx.clear();
          hud.intro.skipToDone();
          hud.narrator.clearImmediate();
          postfx.setBackdropFocus(0);
          hud.motion.flushPendingHolds();
          screen = returnScreen = 'lobby';
          shop.home(newGift);
          if (hit.payload === 'build') {
            shop.browse();
            if (!panel.goal) panel.catalog = true;
          }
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
          showToast(getMessages().toasts.prevLevelFirst);
          return true;
        }
        beginOrder(() => openLevel(lvId - 1));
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
        beginOrder(() => openLevel(curLevelIdx, buildVisitLevel(visit)));
        return true;
      }

      case 'display_gift':
        if (bookTab !== 'guests' || hit.payload !== bookGuest || save.guestBook.stamps[bookGuest] !== STAMPS_PER_GIFT) return false;
        if (!panel.gifts.includes(bookGuest)) {
          save.shop.pendingGift = bookGuest;
          shop.home();
          screen = returnScreen = 'lobby';
          syncBackdropStage();
          audio.playModalOpen();
          break;
        }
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
        beginOrder(() => openLevel(curLevelIdx, buildTastingLevel(dish.id)));
        return true;
      }

      case 'book_select_sku':
        bookSelectedSku = hit.payload as SkuId;
        audio.playUiTap();
        hud.markDirty();
        return true;

      case 'start_daily': {
        audio.playUiTap();
        beginOrder(startDaily);
        return true;
      }

      case 'jukebox_tab': {
        const nextTab = hit.payload;
        if (nextTab === 'weather' || nextTab === 'vista' || nextTab === 'table' || nextTab === 'music') {
          bannerToast = null;
          jukeboxTab = nextTab;
          audio.playUiTab();
          hud.markDirty();
        }
        return true;
      }

      case 'set_weather': {
        const wid = hit.payload as WeatherId;
        bannerToast = null;
        useManualAmbience();
        applyWeatherMood(wid, false);
        audio.playThemeSwitch('weather', wid);
        syncSave();
        return true;
      }

      case 'set_vista': {
        const vid = hit.payload as VistaThemeId;
        if (VISTA_THEME_ORDER.includes(vid) && checkUnlock(VISTA_LEVELS[vid])) {
          bannerToast = null;
          useManualAmbience();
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
        if (TABLE_THEME_ORDER.includes(tid) && checkUnlock(TABLE_LEVELS[tid])) {
          bannerToast = null;
          useManualAmbience();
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
          useManualAmbience();
          applyWeatherMood(DAY_CYCLE_ORDER[0]);
        } else {
          const curIdx = DAY_CYCLE_ORDER.indexOf(save.weather);
          if (curIdx >= DAY_CYCLE_ORDER.length - 1) {
            followLevel();
          } else {
            applyWeatherMood(DAY_CYCLE_ORDER[curIdx + 1], false);
          }
        }
        audio.playThemeSwitch('weather', boardView.getWeather());
        syncSave();
        return true;
      }

      case 'toggle_auto_weather':
        if (save.autoWeather) useManualAmbience();
        else followLevel();
        audio.playToggle(save.autoWeather);
        syncSave();
        hud.markDirty();
        return true;

      case 'set_track':
        selectRecord(hit.payload, hit.payload < audio.trackIdx ? -1 : 1);
        return true;

      case 'track_prev':
      case 'track_next': {
        const direction = hit.id === 'track_next' ? 1 : -1;
        const next = stepTrack(completedIds, audio.trackIdx, direction);
        if (next === audio.trackIdx) {
          jukeboxTab = 'music';
          checkUnlock(TRACKS[1].level);
        } else selectRecord(next, direction);
        return true;
      }

      case 'toggle_mute':
        if (audio.bgmVolume <= .01) {
          audio.muted = false;
          audio.setBgmVolume(.65);
          audio.playToggle(true);
        } else if (!audio.muted) {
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

      case 'set_locale': {
        const nextLoc: Locale = hit.payload === 'en' ? 'en' : 'zh';
        if (nextLoc !== getLocale()) {
          setLocale(nextLoc, { persist: true });
          audio.playToggle(true);
          if (VIBE.on) plat.vibrate('light');
          showToast(getMessages().toasts.languageSwitched);
        } else {
          audio.playUiTap();
        }
        hud.markDirty();
        return true;
      }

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
        if ((screen === 'pause' || screen === 'gameplay') && (engine.canUndo() || save.rounds[curBaseLevel.id]) &&
            clock >= restartUntil) {
          restartUntil = clock + 3;
          showToast(getMessages().toasts.restartConfirm);
          return true;
        }
        beginOrder(() => {
          if (isDailyRun) startDaily();
          else openLevel(curLevelIdx, curBaseLevel.id > TOTAL_LEVELS ? curBaseLevel : undefined);
        }, 'retry');
        return true;

      case 'next_level':
        audio.playUiTap();
        if (curBaseLevel.tasting || curBaseLevel.visit) {
          const { tasting, visit } = curBaseLevel;
          if (visit && stampedVisit && visit.number === STAMPS_PER_GIFT && save.shop.pendingGift === visit.guest) {
            return handleHudTap({ id: 'go_lobby' }, tapX);
          }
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
          beginOrder(() => openLevel(curLevelIdx + 1));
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
        if (returnScreen === 'gameplay' && clock >= replayUntil) {
          replayUntil = clock + 3;
          showToast(isEn() ? 'Tap again to quit and restart the tutorial' : '再点一次放弃本局，重开第1关');
          return true;
        }
        beginOrder(() => {
          save.tutorialDone = false;
          openLevel(0, undefined, { tutorialReplay: true });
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
        if (screen === 'rescue') {
          revive(false);
          return true;
        }
        if (pendingOutcome || screen !== 'gameplay') return true;
        if (!undoAction()) {
          audio.playInvalidDrop();
          const tm = getMessages().toasts;
          showToast(rewards.undos === 0 ? tm.undoExhausted : tm.undoNeedMove);
        }
        return true;
      }
      case 'tool_smash':
      case 'tool_reroll':
      case 'tool_clearCol': {
        if (screen !== 'gameplay' || pendingOutcome || boardView.isAnimating()) return true;
        const tool = hit.id.slice(5) as ToolId;
        const tm = getMessages().toasts;
        if (activeTool === tool) {
          activeTool = hoveredToolCell = null;
          boardView.setToolMode('none');
          audio.playToolSelect(tool, false);
        } else if (engine.getLevel().strictScript) {
          showToast(tm.strictNoTools);
        } else if (engine.getState().tools[tool] <= 0) {
          if (rewards.canRefill(tool)) offerAd({ kind: 'refill', tool });
          else showToast(tm.toolExhausted);
        } else if (tool === 'reroll') {
          const res = round.move(['reroll']);
          if (res) {
            activeTool = hoveredToolCell = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
            plat.vibrate('light');
            showToast(tm.rerolled);
          } else showToast(tm.rerollNoSpace);
        } else {
          const target = findDefaultToolTarget();
          if (!target) {
            audio.playInvalidDrop();
            showToast(tm.noClearTargets);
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
      default: return false;
    }
    hud.markDirty();
    return true;
  };

  // Pointer input state (with Sushi Drop / Block Blast ergonomic mobile touch offset!)
  let downX = 0;
  let downY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let pointerIsDown = false;
  let draggingHand = false;
  let downHandIndex = -1;
  let selectedAtPickup = -1;
  let boardPress: { row: number; col: number; tool: ToolId | null; tray: number } | null = null;
  let pressed: { id: string; payload?: unknown; screen: UiScreenId } | null = null;
  let scenePress: string | null = null;
  const lobbyState = () => {
    if (panel.page === 'build') return panel.catalog ? 'catalog' : 'build/' + panel.selection + '/' + panel.style;
    if (panel.page === 'menu') return (panel.picking ? 'pick/' : 'menu/') + panel.slot + '/' + panel.dish;
    return panel.rewardsOpen ? 'rewards' : panel.page;
  };
  function controlPage() {
    if (screen === 'lobby') return 'lobby/' + lobbyState();
    if (screen === 'book') return 'book/' + bookTab + '/' + bookGuest + '/' + bookSelectedSku;
    if (screen === 'levels') return 'levels/' + levelPage;
    return screen;
  }
  let renderedPage = '';
  const controlsReady = () => renderedPage === controlPage();
  let lastConfirmation: { x: number; y: number; until: number } | undefined;
  let movedFar = false;
  let downIsTouch = false;
  let dragElapsed = 0;

  /**
   * Sushi Drop / Block Blast mobile drag mapping:
   * - Touch: instantly springs the tray 66–82px ABOVE the thumb over ~95ms so the thumb NEVER covers
   *   the held tray or target board cell, with 1.14x vertical / 1.05x horizontal reach gain for effortless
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

  const releaseBoardTap = (x: number, y: number) => {
    const held = boardPress;
    boardPress = null;
    if (!held || screen !== 'gameplay' || pendingOutcome || hud.tide.active || activeTool !== held.tool) return;
    const snap = engine.getState();
    const cell = boardView.hitTestBoardCell(x, y, held.tray >= 0, snap);
    if (!cell || cell.col !== held.col || (held.tool !== 'clearCol' && cell.row !== held.row)) return;
    const { row, col } = cell;
    if (held.tool === 'smash' || held.tool === 'clearCol') {
      const result = round.move(held.tool === 'smash' ? ['smash', row, col] : ['clearCol', col]);
      if (!result) {
        audio.playInvalidDrop();
        const tm = getMessages().toasts;
        showToast(held.tool === 'clearCol' ? tm.colEmpty
          : snap.grid[row][col].kind === 'adlock' ? tm.adLockOnlyAd : tm.pickValidTarget);
        return;
      }
      activeTool = hoveredToolCell = null;
      boardView.setToolMode('none');
      handleMoveResult(result);
    } else if (held.tray >= 0 && boardView.getSelectedHandIndex() === held.tray) {
      boardView.selectHandTray(-1);
      handleMoveResult(round.move(['place', held.tray, row, col]));
    } else if (snap.grid[row][col].kind === 'adlock') offerAd({ kind: 'cell', row, col });
  };

  plat.onPointer((type, pt) => {
    const x = pt.x;
    const y = pt.y;
    const isTouch = pt.pointerType === 'touch' || (pt.pointerType !== 'mouse' && isMobile);

    if (graphicsLost) return;
    if (tuningPanel?.isOpen() && (type === 'down' || type === 'move')) return;
    if (type === 'cancel') {
      pressed = boardPress = null;
      scenePress = null;
      if (draggingHand) boardView.cancelDrag();
      if (activeSlider) syncSave();
      activeSlider = activeSliderGeom = null;
      pointerIsDown = draggingHand = false;
      downHandIndex = -1;
      hud.motion.releaseButton(false);
      hud.markDirty();
      return;
    }
    // Only commit buttons on release inside the original control. Ignore stale hit
    // regions between a scene change and its first draw (e.g. impatient double taps).
    if ((scenePress || pressed?.id === 'dismiss_build') && type === 'move' && Math.hypot(x-downX, y-downY) > 14) movedFar = true;
    if (type === 'up' && scenePress) {
      const target = scenePress;
      scenePress = null;
      pointerIsDown = false;
      if (screen !== 'lobby' || lobbyState() !== 'lobby' || movedFar || hud.tide.active ||
          Math.hypot(x-downX, y-downY) > 14 || hud.hitTest(x,y)) return;
      if (target === 'crab') {
        boardView.pokeBeachCrab();
        audio.playCrabTap();
        plat.vibrate('light');
      } else {
        const guest = REGULARS.find(id => id === target);
        if (guest) {
          handleHudTap({ id: 'shop_guests', payload: guest }, x);
          if (!panel.hasGift) showToast(shop.greeting(guest));
        } else if (target === 'vinyl' && panel.built.vinyl != null) openJukebox('lobby');
        else if (target === 'case' || target === 'sign') handleHudTap({ id: 'shop_menu' }, x);
        else handleHudTap({ id: 'shop_build', payload: target }, x);
      }
      return;
    }
    if (type === 'up' && boardPress) {
      pointerIsDown = false;
      releaseBoardTap(x, y);
      hud.markDirty();
      return;
    }
    if (type === 'up' && pressed) {
      const target = pressed;
      pressed = null;
      const hit = hud.hitTest(x, y);
      const commit = controlsReady() && !hud.tide.active && !pendingOutcome && target.screen === screen &&
        hit?.id === target.id && hit.payload === target.payload &&
        (target.id !== 'dismiss_build' || (!movedFar && Math.hypot(x-downX, y-downY) <= 14));
      pointerIsDown = false;
      hud.motion.releaseButton(commit);
      hud.markDirty();
      if (!commit) return;
      if (ad) {
        if (hit.id === 'ad_watch' && ad.phase === 'confirm') void playAd(ad);
        else if (hit.id === 'ad_close' && ad.phase !== 'provider') finishAd(ad, 'cancelled');
      } else {
        handleHudTap(hit, x);
        // The confirmed action is replaced by the home buttons under the same finger.
        if ((hit.id === 'shop_buy' || hit.id === 'shop_gift' || hit.id === 'dismiss_build') && panel.page === 'lobby') {
          lastConfirmation = { x, y, until: Date.now() + 260 };
        }
      }
      return;
    }
    if (hud.tide.active || (type === 'down' && !controlsReady())) return;
    if (type === 'down') {
      if (lastConfirmation) {
        const last = lastConfirmation;
        lastConfirmation = undefined;
        if (screen === 'lobby' && Date.now() < last.until && Math.hypot(last.x - x, last.y - y) < 32) return;
      }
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
        if (hit.id !== 'restart_level') restartUntil = 0;
        if (hit.id !== 'replay_ftue') replayUntil = 0;
        if (ad && hit.id !== 'ad_watch' && hit.id !== 'ad_close') return;
        // Lock gameplay HUD buttons cleanly during end-of-level celebration finale!
        if (pendingOutcome && screen === 'gameplay') return;
        if (hit.id !== 'goal_tip' && hit.id !== 'dismiss_goal_tip' && hud.isGoalTipActive()) {
          hud.dismissGoalTip();
        }
        const perItem = ['goal_tip', 'jukebox_tab', 'set_track', 'set_vista', 'set_table', 'set_weather'].includes(hit.id)
          || (hit.payload != null && ['shop_build', 'shop_dish', 'shop_slot', 'shop_style'].includes(hit.id));
        hud.motion.pressButton(perItem ? `${hit.id}:${hit.payload ?? 'pack'}` : hit.id);
        hud.markDirty();
        if (hit.id === 'slider_bgm' || hit.id === 'slider_sfx') handleHudTap(hit, x);
        else pressed = { id: hit.id, payload: hit.payload, screen };
        return;
      } else if (screen === 'gameplay' && hud.isGoalTipActive()) {
        // Tapping outside the Goal Tip cleanly tucks it away without blocking board play!
        hud.dismissGoalTip();
        audio.playNarratorSkip();
      }

      // Easter egg: tapping the patrolling 3D coral crab on the beach makes it jump & wave!
      if (screen === 'lobby') {
        if (lobbyState() === 'lobby') {
          scenePress = boardView.hitTestBeachCrab(x, y) ? 'crab' : boardView.hitShop(x, y);
        }
        return;
      }
      if (screen === 'splash' && boardView.hitTestBeachCrab(x, y)) {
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
        openJukebox('gameplay');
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
      const selIdx = boardView.getSelectedHandIndex();
      if (activeTool || selIdx < 0) {
        const cell = boardView.hitTestBoardCell(x, y, false, snap);
        if (cell && (activeTool || snap.grid[cell.row][cell.col].kind === 'adlock')) {
          boardPress = { ...cell, tool: activeTool, tray: -1 };
          if (activeTool) {
            hoveredToolCell = cell;
            boardView.updateToolHover(x, y);
            hud.markDirty();
          }
          return;
        }
        if (activeTool) {
          audio.playInvalidDrop();
          showToast(getMessages().toasts.tapBoardOrCancel);
          return;
        }
      }

      // 4. Hand tray drag pickup OR tap-to-place
      const handIdx = boardView.hitTestHandTray(x, y);
      if (handIdx >= 0) {
        selectedAtPickup = boardView.getSelectedHandIndex();
        downHandIndex = handIdx;
        draggingHand = true;
        dragElapsed = 0;
        const mapped = computeDragScreenPos(x, y, downIsTouch, 0.016);
        boardView.beginDrag(handIdx, mapped.sx, mapped.sy, 0);
        boardView.touchHandTray(handIdx);
        hud.markDirty();
        return;
      }

      // Tap-to-place also commits on release, with the same input-cancel rules.
      if (selIdx >= 0) {
        const cell = boardView.hitTestBoardCell(x, y, true, snap);
        if (cell) {
          boardPress = { ...cell, tool: null, tray: selIdx };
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
    } else if (type === 'up') {
      hud.motion.releaseButton(type === 'up');
      hud.markDirty();
      if (activeSlider) syncSave();
      activeSlider = null;
      activeSliderGeom = null;
      if (draggingHand && pointerIsDown) {
        const mappedRelease = movedFar ? computeDragScreenPos(x, y, downIsTouch, dragElapsed) : null;
        const dropCell = movedFar ? applyActiveDragUpdate(x, y) : null;
        const idx = downHandIndex;
        boardView.cancelDrag();
        if (movedFar && dropCell && idx >= 0) {
          boardView.selectHandTray(-1);
          const res = round.move(['place', idx, dropCell.row, dropCell.col]);
          if (res) handleMoveResult(res);
        } else if (movedFar && !dropCell && idx >= 0) {
          if (mappedRelease && !mappedRelease.inCancelDock) {
            audio.playInvalidDrop();
            plat.vibrate('light');
          } else {
            audio.playModalClose();
          }
        } else if (!movedFar && idx >= 0) {
          const curSel = selectedAtPickup;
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
    if (graphicsLost || type !== 'down' || hud.tide.active || draggingHand || activeSlider || pressed || boardPress) return;
    if (tuningPanel?.isOpen()) {
      if (code === 'Escape') tuningPanel.setOpen(false);
      return;
    }
    if (ad) {
      if (code === 'Escape' && ad.phase !== 'provider') finishAd(ad, 'cancelled');
      return;
    }
    if (code === 'Escape') {
      if (screen === 'lobby' && lobbyState() !== 'lobby') {
        handleHudTap({ id: panel.page === 'intro' ? 'intro_skip' : 'shop_back' }, 0);
      } else if (screen === 'gameplay' && !pendingOutcome) {
        if (activeTool || boardView.getSelectedHandIndex() >= 0) {
          activeTool = hoveredToolCell = null;
          boardView.setToolMode('none');
          boardView.selectHandTray(-1);
          hud.markDirty();
        } else handleHudTap({ id: 'open_pause' }, 0);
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

    const nm = getMessages().narrator;
    if (getTutorialStep(snap) === 0) {
      return {
        active: true,
        text: nm.tutTextStep1,
        subText: nm.tutSubStep1,
        fromPt: draggingHand ? null : boardView.getHandTrayScreenPos(0),
        toPt: draggingHand ? null : boardView.getCellScreenPos(1, 1),
        targetRect: boardView.cellScreenRect(1, 1),
        clock,
        canSkip: true,
      };
    }
    if (getTutorialStep(snap) === 1) {
      return {
        active: true,
        text: nm.tutTextStep2,
        subText: nm.tutSubStep2,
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
    if (graphicsLost) return;
    if (!foreground) {
      lastTs = ts;
      plat.raf(frame);
      return;
    }
    // Pace the wipe by wall time, separately from the capped physics step.
    const uiDt = Math.max(.001, Math.min(.10, (ts - lastTs) / 1000));
    const dt = Math.min(.05, uiDt);
    lastTs = ts;
    clock += dt;

    // Live safety guard: catch any programmatic/DevTools/split-screen viewport or DPR change cleanly!
    const liveW = plat.width();
    const liveH = plat.height();
    const liveDpr = renderDpr(plat.dpr());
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
        enterBeach();
      }
    }

    if (screen === 'lobby' && panel.page === 'intro' && !holdOpening && !hud.tide.active && fontReady && hud.isReady()) {
      const previous = panel.intro;
      panel.intro = Math.min(OPENING.end, panel.intro + uiDt);
      audio.playOpeningCues(previous, panel.intro);
      if (panel.intro >= OPENING.end) finishOpening();
      hud.markDirty();
    }
    hud.motion.shop.step(uiDt, screen === 'lobby' && !hud.tide.active ? panel : undefined);
    if (screen !== 'gameplay' && screen !== 'splash' && returnScreen === 'lobby') {
      boardView.setShop(shop.frame(screen === 'lobby' ? dt : 0), hud.motion.shop.camera);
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
            const nm = getMessages().narrator;
            showToast(
              pendingOutcome.lossReason === 'out_of_deals'
                ? nm.rescueOutOfDeals
                : nm.rescueBoardFull,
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
      if (winAnimT < 1.18 && winAnimT + dt >= 1.18 && panel.income > 0 && panel.canBuild && curBaseLevel.id <= TOTAL_LEVELS) {
        audio.playStarMilestone(2);
        plat.vibrate('light');
      }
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
      !hud.intro.isActive() && !hud.isGoalTipActive() &&
      boardView.getSelectedHandIndex() < 0 &&
      boardView.getDraggingIndex() < 0 &&
      activeTool === null;
    if (canIdleHint) {
      idleClock += dt;
      if (idleClock >= 8.5) {
        if (!blockedHint && !cachedIdleMove) {
          if (engine.hasSafePlacement()) cachedIdleMove = engine.pickBestMove();
          else {
            blockedHint = true;
            const tm = getMessages().toasts;
            showToast(engine.getLevel().strictScript ? tm.strictTryUndo : tm.lowSpaceAdvice);
          }
        }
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
      const target = hoveredToolCell || findDefaultToolTarget();
      if (target && activeTool === 'clearCol') {
        const rects = snap.grid.map(row => row[target.col])
          .filter(c => c.kind !== 'void' && c.kind !== 'adlock')
          .map(c => boardView.cellScreenRect(c.row, c.col)).filter(rc => rc !== null);
        if (rects.length) {
          const x = Math.min(...rects.map(r => r[0]));
          const y = Math.min(...rects.map(r => r[1]));
          toolTargetRect = [x, y, Math.max(...rects.map(r => r[0] + r[2])) - x,
            Math.max(...rects.map(r => r[1] + r[3])) - y];
        }
      } else if (target) toolTargetRect = boardView.cellScreenRect(target.row, target.col);
    }

    const today = todayKey();
    if (today !== day) {
      day = today;
      save.stamina = stamina(save.stamina);
      if (save.retry?.id === 999 && save.retry.date !== today) save.retry = undefined;
      if (save.rounds[999]?.date !== today) delete save.rounds[999];
      syncSave();
      hud.markDirty();
    }
    if ((screen === 'book' && bookTab === 'guests') || (screen === 'victory' && engine.getLevel().visit)) {
      guestArt ??= new GuestArt();
      if (guestArt.prepare(renderer, boardView.mats)) hud.markDirty();
    }
    const isSettlement = screen === 'victory' || screen === 'rescue';
    if (isSettlement !== prevSettlementShown) {
      prevSettlementShown = isSettlement;
      if (isSettlement) {
        plat.showShareAction({
          level: engine.getLevel().id,
          score: lastLevelScore || undefined,
          label: getMessages().toasts.shareShift,
        });
        plat.recordPlay(`Shift ${engine.getLevel().id}`);
      } else {
        plat.hideShareAction();
      }
    }

    const hudState = {
      screen,
      returnScreen,
      clock,
      splashProgress,
      level: engine.getLevel(),
      snap,
      initialBoxes,
      canUndo: engine.canUndo() && rewards.undos !== 0,
      activeTool,
      toolTargetRect,
      selectedTray: boardView.getSelectedHandIndex(),
      handFrontY: hud.narrator.isActive() ? boardView.getHandDockFrontY() : undefined,
      muted: audio.muted,
      bgmVolume: audio.bgmVolume,
      sfxVolume: audio.sfxVolume,
      hapticsOn: save.hapticsOn,
      weather: save.autoWeather ? boardView.getWeather() : save.weather,
      vistaTheme: boardView.getVistaTheme(),
      tableTheme: boardView.getTableTheme(),
      jukeboxTab,
      autoWeather: save.autoWeather,
      trackIdx: audio.trackIdx,
      musicState: audio.musicState,
      unlockedItem: screen === 'victory' ? justUnlocked : unreadLabel,
      allLevels: LEVELS,
      completedIds,
      levelStars,
      totalStars: computeTotalStars(),
      progress: {
        shop: panel,
        stamina: save.stamina.points, retryId: save.retry?.id,
        rounds: save.rounds, career: save.career, careerOpen, bestScores: save.bestScores,
        restartArmed: clock < restartUntil, replayArmed: clock < replayUntil,
        storageFailed: warnedStorage, date: round.date,
      },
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
    renderedPage = controlPage();

    // Drive real-time shallow-DOF optical blur & ACNH atmospheric glaze during level-start intro OR gentle FTUE spotlight!
    const inStory = screen === 'lobby' && panel.page === 'intro';
    const onCake = panel.intro >= OPENING.service && panel.intro < OPENING.invitation;
    postfx.setMiniatureFocus(!inStory ? 0 : onCake ? 1.06 : panel.intro < OPENING.sign ? .45 : .69);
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
        const isStep2 = getTutorialStep(snap) === 1;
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
    if (__DEV__ && IS_DEV_BUILD) {
      renderer.info.autoReset = false;
      renderer.info.reset();
    }
    // A fully opaque tide can animate without drawing or blurring the scene behind it.
    if (!hud.tide.covered) postfx.render(hud.motion.shop.scene);

    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, curW, curH);
    renderer.clearDepth();
    renderer.render(hud.scene, hud.camera);
    if (ad?.phase === 'promo' && ad.elapsed >= IAA_RULES.promoSeconds) finishAd(ad, 'completed');
    if (__DEV__ && IS_DEV_BUILD) {
      lastBoardCalls = renderer.info.render.calls;
      lastBoardTris = renderer.info.render.triangles;
      renderer.info.autoReset = autoReset;
    }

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

  // In Telegram, dismiss the current overlay before navigating out of the game.
  plat.setBackHandler(() => {
    if (hud.tide.active || pendingOutcome) return true;
    if (ad) {
      if (ad.phase !== 'provider') finishAd(ad, 'cancelled');
      return true;
    }
    if (screen === 'lobby') {
      if (lobbyState() === 'lobby') return false;
      return handleHudTap({ id: panel.page === 'intro' ? 'intro_skip' : 'shop_back' }, 0);
    }
    if (screen === 'gameplay') return handleHudTap({ id: 'open_pause' }, 0);
    if (screen === 'pause' || screen === 'jukebox') return handleHudTap({ id: 'close_modal' }, 0);
    if (screen === 'splash') return false;
    return handleHudTap({ id: 'go_lobby' }, 0);
  });

  // Automated QA & 15-Screen Verification Bus (window.__dh)
  if (!__DEV__ || !IS_DEV_BUILD) return;
  G.__dh = {
    ready: () => hud.isReady() && fontReady,
    warmup: () => warmup,
    shopInfo: () => JSON.parse(JSON.stringify(panel)),
    seekOpening: (t: number) => {
      if (previewShop !== 'intro' || !Number.isFinite(t)) return;
      if (screen !== 'lobby' || panel.page !== 'intro') enterBeach(true);
      holdOpening = true;
      panel.intro = Math.max(0, Math.min(OPENING.end, t));
      shop.refresh();
      hud.markDirty();
    },
    travelInfo: () => ({ screen, active: hud.tide.active, revealing: hud.tide.revealing, progress: hud.tide.progress }),
    screen: (code: string) => {
      shop.home();
      ad = null;
      hud.tide.reset();
      bannerToast = null;
      activeTool = null;
      hoveredToolCell = null;
      pendingOutcome = null;
      boardView.setToolMode('none');
      hud.vfx.clear();
      hud.motion.flushPendingHolds();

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
          returnScreen = 'lobby';
          shop.refresh();
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U03A':
          save.tutorialDone = false;
          openLevel(0, undefined, { skipIntro: true });
          applyWeatherMood('sunny', true);
          hud.narrator.syncTutorial(engine.getState());
          hud.narrator.capture!.snapVisibleForQa();
          break;
        case 'U04':
          save.tutorialDone = true;
          openLevel(4, undefined, { skipIntro: true }); // Lv.5 Boss with 3 turquoise hemp-rope beach ice coolers!
          applyWeatherMood('sunny', true);
          break;
        case 'U05':
          save.tutorialDone = true;
          openLevel(2, undefined, { skipIntro: true });
          applyWeatherMood('sunny', true);
          break;
        case 'U06': {
          save.tutorialDone = true;
          openLevel(4, undefined, { skipIntro: true });
          applyWeatherMood('sakura_sunset', true);
          activeTool = 'smash';
          hoveredToolCell = findDefaultToolTarget();
          boardView.setToolMode('smash');
          const vistaY = Math.max(
            hud.getGoalHudBottomY() + (curH < 720 ? 34 : 42),
            curH * (curH < 720 ? 0.165 : 0.175),
          );
          hud.capture!.spawnPinnedComboDemo(vistaY);
          // Also showcase a sleek Plan A fly-to-goal +100 arc zipping cleanly up toward the left goal card!
          const c00 = boardView.getCellScreenPos(0, 0) ?? [curW * 0.25, curH * 0.36];
          const gPt = hud.getGoalChipScreenPos('peach_bellini') ?? [curW * 0.28, 76];
          hud.capture!.spawnPinnedFlyArcDemo(c00[0], c00[1], gPt[0], gPt[1]);
          boardView.capture!.snapGuestStateForQa('combo', 0.35);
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
          openLevel(4, undefined, { skipIntro: true });
          returnScreen = 'gameplay';
          screen = 'pause';
          applyWeatherMood('sunny', true);
          syncBackdropStage();
          break;
        case 'U14':
          save.tutorialDone = true;
          openLevel(4, undefined, { skipIntro: true });
          applyWeatherMood('sakura_sunset', true);
          lastEarnedStars = 3;
          lastLevelScore = 2680;
          panel.income = 130;
          panel.incomeNote = `${getMessages().shop.incomeFirstClear(100)} · ${getMessages().shop.incomeThreeStar}`;
          panel.shells = 130;
          panel.goal = FACILITIES[0];
          panel.canBuild = true;
          panel.suggestion = getMessages().shop.suggestCanBuild(localizedFacility('umbrella').name);
          hud.motion.projectBar.snap(1);
          rewards.victoryOffer = true;
          winAnimT = 1.8;
          screen = 'victory';
          syncBackdropStage();
          break;
        case 'U15':
          save.tutorialDone = true;
          openLevel(4, undefined, { skipIntro: true });
          // Arrange a genuine full-board loss so the recovery actions can be exercised.
          for (let i = 0; i < 80 && engine.getState().status === 'playing'; i++) {
            const state = engine.getState();
            const tray = state.hand.find(h => !h.used && h.items.length);
            const cell = state.grid.flat().find(c => c.kind === 'empty');
            if (!tray || !cell) break;
            const move = round.move(['place', tray.index, cell.row, cell.col]);
            if (!move) break;
          }
          boardView.syncSnapshot(engine.getState());
          applyWeatherMood('starry_breeze', true);
          screen = 'rescue';
          syncBackdropStage();
          break;
      }
      const stSnap = engine.getState();
      const lvDef = engine.getLevel();
      const gNeed = Math.max(1, packTarget(lvDef));
      const gDone = packsDone(lvDef, stSnap);
      hud.motion.capture!.snapAll(screen, Math.min(1, gDone / gNeed), dailyProgress(daysThisMonth(save.dailyCheckedDays, save.dailyLastDate, todayKey()).length, daysInMonth(new Date())));
      hud.capture!.snapOverlayEnvelopes(activeTool === 'smash' || activeTool === 'clearCol', code === 'U03A');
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
    level: (n: number, skipIntro = false) => openLevel(n - 1, undefined, { skipIntro }),
    /** Deterministic QA preview of Pure-ACNH Level-Start Showcase & Fly-To-HUD states! */
    previewIntro: (levelNum: number, stage: 'showcase' | 'fly' = 'showcase') => {
      save.tutorialDone = true;
      openLevel(Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1)));
      applyWeatherMood('sunny', true);
      hud.capture!.jumpIntroForQa(stage);
      hud.markDirty();
      return { level: engine.getLevel().id, tier: hud.intro.tier, phase: hud.intro.phase, blur: hud.intro.getBackdropState().blur01 };
    },
    /** Deterministic QA preview of Non-Interrupting 店长阿柴 Narrator states! */
    previewNarrator: (mood: NarratorMood, theme: NarratorTheme, text: string, canSkip = false) => {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
      hud.clearGoalTipImmediate();
      hud.narrator.show({ id: `qa_${mood}`, mood, theme, text, canSkip });
      hud.narrator.capture!.snapVisibleForQa();
      hud.markDirty();
      return { mood, theme };
    },
    /** Deterministic QA preview of interactive Tap-on-Goal Rich-Text Tips popover! */
    showGoalTip: (kind: GoalTipKind | null) => {
      hud.intro.skipToDone();
      postfx.setBackdropFocus(0);
      hud.narrator.clearImmediate();
      if (kind) hud.capture!.snapGoalTipForQa(kind);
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
    jukeboxTab: (tab: JukeboxTab) => {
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
    hits: () => controlsReady() ? hud.getHits() : [],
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
      const res = round.move(['place', trayIdx, r, c]);
      handleMoveResult(res);
      return res;
    },
    guest: (id?: GuestAnimalId) => {
      if (id) boardView.capture!.setGuestById(id);
      return boardView.getGuestInfo();
    },
    guestReact: (st: CafeGuestState, progress = 0.35) => {
      boardView.capture!.snapGuestStateForQa(st, progress);
      return boardView.getGuestInfo();
    },
    previewCooler: (row: number, col: number, mode: 'layers' | 'unwrap' | 'open', param: number) =>
      boardView.capture!.previewCoolerPoseForQa(row, col, mode, param),
    crabPos: () => boardView.capture!.getCrabScreenPos(),
    pokeCrab: () => {
      boardView.pokeBeachCrab();
      return boardView.capture!.getCrabScreenPos();
    },
    locale: () => getLocale(),
    setLocale: (loc: Locale, persist = false) => setLocale(loc, { persist }),
    stats: () => ({
      calls: lastBoardCalls,
      triangles: lastBoardTris,
      level: engine.getLevel().id,
      selectedTray: boardView.getSelectedHandIndex(),
      screen,
      locale: getLocale(),
      jukeboxTab, track: audio.trackIdx, musicState: audio.musicState,
      table: boardView.getTableTheme(), vista: boardView.getVistaTheme(), auto: save.autoWeather,
      unlockedItem: screen === 'victory' ? justUnlocked : unreadLabel,
      spritesReady: hud.isReady(),
      titleReady: !!hud.kit.get(isEn() ? 'logo_brim_en' : 'logo_manpan'),
      fontReady,
    }),
  };
  G.__dhready = true;
}

function showStartupError(message: string): void {
  const errMsg = getMessages().errors;
  if (HAS_DOM) {
    const loader = document.getElementById('sea-loader')!;
    loader.hidden = false;
    loader.removeAttribute('aria-label');
    loader.className = 'boot failed';
    loader.style.opacity = '1';
    const card = document.createElement('div');
    card.textContent = message;
    const retry = document.createElement('button');
    retry.textContent = errMsg.reload;
    retry.onclick = () => location.reload();
    card.appendChild(retry);
    loader.replaceChildren(card);
    retry.focus();
  } else if (typeof wx !== 'undefined') {
    wx.showModal?.({ title: errMsg.wxModalTitle, content: errMsg.wxModalContent, showCancel: false });
  }
}

function start(): void {
  try {
    bootstrap();
  } catch (err) {
    console.error(err);
    showStartupError(getMessages().errors.startupFailed);
  }
}

// Let the browser present the animated loading mark before creating the GPU resources.
if (HAS_DOM) requestAnimationFrame(() => requestAnimationFrame(start));
else start();
