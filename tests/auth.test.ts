import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS, createTestApp } from './helpers';
import { closeTestDatabase } from './helpers';

afterAll(closeTestDatabase);

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeEach(async () => {
  t = await createTestApp();
});

describe('authentication', () => {
  it('logs in with demo credentials and sets an HttpOnly session cookie', async () => {
    const res = await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.admin, password: 'Demo12345' } });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toMatch(/arsip_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('stores only a hash of the session token', async () => {
    const cookie = await t.login('admin');
    const token = cookie.split('=')[1]!;
    const row = await t.db.prepare('SELECT id FROM sessions').first<{ id: string }>();
    expect(row!.id).not.toBe(token);
    expect(row!.id).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects a wrong password with a generic message', async () => {
    const res = await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.admin, password: 'wrong-password' } });
    expect(res.status).toBe(422);
    const unknown = await t.request('/auth/login', { method: 'POST', json: { email: 'nobody@arsip-demo.test', password: 'wrong' } });
    expect(unknown.status).toBe(422);
    expect((await res.json()).message).toBe((await unknown.json()).message);
  });

  it('validates the login payload', async () => {
    const res = await t.request('/auth/login', { method: 'POST', json: { email: 'not-an-email', password: '' } });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.errors.email).toBeDefined();
    expect(body.errors.password).toBeDefined();
  });

  it('throttles after 5 failed attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.arsiparis, password: 'bad' } });
    }
    const res = await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.arsiparis, password: 'Demo12345' } });
    expect(res.status).toBe(429);
  });

  it('refuses deactivated accounts', async () => {
    await t.db.prepare('UPDATE users SET is_active = 0 WHERE email = ?').bind(ACCOUNTS.arsiparis).run();
    const res = await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.arsiparis, password: 'Demo12345' } });
    expect(res.status).toBe(422);
  });

  it('includes the work unit of staff in /auth/me', async () => {
    const cookie = await t.login('staf');
    const { user } = await (await t.request('/auth/me', { cookie })).json();
    expect(user).toMatchObject({ role: 'staf', unit_id: await t.unitId('BKD'), unit_name: 'Badan Kepegawaian Daerah Kabupaten Contoh' });
  });

  it('reports health with the app name', async () => {
    const body = await (await t.request('/health')).json();
    expect(body).toEqual({ status: 'ok', app: 'ArsipDigital', demo: false });
  });

  it('returns the current user and invalidates the session on logout', async () => {
    const cookie = await t.login('arsiparis');
    const me = await t.request('/auth/me', { cookie });
    expect((await me.json()).user.role).toBe('arsiparis');
    expect((await t.request('/auth/logout', { method: 'POST', cookie })).status).toBe(200);
    expect((await t.request('/auth/me', { cookie })).status).toBe(401);
  });

  it('rejects requests without a session', async () => {
    for (const path of ['/archives', '/dashboard', '/loans', '/classifications', '/units', '/reports', '/users', '/activity-logs']) {
      expect((await t.request(path)).status, path).toBe(401);
    }
  });

  it('rejects state-changing requests without the CSRF header or from a foreign origin', async () => {
    const cookie = await t.login('admin');
    const noHeader = await t.request('/auth/logout', { method: 'POST', cookie, headers: { 'x-requested-with': '' } });
    expect(noHeader.status).toBe(403);
    const foreign = await t.request('/auth/logout', { method: 'POST', cookie, headers: { origin: 'https://evil.example' } });
    expect(foreign.status).toBe(403);
  });

  it('changes the password only with the correct current password', async () => {
    const cookie = await t.login('staf');
    const wrong = await t.request('/auth/password', { method: 'POST', cookie, json: { current_password: 'x', password: 'BaruSekali123', password_confirmation: 'BaruSekali123' } });
    expect(wrong.status).toBe(422);
    const weak = await t.request('/auth/password', { method: 'POST', cookie, json: { current_password: 'Demo12345', password: 'short', password_confirmation: 'short' } });
    expect(weak.status).toBe(422);
    const ok = await t.request('/auth/password', { method: 'POST', cookie, json: { current_password: 'Demo12345', password: 'BaruSekali123', password_confirmation: 'BaruSekali123' } });
    expect(ok.status).toBe(200);
    await expect(t.login('staf', 'BaruSekali123')).resolves.toMatch(/arsip_session=/);
  });

  it('writes login and failed-login events to the activity log', async () => {
    await t.login('admin');
    await t.request('/auth/login', { method: 'POST', json: { email: ACCOUNTS.admin, password: 'bad' } });
    const { results } = await t.db.prepare('SELECT action FROM activity_logs ORDER BY id').all<{ action: string }>();
    expect(results.map((r) => r.action)).toEqual(['login', 'login_failed']);
  });
});
