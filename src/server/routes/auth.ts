import { Hono } from 'hono';
import { changePasswordSchema, loginSchema } from '../../shared/schemas';
import { hashPassword, verifyPassword } from '../auth/password';
import { clearAttempts, endSession, recordAttempt, requireAuth, startSession, tooManyAttempts } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { isProtectedDemoAccount } from '../db/seed';
import { HttpError, readJson, validate } from '../http';
import { clientIp, logActivity } from '../services/activity';

export const authRoutes = new Hono<AppEnv>();

// A real hash of a random string: verifying against it keeps the response time of
// "unknown email" equal to "wrong password", so emails cannot be enumerated by timing.
let dummyHash: Promise<string> | null = null;

authRoutes.post('/login', async (c) => {
  const { db } = c.get('bindings');
  const input = validate(loginSchema, await readJson(c));
  const throttleKey = `${input.email}|${clientIp(c) ?? 'unknown'}`;

  if (await tooManyAttempts(c, throttleKey)) {
    throw new HttpError(429, 'Terlalu banyak percobaan masuk. Coba lagi dalam 1 menit.');
  }

  const user = await db
    .prepare('SELECT id, name, email, role, password_hash, is_active FROM users WHERE email = ?')
    .bind(input.email)
    .first<{ id: number; name: string; email: string; role: string; password_hash: string; is_active: number }>();

  dummyHash ??= hashPassword(crypto.randomUUID());
  const valid = await verifyPassword(input.password, user?.password_hash ?? (await dummyHash));

  if (!user || !valid || !Number(user.is_active)) {
    await recordAttempt(c, throttleKey);
    await logActivity(c, {
      action: 'login_failed',
      description: `Percobaan masuk gagal untuk ${input.email}`,
      user: null,
    });
    // Same message for every failure reason (no account enumeration).
    throw new HttpError(422, 'Email atau kata sandi salah, atau akun nonaktif.', {
      email: ['Email atau kata sandi salah, atau akun nonaktif.'],
    });
  }

  await clearAttempts(c, throttleKey);
  await startSession(c, Number(user.id));
  await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(nowSql(), user.id).run();
  await logActivity(c, {
    action: 'login',
    description: `${user.name} masuk ke sistem`,
    user: { id: Number(user.id), name: user.name },
    subjectType: 'user',
    subjectId: Number(user.id),
  });
  return c.json({ message: 'Berhasil masuk.', role: user.role });
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const user = c.get('user');
  await logActivity(c, { action: 'logout', description: `${user.name} keluar dari sistem`, subjectType: 'user', subjectId: user.id });
  await endSession(c);
  return c.json({ message: 'Berhasil keluar.' });
});

authRoutes.get('/me', requireAuth, (c) => c.json({ user: c.get('user') }));

authRoutes.post('/password', requireAuth, async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const input = validate(changePasswordSchema, await readJson(c));
  if (isProtectedDemoAccount(c.get('bindings').demoMode, user.email)) {
    throw new HttpError(403, 'Kata sandi akun demo bersama tidak dapat diganti. Buat akun baru melalui Manajemen Akun untuk mencoba fitur ini.');
  }
  const row = await db.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(input.current_password, row.password_hash))) {
    throw new HttpError(422, 'Kata sandi saat ini salah.', { current_password: ['Kata sandi saat ini salah.'] });
  }
  await db
    .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(input.password), nowSql(), user.id)
    .run();
  // Sign out every other device that used the old password.
  await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(user.id, c.get('sessionId')).run();
  await logActivity(c, { action: 'password_changed', description: `${user.name} mengganti kata sandi`, subjectType: 'user', subjectId: user.id });
  return c.json({ message: 'Kata sandi berhasil diganti.' });
});
