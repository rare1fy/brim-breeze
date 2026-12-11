// Bundles & runs tools/audit-levels.ts in-memory with esbuild (zero extra deps).
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const outFile = join(tmpdir(), `patisserie-audit-${process.pid}.mjs`);
await build({
  entryPoints: ['tools/audit-levels.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  logLevel: 'silent',
});

try {
  execFileSync(process.execPath, [outFile, ...process.argv.slice(2)], { stdio: 'inherit' });
} finally {
  try {
    unlinkSync(outFile);
  } catch {
    // ignore cleanup errors
  }
}
