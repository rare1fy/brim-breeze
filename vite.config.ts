/// <reference types="vitest" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { realpathSync } from 'node:fs';

const ROOT = realpathSync.native(path.dirname(fileURLToPath(import.meta.url)));
const PXUI = path.resolve(ROOT, 'src/vendor/pxui');
const stamp = () => {
  const d = new Date(), z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
};

const TG_BOOT_SCRIPT = `<script data-sp-tg-boot>(function(){try{var l=window.location,h=l.hash||'',q=new URLSearchParams(l.search||'');if(h.indexOf('tgWebApp')!==-1){sessionStorage.setItem('__sp_tg_hash',h);}var isTg=!!(window.TelegramWebviewProxy||window.TelegramWebview||h.indexOf('tgWebApp')!==-1||q.get('tgWebAppStartParam')||sessionStorage.getItem('__telegram__initParams')||sessionStorage.getItem('__sp_tg_hash'));if(isTg&&!(window.Telegram&&window.Telegram.WebApp)){document.write('<scr'+'ipt src="https://telegram.org/js/telegram-web-app.js"><\\/scr'+'ipt>');}}catch(e){}})();</script>`;

export default defineConfig(({ command, mode }) => {
  const isTgBuild = mode === 'telegram';
  const cloud = mode === 'cloud';
  const splitAssets = isTgBuild || cloud;
  const localePolicy =
    process.env.BRIM_LOCALE_POLICY?.trim() ||
    (mode === 'en' || isTgBuild ? 'web-en' : 'web-zh');
  const isEnHtml = localePolicy === 'web-en' || localePolicy === 'telegram';
  const localizeHtmlPlugin = isEnHtml
    ? {
        name: 'localize-en-html',
        transformIndexHtml: {
          order: 'pre' as const,
          handler(html: string) {
            let out = html
              .replace('<html lang="zh-CN">', '<html lang="en">')
              .replace('<title>满盘啦！</title>', '<title>Brim &amp; Breeze</title>')
              .replace('aria-label="海边小铺准备中"', 'aria-label="Preparing your beach cafe"')
              .replace(
                'font-family: "BrimBreezeRounded",',
                'font-family: "BrimLatinRounded", "BrimBreezeRounded",',
              );
            if (isTgBuild) out = out.replace('</head>', `  ${TG_BOOT_SCRIPT}\n</head>`);
            return out;
          },
        },
      }
    : null;

  return {
    base: cloud ? '/brim-breeze/' : './',
    root: ROOT,
    publicDir: splitAssets ? false : 'public',
    cacheDir: path.resolve(ROOT, '.vite'),
    resolve: {
      alias: [{ find: /^pxui\//, replacement: PXUI + '/' }],
      dedupe: ['three'],
    },
    define: {
      __DEV__: JSON.stringify(command === 'serve' || mode === 'gm'),
      __BRIM_WX_BUILD__: 'false',
      __BRIM_LOCALE_POLICY__: JSON.stringify(localePolicy),
      __BUILD__: JSON.stringify(stamp()),
    },
    optimizeDeps: { entries: ['index.html'] },
    server: {
      host: '127.0.0.1',
      port: 5269,
      strictPort: false,
      fs: { allow: [ROOT] },
      hmr: { overlay: false },
      watch: {
        ignored: ['**/out/**', '**/dist/**', '**/dist-en/**', '**/dist-gm/**', '**/dist-wx/**', '**/dist-wx-dev/**'],
      },
    },
    plugins: [
      ...(localizeHtmlPlugin ? [localizeHtmlPlugin] : []),
      ...(cloud ? [{
        name: 'preload-game-fonts',
        transformIndexHtml: {
          order: 'post' as const,
          handler(_html: string, ctx: import('vite').IndexHtmlTransformContext) {
            // Start fonts alongside the JS download, before WebGL construction.
            return Object.keys(ctx.bundle ?? {}).filter(file => file.endsWith('.woff2')).map(file => ({
              tag: 'link',
              attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: 'anonymous',
                href: '/brim-breeze/' + file },
              injectTo: 'head-prepend' as const,
            }));
          },
        },
      }] : []),
      ...(command === 'build' && !splitAssets
        ? [
            {
              name: 'paint-loader-first',
              // Vite hoists the entry and fonts into <head>. Keep them after the
              // self-contained loading mark so it can paint during a streamed download.
              transformIndexHtml: {
                order: 'post' as const,
                handler(html: string) {
                  const assets =
                    /<script type="module"[^>]* src="[^"]+"><\/script>|<link rel="stylesheet"[^>]* href="[^"]+">/g;
                  const tags = html.match(assets);
                  if (!tags) return html;
                  return html.replace(assets, '').replace('</body>', () => tags.join('\n') + '\n</body>');
                },
              },
            },
            viteSingleFile(),
          ]
        : []),
    ],
    build: {
      outDir: cloud ? 'dist-cloud' : isTgBuild ? 'dist-tg' : mode === 'en' ? 'dist-en' : mode === 'gm' ? 'dist-gm' : 'dist',
      emptyOutDir: true,
      target: 'es2020',
      assetsInlineLimit: splitAssets ? 8192 : 100_000_000,
      rollupOptions: cloud ? {
        output: {
          manualChunks(id: string) {
            if (id.includes('/node_modules/three/')) return 'three';
            if (/\/(brimBreezeSprites|animalModelsData|shopSprites|sfxData|vistaLandmarksData)\.ts$/.test(id)) return 'art';
          },
        },
      } : undefined,
      chunkSizeWarningLimit: 8000,
      reportCompressedSize: false,
    },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
      globals: true,
    },
  };
});
