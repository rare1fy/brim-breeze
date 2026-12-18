import type { GameRegistryEntry, PlatformCapabilities, RawTelegramWebApp, SharePayload, ShareResult, TelegramUser } from './types';
export declare function renderShareCopy(payload: SharePayload, templates?: GameRegistryEntry['shareTemplates']): string;
export interface SocialExtensionHooks {
    /** Reserved extension point for future friend challenge payloads. */
    createChallengeLink(payload: SharePayload & {
        challengeId: string;
    }): string;
    /** Reserved extension point for future leaderboard score submission (no-op in Phase 1). */
    reportScore(gameId: string, score: number, meta?: Record<string, unknown>): Promise<void>;
    /** Returns inbound referral / challenge metadata parsed from the current session's startapp param. */
    getInboundAttribution(): {
        ref: string | null;
        channel: string | null;
        challengeId: string | null;
    };
}
export interface ShareController {
    buildLink(payload: Pick<SharePayload, 'gameId' | 'challengeId' | 'channel'>): string;
    shareGame(payload: SharePayload): Promise<ShareResult>;
    showShareAction(payload: SharePayload & {
        label?: string;
        accent?: string;
    }): void;
    hideShareAction(): void;
    social: SocialExtensionHooks;
}
export declare function createShareController(opts: {
    wa: RawTelegramWebApp | null;
    caps: PlatformCapabilities;
    user: TelegramUser | null;
    botUsername: string;
    miniAppShortName?: string;
    botApiBaseUrl?: string;
    initData?: string;
    fetchImpl?: typeof fetch;
    defaultTemplates?: GameRegistryEntry['shareTemplates'];
    inboundAttribution: {
        ref: string | null;
        channel: string | null;
        challengeId: string | null;
    };
    onToast?: (msg: string) => void;
}): ShareController;
