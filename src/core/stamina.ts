// Three lives per local calendar day, shared across modes.
export const STAMINA_MAX = 3;
export interface Stamina { day: string; points: number }

export function stamina(value: unknown, now = new Date()): Stamina {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
  const saved = value as Partial<Stamina> | null;
  const points = saved?.day === day && Number.isInteger(saved.points)
    ? Math.max(0, Math.min(STAMINA_MAX, saved.points!)) : STAMINA_MAX;
  return { day, points };
}

export function spendStamina(value: unknown, now = new Date()): Stamina | null {
  const state = stamina(value, now);
  return state.points > 0 ? { ...state, points: state.points - 1 } : null;
}

// Keep the returnable life only in memory. Closing the game discards it
// while the balance already saved at the start remains debited.
export class RoundLife {
  private day?: string;

  enter(balance: Stamina) {
    this.day = balance.day;
  }

  settle(balance: Stamina, won: boolean, now = new Date()): Stamina {
    const current = stamina(balance, now);
    if (won && current.day === this.day) {
      current.points = Math.min(STAMINA_MAX, current.points + 1);
    }
    this.day = undefined;
    return current;
  }
}
