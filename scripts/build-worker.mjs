// Bundles the API (src/worker.ts + Hono + zod) into one ES module for Spacefast Functions.
// Output: dist/functions/api/[...rest].js → the file router claims /api and everything under it.
import { build } from 'esbuild';
import { statSync } from 'node:fs';

const outfile = 'dist/functions/api/[...rest].js';
await build({
  entryPoints: ['src/worker.ts'],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  // node:sqlite is only used by the local adapter, which the worker never imports.
  external: ['node:*'],
  mainFields: ['module', 'main'],
  conditions: ['worker', 'browser', 'import'],
});
const kb = (statSync(outfile).size / 1024).toFixed(1);
console.log(`[build-worker] ${outfile} (${kb} KiB)`);
