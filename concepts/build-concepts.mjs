import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const entries = [
  { id: 'codex_01_citypop', title: 'Codex 方案 1｜永井博 City-Pop 落日海滩吧台' },
  { id: 'codex_02_twilight', title: 'Codex 方案 2｜暮色霓虹海滨微醺吧' },
  { id: 'codex_03_vaporwave', title: 'Codex 方案 3｜糖果蒸汽波海景甜品露台' },
  { id: 'codex_3d_01_twilight', title: 'Codex 真 3D 方案 A｜暮色霓虹海滨微醺吧（真 3D 投影与海景）' },
  { id: 'codex_3d_02_coral_resort', title: 'Codex 真 3D 方案 B｜落日珊瑚海滩鸡尾酒吧（真 3D 卡通光影）' },
  { id: 'codex_bar_01_teak_neon', title: 'Codex 海滨吧台 3D-1｜暮色柚木霓虹海滩吧台（16% 远海 + 实景调酒台）' },
  { id: 'codex_bar_02_miami_tile', title: 'Codex 海滨吧台 3D-2｜迈阿密海蓝瓷砖落日吧台（16% 远海 + 实景调酒台）' },
];

mkdirSync(resolve('out/concepts/codex'), { recursive: true });

const filter = process.argv.slice(2);
for (const e of entries) {
  if (filter.length > 0 && !filter.includes(e.id)) continue;
  const src = resolve(`concepts/${e.id}.ts`);
  if (!existsSync(src)) {
    console.warn(`[skip] missing ${src}`);
    continue;
  }
  const res = await build({
    entryPoints: [src],
    bundle: true,
    minify: false,
    format: 'iife',
    target: ['es2020'],
    write: false,
  });
  const js = res.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>${e.title}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #1c1330; touch-action: none; }
  canvas#c { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>${js}</script>
</body>
</html>`;
  const outPath = resolve(`out/concepts/codex/${e.id}.html`);
  writeFileSync(outPath, html, 'utf8');
  console.log(`[ok] built ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}
