import type { PlatformCapabilities, RecentPlayEntry } from './types';
export interface PersistedPlatformConfig {
    botUsername?: string;
    miniAppShortName?: string;
    apiBaseUrl?: string;
    botApiBaseUrl?: string;
    lobbyUrl?: string;
}
export declare function captureLaunchHash(): void;
export declare function getPreservedHash(): string;
export declare function savePlatformRuntimeConfig(cfg: PersistedPlatformConfig): void;
export declare function readPlatformRuntimeConfig(): PersistedPlatformConfig;
export declare function readRecentPlays(userId: number | null): RecentPlayEntry[];
export declare function recordRecentPlay(userId: number | null, gameId: string, summary?: string): RecentPlayEntry[];
/**
 * Resolves the Lobby URL relative to either a sub-game (`/games/<id>/index.html`)
 * or explicit config, preserving the Telegram launch context.
 */
export declare function buildLobbyNavigationUrl(opts: {
    lobbyUrl?: string;
    fromGameId?: string;
}): string;
export declare function buildGameNavigationUrl(opts: {
    entryPath: string;
    source: 'lobby' | 'direct';
    ref?: string | null;
    channel?: string | null;
    challengeId?: string | null;
    lang?: string | null;
}): string;
/**
 * Renders a super-minimal, translucent floating quick-pill ONLY when the game
 * was opened from the Arcade Lobby in a plain browser (where Telegram's native
 * BackButton header doesn't exist). Never mounts inside real Telegram clients.
 */
export declare function mountStandaloneBrowserBar(opts: {
    caps: PlatformCapabilities;
    enabled: boolean;
    gameTitle: string;
    onBack: () => void;
    onShare: () => void;
}): () => void;
