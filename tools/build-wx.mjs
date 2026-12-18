// WeChat Mini-Game Builder (dist-wx) for 《满盘啦！》
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const development = process.argv.includes('--dev');
const output = development ? 'dist-wx-dev' : 'dist-wx';
const outDir = path.join(rootDir, output);
const musicPackages = ['music', 'music2'].map(name => ({ name, root: name + '/' }));

// Replace only generated files. Developer Tools stores the AppID and private
// project preferences alongside them and a rebuild must leave those intact.
fs.mkdirSync(outDir, { recursive: true });

const wxPlugin = {
  name: 'wx-alias',
  setup(build) {
    build.onResolve({ filter: /^pxui\// }, (args) => {
      const sub = args.path.replace(/^pxui\//, '');
      return { path: path.join(rootDir, 'src/vendor/pxui', sub) };
    });
    // Strip Telegram SDK and English-only sprites/catalog from Chinese WeChat main package
    build.onResolve({ filter: /vendor\/tg-sdk\/tg-sdk\.mjs$/ }, () => ({
      path: 'tg-sdk-stub',
      namespace: 'wx-stub',
    }));
    build.onResolve({ filter: /assets\/localizedSprites(?:\.ts)?$/ }, () => ({
      path: 'en-sprites-stub',
      namespace: 'wx-stub',
    }));
    build.onResolve({ filter: /^\.\/en(?:\.ts)?$/ }, (args) => {
      if (args.importer.replace(/\\/g, '/').endsWith('/src/i18n/index.ts')) {
        return { path: 'en-messages-stub', namespace: 'wx-stub' };
      }
      return null;
    });
    if (!development) {
      build.onResolve({ filter: /tuningPanel(?:\.ts)?$/ }, () => ({
        path: 'tuning-stub',
        namespace: 'wx-stub',
      }));
    }
    build.onLoad({ filter: /.*/, namespace: 'wx-stub' }, (args) => {
      if (args.path === 'tg-sdk-stub') {
        return { contents: 'export function initTelegramGame(){return null;}', loader: 'js' };
      }
      if (args.path === 'tuning-stub') {
        return { contents: 'export class DifficultyTuningPanel { setOpen(){} }', loader: 'js' };
      }
      if (args.path === 'en-messages-stub') {
        return {
          contents: `export { ZH_MESSAGES as EN_MESSAGES } from ${JSON.stringify(path.join(rootDir, 'src/i18n/zh.ts'))};`,
          loader: 'js',
          resolveDir: path.join(rootDir, 'src/i18n'),
        };
      }
      return {
        contents: 'export const LOCALIZED_SPRITE_URIS={};export const LOCALIZED_SPRITE_META={};',
        loader: 'js',
      };
    });
  },
};

await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.ts')],
  bundle: true,
  loader: { '.webp': 'dataurl', '.mp3': 'file' },
  outbase: path.join(rootDir, 'src/assets'),
  assetNames: '[dir]/[name]',
  minify: true,
  legalComments: 'none',
  drop: development ? [] : ['console', 'debugger'],
  format: 'iife',
  target: ['es2015'],
  define: {
    __DEV__: JSON.stringify(development),
    __BRIM_WX_BUILD__: 'true',
    __BRIM_LOCALE_POLICY__: JSON.stringify('wechat'),
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)),
    __BRIM_WX_REWARDED_AD_UNIT_ID__: JSON.stringify(process.env.BRIM_WX_REWARDED_AD_UNIT_ID?.trim() ?? ''),
  },
  outfile: path.join(outDir, 'game.bundle.js'),
  plugins: [wxPlugin],
});

// Previous versions emitted the opening track in the main package. Only
// retire that generated copy when the new location has identical bytes.
const previousTrack = path.join(outDir, 'audio', 'courtyard.mp3');
if (
  fs.existsSync(previousTrack) &&
  fs.readFileSync(previousTrack).equals(fs.readFileSync(path.join(outDir, 'music2', 'courtyard.mp3')))
) {
  fs.unlinkSync(previousTrack);
}

// Copy subsetted rounded Chinese WOFF2 font for WeChat wx.loadFont()
const fontSrc = path.join(rootDir, 'public/fonts/BrimBreezeRounded-Bold.woff2');
const fontOutDir = path.join(outDir, 'fonts');
fs.mkdirSync(fontOutDir, { recursive: true });
const fontDst = path.join(fontOutDir, 'BrimBreezeRounded-Bold.woff2');
fs.copyFileSync(fontSrc, fontDst);
const fontBytes = fs.statSync(fontDst).size;
if (!fontBytes) throw new Error('Missing BrimBreezeRounded font');

// WebGLRenderer installs context-loss handlers during construction, before
// the first frame. Some Mini Game canvases do not implement DOM listeners.
const adapter = esbuild.transformSync(
  fs.readFileSync(path.join(rootDir, 'src/vendor/pxui/platform/minigame-adapter.js'), 'utf8'),
  { minify: true, target: 'es2015' },
).code;

const gameJs = `// WeChat Mini-Game Entry for 《满盘啦！》
${adapter}
if (typeof GameGlobal !== 'undefined' && typeof wx !== 'undefined') {
  if (typeof GameGlobal.Image === 'undefined' && typeof wx.createImage === 'function') {
    GameGlobal.Image = function () { return wx.createImage(); };
    if (typeof globalThis !== 'undefined') globalThis.Image = GameGlobal.Image;
  }
  if (typeof wx.loadFont === 'function') {
    try {
      GameGlobal.__BRIM_FONT__ = wx.loadFont('fonts/BrimBreezeRounded-Bold.woff2') || 'BrimBreezeRounded';
    } catch (e) {}
  }
}
require('./game.bundle.js');
`;

fs.writeFileSync(path.join(outDir, 'game.js'), gameJs, 'utf8');
fs.writeFileSync(
  path.join(outDir, 'game.json'),
  JSON.stringify(
    {
      deviceOrientation: 'portrait',
      showStatusBar: false,
      subpackages: musicPackages,
      networkTimeout: { request: 10000, downloadFile: 10000 },
    },
    null,
    2,
  ),
  'utf8',
);
const projectPath = path.join(outDir, 'project.config.json');
if (!fs.existsSync(projectPath)) fs.writeFileSync(
  projectPath,
  JSON.stringify(
    {
      description: '《满盘啦！》微信小游戏包',
      compileType: 'game',
      libVersion: '3.4.0',
      appid: 'touristappid',
      projectname: development ? '满盘啦！（开发版）' : '满盘啦！',
      setting: {
        urlCheck: false,
        es6: false,
        enhance: false,
        minified: true,
      },
    },
    null,
    2,
  ),
  'utf8',
);

const stat = fs.statSync(path.join(outDir, 'game.bundle.js'));
for (const { name } of musicPackages) {
  const dir = path.join(outDir, name);
  if (!fs.existsSync(dir) || !fs.readdirSync(dir).some(f => f.endsWith('.mp3'))) {
    throw new Error('Missing WeChat audio in ' + name);
  }
  // A Mini Game subpackage has its own entry even when its only payload is audio.
  fs.writeFileSync(path.join(dir, 'game.js'), '// Audio assets only.\n');
}
function packageSize(dir) {
  let size = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (dir === outDir && /^project\.(private\.)?config\.json$/.test(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Unexpected symlink in WeChat output: ' + file);
    if (dir === outDir && entry.isDirectory() && musicPackages.some(p => p.name === entry.name)) continue;
    size += entry.isDirectory() ? packageSize(file) : fs.statSync(file).size;
  }
  return size;
}
const totalBytes = packageSize(outDir);
for (const { name } of musicPackages) {
  const bytes = packageSize(path.join(outDir, name));
  console.log(`[wx] ${name} subpackage ${(bytes / 1024).toFixed(1)} KB`);
  if (bytes >= 4 * 1024 * 1024) throw new Error('Oversized music subpackage: ' + name);
}
const kb = (stat.size / 1024).toFixed(1);
const totalKb = (totalBytes / 1024).toFixed(1);
const otherKb = ((totalBytes - stat.size - fontBytes) / 1024).toFixed(1);
console.log(`[wx] Built ${output}/game.bundle.js (${kb} KB) + font (${(fontBytes / 1024).toFixed(1)} KB) + other (${otherKb} KB) = ${totalKb} KB — limit <4096 KB`);
if (totalBytes >= 4 * 1024 * 1024) {
  throw new Error(`WeChat main package exceeded 4MB limit (${totalKb} KB)`);
}
