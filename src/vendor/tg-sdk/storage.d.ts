import type { PlatformCapabilities, RawTelegramWebApp, SaveEnvelope, SyncStatus } from './types';
export declare function fnv1aHex(input: string): string;
export declare function computeEnvelopeChecksum(data: Record<string, string>): string;
export declare function verifyEnvelope(env: unknown): env is SaveEnvelope;
export declare function reconcileEnvelopes(local: SaveEnvelope | null, remote: SaveEnvelope | null, localDirty: boolean): 'noop' | 'use_remote' | 'push_local';
export interface StorageManager {
    readonly namespacePrefix: string;
    get(key: string): string | null;
    set(key: string, value: string): boolean;
    remove(key: string): void;
    exportEnvelope(): SaveEnvelope;
    hydrate(timeoutMs?: number): Promise<{
        restoredKeys: string[];
        source: string;
    }>;
    flush(): Promise<boolean>;
    getStatus(): SyncStatus;
    dispose(): void;
}
export interface CreateStorageOptions {
    gameId: string;
    userId: number | null;
    inTelegram: boolean;
    initData: string;
    apiBaseUrl: string;
    schemaVersion: number;
    saveKeys: string[];
    saveKeyPrefixes?: string[];
    wa: RawTelegramWebApp | null;
    caps: PlatformCapabilities;
    localStore?: Storage | null;
    fetchImpl?: typeof fetch;
    onHydrate?: (restoredKeys: string[]) => void;
}
export declare function createStorageManager(opts: CreateStorageOptions): StorageManager;
