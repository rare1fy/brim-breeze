import type { PlatformCapabilities, RawTelegramWebApp, TelegramUser } from './types';
export declare function getRawWebApp(): RawTelegramWebApp | null;
export declare function compareVersions(a: string, b: string): number;
export declare function isVersionAtLeast(wa: RawTelegramWebApp | null, target: string): boolean;
/**
 * Checks whether the current page is genuinely running inside Telegram WebView
 * (or our local Telegram Simulator), rather than an ordinary standalone browser
 * that merely loaded telegram-web-app.js.
 */
export declare function isInTelegramContext(wa?: RawTelegramWebApp | null): boolean;
/**
 * Detects low-end Android devices so games can cap DPR conservatively without
 * sacrificing visual clarity on modern phones or desktops.
 */
export declare function detectLowEndAndroid(): boolean;
export declare function detectCapabilities(wa?: RawTelegramWebApp | null): PlatformCapabilities;
export declare function extractTelegramUser(wa?: RawTelegramWebApp | null): TelegramUser | null;
export declare function readRawInitData(wa?: RawTelegramWebApp | null): string;
/**
 * Dynamically loads Telegram's official WebApp script ONLY if Telegram runtime
 * signals exist (or a local simulator is requested), so standalone H5 browsers
 * never block on external network requests to telegram.org.
 */
export declare function ensureTelegramScriptLoaded(timeoutMs?: number): Promise<RawTelegramWebApp | null>;
