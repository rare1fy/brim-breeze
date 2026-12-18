export type SupportedLocale = 'en' | 'zh';
export type GameOrientation = 'portrait' | 'landscape' | 'any';
export type HapticImpactStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
export type HapticNotificationType = 'error' | 'success' | 'warning';
export interface SafeAreaInsets {
    top: number;
    bottom: number;
    left: number;
    right: number;
}
export interface ViewportMetrics {
    width: number;
    height: number;
    stableHeight: number;
    isExpanded: boolean;
    isFullscreen: boolean;
    safeArea: SafeAreaInsets;
    contentSafeArea: SafeAreaInsets;
    totalSafeArea: SafeAreaInsets;
    orientation: 'portrait' | 'landscape';
}
export interface TelegramUser {
    id: number;
    firstName: string;
    lastName?: string;
    username?: string;
    languageCode?: string;
    isPremium?: boolean;
    photoUrl?: string;
}
export interface ParsedStartParam {
    raw: string;
    gameId: string | null;
    ref: string | null;
    channel: string | null;
    challengeId: string | null;
    isValid: boolean;
}
export interface PlatformCapabilities {
    inTelegram: boolean;
    platform: string;
    version: string;
    isMobile: boolean;
    isIOS: boolean;
    isAndroid: boolean;
    isDesktop: boolean;
    isLowEndAndroid: boolean;
    recommendedMaxDpr: number;
    supportsReadyExpand: boolean;
    supportsBackButton: boolean;
    supportsHaptics: boolean;
    supportsCloudStorage: boolean;
    supportsDeviceStorage: boolean;
    supportsVerticalSwipeLock: boolean;
    supportsFullscreen: boolean;
    supportsSafeArea: boolean;
    supportsOrientationLock: boolean;
    supportsActivatedEvents: boolean;
    supportsShareMessage: boolean;
}
export interface GameRegistryEntry {
    id: string;
    slug: string;
    aliases?: string[];
    title: string;
    shortTitle?: string;
    tagline: string;
    description: string;
    genre: string;
    tags: string[];
    orientation: GameOrientation;
    fullscreen?: boolean;
    accent: string;
    surface: string;
    projectDir?: string;
    buildCommand?: string;
    distDir?: string;
    entryPath: string;
    saveNamespace: string;
    saveKeys: string[];
    saveKeyPrefixes?: string[];
    cover: string;
    screenshot?: string;
    shareTemplates: {
        default: string;
        score?: string;
        newBest?: string;
        level?: string;
    };
    featured?: boolean;
    order: number;
    enabled: boolean;
}
export interface PlatformRegistryConfig {
    platform: {
        brandName: string;
        tagline: string;
        botUsername: string;
        miniAppShortName?: string;
        apiBaseUrl?: string;
        botApiBaseUrl?: string;
        defaultLocale: SupportedLocale;
        schemaVersion: number;
    };
    games: GameRegistryEntry[];
}
export interface SharePayload {
    gameId: string;
    title?: string;
    score?: number | string;
    best?: number | string;
    level?: number | string;
    isNewBest?: boolean;
    customText?: string;
    challengeId?: string;
    channel?: string;
}
export interface ShareResult {
    ok: boolean;
    method: 'telegram_card' | 'telegram_link' | 'web_share' | 'clipboard' | 'cancelled' | 'unsupported';
    url: string;
    text: string;
}
export interface RecentPlayEntry {
    gameId: string;
    lastPlayedAt: number;
    playCount: number;
    summary?: string;
}
export interface SaveEnvelope {
    v: number;
    gameId: string;
    rev: number;
    updatedAt: number;
    checksum: string;
    data: Record<string, string>;
}
export interface SyncStatus {
    mode: 'local' | 'telegram_cloud' | 'server_and_cloud' | 'server';
    ready: boolean;
    syncing: boolean;
    dirty: boolean;
    rev: number;
    lastSyncAt: number;
    lastError: string | null;
}
export interface AudioController {
    suspend: () => void;
    resume: () => void;
}
export interface BackLayer {
    id: string;
    onBack: () => boolean | void;
}
export interface TgBridgeInitOptions {
    gameId: string;
    title?: string;
    orientation?: GameOrientation;
    fullscreen?: boolean;
    headerColor?: string;
    backgroundColor?: string;
    lobbyUrl?: string;
    apiBaseUrl?: string;
    botApiBaseUrl?: string;
    botUsername?: string;
    miniAppShortName?: string;
    saveKeys?: string[];
    saveKeyPrefixes?: string[];
    schemaVersion?: number;
    shareTemplates?: GameRegistryEntry['shareTemplates'];
    disableGestures?: boolean;
    autoBackToLobby?: boolean;
    enableBrowserToolbar?: boolean;
    onHydrate?: (restoredKeys: string[]) => void;
}
/** Minimal typed surface for official window.Telegram.WebApp (Bot API 6.0 - 9.x) */
export interface RawTelegramWebApp {
    initData?: string;
    initDataUnsafe?: {
        query_id?: string;
        user?: {
            id: number;
            first_name: string;
            last_name?: string;
            username?: string;
            language_code?: string;
            is_premium?: boolean;
            photo_url?: string;
        };
        start_param?: string;
        auth_date?: number;
        hash?: string;
    };
    version?: string;
    platform?: string;
    colorScheme?: 'light' | 'dark';
    themeParams?: Record<string, string>;
    isActive?: boolean;
    isExpanded?: boolean;
    isFullscreen?: boolean;
    isVerticalSwipesEnabled?: boolean;
    viewportHeight?: number;
    viewportStableHeight?: number;
    safeAreaInset?: Partial<SafeAreaInsets>;
    contentSafeAreaInset?: Partial<SafeAreaInsets>;
    isVersionAtLeast?: (ver: string) => boolean;
    ready?: () => void;
    expand?: () => void;
    close?: () => void;
    requestFullscreen?: () => void;
    exitFullscreen?: () => void;
    disableVerticalSwipes?: () => void;
    enableVerticalSwipes?: () => void;
    lockOrientation?: () => void;
    unlockOrientation?: () => void;
    enableClosingConfirmation?: () => void;
    disableClosingConfirmation?: () => void;
    setHeaderColor?: (color: string) => void;
    setBackgroundColor?: (color: string) => void;
    setBottomBarColor?: (color: string) => void;
    openTelegramLink?: (url: string) => void;
    openLink?: (url: string, opts?: {
        try_instant_view?: boolean;
    }) => void;
    shareMessage?: (msgId: string, cb?: (sent: boolean) => void) => void;
    onEvent?: (eventType: string, cb: (...args: any[]) => void) => void;
    offEvent?: (eventType: string, cb: (...args: any[]) => void) => void;
    BackButton?: {
        isVisible?: boolean;
        show: () => void;
        hide: () => void;
        onClick: (cb: () => void) => void;
        offClick: (cb: () => void) => void;
    };
    HapticFeedback?: {
        impactOccurred: (style: HapticImpactStyle) => void;
        notificationOccurred: (type: HapticNotificationType) => void;
        selectionChanged: () => void;
    };
    CloudStorage?: {
        setItem: (key: string, value: string, cb?: (err: unknown, stored?: boolean) => void) => void;
        getItem: (key: string, cb: (err: unknown, value?: string) => void) => void;
        getItems: (keys: string[], cb: (err: unknown, values?: Record<string, string>) => void) => void;
        removeItem: (key: string, cb?: (err: unknown, removed?: boolean) => void) => void;
        removeItems?: (keys: string[], cb?: (err: unknown, removed?: boolean) => void) => void;
        getKeys: (cb: (err: unknown, keys?: string[]) => void) => void;
    };
    DeviceStorage?: {
        setItem: (key: string, value: string, cb?: (err: unknown, stored?: boolean) => void) => void;
        getItem: (key: string, cb: (err: unknown, value?: string) => void) => void;
        removeItem: (key: string, cb?: (err: unknown, removed?: boolean) => void) => void;
    };
}
