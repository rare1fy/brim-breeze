import type { TableThemeId } from '../present/look/materials';
import type { VistaThemeId } from '../present/look/seasideVista';
export type { MusicState } from '../audio/vinyl';

export type JukeboxTab = 'weather' | 'vista' | 'table' | 'music';

export const TRACKS = [
  { title: '庭院午后', level: 0 },
  { title: '阳光雪糕', level: 2 },
  { title: '巴黎甜品店', level: 8 },
  { title: '早茶时光', level: 20 },
  { title: '森林集市', level: 50 },
] as const;

export const VISTA_LEVELS: Record<VistaThemeId, number> = {
  palm_cove: 0, bamboo_cove: 5, sakura_lighthouse: 10, coral_windmill: 25,
};
export const TABLE_LEVELS: Record<TableThemeId, number> = {
  honey_wood: 0, mosaic_tile: 4, white_driftwood: 15, rattan_linen: 35,
};

// The actual clear is the entitlement. Replays, side orders, level previews
// and an old save's selected theme cannot create a new entitlement.
export function isUnlocked(completed: ReadonlySet<number>, level: number): boolean {
  return level === 0 || completed.has(level);
}

export function selectedTrack(completed: ReadonlySet<number>, requested: number): number {
  const track = TRACKS[requested];
  return Number.isInteger(requested) && track && isUnlocked(completed, track.level) ? requested : 0;
}

export function stepTrack(completed: ReadonlySet<number>, current: number, direction: -1 | 1): number {
  for (let i = 1; i < TRACKS.length; i++) {
    const next = (current + direction * i + TRACKS.length) % TRACKS.length;
    if (isUnlocked(completed, TRACKS[next].level)) return next;
  }
  return current;
}

export function usableTheme<T extends string>(
  completed: ReadonlySet<number>, levels: Record<T, number>, requested: T, playingLevel = 0,
): T {
  const keys = Object.keys(levels) as T[];
  const latest = keys.reduce((best, id) =>
    isUnlocked(completed, levels[id]) && levels[id] > levels[best] ? id : best,
    keys.find(id => levels[id] === 0)!);
  // In auto mode show a newly earned board or view in the very next order.
  if (playingLevel > 1 && levels[latest] === playingLevel - 1) return latest;
  return keys.includes(requested) && isUnlocked(completed, levels[requested]) ? requested : latest;
}

export function collectionReward(level: number) {
  if (level <= 0) return null;
  const table = (Object.keys(TABLE_LEVELS) as TableThemeId[]).find(id => TABLE_LEVELS[id] === level);
  if (table) return { tab: 'table', id: table } as const;
  const vista = (Object.keys(VISTA_LEVELS) as VistaThemeId[]).find(id => VISTA_LEVELS[id] === level);
  if (vista) return { tab: 'vista', id: vista } as const;
  const track = TRACKS.findIndex(t => t.level === level);
  return track < 0 ? null : { tab: 'music', id: track } as const;
}
