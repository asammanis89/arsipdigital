/**
 * Local API server for development (Spacefast's `sf dev` cannot run Functions).
 * Runs the exact same Hono app against a local SQLite file through the D1-compatible adapter.
 */
import { mkdirSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { migrate } from './db/migrations';
import { seed } from './db/seed';
import { createSqliteDb } from './db/sqlite-adapter';

const port = Number(process.env.API_PORT ?? 8790);
mkdirSync('.data', { recursive: true });
const db = createSqliteDb(process.env.SQLITE_FILE ?? '.data/arsipdigital.sqlite');

const applied = await migrate(db, 'sqlite');
if (applied.length) console.log('[dev] migrations applied:', applied.join(', '));
const users = Number((await db.prepare('SELECT COUNT(*) AS n FROM users').first<number>('n')) ?? 0);
if (users === 0) console.log('[dev] seeded demo data:', await seed(db));

const app = createApp(() => ({
  db,
  dialect: 'sqlite',
  setupToken: process.env.SETUP_TOKEN,
  demoMode: true,
  secureCookies: false, // http://localhost only
}));

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`[dev] ArsipDigital API on http://127.0.0.1:${port}/api`);
});
