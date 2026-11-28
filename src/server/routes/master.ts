import { Hono } from 'hono';
import { classificationSchema, unitSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { HttpError, isForeignKeyViolation, parseId, readJson, uniqueViolation, validate } from '../http';
import { diff, logActivity } from '../services/activity';

/**
 * Master data: classifications (own simplified scheme, not an official one) and work units (fictional).
 * Read: every signed-in role. Write: classifications admin + arsiparis, units admin. Delete in use → 409.
 */
export const masterRoutes = new Hono<AppEnv>();

const CLASSIFICATION_SQL = `SELECT k.id, k.code, k.name, k.description, k.retention_active_years, k.retention_inactive_years, k.default_access,
  (SELECT COUNT(*) FROM archives a WHERE a.classification_id = k.id) AS archive_count FROM classifications k`;
const UNIT_SQL = `SELECT u.id, u.code, u.name,
  (SELECT COUNT(*) FROM archives a WHERE a.unit_id = u.id) AS archive_count,
  (SELECT COUNT(*) FROM users us WHERE us.unit_id = u.id) AS user_count FROM units u`;

const toClassification = (r: Record<string, unknown>) => ({
  ...r,
  id: Number(r.id),
  retention_active_years: Number(r.retention_active_years),
  retention_inactive_years: Number(r.retention_inactive_years),
  archive_count: Number(r.archive_count),
});
const toUnit = (r: Record<string, unknown>) => ({ ...r, id: Number(r.id), archive_count: Number(r.archive_count), user_count: Number(r.user_count) });

const CLASSIFICATION_UNIQUE = { code: ['code', 'Kode klasifikasi sudah dipakai.'] as [string, string] };
const UNIT_UNIQUE = {
  code: ['code', 'Kode unit sudah dipakai.'] as [string, string],
  name: ['name', 'Nama unit sudah ada.'] as [string, string],
};

/* --------------------------------------------------------- classifications */

masterRoutes.get('/classifications', async (c) => {
  const { results } = await c.get('bindings').db.prepare(`${CLASSIFICATION_SQL} ORDER BY k.code`).all<Record<string, unknown>>();
  return c.json({ data: results.map(toClassification) });
});

masterRoutes.get('/classifications/:id', async (c) => {
  const row = await c.get('bindings').db.prepare(`${CLASSIFICATION_SQL} WHERE k.id = ?`).bind(parseId(c.req.param('id'))).first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Klasifikasi tidak ditemukan.');
  return c.json({ data: toClassification(row) });
});

masterRoutes.post('/classifications', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(classificationSchema, await readJson(c));
  const now = nowSql();
  let id: number;
  try {
    const r = await db
      .prepare(
        `INSERT INTO classifications (code, name, description, retention_active_years, retention_inactive_years, default_access, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(input.code, input.name, input.description, input.retention_active_years, input.retention_inactive_years, input.default_access, now, now)
      .run();
    id = Number(r.meta.last_row_id);
  } catch (error) {
    throw uniqueViolation(error, CLASSIFICATION_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'created', description: `Menambah klasifikasi ${input.code} ${input.name}`, subjectType: 'classification', subjectId: id });
  return c.json({ message: 'Klasifikasi ditambahkan.', data: { id } }, 201);
});

masterRoutes.put('/classifications/:id', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const before = await db.prepare(`${CLASSIFICATION_SQL} WHERE k.id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) throw new HttpError(404, 'Klasifikasi tidak ditemukan.');
  const input = validate(classificationSchema, await readJson(c));
  try {
    await db
      .prepare(
        `UPDATE classifications SET code = ?, name = ?, description = ?, retention_active_years = ?, retention_inactive_years = ?, default_access = ?, updated_at = ?
          WHERE id = ?`,
      )
      .bind(input.code, input.name, input.description, input.retention_active_years, input.retention_inactive_years, input.default_access, nowSql(), id)
      .run();
  } catch (error) {
    throw uniqueViolation(error, CLASSIFICATION_UNIQUE) ?? error;
  }
  await logActivity(c, {
    action: 'updated',
    description: `Mengubah klasifikasi ${input.code} ${input.name}`,
    subjectType: 'classification',
    subjectId: id,
    properties: { changes: diff(before, input) },
  });
  return c.json({ message: 'Klasifikasi diperbarui. Kode arsip yang sudah terbit tidak berubah.' });
});

masterRoutes.delete('/classifications/:id', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const row = await db.prepare(`${CLASSIFICATION_SQL} WHERE k.id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Klasifikasi tidak ditemukan.');
  const inUse = new HttpError(409, 'Klasifikasi masih dipakai arsip dan tidak dapat dihapus.');
  if (Number(row.archive_count) > 0) throw inUse;
  try {
    await db.prepare('DELETE FROM classifications WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw inUse;
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus klasifikasi ${row.code} ${row.name}`, subjectType: 'classification', subjectId: id });
  return c.json({ message: 'Klasifikasi dihapus.' });
});

/* ------------------------------------------------------------------- units */

masterRoutes.get('/units', async (c) => {
  const { results } = await c.get('bindings').db.prepare(`${UNIT_SQL} ORDER BY u.name`).all<Record<string, unknown>>();
  return c.json({ data: results.map(toUnit) });
});

masterRoutes.get('/units/:id', async (c) => {
  const row = await c.get('bindings').db.prepare(`${UNIT_SQL} WHERE u.id = ?`).bind(parseId(c.req.param('id'))).first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Unit tidak ditemukan.');
  return c.json({ data: toUnit(row) });
});

masterRoutes.post('/units', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(unitSchema, await readJson(c));
  const now = nowSql();
  let id: number;
  try {
    const r = await db.prepare('INSERT INTO units (code, name, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(input.code, input.name, now, now).run();
    id = Number(r.meta.last_row_id);
  } catch (error) {
    throw uniqueViolation(error, UNIT_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'created', description: `Menambah unit ${input.code} ${input.name}`, subjectType: 'unit', subjectId: id });
  return c.json({ message: 'Unit ditambahkan.', data: { id } }, 201);
});

masterRoutes.put('/units/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const before = await db.prepare('SELECT id, code, name FROM units WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!before) throw new HttpError(404, 'Unit tidak ditemukan.');
  const input = validate(unitSchema, await readJson(c));
  try {
    await db.prepare('UPDATE units SET code = ?, name = ?, updated_at = ? WHERE id = ?').bind(input.code, input.name, nowSql(), id).run();
  } catch (error) {
    throw uniqueViolation(error, UNIT_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'updated', description: `Mengubah unit ${input.code} ${input.name}`, subjectType: 'unit', subjectId: id, properties: { changes: diff(before, input) } });
  return c.json({ message: 'Unit diperbarui. Kode arsip yang sudah terbit tidak berubah.' });
});

masterRoutes.delete('/units/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const row = await db.prepare(`${UNIT_SQL} WHERE u.id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Unit tidak ditemukan.');
  const inUse = new HttpError(409, 'Unit masih memiliki arsip atau akun dan tidak dapat dihapus.');
  if (Number(row.archive_count) > 0 || Number(row.user_count) > 0) throw inUse;
  try {
    await db.prepare('DELETE FROM units WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw inUse;
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus unit ${row.code} ${row.name}`, subjectType: 'unit', subjectId: id });
  return c.json({ message: 'Unit dihapus.' });
});
