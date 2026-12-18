import type { AudioController, PlatformCapabilities, RawTelegramWebApp } from './types';
export interface LifecycleController {
    isActive(): boolean;
    onChange(fn: (active: boolean) => void): () => void;
    registerAudio(ctrl: AudioController): () => void;
    dispose(): void;
}
/**
 * Unifies Telegram Bot API 8.0+ `activated`/`deactivated` events with standard
 * browser `visibilitychange`, `pagehide`/`pageshow`, and user-gesture audio unlock.
 */
export declare function createLifecycleController(wa: RawTelegramWebApp | null, caps: PlatformCapabilities): LifecycleController;
