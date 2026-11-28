import { Hono, type Context } from 'hono';
import { PAGE_SIZE } from '../../shared/constants';
import { loanApproveSchema, loanCreateSchema, loanFilterSchema, loanRejectSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv, SessionUser } from '../context';
import { nowSql, todaySql } from '../db/migrations';
import { atomic } from '../db/transaction';
import { HttpError, parseId, readJson, validate } from '../http';
import { logActivity } from '../services/activity';
import { archiveEvent, findVisibleArchive, isStaff, visibilityClause } from '../services/archives';

/**
 * Loan simulation: diajukan → (approve) dipinjam → (return) dikembalikan, or diajukan → (reject) ditolak.
 * "Terlambat" (overdue) is computed: status dipinjam and due_date before today. One open loan per archive,
 * guaranteed by the unique `open_archive_id` column.
 */
export const loanRoutes = new Hono<AppEnv>();

export const LOAN_COLUMNS = `
  l.id, l.archive_id, a.code AS archive_code, a.title AS archive_title, l.borrower_id, b.name AS borrower_name,
  au.name AS unit_name, l.purpose, l.days, l.status, l.requested_at, l.decided_at, d.name AS decided_by_name, l.decision_note,
  l.due_date, l.returned_at, CASE WHEN l.status = 'dipinjam' AND l.due_date < ? THEN 1 ELSE 0 END AS overdue`;

export const LOAN_FROM = `
  FROM loans l
  JOIN archives a ON a.id = l.archive_id
  JOIN units au ON au.id = a.unit_id
  JOIN users b ON b.id = l.borrower_id
  LEFT JOIN users d ON d.id = l.decided_by`;

export function toLoan(row: Record<string, unknown>) {
  return {
    ...row,
    id: Number(row.id),
    archive_id: Number(row.archive_id),
    borrower_id: Number(row.borrower_id),
    days: Number(row.days),
    overdue: Number(row.overdue) === 1,
  };
}

/**
 * Loans a user may see: admin/arsiparis everything; staff only their own loans on archives they can still see.
 * `mine` restricts any role to their own loans.
 */
export function loanScope(user: SessionUser, mine: boolean): { sql: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  if (mine || isStaff(user)) {
    parts.push('l.borrower_id = ?');
    params.push(user.id);
  }
  const vis = visibilityClause(user);
  parts.push(vis.sql);
  params.push(...vis.params);
  return { sql: parts.join(' AND '), params };
}

loanRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const f = loanFilterSchema.parse(c.req.query());
  const scope = f.scope ?? (isStaff(user) ? 'mine' : 'all');
  if (scope === 'all' && isStaff(user)) throw new HttpError(403, 'Staf hanya dapat melihat peminjaman miliknya sendiri.');
  const base = loanScope(user, scope === 'mine');
  const today = todaySql();
  const where = [base.sql];
  const params = [...base.params];
  if (f.status === 'terlambat') {
    where.push("l.status = 'dipinjam' AND l.due_date < ?");
    params.push(today);
  } else if (f.status) {
    where.push('l.status = ?');
    params.push(f.status);
  }
  const whereSql = where.join(' AND ');
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n ${LOAN_FROM} WHERE ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, lastPage);
  const { results } = await db
    .prepare(`SELECT ${LOAN_COLUMNS} ${LOAN_FROM} WHERE ${whereSql} ORDER BY l.requested_at DESC, l.id DESC LIMIT ? OFFSET ?`)
    .bind(today, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all<Record<string, unknown>>();
  return c.json({ data: results.map(toLoan), meta: { total, page, per_page: PAGE_SIZE, last_page: lastPage } });
});

async function loadLoan(c: Context<AppEnv>, id: number) {
  const row = await c
    .get('bindings')
    .db.prepare(`SELECT ${LOAN_COLUMNS} ${LOAN_FROM} WHERE l.id = ?`)
    .bind(todaySql(), id)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Peminjaman tidak ditemukan.');
  return toLoan(row) as ReturnType<typeof toLoan> & { status: string; archive_code: string; borrower_name: string };
}

const OPEN_LOAN = 'Arsip ini sedang dalam proses peminjaman atau sedang dipinjam.';

loanRoutes.post('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const input = validate(loanCreateSchema, await readJson(c));
  // Only archives the user can see may be requested; others answer 404 like everywhere else.
  const archive = await findVisibleArchive(c, input.archive_id);
  if (archive.open_loan) throw new HttpError(409, OPEN_LOAN, { archive_id: [OPEN_LOAN] });
  const now = nowSql();
  let loanId: number;
  try {
    const r = await db
      .prepare(
        `INSERT INTO loans (archive_id, open_archive_id, borrower_id, purpose, days, status, requested_at)
         VALUES (?, ?, ?, ?, ?, 'diajukan', ?)`,
      )
      .bind(archive.id, archive.id, user.id, input.purpose, input.days, now)
      .run();
    loanId = Number(r.meta.last_row_id);
  } catch (error) {
    if (/UNIQUE constraint failed|Duplicate entry|ER_DUP_ENTRY/i.test(String((error as Error)?.message ?? error))) {
      throw new HttpError(409, OPEN_LOAN, { archive_id: [OPEN_LOAN] });
    }
    throw error;
  }
  await logActivity(c, {
    action: 'requested',
    description: `Mengajukan peminjaman arsip ${archive.code} selama ${input.days} hari`,
    subjectType: 'loan',
    subjectId: loanId,
    properties: { archive_id: archive.id, days: input.days },
  });
  return c.json({ message: 'Pengajuan peminjaman terkirim dan menunggu persetujuan.', data: await loadLoan(c, loanId) }, 201);
});

const transitionError = (status: string) => new HttpError(409, `Peminjaman berstatus "${status}" tidak dapat diproses dengan aksi ini.`);

loanRoutes.post('/:id/approve', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const id = parseId(c.req.param('id'));
  const loan = await loadLoan(c, id);
  const input = validate(loanApproveSchema, await readJson(c).catch(() => ({})));
  if (loan.status !== 'diajukan') throw transitionError(loan.status);
  const now = nowSql();
  const days = input.days ?? Number(loan.days);
  const dueDate = todaySql(days);
  await atomic(db, [
    db
      .prepare("UPDATE loans SET status = 'dipinjam', decided_at = ?, decided_by = ?, decision_note = ?, due_date = ?, days = ? WHERE id = ? AND status = 'diajukan'")
      .bind(now, user.id, input.note, dueDate, days, id),
    archiveEvent(db, loan.archive_id, user.id, 'dipinjam', `Dipinjam oleh ${loan.borrower_name} sampai ${dueDate}`, now),
  ]);
  await logActivity(c, {
    action: 'approved',
    description: `Menyetujui peminjaman arsip ${loan.archive_code} oleh ${loan.borrower_name}`,
    subjectType: 'loan',
    subjectId: id,
    properties: { due_date: dueDate },
  });
  return c.json({ message: 'Peminjaman disetujui.', data: await loadLoan(c, id) });
});

loanRoutes.post('/:id/reject', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const id = parseId(c.req.param('id'));
  const loan = await loadLoan(c, id);
  const input = validate(loanRejectSchema, await readJson(c));
  if (loan.status !== 'diajukan') throw transitionError(loan.status);
  await db
    .prepare("UPDATE loans SET status = 'ditolak', open_archive_id = NULL, decided_at = ?, decided_by = ?, decision_note = ? WHERE id = ? AND status = 'diajukan'")
    .bind(nowSql(), user.id, input.note, id)
    .run();
  await logActivity(c, {
    action: 'rejected',
    description: `Menolak peminjaman arsip ${loan.archive_code} oleh ${loan.borrower_name}`,
    subjectType: 'loan',
    subjectId: id,
    properties: { note: input.note },
  });
  return c.json({ message: 'Peminjaman ditolak.', data: await loadLoan(c, id) });
});

loanRoutes.post('/:id/return', requireRole('admin', 'arsiparis'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const id = parseId(c.req.param('id'));
  const loan = await loadLoan(c, id);
  if (loan.status !== 'dipinjam') throw transitionError(loan.status);
  const now = nowSql();
  const late = loan.overdue ? ' (terlambat)' : '';
  await atomic(db, [
    db
      .prepare("UPDATE loans SET status = 'dikembalikan', open_archive_id = NULL, returned_at = ?, returned_by = ? WHERE id = ? AND status = 'dipinjam'")
      .bind(now, user.id, id),
    archiveEvent(db, loan.archive_id, user.id, 'dikembalikan', `Dikembalikan oleh ${loan.borrower_name}${late}`, now),
  ]);
  await logActivity(c, {
    action: 'returned',
    description: `Mencatat pengembalian arsip ${loan.archive_code} oleh ${loan.borrower_name}${late}`,
    subjectType: 'loan',
    subjectId: id,
  });
  return c.json({ message: 'Pengembalian arsip dicatat.', data: await loadLoan(c, id) });
});
