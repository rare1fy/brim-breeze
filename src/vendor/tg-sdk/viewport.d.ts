import type { GameOrientation, PlatformCapabilities, RawTelegramWebApp, ViewportMetrics } from './types';
export declare function measureViewport(wa: RawTelegramWebApp | null, caps: PlatformCapabilities): ViewportMetrics;
export declare function applyViewportCssVars(metrics: ViewportMetrics): void;
/**
 * Hardens Telegram WebView against accidental rubber-band scroll, pinch zoom,
 * double-tap zoom, text selection, and context menus while allowing explicit
 * scrollable containers marked with `[data-tg-scroll="true"]`.
 */
export declare function hardenGameWebView(enabled: boolean): () => void;
export interface ViewportController {
    getMetrics(): ViewportMetrics;
    onChange(fn: (metrics: ViewportMetrics) => void): () => void;
    requestFullscreen(): boolean;
    exitFullscreen(): boolean;
    applyThemeColors(headerColor?: string, backgroundColor?: string): void;
    dispose(): void;
}
export declare function createViewportController(wa: RawTelegramWebApp | null, caps: PlatformCapabilities, opts: {
    orientation?: GameOrientation;
    fullscreen?: boolean;
    headerColor?: string;
    backgroundColor?: string;
    disableGestures?: boolean;
}): ViewportController;
