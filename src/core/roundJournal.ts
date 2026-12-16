import { PuzzleEngine } from './engine';
import { IAA_RULES, OrderLedger, RoundRewards } from './roundRewards';
import { takeToolSets } from './lobbyRewards';
import type { LevelDef, MoveResult, ToolId } from './types';

// Replaying a short list of accepted inputs also rebuilds the undo stack and the order ledger.
// Never deserialize a board, arbitrary tool counts, or a won state into a live game.
export type Command =
  | ['place', number, number, number] | ['smash', number, number] | ['clearCol', number] | ['reroll']
  | ['cell', number, number] | ['refill', ToolId] | ['undo'] | ['rescue'] | ['rescue', 2];

export interface Journal {
  date: string;
  bonus: number;
  commands: Command[];
  moves: number;
  lost: boolean;
  digest: number;
}
export type JournalBook = Record<number, Journal>;
const MAX_COMMANDS = 2048;
const natural = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;

export function readJournals(raw: unknown, today: string): JournalBook {
  const valid: JournalBook = {};
  if (!raw || typeof raw !== 'object') return valid;
  for (const [key, item] of Object.entries(raw)) {
    const id = Number(key);
    if (!natural(id) || id < 1 || id > 1130 || (id > 100 && id < 999) || !item ||
        !natural(item.moves) || !natural(item.bonus) || item.bonus > 10000 ||
        typeof item.lost !== 'boolean' || !Number.isInteger(item.digest) ||
        !Array.isArray(item.commands) || item.commands.length > MAX_COMMANDS ||
        item.date !== (id === 999 ? today : '')) continue;
    valid[id] = item;
  }
  return valid;
}

function signature(engine: PuzzleEngine): number {
  // Older journals predate goalMode. The board, valid moves and resulting state
  // still have to match exactly before an unfinished round can be restored.
  const { goalMode, ...level } = engine.getLevel();
  const data = JSON.stringify([level, engine.getState()]);
  let hash = 0;
  for (let i = 0; i < data.length; i++) hash = (Math.imul(hash, 31) + data.charCodeAt(i)) | 0;
  return hash;
}

export class RoundSession {
  readonly engine: PuzzleEngine;
  readonly ledger = new OrderLedger();
  readonly rewards: RoundRewards;
  lastPackPoints = 0;
  readonly bonus: number;
  private commands: Command[] = [];

  constructor(level: LevelDef, readonly date = '', supplies = { pendingToolSets: 0 }) {
    const before = supplies.pendingToolSets;
    const effective = takeToolSets(level, supplies);
    this.bonus = before - supplies.pendingToolSets;
    this.engine = new PuzzleEngine(effective);
    this.rewards = new RoundRewards(effective);
  }

  move(command: Command): MoveResult | null {
    const engine = this.engine;
    let result: MoveResult | null;
    switch (command[0]) {
      case 'place': result = engine.placeTray(command[1], command[2], command[3]); break;
      case 'smash': result = engine.useToolSmash(command[1], command[2]); break;
      case 'clearCol': result = engine.useToolClearCol(command[1]); break;
      case 'reroll': result = engine.useToolReroll(); break;
      default: return null;
    }
    if (result) {
      this.lastPackPoints = this.ledger.record(result, this.date ? 2 : 1);
      this.commands.push(command);
    }
    return result;
  }

  private rescue(legacy: boolean): boolean {
    const { rewards, ledger, engine } = this;
    if (!rewards.canRescue || engine.getState().status !== 'lost') return false;
    // Existing journals used a plain undo and hammer. Replaying those with
    // a different board would invalidate all subsequent moves and the digest.
    if (!(legacy ? engine.undo() : engine.rescueFullBoard(IAA_RULES.rescueMinSpaces))) return false;
    ledger.undo();
    rewards.rescued = true;
    engine.grantBonusTool('smash');
    this.commands.push(legacy ? ['rescue'] : ['rescue', 2]);
    return true;
  }

  undo(rescue = false): boolean {
    if (rescue) return this.rescue(false);
    const { rewards, ledger, engine } = this;
    if (rewards.undos === 0 || !engine.undo()) return false;
    ledger.undo();
    if (rewards.undos !== null) rewards.undos--;
    // Unrestricted practice can be rewound indefinitely without growing the save.
    if (rewards.undos === null && this.commands.length && ['place', 'smash', 'clearCol', 'reroll'].includes(this.commands[this.commands.length - 1][0])) {
      this.commands.pop();
    } else this.commands.push(['undo']);
    return true;
  }

  unlock(row: number, col: number): boolean {
    if (!this.engine.unlockAdCell(row, col)) return false;
    this.commands.push(['cell', row, col]);
    return true;
  }

  refill(tool: ToolId): boolean {
    if (!['smash', 'reroll', 'clearCol'].includes(tool) || !this.rewards.canRefill(tool) ||
        this.engine.getState().status !== 'playing' || this.engine.getState().tools[tool] > 0) return false;
    this.rewards.refills.add(tool);
    this.engine.grantBonusTool(tool);
    this.commands.push(['refill', tool]);
    return true;
  }

  saveInto(book: JournalBook, today = this.date): void {
    const id = this.engine.getLevel().id;
    // An order already on the table can still be finished after midnight.
    // It must never occupy the next day's continue button.
    if (this.date && this.date !== today) {
      if (book[id]?.date === this.date) delete book[id];
      return;
    }
    const { status, moves } = this.engine.getState();
    if (status === 'won' || (!this.commands.length && !this.bonus)) {
      delete book[id];
      return;
    }
    book[id] = {
      date: this.date, bonus: this.bonus, commands: this.commands.slice(),
      moves, lost: status === 'lost', digest: signature(this.engine),
    };
  }

  static resume(level: LevelDef, journal: Journal, date = ''): RoundSession | null {
    if (date !== journal.date) return null;
    const round = new RoundSession(level, date, { pendingToolSets: journal.bonus });
    if (round.bonus !== journal.bonus) return null;
    for (const c of journal.commands) {
      if (!Array.isArray(c) || round.engine.getState().status === 'won') return null;
      if (c[0] === 'refill') {
        if (!round.refill(c[1])) return null;
        continue;
      }
      if (!c.slice(1).every(natural)) return null;
      if (c[0] === 'cell') {
        if (!round.unlock(c[1], c[2])) return null;
      } else if (c[0] === 'rescue') {
        if ((c.length !== 1 && (c.length !== 2 || c[1] !== 2)) || !round.rescue(c.length === 1)) return null;
      } else if (c[0] === 'undo') {
        if (!round.undo()) return null;
      } else if (!round.move(c)) return null;
    }
    const state = round.engine.getState();
    if (state.status === 'won' || (state.status === 'lost') !== journal.lost ||
        state.moves !== journal.moves || journal.digest !== signature(round.engine)) return null;
    return round;
  }
}
