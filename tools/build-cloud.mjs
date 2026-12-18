// The public site caches versioned assets; the regular build stays a portable HTML.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, normalizePath } from 'vite';

// Keep the actual Chinese copy, digits, punctuation and symbols for all three
// weights. Never rewrite the source fonts shared by standalone, TG and WeChat.
const scratch = mkdtempSync(join(tmpdir(), 'brim-web-fonts-'));
try {
  const chars = new Set(Array.from(readFileSync('index.html', 'utf8')));
  for (const file of readdirSync('src', { recursive: true })) {
    if (!file.endsWith('.ts')) continue;
    for (const char of readFileSync(join('src', file), 'utf8')) chars.add(char);
  }
  const textFile = join(scratch, 'text.txt');
  writeFileSync(textFile, [...chars].sort().join(''));
  for (const weight of ['Medium', 'Bold', 'Heavy']) {
    const name = 'BrimBreezeRounded-' + weight + '.woff2';
    execFileSync(process.env.PYTHON || 'python', [
      '-m', 'fontTools.subset', join('public', 'fonts', name),
      '--text-file=' + textFile, '--flavor=woff2', '--no-recalc-timestamp',
      '--output-file=' + join(scratch, name),
    ], { stdio: 'inherit' });
  }
  await build({
    mode: 'cloud',
    resolve: { alias: [{
      find: /^\.\.\/\.\.\/public\/fonts\/(BrimBreezeRounded-\w+\.woff2)$/,
      replacement: normalizePath(scratch) + '/$1',
    }] },
  });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
