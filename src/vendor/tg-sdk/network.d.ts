export interface NetworkController {
    isOnline(): boolean;
    onStatusChange(fn: (online: boolean) => void): () => void;
    retryWithBackoff<T>(fn: () => Promise<T>, opts?: {
        retries?: number;
        baseMs?: number;
    }): Promise<T>;
    showToast(message: string, durationMs?: number): void;
    showLoadError(message: string, opts?: {
        onRetry?: () => void;
        onBackToLobby?: () => void;
    }): void;
    dispose(): void;
}
export declare function createNetworkController(): NetworkController;
