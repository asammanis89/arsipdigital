import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { todaySql } from '../src/server/db/migrations';
import { closeTestDatabase, createTestApp, type TestApp } from './helpers';

afterAll(closeTestDatabase);

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const FREE_OTHER_UNIT = "a.access_level = 'biasa' AND u.code <> 'BKD' AND NOT EXISTS (SELECT 1 FROM loans l WHERE l.archive_id = a.id)";
const purpose = 'Bahan penyusunan laporan kinerja unit.';

describe('loan state machine', () => {
  it('seeds every state, including two overdue loans', async () => {
    const cookie = await t.login('admin');
    const all = await json(await t.request('/loans?scope=all', { cookie }));
    expect(all.body.meta.total).toBe(15);
    const counts: Record<string, number> = {};
    for (const status of ['diajukan', 'dipinjam', 'dikembalikan', 'ditolak', 'terlambat']) {
      counts[status] = (await json(await t.request(`/loans?status=${status}`, { cookie }))).body.meta.total;
    }
    expect(counts).toEqual({ diajukan: 3, dipinjam: 5, dikembalikan: 5, ditolak: 2, terlambat: 2 });
    const overdue = (await json(await t.request('/loans?status=terlambat', { cookie }))).body.data;
    expect(overdue.every((l: any) => l.overdue === true && l.status === 'dipinjam' && l.due_date < todaySql())).toBe(true);
  });

  it('request → approve (due = today + days) → return', async () => {
    const staff = await t.login('staf');
    const arsiparis = await t.login('arsiparis');
    const archive = await t.findArchive(FREE_OTHER_UNIT);

    const created = await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 5 } }));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: 'diajukan', archive_code: archive.code, borrower_name: 'Staf BKD Demo', due_date: null, overdue: false });
    const id = created.body.data.id;

    expect((await t.request(`/loans/${id}/approve`, { method: 'POST', cookie: staff, json: {} })).status).toBe(403);
    expect((await t.request(`/loans/${id}/return`, { method: 'POST', cookie: arsiparis })).status).toBe(409);

    const approved = await json(await t.request(`/loans/${id}/approve`, { method: 'POST', cookie: arsiparis, json: { note: 'Silakan' } }));
    expect(approved.status).toBe(200);
    expect(approved.body.data).toMatchObject({ status: 'dipinjam', due_date: todaySql(5), decided_by_name: 'Arsiparis Demo', decision_note: 'Silakan' });
    expect((await t.request(`/loans/${id}/approve`, { method: 'POST', cookie: arsiparis, json: {} })).status).toBe(409);

    const detail = (await json(await t.request(`/archives/${archive.id}`, { cookie: staff }))).body.data;
    expect(detail.open_loan).toMatchObject({ id, status: 'dipinjam', due_date: todaySql(5) });
    expect(detail.events.some((e: any) => e.type === 'dipinjam')).toBe(true);

    const returned = await json(await t.request(`/loans/${id}/return`, { method: 'POST', cookie: arsiparis }));
    expect(returned.body.data.status).toBe('dikembalikan');
    expect(returned.body.data.returned_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect((await t.request(`/loans/${id}/return`, { method: 'POST', cookie: arsiparis })).status).toBe(409);
    const after = (await json(await t.request(`/archives/${archive.id}`, { cookie: staff }))).body.data;
    expect(after.open_loan).toBeNull();
    expect(after.events.some((e: any) => e.type === 'dikembalikan')).toBe(true);

    // The archive can be borrowed again once returned.
    const again = await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 2 } }));
    expect(again.status).toBe(201);

    // The approver may change the period; out-of-range values are refused.
    const againId = again.body.data.id;
    expect((await t.request(`/loans/${againId}/approve`, { method: 'POST', cookie: arsiparis, json: { days: 15 } })).status).toBe(422);
    const adjusted = await json(await t.request(`/loans/${againId}/approve`, { method: 'POST', cookie: arsiparis, json: { days: 7 } }));
    expect(adjusted.body.data).toMatchObject({ status: 'dipinjam', due_date: todaySql(7), days: 7 });
  });

  it('allows one open loan per archive (409)', async () => {
    const staff = await t.login('staf');
    const other = await t.login('stafDinkes');
    const archive = await t.findArchive("a.access_level = 'biasa' AND NOT EXISTS (SELECT 1 FROM loans l WHERE l.archive_id = a.id)");
    expect((await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 3 } })).status).toBe(201);
    const again = await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 3 } });
    expect(again.status).toBe(409);
    expect((await t.request('/loans', { method: 'POST', cookie: other, json: { archive_id: archive.id, purpose, days: 3 } })).status).toBe(409);
    // Also enforced by the database itself.
    const loan = await t.db.prepare('SELECT borrower_id FROM loans WHERE archive_id = ?').bind(archive.id).first<{ borrower_id: number }>();
    await expect(
      t.db
        .prepare("INSERT INTO loans (archive_id, open_archive_id, borrower_id, purpose, days, status, requested_at) VALUES (?, ?, ?, 'x', 1, 'diajukan', '2026-01-01 00:00:00')")
        .bind(archive.id, archive.id, loan!.borrower_id)
        .run(),
    ).rejects.toThrow();
  });

  it('rejects with a note and frees the archive', async () => {
    const staff = await t.login('staf');
    const admin = await t.login('admin');
    const archive = await t.findArchive(FREE_OTHER_UNIT);
    const id = (await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 3 } }))).body.data.id;
    expect((await t.request(`/loans/${id}/reject`, { method: 'POST', cookie: admin, json: { note: 'no' } })).status).toBe(422);
    const rejected = await json(await t.request(`/loans/${id}/reject`, { method: 'POST', cookie: admin, json: { note: 'Arsip sedang diperiksa.' } }));
    expect(rejected.body.data).toMatchObject({ status: 'ditolak', decision_note: 'Arsip sedang diperiksa.', decided_by_name: 'Admin Demo' });
    expect((await t.request(`/loans/${id}/approve`, { method: 'POST', cookie: admin, json: {} })).status).toBe(409);
    expect((await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 3 } })).status).toBe(201);
  });

  it('validates purpose and days', async () => {
    const staff = await t.login('staf');
    const archive = await t.findArchive(FREE_OTHER_UNIT);
    const res = await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose: 'pendek', days: 15 } }));
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.errors).sort()).toEqual(['days', 'purpose']);
    expect((await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 0 } })).status).toBe(422);
  });

  it('computes overdue from the due date', async () => {
    const staff = await t.login('staf');
    const arsiparis = await t.login('arsiparis');
    const archive = await t.findArchive(FREE_OTHER_UNIT);
    const id = (await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: archive.id, purpose, days: 1 } }))).body.data.id;
    await t.request(`/loans/${id}/approve`, { method: 'POST', cookie: arsiparis, json: {} });
    const mine = async () => (await json(await t.request('/loans?scope=mine', { cookie: staff }))).body.data.find((l: any) => l.id === id);
    expect((await mine()).overdue).toBe(false);
    await t.db.prepare('UPDATE loans SET due_date = ? WHERE id = ?').bind(todaySql(-1), id).run();
    expect((await mine()).overdue).toBe(true);
    await t.request(`/loans/${id}/return`, { method: 'POST', cookie: arsiparis });
    expect((await mine()).overdue).toBe(false);
  });
});

describe('loan visibility', () => {
  it('staff see only their own loans and cannot ask for scope=all', async () => {
    const staff = await t.login('staf');
    expect((await t.request('/loans?scope=all', { cookie: staff })).status).toBe(403);
    const mine = await json(await t.request('/loans', { cookie: staff }));
    expect(mine.body.meta.total).toBeGreaterThan(0);
    expect(mine.body.data.every((l: any) => l.borrower_name === 'Staf BKD Demo')).toBe(true);
    const arsiparis = await json(await t.request('/loans?scope=mine', { cookie: await t.login('arsiparis') }));
    expect(arsiparis.body.meta.total).toBe(0);
  });
});
