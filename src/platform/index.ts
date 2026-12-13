// Platform abstraction wrapping pxui's browser / WeChat / Douyin platform layer.
// Enforces a sleek mobile-first 9:19 portrait phone stage on desktop monitors (and full-bleed on mobile & WeChat),
// keeping pointer coordinates, DPR scaling, and camera framing 100% consistent across all devices.
import { createPlatform, type PxPlatform, type PxPointerEvent } from 'pxui/platform/index.js';

export const G: any = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
export const HAS_DOM: boolean =
  typeof document !== 'undefined' &&
  typeof document.createElement === 'function' &&
  !(typeof wx !== 'undefined' && wx?.createCanvas) &&
  !(typeof tt !== 'undefined' && tt?.createCanvas);

export type VibeLevel = 'light' | 'medium' | 'heavy';

export interface SafeArea {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PlatformPointerEvent extends PxPointerEvent {
  pointerType?: string;
}

export interface Platform {
  readonly raw: PxPlatform;
  readonly name: 'browser' | 'wx' | 'tt';
  readonly canvas: HTMLCanvasElement;
  width(): number;
  height(): number;
  dpr(): number;
  now(): number;
  raf(cb: (t: number) => void): number;
  onResize(fn: (w: number, h: number, dpr: number) => void): void;
  onForegroundChange(fn: (active: boolean) => void): void;
  onPointer(fn: (type: 'down' | 'move' | 'up' | 'cancel', pt: PlatformPointerEvent) => void): void;
  onKey(fn: (type: 'down' | 'up', code: string) => void): void;
  vibrate(level: VibeLevel): void;
  safeArea(): SafeArea;
  readStore(key: string): string | null;
  writeStore(key: string, val: string): boolean;
}

export function makeCanvas(w: number, h: number): any {
  let c: any;
  const mini =
    typeof tt !== 'undefined' && tt?.createCanvas
      ? tt
      : typeof wx !== 'undefined' && wx?.createCanvas
        ? wx
        : null;
  if (mini && G.canvas) c = mini.createCanvas();
  else if (typeof document !== 'undefined' && document.createElement) c = document.createElement('canvas');
  else if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
  else throw new Error('No 2D canvas factory available');
  c.width = w;
  c.height = h;
  return c;
}

export const VIBE = { on: true };
let lastVibe = 0;

export function initPlatform(): Platform {
  const raw = createPlatform({ autoSize: false });
  const canvas = raw.createCanvas();
  const mini = raw.name === 'wx' ? wx : raw.name === 'tt' ? tt : null;
  let foreground = !HAS_DOM || !document.hidden;
  const listeners = new Set<(active: boolean) => void>();
  const setForeground = (active: boolean) => {
    if (active === foreground) return;
    foreground = active;
    for (const fn of listeners) fn(active);
  };
  if (mini) {
    mini.onHide?.(() => setForeground(false));
    mini.onShow?.(() => setForeground(true));
  } else if (HAS_DOM) {
    document.addEventListener('visibilitychange', () => setForeground(!document.hidden));
    window.addEventListener('pagehide', () => setForeground(false));
    window.addEventListener('pageshow', () => setForeground(!document.hidden));
  }

  let cssW = raw.canvasSize().w;
  let cssH = raw.canvasSize().h;

  // Mobile-first portrait phone stage on desktop monitors; full-bleed on phones & portrait viewports
  const fitPortraitStage = () => {
    if (!HAS_DOM || typeof window === 'undefined' || !canvas.style) {
      const sz = raw.canvasSize();
      cssW = sz.w;
      cssH = sz.h;
      return;
    }
    const vv = window.visualViewport;
    const vw = Math.round(vv?.width || window.innerWidth);
    const vh = Math.round(vv?.height || window.innerHeight);

    // When opened on a wide desktop screen, frame cleanly as a sleek centered mobile portrait phone viewport!
    // Note: WebGL drawing buffer size (`canvas.width/height`) is owned SOLELY by `renderer.setSize(w, h, false)`!
    if (vw > vh * 0.68) {
      // A short or landscape viewport must still expose the hand and tool dock.
      const targetH = Math.max(2, Math.min(vh - 20, 920));
      const targetW = Math.max(2, Math.min(vw - 24, 448, Math.round(targetH * 0.485)));
      cssW = targetW;
      cssH = targetH;
      canvas.style.position = 'fixed';
      canvas.style.left = '50%';
      canvas.style.top = '50%';
      canvas.style.transform = 'translate(-50%, -50%)';
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.style.borderRadius = '28px';
      canvas.style.boxShadow =
        '0 22px 64px rgba(72, 118, 126, 0.28), 0 0 0 4px rgba(255, 251, 242, 0.94), 0 0 0 6px rgba(196, 166, 128, 0.36)';
      canvas.style.imageRendering = 'auto';
      canvas.style.touchAction = 'none';
    } else {
      cssW = vw;
      cssH = vh;
      canvas.style.position = 'fixed';
      canvas.style.left = '0';
      canvas.style.top = '0';
      canvas.style.transform = 'none';
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.style.borderRadius = '0';
      canvas.style.boxShadow = 'none';
      canvas.style.imageRendering = 'auto';
      canvas.style.touchAction = 'none';
    }
  };

  fitPortraitStage();

  // Prevent iOS Safari / Android Chrome / WeChat browser pull-to-refresh & scroll gestures from canceling touch drags!
  if (HAS_DOM && typeof window !== 'undefined') {
    const blockTouchScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    canvas.addEventListener('touchstart', blockTouchScroll, { passive: false });
    canvas.addEventListener('touchmove', blockTouchScroll, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  let cachedSafe: SafeArea | null = null;

  const plat: Platform = {
    raw,
    name: raw.name,
    canvas,
    width: () => cssW,
    height: () => cssH,
    dpr: () =>
      HAS_DOM && typeof window !== 'undefined'
        ? Math.min(2, Math.max(1, window.devicePixelRatio || 1))
        : Math.min(2, Math.max(1, raw.dpr())),
    now: () => raw.now(),
    raf: (cb) => raw.raf(cb),
    onForegroundChange(fn) {
      listeners.add(fn);
      fn(foreground);
    },
    onResize: (fn) => {
      const fire = () => {
        cachedSafe = null;
        fitPortraitStage();
        fn(cssW, cssH, plat.dpr());
      };
      if (HAS_DOM && typeof window !== 'undefined') {
        // Own browser resize directly (avoid pxui's raw.onResize clobbering portrait stage canvas.width/style!)
        window.addEventListener('resize', fire);
        window.addEventListener('orientationchange', () => setTimeout(fire, 60));
        window.visualViewport?.addEventListener('resize', fire);
      } else {
        raw.onResize(fire);
      }
    },
    onPointer: (fn) => {
      // A second finger cannot steal an active tray, let go of it or trigger a tool.
      let active: PlatformPointerEvent | null = null;
      const cancel = () => {
        if (!active) return;
        const pt = active;
        active = null;
        fn('cancel', { ...pt, type: 'cancel' });
      };
      listeners.add(visible => { if (!visible) cancel(); });
      if (!HAS_DOM || typeof window === 'undefined') {
        raw.onPointer((ev) => {
          if (!foreground) return;
          if (ev.type === 'cancel' && ev.id === -1) return cancel();
          if (ev.type === 'down' ? active !== null : ev.id !== active?.id) return;
          const pt = { ...ev, pointerType: 'touch' };
          active = ev.type === 'down' || ev.type === 'move' ? pt : null;
          fn(ev.type, pt);
          return true;
        });
        return;
      }

      // Rock-solid single-finger pointer capture for desktop mouse + mobile touch (iOS Safari / Android Chrome / WeChat)
      const toEv = (e: PointerEvent, type: 'down' | 'move' | 'up' | 'cancel'): PlatformPointerEvent => {
        const r = canvas.getBoundingClientRect();
        return {
          type,
          id: e.pointerId,
          x: e.clientX - r.left,
          y: e.clientY - r.top,
          raw: e,
          pointerType: e.pointerType || 'mouse',
        };
      };

      const onDown = (e: PointerEvent) => {
        if (!foreground || e.button !== 0 || !e.isPrimary || active) return;
        active = toEv(e, 'down');
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* best effort */
        }
        if (e.cancelable) e.preventDefault();
        fn('down', active);
      };
      const onMove = (e: PointerEvent) => {
        if (!foreground || (active ? e.pointerId !== active.id : e.pointerType !== 'mouse')) return;
        const pt = toEv(e, 'move');
        if (active) {
          active = pt;
          if (e.cancelable) e.preventDefault();
        }
        fn('move', pt);
      };
      const onEnd = (type: 'up' | 'cancel') => (e: PointerEvent) => {
        if (active?.id !== e.pointerId) return;
        active = null;
        try {
          if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        } catch {
          /* best effort */
        }
        if (e.cancelable) e.preventDefault();
        fn(type, toEv(e, type));
      };

      canvas.addEventListener('pointerdown', onDown, { passive: false });
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onEnd('up'), { passive: false });
      window.addEventListener('pointercancel', onEnd('cancel'), { passive: false });
      canvas.addEventListener('lostpointercapture', e => { if (active?.id === e.pointerId) cancel(); });
      window.addEventListener('blur', cancel);
    },
    onKey: (fn) => {
      if (HAS_DOM && typeof window !== 'undefined') {
        window.addEventListener('keydown', (e) => {
          if (foreground && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) fn('down', e.code);
        });
        window.addEventListener('keyup', (e) => fn('up', e.code));
      }
    },
    vibrate: (level: VibeLevel) => {
      if (!VIBE.on || !foreground) return;
      try {
        if (mini?.vibrateShort) {
          mini.vibrateShort({ type: level });
          return;
        }
        const now = raw.now();
        if (now - lastVibe < 35) return;
        lastVibe = now;
        const nav: any = G.navigator;
        if (nav && typeof nav.vibrate === 'function') {
          nav.vibrate(level === 'heavy' ? 45 : level === 'medium' ? 22 : 12);
        }
      } catch {
        /* best effort */
      }
    },
    safeArea: () => {
      if (cachedSafe) return cachedSafe;
      try {
        const base = raw.safeArea();
        let top = base.top || 0;
        if (mini?.getMenuButtonBoundingClientRect) {
          const menu = mini.getMenuButtonBoundingClientRect();
          if (menu?.bottom) top = Math.max(top, menu.bottom + 4);
        }
        cachedSafe = { top, bottom: base.bottom || 0, left: base.left || 0, right: base.right || 0 };
        return cachedSafe;
      } catch {
        return { top: 0, bottom: 0, left: 0, right: 0 };
      }
    },
    readStore: (key: string) => {
      try {
        if (mini?.getStorageSync) {
          const v = mini.getStorageSync(key);
          return v ? String(v) : null;
        }
        if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
      } catch {
        /* ignore */
      }
      return null;
    },
    writeStore: (key: string, val: string) => {
      try {
        if (mini?.setStorageSync) {
          mini.setStorageSync(key, val);
          return true;
        }
        if (typeof localStorage === 'undefined') return false;
        localStorage.setItem(key, val);
        return true;
      } catch {
        return false;
      }
    },
  };

  return plat;
}
