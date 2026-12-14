import { MUSIC_SOURCES } from '../src/assets/music';
import {
  collectionReward, isUnlocked, selectedTrack, stepTrack, usableTheme,
  TABLE_LEVELS, TRACKS, VISTA_LEVELS,
} from '../src/core/collection';

describe('decor and music earned from main orders', () => {
  it('starts with exactly one board, scene and recording, including on side orders', () => {
    const clears = new Set([999, 1001, 1101]);
    for (const gates of [Object.values(TABLE_LEVELS), Object.values(VISTA_LEVELS), TRACKS.map(t => t.level)]) {
      expect(gates.filter(level => isUnlocked(clears, level))).toEqual([0]);
    }
    expect(usableTheme(clears, TABLE_LEVELS, 'mosaic_tile', 1101)).toBe('honey_wood');
    expect(usableTheme(clears, VISTA_LEVELS, 'sakura_lighthouse', 999)).toBe('palm_cove');
    expect(stepTrack(clears, 0, -1)).toBe(0);
    expect(collectionReward(0)).toBeNull();
    expect(collectionReward(999)).toBeNull();
  });

  it('only accepts earned selections on save migration and wraps over unlocked songs', () => {
    const clears = new Set([1, 2, 4, 5, 20]);
    expect(usableTheme(clears, VISTA_LEVELS, 'bamboo_cove')).toBe('bamboo_cove');
    expect(usableTheme(clears, TABLE_LEVELS, 'white_driftwood')).toBe('mosaic_tile');
    expect(selectedTrack(clears, 2)).toBe(0);
    expect(selectedTrack(clears, -1)).toBe(0);
    expect(selectedTrack(clears, 3)).toBe(3);
    expect(stepTrack(clears, 1, 1)).toBe(3);
    expect(stepTrack(clears, 0, -1)).toBe(3);
    expect(stepTrack(clears, 3, 1)).toBe(0);
  });

  it('debuts each earned theme on the next auto order without overriding a manual choice', () => {
    const clears = new Set(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(usableTheme(clears, VISTA_LEVELS, 'palm_cove', 26)).toBe('coral_windmill');
    expect(usableTheme(clears, VISTA_LEVELS, 'palm_cove')).toBe('palm_cove');
    expect(usableTheme(clears, TABLE_LEVELS, 'rattan_linen', 16)).toBe('white_driftwood');
    expect(usableTheme(clears, TABLE_LEVELS, 'honey_wood')).toBe('honey_wood');
  });

  it('maps each first-clear notification to a distinct collectible and recording', () => {
    expect(new Set(MUSIC_SOURCES).size).toBe(TRACKS.length);
    const levels = [...Object.values(VISTA_LEVELS), ...Object.values(TABLE_LEVELS), ...TRACKS.map(t => t.level)].filter(Boolean);
    expect(new Set(levels).size).toBe(10);
    expect(levels).toHaveLength(10);
    for (const level of levels) {
      const item = collectionReward(level)!;
      expect(item.tab === 'table' ? TABLE_LEVELS[item.id]
        : item.tab === 'vista' ? VISTA_LEVELS[item.id] : TRACKS[item.id].level).toBe(level);
    }
  });
});
