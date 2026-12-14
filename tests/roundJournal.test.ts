import { buildRandomChallengeLevel, buildTastingLevel, buildVisitLevel, LEVELS } from '../src/core/levels';
import { nextVisit, readGuestBook } from '../src/core/regulars';
import { RoundSession, readJournals, type JournalBook } from '../src/core/roundJournal';
import type { LevelDef } from '../src/core/types';
import { NEW_MENU } from '../src/core/skus';

function save(round: RoundSession) {
  const book: JournalBook = {};
  round.saveInto(book);
  return readJournals(JSON.parse(JSON.stringify(book)), round.date);
}

function next(round: RoundSession) {
  const move = round.engine.pickBestMove()!;
  expect(round.move(['place', move.trayIndex, move.row, move.col])).toBeTruthy();
}

// Use one ordinary undo and an optional seat, then play into an actual
// forced loss. A plain undo on these deals leaves no safe placement.
function jammedRound(level: LevelDef) {
  const round = new RoundSession(level, level.id === 999 ? '2026-12-14' : '');
  const seat = round.engine.getState().grid.flat().find(c => c.kind === 'adlock');
  if (seat) expect(round.unlock(seat.row, seat.col)).toBe(true);
  next(round);
  next(round);
  expect(round.undo()).toBe(true);
  for (let n = 0; n < 90 && round.engine.getState().status === 'playing'; n++) {
    const { grid, hand } = round.engine.getState();
    const tray = hand.find(h => !h.used)!;
    const cell = grid.flat().find(c => c.kind === 'empty')!;
    round.move(['place', tray.index, cell.row, cell.col]);
  }
  expect(round.engine.getState().lossReason).toBe('full');
  return round;
}

describe('in-progress orders', () => {
  it('restores the board, score history and banked tools without consuming supplies twice', () => {
    const wallet = { pendingToolSets: 2 };
    const level = LEVELS[7];
    const original = new RoundSession(level, '', wallet);
    expect(wallet.pendingToolSets).toBe(0);
    expect(save(original)[8].bonus).toBe(2);
    expect(original.unlock(1, 0)).toBe(true);
    next(original);
    next(original);
    expect(original.move(['reroll'])).toBeTruthy();
    original.undo();
    expect(original.move(['clearCol', 0])).toBeTruthy();
    const resumed = RoundSession.resume(level, save(original)[8])!;
    expect(resumed.engine.getState()).toEqual(original.engine.getState());
    expect(resumed.engine.getState().tools.reroll).toBe(level.tools.reroll + 2);
    expect(resumed.ledger).toEqual(original.ledger);
    expect(resumed.rewards.undos).toBe(1);
    expect(resumed.undo()).toBe(true);
    expect(original.undo()).toBe(true);
    expect(resumed.undo()).toBe(false);
    expect(resumed.engine.getState()).toEqual(original.engine.getState());
    expect(resumed.ledger.points).toBe(original.ledger.points);
    expect(resumed.engine.getState().grid[1][0].kind).not.toBe('adlock');
  });

  it('resumes a real loss, consumes one rescue, and keeps the awarded hammer after a reload', () => {
    const level = LEVELS[4];
    const original = new RoundSession(level);
    for (let n = 0; n < 80 && original.engine.getState().status === 'playing'; n++) {
      const { grid, hand } = original.engine.getState();
      const h = hand.find(t => !t.used && t.items.length)!;
      const cell = grid.flat().find(c => c.kind === 'empty')!;
      original.move(['place', h.index, cell.row, cell.col]);
    }
    expect(original.engine.getState().status).toBe('lost');
    const after = RoundSession.resume(level, save(original)[5])!;
    expect(after.undo(true)).toBe(true);
    const resumed = RoundSession.resume(level, save(after)[5])!;
    expect(resumed.rewards.canRescue).toBe(false);
    expect(resumed.rewards.undos).toBe(2);
    expect(resumed.engine.getState().tools.smash).toBe(level.tools.smash + 1);
    expect(resumed.engine.getState().status).toBe('playing');
    expect(resumed.undo(true)).toBe(false);
  });

  it('replaces a forced loss with a full playable hand and preserves the rescue through reload and undo', () => {
    for (const level of [LEVELS[19], LEVELS[48], LEVELS[64], LEVELS[94], buildRandomChallengeLevel(20261214)]) {
      const round = jammedRound(level);
      const lost = round.engine.getState();
      const points = round.ledger.points;
      const plainUndo = RoundSession.resume(level, save(round)[level.id], round.date)!;
      expect(plainUndo.undo()).toBe(true);
      expect(plainUndo.engine.hasSafePlacement()).toBe(false);

      expect(round.undo(true)).toBe(true);
      const engine = round.engine;
      const fresh = engine.getState();
      expect(engine.countEmptySlots()).toBeGreaterThanOrEqual(4);
      expect(engine.hasSafePlacement()).toBe(true);
      expect(fresh.hand.map(t => t.items.length)).toEqual([6, 3, 3]);
      expect(new Set(fresh.hand.slice(1).flatMap(t => t.items.map(u => u.sku))).size).toBe(1);
      expect(fresh.moves).toBe(lost.moves - 1);
      expect(fresh.quotaDone).toEqual(lost.quotaDone);
      expect(fresh.totalPacks).toBe(lost.totalPacks);
      expect(fresh.boxesLeft).toBe(lost.boxesLeft);
      expect(round.ledger.points).toBe(points);
      expect(fresh.tools).toEqual({ ...lost.tools, smash: lost.tools.smash + 1 });
      for (const cell of lost.grid.flat()) {
        if (cell.kind !== 'placed') expect(fresh.grid[cell.row][cell.col]).toEqual(cell);
      }
      const previews = fresh.grid.flat().filter(c => c.kind === 'empty').map(c => engine.previewPlace(0, c.row, c.col));
      expect(previews.every(p => p.willPack.length === 1)).toBe(true);
      if (fresh.boxesLeft) expect(previews.some(p => p.willUnwrap.length)).toBe(true);
      expect(round.undo()).toBe(false);
      expect(round.rewards.undos).toBe(1);

      const restarted = RoundSession.resume(level, save(round)[level.id], round.date)!;
      expect(restarted.engine.getState()).toEqual(fresh);
      next(restarted);
      expect(restarted.undo()).toBe(true);
      expect(restarted.ledger.points).toBe(points);
      const restored = RoundSession.resume(level, save(restarted)[level.id], round.date)!;
      expect(restored.engine.getState()).toEqual(fresh);
      expect(restored.rewards.undos).toBe(0);
      expect(restored.rewards.canRescue).toBe(false);
      expect(restored.undo(true)).toBe(false);
      // Even a careless player who takes the guaranteed pack last can
      // never lose during this entire rescue hand.
      for (const trayIndex of [2, 1, 0]) {
        const cell = restored.engine.getState().grid.flat().find(c => c.kind === 'empty')!;
        expect(restored.move(['place', trayIndex, cell.row, cell.col])?.status).toBe('playing');
      }
      expect(restored.engine.countEmptySlots()).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps pre-upgrade rescue journals playable without awarding a second rescue', () => {
    const level = LEVELS[19];
    const old = jammedRound(level);
    expect(old.undo()).toBe(true);
    old.engine.grantBonusTool('smash');
    const journal = save(old)[level.id];
    journal.commands[journal.commands.length - 1] = ['rescue'];
    const resumed = RoundSession.resume(level, journal)!;
    expect(resumed.engine.getState()).toEqual(old.engine.getState());
    expect(resumed.rewards.canRescue).toBe(false);
    expect(resumed.rewards.undos).toBe(1);
    expect(RoundSession.resume(level, save(resumed)[level.id])?.engine.getState()).toEqual(old.engine.getState());
  });

  it('preserves refills, targeted tools and undo even across a redeal', () => {
    const level = LEVELS[4];
    const original = new RoundSession(level);
    const cell = original.engine.getState().grid.flat().find(c => c.kind === 'giftbox')!;
    expect(original.move(['smash', cell.row, cell.col])).toBeTruthy();
    while (original.engine.getState().tools.reroll) expect(original.move(['reroll'])).toBeTruthy();
    expect(original.refill('reroll')).toBe(true);
    expect(original.move(['reroll'])).toBeTruthy();
    const resumed = RoundSession.resume(level, save(original)[5])!;
    expect(resumed.refill('reroll')).toBe(false);
    expect(resumed.ledger.points).toBe(80);
    expect(resumed.undo()).toBe(true);
    expect(resumed.engine.getState().tools.reroll).toBe(1);
  });

  it('preserves independent orders, removes only the won one and limits daily saves to their date', () => {
    const today = '2026-12-14';
    const daily = buildRandomChallengeLevel(20261214);
    const dayRound = new RoundSession(daily, today);
    const recipe = buildTastingLevel(NEW_MENU[0].id);
    const practice = new RoundSession(recipe);
    const visit = buildVisitLevel(nextVisit(readGuestBook(), 'red_panda'));
    const guest = new RoundSession(visit);
    const book: JournalBook = {};
    for (const r of [dayRound, practice, guest]) {
      next(r);
      r.saveInto(book);
    }
    expect(Object.keys(book)).toHaveLength(3);
    expect(RoundSession.resume(daily, book[999], today)!.ledger.points).toBe(dayRound.ledger.points);
    expect(readJournals(book, '2026-12-15')[999]).toBeUndefined();
    expect(RoundSession.resume(daily, book[999], '2026-12-15')).toBeNull();
    const resumed = RoundSession.resume(visit, book[visit.id])!;
    for (let n = 0; n < 8 && resumed.engine.getState().status === 'playing'; n++) next(resumed);
    expect(resumed.engine.getState().status).toBe('won');
    resumed.saveInto(book);
    expect(book[visit.id]).toBeUndefined();
    const taste = RoundSession.resume(recipe, book[recipe.id])!;
    expect(taste.undo()).toBe(true);
    taste.saveInto(book);
    expect(Object.keys(book)).toEqual(['999']);
  });

  it('rejects stale, malformed and impossible saves without mutating the level', () => {
    const round = new RoundSession(LEVELS[0]);
    next(round);
    const original = save(round)[1];
    expect(readJournals({ 1: { ...original, commands: null } }, '')).toEqual({});
    expect(RoundSession.resume(LEVELS[0], { ...original, digest: 0 })).toBeNull();
    expect(RoundSession.resume(LEVELS[0], { ...original, commands: [['place', 0, 99, 99]] })).toBeNull();
    expect(RoundSession.resume(LEVELS[0], { ...original, commands: [['rescue']] })).toBeNull();
    expect(RoundSession.resume(LEVELS[1], original)).toBeNull();
    expect(RoundSession.resume(LEVELS[0], original)?.engine.getState()).toEqual(round.engine.getState());
  });

  it('keeps an overnight play session alive without advertising it as today’s challenge', () => {
    const yesterday = new RoundSession(buildRandomChallengeLevel(20261214), '2026-12-14');
    next(yesterday);
    const book = save(yesterday);
    next(yesterday);
    yesterday.saveInto(book, '2026-12-15');
    expect(book[999]).toBeUndefined();
    const today = new RoundSession(buildRandomChallengeLevel(20261215), '2026-12-15');
    next(today);
    today.saveInto(book);
    yesterday.saveInto(book, '2026-12-15');
    expect(book[999].date).toBe('2026-12-15');
  });
});
