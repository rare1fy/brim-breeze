import type { GameRegistryEntry, ParsedStartParam, RawTelegramWebApp } from './types';
export declare function sanitizeToken(raw: string | null | undefined, maxLen?: number): string | null;
/**
 * Resolves a candidate slug/id against the whitelisted games list.
 * Never accepts arbitrary paths, URLs, or directory traversal tokens.
 */
export declare function resolveWhitelistedGameId(candidate: string | null | undefined, games: ReadonlyArray<Pick<GameRegistryEntry, 'id' | 'slug' | 'aliases' | 'enabled'>>): string | null;
/**
 * Extracts raw startapp payload from Telegram WebApp or URL query params.
 * Priority: Telegram.WebApp.initDataUnsafe.start_param -> ?tgWebAppStartParam -> ?startapp -> ?game
 */
export declare function extractRawStartParam(wa: RawTelegramWebApp | null, search?: string): string;
/**
 * Parses startapp payload using Telegram-safe [A-Za-z0-9_-] grammar:
 *   - `<game>`
 *   - `<game>__r_<ref>`
 *   - `<game>__c_<channel>__r_<ref>`
 *   - `<game>__ch_<challengeId>__r_<ref>`
 *   - `lobby__r_<ref>`
 */
export declare function parseStartParam(raw: string | null | undefined, games: ReadonlyArray<Pick<GameRegistryEntry, 'id' | 'slug' | 'aliases' | 'enabled'>>): ParsedStartParam;
/**
 * Encodes a valid, compact Telegram startapp parameter (<= 64 chars, [A-Za-z0-9_-] only).
 */
export declare function buildStartParam(opts: {
    gameSlug?: string;
    ref?: string | null;
    channel?: string | null;
    challengeId?: string | null;
}): string;
/**
 * Builds an official Telegram Deep Link for either Main Mini App
 * (`https://t.me/<bot>?startapp=<param>`) or Direct Link Mini App
 * (`https://t.me/<bot>/<shortName>?startapp=<param>`).
 */
export declare function buildTelegramDeepLink(opts: {
    botUsername: string;
    miniAppShortName?: string;
    gameSlug?: string;
    ref?: string | null;
    channel?: string | null;
    challengeId?: string | null;
    fallbackWebOrigin?: string;
}): string;
