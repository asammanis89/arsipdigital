import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestDatabase, createTestApp, SETUP_TOKEN, type TestApp } from './helpers';

afterAll(closeTestDatabase);

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });

describe('master data', () => {
  it('lists classifications and units with usage counts', async () => {
    const cookie = await t.login('staf');
    const k = (await json(await t.request('/classifications', { cookie }))).body.data;
    expect(k).toHaveLength(10);
    expect(k.reduce((s: number, x: any) => s + x.archive_count, 0)).toBe(60);
    expect(k.find((x: any) => x.code === 'KP.01')).toMatchObject({ name: 'Kepegawaian', default_access: 'terbatas', retention_active_years: 5 });
    const units = (await json(await t.request('/units', { cookie }))).body.data;
    expect(units).toHaveLength(6);
    expect(units.find((u: any) => u.code === 'BKD').user_count).toBe(1);
  });

  it('classifications: arsiparis may write, staff may not; duplicate 409; in use 409', async () => {
    const arsiparis = await t.login('arsiparis');
    const body = { code: 'ks.02', name: 'Kesehatan Lingkungan', description: null, retention_active_years: 2, retention_inactive_years: 3, default_access: 'biasa' };
    expect((await t.request('/classifications', { method: 'POST', cookie: await t.login('staf'), json: body })).status).toBe(403);
    const created = await json(await t.request('/classifications', { method: 'POST', cookie: arsiparis, json: body }));
    expect(created.status).toBe(201);
    expect((await json(await t.request(`/classifications/${created.body.data.id}`, { cookie: arsiparis }))).body.data.code).toBe('KS.02');
    expect((await t.request('/classifications', { method: 'POST', cookie: arsiparis, json: body })).status).toBe(409);
    expect((await t.request('/classifications', { method: 'POST', cookie: arsiparis, json: { ...body, code: 'KS/02' } })).status).toBe(422);
    expect((await t.request(`/classifications/${await t.classificationId('KP.01')}`, { method: 'DELETE', cookie: arsiparis })).status).toBe(409);
    expect((await t.request(`/classifications/${created.body.data.id}`, { method: 'DELETE', cookie: arsiparis })).status).toBe(200);
  });

  it('units: admin only; in use 409', async () => {
    const admin = await t.login('admin');
    expect((await t.request('/units', { method: 'POST', cookie: await t.login('arsiparis'), json: { code: 'DLH', name: 'Dinas Lingkungan Hidup' } })).status).toBe(403);
    const created = await json(await t.request('/units', { method: 'POST', cookie: admin, json: { code: 'dlh', name: 'Dinas Lingkungan Hidup Kabupaten Contoh' } }));
    expect(created.status).toBe(201);
    expect((await t.request('/units', { method: 'POST', cookie: admin, json: { code: 'DLH', name: 'Lain' } })).status).toBe(409);
    expect((await t.request(`/units/${await t.unitId('BKD')}`, { method: 'DELETE', cookie: admin })).status).toBe(409);
    expect((await t.request(`/units/${created.body.data.id}`, { method: 'PUT', cookie: admin, json: { code: 'DLH', name: 'Dinas Lingkungan Hidup' } })).status).toBe(200);
    expect((await t.request(`/units/${created.body.data.id}`, { method: 'DELETE', cookie: admin })).status).toBe(200);
  });
});

describe('dashboard and reports', () => {
  it('admin dashboard covers everything', async () => {
    const { body } = await json(await t.request('/dashboard', { cookie: await t.login('admin') }));
    expect(body.counts).toMatchObject({ total: 60, dipinjam: 5, terlambat: 2, menunggu: 3 });
    expect(body.counts.aktif + body.counts.inaktif + body.counts.usul_musnah).toBe(60);
    expect(body.by_classification.reduce((s: number, r: any) => s + r.total, 0)).toBe(60);
    expect(body.by_year.map((r: any) => r.label)).toEqual(['2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
    expect(body.loans_due.length).toBe(5);
    const dues = body.loans_due.map((l: any) => l.due_date);
    expect([...dues].sort()).toEqual(dues);
    expect(body.loans_due[0].overdue).toBe(true);
    expect(body.recent.length).toBe(8);
    expect(body.recent[0]).toHaveProperty('archive_code');
  });

  it('staff dashboard counts only visible archives and own loans', async () => {
    const cookie = await t.login('staf');
    const { body } = await json(await t.request('/dashboard', { cookie }));
    const visible = (await json(await t.request('/archives', { cookie }))).body.meta.total;
    expect(body.counts.total).toBe(visible);
    expect(body.counts.total).toBeLessThan(60);
    expect(body.by_classification.reduce((s: number, r: any) => s + r.total, 0)).toBe(visible);
    const mine = (await json(await t.request('/loans', { cookie }))).body.data;
    expect(body.counts.dipinjam).toBe(mine.filter((l: any) => l.status === 'dipinjam').length);
    expect(body.counts.menunggu).toBe(mine.filter((l: any) => l.status === 'diajukan').length);
    expect(body.loans_due.every((l: any) => l.borrower_name === 'Staf BKD Demo')).toBe(true);
    const codes = new Set<string>();
    for (const e of body.recent) codes.add(e.archive_code);
    const rahasia = await t.db.prepare("SELECT code FROM archives WHERE access_level = 'rahasia'").all<{ code: string }>();
    expect(rahasia.results.some((r) => codes.has(r.code))).toBe(false);
  });

  it('reports group by classification, unit and year', async () => {
    const cookie = await t.login('arsiparis');
    expect((await t.request('/reports', { cookie: await t.login('staf') })).status).toBe(403);
    const byClass = (await json(await t.request('/reports?group=classification', { cookie }))).body;
    expect(byClass.rows).toHaveLength(10);
    expect(byClass.rows.reduce((s: number, r: any) => s + r.total, 0)).toBe(60);
    expect(byClass.rows.reduce((s: number, r: any) => s + r.dipinjam, 0)).toBe(5);
    for (const r of byClass.rows) expect(r.aktif + r.inaktif + r.usul_musnah).toBe(r.total);
    expect(byClass.rows[0].label).toMatch(/^[A-Z]{2}\.\d{2} /);
    // 2 still overdue + 1 returned after its due date
    expect(byClass.loans).toMatchObject({ total: 15, dikembalikan: 5, terlambat: 3 });
    expect(byClass.loans.rata_hari).toBeGreaterThan(0);

    const byUnit = (await json(await t.request('/reports?group=unit', { cookie }))).body;
    expect(byUnit.rows).toHaveLength(6);
    const year = (await json(await t.request('/reports?group=year&year=2024', { cookie }))).body;
    expect(year.rows.map((r: any) => r.label)).toEqual(['2024']);
    const count2024 = Number(await t.db.prepare('SELECT COUNT(*) AS n FROM archives WHERE year = 2024').first<number>('n'));
    expect(year.rows[0].total).toBe(count2024);
    const classYear = (await json(await t.request('/reports?group=classification&year=2024', { cookie }))).body;
    expect(classYear.rows.reduce((s: number, r: any) => s + r.total, 0)).toBe(count2024);
  });
});

describe('users', () => {
  it('requires a unit for staff and blocks deleting borrowers', async () => {
    const admin = await t.login('admin');
    const base = { name: 'Staf Baru Uji', email: 'staf.baru@arsip-demo.test', role: 'staf', is_active: true, password: 'Rahasia123' };
    const noUnit = await json(await t.request('/users', { method: 'POST', cookie: admin, json: base }));
    expect(noUnit.status).toBe(422);
    expect(noUnit.body.errors.unit_id).toBeDefined();
    expect((await t.request('/users', { method: 'POST', cookie: admin, json: { ...base, unit_id: await t.unitId('DISDIK') } })).status).toBe(201);
    const list = (await json(await t.request('/users?role=staf', { cookie: admin }))).body.data;
    expect(list.find((u: any) => u.email === base.email)).toMatchObject({ unit_code: 'DISDIK' });
    expect((await t.request('/users', { cookie: await t.login('arsiparis') })).status).toBe(403);

    const borrower = await t.db.prepare("SELECT id FROM users WHERE email = 'staf.disdik@arsip-demo.test'").first<{ id: number }>();
    expect((await t.request(`/users/${borrower!.id}`, { method: 'DELETE', cookie: admin })).status).toBe(409);
  });
});

describe('security', () => {
  it('rejects writes without the CSRF header or from a foreign origin', async () => {
    const cookie = await t.login('admin');
    const body = { archive_id: 1, purpose: 'Keperluan pengujian keamanan.', days: 2 };
    expect((await t.request('/loans', { method: 'POST', cookie, json: body, headers: { 'x-requested-with': 'nope' } })).status).toBe(403);
    expect((await t.request('/loans', { method: 'POST', cookie, json: body, headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await t.request('/archives/1', { method: 'DELETE', cookie, headers: { 'x-requested-with': '' } })).status).toBe(403);
  });

  it('protects the shared demo accounts in demo mode', async () => {
    const demo = await createTestApp({ demoMode: true });
    const admin = await demo.login('admin');
    const staf = await demo.db.prepare("SELECT id, unit_id FROM users WHERE email = 'staf@arsip-demo.test'").first<{ id: number; unit_id: number }>();
    const update = { name: 'Staf BKD Demo', email: 'lain@arsip-demo.test', role: 'staf', unit_id: staf!.unit_id, is_active: true, password: '' };
    expect((await demo.request(`/users/${staf!.id}`, { method: 'PUT', cookie: admin, json: update })).status).toBe(403);
    expect((await demo.request(`/users/${staf!.id}`, { method: 'DELETE', cookie: admin })).status).toBe(403);
    const own = await demo.request('/auth/password', {
      method: 'POST',
      cookie: await demo.login('staf'),
      json: { current_password: 'Demo12345', password: 'BaruSekali123', password_confirmation: 'BaruSekali123' },
    });
    expect(own.status).toBe(403);
    // Name changes are still allowed.
    expect((await demo.request(`/users/${staf!.id}`, { method: 'PUT', cookie: admin, json: { ...update, email: 'staf@arsip-demo.test', name: 'Staf BKD' } })).status).toBe(200);

    const reset = await json(await demo.request('/setup/demo-reset', { method: 'POST', cookie: admin }));
    expect(reset.status).toBe(200);
    expect(reset.body.seeded).toMatchObject({ archives: 60, loans: 15 });
  });

  it('setup endpoints need the setup token', async () => {
    expect((await t.request('/setup/seed', { method: 'POST' })).status).toBe(401);
    const headers = { authorization: `Bearer ${SETUP_TOKEN}` };
    expect((await t.request('/setup/seed', { method: 'POST', headers })).status).toBe(409);
    const forced = await json(await t.request('/setup/seed?force=1', { method: 'POST', headers }));
    expect(forced.body.seeded).toMatchObject({ units: 6, classifications: 10, archives: 60 });
    expect((await t.request('/setup/demo-reset', { method: 'POST', cookie: await t.login('admin') })).status).toBe(403);
  });

  it('keeps the activity log admin-only and records archive actions', async () => {
    const admin = await t.login('admin');
    expect((await t.request('/activity-logs', { cookie: await t.login('arsiparis') })).status).toBe(403);
    const logs = (await json(await t.request('/activity-logs?action=login', { cookie: admin }))).body;
    expect(logs.meta.total).toBeGreaterThanOrEqual(2);
    expect(logs.actions).toContain('downloaded');
  });
});
