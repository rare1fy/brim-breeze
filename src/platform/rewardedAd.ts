declare const __BRIM_WX_REWARDED_AD_UNIT_ID__: string;

export type RewardedAdResult = 'completed' | 'cancelled' | 'unavailable' | 'failed';

declare global {
  interface Window {
    /** Host SDK bridge. Resolve 'completed' only on the provider's earned-reward event after full viewing. */
    __BRIM_REWARDED_AD__?: (signal: AbortSignal) => Promise<RewardedAdResult>;
  }
}

const MAX_WATCH_MS = 180_000;
let busy = false;

/** Check configuration only. SDK errors or missing inventory must never trigger a fallback reward. */
export function hasRewardedAdProvider(): boolean {
  return typeof __BRIM_WX_REWARDED_AD_UNIT_ID__ === 'string'
    ? !!__BRIM_WX_REWARDED_AD_UNIT_ID__
    : typeof window !== 'undefined' && typeof window.__BRIM_REWARDED_AD__ === 'function';
}

async function showWeChat(adUnitId: string): Promise<RewardedAdResult> {
  if (!adUnitId || typeof wx === 'undefined' || !wx?.createRewardedVideoAd) return 'unavailable';

  // Isolate each request so that a late close from an earlier video cannot release a second cell.
  const ad = wx.createRewardedVideoAd({ adUnitId, multiton: true, disableFallbackSharePage: true });
  if (!ad) return 'unavailable';

  let active = true;
  let shown = false;
  let finish!: (result: RewardedAdResult) => void;
  const result = new Promise<RewardedAdResult>(resolve => {
    finish = value => {
      if (!active) return;
      active = false;
      resolve(value);
    };
  });
  const onError = () => finish('failed');
  const onClose = (res?: { isEnded?: boolean }) =>
    finish(shown && res?.isEnded === true ? 'completed' : 'cancelled');
  let timer = setTimeout(onError, 15_000);

  async function start(): Promise<void> {
    try {
      await ad.show();
    } catch {
      if (!active) return;
      await ad.load();
      if (!active) return;
      await ad.show();
    }
    if (!active) return;
    shown = true;
    clearTimeout(timer);
    timer = setTimeout(onError, MAX_WATCH_MS);
  }

  try {
    ad.onError(onError);
    ad.onClose(onClose);
    start().catch(onError);
    return await result;
  } finally {
    active = false;
    clearTimeout(timer);
    // Older SDKs can omit teardown methods or invalidate an instance on close.
    // A cleanup failure must not revoke a reward already earned by the player.
    try { ad.offClose?.(onClose); } catch { /* already detached */ }
    try { ad.offError?.(onError); } catch { /* already detached */ }
    try { ad.destroy?.(); } catch { /* already disposed */ }
  }
}

async function showWeb(): Promise<RewardedAdResult> {
  if (typeof window === 'undefined' || !window.__BRIM_REWARDED_AD__) return 'unavailable';
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<RewardedAdResult>(resolve => {
    timer = setTimeout(() => resolve('failed'), MAX_WATCH_MS);
  });
  try {
    const result = await Promise.race([window.__BRIM_REWARDED_AD__(controller.signal), timeout]);
    return result === 'completed' || result === 'cancelled' || result === 'unavailable' ? result : 'failed';
  } finally {
    clearTimeout(timer!);
    controller.abort();
  }
}

/** Never share a pending reward across taps. Missing providers and timeouts leave the obstacle in place. */
export async function showRewardedAd(): Promise<RewardedAdResult> {
  if (busy) return 'unavailable';
  busy = true;
  try {
    return typeof __BRIM_WX_REWARDED_AD_UNIT_ID__ === 'string'
      ? await showWeChat(__BRIM_WX_REWARDED_AD_UNIT_ID__)
      : await showWeb();
  } catch {
    return 'failed';
  } finally {
    busy = false;
  }
}
