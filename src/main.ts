// 《微醺甜品室》（Patisserie Pack）— Main Bootstrap, 100-Level Progression, Live Difficulty Tuning,
// Interactive Onboarding Tutorial, Continuous Day-Night Lighting, Input Routing & QA Bus.

import * as THREE from 'three';
import { SalonAudio } from './audio/sfx';
import { PuzzleEngine } from './core/engine';
import { buildRandomChallengeLevel, computeLevelStars, LEVELS, TOTAL_LEVELS } from './core/levels';
import type { SkuId } from './core/skus';
import { applyDifficultyTuning, DEFAULT_TUNING } from './core/tuning';
import type { DifficultyTuning, LevelDef, MoveResult, ToolId } from './core/types';
import { G, HAS_DOM, initPlatform } from './platform/index';
import { SalonBoardView } from './present/boardView';
import { MiamiPostPipeline } from './present/look/postfx';
import {
  DAY_CYCLE_ORDER,
  defaultWeatherForLevel,
  sampleBackdropCss,
  WEATHER_PRESETS,
  type WeatherId,
} from './present/look/weather';
import { SalonHud, type IdleHintState, type TutorialOverlayState } from './present/ui/hud';
import { DifficultyTuningPanel } from './present/ui/tuningPanel';

const SAVE_KEY = 'patisserie_pack_v2';

interface SaveData {
  levelIdx: number;
  completed: number[];
  levelStars: Record<number, number>;
  muted: boolean;
  tutorialDone: boolean;
  seenBoxTip: boolean;
  seenClocheTip: boolean;
  seenBossTip: boolean;
  tuning: DifficultyTuning;
}

function loadSave(plat: ReturnType<typeof initPlatform>): SaveData {
  try {
    const raw = plat.readStore(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const completed: number[] = Array.isArray(p.completed) ? p.completed : [];
      const levelStars: Record<number, number> =
        p.levelStars && typeof p.levelStars === 'object' ? { ...p.levelStars } : {};
      for (const cid of completed) {
        if (!levelStars[cid]) levelStars[cid] = 3;
      }
      return {
        levelIdx: typeof p.levelIdx === 'number' ? Math.max(0, Math.min(LEVELS.length - 1, p.levelIdx)) : 0,
        completed,
        levelStars,
        muted: Boolean(p.muted),
        tutorialDone: Boolean(p.tutorialDone),
        seenBoxTip: Boolean(p.seenBoxTip),
        seenClocheTip: Boolean(p.seenClocheTip),
        seenBossTip: Boolean(p.seenBossTip),
        tuning: p.tuning ? { ...DEFAULT_TUNING, ...p.tuning } : { ...DEFAULT_TUNING },
      };
    }
  } catch {
    /* ignore */
  }
  return {
    levelIdx: 0,
    completed: [],
    levelStars: {},
    muted: false,
    tutorialDone: false,
    seenBoxTip: false,
    seenClocheTip: false,
    seenBossTip: false,
    tuning: { ...DEFAULT_TUNING },
  };
}

function persistSave(plat: ReturnType<typeof initPlatform>, data: SaveData): void {
  try {
    plat.writeStore(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

function bootstrap(): void {
  const plat = initPlatform();
  const save = loadSave(plat);
  const completedIds = new Set<number>(save.completed);
  const levelStars: Record<number, number> = { ...save.levelStars };
  let curTuning: DifficultyTuning = { ...save.tuning };
  const computeTotalStars = (): number => {
    let sum = 0;
    for (let id = 1; id <= TOTAL_LEVELS; id++) {
      sum += levelStars[id] ?? 0;
    }
    return sum;
  };

  // URL parameter override for instant level / seed / tutorial preview (?level=5, ?random=1234, ?tutorial=1, ?play=1)
  let startLevelIdx = save.levelIdx;
  let customBaseLevel: LevelDef | null = null;
  let showTitle = true;
  if (HAS_DOM && typeof location !== 'undefined') {
    const qs = new URLSearchParams(location.search);
    const lvParam = qs.get('level');
    const rndParam = qs.get('random');
    if (qs.get('play') === '1') showTitle = false;
    if (qs.get('tutorial') === '1') {
      save.tutorialDone = false;
      startLevelIdx = 0;
      showTitle = false;
    }
    if (rndParam !== null) {
      customBaseLevel = buildRandomChallengeLevel(parseInt(rndParam, 10) || 20261209);
      showTitle = false;
    } else if (lvParam !== null) {
      const n = parseInt(lvParam, 10);
      if (n >= 1 && n <= LEVELS.length) {
        startLevelIdx = n - 1;
        showTitle = false;
      }
    }
  }

  // WebGLRenderer with Linear HalfFloat HDR Pipeline + Clean Daylight Soft-Shoulder Tone Mapping
  const renderer = new THREE.WebGLRenderer({
    canvas: plat.canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const isMobile =
    plat.name !== 'browser' ||
    (HAS_DOM && typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  const shadowSize = plat.name !== 'browser' ? 1024 : 2048;

  const audio = new SalonAudio();
  audio.muted = save.muted;

  const boardView = new SalonBoardView(renderer, shadowSize);
  boardView.setMusicPlaying(!audio.muted);
  const hud = new SalonHud();
  hud.setSkuIcons(boardView.renderSkuIcons(renderer));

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

  const goalPopTimers: Partial<Record<SkuId, number>> = {};

  boardView.setGoalTargetResolver((sku) => hud.getGoalChipScreenPos(sku));
  boardView.setTitleMode(showTitle, true);
  boardView.setAudioHooks({
    onPick: () => {
      audio.playPick();
      plat.vibrate('light');
    },
    onDrop: () => {
      audio.playDrop();
      plat.vibrate('light');
    },
    onClink: (n) => audio.playClink(n),
    onCakePop: (n) => audio.playCakePop(n),
    onPack: (combo) => {
      audio.playPack(combo);
      plat.vibrate(combo >= 3 ? 'heavy' : 'medium');
    },
    onGoalArrive: (sku) => {
      goalPopTimers[sku] = 1.0;
      audio.playClink(3);
      hud.markDirty();
    },
    onRibbon: () => audio.playRibbon(),
    onBoxOpen: () => {
      audio.playBoxOpen();
      plat.vibrate('medium');
    },
    onUnlock: () => audio.playUnlock(),
  });

  let curLevelIdx = startLevelIdx;
  let curBaseLevel: LevelDef = customBaseLevel ?? LEVELS[curLevelIdx];
  const engine = new PuzzleEngine(applyDifficultyTuning(curBaseLevel, curTuning));

  let activeTool: ToolId | null = null;
  let drawerOpen = false;
  let drawerPage = Math.floor(curLevelIdx / 20);
  let comboToast: { text: string; alpha: number; yOff: number; t: number } | null = null;
  let weatherLockedByUser = false;
  let tutorialClock = 0;
  let idleClock = 0;
  let cachedIdleMove: { trayIndex: number; row: number; col: number } | null = null;
  let winAnimT = 0;
  let winStarChimesPlayed = 0;
  let lastEarnedStars = 3;
  let maxComboThisLevel = 1;
  let winDemoActive = false;
  let mechanicTip: string | null = null;

  const computeMechanicTip = (lv: LevelDef): string | null => {
    if (lv.id === 1 && !save.tutorialDone) return null;
    const hasBox = lv.layout.some((r) => r.some((v) => v <= -2 && v >= -4));
    const hasCloche = lv.layout.some((r) => r.some((v) => v > 0));
    if (hasBox && !save.seenBoxTip) {
      return '🎀 新机制：在蝴蝶结礼盒上下左右相邻格满 6 打包，即可拆开一层丝带！';
    }
    if (hasCloche && !save.seenClocheTip) {
      return '🔔 新机制：每完成 1 次满 6 打包，玻璃罩数字减 1，归零解锁新空位！';
    }
    if (lv.difficulty === 'super_hard' && !save.seenBossTip) {
      return '👑 每 5 关迎来极难 Boss！善用撤回与底部三件道具，触发连消通关～';
    }
    return null;
  };
  mechanicTip = computeMechanicTip(engine.getLevel());

  const syncPageBackdrop = () => {
    if (HAS_DOM && typeof document !== 'undefined' && document.body) {
      document.body.style.background = sampleBackdropCss(boardView.weatherState);
    }
  };

  const applyWeatherMood = (id: WeatherId, instant = false, showToast = false) => {
    boardView.setWeather(id, instant);
    postfx.applyWeather(boardView.weatherState);
    syncPageBackdrop();
    if (showToast) {
      comboToast = { text: WEATHER_PRESETS[id].toast, alpha: 1, yOff: 0, t: 0 };
    }
    hud.markDirty();
  };

  let curW = plat.width();
  let curH = plat.height();
  const applyResize = (w: number, h: number, dpr: number) => {
    curW = w;
    curH = h;
    const safeDpr = Math.min(2, Math.max(1, dpr));
    renderer.setPixelRatio(safeDpr);
    renderer.setSize(w, h, false);
    boardView.resize(w, h);
    postfx.resize(w, h, safeDpr);
    hud.resize(w, h, safeDpr, plat.safeArea());
  };

  applyResize(plat.width(), plat.height(), plat.dpr());
  applyWeatherMood(defaultWeatherForLevel(engine.getLevel().id), true, false);
  boardView.syncSnapshot(engine.getState(), false);
  plat.onResize(applyResize);

  let tuningPanel: DifficultyTuningPanel | null = null;

  const resetIdle = () => {
    idleClock = 0;
    cachedIdleMove = null;
  };

  const openLevel = (idx: number, overrideBase?: LevelDef) => {
    activeTool = null;
    boardView.setToolMode('none');
    drawerOpen = false;
    showTitle = false;
    boardView.setTitleMode(false);
    winDemoActive = false;
    winAnimT = 0;
    winStarChimesPlayed = 0;
    maxComboThisLevel = 1;
    resetIdle();
    comboToast = null;
    if (overrideBase) {
      curBaseLevel = overrideBase;
    } else {
      curLevelIdx = ((idx % LEVELS.length) + LEVELS.length) % LEVELS.length;
      curBaseLevel = LEVELS[curLevelIdx];
      drawerPage = Math.floor(curLevelIdx / 20);
      save.levelIdx = curLevelIdx;
      persistSave(plat, save);
    }
    const effective = applyDifficultyTuning(curBaseLevel, curTuning);
    engine.loadLevel(effective);
    mechanicTip = computeMechanicTip(effective);
    if (!weatherLockedByUser) {
      applyWeatherMood(defaultWeatherForLevel(effective.id), false, false);
    }
    boardView.syncSnapshot(engine.getState(), true);
    hud.markDirty();
    tuningPanel?.setFabVisible(!showTitle);
    tuningPanel?.sync();
  };

  tuningPanel = new DifficultyTuningPanel({
    getTuning: () => ({ ...curTuning }),
    getBaseLevel: () => curBaseLevel,
    getEffectiveLevel: () => engine.getLevel(),
    getTimeCycleSpeed: () => boardView.getTimeCycleSpeed(),
    onApplyTuning: (next) => {
      curTuning = { ...next };
      save.tuning = { ...curTuning };
      persistSave(plat, save);
      openLevel(curLevelIdx, curBaseLevel.id === 999 ? curBaseLevel : undefined);
      comboToast = { text: '难度参数已应用', alpha: 1, yOff: 0, t: 0 };
      hud.markDirty();
    },
    onTimeCycleSpeed: (spd) => {
      boardView.setTimeCycleSpeed(spd);
      comboToast = {
        text: spd === 0 ? '时间光影已静止' : `光影流速 ${spd}×`,
        alpha: 1,
        yOff: 0,
        t: 0,
      };
      hud.markDirty();
    },
    onJumpLevel: (levelId) => {
      const clamped = Math.max(1, Math.min(TOTAL_LEVELS, levelId));
      openLevel(clamped - 1);
    },
    onReplayTutorial: () => {
      save.tutorialDone = false;
      persistSave(plat, save);
      openLevel(0);
    },
  });
  tuningPanel.setFabVisible(!showTitle);

  const buildTutorialState = (): TutorialOverlayState | null => {
    if (save.tutorialDone) return null;
    const lv = engine.getLevel();
    const snap = engine.getState();
    if (lv.id !== 1 || snap.status !== 'playing' || boardView.isAnimating()) return null;
    if (boardView.getDraggingIndex() >= 0) return null;

    // Step 1: Guide Hand #0 (2× rose_martini) -> Cell (1, 1) next to 4× rose_martini at (1, 0)!
    if (snap.moves === 0 && snap.hand[0] && !snap.hand[0].used && snap.grid[1]?.[1]?.kind === 'empty') {
      return {
        active: true,
        text: '把左下「玫瑰马天尼」拖到发光空格',
        subText: '相邻同款会自动聚拢，凑满 6 个打包并蹦出 3D 星星！',
        fromPt: boardView.getHandTrayScreenPos(0),
        toPt: boardView.getCellScreenPos(1, 1),
        clock: tutorialClock,
        canSkip: true,
      };
    }

    // Step 2: Guide Hand #1 (3× berry_cake) -> Cell (1, 1) next to 3× berry_cake at (1, 2)!
    if (snap.moves === 1 && snap.hand[1] && !snap.hand[1].used && snap.grid[1]?.[1]?.kind === 'empty') {
      return {
        active: true,
        text: '太棒了！再把「草莓蛋糕」拖到发光格',
        subText: '也可以先点选托盘、再点空格放置，轻松零误触～',
        fromPt: boardView.getHandTrayScreenPos(1),
        toPt: boardView.getCellScreenPos(1, 1),
        clock: tutorialClock,
        canSkip: true,
      };
    }

    return null;
  };

  const handleMoveResult = (res: MoveResult | null) => {
    if (!res) return;
    resetIdle();
    const snap = engine.getState();
    const lv = engine.getLevel();
    if (res.comboLevel > maxComboThisLevel) maxComboThisLevel = res.comboLevel;
    boardView.playMoveResult(res, snap);

    // Clear 1-shot contextual mechanic tip after player makes first move
    if (mechanicTip && snap.moves >= 1) {
      if (mechanicTip.includes('蝴蝶结礼盒')) save.seenBoxTip = true;
      else if (mechanicTip.includes('玻璃罩')) save.seenClocheTip = true;
      else if (mechanicTip.includes('极难 Boss')) save.seenBossTip = true;
      mechanicTip = null;
      persistSave(plat, save);
    }

    // Complete Lv.1 interactive tutorial naturally after step 2!
    if (!save.tutorialDone && lv.id === 1 && snap.moves >= 2) {
      save.tutorialDone = true;
      persistSave(plat, save);
      comboToast = { text: '上手成功 · 自由凑齐订单吧 ✨', alpha: 1, yOff: 0, t: 0 };
    } else if (res.comboLevel >= 2 || res.packedPlates.length >= 2) {
      const text =
        res.packedPlates.length >= 3
          ? '一子三响 · 华丽满箱'
          : res.packedPlates.length === 2
            ? '双箱齐发 · 绝妙连锁'
            : `连击 ×${res.comboLevel}`;
      comboToast = { text, alpha: 1, yOff: 0, t: 0 };
    }

    if (res.status === 'won') {
      const earned = computeLevelStars(lv, snap.moves);
      lastEarnedStars = earned;
      winAnimT = 0;
      winStarChimesPlayed = 0;
      if (lv.id <= TOTAL_LEVELS) {
        completedIds.add(lv.id);
        levelStars[lv.id] = Math.max(levelStars[lv.id] ?? 0, earned);
        save.completed = [...completedIds];
        save.levelStars = { ...levelStars };
        persistSave(plat, save);
      }
      boardView.celebrateWin();
      audio.playWin();
      plat.vibrate('heavy');
    }
    hud.markDirty();
  };

  const handleHudAction = (id: string, payload?: any): boolean => {
    if (id === 'noop') return true;
    audio.unlock();
    resetIdle();

    if (id === 'start_game') {
      showTitle = false;
      drawerOpen = false;
      boardView.setTitleMode(false);
      tuningPanel?.setFabVisible(true);
      audio.playPick();
      plat.vibrate('light');
      hud.markDirty();
      return true;
    }
    if (id === 'open_title') {
      drawerOpen = false;
      activeTool = null;
      boardView.setToolMode('none');
      showTitle = true;
      boardView.setTitleMode(true);
      tuningPanel?.setFabVisible(false);
      audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'skip_tutorial') {
      save.tutorialDone = true;
      persistSave(plat, save);
      audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'open_levels') {
      drawerOpen = !drawerOpen;
      if (drawerOpen) drawerPage = Math.floor(curLevelIdx / 20);
      activeTool = null;
      boardView.setToolMode('none');
      audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'close_levels') {
      drawerOpen = false;
      audio.playUndo();
      hud.markDirty();
      return true;
    }
    if (id === 'drawer_page' && typeof payload === 'number') {
      drawerPage = Math.max(0, Math.min(Math.ceil(LEVELS.length / 20) - 1, payload));
      audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'toggle_weather') {
      weatherLockedByUser = true;
      const curIdx = DAY_CYCLE_ORDER.indexOf(boardView.getWeather());
      const nextId = DAY_CYCLE_ORDER[(curIdx + 1) % DAY_CYCLE_ORDER.length];
      applyWeatherMood(nextId, false, true);
      audio.playPick();
      plat.vibrate('light');
      return true;
    }
    if (id === 'toggle_mute') {
      audio.muted = !audio.muted;
      boardView.setMusicPlaying(!audio.muted);
      save.muted = audio.muted;
      persistSave(plat, save);
      if (!audio.muted) audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'restart') {
      activeTool = null;
      winDemoActive = false;
      winAnimT = 0;
      winStarChimesPlayed = 0;
      maxComboThisLevel = 1;
      boardView.setToolMode('none');
      engine.restart();
      audio.playUndo();
      boardView.syncSnapshot(engine.getState(), true);
      hud.markDirty();
      return true;
    }
    if (id === 'next_level') {
      audio.playPick();
      if (engine.getLevel().id === 999) {
        openLevel(curLevelIdx, buildRandomChallengeLevel((Date.now() & 0xffffff) + 17));
      } else if (curLevelIdx + 1 < LEVELS.length) {
        openLevel(curLevelIdx + 1);
      } else {
        openLevel(curLevelIdx, buildRandomChallengeLevel(20261209));
      }
      return true;
    }
    if (id === 'pick_level' && typeof payload === 'number') {
      audio.playPick();
      openLevel(payload);
      return true;
    }
    if (id === 'pick_random') {
      audio.playPick();
      openLevel(curLevelIdx, buildRandomChallengeLevel(20261209 + Math.floor(Math.random() * 900)));
      return true;
    }
    if (id === 'tool_undo') {
      if (engine.undo()) {
        activeTool = null;
        winDemoActive = false;
        boardView.setToolMode('none');
        audio.playUndo();
        boardView.syncSnapshot(engine.getState(), false);
        hud.markDirty();
      }
      return true;
    }
    if (id === 'tool_reroll') {
      activeTool = null;
      boardView.setToolMode('none');
      handleMoveResult(engine.useToolReroll());
      return true;
    }
    if (id === 'tool_smash') {
      activeTool = activeTool === 'smash' ? null : 'smash';
      boardView.setToolMode(activeTool === 'smash' ? 'smash' : 'none');
      audio.playPick();
      hud.markDirty();
      return true;
    }
    if (id === 'tool_clearCol') {
      activeTool = activeTool === 'clearCol' ? null : 'clearCol';
      boardView.setToolMode(activeTool === 'clearCol' ? 'clearCol' : 'none');
      audio.playPick();
      hud.markDirty();
      return true;
    }
    return false;
  };

  // Dual-Mode Anti-Misdrop Pointer Interaction (Drag-and-Drop + Tap-to-Select -> Tap-Cell-to-Place)
  let activePointerId: number | null = null;
  let downX = 0;
  let downY = 0;
  let pendingTrayIdx = -1;
  let dragMoved = false;
  const liftBiasZ = isMobile ? -0.24 : 0;

  plat.onPointer((type, pt) => {
    audio.unlock();
    if (type === 'down') resetIdle();

    if (type === 'down') {
      const hit = hud.hitTest(pt.x, pt.y);
      if (hit) {
        boardView.selectHandTray(-1);
        handleHudAction(hit.id, hit.payload);
        return;
      }
      // Clicking the spinning 3D vinyl turntable on the bar counter toggles music (even on Title Screen!)
      if (!drawerOpen && boardView.hitTestTurntable(pt.x, pt.y)) {
        handleHudAction('toggle_mute');
        return;
      }
      if (showTitle || drawerOpen || engine.getState().status !== 'playing' || boardView.isAnimating()) return;

      // Active tool targeting mode (smash or clearCol)
      if (activeTool === 'smash') {
        boardView.selectHandTray(-1);
        const cell = boardView.hitTestBoardCell(pt.x, pt.y);
        if (cell) {
          const res = engine.useToolSmash(cell.row, cell.col);
          if (res) {
            activeTool = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
          }
        } else {
          activeTool = null;
          boardView.setToolMode('none');
          hud.markDirty();
        }
        return;
      }
      if (activeTool === 'clearCol') {
        boardView.selectHandTray(-1);
        const cell = boardView.hitTestBoardCell(pt.x, pt.y);
        if (cell) {
          const res = engine.useToolClearCol(cell.col);
          if (res) {
            activeTool = null;
            boardView.setToolMode('none');
            handleMoveResult(res);
          }
        } else {
          activeTool = null;
          boardView.setToolMode('none');
          hud.markDirty();
        }
        return;
      }

      // Clicking/grabbing one of the 3 bottom hand trays: trigger instant tap-wiggle feedback immediately!
      const trayIdx = boardView.hitTestHandTray(pt.x, pt.y);
      if (trayIdx >= 0) {
        activePointerId = pt.id;
        downX = pt.x;
        downY = pt.y;
        pendingTrayIdx = trayIdx;
        dragMoved = false;
        boardView.touchHandTray(trayIdx);
        return;
      }

      // If a tray is already selected in Tap-to-Place mode, tapping any empty cell drops it immediately
      const selIdx = boardView.getSelectedHandIndex();
      if (selIdx >= 0) {
        const snap = engine.getState();
        const cell = boardView.hitTestBoardCell(pt.x, pt.y, true, snap);
        if (cell) {
          const res = engine.placeTray(selIdx, cell.row, cell.col);
          if (res) {
            handleMoveResult(res);
            return;
          }
        }
        boardView.selectHandTray(-1);
        hud.markDirty();
      }
    } else if (type === 'move') {
      if (activeTool !== null) {
        boardView.updateToolHover(pt.x, pt.y);
        return;
      }
      if (activePointerId !== null && pt.id === activePointerId) {
        if (!dragMoved && pendingTrayIdx >= 0) {
          if (Math.hypot(pt.x - downX, pt.y - downY) >= 8) {
            dragMoved = true;
            boardView.beginDrag(pendingTrayIdx, pt.x, pt.y, liftBiasZ);
            hud.markDirty();
          }
        }
        if (dragMoved && boardView.getDraggingIndex() >= 0) {
          boardView.updateDrag(
            pt.x,
            pt.y,
            engine.getState(),
            (ti, r, c) => engine.previewPlace(ti, r, c),
            liftBiasZ,
          );
        }
      } else if (boardView.getSelectedHandIndex() >= 0 && !boardView.isAnimating()) {
        boardView.updateSelectHover(
          pt.x,
          pt.y,
          engine.getState(),
          (ti, r, c) => engine.previewPlace(ti, r, c),
        );
      }
    } else if (type === 'up' || type === 'cancel') {
      if (activePointerId !== null && pt.id === activePointerId) {
        if (dragMoved) {
          const trayIdx = boardView.getDraggingIndex();
          const dropCell =
            type === 'up' && trayIdx >= 0
              ? boardView.updateDrag(
                  pt.x,
                  pt.y,
                  engine.getState(),
                  (ti, r, c) => engine.previewPlace(ti, r, c),
                  liftBiasZ,
                )
              : null;
          if (trayIdx >= 0 && dropCell) {
            const res = engine.placeTray(trayIdx, dropCell.row, dropCell.col);
            if (res) {
              handleMoveResult(res);
            } else {
              boardView.cancelDrag();
            }
          } else {
            boardView.cancelDrag();
          }
        } else if (type === 'up' && pendingTrayIdx >= 0) {
          const curSel = boardView.getSelectedHandIndex();
          boardView.selectHandTray(curSel === pendingTrayIdx ? -1 : pendingTrayIdx);
          hud.markDirty();
        }
        activePointerId = null;
        pendingTrayIdx = -1;
        dragMoved = false;
      }
    }
  });

  // Keyboard shortcuts on desktop (Z = Undo, R = Restart, L = Levels, T = Tuning Panel)
  plat.onKey?.((type, code) => {
    if (type !== 'down') return;
    if (code === 'KeyZ') handleHudAction('tool_undo');
    else if (code === 'KeyR') handleHudAction('restart');
    else if (code === 'KeyL') handleHudAction('open_levels');
    else if (code === 'KeyT') tuningPanel?.toggle();
  });

  let lastBoardCalls = 0;
  let lastBoardTris = 0;
  let lastDomWeather: WeatherId = boardView.getWeather();
  let backdropSyncAccum = 0;

  // Frame loop
  let lastNow = plat.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    tutorialClock += dt;

    boardView.update(dt);
    postfx.applyWeather(boardView.weatherState);

    // Smoothly keep outer desktop sky aura & top-right weather emblem synced to the live day-night cycle!
    backdropSyncAccum += dt;
    if (backdropSyncAccum >= 0.25) {
      backdropSyncAccum = 0;
      syncPageBackdrop();
      const curW = boardView.getWeather();
      if (curW !== lastDomWeather) {
        lastDomWeather = curW;
        hud.markDirty();
      }
    }

    if (comboToast) {
      comboToast.t += dt;
      comboToast.yOff = comboToast.t * 44;
      comboToast.alpha = Math.max(0, 1 - Math.max(0, comboToast.t - 0.55) / 0.65);
      if (comboToast.t >= 1.2) comboToast = null;
      hud.markDirty();
    }

    // Decay goal-chip elastic arrival pop timers
    for (const k of Object.keys(goalPopTimers) as SkuId[]) {
      const v = goalPopTimers[k];
      if (v !== undefined && v > 0) {
        goalPopTimers[k] = Math.max(0, v - dt * 2.8);
        hud.markDirty();
      }
    }

    const rawSnap = engine.getState();
    const effectiveSnap = winDemoActive
      ? {
          ...rawSnap,
          status: 'won' as const,
          moves: rawSnap.moves > 0 ? rawSnap.moves : 28,
          totalPacks:
            rawSnap.totalPacks > 0
              ? rawSnap.totalPacks
              : engine.getLevel().quotas.reduce((s, q) => s + q.need, 0),
        }
      : rawSnap;
    const isWon = effectiveSnap.status === 'won';

    // Advance victory 1-2-3 sequential star reveal + crisp star chime ticks
    if (isWon && !drawerOpen && !showTitle) {
      winAnimT = Math.min(2.5, winAnimT + dt);
      const starsDue = Math.min(lastEarnedStars, Math.floor(winAnimT / 0.22) + 1);
      if (starsDue > winStarChimesPlayed && winAnimT >= winStarChimesPlayed * 0.22 + 0.04) {
        winStarChimesPlayed++;
        if (!winDemoActive) audio.playClink(winStarChimesPlayed + 1);
      }
    }

    const tutorial = !showTitle ? buildTutorialState() : null;

    // Smart 7.5s Idle Hint (gentle pulsing halo when player pauses in active play)
    let idleHint: IdleHintState | null = null;
    const canIdleHint =
      !showTitle &&
      !drawerOpen &&
      !tutorial?.active &&
      effectiveSnap.status === 'playing' &&
      !boardView.isAnimating() &&
      boardView.getDraggingIndex() < 0 &&
      activeTool === null;
    if (canIdleHint) {
      idleClock += dt;
      if (idleClock >= 7.5) {
        if (!cachedIdleMove) cachedIdleMove = engine.pickBestMove();
        if (cachedIdleMove) {
          const fp = boardView.getHandTrayScreenPos(cachedIdleMove.trayIndex);
          const tp = boardView.getCellScreenPos(cachedIdleMove.row, cachedIdleMove.col);
          if (fp && tp) {
            idleHint = { fromPt: fp, toPt: tp, clock: tutorialClock };
          }
        }
      }
    } else {
      idleClock = 0;
      cachedIdleMove = null;
    }

    // Low-Space 1-Empty-Slot Warning Pulse
    let lowSpaceCellPt: [number, number] | null = null;
    if (canIdleHint && engine.countEmptySlots() === 1) {
      for (let r = 0; r < effectiveSnap.rows && !lowSpaceCellPt; r++) {
        for (let c = 0; c < effectiveSnap.cols && !lowSpaceCellPt; c++) {
          if (effectiveSnap.grid[r][c].kind === 'empty') {
            lowSpaceCellPt = boardView.getCellScreenPos(r, c);
          }
        }
      }
    }

    hud.renderIfNeeded({
      level: engine.getLevel(),
      snap: effectiveSnap,
      canUndo: engine.canUndo(),
      activeTool,
      selectedTray: boardView.getSelectedHandIndex(),
      muted: audio.muted,
      weather: boardView.getWeather(),
      showTitle,
      titleClock: tutorialClock,
      drawerOpen,
      drawerPage,
      completedIds,
      levelStars,
      totalStars: computeTotalStars(),
      allLevels: LEVELS,
      comboToast,
      tutorial,
      idleHint,
      lowSpaceCellPt,
      goalPopTimers,
      winAnimT,
      lastEarnedStars,
      maxComboThisLevel,
      mechanicTip,
    });

    postfx.render();
    lastBoardCalls = postfx.scenePass.lastCalls;
    lastBoardTris = postfx.scenePass.lastTris;

    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, curW, curH);
    renderer.clearDepth();
    renderer.render(hud.scene, hud.camera);

    plat.raf(frame);
  };
  plat.raf(frame);

  // Debug & Automated QA interface (window.__dh)
  G.__dh = {
    title: (open: boolean, instant = true) => {
      showTitle = open;
      drawerOpen = false;
      winDemoActive = false;
      boardView.setTitleMode(open, instant);
      tuningPanel?.setFabVisible(!open);
      hud.markDirty();
    },
    winDemo: (stars: 1 | 2 | 3 = 3) => {
      showTitle = false;
      drawerOpen = false;
      boardView.setTitleMode(false, true);
      winDemoActive = true;
      lastEarnedStars = stars;
      maxComboThisLevel = 3;
      winAnimT = 1.6;
      boardView.celebrateWin();
      hud.markDirty();
    },
    seedStars: (upToLevel: number) => {
      for (let id = 1; id <= Math.min(TOTAL_LEVELS, upToLevel); id++) {
        completedIds.add(id);
        levelStars[id] = id % 5 === 0 ? 3 : id % 4 === 0 ? 2 : 3;
      }
      hud.markDirty();
    },
    level: (n: number) => openLevel(n - 1),
    closeup: (pos: [number, number, number] | null, target?: [number, number, number]) => {
      boardView.setCloseup(pos, target);
    },
    showcaseDrinks: () => {
      const showcaseLvl: LevelDef = {
        id: 88,
        chapter: 18,
        difficulty: 'easy',
        archetype: 'order',
        parMoves: 24,
        assistBias: 0.78,
        title: '海岛微醺 · 全系晶透特调',
        subtitle: '8 款高透冰饮鸡尾酒 × 4 款海岛甜品',
        tip: '轻拖托盘自动归类满六装箱，欣赏阳光穿透晶莹鸡尾酒的清透光影！',
        rows: 4,
        cols: 3,
        layout: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
          [0, -2, 3],
        ],
        presets: [
          { row: 0, col: 0, items: ['rose_martini', 'rose_martini', 'rose_martini'] },
          { row: 0, col: 1, items: ['blue_mojito', 'blue_mojito', 'blue_mojito'] },
          { row: 0, col: 2, items: ['emerald_mojito', 'emerald_mojito', 'emerald_mojito'] },
          { row: 1, col: 0, items: ['aperol_spritz', 'aperol_spritz', 'aperol_spritz'] },
          { row: 1, col: 1, items: ['peach_bellini', 'peach_bellini', 'peach_bellini'] },
          { row: 1, col: 2, items: ['violet_fizz', 'violet_fizz', 'violet_fizz'] },
          { row: 2, col: 0, items: ['mango_colada', 'mango_colada', 'mango_colada'] },
          { row: 2, col: 1, items: ['sakura_champagne', 'sakura_champagne', 'sakura_champagne'] },
          { row: 2, col: 2, items: ['berry_cake', 'caramel_pudding', 'matcha_mousse'] },
          { row: 3, col: 0, items: ['choco_cupcake', 'rose_martini', 'blue_mojito'] },
        ],
        quotas: [
          { sku: 'emerald_mojito', need: 3 },
          { sku: 'aperol_spritz', need: 3 },
          { sku: 'mango_colada', need: 3 },
          { sku: 'sakura_champagne', need: 3 },
        ],
        clearAllBoxes: true,
        scriptedDeals: [
          [
            ['emerald_mojito', 'aperol_spritz', 'mango_colada'],
            ['sakura_champagne', 'blue_mojito', 'rose_martini'],
            ['violet_fizz', 'peach_bellini', 'berry_cake'],
          ],
        ],
        waves: [
          {
            fromPacks: 0,
            skus: ['emerald_mojito', 'aperol_spritz', 'mango_colada', 'sakura_champagne'],
            outputNum: [7, 10],
            outputMax: 4,
            outputKind: [1, 2],
            rate1: 0.65,
            rate2: 0.75,
          },
        ],
        tools: { smash: 2, reroll: 2, clearCol: 1 },
        seed: 8888,
      };
      showTitle = false;
      drawerOpen = false;
      boardView.setTitleMode(false, true);
      boardView.setCloseup(null);
      openLevel(curLevelIdx, showcaseLvl);
      return true;
    },
    weather: (id: WeatherId, instant = true) => {
      weatherLockedByUser = true;
      if (instant) boardView.setTimeCycleSpeed(0);
      applyWeatherMood(id, instant, false);
      return boardView.getWeather();
    },
    timeSpeed: (spd: number) => {
      boardView.setTimeCycleSpeed(spd);
      tuningPanel?.sync();
      return boardView.getTimeCycleSpeed();
    },
    dayPhase: () => boardView.getDayPhase(),
    random: (seed = 20261209) => openLevel(curLevelIdx, buildRandomChallengeLevel(seed)),
    drawer: (open: boolean, page?: number) => {
      drawerOpen = open;
      if (typeof page === 'number') drawerPage = page;
      hud.markDirty();
    },
    tuningPanel: (open: boolean) => {
      tuningPanel?.setOpen(open);
    },
    applyTuning: (patch: Partial<DifficultyTuning>) => {
      curTuning = { ...curTuning, ...patch };
      openLevel(curLevelIdx, curBaseLevel.id === 999 ? curBaseLevel : undefined);
      tuningPanel?.sync();
    },
    tutorial: (on: boolean) => {
      save.tutorialDone = !on;
      if (on) openLevel(0);
      hud.markDirty();
    },
    state: () => engine.getState(),
    handPos: (idx: number) => boardView.getHandTrayScreenPos(idx),
    cellPos: (r: number, c: number) => boardView.getCellScreenPos(r, c),
    hoverDemo: (trayIdx: number, r: number, c: number) => {
      const hp = boardView.getHandTrayScreenPos(trayIdx);
      const cp = boardView.getCellScreenPos(r, c);
      if (!hp || !cp) return false;
      boardView.beginDrag(trayIdx, hp[0], hp[1], 0);
      boardView.updateDrag(cp[0], cp[1], engine.getState(), (ti, rr, cc) => engine.previewPlace(ti, rr, cc), 0);
      return true;
    },
    place: (trayIdx: number, r: number, c: number) => {
      const res = engine.placeTray(trayIdx, r, c);
      handleMoveResult(res);
      return res;
    },
    botStep: () => {
      const mv = engine.pickBestMove();
      if (!mv) return null;
      const res = engine.placeTray(mv.trayIndex, mv.row, mv.col);
      handleMoveResult(res);
      return res;
    },
    stats: () => ({
      calls: lastBoardCalls,
      triangles: lastBoardTris,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      level: engine.getLevel().id,
      difficulty: engine.getLevel().difficulty,
      status: engine.getState().status,
      totalLevels: LEVELS.length,
    }),
  };
  G.__dhready = true;
}

bootstrap();
