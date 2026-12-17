import { TOTAL_LEVELS } from './levels';
import { REGULARS, STAMPS_PER_GIFT } from './regulars';
import { NEW_MENU } from './skus';
import type { JournalBook } from './roundJournal';

export interface Retry { id: number; date: string }

// The old save can contain several suspended orders. Only carry the identity
// of the last order across launches, never its hand, scores or undo stack.
export function retryOnLaunch(raw: unknown, journals: JournalBook, levelIdx: number,
  unlocked: number, today: string): Retry | undefined {
  const legacy = journals[levelIdx + 1] ? levelIdx + 1 : Number(Object.keys(journals).pop());
  const order = (raw ?? { id: legacy, date: journals[legacy]?.date }) as Retry;
  const id = order.id;
  if (!Number.isSafeInteger(id)) return;
  if (id === 999) return order.date === today ? { id, date: today } : undefined;
  if ((id >= 1 && id <= Math.min(unlocked, TOTAL_LEVELS)) ||
      (id >= 1001 && id < 1001 + NEW_MENU.length) ||
      (id > 1100 && id <= 1100 + REGULARS.length * STAMPS_PER_GIFT)) return { id, date: '' };
}

export function retryVisit(id: number) {
  const index = id - 1101;
  return { guest: REGULARS[Math.floor(index / STAMPS_PER_GIFT)], number: index % STAMPS_PER_GIFT + 1 };
}
