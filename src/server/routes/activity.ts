import { Hono } from 'hono';
import { PAGE_SIZE } from '../../shared/constants';
import { isoDate } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { likeTerm } from '../http';

/** Read-only audit trail for administrators. Rows are never edited or deleted through the API. */
export const activityRoutes = new Hono<AppEnv>();
activityRoutes.use('*', requireRole('admin'));

const ACTIONS = [
  'login', 'logout', 'login_failed', 'created', 'updated', 'deleted', 'uploaded', 'downloaded', 'status_changed',
  'requested', 'approved', 'rejected', 'returned', 'password_changed', 'demo_reset',
];

activityRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const where: string[] = [];
  const params: unknown[] = [];
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const action = c.req.query('action');
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (q) {
    where.push("(description LIKE ? ESCAPE '!' OR user_name LIKE ? ESCAPE '!')");
    params.push(likeTerm(q), likeTerm(q));
  }
  if (action && ACTIONS.includes(action)) {
    where.push('action = ?');
    params.push(action);
  }
  if (from && isoDate.safeParse(from).success) {
    where.push('created_at >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to && isoDate.safeParse(to).success) {
    where.push('created_at <= ?');
    params.push(`${to} 23:59:59`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n FROM activity_logs ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const perPage = PAGE_SIZE * 2;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(Math.max(1, Number(c.req.query('page')) || 1), lastPage);
  const { results } = await db
    .prepare(
      `SELECT id, user_id, user_name, action, subject_type, subject_id, description, properties, ip_address, created_at
         FROM activity_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .bind(...params, perPage, (page - 1) * perPage)
    .all();
  return c.json({ data: results, meta: { total, page, per_page: perPage, last_page: lastPage }, actions: ACTIONS });
});
