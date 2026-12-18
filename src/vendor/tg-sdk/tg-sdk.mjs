// packages/tg-sdk/src/backButton.ts
function createBackButtonController(wa, caps, opts) {
  const stack = [];
  let gameHandler = null;
  const syncVisibility = () => {
    if (!caps.supportsBackButton || !wa?.BackButton) return;
    const shouldShow = opts.showAtRoot || stack.length > 0 || Boolean(gameHandler);
    try {
      if (shouldShow) wa.BackButton.show();
      else wa.BackButton.hide();
    } catch {
    }
  };
  const trigger = () => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const layer = stack[i];
      try {
        const consumed = layer.onBack();
        if (consumed !== false) {
          syncVisibility();
          return true;
        }
      } catch {
      }
    }
    if (gameHandler) {
      try {
        if (gameHandler()) {
          syncVisibility();
          return true;
        }
      } catch {
      }
    }
    if (opts.onFallbackToLobby) {
      opts.onFallbackToLobby();
      return true;
    }
    return false;
  };
  const onNativeClick = () => {
    trigger();
  };
  if (caps.supportsBackButton && wa?.BackButton) {
    try {
      wa.BackButton.onClick(onNativeClick);
    } catch {
    }
  }
  syncVisibility();
  return {
    push(id, onBack) {
      const idx = stack.findIndex((l) => l.id === id);
      if (idx >= 0) stack.splice(idx, 1);
      stack.push({ id, onBack });
      syncVisibility();
      return () => {
        const cur = stack.findIndex((l) => l.id === id);
        if (cur >= 0) stack.splice(cur, 1);
        syncVisibility();
      };
    },
    remove(id) {
      const cur = stack.findIndex((l) => l.id === id);
      if (cur >= 0) stack.splice(cur, 1);
      syncVisibility();
    },
    setGameHandler(handler) {
      gameHandler = handler;
      syncVisibility();
    },
    trigger,
    syncVisibility,
    dispose() {
      stack.length = 0;
      gameHandler = null;
      if (caps.supportsBackButton && wa?.BackButton) {
        try {
          wa.BackButton.offClick(onNativeClick);
          wa.BackButton.hide();
        } catch {
        }
      }
    }
  };
}

// packages/tg-sdk/src/env.ts
function getRawWebApp() {
  try {
    const g = globalThis;
    const wa = g.Telegram?.WebApp;
    return wa && typeof wa === "object" ? wa : null;
  } catch {
    return null;
  }
}
function compareVersions(a, b) {
  const pa = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}
function isVersionAtLeast(wa, target) {
  if (!wa) return false;
  try {
    if (typeof wa.isVersionAtLeast === "function") {
      return Boolean(wa.isVersionAtLeast(target));
    }
  } catch {
  }
  return compareVersions(wa.version || "0", target) >= 0;
}
function isInTelegramContext(wa = getRawWebApp()) {
  if (!wa) return false;
  if (typeof wa.initData === "string" && wa.initData.length > 0) return true;
  if (wa.platform && wa.platform !== "unknown") return true;
  try {
    if (typeof window !== "undefined") {
      const w = window;
      if (w.TelegramWebviewProxy || w.TelegramWebview) return true;
      const hash = window.location?.hash || "";
      const search = window.location?.search || "";
      if (hash.includes("tgWebAppData") || hash.includes("tgWebAppVersion") || search.includes("tgWebAppStartParam")) {
        return true;
      }
      if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("__telegram__initParams")) {
        return true;
      }
    }
  } catch {
  }
  return false;
}
function detectLowEndAndroid() {
  try {
    const nav = typeof navigator !== "undefined" ? navigator : null;
    if (!nav) return false;
    const ua = nav.userAgent || "";
    if (!/Android/i.test(ua)) return false;
    const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 4;
    const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 4;
    if (mem <= 3 || cores <= 4) return true;
    const androidVer = /Android\s+(\d+)/i.exec(ua);
    if (androidVer && parseInt(androidVer[1], 10) <= 10) return true;
    return false;
  } catch {
    return false;
  }
}
function detectCapabilities(wa = getRawWebApp()) {
  const inTelegram = isInTelegramContext(wa);
  const platform = inTelegram && wa?.platform || "web";
  const version = inTelegram && wa?.version || "0.0";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isIOS = platform === "ios" || /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = platform === "android" || /Android/i.test(ua);
  const isDesktop = platform === "tdesktop" || platform === "macos" || platform === "web" || platform === "weba" || platform === "webk" || !isIOS && !isAndroid;
  const isMobile = platform === "ios" || platform === "android" || isIOS || isAndroid || typeof navigator !== "undefined" && navigator.maxTouchPoints > 1 && typeof screen !== "undefined" && Math.min(screen.width, screen.height) < 900;
  const isLowEndAndroid = detectLowEndAndroid();
  const recommendedMaxDpr = isLowEndAndroid ? 1.5 : isMobile ? 2 : 2;
  return {
    inTelegram,
    platform,
    version,
    isMobile,
    isIOS,
    isAndroid,
    isDesktop,
    isLowEndAndroid,
    recommendedMaxDpr,
    supportsReadyExpand: inTelegram && typeof wa?.ready === "function",
    supportsBackButton: inTelegram && Boolean(wa?.BackButton) && isVersionAtLeast(wa, "6.1"),
    supportsHaptics: inTelegram && Boolean(wa?.HapticFeedback) && isVersionAtLeast(wa, "6.1"),
    supportsCloudStorage: inTelegram && Boolean(wa?.CloudStorage) && isVersionAtLeast(wa, "6.9"),
    supportsDeviceStorage: inTelegram && Boolean(wa?.DeviceStorage) && isVersionAtLeast(wa, "9.0"),
    supportsVerticalSwipeLock: inTelegram && typeof wa?.disableVerticalSwipes === "function" && isVersionAtLeast(wa, "7.7"),
    supportsFullscreen: inTelegram && typeof wa?.requestFullscreen === "function" && isVersionAtLeast(wa, "8.0"),
    supportsSafeArea: inTelegram && (Boolean(wa?.safeAreaInset) || Boolean(wa?.contentSafeAreaInset)) && isVersionAtLeast(wa, "8.0"),
    supportsOrientationLock: inTelegram && typeof wa?.lockOrientation === "function" && isVersionAtLeast(wa, "8.0"),
    supportsActivatedEvents: inTelegram && isVersionAtLeast(wa, "8.0"),
    supportsShareMessage: inTelegram && typeof wa?.shareMessage === "function" && isVersionAtLeast(wa, "8.0")
  };
}
function extractTelegramUser(wa = getRawWebApp()) {
  const u = wa?.initDataUnsafe?.user;
  if (!u || typeof u.id !== "number") return null;
  return {
    id: u.id,
    firstName: String(u.first_name || "Player"),
    lastName: u.last_name ? String(u.last_name) : void 0,
    username: u.username ? String(u.username) : void 0,
    languageCode: u.language_code ? String(u.language_code) : void 0,
    isPremium: Boolean(u.is_premium),
    photoUrl: u.photo_url ? String(u.photo_url) : void 0
  };
}
function readRawInitData(wa = getRawWebApp()) {
  if (wa && typeof wa.initData === "string" && wa.initData.length > 0) {
    return wa.initData;
  }
  try {
    if (typeof sessionStorage !== "undefined") {
      const saved = sessionStorage.getItem("__sp_tg_init_data");
      if (saved) return saved;
    }
  } catch {
  }
  return "";
}
function ensureTelegramScriptLoaded(timeoutMs = 1500) {
  const existing = getRawWebApp();
  if (existing) return Promise.resolve(existing);
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(null);
  }
  const w = window;
  const hash = window.location?.hash || "";
  const search = window.location?.search || "";
  let hasSessionParams = false;
  try {
    hasSessionParams = Boolean(sessionStorage.getItem("__telegram__initParams") || sessionStorage.getItem("__sp_tg_hash"));
  } catch {
    hasSessionParams = false;
  }
  const looksLikeTelegram = Boolean(w.TelegramWebviewProxy) || Boolean(w.TelegramWebview) || hash.includes("tgWebAppData") || hash.includes("tgWebAppVersion") || search.includes("tgWebAppStartParam") || hasSessionParams;
  if (!looksLikeTelegram) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(getRawWebApp());
    };
    const timer = setTimeout(finish, timeoutMs);
    const prev = document.querySelector('script[data-tg-sdk="official"]');
    if (prev) {
      prev.addEventListener("load", () => {
        clearTimeout(timer);
        finish();
      }, { once: true });
      prev.addEventListener("error", () => {
        clearTimeout(timer);
        finish();
      }, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.dataset.tgSdk = "official";
    script.onload = () => {
      clearTimeout(timer);
      finish();
    };
    script.onerror = () => {
      clearTimeout(timer);
      finish();
    };
    document.head.appendChild(script);
  });
}

// packages/tg-sdk/src/haptics.ts
function createHapticsController(wa, caps) {
  let enabled = true;
  let lastAt = 0;
  const canPulse = (minGapMs = 35) => {
    if (!enabled) return false;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - lastAt < minGapMs) return false;
    lastAt = now;
    return true;
  };
  const fallbackVibrate = (ms) => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms);
      }
    } catch {
    }
  };
  return {
    get enabled() {
      return enabled;
    },
    set enabled(v) {
      enabled = Boolean(v);
    },
    impact(style = "light") {
      if (!canPulse()) return;
      if (caps.supportsHaptics && wa?.HapticFeedback?.impactOccurred) {
        try {
          wa.HapticFeedback.impactOccurred(style);
          return;
        } catch {
        }
      }
      const ms = style === "heavy" || style === "rigid" ? 35 : style === "medium" ? 18 : 10;
      fallbackVibrate(ms);
    },
    notification(type) {
      if (!canPulse(60)) return;
      if (caps.supportsHaptics && wa?.HapticFeedback?.notificationOccurred) {
        try {
          wa.HapticFeedback.notificationOccurred(type);
          return;
        } catch {
        }
      }
      fallbackVibrate(type === "error" ? 45 : 22);
    },
    selection() {
      if (!canPulse(28)) return;
      if (caps.supportsHaptics && wa?.HapticFeedback?.selectionChanged) {
        try {
          wa.HapticFeedback.selectionChanged();
          return;
        } catch {
        }
      }
      fallbackVibrate(8);
    },
    vibrateMs(ms) {
      const style = ms >= 28 ? "heavy" : ms >= 14 ? "medium" : "light";
      this.impact(style);
    }
  };
}

// packages/tg-sdk/src/lifecycle.ts
function createLifecycleController(wa, caps) {
  let active = (typeof document === "undefined" || !document.hidden) && wa?.isActive !== false;
  const listeners = /* @__PURE__ */ new Set();
  const audioControllers = /* @__PURE__ */ new Set();
  const setActive = (next) => {
    if (next === active) return;
    active = next;
    for (const audio of audioControllers) {
      try {
        if (next) audio.resume();
        else audio.suspend();
      } catch {
      }
    }
    for (const fn of listeners) {
      try {
        fn(next);
      } catch {
      }
    }
  };
  const onVisibility = () => setActive(!document.hidden && wa?.isActive !== false);
  const onPageHide = () => setActive(false);
  const onPageShow = () => setActive(!document.hidden && wa?.isActive !== false);
  const onTgActivated = () => setActive(!document.hidden);
  const onTgDeactivated = () => setActive(false);
  const onUserGesture = () => {
    if (!active) return;
    for (const audio of audioControllers) {
      try {
        audio.resume();
      } catch {
      }
    }
  };
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onVisibility);
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("pointerdown", onUserGesture, { passive: true, capture: true });
    window.addEventListener("touchend", onUserGesture, { passive: true, capture: true });
  }
  if (caps.inTelegram && wa?.onEvent) {
    try {
      wa.onEvent("activated", onTgActivated);
      wa.onEvent("deactivated", onTgDeactivated);
    } catch {
    }
  }
  return {
    isActive: () => active,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    registerAudio(ctrl) {
      audioControllers.add(ctrl);
      return () => audioControllers.delete(ctrl);
    },
    dispose() {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("pointerdown", onUserGesture, true);
        window.removeEventListener("touchend", onUserGesture, true);
      }
      if (caps.inTelegram && wa?.offEvent) {
        try {
          wa.offEvent("activated", onTgActivated);
          wa.offEvent("deactivated", onTgDeactivated);
        } catch {
        }
      }
      listeners.clear();
      audioControllers.clear();
    }
  };
}

// packages/tg-sdk/src/lobbyBridge.ts
var RECENT_KEY_PREFIX = "sp_recent_plays_v1:";
var CTX_HASH_KEY = "__sp_tg_hash";
var CTX_INIT_DATA_KEY = "__sp_tg_init_data";
var CTX_CONFIG_KEY = "__sp_tg_platform_cfg";
function captureLaunchHash() {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") return;
  try {
    if (window.location.hash && window.location.hash.includes("tgWebApp")) {
      sessionStorage.setItem(CTX_HASH_KEY, window.location.hash);
    }
    const rawInit = window.Telegram?.WebApp?.initData;
    if (typeof rawInit === "string" && rawInit.length > 0) {
      sessionStorage.setItem(CTX_INIT_DATA_KEY, rawInit);
    }
  } catch {
  }
}
function getPreservedHash() {
  if (typeof window === "undefined") return "";
  if (window.location.hash && window.location.hash.includes("tgWebApp")) {
    return window.location.hash;
  }
  try {
    return sessionStorage.getItem(CTX_HASH_KEY) || "";
  } catch {
    return "";
  }
}
function savePlatformRuntimeConfig(cfg) {
  if (typeof sessionStorage === "undefined") return;
  try {
    const prev = readPlatformRuntimeConfig();
    sessionStorage.setItem(CTX_CONFIG_KEY, JSON.stringify({ ...prev, ...cfg }));
  } catch {
  }
}
function readPlatformRuntimeConfig() {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(CTX_CONFIG_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function recentKey(userId) {
  return `${RECENT_KEY_PREFIX}${userId || "local"}`;
}
function readRecentPlays(userId) {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(recentKey(userId));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => Boolean(x && typeof x.gameId === "string")).sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0));
  } catch {
    return [];
  }
}
function recordRecentPlay(userId, gameId, summary) {
  if (typeof localStorage === "undefined" || !gameId || gameId === "lobby") return [];
  const list = readRecentPlays(userId);
  const existing = list.find((e) => e.gameId === gameId);
  const now = Date.now();
  const next = existing ? {
    gameId,
    lastPlayedAt: now,
    playCount: (existing.playCount || 0) + 1,
    summary: summary ?? existing.summary
  } : { gameId, lastPlayedAt: now, playCount: 1, summary };
  const merged = [next, ...list.filter((e) => e.gameId !== gameId)].slice(0, 12);
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(merged));
  } catch {
  }
  return merged;
}
function buildLobbyNavigationUrl(opts) {
  const saved = readPlatformRuntimeConfig();
  const base = opts.lobbyUrl || saved.lobbyUrl || "../../index.html";
  const resolved = typeof location !== "undefined" ? new URL(base, location.href) : new URL("https://example.com/");
  resolved.searchParams.set("from", "game");
  if (opts.fromGameId) resolved.searchParams.set("last", opts.fromGameId);
  const hash = getPreservedHash();
  if (hash) resolved.hash = hash.replace(/^#/, "");
  return resolved.toString();
}
function buildGameNavigationUrl(opts) {
  const resolved = typeof location !== "undefined" ? new URL(opts.entryPath, location.href) : new URL(`https://example.com/${opts.entryPath}`);
  resolved.searchParams.set("from", opts.source);
  if (opts.ref) resolved.searchParams.set("ref", opts.ref);
  if (opts.channel) resolved.searchParams.set("channel", opts.channel);
  if (opts.challengeId) resolved.searchParams.set("challenge", opts.challengeId);
  if (opts.lang) resolved.searchParams.set("lang", opts.lang);
  const hash = getPreservedHash();
  if (hash) resolved.hash = hash.replace(/^#/, "");
  return resolved.toString();
}
function mountStandaloneBrowserBar(opts) {
  if (!opts.enabled || opts.caps.inTelegram || typeof document === "undefined" || !document.body?.appendChild || typeof location === "undefined") {
    return () => {
    };
  }
  const fromParam = new URLSearchParams(location.search || "").get("from");
  if (fromParam !== "lobby" && fromParam !== "direct") return () => {
  };
  const bar = document.createElement("div");
  bar.id = "__sp_browser_bar";
  bar.setAttribute("aria-label", "Arcade navigation");
  bar.style.cssText = "position:fixed;top:calc(var(--tg-safe-top, 0px) + 8px);left:10px;z-index:2147483630;display:flex;align-items:center;gap:6px;pointer-events:auto;";
  const mkBtn = (label, title, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.title = title;
    b.style.cssText = "height:30px;padding:0 11px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#f8fafc;font:600 12px/1 system-ui,-apple-system,Segoe UI,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.24);";
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  };
  bar.appendChild(mkBtn("\u2190 Arcade", "Back to Game Lobby", opts.onBack));
  bar.appendChild(mkBtn("Share", `Share ${opts.gameTitle}`, opts.onShare));
  document.body.appendChild(bar);
  return () => bar.remove();
}

// packages/tg-sdk/src/network.ts
function createNetworkController() {
  let online = typeof navigator !== "undefined" ? navigator.onLine !== false : true;
  const listeners = /* @__PURE__ */ new Set();
  let toastTimer = null;
  const setOnline = (next) => {
    if (next === online) return;
    online = next;
    for (const fn of listeners) {
      try {
        fn(next);
      } catch {
      }
    }
    if (!next) showToast("Offline mode \u2014 your progress is saved locally.", 3200);
    else showToast("Back online \u2014 syncing progress...", 2200);
  };
  const onOnline = () => setOnline(true);
  const onOffline = () => setOnline(false);
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
  }
  const showToast = (message, durationMs = 2600) => {
    if (typeof document === "undefined" || !document.body) return;
    let el = document.getElementById("__sp_tg_toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "__sp_tg_toast";
      el.setAttribute("role", "status");
      el.style.cssText = "position:fixed;left:50%;bottom:calc(var(--tg-safe-bottom, 0px) + 22px);transform:translateX(-50%) translateY(14px);z-index:2147483640;max-width:min(90vw,360px);padding:10px 16px;border-radius:999px;background:rgba(15,20,34,0.92);color:#f8fafc;border:1px solid rgba(255,255,255,0.16);font:600 13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,0.35);pointer-events:none;opacity:0;transition:opacity .2s ease,transform .2s ease;";
      document.body.appendChild(el);
    }
    el.textContent = message;
    requestAnimationFrame(() => {
      if (!el) return;
      el.style.opacity = "1";
      el.style.transform = "translateX(-50%) translateY(0)";
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (!el) return;
      el.style.opacity = "0";
      el.style.transform = "translateX(-50%) translateY(10px)";
    }, durationMs);
  };
  const showLoadError = (message, opts) => {
    if (typeof document === "undefined" || !document.body) return;
    const prev = document.getElementById("__sp_tg_error_overlay");
    if (prev) prev.remove();
    const wrap = document.createElement("div");
    wrap.id = "__sp_tg_error_overlay";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483645;display:grid;place-items:center;padding:24px;background:rgba(10,14,24,0.92);color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";
    const card = document.createElement("div");
    card.style.cssText = "width:min(100%,340px);padding:24px;border-radius:22px;background:#161d31;border:1px solid rgba(255,255,255,0.14);box-shadow:0 20px 50px rgba(0,0,0,0.45);text-align:center;";
    const h = document.createElement("h2");
    h.textContent = "Connection or Graphics Issue";
    h.style.cssText = "margin:0 0 10px;font-size:18px;font-weight:700;";
    const p = document.createElement("p");
    p.textContent = message || "Unable to load the game right now. Please try again.";
    p.style.cssText = "margin:0 0 20px;font-size:14px;line-height:1.5;color:#cbd5e1;";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;justify-content:center;flex-wrap:wrap;";
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.textContent = "Retry";
    retryBtn.style.cssText = "padding:10px 20px;border-radius:999px;border:none;background:#38bdf8;color:#082f49;font:700 14px inherit;cursor:pointer;";
    retryBtn.onclick = () => {
      wrap.remove();
      if (opts?.onRetry) opts.onRetry();
      else location.reload();
    };
    row.appendChild(retryBtn);
    if (opts?.onBackToLobby) {
      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.textContent = "Back to Arcade";
      backBtn.style.cssText = "padding:10px 18px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:transparent;color:#f8fafc;font:600 14px inherit;cursor:pointer;";
      backBtn.onclick = () => {
        wrap.remove();
        opts.onBackToLobby?.();
      };
      row.appendChild(backBtn);
    }
    card.append(h, p, row);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
  };
  const retryWithBackoff = async (fn, opts) => {
    const retries = opts?.retries ?? 3;
    const baseMs = opts?.baseMs ?? 450;
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        if (attempt === retries) break;
        const delay = baseMs * Math.pow(2, attempt) + Math.floor(Math.random() * 120);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
    throw lastErr;
  };
  return {
    isOnline: () => online,
    onStatusChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    retryWithBackoff,
    showToast,
    showLoadError,
    dispose() {
      if (toastTimer) clearTimeout(toastTimer);
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      }
      listeners.clear();
    }
  };
}

// packages/tg-sdk/src/startParam.ts
var SAFE_START_PARAM_RE = /^[A-Za-z0-9_-]{1,128}$/;
var SAFE_TOKEN_RE = /^[A-Za-z0-9_-]{1,32}$/;
function sanitizeToken(raw, maxLen = 24) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, maxLen);
  return cleaned.length > 0 && SAFE_TOKEN_RE.test(cleaned) ? cleaned : null;
}
function resolveWhitelistedGameId(candidate, games) {
  if (!candidate || typeof candidate !== "string") return null;
  const norm = candidate.trim().toLowerCase();
  if (!norm || norm === "lobby" || norm === "home") return null;
  for (const g of games) {
    if (!g.enabled) continue;
    if (g.id.toLowerCase() === norm || g.slug.toLowerCase() === norm) return g.id;
    if (Array.isArray(g.aliases) && g.aliases.some((a) => a.toLowerCase() === norm)) return g.id;
  }
  return null;
}
function extractRawStartParam(wa, search = typeof location !== "undefined" ? location.search : "") {
  const fromWa = wa?.initDataUnsafe?.start_param;
  if (typeof fromWa === "string" && fromWa.trim()) return fromWa.trim();
  try {
    const params = new URLSearchParams(search || "");
    const fromTgQuery = params.get("tgWebAppStartParam") || params.get("startapp") || params.get("game");
    if (fromTgQuery && fromTgQuery.trim()) return fromTgQuery.trim();
  } catch {
  }
  return "";
}
function parseStartParam(raw, games) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || !SAFE_START_PARAM_RE.test(trimmed)) {
    return { raw: trimmed, gameId: null, ref: null, channel: null, challengeId: null, isValid: trimmed === "" };
  }
  const parts = trimmed.split("__").filter(Boolean);
  const head = parts[0] || "";
  const gameId = resolveWhitelistedGameId(head, games);
  const isLobbyTarget = head.toLowerCase() === "lobby" || head.toLowerCase() === "home";
  let ref = null;
  let channel = null;
  let challengeId = null;
  for (let i = 1; i < parts.length; i++) {
    const seg = parts[i];
    if (seg.startsWith("r_")) ref = sanitizeToken(seg.slice(2), 24);
    else if (seg.startsWith("c_")) channel = sanitizeToken(seg.slice(2), 20);
    else if (seg.startsWith("ch_")) challengeId = sanitizeToken(seg.slice(3), 24);
  }
  return {
    raw: trimmed,
    gameId,
    ref,
    channel,
    challengeId,
    isValid: Boolean(gameId || isLobbyTarget)
  };
}
function buildStartParam(opts) {
  const base = sanitizeToken(opts.gameSlug || "lobby", 28) || "lobby";
  const segs = [base];
  const ch = sanitizeToken(opts.challengeId, 16);
  const channel = sanitizeToken(opts.channel, 12);
  const ref = sanitizeToken(opts.ref, 18);
  if (ch) segs.push(`ch_${ch}`);
  if (channel) segs.push(`c_${channel}`);
  if (ref) segs.push(`r_${ref}`);
  return segs.join("__").slice(0, 64);
}
function buildTelegramDeepLink(opts) {
  const startParam = buildStartParam({
    gameSlug: opts.gameSlug,
    ref: opts.ref,
    channel: opts.channel,
    challengeId: opts.challengeId
  });
  const bot = (opts.botUsername || "").replace(/^@/, "").trim();
  const isPlaceholder = !bot || bot === "YOUR_BOT_USERNAME";
  if (!isPlaceholder) {
    const shortName = (opts.miniAppShortName || "").trim();
    const base = shortName ? `https://t.me/${encodeURIComponent(bot)}/${encodeURIComponent(shortName)}` : `https://t.me/${encodeURIComponent(bot)}`;
    return startParam === "lobby" ? base : `${base}?startapp=${encodeURIComponent(startParam)}`;
  }
  const origin = opts.fallbackWebOrigin || (typeof location !== "undefined" ? `${location.origin}${location.pathname.replace(/\/games\/[^/]+\/.*$/, "/")}` : "https://example.com/");
  const u = new URL(origin);
  if (startParam !== "lobby") u.searchParams.set("startapp", startParam);
  return u.toString();
}

// packages/tg-sdk/src/share.ts
function renderShareCopy(payload, templates) {
  if (payload.customText && payload.customText.trim()) {
    return payload.customText.trim();
  }
  const title = payload.title || payload.gameId;
  let tpl = templates?.default || `Come play ${title} right inside Telegram!`;
  if (payload.isNewBest && payload.score !== void 0 && templates?.newBest) {
    tpl = templates.newBest;
  } else if (payload.score !== void 0 && templates?.score) {
    tpl = templates.score;
  } else if (payload.level !== void 0 && templates?.level) {
    tpl = templates.level;
  }
  return tpl.replace(/\{score\}/g, String(payload.score ?? "")).replace(/\{best\}/g, String(payload.best ?? payload.score ?? "")).replace(/\{level\}/g, String(payload.level ?? "")).replace(/\{title\}/g, title);
}
function createShareController(opts) {
  const myRef = opts.user ? sanitizeToken(`u${opts.user.id}`, 18) : null;
  const botApiBase = (opts.botApiBaseUrl || "").trim().replace(/\/+$/, "");
  const fetchFn = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const buildLink = (payload) => buildTelegramDeepLink({
    botUsername: opts.botUsername,
    miniAppShortName: opts.miniAppShortName,
    gameSlug: payload.gameId,
    ref: myRef,
    channel: payload.channel || "share",
    challengeId: payload.challengeId || null
  });
  const tryPreparedPhotoCardShare = async (payload, url, text) => {
    if (!opts.caps.inTelegram || !opts.caps.supportsShareMessage || typeof opts.wa?.shareMessage !== "function" || !botApiBase || !opts.initData || !fetchFn) {
      return null;
    }
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), 2800) : null;
    try {
      const res = await fetchFn(`${botApiBase}/api/share/prepare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData: opts.initData,
          gameId: payload.gameId,
          title: payload.title,
          score: payload.score,
          best: payload.best,
          level: payload.level,
          isNewBest: payload.isNewBest,
          customText: payload.customText,
          channel: payload.channel || "share",
          challengeId: payload.challengeId
        }),
        ...ac ? { signal: ac.signal } : {}
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.ok || !data.id) return null;
      const sent = await new Promise((resolve) => {
        try {
          opts.wa.shareMessage(data.id, (ok) => resolve(Boolean(ok)));
        } catch {
          resolve(false);
        }
      });
      return {
        ok: sent,
        method: sent ? "telegram_card" : "cancelled",
        url: data.url || url,
        text
      };
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  const shareGame = async (payload) => {
    const url = buildLink(payload);
    const text = renderShareCopy(payload, opts.defaultTemplates);
    const cardResult = await tryPreparedPhotoCardShare(payload, url, text);
    if (cardResult) return cardResult;
    if (opts.caps.inTelegram && opts.wa?.openTelegramLink) {
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
      try {
        opts.wa.openTelegramLink(shareUrl);
        return { ok: true, method: "telegram_link", url, text };
      } catch {
      }
    }
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: payload.title || "SandPlay Arcade", text, url });
        return { ok: true, method: "web_share", url, text };
      } catch (err) {
        if (err?.name === "AbortError") {
          return { ok: false, method: "cancelled", url, text };
        }
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(`${text}
${url}`);
        opts.onToast?.("Share link copied to clipboard!");
        return { ok: true, method: "clipboard", url, text };
      } catch {
      }
    }
    opts.onToast?.("Ready to share: " + url);
    return { ok: false, method: "unsupported", url, text };
  };
  const hideShareAction = () => {
    if (typeof document === "undefined") return;
    document.getElementById("__sp_tg_share_cta")?.remove();
  };
  const showShareAction = (payload) => {
    if (typeof document === "undefined" || !document.body) return;
    hideShareAction();
    const btn = document.createElement("button");
    btn.id = "__sp_tg_share_cta";
    btn.type = "button";
    btn.textContent = payload.label || "Share with Friends";
    const accent = payload.accent || "#ffcf56";
    btn.style.cssText = `position:fixed;left:50%;bottom:calc(var(--tg-safe-bottom, env(safe-area-inset-bottom, 0px)) + 16px);transform:translateX(-50%);z-index:2147483632;display:inline-flex;align-items:center;gap:8px;padding:10px 20px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.38);background:linear-gradient(180deg, ${accent}, #f4b731);color:#1e1606;font:700 14px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.34),0 2px 0 rgba(0,0,0,0.25);cursor:pointer;white-space:nowrap;`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      void shareGame(payload);
    });
    document.body.appendChild(btn);
  };
  return {
    buildLink,
    shareGame,
    showShareAction,
    hideShareAction,
    social: {
      createChallengeLink: (p) => buildLink(p),
      async reportScore() {
      },
      getInboundAttribution: () => ({ ...opts.inboundAttribution })
    }
  };
}

// packages/tg-sdk/src/storage.ts
var CHUNK_SIZE = 3600;
var MAX_CHUNKS = 20;
var DEBOUNCE_MS = 1400;
var REQUEST_TIMEOUT_MS = 4500;
var SYNC_BOOT_TIMEOUT_MS = 2200;
function fnv1aHex(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function computeEnvelopeChecksum(data) {
  const keys = Object.keys(data).sort();
  const canonical = keys.map((k) => `${k}=${data[k]}`).join("\n");
  return fnv1aHex(canonical);
}
function verifyEnvelope(env) {
  if (!env || typeof env !== "object") return false;
  const e = env;
  if (typeof e.v !== "number" || typeof e.gameId !== "string") return false;
  if (typeof e.rev !== "number" || !Number.isFinite(e.rev) || e.rev < 0) return false;
  if (typeof e.updatedAt !== "number" || !Number.isFinite(e.updatedAt)) return false;
  if (!e.data || typeof e.data !== "object" || Array.isArray(e.data)) return false;
  for (const val of Object.values(e.data)) {
    if (typeof val !== "string") return false;
  }
  if (typeof e.checksum === "string" && e.checksum.length > 0) {
    return computeEnvelopeChecksum(e.data) === e.checksum;
  }
  return true;
}
function reconcileEnvelopes(local, remote, localDirty) {
  const hasLocal = Boolean(local && Object.keys(local.data).length > 0);
  const hasRemote = Boolean(remote && Object.keys(remote.data).length > 0);
  if (!hasLocal && !hasRemote) return "noop";
  if (!hasLocal && hasRemote) return "use_remote";
  if (hasLocal && !hasRemote) return "push_local";
  const l = local;
  const r = remote;
  if (l.checksum === r.checksum) {
    return r.rev > l.rev ? "use_remote" : "noop";
  }
  if (!localDirty && r.rev > l.rev) return "use_remote";
  if (l.rev > r.rev) return "push_local";
  if (r.rev > l.rev) {
    return l.updatedAt > r.updatedAt ? "push_local" : "use_remote";
  }
  if (localDirty) return "push_local";
  return r.updatedAt >= l.updatedAt ? "use_remote" : "push_local";
}
function wrapTelegramCloud(wa) {
  const cs = wa.CloudStorage;
  if (!cs) return null;
  return {
    getItem: (key) => new Promise((resolve) => {
      try {
        cs.getItem(key, (err, val) => resolve(err ? null : val || null));
      } catch {
        resolve(null);
      }
    }),
    getItems: (keys) => new Promise((resolve) => {
      if (!keys.length) {
        resolve({});
        return;
      }
      try {
        cs.getItems(keys, (err, vals) => resolve(err || !vals ? {} : vals));
      } catch {
        resolve({});
      }
    }),
    setItem: (key, value) => new Promise((resolve) => {
      try {
        cs.setItem(key, value, (err, ok) => resolve(!err && ok !== false));
      } catch {
        resolve(false);
      }
    }),
    removeItem: (key) => new Promise((resolve) => {
      try {
        cs.removeItem(key, (err) => resolve(!err));
      } catch {
        resolve(false);
      }
    })
  };
}
function safeLocalGet(store, key) {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}
function safeLocalSet(store, key, value) {
  if (!store) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function safeLocalRemove(store, key) {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
  }
}
function createStorageManager(opts) {
  const localStore = opts.localStore !== void 0 ? opts.localStore : typeof localStorage !== "undefined" ? localStorage : null;
  const fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const useNamespace = Boolean(opts.inTelegram && opts.userId);
  const safeGameSlug = opts.gameId.replace(/[^A-Za-z0-9_-]/g, "_");
  const namespacePrefix = useNamespace ? `sp_tg_${opts.userId}_${safeGameSlug}:` : "";
  const metaKey = `sp_meta_${opts.userId || "web"}_${safeGameSlug}`;
  const backupKey = `sp_bak_${opts.userId || "web"}_${safeGameSlug}`;
  const sessionTokenKey = `sp_auth_${opts.userId || "anon"}`;
  const cloudPrefix = `sp_${safeGameSlug.slice(0, 24)}_`;
  const cloud = opts.caps.supportsCloudStorage && opts.wa ? wrapTelegramCloud(opts.wa) : null;
  const apiBase = (opts.apiBaseUrl || "").trim().replace(/\/+$/, "");
  const hasServer = Boolean(apiBase && opts.initData && fetchImpl);
  const trackedExact = new Set(opts.saveKeys);
  const trackedPrefixes = opts.saveKeyPrefixes || [];
  const dynamicKeys = /* @__PURE__ */ new Set();
  const isTracked = (key) => {
    if (trackedExact.has(key)) return true;
    return trackedPrefixes.some((p) => key.startsWith(p));
  };
  const toPhysical = (key) => `${namespacePrefix}${key}`;
  const readMeta = () => {
    const raw = safeLocalGet(localStore, metaKey);
    if (!raw) return { rev: 0, updatedAt: 0, dirty: false, lastSyncAt: 0 };
    try {
      const o = JSON.parse(raw);
      return {
        rev: Number.isFinite(o?.rev) ? Math.max(0, Math.floor(o.rev)) : 0,
        updatedAt: Number.isFinite(o?.updatedAt) ? o.updatedAt : 0,
        dirty: Boolean(o?.dirty),
        lastSyncAt: Number.isFinite(o?.lastSyncAt) ? o.lastSyncAt : 0
      };
    } catch {
      return { rev: 0, updatedAt: 0, dirty: false, lastSyncAt: 0 };
    }
  };
  const writeMeta = (m) => {
    safeLocalSet(localStore, metaKey, JSON.stringify(m));
  };
  const collectTrackedKeys = () => {
    const set = /* @__PURE__ */ new Set([...trackedExact, ...dynamicKeys]);
    if (localStore && trackedPrefixes.length > 0) {
      try {
        for (let i = 0; i < localStore.length; i++) {
          const phys = localStore.key(i);
          if (!phys) continue;
          if (namespacePrefix && !phys.startsWith(namespacePrefix)) continue;
          const logical = namespacePrefix ? phys.slice(namespacePrefix.length) : phys;
          if (trackedPrefixes.some((p) => logical.startsWith(p))) set.add(logical);
        }
      } catch {
      }
    }
    return [...set].sort();
  };
  const exportEnvelope = () => {
    const data = {};
    for (const k of collectTrackedKeys()) {
      const val = safeLocalGet(localStore, toPhysical(k));
      if (val !== null) data[k] = val;
    }
    const meta = readMeta();
    return {
      v: opts.schemaVersion || 1,
      gameId: opts.gameId,
      rev: meta.rev,
      updatedAt: meta.updatedAt || Date.now(),
      checksum: computeEnvelopeChecksum(data),
      data
    };
  };
  const applyEnvelopeLocally = (env, markDirty = false) => {
    const changed = [];
    for (const [k, v] of Object.entries(env.data)) {
      const phys = toPhysical(k);
      const prev = safeLocalGet(localStore, phys);
      if (prev !== v) {
        safeLocalSet(localStore, phys, v);
        changed.push(k);
      }
      if (isTracked(k)) dynamicKeys.add(k);
    }
    writeMeta({
      rev: env.rev,
      updatedAt: env.updatedAt,
      dirty: markDirty,
      lastSyncAt: Date.now()
    });
    safeLocalSet(localStore, backupKey, JSON.stringify(env));
    return changed;
  };
  const tryRecoverLocalBackup = () => {
    const current = exportEnvelope();
    if (Object.keys(current.data).length > 0) return false;
    const rawBak = safeLocalGet(localStore, backupKey);
    if (!rawBak) return false;
    try {
      const parsed = JSON.parse(rawBak);
      if (verifyEnvelope(parsed) && Object.keys(parsed.data).length > 0) {
        applyEnvelopeLocally(parsed, false);
        return true;
      }
    } catch {
    }
    return false;
  };
  const readCloudEnvelope = async () => {
    if (!cloud) return null;
    const manifestRaw = await cloud.getItem(`${cloudPrefix}m`);
    if (!manifestRaw) return null;
    let manifest;
    try {
      manifest = JSON.parse(manifestRaw);
    } catch {
      return null;
    }
    const n = Number(manifest.n || 0);
    if (!Number.isInteger(n) || n < 1 || n > MAX_CHUNKS) return null;
    const chunkKeys = Array.from({ length: n }, (_, i) => `${cloudPrefix}c${i}`);
    const chunks = await cloud.getItems(chunkKeys);
    let joined = "";
    for (const k of chunkKeys) {
      if (typeof chunks[k] !== "string") return null;
      joined += chunks[k];
    }
    try {
      const parsed = JSON.parse(joined);
      return verifyEnvelope(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  const writeCloudEnvelope = async (env) => {
    if (!cloud) return false;
    const serialized = JSON.stringify(env);
    const totalChunks = Math.ceil(serialized.length / CHUNK_SIZE);
    if (totalChunks < 1 || totalChunks > MAX_CHUNKS) return false;
    for (let i = 0; i < totalChunks; i++) {
      const slice = serialized.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const ok = await cloud.setItem(`${cloudPrefix}c${i}`, slice);
      if (!ok) return false;
    }
    const manifestOk = await cloud.setItem(
      `${cloudPrefix}m`,
      JSON.stringify({ n: totalChunks, rev: env.rev, c: env.checksum })
    );
    return manifestOk;
  };
  let cachedSessionToken = null;
  const loadSessionToken = () => {
    const now = Date.now();
    if (cachedSessionToken && cachedSessionToken.expiresAt - 6e4 > now) {
      return cachedSessionToken.token;
    }
    try {
      const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(sessionTokenKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token && Number(parsed.expiresAt) - 6e4 > now) {
          cachedSessionToken = { token: parsed.token, expiresAt: Number(parsed.expiresAt) };
          return cachedSessionToken.token;
        }
      }
    } catch {
    }
    return null;
  };
  const fetchJson = async (url, init) => {
    if (!fetchImpl) throw new Error("fetch_unavailable");
    const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), REQUEST_TIMEOUT_MS) : null;
    try {
      const res = await fetchImpl(url, { ...init, signal: ac?.signal });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  const ensureServerToken = async (forceRefresh = false) => {
    if (!hasServer) return null;
    if (!forceRefresh) {
      const existing = loadSessionToken();
      if (existing) return existing;
    }
    const res = await fetchJson(`${apiBase}/api/auth/telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: opts.initData })
    });
    if (res.status !== 200 || !res.data?.ok || typeof res.data.token !== "string") {
      throw new Error(`auth_${res.status}`);
    }
    const expiresAt = Number(res.data.expiresAt) || Date.now() + 36e5;
    cachedSessionToken = { token: res.data.token, expiresAt };
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(sessionTokenKey, JSON.stringify(cachedSessionToken));
      }
    } catch {
    }
    return cachedSessionToken.token;
  };
  const authedServerCall = async (method, path, body) => {
    let token = await ensureServerToken(false);
    if (!token) throw new Error("no_token");
    const send = (tok) => fetchJson(`${apiBase}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`
      },
      body: body !== void 0 ? JSON.stringify(body) : void 0
    });
    let res = await send(token);
    if (res.status === 401) {
      token = await ensureServerToken(true);
      if (!token) return res;
      res = await send(token);
    }
    return res;
  };
  const readServerEnvelope = async () => {
    if (!hasServer) return null;
    const res = await authedServerCall("GET", `/api/saves/${encodeURIComponent(opts.gameId)}`);
    if (res.status !== 200 || !res.data?.ok) throw new Error(`server_get_${res.status}`);
    if (!res.data.exists || !res.data.save) return null;
    return verifyEnvelope(res.data.save) ? res.data.save : null;
  };
  const writeServerEnvelope = async (env, baseRev) => {
    if (!hasServer) return { ok: false };
    const res = await authedServerCall("PUT", `/api/saves/${encodeURIComponent(opts.gameId)}`, {
      baseRev,
      envelope: env
    });
    if (res.status === 200 && res.data?.ok) {
      return { ok: true, rev: Number(res.data.rev) || env.rev };
    }
    if (res.status === 409 && res.data?.save && verifyEnvelope(res.data.save)) {
      return { ok: false, conflict: res.data.save };
    }
    throw new Error(`server_put_${res.status}`);
  };
  let flushTimer = null;
  let inFlight = null;
  let rerun = false;
  let ready = false;
  let syncing = false;
  let lastError = null;
  const mode = hasServer && cloud ? "server_and_cloud" : hasServer ? "server" : cloud ? "telegram_cloud" : "local";
  const flush = () => {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!cloud && !hasServer) {
      const env = exportEnvelope();
      if (Object.keys(env.data).length > 0) safeLocalSet(localStore, backupKey, JSON.stringify(env));
      const m = readMeta();
      writeMeta({ ...m, dirty: false, lastSyncAt: Date.now() });
      return Promise.resolve(true);
    }
    if (inFlight) {
      rerun = true;
      return inFlight;
    }
    inFlight = (async () => {
      syncing = true;
      let ok = true;
      try {
        do {
          rerun = false;
          const meta = readMeta();
          const env = exportEnvelope();
          if (Object.keys(env.data).length === 0) {
            writeMeta({ ...meta, dirty: false });
            break;
          }
          const nextRev = meta.rev + 1;
          const outbound = { ...env, rev: nextRev, updatedAt: Date.now() };
          safeLocalSet(localStore, backupKey, JSON.stringify(outbound));
          let committedRev = nextRev;
          if (hasServer) {
            const sr = await writeServerEnvelope(outbound, meta.rev);
            if (sr.ok) {
              committedRev = sr.rev || nextRev;
            } else if (sr.conflict) {
              const decision = reconcileEnvelopes(outbound, sr.conflict, true);
              if (decision === "use_remote") {
                const restored = applyEnvelopeLocally(sr.conflict, false);
                if (restored.length) opts.onHydrate?.(restored);
                committedRev = sr.conflict.rev;
              } else {
                const retry = await writeServerEnvelope({ ...outbound, rev: sr.conflict.rev + 1 }, sr.conflict.rev);
                ok = retry.ok;
                committedRev = retry.rev || sr.conflict.rev + 1;
              }
            } else {
              ok = false;
            }
          }
          if (cloud) {
            const cloudOk = await writeCloudEnvelope({ ...outbound, rev: committedRev });
            if (!hasServer) ok = cloudOk;
          }
          if (ok) {
            writeMeta({
              rev: committedRev,
              updatedAt: outbound.updatedAt,
              dirty: rerun,
              lastSyncAt: Date.now()
            });
            lastError = null;
          }
        } while (rerun);
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        ok = false;
      } finally {
        syncing = false;
        inFlight = null;
      }
      return ok;
    })();
    return inFlight;
  };
  const scheduleFlush = () => {
    if (flushTimer !== null) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, DEBOUNCE_MS);
  };
  const hydrate = async (timeoutMs = SYNC_BOOT_TIMEOUT_MS) => {
    tryRecoverLocalBackup();
    if (!cloud && !hasServer) {
      ready = true;
      return { restoredKeys: [], source: "local" };
    }
    let timer;
    const work = (async () => {
      const meta = readMeta();
      const localEnv = exportEnvelope();
      let remoteEnv = null;
      let source = "local";
      if (hasServer) {
        try {
          remoteEnv = await readServerEnvelope();
          if (remoteEnv) source = "server";
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
      if (!remoteEnv && cloud) {
        try {
          remoteEnv = await readCloudEnvelope();
          if (remoteEnv) source = "telegram_cloud";
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
      const action = reconcileEnvelopes(
        Object.keys(localEnv.data).length > 0 ? localEnv : null,
        remoteEnv,
        meta.dirty
      );
      ready = true;
      if (action === "use_remote" && remoteEnv) {
        const restoredKeys = applyEnvelopeLocally(remoteEnv, false);
        if (restoredKeys.length > 0) opts.onHydrate?.(restoredKeys);
        lastError = null;
        return { restoredKeys, source };
      }
      if (action === "push_local") {
        void flush();
        return { restoredKeys: [], source: "local_migrated" };
      }
      if (remoteEnv && remoteEnv.rev > meta.rev) {
        writeMeta({ ...meta, rev: remoteEnv.rev, lastSyncAt: Date.now() });
      }
      return { restoredKeys: [], source: "in_sync" };
    })().catch((err) => {
      ready = true;
      lastError = err instanceof Error ? err.message : String(err);
      return { restoredKeys: [], source: "error_fallback_local" };
    });
    return Promise.race([
      work,
      new Promise((resolve) => {
        timer = setTimeout(() => {
          ready = true;
          resolve({ restoredKeys: [], source: "timeout_local" });
        }, timeoutMs);
      })
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  };
  const onOnline = () => {
    if (readMeta().dirty) void flush();
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("online", onOnline);
  }
  return {
    namespacePrefix,
    get(key) {
      const val = safeLocalGet(localStore, toPhysical(key));
      if (val !== null) return val;
      return null;
    },
    set(key, value) {
      const ok = safeLocalSet(localStore, toPhysical(key), value);
      if (ok && isTracked(key)) {
        dynamicKeys.add(key);
        const meta = readMeta();
        writeMeta({ ...meta, updatedAt: Date.now(), dirty: true });
        scheduleFlush();
      }
      return ok;
    },
    remove(key) {
      safeLocalRemove(localStore, toPhysical(key));
      if (isTracked(key)) {
        const meta = readMeta();
        writeMeta({ ...meta, updatedAt: Date.now(), dirty: true });
        scheduleFlush();
      }
    },
    exportEnvelope,
    hydrate,
    flush,
    getStatus() {
      const meta = readMeta();
      return {
        mode,
        ready,
        syncing,
        dirty: meta.dirty,
        rev: meta.rev,
        lastSyncAt: meta.lastSyncAt,
        lastError
      };
    },
    dispose() {
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
      }
    }
  };
}

// packages/tg-sdk/src/viewport.ts
function num(v) {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}
function readCssSafeArea() {
  if (typeof document === "undefined" || !document.body || typeof document.getElementById !== "function" || typeof document.createElement !== "function" || typeof getComputedStyle !== "function") {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
  try {
    let probe = document.getElementById("__sp_safe_probe");
    if (!probe) {
      probe = document.createElement("div");
      probe.id = "__sp_safe_probe";
      probe.setAttribute?.("aria-hidden", "true");
      probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
      document.body.appendChild?.(probe);
    }
    const cs = getComputedStyle(probe);
    return {
      top: parseFloat(cs.paddingTop) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
      right: parseFloat(cs.paddingRight) || 0
    };
  } catch {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
}
function measureViewport(wa, caps) {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  const width = Math.round(vv?.width || (typeof window !== "undefined" ? window.innerWidth : 390));
  const rawHeight = Math.round(vv?.height || (typeof window !== "undefined" ? window.innerHeight : 844));
  const height = caps.inTelegram && num(wa?.viewportHeight) > 0 ? Math.round(num(wa?.viewportHeight)) : rawHeight;
  const stableHeight = caps.inTelegram && num(wa?.viewportStableHeight) > 0 ? Math.round(num(wa?.viewportStableHeight)) : height;
  const cssSafe = readCssSafeArea();
  const tgSafe = wa?.safeAreaInset || {};
  const tgContent = wa?.contentSafeAreaInset || {};
  const safeArea = {
    top: Math.max(cssSafe.top, num(tgSafe.top)),
    bottom: Math.max(cssSafe.bottom, num(tgSafe.bottom)),
    left: Math.max(cssSafe.left, num(tgSafe.left)),
    right: Math.max(cssSafe.right, num(tgSafe.right))
  };
  const contentSafeArea = {
    top: num(tgContent.top),
    bottom: num(tgContent.bottom),
    left: num(tgContent.left),
    right: num(tgContent.right)
  };
  const totalSafeArea = {
    top: Math.round(safeArea.top + contentSafeArea.top),
    bottom: Math.round(safeArea.bottom + contentSafeArea.bottom),
    left: Math.round(safeArea.left + contentSafeArea.left),
    right: Math.round(safeArea.right + contentSafeArea.right)
  };
  return {
    width: Math.max(1, width),
    height: Math.max(1, height),
    stableHeight: Math.max(1, stableHeight),
    isExpanded: Boolean(wa?.isExpanded ?? true),
    isFullscreen: Boolean(wa?.isFullscreen ?? false),
    safeArea,
    contentSafeArea,
    totalSafeArea,
    orientation: width > height ? "landscape" : "portrait"
  };
}
function applyViewportCssVars(metrics) {
  if (typeof document === "undefined" || !document.documentElement?.style?.setProperty) return;
  const root = document.documentElement.style;
  root.setProperty("--tg-vw", `${metrics.width}px`);
  root.setProperty("--tg-vh", `${metrics.stableHeight}px`);
  root.setProperty("--tg-viewport-height", `${metrics.height}px`);
  root.setProperty("--tg-viewport-stable-height", `${metrics.stableHeight}px`);
  root.setProperty("--tg-safe-top", `${metrics.totalSafeArea.top}px`);
  root.setProperty("--tg-safe-bottom", `${metrics.totalSafeArea.bottom}px`);
  root.setProperty("--tg-safe-left", `${metrics.totalSafeArea.left}px`);
  root.setProperty("--tg-safe-right", `${metrics.totalSafeArea.right}px`);
  root.setProperty("--tg-hw-safe-top", `${metrics.safeArea.top}px`);
  root.setProperty("--tg-content-safe-top", `${metrics.contentSafeArea.top}px`);
}
function hardenGameWebView(enabled) {
  if (!enabled || typeof document === "undefined" || typeof window === "undefined" || typeof document.addEventListener !== "function") {
    return () => {
    };
  }
  const styleId = "__sp_tg_hardening";
  if (typeof document.getElementById === "function" && document.head?.appendChild && !document.getElementById(styleId)) {
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      html, body {
        overscroll-behavior: none;
        -webkit-touch-callout: none;
        -webkit-user-select: none;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      canvas {
        touch-action: none;
        -webkit-user-select: none;
        user-select: none;
      }
      [data-tg-scroll="true"] {
        touch-action: pan-y;
        overscroll-behavior-y: contain;
        -webkit-overflow-scrolling: touch;
      }
    `;
    document.head.appendChild(style);
  }
  const isScrollableTarget = (target) => {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('[data-tg-scroll="true"], input, textarea, select'));
  };
  const onTouchMove = (e) => {
    if (e.touches.length > 1) {
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (!isScrollableTarget(e.target) && e.cancelable) {
      e.preventDefault();
    }
  };
  const onGesture = (e) => {
    if (e.cancelable) e.preventDefault();
  };
  const onContextMenu = (e) => {
    if (!isScrollableTarget(e.target)) e.preventDefault();
  };
  document.addEventListener("touchmove", onTouchMove, { passive: false });
  document.addEventListener("gesturestart", onGesture, { passive: false });
  document.addEventListener("gesturechange", onGesture, { passive: false });
  document.addEventListener("contextmenu", onContextMenu);
  return () => {
    document.removeEventListener("touchmove", onTouchMove);
    document.removeEventListener("gesturestart", onGesture);
    document.removeEventListener("gesturechange", onGesture);
    document.removeEventListener("contextmenu", onContextMenu);
  };
}
function createViewportController(wa, caps, opts) {
  const listeners = /* @__PURE__ */ new Set();
  let metrics = measureViewport(wa, caps);
  applyViewportCssVars(metrics);
  const emit = () => {
    const next = measureViewport(wa, caps);
    const changed = next.width !== metrics.width || next.height !== metrics.height || next.stableHeight !== metrics.stableHeight || next.isFullscreen !== metrics.isFullscreen || next.totalSafeArea.top !== metrics.totalSafeArea.top || next.totalSafeArea.bottom !== metrics.totalSafeArea.bottom || next.totalSafeArea.left !== metrics.totalSafeArea.left || next.totalSafeArea.right !== metrics.totalSafeArea.right;
    metrics = next;
    applyViewportCssVars(metrics);
    if (changed) {
      for (const fn of listeners) {
        try {
          fn(metrics);
        } catch {
        }
      }
    }
  };
  const applyThemeColors = (headerColor, backgroundColor) => {
    if (!caps.inTelegram || !wa) return;
    try {
      if (headerColor && typeof wa.setHeaderColor === "function") wa.setHeaderColor(headerColor);
      if (backgroundColor && typeof wa.setBackgroundColor === "function") wa.setBackgroundColor(backgroundColor);
      if (backgroundColor && typeof wa.setBottomBarColor === "function") wa.setBottomBarColor(backgroundColor);
    } catch {
    }
  };
  if (caps.inTelegram && wa) {
    try {
      wa.ready?.();
    } catch {
    }
    try {
      wa.expand?.();
    } catch {
    }
    applyThemeColors(opts.headerColor, opts.backgroundColor);
    if (opts.disableGestures !== false && caps.supportsVerticalSwipeLock) {
      try {
        wa.disableVerticalSwipes?.();
      } catch {
      }
    }
    if (opts.fullscreen && caps.supportsFullscreen && caps.isMobile) {
      try {
        wa.requestFullscreen?.();
      } catch {
      }
    }
    if (caps.supportsOrientationLock && caps.isMobile) {
      try {
        if (opts.orientation === "portrait" && metrics.orientation === "portrait") {
          wa.lockOrientation?.();
        } else if (opts.orientation === "landscape" || opts.orientation === "any") {
          wa.unlockOrientation?.();
        }
      } catch {
      }
    }
  }
  const cleanupHardening = hardenGameWebView(opts.disableGestures !== false);
  const onWindowResize = () => emit();
  const onOrientation = () => {
    emit();
    setTimeout(emit, 120);
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("resize", onWindowResize);
    window.addEventListener("orientationchange", onOrientation);
    window.visualViewport?.addEventListener?.("resize", onWindowResize);
  }
  const tgEvents = ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged"];
  if (caps.inTelegram && wa?.onEvent) {
    for (const ev of tgEvents) {
      try {
        wa.onEvent(ev, emit);
      } catch {
      }
    }
  }
  if (typeof setTimeout === "function") {
    setTimeout(emit, 60);
    setTimeout(emit, 260);
  }
  return {
    getMetrics: () => metrics,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    requestFullscreen() {
      if (!caps.supportsFullscreen || !wa?.requestFullscreen) return false;
      try {
        wa.requestFullscreen();
        return true;
      } catch {
        return false;
      }
    },
    exitFullscreen() {
      if (!caps.supportsFullscreen || !wa?.exitFullscreen) return false;
      try {
        wa.exitFullscreen();
        return true;
      } catch {
        return false;
      }
    },
    applyThemeColors,
    dispose() {
      cleanupHardening();
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onWindowResize);
        window.removeEventListener("orientationchange", onOrientation);
        window.visualViewport?.removeEventListener?.("resize", onWindowResize);
      }
      if (caps.inTelegram && wa?.offEvent) {
        for (const ev of tgEvents) {
          try {
            wa.offEvent(ev, emit);
          } catch {
          }
        }
      }
      listeners.clear();
    }
  };
}

// packages/tg-sdk/src/index.ts
var activeBridge = null;
function normalizeLocale(raw) {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/_/g, "-");
  if (s === "zh" || s.startsWith("zh-")) return "zh";
  if (s === "en" || s.startsWith("en-")) return "en";
  return null;
}
function initTelegramGame(opts) {
  captureLaunchHash();
  const wa = getRawWebApp();
  const caps = detectCapabilities(wa);
  const user = extractTelegramUser(wa);
  const initData = readRawInitData(wa);
  const persistedCfg = readPlatformRuntimeConfig();
  const botUsername = opts.botUsername || persistedCfg.botUsername || "YOUR_BOT_USERNAME";
  const miniAppShortName = opts.miniAppShortName ?? persistedCfg.miniAppShortName ?? "";
  const apiBaseUrl = opts.apiBaseUrl ?? persistedCfg.apiBaseUrl ?? "";
  const botApiBaseUrl = opts.botApiBaseUrl ?? persistedCfg.botApiBaseUrl ?? "";
  const lobbyUrl = opts.lobbyUrl || persistedCfg.lobbyUrl || "../../index.html";
  const searchParams = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
  const inboundAttribution = {
    ref: sanitizeToken(searchParams.get("ref"), 24),
    channel: sanitizeToken(searchParams.get("channel"), 20),
    challengeId: sanitizeToken(searchParams.get("challenge"), 24)
  };
  const network = createNetworkController();
  const viewport = createViewportController(wa, caps, {
    orientation: opts.orientation,
    fullscreen: opts.fullscreen,
    headerColor: opts.headerColor,
    backgroundColor: opts.backgroundColor,
    disableGestures: opts.disableGestures
  });
  const haptics = createHapticsController(wa, caps);
  const lifecycle = createLifecycleController(wa, caps);
  const storage = createStorageManager({
    gameId: opts.gameId,
    userId: user?.id ?? null,
    inTelegram: caps.inTelegram,
    initData,
    apiBaseUrl,
    schemaVersion: opts.schemaVersion ?? 1,
    saveKeys: opts.saveKeys ?? [],
    saveKeyPrefixes: opts.saveKeyPrefixes ?? [],
    wa,
    caps,
    onHydrate: opts.onHydrate
  });
  lifecycle.onChange((active) => {
    if (!active) {
      void storage.flush();
    }
  });
  const navigateToLobby = async () => {
    try {
      if (storage.getStatus().dirty) {
        await Promise.race([
          storage.flush(),
          new Promise((r) => setTimeout(r, 350))
        ]);
      }
    } catch {
    }
    if (typeof location !== "undefined") {
      location.href = buildLobbyNavigationUrl({ lobbyUrl, fromGameId: opts.gameId });
    }
  };
  const isGame = opts.gameId !== "lobby";
  const back = createBackButtonController(wa, caps, {
    showAtRoot: isGame && opts.autoBackToLobby !== false,
    onFallbackToLobby: isGame && opts.autoBackToLobby !== false ? () => void navigateToLobby() : void 0
  });
  const share = createShareController({
    wa,
    caps,
    user,
    botUsername,
    miniAppShortName,
    botApiBaseUrl,
    initData,
    defaultTemplates: opts.shareTemplates,
    inboundAttribution,
    onToast: (msg) => network.showToast(msg)
  });
  const shareCurrentGame = (extra) => share.shareGame({
    gameId: opts.gameId,
    title: opts.title || opts.gameId,
    ...extra
  });
  const unmountBar = isGame ? mountStandaloneBrowserBar({
    caps,
    enabled: opts.enableBrowserToolbar !== false,
    gameTitle: opts.title || opts.gameId,
    onBack: () => {
      back.trigger();
    },
    onShare: () => {
      void shareCurrentGame();
    }
  }) : () => {
  };
  if (isGame) {
    recordRecentPlay(user?.id ?? null, opts.gameId);
  }
  if (isGame && (opts.saveKeys?.length || opts.saveKeyPrefixes?.length)) {
    void storage.hydrate();
  }
  const tgLang = user?.languageCode || null;
  const bridge = {
    gameId: opts.gameId,
    raw: wa,
    capabilities: caps,
    user,
    initData,
    locale: {
      telegramLanguageCode: tgLang,
      defaultLocale: "en",
      detectPreferred(fallback = "en") {
        const q = normalizeLocale(searchParams.get("lang") || searchParams.get("locale"));
        if (q) return q;
        return fallback;
      }
    },
    viewport,
    back,
    haptics,
    lifecycle,
    storage,
    share,
    network,
    parseStartParam(games) {
      return parseStartParam(extractRawStartParam(wa), games);
    },
    recordPlay(summary) {
      if (isGame) recordRecentPlay(user?.id ?? null, opts.gameId, summary);
    },
    navigateToLobby,
    shareCurrentGame,
    dispose() {
      share.hideShareAction();
      unmountBar();
      back.dispose();
      viewport.dispose();
      lifecycle.dispose();
      storage.dispose();
      network.dispose();
      if (activeBridge === bridge) activeBridge = null;
    }
  };
  activeBridge = bridge;
  return bridge;
}
function getTelegramGame() {
  return activeBridge;
}
function createSafeAreaSnapshot(bridge) {
  if (!bridge) return { top: 0, bottom: 0, left: 0, right: 0 };
  return bridge.viewport.getMetrics().totalSafeArea;
}
export {
  buildGameNavigationUrl,
  buildLobbyNavigationUrl,
  buildStartParam,
  buildTelegramDeepLink,
  captureLaunchHash,
  computeEnvelopeChecksum,
  createBackButtonController,
  createHapticsController,
  createSafeAreaSnapshot,
  createShareController,
  createStorageManager,
  detectCapabilities,
  ensureTelegramScriptLoaded,
  extractRawStartParam,
  extractTelegramUser,
  fnv1aHex,
  getRawWebApp,
  getTelegramGame,
  initTelegramGame,
  parseStartParam,
  readPlatformRuntimeConfig,
  readRawInitData,
  readRecentPlays,
  reconcileEnvelopes,
  recordRecentPlay,
  renderShareCopy,
  resolveWhitelistedGameId,
  sanitizeToken,
  savePlatformRuntimeConfig,
  verifyEnvelope
};
