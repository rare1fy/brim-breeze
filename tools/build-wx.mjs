// WeChat Mini-Game Builder (dist-wx) for 《满杯海风》 (Brim & Breeze)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const development = process.argv.includes('--dev');
const output = development ? 'dist-wx-dev' : 'dist-wx';
const outDir = path.join(rootDir, output);

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const wxPlugin = {
  name: 'wx-alias',
  setup(build) {
    build.onResolve({ filter: /^pxui\// }, (args) => {
      const sub = args.path.replace(/^pxui\//, '');
      return { path: path.join(rootDir, 'src/vendor/pxui', sub) };
    });
  },
};

await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2015'],
  define: {
    __DEV__: JSON.stringify(development),
    __BRIM_WX_BUILD__: 'true',
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)),
    __BRIM_WX_REWARDED_AD_UNIT_ID__: JSON.stringify(process.env.BRIM_WX_REWARDED_AD_UNIT_ID?.trim() ?? ''),
  },
  outfile: path.join(outDir, 'game.bundle.js'),
  plugins: [wxPlugin],
});

// Copy subsetted rounded Chinese WOFF2 font for WeChat wx.loadFont()
const fontSrc = path.join(rootDir, 'public/fonts/BrimBreezeRounded-Bold.woff2');
let fontBytes = 0;
if (fs.existsSync(fontSrc)) {
  const fontOutDir = path.join(outDir, 'fonts');
  fs.mkdirSync(fontOutDir, { recursive: true });
  const fontDst = path.join(fontOutDir, 'BrimBreezeRounded-Bold.woff2');
  fs.copyFileSync(fontSrc, fontDst);
  fontBytes = fs.statSync(fontDst).size;
}

const gameJs = `// WeChat Mini-Game Entry for 《满杯海风》 (Brim & Breeze)
if (typeof GameGlobal !== 'undefined' && typeof wx !== 'undefined') {
  if (!GameGlobal.canvas) GameGlobal.canvas = wx.createCanvas();
  if (typeof GameGlobal.Image === 'undefined' && typeof wx.createImage === 'function') {
    GameGlobal.Image = function () { return wx.createImage(); };
    globalThis.Image = GameGlobal.Image;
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
      networkTimeout: { request: 10000, downloadFile: 10000 },
    },
    null,
    2,
  ),
  'utf8',
);
fs.writeFileSync(
  path.join(outDir, 'project.config.json'),
  JSON.stringify(
    {
      description: '满杯海风 Brim & Breeze 微信小游戏包',
      compileType: 'game',
      libVersion: '3.4.0',
      appid: 'touristappid',
      projectname: development ? 'brim-breeze-dev' : 'brim-breeze',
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
const totalBytes = stat.size + fontBytes;
const kb = (stat.size / 1024).toFixed(1);
const totalKb = (totalBytes / 1024).toFixed(1);
console.log(`[wx] Built ${output}/game.bundle.js (${kb} KB) + font (${(fontBytes / 1024).toFixed(1)} KB) = ${totalKb} KB — limit 4096 KB`);
if (totalBytes > 4 * 1024 * 1024) {
  throw new Error(`WeChat main package exceeded 4MB limit (${totalKb} KB)`);
}
