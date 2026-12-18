import { createBackButtonController, type BackButtonController } from './backButton';
import { detectCapabilities, ensureTelegramScriptLoaded, extractTelegramUser, getRawWebApp, readRawInitData } from './env';
import { createHapticsController, type HapticsController } from './haptics';
import { type LifecycleController } from './lifecycle';
import { buildGameNavigationUrl, buildLobbyNavigationUrl, captureLaunchHash, readPlatformRuntimeConfig, readRecentPlays, recordRecentPlay, savePlatformRuntimeConfig } from './lobbyBridge';
import { type NetworkController } from './network';
import { createShareController, renderShareCopy, type ShareController } from './share';
import { buildStartParam, buildTelegramDeepLink, extractRawStartParam, parseStartParam, resolveWhitelistedGameId, sanitizeToken } from './startParam';
import { computeEnvelopeChecksum, createStorageManager, fnv1aHex, reconcileEnvelopes, verifyEnvelope, type StorageManager } from './storage';
import type { GameRegistryEntry, ParsedStartParam, PlatformCapabilities, RawTelegramWebApp, SharePayload, SupportedLocale, TelegramUser, TgBridgeInitOptions, ViewportMetrics } from './types';
import { type ViewportController } from './viewport';
export * from './types';
export { buildGameNavigationUrl, buildLobbyNavigationUrl, buildStartParam, buildTelegramDeepLink, captureLaunchHash, computeEnvelopeChecksum, createBackButtonController, createHapticsController, createShareController, createStorageManager, detectCapabilities, ensureTelegramScriptLoaded, extractRawStartParam, extractTelegramUser, fnv1aHex, getRawWebApp, parseStartParam, readPlatformRuntimeConfig, readRawInitData, readRecentPlays, reconcileEnvelopes, recordRecentPlay, renderShareCopy, resolveWhitelistedGameId, sanitizeToken, savePlatformRuntimeConfig, verifyEnvelope, };
export interface TelegramGameBridge {
    readonly gameId: string;
    readonly raw: RawTelegramWebApp | null;
    readonly capabilities: PlatformCapabilities;
    readonly user: TelegramUser | null;
    readonly initData: string;
    readonly locale: {
        readonly telegramLanguageCode: string | null;
        readonly defaultLocale: SupportedLocale;
        detectPreferred(fallback?: SupportedLocale): SupportedLocale;
    };
    readonly viewport: ViewportController;
    readonly back: BackButtonController;
    readonly haptics: HapticsController;
    readonly lifecycle: LifecycleController;
    readonly storage: StorageManager;
    readonly share: ShareController;
    readonly network: NetworkController;
    parseStartParam(games: ReadonlyArray<Pick<GameRegistryEntry, 'id' | 'slug' | 'aliases' | 'enabled'>>): ParsedStartParam;
    recordPlay(summary?: string): void;
    navigateToLobby(): Promise<void>;
    shareCurrentGame(extra?: Omit<SharePayload, 'gameId'>): Promise<import('./types').ShareResult>;
    dispose(): void;
}
/**
 * Main entrypoint for each game and the Lobby.
 * Safe to call in both Telegram Mini Apps and plain standalone H5 browsers.
 */
export declare function initTelegramGame(opts: TgBridgeInitOptions): TelegramGameBridge;
export declare function getTelegramGame(): TelegramGameBridge | null;
/**
 * Helper to create a clean drop-in storage proxy that reads/writes via `tg.storage`
 * when inside Telegram (with full per-user/per-game namespace & cloud sync)
 * while staying 100% transparent in standalone Web browsers.
 */
export declare function createSafeAreaSnapshot(bridge: TelegramGameBridge | null): ViewportMetrics['totalSafeArea'];
