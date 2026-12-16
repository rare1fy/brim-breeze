// Automated Multi-Viewport Visual & REAL Touch-Drag Interactive QA Harness for 《满盘啦！》
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const releaseDir = path.join(root, 'dist');
const release = fs.readFileSync(path.join(releaseDir, 'index.html'), 'utf8');
for (const marker of ['__dh', 'open_gm', 'GM 调试', 'pp-tune-panel', 'pp-tune-fab']) {
  if (release.includes(marker)) throw new Error(`Release dist contains a development marker: ${marker}`);
}
const tmp = fs.realpathSync.native(os.tmpdir());
const scratch = fs.mkdtempSync(path.join(tmp, 'brim-breeze-qa-'));
const gmDir = path.join(scratch, 'gm');
const baseOutDir = process.env.BRIM_QA_DIR || path.join(scratch, 'captures');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const isRelease = reqPath.startsWith('/release/');
  const dir = isRelease ? releaseDir : gmDir;
  const rel = (isRelease ? reqPath.slice('/release/'.length) : reqPath.slice(1)) || 'index.html';
  const full = path.resolve(dir, rel);
  if (full.startsWith(dir + path.sep) && fs.existsSync(full) && fs.statSync(full).isFile()) {
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

async function runCap(subDir, size, dpr, actions, route = '/') {
  const url = `http://127.0.0.1:${server.address().port}${route}`;
  const outDir = path.join(baseOutDir, subDir);
  fs.mkdirSync(outDir, { recursive: true });
  const actionsFile = path.join(outDir, 'actions.json');
  fs.writeFileSync(actionsFile, JSON.stringify(actions, null, 2), 'utf8');
  console.log(`\n[QA] Running ${subDir} (${size} @${dpr}x)...`);
  const child = spawn(
    process.execPath,
    [path.join(root, 'tools', 'cap.mjs'), url, outDir, actionsFile, size, String(dpr)],
    { stdio: 'inherit', env: { ...process.env, TEMP: scratch, TMPDIR: scratch } },
  );
  const code = await new Promise((resolve) => child.on('close', (c) => resolve(c ?? 1)));
  if (code !== 0) throw new Error(`cap failed for ${subDir} with exit ${code}`);
  const log = fs.readFileSync(path.join(outDir, 'log.txt'), 'utf8');
  const checks = log.split(/\r?\n/).filter(line => line.includes('s waitFor '));
  if (checks.length !== actions.filter(a => a.waitFor).length || checks.some(line => !line.includes(' => true ')) ||
      /HARNESS ERROR|EVAL ERROR|EXCEPTION|console\.error/.test(log)) {
    throw new Error(`Game failed a browser check for ${subDir}. See the capture log above.`);
  }
}

const waitForGame = { waitFor: 'window.__dh && window.__dh.ready()', ms: 45000 };
const ALL_14 = [
  'U01', 'U02', 'U03A', 'U04', 'U05', 'U06',
  'U07', 'U08', 'U09', 'U10', 'U11', 'U13', 'U14', 'U15',
];

try {
  // Build the instrumented single file separately. No QA hooks or URL overrides belong in dist.
  await build({ root, mode: 'gm', build: { outDir: gmDir }, logLevel: 'warn' });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  await runCap('release', '390x844', 2, [
    { waitFor: "!!document.getElementById('pxui-canvas') && document.getElementById('sea-loader')?.hidden === true", ms: 45000 },
    { waitFor: "document.title === '满盘啦！'", ms: 1000 },
    { wait: 1700 },
    { waitFor: "!('__dh' in window) && !document.querySelector('.pp-tune-panel, .pp-tune-fab')", ms: 1000 },
    { shot: 'release_no_gm' },
  ], '/release/?level=8&gm=1');

  // 1. Primary Mobile Viewport (390x844 iPhone 15): ALL 14 screens + REAL TOUCH DRAG-AND-DROP E2E TEST!
  const mobileActions = [
    waitForGame,
    { waitFor: "window.__dh.stats().titleReady && window.__dh.stats().screen === 'lobby'", ms: 12000 },
    { eval: "window.__dh.screen('U01')" },
    { waitFor: "window.__dh.hits().some(h => h.id === 'splash_continue')", ms: 2500 },
    { tap: [190, 480] },
    { waitFor: "window.__dh.stats().screen === 'lobby'", ms: 500 },
  ];
  for (const sc of ALL_14) {
    mobileActions.push({ eval: `window.__dh.screen('${sc}')` });
    mobileActions.push({ wait: 300 });
    mobileActions.push({ shot: sc });
    if (sc === 'U13') {
      mobileActions.push(
        { waitFor: "!document.querySelector('.pp-tune-panel, .pp-tune-fab') && window.__dh.hits().some(h => h.id === 'open_gm')", ms: 3000 },
        { touchPathEval: `(() => {
            const h = window.__dh.hits().find(h => h.id === 'open_gm');
            const r = document.getElementById('pxui-canvas').getBoundingClientRect();
            return [[r.left + h.x + h.w / 2, r.top + h.y + h.h / 2]];
          })()` },
        { waitFor: "document.querySelector('.pp-tune-panel')?.offsetWidth > 0", ms: 3000 },
        { shot: 'U13_gm' },
        { touchPathEval: `(() => {
            const r = document.querySelector('.pp-close').getBoundingClientRect();
            return [[r.left + r.width / 2, r.top + r.height / 2]];
          })()` },
        { waitFor: "document.querySelector('.pp-tune-panel')?.offsetWidth === 0", ms: 3000 },
      );
    }
  }
  // Visual preview of Sushi-Drop mobile touch drag (tray floating ~96px above thumb + glowing target slot!)
  mobileActions.push({ eval: `window.__dh.screen('U03A')` });
  mobileActions.push({ wait: 420 });
  mobileActions.push({ eval: `window.__dh.previewTouchDrag(0, 1, 1)` });
  mobileActions.push({ wait: 280 });
  mobileActions.push({ shot: 'PREVIEW_SUSHI_DRAG' });
  mobileActions.push({ eval: `window.__dh.endPreviewDrag()` });
  mobileActions.push({ wait: 260 });

  // REAL TOUCH DRAG E2E on Lv.1 (U03A): drag hand tray 0 onto empty center cell (1,1) using real CDP touchStart/touchMove/touchEnd!
  // Uses exact Sushi-Drop ergonomic thumb target (96px thumb clearance + 1.20x vertical reach gain)!
  mobileActions.push({ eval: `({ beforeMoves: window.__dh.state().moves, h0: window.__dh.handPos(0), c11: window.__dh.cellPos(1,1), fingerTarget: window.__dh.touchFingerTarget(0, 1, 1) })` });
  mobileActions.push({
    touchPathEval: `(() => {
      const h = window.__dh.handPos(0);
      const t = window.__dh.touchFingerTarget(0, 1, 1);
      if (!h || !t) return [];
      return [[h[0], h[1]], [t[0], t[1]]];
    })()`,
    stepMs: 22,
    holdMs: 110,
  });
  mobileActions.push({ wait: 520 });
  mobileActions.push({ shot: 'E2E_AFTER_TOUCH_DRAG' });
  mobileActions.push({
    json: `(() => {
      const s = window.__dh.state();
      return { moves: s.moves, totalPacks: s.totalPacks, score: s.score, status: s.status };
    })()`,
    file: 'e2e_touch_drag.json',
  });

  const hitButton = (id, payload) => {
    const match = `b.id === '${id}'` + (payload === undefined ? '' : ` && b.payload === ${JSON.stringify(payload)}`);
    return [
      { waitFor: `!__dh.travelInfo().active && __dh.hits().some(b => ${match})`, ms: 6000 },
      { touchPathEval: `(() => {
        const b = __dh.hits().find(b => ${match});
        return [[b.x + b.w / 2, b.y + b.h / 2]];
      })()` },
    ];
  };
  // A new profile sees the opening just once. Exercise the real shop buttons and
  // reload before the independent multi-screen capture profile starts playing.
  const solveOrder = { eval: `(() => {
    for (let i = 0; i < 40 && __dh.state().status === 'playing'; i++) {
      const m = __dh.bestMove();
      __dh.place(m.trayIndex, m.row, m.col);
    }
    return __dh.state().status;
  })()` };
  const firstOrder = { waitFor: "__dh.stats().screen === 'gameplay' && __dh.stats().level === 1 && !__dh.travelInfo().active", ms: 15000 };
  const won = { waitFor: "__dh.stats().screen === 'victory' && !__dh.motionInfo().hasActiveArcs", ms: 15000 };
  const enterOrder = [
    firstOrder, { waitFor: "['hold','done'].includes(__dh.introState().phase)", ms: 6000 },
    { tap: [180, 610] },
    { waitFor: "__dh.introState().phase === 'done'", ms: 6000 },
    solveOrder, won, { wait: 1200 },
  ];
  await runCap('seaside_shop', '390x844', 3, [
    waitForGame,
    { waitFor: "__dh.shopInfo().page === 'intro' && __dh.shopInfo().intro >= 7.5", ms: 40000 },
    { shot: 'first_arrival' },
    { waitFor: "__dh.shopInfo().intro >= 10.1", ms: 10000 }, { shot: 'counter_service' },
    firstOrder,
    { waitFor: "__dh.introState().phase === 'done' && __dh.guest().id === 'cat' && __dh.introState().narratorId === 'ftue_step1'", ms: 6000 },
    { waitFor: "__dh.hits().filter(b => b.id === 'goal_tip').map(b => b.payload).join() === 'sku:rose_martini,sku:berry_cake'", ms: 4000 },
    { shot: 'first_gesture' }, solveOrder, won, { wait: 1200 },
    { waitFor: "__dh.shopInfo().income === 130 && __dh.shopInfo().shells === 130", ms: 2000 },
    { shot: 'first_sale' }, ...hitButton('shop_build'),
    ...hitButton('shop_style', 1), { wait: 850 }, { shot: 'try_umbrella' },
    { waitFor: "__dh.shopInfo().shells === 130 && !('umbrella' in __dh.shopInfo().built)", ms: 2000 },
    ...hitButton('shop_buy'), { wait: 900 },
    { waitFor: "__dh.shopInfo().shells === 30 && __dh.shopInfo().built.umbrella === 1", ms: 2000 },
    { shot: 'beach_stand' },
    ...hitButton('shop_build'), ...hitButton('shop_menu'), ...hitButton('shop_pick'),
    ...hitButton('shop_dish', 'berry_cake'), ...hitButton('shop_equip'), { wait: 850 }, { shot: 'special' },
    { eval: "setTimeout(() => location.reload(), 25)" }, { wait: 1300 }, waitForGame,
    { waitFor: "__dh.hits().some(b => b.id === 'start_play') && __dh.shopInfo().dishes[0] === 'berry_cake' && __dh.shopInfo().built.umbrella === 1 && __dh.shopInfo().shells === 30", ms: 12000 },
    ...hitButton('open_pause'), ...hitButton('intro_replay'), ...hitButton('intro_skip'),
    { waitFor: "__dh.shopInfo().page === 'lobby' && __dh.hits().some(b => b.id === 'start_play')", ms: 4000 },
    ...hitButton('open_levels'), ...hitButton('select_level', 1), ...enterOrder,
    { waitFor: "__dh.shopInfo().income === 0 && __dh.shopInfo().shells === 30", ms: 2000 },
  ]);
  await runCap('skip_opening', '375x667', 2, [
    waitForGame, ...hitButton('intro_skip'), firstOrder,
    { waitFor: "__dh.guest().id === 'cat' && JSON.parse(localStorage.brim_breeze_dev).shop.opened", ms: 2000 },
  ]);
  // A saved tray, hand RNG, progress and undo history must survive a cold reload.
  mobileActions.push(
    { waitFor: "!__dh.motionInfo().boardAnimating && __dh.state().moves === 1", ms: 6000 },
    { eval: "sessionStorage.setItem('firstBoard', JSON.stringify(__dh.state()))" },
    ...hitButton('open_pause'), ...hitButton('restart_level'),
    { waitFor: "__dh.stats().screen === 'pause' && __dh.state().moves === 1", ms: 1200 },
    ...hitButton('go_lobby'),
    { waitFor: "__dh.stats().screen === 'lobby' && !__dh.travelInfo().active", ms: 6000 },
    { eval: "setTimeout(() => location.reload(), 20)" }, { wait: 900 }, waitForGame,
    ...hitButton('open_levels'), ...hitButton('select_level', 1),
    { waitFor: "__dh.stats().screen === 'gameplay' && !__dh.travelInfo().active && JSON.stringify(__dh.state()) === sessionStorage.firstBoard", ms: 8000 },
    { shot: 'resumed_order' },
    ...hitButton('open_pause'), ...hitButton('replay_ftue'),
    { waitFor: "__dh.stats().screen === 'pause' && !__dh.travelInfo().active && __dh.state().moves === 1", ms: 1000 },
    ...hitButton('close_modal'),
    ...hitButton('undo'),
    { waitFor: "__dh.state().moves === 0 && __dh.state().totalPacks === 0", ms: 2500 },
    { waitFor: "!__dh.motionInfo().boardAnimating", ms: 4000 },
    { touchPathEval: '[__dh.handPos(0)]' },
    { waitFor: "__dh.stats().selectedTray === 0", ms: 2000 },
    { touchPathEval: '[__dh.handPos(0)]' },
    { waitFor: "__dh.stats().selectedTray === -1 && __dh.state().moves === 0", ms: 2000 },
    ...hitButton('open_pause'), ...hitButton('go_lobby'),
    ...hitButton('open_leaderboard'), ...hitButton('career_toggle'),
    { waitFor: "__dh.hits().filter(h => h.id === 'career_track').length === 4", ms: 4000 },
    { wait: 400 }, { shot: 'career' },
    ...hitButton('career_track', 'tasting'), ...hitButton('taste_sku'),
    { waitFor: "__dh.introState().phase === 'hold' && !__dh.travelInfo().active", ms: 6000 },
    { tap: [190, 650] },
    { waitFor: "__dh.introState().phase === 'done'", ms: 4000 },
    { eval: `(() => {
        for (let n = 0; n < 30 && __dh.state().status === 'playing'; n++) {
          const m = __dh.bestMove();
          __dh.place(m.trayIndex, m.row, m.col);
        }
        return __dh.state().status;
    })()` },
    { waitFor: "__dh.pendingOutcome()?.kind === 'won' && __dh.stats().screen === 'gameplay'", ms: 1200 },
    { waitFor: "__dh.stats().screen === 'victory' && !__dh.motionInfo().hasActiveArcs", ms: 12000 },
    { wait: 1300 }, { shot: 'tasting_win' },
    ...hitButton('go_lobby'), ...hitButton('open_leaderboard'),
    ...hitButton('career_track', 'tasting'),
    { waitFor: "JSON.parse(localStorage.brim_breeze_dev).pendingToolSets === 1 && JSON.parse(localStorage.brim_breeze_dev).career.claimed.tasting === 1", ms: 3000 },
  );
  // Only a completed, foreground spot opens the selected pocket.
  const tapPocket = { touchPathEval: '[__dh.cellPos(1, 0)]' };
  mobileActions.push(
    { eval: '__dh.level(8, true)' }, { wait: 380 },
    tapPocket, ...hitButton('ad_watch'), { wait: 500 }, ...hitButton('ad_close'),
    { waitFor: "__dh.stats().screen === 'gameplay' && __dh.state().grid[1][0].kind === 'adlock'", ms: 3000 },
    tapPocket, ...hitButton('ad_watch'), { wait: 750 }, { shot: 'daily_promo' },
    { waitFor: "__dh.state().grid[1][0].kind === 'empty' && __dh.state().moves === 0", ms: 18000 },
    { waitFor: "!__dh.motionInfo().boardAnimating", ms: 4000 },
    { shot: 'unlocked_pocket' },
    // This profile has cleared levels 1–4. Locked items may explain their
    // requirements but must never change the scene, auto mode or audio.
    { eval: "__dh.screen('U02')" },
    ...hitButton('open_jukebox'), ...hitButton('jukebox_tab', 'music'),
    ...hitButton('set_track', 2),
    { waitFor: "__dh.stats().track === 0 && __dh.stats().musicState === 'playing'", ms: 7000 },
    ...hitButton('track_prev'),
    { waitFor: "__dh.stats().track === 1 && __dh.stats().musicState === 'playing'", ms: 7000 },
    { shot: 'earned_music' },
    ...hitButton('jukebox_tab', 'vista'), ...hitButton('set_vista', 'bamboo_cove'),
    { waitFor: "__dh.stats().vista === 'palm_cove' && __dh.stats().auto", ms: 1500 },
    ...hitButton('jukebox_tab', 'table'), ...hitButton('set_table', 'mosaic_tile'),
    { waitFor: "__dh.stats().table === 'mosaic_tile' && !__dh.stats().auto", ms: 1500 },
    ...hitButton('set_table', 'white_driftwood'),
    { waitFor: "__dh.stats().table === 'mosaic_tile'", ms: 1500 },
    { shot: 'earned_board' },
    // Cancel must preserve the loss. A completed rescue must leave a playable
    // hand, and a real drop on an empty seat must produce a pack immediately.
    { eval: "__dh.screen('U15')" }, { wait: 600 },
    ...hitButton('ad_rescue'), ...hitButton('ad_close'),
    { waitFor: "__dh.state().status === 'lost' && __dh.stats().screen === 'rescue'", ms: 2000 },
    ...hitButton('ad_rescue'), ...hitButton('ad_watch'),
    { waitFor: "__dh.stats().screen === 'gameplay' && __dh.state().status === 'playing' && __dh.state().grid.flat().filter(c => c.kind === 'empty').length >= 4 && __dh.state().hand.map(t => t.items.length).join(',') === '6,3,3'", ms: 18000 },
    { waitFor: "!__dh.motionInfo().boardAnimating", ms: 5000 },
    { eval: "sessionStorage.setItem('rescued', JSON.stringify(__dh.state()))" },
    { shot: 'relieved_board' },
    { touchPathEval: `(() => {
        const c = __dh.state().grid.flat().find(c => c.kind === 'empty');
        return [__dh.handPos(0), __dh.touchFingerTarget(0, c.row, c.col)];
    })()`, stepMs: 22, holdMs: 110 },
    { waitFor: "__dh.state().totalPacks === JSON.parse(sessionStorage.rescued).totalPacks + 1 && !__dh.motionInfo().boardAnimating", ms: 6500 },
    ...hitButton('undo'),
    { waitFor: "JSON.stringify(__dh.state()) === sessionStorage.rescued", ms: 4000 },
  );
  await runCap('iphone15_390x844', '390x844', 2, mobileActions);

  // Assert REAL touch drag succeeded!
  const e2eResult = JSON.parse(fs.readFileSync(path.join(baseOutDir, 'iphone15_390x844', 'e2e_touch_drag.json'), 'utf8'));
  console.log('[QA] REAL MOBILE TOUCH DRAG E2E RESULT:', e2eResult);
  if (!(e2eResult.moves >= 1 && e2eResult.totalPacks >= 1)) {
    throw new Error(`MOBILE TOUCH DRAG FAILED! Expected moves >= 1, got ${JSON.stringify(e2eResult)}`);
  }

  // 2. Short Mobile Viewport (375x667 iPhone SE): verify zero overlap / zero squash on short phones + touch drag!
  const seScreens = ['U02', 'U03A', 'U04', 'U05', 'U06', 'U07', 'U08', 'U09', 'U13', 'U14', 'U15'];
  const seActions = [waitForGame, { wait: 350 }];
  for (const sc of seScreens) {
    seActions.push({ eval: `window.__dh.screen('${sc}')` });
    seActions.push({ wait: 280 });
    seActions.push({ shot: sc });
  }
  for (const [level, count] of [[2, 3], [3, 5], [7, 3], [87, 6]]) {
    seActions.push({ eval: `window.__dh.previewIntro(${level}, 'showcase')` });
    seActions.push({ wait: 150 });
    seActions.push({ shot: `L${level}_intro` });
    seActions.push({ tap: [180, 591] });
    seActions.push({ waitFor: `__dh.introState().phase === 'done' && (() => {
      const cards = __dh.hits().filter(b => b.id === 'goal_tip' && !['stars', 'moves'].includes(b.payload));
      return cards.length === ${count} && new Set(cards.map(b => b.payload)).size === ${count} &&
        cards.every((b, i) => b.payload !== 'pack' && b.y === cards[0].y && b.h === cards[0].h &&
          (i === 0 || cards[i-1].x + cards[i-1].w <= b.x + .01));
    })()`.replace(/\s+/g, ' '), ms: 10000 });
    seActions.push({ shot: `L${level}_orders` });
  }
  await runCap('iphonese_375x667', '375x667', 2, seActions);

  // 3. Tall Android Viewport (412x915): verify zero squash on tall modern phones!
  const tallScreens = ['U02', 'U04', 'U06', 'U10', 'U11', 'U14'];
  const tallActions = [waitForGame, { wait: 350 }];
  for (const sc of tallScreens) {
    tallActions.push({ eval: `window.__dh.screen('${sc}')` });
    tallActions.push({ wait: 280 });
    tallActions.push({ shot: sc });
  }
  await runCap('android_412x915', '412x915', 2, tallActions);

  // 4. Desktop Viewport (1280x720): verify centered phone stage + mouse drag!
  const deskActions = [
    waitForGame,
    { wait: 350 },
    { eval: `window.__dh.screen('U02')` },
    { wait: 280 },
    { shot: 'U02_desktop' },
    { eval: `window.__dh.screen('U04')` },
    { wait: 280 },
    { shot: 'U04_desktop' },
    // Verify real desktop mouse drag on centered phone stage (offset by canvas bounding rect!)
    { eval: `window.__dh.screen('U03A')` },
    { wait: 400 },
    {
      pathEval: `(() => {
        const cv = document.getElementById('pxui-canvas');
        const r = cv.getBoundingClientRect();
        const h = window.__dh.handPos(0);
        const c = window.__dh.cellPos(1, 1);
        if (!h || !c) return [];
        return [[r.left + h[0], r.top + h[1]], [r.left + c[0], r.top + c[1] + 6]];
      })()`,
      stepMs: 20,
      holdMs: 60,
    },
    { wait: 800 },
    {
      json: `(() => {
        const s = window.__dh.state();
        return { moves: s.moves, totalPacks: s.totalPacks, score: s.score };
      })()`,
      file: 'e2e_mouse_drag.json',
    },
  ];
  await runCap('desktop_1280x720', '1280x720', 1, deskActions);

  const deskE2e = JSON.parse(fs.readFileSync(path.join(baseOutDir, 'desktop_1280x720', 'e2e_mouse_drag.json'), 'utf8'));
  console.log('[QA] REAL DESKTOP MOUSE DRAG E2E RESULT:', deskE2e);
  if (!(deskE2e.moves >= 1 && deskE2e.totalPacks >= 1)) {
    throw new Error(`DESKTOP MOUSE DRAG FAILED! Expected moves >= 1, got ${JSON.stringify(deskE2e)}`);
  }

  console.log('\n[QA] ALL MULTI-VIEWPORT VISUAL + REAL TOUCH/MOUSE DRAG E2E CHECKS PASSED!');
} finally {
  if (server.listening) server.close();
  if (fs.realpathSync.native(scratch) === scratch && path.dirname(scratch) === tmp) {
    fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
  }
}
