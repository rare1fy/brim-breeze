import { PuzzleEngine } from '../src/core/engine';
import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, LEVELS, packsDone, usesPackTotal } from '../src/core/levels';
import { getTutorialStep, NarratorOverlayController } from '../src/present/ui/narratorOverlay';
import { LevelIntroController } from '../src/present/ui/levelIntro';
import { orderGoals } from '../src/present/ui/orderGoals';
import type { BrimSpriteKit } from '../src/present/ui/spriteKit';
import { BrimVfxOverlay } from '../src/present/ui/vfxOverlay';
import { UiMotionController } from '../src/present/ui/uiMotion';
import { dailyProgress, daysInMonth, daysThisMonth, recordDailyStamp } from '../src/present/ui/dailyCalendar';

describe('decoration preview', () => {
  it('keeps the camera still during each dissolve and releases old panel content', () => {
    const motion = new UiMotionController().shop;
    const panel = { selection: 'umbrella', page: 'build', style: 0, catalog: false } as const;
    motion.step(.016, { ...panel, page: 'lobby' });
    motion.step(.016, panel);
    expect(motion.sheet).toBe(0);
    for (const step of [.016, .05, .08]) {
      motion.step(step, panel);
      expect(motion.scene).toBeLessThan(1);
      expect(motion.camera).toBe(0);
    }
    motion.step(.04, panel);
    expect(motion.scene).toBe(1);
    expect(motion.camera).toBeGreaterThan(0);
    const next = { ...panel, selection: 'sign' } as const;
    motion.step(.016, next);
    expect(motion.outgoing?.selection).toBe('umbrella');
    expect(motion.camera).toBe(0);
    motion.step(.016, { ...next, style: 1 });
    expect(motion.scene).toBe(0);
    motion.step(.016);
    expect(motion.outgoing).toBeUndefined();
    expect(motion.scene).toBe(1);
  });
});

describe('live tutorial and introductions', () => {
  it('keeps the voice and hand on a guaranteed delivery, including after undo', () => {
    const engine = new PuzzleEngine(LEVELS[0]);
    const narrator = new NarratorOverlayController();
    const check = (step: 0 | 1 | null, id: string) => {
      const snap = engine.getState();
      narrator.syncTutorial(snap);
      expect(narrator.getCurrentId()).toBe(id);
      expect(getTutorialStep(snap)).toBe(step);
      if (step !== null) expect(engine.previewPlace(step, 1, 1).willPack).toHaveLength(1);
    };
    check(0, 'ftue_step1');
    engine.placeTray(0, 1, 1);
    check(1, 'ftue_step2');
    engine.placeTray(1, 1, 1);
    check(null, 'ftue_step3');
    engine.undo();
    check(1, 'ftue_step2');
    engine.undo();
    check(0, 'ftue_step1');
    engine.placeTray(0, 0, 2);
    check(null, 'ftue_free');
    engine.undo();
    engine.useToolSmash(1, 0);
    check(null, 'ftue_free');
    engine.undo();
    engine.useToolReroll();
    check(null, 'ftue_free');
  });

  it('introduces each new obstacle and does not replay the opening after an early move', () => {
    const narrator = new NarratorOverlayController();
    const seen: string[] = [];
    const show = narrator.show.bind(narrator);
    narrator.show = msg => { seen.push(msg.text); show(msg); };
    for (const [id, expected] of [[3, '冰桶'], [4, '双层'], [6, '玻璃罩'], [8, '播放图标'], [10, '三层']] as const) {
      const level = LEVELS[id - 1];
      const snap = new PuzzleEngine(level).getState();
      narrator.showOpeningAdvice(level, snap, true);
      expect(seen.pop()).toContain(expected);
      narrator.showOpeningAdvice(level, { ...snap, moves: 1 }, true);
      expect(seen).toHaveLength(0);
    }
  });

  it('keeps pack and cooler stamps stable, with one detail strip for specific recipes only', () => {
    const intro = new LevelIntroController();
    const sideOrders = [
      buildRandomChallengeLevel(101),
      buildTastingLevel('nori_onigiri'),
      buildVisitLevel({ guest: 'fox', number: 1 }),
      buildVisitLevel({ guest: 'red_panda', number: 5 }),
    ];
    for (const level of [...LEVELS, ...sideOrders]) {
      const snap = new PuzzleEngine(level).getState();
      intro.start(level, snap.boxesLeft, 375, 667);
      expect(intro.items.map(it => [it.key, it.count])).toEqual([
        ['primary', level.quotas.reduce((n, q) => n + q.need, 0)],
        ...(level.clearAllBoxes && snap.boxesLeft ? [['cooler', snap.boxesLeft]] : []),
      ]);
      expect(intro.orderDetails).toEqual(usesPackTotal(level) ? [] : level.quotas);
      if (sideOrders.includes(level)) expect(intro.orderDetails).toEqual(level.quotas);
      expect(intro.clearBoard).toBe(!!level.clearBoard);
      if (level.strictScript) expect(intro.moveLimitTotal).toBeGreaterThan(0);
      else expect(intro.moveLimitTotal).toBeNull();
    }
  });
});

describe('difficulty preview', () => {
  it('teases level 7 on the usual goal screen and shows a working opening move', () => {
    const intro = new LevelIntroController();
    const level = LEVELS[6];
    const labels: string[] = [];
    const noop = () => {};
    const ctx = new Proxy({
      measureText: (text: string) => ({ width: text.length * 14 }),
      fillText: (text: string) => labels.push(text),
    }, { get: (target, key) => Reflect.get(target, key) ?? noop }) as unknown as CanvasRenderingContext2D;
    const kit = { aspect: () => 1, draw: noop, drawContain: noop, drawPill: noop, get: noop } as unknown as BrimSpriteKit;
    intro.start(level, 0, 375, 667);
    intro.capture!.jumpForQa('showcase', () => [0, 0], 375, 667);
    intro.draw(ctx, 375, 667, kit, null);
    expect(intro.tier).toBe('normal');
    expect(labels).toContain('难度暴涨？');
    expect(labels).toContain('首盘放中间，一次打包两盒！');
    expect(labels).not.toContain('困难关卡');
    expect(new PuzzleEngine(level).previewPlace(0, 1, 1).willPack).toHaveLength(2);
    expect(intro.accelerateToFly(() => [0, 0], 375, 667)).toBe(true);
    expect(intro.isBlockingBoardInput()).toBe(false);
  });
});

describe('delivery feedback', () => {
  it('reserves the speech area while a queued celebration is active and releases it on undo', () => {
    const overlay = new BrimVfxOverlay();
    overlay.spawn('perfect_clear', 200, 140, 390, undefined, null, { delay: .1 });
    expect(overlay.hasCheer()).toBe(true);
    for (let i = 0; i < 12; i++) overlay.update(1 / 60);
    expect(overlay.hasCheer()).toBe(true);
    for (let i = 0; i < 160; i++) overlay.update(1 / 60);
    expect(overlay.hasCheer()).toBe(false);
    overlay.spawn('combo2', 200, 140, 390);
    overlay.clear();
    expect(overlay.hasCheer()).toBe(false);
  });
  it('counts every pack on the main route and releases each count on arrival, even for repeated dishes', () => {
    const motion = new UiMotionController();
    const level = LEVELS[0];
    const snap = { ...new PuzzleEngine(level).getState(), moves: 5, totalPacks: 5 };
    const sku = level.quotas[0].sku;
    snap.quotaDone[sku] = level.quotas[0].need;
    const done = packsDone(level, snap);
    expect(done).toBe(5);
    expect(packsDone(level, { ...snap, totalPacks: 6 })).toBe(5);
    expect(orderGoals(level, 0).details).toEqual([]);
    motion.holdIncomingGoal(2, [sku, sku], 0);
    expect(motion.getDisplayedGoalDone(done)).toBe(3);
    motion.onGoalPillArrive('pack', sku);
    expect(motion.getDisplayedGoalDone(done)).toBe(4);
    expect(motion.goalCardBounceT).toBe(0);
    motion.onGoalPillArrive('pack', sku);
    expect(motion.getDisplayedGoalDone(done)).toBe(5);
    expect(motion.goalNumberPopT).toBe(0);
  });

  it('keeps every specified recipe and the required cooler visible through the last delivery', () => {
    const motion = new UiMotionController();
    const level = LEVELS[86];
    const snap = { ...new PuzzleEngine(level).getState() };
    const { details, coolers, total } = orderGoals(level, snap.boxesLeft);
    expect(details).toEqual(level.quotas);
    expect(coolers).toBeGreaterThan(0);
    const sku = details[0].sku;
    snap.totalPacks = total + 10;
    for (const q of details) snap.quotaDone[q.sku] = q.need;
    snap.quotaDone[sku]--;
    expect(packsDone(level, snap)).toBe(total - 1);
    motion.holdIncomingGoal(0, [], 1);
    expect(motion.getDisplayedCoolersOpened(coolers)).toBe(coolers - 1);
    motion.onGoalPillArrive('cooler');
    expect(motion.getDisplayedCoolersOpened(coolers)).toBe(coolers);
    expect(orderGoals({ ...level, clearAllBoxes: false }, coolers).coolers).toBe(0);
  });

  it('counts a delivery only once, aligned with the gift box, even alongside a bonus', () => {
    const overlay = new BrimVfxOverlay();
    const motion = new UiMotionController();
    motion.holdIncomingGoal(1, ['berry_cake'], 0);
    const arrivals: string[] = [];
    overlay.onArcArrive = (kind, sku) => {
      arrivals.push(kind);
      motion.onGoalPillArrive(kind, sku);
    };
    overlay.spawn('pack_single', 80, 260, 375, '+125', null, { sku: 'rose_martini' });
    overlay.spawn('pack_single', 190, 260, 375, '+125', [130, 44], { delay: 0.14, sku: 'berry_cake' });
    for (let i = 0; i < 44; i++) overlay.update(1 / 60);
    expect(arrivals).toEqual([]);
    expect(motion.getDisplayedGoalDone(3)).toBe(2);
    for (let i = 0; i < 4; i++) overlay.update(1 / 60);
    expect(motion.getDisplayedSkuDone('berry_cake', 2)).toBe(2);
    for (let i = 0; i < 60; i++) overlay.update(1 / 60);
    expect(arrivals).toEqual(['pack']);
    expect(overlay.hasActiveArcs()).toBe(false);
  });

  it('cancels delayed packs and cooler callbacks on undo', () => {
    const overlay = new BrimVfxOverlay();
    overlay.spawn('cooler_open', 80, 200, 375, '+80', [280, 42]);
    overlay.spawn('pack_single', 230, 260, 375, '+100', [132, 42], { delay: 0.45 });
    expect(overlay.hasActiveArcs()).toBe(true);
    overlay.onArcArrive = () => { throw Error('cancelled delivery'); };
    overlay.clear();
    for (let i = 0; i < 100; i++) overlay.update(0.02);
    expect(overlay.hasActive()).toBe(false);
  });
});

describe('daily challenge calendar', () => {
  it('keeps days 21, 22 and 31 distinct and counts a replay only once', () => {
    const first = recordDailyStamp([21], '2026-12-21', '2026-12-22');
    const last = recordDailyStamp(first, '2026-12-22', '2026-12-31');
    expect(recordDailyStamp(last, '2026-12-31', '2026-12-31')).toEqual([21, 22, 31]);
  });

  it('keeps existing undated saves and starts a new calendar on month rollover', () => {
    expect(daysThisMonth([1, 2], '', '2026-1-2')).toEqual([1, 2]);
    expect(daysThisMonth([31], '2026-12-31', '2027-1-1')).toEqual([]);
    expect(recordDailyStamp([1, 31], '2026-1-31', '2026-10-2')).toEqual([2]);
    expect(recordDailyStamp([28], '2028-2-28', '2028-2-29')).toEqual([28, 29]);
  });

  it('places all milestones on the same scale as the animated bar', () => {
    expect(daysInMonth(new Date(2028, 1, 10))).toBe(29);
    expect(daysInMonth(new Date(2027, 1, 10))).toBe(28);
    expect(dailyProgress(28, 28)).toBe(1);
    expect(dailyProgress(15, 29)).toBe(15 / 29);
    expect([7, 15, 30, 31].map(n => dailyProgress(n, 31))).toEqual([7 / 30, 0.5, 1, 1]);
  });
});
