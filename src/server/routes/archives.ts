import { Hono } from 'hono';
import { ARCHIVE_STATUS_LABELS, ACCESS_LABELS, PAGE_SIZE } from '../../shared/constants';
import { archiveCreateSchema, archiveFilterSchema, archiveStatusSchema, archiveUpdateSchema, versionSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { atomic } from '../db/transaction';
import { HttpError, likeTerm, parseId, readJson, validate } from '../http';
import { diff, logActivity } from '../services/activity';
import {
  ARCHIVE_FROM,
  addVersion,
  archiveEvent,
  archiveSql,
  createArchive,
  findVisibleArchive,
  isStaff,
  toArchive,
  visibilityClause,
} from '../services/archives';
import { fromBase64, readMultipart, readUploadedFile } from '../services/files';

/** Archives: list/search, create with first file, metadata, versions, download, status, delete. */
export const archiveRoutes = new Hono<AppEnv>();

const RAHASIA_FOR_STAFF = 'Staf tidak dapat menetapkan tingkat akses rahasia.';
const NO_EDIT = 'Anda hanya dapat mengubah arsip milik unit Anda.';

archiveRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const f = archiveFilterSchema.parse(c.req.query());
  const vis = visibilityClause(user);
  const where = [vis.sql];
  const params: unknown[] = [...vis.params];
  if (f.q) {
    where.push("(a.code LIKE ? ESCAPE '!' OR a.title LIKE ? ESCAPE '!' OR a.description LIKE ? ESCAPE '!' OR a.location LIKE ? ESCAPE '!')");
    const term = likeTerm(f.q);
    params.push(term, term, term, term);
  }
  for (const [column, value] of [
    ['a.classification_id', f.classification_id],
    ['a.unit_id', f.unit_id],
    ['a.year', f.year],
    ['a.access_level', f.access_level],
    ['a.status', f.status],
  ] as const) {
    if (value !== undefined) {
      where.push(`${column} = ?`);
      params.push(value);
    }
  }
  const whereSql = where.join(' AND ');
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n ${ARCHIVE_FROM} WHERE ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, lastPage);
  const { results } = await db
    .prepare(archiveSql(whereSql, 'ORDER BY a.document_date DESC, a.id DESC LIMIT ? OFFSET ?'))
    .bind(user.id, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all<Record<string, unknown>>();
  return c.json({ data: results.map((row) => toArchive(row, user)), meta: { total, page, per_page: PAGE_SIZE, last_page: lastPage } });
});

archiveRoutes.post('/', requireRole('admin', 'arsiparis', 'staf'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const body = await readMultipart(c);
  const input = validate(archiveCreateSchema, body);

  let unitId = input.unit_id;
  if (isStaff(user)) {
    if (!user.unit_id) throw new HttpError(403, 'Akun staf Anda belum terhubung ke unit kerja.');
    unitId = user.unit_id; // staff always file archives for their own unit
    if (input.access_level === 'rahasia') throw new HttpError(422, RAHASIA_FOR_STAFF, { access_level: [RAHASIA_FOR_STAFF] });
  }
  if (!unitId) throw new HttpError(422, 'Pilih unit pengolah.', { unit_id: ['Pilih unit pengolah.'] });
  const unit = await db.prepare('SELECT id, code FROM units WHERE id = ?').bind(unitId).first<{ id: number; code: string }>();
  if (!unit) throw new HttpError(422, 'Unit pengolah tidak ditemukan.', { unit_id: ['Unit pengolah tidak ditemukan.'] });
  const classification = await db.prepare('SELECT id, code FROM classifications WHERE id = ?').bind(input.classification_id).first<{ id: number; code: string }>();
  if (!classification) throw new HttpError(422, 'Klasifikasi tidak ditemukan.', { classification_id: ['Klasifikasi tidak ditemukan.'] });

  const file = await readUploadedFile(body.file);
  const { id, code } = await createArchive(
    db,
    {
      classificationId: Number(classification.id),
      classificationCode: classification.code,
      unitId: Number(unit.id),
      unitCode: unit.code,
      title: input.title,
      description: input.description,
      documentDate: input.document_date,
      location: input.location,
      accessLevel: input.access_level,
      note: input.note,
      userId: user.id,
    },
    file,
  );
  await logActivity(c, {
    action: 'created',
    description: `Menambah arsip ${code} "${input.title}"`,
    subjectType: 'archive',
    subjectId: id,
    properties: { size_bytes: file.size, mime_type: file.mime },
  });
  return c.json({ message: 'Arsip berhasil disimpan.', data: await findVisibleArchive(c, id) }, 201);
});

archiveRoutes.get('/:id', async (c) => {
  const { db } = c.get('bindings');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  const [versions, events] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.version_no, v.original_name, v.mime_type, v.size_bytes, v.note, u.name AS uploaded_by_name, v.created_at
           FROM archive_versions v LEFT JOIN users u ON u.id = v.uploaded_by WHERE v.archive_id = ? ORDER BY v.version_no DESC`,
      )
      .bind(archive.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT e.id, e.type, e.description, u.name AS user_name, e.created_at
           FROM archive_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.archive_id = ? ORDER BY e.created_at DESC, e.id DESC`,
      )
      .bind(archive.id)
      .all<Record<string, unknown>>(),
  ]);
  return c.json({
    data: {
      ...archive,
      versions: versions.results.map((v) => ({ ...v, id: Number(v.id), version_no: Number(v.version_no), size_bytes: Number(v.size_bytes) })),
      events: events.results.map((e) => ({ ...e, id: Number(e.id) })),
    },
  });
});

const FIELD_LABELS: Record<string, string> = {
  title: 'judul',
  description: 'uraian',
  classification_id: 'klasifikasi',
  document_date: 'tanggal dokumen',
  location: 'lokasi',
  access_level: 'tingkat akses',
};

archiveRoutes.put('/:id', requireRole('admin', 'arsiparis', 'staf'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  if (!archive.can_edit) throw new HttpError(403, NO_EDIT);
  const input = validate(archiveUpdateSchema, await readJson(c));
  if (isStaff(user) && input.access_level === 'rahasia') throw new HttpError(422, RAHASIA_FOR_STAFF, { access_level: [RAHASIA_FOR_STAFF] });
  if (!(await db.prepare('SELECT id FROM classifications WHERE id = ?').bind(input.classification_id).first())) {
    throw new HttpError(422, 'Klasifikasi tidak ditemukan.', { classification_id: ['Klasifikasi tidak ditemukan.'] });
  }
  const changes = diff(archive as unknown as Record<string, unknown>, input);
  if (Object.keys(changes).length === 0) return c.json({ message: 'Tidak ada perubahan.', data: archive });

  const now = nowSql();
  const statements = [
    db
      .prepare(
        `UPDATE archives SET title = ?, description = ?, classification_id = ?, document_date = ?, year = ?, location = ?, access_level = ?, updated_at = ?
          WHERE id = ?`,
      )
      .bind(input.title, input.description, input.classification_id, input.document_date, Number(input.document_date.slice(0, 4)), input.location, input.access_level, now, archive.id),
    archiveEvent(
      db,
      archive.id,
      user.id,
      'diubah',
      `Metadata diubah: ${Object.keys(changes).map((k) => FIELD_LABELS[k] ?? k).join(', ')}` +
        (changes.access_level ? ` (akses ${ACCESS_LABELS[archive.access_level]} → ${ACCESS_LABELS[input.access_level]})` : ''),
      now,
    ),
  ];
  await atomic(db, statements);
  await logActivity(c, { action: 'updated', description: `Mengubah metadata arsip ${archive.code}`, subjectType: 'archive', subjectId: archive.id, properties: { changes } });
  return c.json({ message: 'Metadata arsip diperbarui.', data: await findVisibleArchive(c, archive.id) });
});

archiveRoutes.post('/:id/versions', requireRole('admin', 'arsiparis', 'staf'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  if (!archive.can_edit) throw new HttpError(403, NO_EDIT);
  const body = await readMultipart(c);
  const { note } = validate(versionSchema, { note: body.note });
  const file = await readUploadedFile(body.file);
  const versionNo = await addVersion(db, archive.id, file, note, user.id);
  await logActivity(c, {
    action: 'uploaded',
    description: `Mengunggah versi ${versionNo} arsip ${archive.code}`,
    subjectType: 'archive',
    subjectId: archive.id,
    properties: { version_no: versionNo, size_bytes: file.size, mime_type: file.mime },
  });
  return c.json({ message: `Versi ${versionNo} berhasil diunggah.`, data: await findVisibleArchive(c, archive.id) }, 201);
});

archiveRoutes.get('/:id/versions/:vid/file', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  const versionId = parseId(c.req.param('vid'));
  if (!archive.can_download) {
    throw new HttpError(403, 'Berkas arsip unit lain hanya dapat diunduh selama Anda meminjamnya. Ajukan peminjaman terlebih dahulu.');
  }
  const file = await db
    .prepare(
      `SELECT v.id, v.version_no, v.original_name, v.mime_type, f.content_base64
         FROM archive_versions v JOIN archive_files f ON f.version_id = v.id WHERE v.id = ? AND v.archive_id = ?`,
    )
    .bind(versionId, archive.id)
    .first<{ id: number; version_no: number; original_name: string; mime_type: string; content_base64: string }>();
  if (!file) throw new HttpError(404, 'Berkas tidak ditemukan.');

  await archiveEvent(db, archive.id, user.id, 'diunduh', `Berkas versi ${file.version_no} (${file.original_name}) diunduh`).run();
  await logActivity(c, {
    action: 'downloaded',
    description: `Mengunduh berkas versi ${file.version_no} arsip ${archive.code}`,
    subjectType: 'archive',
    subjectId: archive.id,
    properties: { version_id: Number(file.id) },
  });
  const bytes = fromBase64(file.content_base64);
  return new Response(bytes, {
    headers: {
      'Content-Type': file.mime_type,
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename="${file.original_name.replace(/["\\\r\n]/g, '')}"; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});

archiveRoutes.post('/:id/status', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  const input = validate(archiveStatusSchema, await readJson(c));
  if (input.status === archive.status) {
    throw new HttpError(422, 'Status arsip sudah sama.', { status: ['Pilih status yang berbeda dari status saat ini.'] });
  }
  const now = nowSql();
  const text = `Status diubah dari ${ARCHIVE_STATUS_LABELS[archive.status]} menjadi ${ARCHIVE_STATUS_LABELS[input.status]}${input.note ? `: ${input.note}` : ''}`;
  await atomic(db, [
    db.prepare('UPDATE archives SET status = ?, updated_at = ? WHERE id = ?').bind(input.status, now, archive.id),
    archiveEvent(db, archive.id, user.id, 'status', text, now),
  ]);
  await logActivity(c, {
    action: 'status_changed',
    description: `Mengubah status arsip ${archive.code} menjadi ${ARCHIVE_STATUS_LABELS[input.status]}`,
    subjectType: 'archive',
    subjectId: archive.id,
    properties: { from: archive.status, to: input.status, note: input.note },
  });
  return c.json({ message: 'Status arsip diperbarui.', data: await findVisibleArchive(c, archive.id) });
});

archiveRoutes.delete('/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const archive = await findVisibleArchive(c, parseId(c.req.param('id')));
  const loans = Number((await db.prepare('SELECT COUNT(*) AS n FROM loans WHERE archive_id = ?').bind(archive.id).first<number>('n')) ?? 0);
  if (loans > 0) throw new HttpError(409, 'Arsip yang pernah dipinjam tidak dapat dihapus. Ubah statusnya bila perlu.');
  await atomic(db, [
    db.prepare('DELETE FROM archive_files WHERE version_id IN (SELECT id FROM archive_versions WHERE archive_id = ?)').bind(archive.id),
    db.prepare('UPDATE archives SET current_version_id = NULL WHERE id = ?').bind(archive.id),
    db.prepare('DELETE FROM archive_versions WHERE archive_id = ?').bind(archive.id),
    db.prepare('DELETE FROM archive_events WHERE archive_id = ?').bind(archive.id),
    db.prepare('DELETE FROM archives WHERE id = ?').bind(archive.id),
  ]);
  await logActivity(c, { action: 'deleted', description: `Menghapus arsip ${archive.code} "${archive.title}"`, subjectType: 'archive', subjectId: archive.id });
  return c.json({ message: 'Arsip dihapus.' });
});
