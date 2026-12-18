import type { PlatformCapabilities, RawTelegramWebApp } from './types';
export interface BackButtonController {
    push(id: string, onBack: () => boolean | void): () => void;
    remove(id: string): void;
    setGameHandler(handler: (() => boolean) | null): void;
    trigger(): boolean;
    syncVisibility(): void;
    dispose(): void;
}
/**
 * Layered BackButton controller enforcing priority:
 * 1) Active UI layers / modals pushed via `push()` (LIFO)
 * 2) Game-level back handler (close modal -> go up to in-game menu -> return false at root)
 * 3) Fallback action (e.g. navigate back to Game Lobby)
 */
export declare function createBackButtonController(wa: RawTelegramWebApp | null, caps: PlatformCapabilities, opts: {
    showAtRoot: boolean;
    onFallbackToLobby?: () => void;
}): BackButtonController;
