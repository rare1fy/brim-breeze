import { BrimVfxOverlay } from '../src/present/ui/vfxOverlay';
import { UiMotionController } from '../src/present/ui/uiMotion';
import { dailyProgress, daysInMonth, daysThisMonth, recordDailyStamp } from '../src/present/ui/dailyCalendar';

describe('delivery feedback', () => {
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
