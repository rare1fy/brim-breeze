import { hasRewardedAdProvider, showRewardedAd } from '../src/platform/rewardedAd';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setupWeChat(adUnitId = 'adunit-test') {
  const ad = {
    onClose: vi.fn(),
    offClose: vi.fn(),
    onError: vi.fn(),
    offError: vi.fn(),
    load: vi.fn().mockResolvedValue(undefined),
    show: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn(),
  };
  vi.stubGlobal('__BRIM_WX_REWARDED_AD_UNIT_ID__', adUnitId);
  vi.stubGlobal('wx', { createRewardedVideoAd: vi.fn(() => ad) });
  return ad;
}

describe('rewarded ad gate', () => {
  it('does not simulate success or fall back to another provider when unconfigured', async () => {
    vi.stubGlobal('window', {});
    expect(hasRewardedAdProvider()).toBe(false);
    expect(await showRewardedAd()).toBe('unavailable');
    setupWeChat('');
    vi.stubGlobal('window', { __BRIM_REWARDED_AD__: async () => 'completed' });
    expect(hasRewardedAdProvider()).toBe(false);
    expect(await showRewardedAd()).toBe('unavailable');
    expect(wx.createRewardedVideoAd).not.toHaveBeenCalled();
    vi.stubGlobal('__BRIM_WX_REWARDED_AD_UNIT_ID__', 'adunit-test');
    vi.stubGlobal('wx', {});
    expect(hasRewardedAdProvider()).toBe(true);
    expect(await showRewardedAd()).toBe('unavailable');
  });

  it('accepts only an explicit Web reward and rejects simultaneous requests', async () => {
    const provider = vi.fn().mockResolvedValueOnce('completed').mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('no inventory'));
    vi.stubGlobal('window', { __BRIM_REWARDED_AD__: provider });
    expect(hasRewardedAdProvider()).toBe(true);
    const first = showRewardedAd();
    expect(await showRewardedAd()).toBe('unavailable');
    expect(await first).toBe('completed');
    expect(provider).toHaveBeenCalledTimes(1);
    expect(await showRewardedAd()).toBe('failed');
    expect(await showRewardedAd()).toBe('failed');
  });

  it('aborts a stalled Web provider and ignores its subsequent completion', async () => {
    vi.useFakeTimers();
    const provider = vi.fn(() => new Promise(resolve => setTimeout(() => resolve('completed'), 190_000)));
    vi.stubGlobal('window', { __BRIM_REWARDED_AD__: provider });
    const result = showRewardedAd();
    await vi.runAllTimersAsync();
    expect(await result).toBe('failed');
    expect(provider).toHaveBeenCalledWith(expect.objectContaining({ aborted: true }));
  });

  it.each([
    [undefined, 'cancelled'], [{ isEnded: false }, 'cancelled'],
    [{ isEnded: 1 }, 'cancelled'], [{ isEnded: true }, 'completed'],
  ] as const)('verifies WeChat close data %j and detaches both listeners', async (res, expected) => {
    const ad = setupWeChat();
    const result = showRewardedAd();
    await Promise.resolve();
    const close = ad.onClose.mock.calls[0][0];
    close(res);
    close({ isEnded: true });
    expect(await result).toBe(expected);
    expect(ad.offClose).toHaveBeenCalledWith(close);
    expect(ad.offError).toHaveBeenCalledWith(ad.onError.mock.calls[0][0]);
    expect(ad.destroy).toHaveBeenCalledTimes(1);
  });

  it('handles SDK error before close and ignores late callbacks from that video', async () => {
    const ad = setupWeChat();
    const first = showRewardedAd();
    ad.onError.mock.calls[0][0]();
    expect(await first).toBe('failed');
    const second = showRewardedAd();
    await Promise.resolve();
    ad.onClose.mock.calls[0][0]({ isEnded: true });
    ad.onClose.mock.calls[1][0]({ isEnded: false });
    expect(await second).toBe('cancelled');
  });

  it('preserves a verified reward when the host disposes the video on close', async () => {
    const ad = setupWeChat();
    ad.offClose.mockImplementation(() => { throw new Error('already detached'); });
    ad.destroy.mockImplementation(() => { throw new Error('already disposed'); });
    const result = showRewardedAd();
    await Promise.resolve();
    ad.onClose.mock.calls[0][0]({ isEnded: true });
    expect(await result).toBe('completed');
    expect(ad.offError).toHaveBeenCalledOnce();
    expect(ad.destroy).toHaveBeenCalledOnce();
  });

  it('retries one unloaded WeChat video and fails closed without its close callback', async () => {
    vi.useFakeTimers();
    const ad = setupWeChat();
    ad.show.mockRejectedValueOnce(new Error('not loaded'));
    const result = showRewardedAd();
    await vi.runAllTimersAsync();
    expect(await result).toBe('failed');
    expect(ad.load).toHaveBeenCalledOnce();
    expect(ad.show).toHaveBeenCalledTimes(2);
    expect(ad.destroy).toHaveBeenCalledOnce();
  });
});
