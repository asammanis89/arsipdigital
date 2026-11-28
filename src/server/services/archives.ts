import type { Context } from 'hono';
import type { AccessLevel, ArchiveStatus, EventType } from '../../shared/constants';
import type { AppEnv, SessionUser } from '../context';
import { nowSql } from '../db/migrations';
import { atomic } from '../db/transaction';
import type { Db } from '../db/types';
import { HttpError } from '../http';
import type { UploadedFile } from './files';

/**
 * Access rules (server-side, applied on every route):
 *  - admin / arsiparis see and download everything.
 *  - staf see archives of their own unit at `biasa` or `terbatas`, other units' archives only at `biasa`,
 *    and `rahasia` never. An invisible archive answers 404, so its existence is not revealed.
 *  - staf download files of their own unit, or of an archive they currently hold a `dipinjam` loan on.
 *  - staf edit (metadata, new version) only archives of their own unit and may never set `rahasia`.
 */
export const isStaff = (user: SessionUser) => user.role === 'staf';

export function visibilityClause(user: SessionUser, alias = 'a'): { sql: string; params: unknown[] } {
  if (!isStaff(user)) return { sql: '1 = 1', params: [] };
  return {
    sql: `(${alias}.access_level <> 'rahasia' AND (${alias}.unit_id = ? OR ${alias}.access_level = 'biasa'))`,
    params: [user.unit_id ?? 0],
  };
}

export function canEdit(user: SessionUser, archive: { unit_id: number }): boolean {
  return !isStaff(user) || (user.unit_id !== null && archive.unit_id === user.unit_id);
}

const ARCHIVE_COLUMNS = `
  a.id, a.code, a.title, a.description, a.document_date, a.year, a.location, a.access_level, a.status,
  a.unit_id, un.name AS unit_name, un.code AS unit_code,
  a.classification_id, k.code AS classification_code, k.name AS classification_name,
  (SELECT COUNT(*) FROM archive_versions vc WHERE vc.archive_id = a.id) AS version_count,
  v.id AS cv_id, v.version_no AS cv_version_no, v.original_name AS cv_original_name, v.mime_type AS cv_mime_type,
  v.size_bytes AS cv_size_bytes, v.created_at AS cv_created_at,
  ol.id AS ol_id, ol.status AS ol_status, olb.name AS ol_borrower_name, ol.due_date AS ol_due_date,
  (SELECT COUNT(*) FROM loans ml WHERE ml.archive_id = a.id AND ml.borrower_id = ? AND ml.status = 'dipinjam') AS my_active_loans,
  a.created_at, a.updated_at`;

export const ARCHIVE_FROM = `
  FROM archives a
  JOIN units un ON un.id = a.unit_id
  JOIN classifications k ON k.id = a.classification_id`;

const ARCHIVE_JOINS = `
  LEFT JOIN archive_versions v ON v.id = a.current_version_id
  LEFT JOIN loans ol ON ol.open_archive_id = a.id
  LEFT JOIN users olb ON olb.id = ol.borrower_id`;

/** Full Archive SELECT for the given WHERE clause; the first bound parameter is the viewer's user id. */
export function archiveSql(whereSql: string, tail = ''): string {
  return `SELECT ${ARCHIVE_COLUMNS} ${ARCHIVE_FROM} ${ARCHIVE_JOINS} WHERE ${whereSql} ${tail}`;
}

export interface Archive {
  id: number;
  code: string;
  title: string;
  description: string;
  document_date: string;
  year: number;
  location: string | null;
  access_level: AccessLevel;
  status: ArchiveStatus;
  unit_id: number;
  unit_name: string;
  unit_code: string;
  classification_id: number;
  classification_code: string;
  classification_name: string;
  version_count: number;
  current_version: { id: number; version_no: number; original_name: string; mime_type: string; size_bytes: number; created_at: string } | null;
  open_loan: { id: number; status: string; borrower_name: string; due_date: string | null } | null;
  can_download: boolean;
  can_edit: boolean;
  created_at: string;
  updated_at: string;
}

export function toArchive(row: Record<string, any>, user: SessionUser): Archive {
  const unitId = Number(row.unit_id);
  const archive: Archive = {
    id: Number(row.id),
    code: row.code,
    title: row.title,
    description: row.description,
    document_date: row.document_date,
    year: Number(row.year),
    location: row.location ?? null,
    access_level: row.access_level,
    status: row.status,
    unit_id: unitId,
    unit_name: row.unit_name,
    unit_code: row.unit_code,
    classification_id: Number(row.classification_id),
    classification_code: row.classification_code,
    classification_name: row.classification_name,
    version_count: Number(row.version_count),
    current_version:
      row.cv_id == null
        ? null
        : {
            id: Number(row.cv_id),
            version_no: Number(row.cv_version_no),
            original_name: row.cv_original_name,
            mime_type: row.cv_mime_type,
            size_bytes: Number(row.cv_size_bytes),
            created_at: row.cv_created_at,
          },
    open_loan:
      row.ol_id == null
        ? null
        : { id: Number(row.ol_id), status: row.ol_status, borrower_name: row.ol_borrower_name, due_date: row.ol_due_date ?? null },
    can_download: false,
    can_edit: false,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
  archive.can_edit = canEdit(user, archive);
  archive.can_download = !isStaff(user) || (user.unit_id !== null && unitId === user.unit_id) || Number(row.my_active_loans) > 0;
  return archive;
}

/** Loads an archive the user may see; 404 otherwise (also for archives hidden by the access rules). */
export async function findVisibleArchive(c: Context<AppEnv>, id: number): Promise<Archive> {
  const user = c.get('user');
  const vis = visibilityClause(user);
  const row = await c
    .get('bindings')
    .db.prepare(archiveSql(`a.id = ? AND ${vis.sql}`))
    .bind(user.id, id, ...vis.params)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Arsip tidak ditemukan.');
  return toArchive(row, user);
}

export function archiveEvent(db: Db, archiveId: number, userId: number | null, type: EventType, description: string, at = nowSql()) {
  return db
    .prepare('INSERT INTO archive_events (archive_id, user_id, type, description, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(archiveId, userId, type, description.slice(0, 255), at);
}

function isUniqueError(error: unknown, pattern: RegExp): boolean {
  const text = String((error as Error)?.message ?? error);
  return /UNIQUE constraint failed|Duplicate entry|ER_DUP_ENTRY/i.test(text) && pattern.test(text);
}

const ARCHIVE_CODE_CONFLICT = /uq_archives_(code|seq)|archives\.code/;
const VERSION_CONFLICT = /uq_archive_versions_no|archive_versions\.archive_id/;

export interface NewArchive {
  classificationId: number;
  classificationCode: string;
  unitId: number;
  unitCode: string;
  title: string;
  description: string;
  documentDate: string;
  location: string | null;
  accessLevel: AccessLevel;
  note: string | null;
  userId: number;
}

/**
 * Creates an archive with its first version in one transaction (one `batch`).
 * The code is `{classification}/{unit}/{year}/{seq4}`, seq = next number for that prefix. Two concurrent
 * requests may compute the same seq; the unique constraint rejects the second, which then retries once.
 */
export async function createArchive(db: Db, input: NewArchive, file: UploadedFile): Promise<{ id: number; code: string }> {
  const year = Number(input.documentDate.slice(0, 4));
  const prefix = `${input.classificationCode}/${input.unitCode}/${year}`;
  for (let attempt = 0; ; attempt++) {
    const seq = Number(
      (await db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM archives WHERE code_prefix = ?').bind(prefix).first<number>('n')) ?? 1,
    );
    const code = `${prefix}/${String(seq).padStart(4, '0')}`;
    const now = nowSql();
    try {
      await atomic(db, [
        db
          .prepare(
            `INSERT INTO archives (code, code_prefix, seq, title, description, classification_id, unit_id, document_date, year, location,
               access_level, status, current_version_id, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', NULL, ?, ?, ?)`,
          )
          .bind(code, prefix, seq, input.title, input.description, input.classificationId, input.unitId, input.documentDate, year, input.location, input.accessLevel, input.userId, now, now),
        db
          .prepare(
            `INSERT INTO archive_versions (archive_id, version_no, original_name, mime_type, size_bytes, sha256, note, uploaded_by, created_at)
             SELECT id, 1, ?, ?, ?, ?, ?, ?, ? FROM archives WHERE code = ?`,
          )
          .bind(file.originalName, file.mime, file.size, file.sha256, input.note ?? 'Versi awal', input.userId, now, code),
        db
          .prepare(
            `INSERT INTO archive_files (version_id, content_base64)
             SELECT v.id, ? FROM archive_versions v JOIN archives a ON a.id = v.archive_id WHERE a.code = ? AND v.version_no = 1`,
          )
          .bind(file.base64, code),
        db
          .prepare('UPDATE archives SET current_version_id = (SELECT v.id FROM archive_versions v WHERE v.archive_id = archives.id AND v.version_no = 1) WHERE code = ?')
          .bind(code),
        db
          .prepare(`INSERT INTO archive_events (archive_id, user_id, type, description, created_at) SELECT id, ?, 'dibuat', ?, ? FROM archives WHERE code = ?`)
          .bind(input.userId, `Arsip dibuat dengan berkas ${file.originalName} (versi 1)`.slice(0, 255), now, code),
      ]);
      const id = Number(await db.prepare('SELECT id FROM archives WHERE code = ?').bind(code).first<number>('id'));
      return { id, code };
    } catch (error) {
      if (!isUniqueError(error, ARCHIVE_CODE_CONFLICT)) throw error;
      if (attempt > 0) throw new HttpError(409, 'Kode arsip bentrok dengan permintaan lain. Silakan coba lagi.');
    }
  }
}

/** Adds version N+1 and makes it current, atomically; retries once if a concurrent upload took the number. */
export async function addVersion(db: Db, archiveId: number, file: UploadedFile, note: string, userId: number): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    const next = Number(
      (await db.prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS n FROM archive_versions WHERE archive_id = ?').bind(archiveId).first<number>('n')) ?? 1,
    );
    const now = nowSql();
    try {
      await atomic(db, [
        db
          .prepare(
            `INSERT INTO archive_versions (archive_id, version_no, original_name, mime_type, size_bytes, sha256, note, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(archiveId, next, file.originalName, file.mime, file.size, file.sha256, note, userId, now),
        db
          .prepare('INSERT INTO archive_files (version_id, content_base64) SELECT id, ? FROM archive_versions WHERE archive_id = ? AND version_no = ?')
          .bind(file.base64, archiveId, next),
        db
          .prepare(
            'UPDATE archives SET current_version_id = (SELECT v.id FROM archive_versions v WHERE v.archive_id = ? AND v.version_no = ?), updated_at = ? WHERE id = ?',
          )
          .bind(archiveId, next, now, archiveId),
        archiveEvent(db, archiveId, userId, 'versi_baru', `Versi ${next} diunggah: ${note}`, now),
      ]);
      return next;
    } catch (error) {
      if (!isUniqueError(error, VERSION_CONFLICT)) throw error;
      if (attempt > 0) throw new HttpError(409, 'Versi bentrok dengan unggahan lain. Silakan coba lagi.');
    }
  }
}
