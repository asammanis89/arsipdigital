import { Hono, type MiddlewareHandler } from 'hono';
import { requireAuth, requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { migrate } from '../db/migrations';
import { seed, wipe } from '../db/seed';
import { HttpError } from '../http';
import { logActivity } from '../services/activity';

/**
 * One-off operational endpoints.
 *  - POST /api/setup/migrate and /api/setup/seed need `Authorization: Bearer <SETUP_TOKEN>`.
 *    Without a SETUP_TOKEN environment variable they answer 404, i.e. they do not exist.
 *  - POST /api/setup/demo-reset lets a signed-in administrator restore the synthetic demo data,
 *    only when DEMO_MODE=true.
 */
export const setupRoutes = new Hono<AppEnv>();

function timingSafeEqualText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const requireSetupToken: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { setupToken } = c.get('bindings');
  if (!setupToken || setupToken.length < 24) throw new HttpError(404, 'Not found.');
  const provided = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!timingSafeEqualText(provided, setupToken)) throw new HttpError(401, 'Token setup tidak valid.');
  await next();
};

setupRoutes.post('/migrate', requireSetupToken, async (c) => {
  const { db, dialect } = c.get('bindings');
  const applied = await migrate(db, dialect);
  return c.json({ applied });
});

setupRoutes.post('/seed', requireSetupToken, async (c) => {
  const { db, dialect } = c.get('bindings');
  await migrate(db, dialect);
  const existing = Number((await db.prepare('SELECT COUNT(*) AS n FROM users').first<number>('n')) ?? 0);
  if (existing > 0 && c.req.query('force') !== '1') {
    throw new HttpError(409, 'Database sudah berisi data. Tambahkan ?force=1 untuk menghapus dan mengisi ulang data demo.');
  }
  await wipe(db);
  const summary = await seed(db);
  return c.json({ seeded: summary });
});

setupRoutes.post('/demo-reset', requireAuth, requireRole('admin'), async (c) => {
  const { db, demoMode } = c.get('bindings');
  if (!demoMode) throw new HttpError(403, 'Reset data hanya tersedia pada mode demo.');
  await wipe(db);
  const summary = await seed(db);
  await logActivity(c, { action: 'demo_reset', description: 'Data demo dipulihkan ke kondisi awal', user: null });
  return c.json({ message: 'Data demo berhasil dipulihkan. Silakan masuk kembali.', seeded: summary });
});
