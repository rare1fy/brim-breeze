import type { HapticImpactStyle, HapticNotificationType, PlatformCapabilities, RawTelegramWebApp } from './types';
export interface HapticsController {
    enabled: boolean;
    impact(style?: HapticImpactStyle): void;
    notification(type: HapticNotificationType): void;
    selection(): void;
    vibrateMs(ms: number): void;
}
export declare function createHapticsController(wa: RawTelegramWebApp | null, caps: PlatformCapabilities): HapticsController;
