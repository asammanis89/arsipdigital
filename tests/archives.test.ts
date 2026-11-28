import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES } from '../src/shared/constants';
import { archiveForm, closeTestDatabase, createTestApp, pdfFile, validArchive, type TestApp } from './helpers';

afterAll(closeTestDatabase);

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });

async function allArchives(cookie: string, query = '') {
  const items: any[] = [];
  for (let page = 1; ; page++) {
    const { body } = await json(await t.request(`/archives?page=${page}${query}`, { cookie }));
    items.push(...body.data);
    if (page >= body.meta.last_page) return { items, total: body.meta.total };
  }
}

describe('seed data', () => {
  it('has 60 archives over 2019–2026, each with a small valid PDF as current version', async () => {
    const { results } = await t.db
      .prepare(
        `SELECT a.code, a.year, a.current_version_id, f.content_base64, (SELECT COUNT(*) FROM archive_versions v WHERE v.archive_id = a.id) AS versions
           FROM archives a JOIN archive_files f ON f.version_id = a.current_version_id`,
      )
      .all<{ code: string; year: number; content_base64: string; versions: number }>();
    expect(results).toHaveLength(60);
    const years = new Set(results.map((r) => Number(r.year)));
    expect(Math.min(...years)).toBe(2019);
    expect(Math.max(...years)).toBe(2026);
    for (const r of results) {
      expect(r.code).toMatch(/^[A-Z]{2}\.\d{2}\/[A-Z]+\/\d{4}\/\d{4}$/);
      const bytes = atob(r.content_base64);
      expect(bytes.startsWith('%PDF-')).toBe(true);
      expect(bytes.length).toBeLessThan(2048);
    }
    expect(results.filter((r) => Number(r.versions) >= 2).length).toBeGreaterThan(5);
    expect(results.some((r) => Number(r.versions) === 3)).toBe(true);
    const levels = await t.db.prepare('SELECT DISTINCT access_level FROM archives').all<{ access_level: string }>();
    expect(levels.results.map((r) => r.access_level).sort()).toEqual(['biasa', 'rahasia', 'terbatas']);
  });
});

describe('access matrix', () => {
  it('admin sees every archive, staff never see rahasia or other units’ terbatas', async () => {
    const admin = await allArchives(await t.login('admin'));
    expect(admin.total).toBe(60);
    const bkd = await t.unitId('BKD');
    const staff = await allArchives(await t.login('staf'));
    expect(staff.total).toBeLessThan(60);
    expect(staff.items.length).toBe(staff.total);
    for (const a of staff.items) {
      expect(a.access_level).not.toBe('rahasia');
      if (a.unit_id !== bkd) expect(a.access_level).toBe('biasa');
      expect(a.can_download).toBe(a.unit_id === bkd);
      expect(a.can_edit).toBe(a.unit_id === bkd);
    }
    expect(staff.items.some((a) => a.unit_id === bkd && a.access_level === 'terbatas')).toBe(true);
    const expected = await t.db
      .prepare("SELECT COUNT(*) AS n FROM archives WHERE access_level <> 'rahasia' AND (unit_id = ? OR access_level = 'biasa')")
      .bind(bkd)
      .first<number>('n');
    expect(staff.total).toBe(Number(expected));
    expect((await allArchives(await t.login('staf'), '&access_level=rahasia')).total).toBe(0);
  });

  it('answers 404 for archives a staff member may not see', async () => {
    const cookie = await t.login('staf');
    const rahasia = await t.findArchive("a.access_level = 'rahasia'");
    const ownRahasia = await t.findArchive("a.access_level = 'rahasia' AND u.code = 'BKD'");
    const otherTerbatas = await t.findArchive("a.access_level = 'terbatas' AND u.code <> 'BKD'");
    for (const a of [rahasia, ownRahasia, otherTerbatas]) {
      expect((await t.request(`/archives/${a.id}`, { cookie })).status).toBe(404);
      expect((await t.request(`/archives/${a.id}/versions/${a.current_version_id}/file`, { cookie })).status).toBe(404);
      expect((await t.request('/loans', { method: 'POST', cookie, json: { archive_id: a.id, purpose: 'Keperluan penyusunan laporan.', days: 3 } })).status).toBe(404);
    }
    const ownTerbatas = await t.findArchive("a.access_level = 'terbatas' AND u.code = 'BKD'");
    const { status, body } = await json(await t.request(`/archives/${ownTerbatas.id}`, { cookie }));
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ id: ownTerbatas.id, can_download: true, can_edit: true });
    expect(body.data.versions.length).toBe(body.data.version_count);
    expect(body.data.events.length).toBeGreaterThan(0);
    // admin and arsiparis see rahasia
    expect((await t.request(`/archives/${rahasia.id}`, { cookie: await t.login('arsiparis') })).status).toBe(200);
  });

  it('staff download other-unit files only while they hold an approved loan', async () => {
    const staff = await t.login('staf');
    const arsiparis = await t.login('arsiparis');
    const target = await t.findArchive("a.access_level = 'biasa' AND u.code <> 'BKD' AND NOT EXISTS (SELECT 1 FROM loans l WHERE l.archive_id = a.id)");
    const fileUrl = `/archives/${target.id}/versions/${target.current_version_id}/file`;

    expect((await json(await t.request(`/archives/${target.id}`, { cookie: staff }))).body.data.can_download).toBe(false);
    expect((await t.request(fileUrl, { cookie: staff })).status).toBe(403);

    const loan = await json(await t.request('/loans', { method: 'POST', cookie: staff, json: { archive_id: target.id, purpose: 'Bahan penyusunan laporan kinerja.', days: 3 } }));
    expect(loan.status).toBe(201);
    expect((await t.request(fileUrl, { cookie: staff })).status).toBe(403); // still only requested

    expect((await t.request(`/loans/${loan.body.data.id}/approve`, { method: 'POST', cookie: arsiparis, json: {} })).status).toBe(200);
    const res = await t.request(fileUrl, { cookie: staff });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="[^"]+\.pdf"/);
    expect(new TextDecoder().decode((await res.arrayBuffer()).slice(0, 5))).toBe('%PDF-');

    const event = await t.db.prepare("SELECT type FROM archive_events WHERE archive_id = ? AND type = 'diunduh'").bind(target.id).first();
    expect(event).not.toBeNull();
    const log = await t.db.prepare("SELECT action FROM activity_logs WHERE action = 'downloaded' AND subject_id = ?").bind(target.id).first();
    expect(log).not.toBeNull();

    expect((await t.request(`/loans/${loan.body.data.id}/return`, { method: 'POST', cookie: arsiparis })).status).toBe(200);
    expect((await t.request(fileUrl, { cookie: staff })).status).toBe(403);
  });

  it('returns 404 for a version that belongs to another archive', async () => {
    const cookie = await t.login('admin');
    const a = await t.findArchive('1 = 1');
    const b = await t.findArchive('a.id > ?', a.id);
    expect((await t.request(`/archives/${a.id}/versions/${b.current_version_id}/file`, { cookie })).status).toBe(404);
  });

  it('searches code, title, description and location', async () => {
    const cookie = await t.login('admin');
    const a = await t.findArchive('1 = 1');
    const { body } = await json(await t.request(`/archives?q=${encodeURIComponent(a.code)}`, { cookie }));
    expect(body.data.map((x: any) => x.code)).toContain(a.code);
    const byFilter = await json(await t.request(`/archives?unit_id=${await t.unitId('DINKES')}&status=aktif`, { cookie }));
    expect(byFilter.body.data.every((x: any) => x.unit_code === 'DINKES' && x.status === 'aktif')).toBe(true);
  });
});

describe('creating archives and code generation', () => {
  it('generates {classification}/{unit}/{year}/{seq4} with the next sequence number', async () => {
    const cookie = await t.login('arsiparis');
    const fields = validArchive({ classification_id: await t.classificationId('HK.01'), unit_id: await t.unitId('DINKES') });
    const first = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields) }));
    expect(first.status).toBe(201);
    expect(first.body.data.code).toBe('HK.01/DINKES/2026/0001');
    expect(first.body.data.current_version).toMatchObject({ version_no: 1, mime_type: 'application/pdf' });
    expect(first.body.data.status).toBe('aktif');
    const second = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields) }));
    expect(second.body.data.code).toBe('HK.01/DINKES/2026/0002');
    const otherYear = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm({ ...fields, document_date: '2025-01-02' }) }));
    expect(otherYear.body.data.code).toBe('HK.01/DINKES/2025/0001');

    // Continues after existing seeded numbers for the same prefix.
    const seeded = await t.db.prepare('SELECT code_prefix, MAX(seq) AS seq FROM archives GROUP BY code_prefix ORDER BY MAX(seq) DESC LIMIT 1').first<{ code_prefix: string; seq: number }>();
    const [k, unit, year] = seeded!.code_prefix.split('/');
    const next = await json(
      await t.request('/archives', {
        method: 'POST',
        cookie,
        body: archiveForm(validArchive({ classification_id: await t.classificationId(k!), unit_id: await t.unitId(unit!), document_date: `${year}-06-01` })),
      }),
    );
    expect(next.body.data.code).toBe(`${seeded!.code_prefix}/${String(Number(seeded!.seq) + 1).padStart(4, '0')}`);
  });

  it('binds staff uploads to their own unit and refuses rahasia', async () => {
    const cookie = await t.login('staf');
    const fields = validArchive({ classification_id: await t.classificationId('KP.01'), unit_id: await t.unitId('DINKES'), access_level: 'terbatas' });
    const ok = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields) }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.unit_code).toBe('BKD');
    expect(ok.body.data.code).toMatch(/^KP\.01\/BKD\/2026\/\d{4}$/);

    const secret = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm({ ...fields, access_level: 'rahasia' }) }));
    expect(secret.status).toBe(422);
    expect(secret.body.errors.access_level).toBeDefined();
  });

  it('validates uploads: missing file 422, wrong type 415, too large 413', async () => {
    const cookie = await t.login('admin');
    const fields = validArchive({ classification_id: await t.classificationId('UM.01'), unit_id: await t.unitId('SETDA') });
    const missing = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields, null) }));
    expect(missing.status).toBe(422);
    expect(missing.body.errors.file).toBeDefined();

    const exe = new File(['MZ fake executable renamed to pdf'], 'laporan.pdf', { type: 'application/pdf' });
    const badType = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields, exe) }));
    expect(badType.status).toBe(415);
    expect(badType.body.message).toBe('Hanya berkas PDF, JPG, atau PNG yang diizinkan.');

    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(new TextEncoder().encode('%PDF-1.4'));
    const tooBig = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields, new File([big], 'besar.pdf')) }));
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.message).toBe('Ukuran berkas maksimal 2 MB.');

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const image = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm(fields, new File([png], '../../foto<script>.exe', { type: 'text/plain' })) }));
    expect(image.status).toBe(201);
    expect(image.body.data.current_version.mime_type).toBe('image/png');
    expect(image.body.data.current_version.original_name).toBe('foto_script_.png');

    const invalid = await json(await t.request('/archives', { method: 'POST', cookie, body: archiveForm({ ...fields, title: 'abc', document_date: '2099-01-01' }) }));
    expect(invalid.status).toBe(422);
    expect(Object.keys(invalid.body.errors)).toEqual(expect.arrayContaining(['title', 'document_date']));
  });
});

describe('versions, metadata and status', () => {
  it('adds versions with incrementing numbers and updates the current version', async () => {
    const cookie = await t.login('arsiparis');
    const a = await t.findArchive("(SELECT COUNT(*) FROM archive_versions v WHERE v.archive_id = a.id) = 1");
    const form = () => {
      const f = new FormData();
      f.set('file', pdfFile('revisi.pdf'));
      f.set('note', 'Perbaikan lampiran');
      return f;
    };
    const v2 = await json(await t.request(`/archives/${a.id}/versions`, { method: 'POST', cookie, body: form() }));
    expect(v2.status).toBe(201);
    expect(v2.body.data.version_count).toBe(2);
    expect(v2.body.data.current_version.version_no).toBe(2);
    const v3 = await json(await t.request(`/archives/${a.id}/versions`, { method: 'POST', cookie, body: form() }));
    expect(v3.body.data.current_version.version_no).toBe(3);

    const detail = (await json(await t.request(`/archives/${a.id}`, { cookie }))).body.data;
    expect(detail.versions.map((v: any) => v.version_no)).toEqual([3, 2, 1]);
    expect(detail.versions[0]).toMatchObject({ note: 'Perbaikan lampiran', uploaded_by_name: 'Arsiparis Demo', original_name: 'revisi.pdf' });
    expect(detail.events.filter((e: any) => e.type === 'versi_baru')).toHaveLength(2);
    // old versions stay downloadable
    expect((await t.request(`/archives/${a.id}/versions/${detail.versions[2].id}/file`, { cookie })).status).toBe(200);

    const short = new FormData();
    short.set('file', pdfFile());
    short.set('note', 'abc');
    expect((await t.request(`/archives/${a.id}/versions`, { method: 'POST', cookie, body: short })).status).toBe(422);
  });

  it('lets staff edit only own-unit archives, never to rahasia, and never changes the code', async () => {
    const cookie = await t.login('staf');
    const own = await t.findArchive("u.code = 'BKD' AND a.access_level <> 'rahasia'");
    const other = await t.findArchive("u.code <> 'BKD' AND a.access_level = 'biasa'");
    const body = (over: Record<string, unknown> = {}) => ({
      title: 'Judul Arsip Diperbarui',
      description: 'Uraian arsip diperbarui oleh pengujian.',
      classification_id: 1,
      document_date: '2024-05-05',
      location: null,
      access_level: 'terbatas',
      ...over,
    });
    const ok = await json(await t.request(`/archives/${own.id}`, { method: 'PUT', cookie, json: body() }));
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ code: own.code, title: 'Judul Arsip Diperbarui', year: 2024, location: null });
    const ev = await t.db.prepare("SELECT description FROM archive_events WHERE archive_id = ? AND type = 'diubah' ORDER BY id DESC").bind(own.id).first<{ description: string }>();
    expect(ev!.description).toMatch(/judul/);

    expect((await t.request(`/archives/${own.id}`, { method: 'PUT', cookie, json: body({ access_level: 'rahasia' }) })).status).toBe(422);
    expect((await t.request(`/archives/${other.id}`, { method: 'PUT', cookie, json: body() })).status).toBe(403);
    const version = new FormData();
    version.set('file', pdfFile());
    version.set('note', 'Revisi dari unit lain');
    expect((await t.request(`/archives/${other.id}/versions`, { method: 'POST', cookie, body: version })).status).toBe(403);
  });

  it('changes status (admin/arsiparis only) and records the event', async () => {
    const a = await t.findArchive("a.status = 'aktif'");
    const staff = await t.login('staf');
    expect((await t.request(`/archives/${a.id}/status`, { method: 'POST', cookie: staff, json: { status: 'inaktif' } })).status).toBe(403);
    const cookie = await t.login('arsiparis');
    const res = await json(await t.request(`/archives/${a.id}/status`, { method: 'POST', cookie, json: { status: 'inaktif', note: 'Masa aktif selesai' } }));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('inaktif');
    expect((await t.request(`/archives/${a.id}/status`, { method: 'POST', cookie, json: { status: 'inaktif' } })).status).toBe(422);
    const ev = await t.db.prepare("SELECT description FROM archive_events WHERE archive_id = ? AND type = 'status' ORDER BY id DESC").bind(a.id).first<{ description: string }>();
    expect(ev!.description).toContain('Masa aktif selesai');
  });

  it('deletes only never-loaned archives and only as admin', async () => {
    const admin = await t.login('admin');
    const loaned = await t.findArchive('EXISTS (SELECT 1 FROM loans l WHERE l.archive_id = a.id)');
    const free = await t.findArchive('NOT EXISTS (SELECT 1 FROM loans l WHERE l.archive_id = a.id)');
    expect((await t.request(`/archives/${free.id}`, { method: 'DELETE', cookie: await t.login('arsiparis') })).status).toBe(403);
    expect((await t.request(`/archives/${loaned.id}`, { method: 'DELETE', cookie: admin })).status).toBe(409);
    expect((await t.request(`/archives/${free.id}`, { method: 'DELETE', cookie: admin })).status).toBe(200);
    expect((await t.request(`/archives/${free.id}`, { cookie: admin })).status).toBe(404);
    expect(await t.db.prepare('SELECT COUNT(*) AS n FROM archive_versions WHERE archive_id = ?').bind(free.id).first<number>('n')).toBe(0);
  });
});
