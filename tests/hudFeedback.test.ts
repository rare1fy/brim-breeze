import { PuzzleEngine } from '../src/core/engine';
import { buildRandomChallengeLevel, LEVELS } from '../src/core/levels';
import { getTutorialStep, NarratorOverlayController } from '../src/present/ui/narratorOverlay';
import { LevelIntroController } from '../src/present/ui/levelIntro';
import type { BrimSpriteKit } from '../src/present/ui/spriteKit';
import { BrimVfxOverlay } from '../src/present/ui/vfxOverlay';
import { UiMotionController } from '../src/present/ui/uiMotion';
import { dailyProgress, daysInMonth, daysThisMonth, recordDailyStamp } from '../src/present/ui/dailyCalendar';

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

  it('shows all dishes before play and includes both required goals in the daily challenge', () => {
    const intro = new LevelIntroController();
    for (const level of [...LEVELS, buildRandomChallengeLevel(101)]) {
      const snap = new PuzzleEngine(level).getState();
      intro.start(level, snap.boxesLeft, true, 375, 667);
      if (!snap.boxesLeft) {
        expect(intro.items.map(it => ({ sku: it.sku, need: it.count }))).toEqual(level.quotas);
      } else {
        expect(intro.items.map(it => [it.key, it.count])).toEqual([
          ['primary', level.quotas.reduce((sum, q) => sum + q.need, 0)],
          ['cooler', snap.boxesLeft],
        ]);
      }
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
    const kit = { aspect: () => 1, draw: noop, drawPill: noop, get: noop } as unknown as BrimSpriteKit;
    intro.start(level, 0, true, 375, 667);
    intro.jumpForQa('showcase', () => [0, 0], 375, 667);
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
  it('includes hidden orders and updates the last two boxes only when deliveries land', () => {
    const motion = new UiMotionController();
    const level = LEVELS[1];
    const snap = { ...new PuzzleEngine(level).getState(), moves: 9 };
    const [a, b, hidden] = level.quotas;
    snap.quotaDone = { [a.sku]: a.need, [b.sku]: b.need, [hidden.sku]: hidden.need - 1 };
    motion.holdIncomingGoal(2, [a.sku, b.sku], 0);
    expect(motion.getClosingGoals(level, snap)).toBeNull();
    motion.onGoalPillArrive('pack', a.sku);
    expect(motion.getClosingGoals(level, snap)).toEqual([b.sku, hidden.sku]);
    motion.onGoalPillArrive('pack', b.sku);
    expect(motion.getClosingGoals(level, snap)).toEqual([hidden.sku]);
    expect(motion.getClosingGoals(level, { ...snap, status: 'lost' })).toBeNull();
    expect(motion.getClosingGoals(level, { ...snap, status: 'won' })).toBeNull();
    expect(motion.getClosingGoals({ ...level, clearBoard: true }, snap)).toBeNull();
    snap.quotaDone[hidden.sku]--;
    expect(motion.getClosingGoals(level, snap)).toEqual([hidden.sku, hidden.sku]);
  });

  it('never calls a pack the final goal while a required cooler remains', () => {
    const motion = new UiMotionController();
    const level = LEVELS[2];
    const snap = { ...new PuzzleEngine(level).getState(), moves: 20, boxesLeft: 1 };
    for (const q of level.quotas) snap.quotaDone[q.sku] = q.need;
    const sku = level.quotas[0].sku;
    expect(motion.getClosingGoals(level, snap)).toEqual(['cooler']);
    snap.quotaDone[sku]--;
    expect(motion.getClosingGoals(level, snap)).toEqual([sku, 'cooler']);
    expect(motion.getClosingGoals({ ...level, clearAllBoxes: false }, snap)).toEqual([sku]);
    snap.boxesLeft = 0;
    motion.holdIncomingGoal(0, [], 1);
    expect(motion.getClosingGoals(level, snap)).toEqual([sku, 'cooler']);
    motion.onGoalPillArrive('cooler');
    expect(motion.getClosingGoals(level, snap)).toEqual([sku]);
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
