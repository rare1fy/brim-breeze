import { TOTAL_LEVELS } from './levels';
import type { LevelDef } from './types';

const STAR_COST = 15;
const MAX_STARS = TOTAL_LEVELS * 3;

/** One claim per milestone, with a full progress bar after the last claim. */
export function starChest(totalStars: number, claimed: number) {
  const previous = Math.max(0, claimed) * STAR_COST;
  const finished = previous >= MAX_STARS;
  const target = Math.min(previous + STAR_COST, MAX_STARS);
  const needed = finished ? STAR_COST : target - previous;
  const count = finished ? needed : Math.max(0, Math.min(totalStars - previous, needed));
  return {
    finished, count, needed, fraction: count / needed,
    ready: !finished && count === needed,
    remaining: needed - count,
    last: target === MAX_STARS,
  };
}

/** Daily supplies and star chests stack until the next normal campaign round.
 * Tuning can return a shared level definition. Never award tools to that template. */
export function takeToolSets(level: LevelDef, save: { pendingToolSets: number }): LevelDef {
  const count = save.pendingToolSets;
  if (level.id > TOTAL_LEVELS || level.strictScript || level.tasting || level.visit || count <= 0) return level;
  save.pendingToolSets = 0;
  return {
    ...level,
    tools: {
      smash: level.tools.smash + count,
      reroll: level.tools.reroll + count,
      clearCol: level.tools.clearCol + count,
    },
  };
}
