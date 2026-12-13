afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('platform input and persistence', () => {
  it('owns a single touch, cancels on app hide and rejects late releases on WeChat', async () => {
    const callbacks: Record<string, (event?: object) => void> = {};
    const listen = (name: string) => (fn: () => void) => { callbacks[name] = fn; };
    vi.stubGlobal('GameGlobal', {});
    vi.stubGlobal('wx', {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
      createCanvas: () => ({}),
      onTouchStart: listen('down'), onTouchEnd: listen('up'),
      onTouchMove: listen('move'), onTouchCancel: listen('cancel'),
      onHide: listen('hide'), onShow: listen('show'),
      setStorageSync: vi.fn().mockImplementationOnce(() => { throw new Error('full'); }),
    });
    const { initPlatform } = await import('../src/platform/index');
    const platform = initPlatform();
    expect(platform.name).toEqual('wx');
    expect(platform.dpr()).toBe(2);
    expect(platform.writeStore('save', '{}')).toBe(false);
    expect(platform.writeStore('save', '{}')).toBe(true);
    const input: string[] = [];
    const visibility: boolean[] = [];
    platform.onPointer((kind, p) => input.push(kind + p.id));
    platform.onForegroundChange(value => visibility.push(value));
    const touches = (...ids: number[]) => ({ changedTouches: ids.map(identifier => ({ identifier, x: 22, y: 80 })) });
    callbacks.down(touches(1, 2));
    callbacks.move(touches(1, 2));
    callbacks.up(touches(2));
    callbacks.hide();
    callbacks.down(touches(3));
    callbacks.show();
    callbacks.up(touches(1));
    callbacks.down(touches(4));
    callbacks.cancel(touches());
    callbacks.down(touches(5));
    callbacks.up(touches(5));
    expect(input).toEqual(['down1', 'move1', 'cancel1', 'down4', 'cancel4', 'down5', 'up5']);
    expect(visibility).toEqual([true, false, true]);
  });

  it('keeps renderer sizing, pointer capture and page visibility independent on the Web', async () => {
    const canvas = Object.assign(new EventTarget(), {
      style: {}, width: 111, height: 222,
      getBoundingClientRect: () => ({ left: 135, top: 10 }),
    });
    const win = Object.assign(new EventTarget(), { innerWidth: 844, innerHeight: 390 });
    const doc = Object.assign(new EventTarget(), {
      hidden: false, body: { appendChild: vi.fn() }, createElement: () => canvas,
    });
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
    vi.stubGlobal('wx', { getSystemInfoSync: vi.fn() }); // WebView JS SDK, not a Mini Game
    const { initPlatform } = await import('../src/platform/index');
    const platform = initPlatform();
    expect(platform.name).toBe('browser');
    expect(platform.height()).toBeLessThanOrEqual(390);
    platform.onResize(() => {});
    win.dispatchEvent(new Event('resize'));
    expect([canvas.width, canvas.height]).toEqual([111, 222]);
    const input: string[] = [];
    const visibility: boolean[] = [];
    platform.onPointer((kind, pt) => input.push(kind + ' ' + pt.x + ',' + pt.y));
    platform.onForegroundChange(value => visibility.push(value));
    const pointer = (kind: string, button = 0) => Object.assign(new Event(kind), {
      isPrimary: true, button, pointerId: 1, clientX: 150, clientY: 20,
    });
    canvas.dispatchEvent(pointer('pointerdown', 2));
    canvas.dispatchEvent(pointer('pointerdown'));
    win.dispatchEvent(new Event('blur'));
    win.dispatchEvent(pointer('pointerup'));
    canvas.dispatchEvent(pointer('pointerdown'));
    canvas.dispatchEvent(pointer('lostpointercapture'));
    canvas.dispatchEvent(pointer('pointerdown'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('pagehide'));
    doc.hidden = false;
    win.dispatchEvent(new Event('pageshow'));
    expect(visibility).toEqual([true, false, true]);
    expect(input).toEqual(Array(3).fill(['down 15,10', 'cancel 15,10']).flat());
  });
});
