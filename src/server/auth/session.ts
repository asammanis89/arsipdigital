import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Role } from '../../shared/constants';
import type { AppEnv, SessionUser } from '../context';
import { nowSql } from '../db/migrations';
import { clientIp } from '../services/activity';
import { randomToken, sha256Hex } from './password';

export const SESSION_COOKIE = 'arsip_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // one working day

/**
 * Creates a server-side session. The browser only receives a random token; the database stores
 * its SHA-256 hash, so a leaked database dump cannot be replayed as cookies.
 */
export async function startSession(c: Context<AppEnv>, userId: number) {
  const { db, secureCookies } = c.get('bindings');
  const token = randomToken();
  const id = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_TTL_MS);
  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, ip_address, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, userId, nowSql(expires), clientIp(c), (c.req.header('user-agent') ?? '').slice(0, 255), nowSql())
    .run();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: 'Lax',
    path: '/',
    expires,
  });
}

export async function endSession(c: Context<AppEnv>) {
  const { db, secureCookies } = c.get('bindings');
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookies });
}

/** Resolves the session cookie into a user. Responds 401 when missing, expired or deactivated. */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { db } = c.get('bindings');
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return c.json({ message: 'Silakan masuk terlebih dahulu.' }, 401);
  const sessionId = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.is_active, u.unit_id, un.name AS unit_name,
              CASE WHEN s.expires_at > ? THEN 1 ELSE 0 END AS is_valid
         FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN units un ON un.id = u.unit_id
        WHERE s.id = ?`,
    )
    .bind(nowSql(), sessionId)
    .first<SessionUser & { is_active: number; is_valid: number }>();
  if (!row || !Number(row.is_valid) || !Number(row.is_active)) {
    if (row) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return c.json({ message: 'Sesi berakhir. Silakan masuk kembali.' }, 401);
  }
  c.set('user', {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    unit_id: row.unit_id == null ? null : Number(row.unit_id),
    unit_name: row.unit_name ?? null,
  });
  c.set('sessionId', sessionId);
  await next();
};

/** Server-side role check. Hiding a button in the UI is never treated as authorization. */
export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!roles.includes(c.get('user').role)) {
      return c.json({ message: 'Anda tidak memiliki akses ke fitur ini.' }, 403);
    }
    await next();
  };
}

/**
 * CSRF defence for cookie-authenticated JSON APIs:
 *  - session cookie is SameSite=Lax (not sent on cross-site POST/PUT/DELETE),
 *  - state-changing requests must carry `X-Requested-With: fetch` (a custom header cannot be sent
 *    cross-origin without a CORS preflight, which this API never approves),
 *  - if an Origin header is present it must match the request host.
 */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method)) {
    if (c.req.header('x-requested-with') !== 'fetch') {
      return c.json({ message: 'Permintaan ditolak (CSRF).' }, 403);
    }
    const origin = c.req.header('origin');
    if (origin) {
      const requestHost = new URL(c.req.url).host;
      const forwardedHost = c.req.header('x-forwarded-host');
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        /* invalid origin header */
      }
      if (originHost !== requestHost && originHost !== forwardedHost) {
        return c.json({ message: 'Permintaan ditolak (origin tidak sah).' }, 403);
      }
    }
  }
  await next();
};

/**
 * Generic fixed-window rate limiting stored in the database (works the same on every engine).
 * Used for login attempts.
 */
export async function tooManyAttempts(c: Context<AppEnv>, key: string, max = 5, windowMs = 60 * 1000): Promise<boolean> {
  const { db } = c.get('bindings');
  const since = nowSql(new Date(Date.now() - windowMs));
  const count = await db
    .prepare('SELECT COUNT(*) AS n FROM rate_limits WHERE throttle_key = ? AND attempted_at >= ?')
    .bind(key, since)
    .first<number>('n');
  return Number(count ?? 0) >= max;
}

export async function recordAttempt(c: Context<AppEnv>, key: string) {
  const { db } = c.get('bindings');
  await db.prepare('INSERT INTO rate_limits (throttle_key, attempted_at) VALUES (?, ?)').bind(key, nowSql()).run();
}

export async function clearAttempts(c: Context<AppEnv>, key: string) {
  const { db } = c.get('bindings');
  const old = nowSql(new Date(Date.now() - 24 * 60 * 60 * 1000));
  await db.prepare('DELETE FROM rate_limits WHERE throttle_key = ? OR attempted_at < ?').bind(key, old).run();
}
