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

export default defineConfig(({ command, mode }) => ({
  base: './',
  root: ROOT,
  cacheDir: path.resolve(ROOT, '.vite'),
  resolve: {
    alias: [{ find: /^pxui\//, replacement: PXUI + '/' }],
    dedupe: ['three'],
  },
  define: {
    __DEV__: JSON.stringify(command === 'serve' || mode === 'gm'),
    __BRIM_WX_BUILD__: 'false',
    __BUILD__: JSON.stringify(stamp()),
  },
  optimizeDeps: { entries: ['index.html'] },
  server: {
    host: '127.0.0.1',
    port: 5269,
    strictPort: false,
    fs: { allow: [ROOT] },
    hmr: { overlay: false },
    watch: { ignored: ['**/out/**', '**/dist/**', '**/dist-gm/**', '**/dist-wx/**', '**/dist-wx-dev/**'] },
  },
  plugins: command === 'build' ? [
    {
      name: 'paint-loader-first',
      // Vite hoists the entry and fonts into <head>. Keep them after the
      // self-contained loading mark so it can paint during a streamed download.
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          const assets = /<script type="module"[^>]* src="[^"]+"><\/script>|<link rel="stylesheet"[^>]* href="[^"]+">/g;
          const tags = html.match(assets);
          if (!tags) return html;
          return html.replace(assets, '').replace('</body>', () => tags.join('\n') + '\n</body>');
        },
      },
    },
    viteSingleFile(),
  ] : [],
  build: {
    outDir: mode === 'gm' ? 'dist-gm' : 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 8000,
    reportCompressedSize: false,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globals: true,
  },
}));
