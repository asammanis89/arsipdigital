import { Hono } from 'hono';
import { reportQuerySchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { todaySql } from '../db/migrations';

/**
 * Recap reports for admin and arsiparis.
 *  rows:  archives per classification / unit / year (optionally one archive year), split by status,
 *         plus how many are currently lent out (`dipinjam`).
 *  loans: loans requested in that year (or all), returned ones, late ones (still out past the due date,
 *         or returned after it) and the average loan length in days (approval → return).
 */
export const reportRoutes = new Hono<AppEnv>();
reportRoutes.use('*', requireRole('admin', 'arsiparis'));

const STATUS_SUMS = `COUNT(a.id) AS total,
  SUM(CASE WHEN a.status = 'aktif' THEN 1 ELSE 0 END) AS aktif,
  SUM(CASE WHEN a.status = 'inaktif' THEN 1 ELSE 0 END) AS inaktif,
  SUM(CASE WHEN a.status = 'usul_musnah' THEN 1 ELSE 0 END) AS usul_musnah,
  SUM(CASE WHEN ol.status = 'dipinjam' THEN 1 ELSE 0 END) AS dipinjam`;

const dayMs = 86_400_000;
const toTime = (v: string) => new Date(`${v.replace(' ', 'T')}Z`).getTime();

reportRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const { group, year } = reportQuerySchema.parse(c.req.query());
  const yearJoin = year === undefined ? '' : ' AND a.year = ?';
  const yearParams = year === undefined ? [] : [year];

  let sql: string;
  if (group === 'classification') {
    sql = `SELECT k.code, k.name, ${STATUS_SUMS} FROM classifications k
             LEFT JOIN archives a ON a.classification_id = k.id${yearJoin}
             LEFT JOIN loans ol ON ol.open_archive_id = a.id
            GROUP BY k.id, k.code, k.name ORDER BY k.code`;
  } else if (group === 'unit') {
    sql = `SELECT u.code, u.name, ${STATUS_SUMS} FROM units u
             LEFT JOIN archives a ON a.unit_id = u.id${yearJoin}
             LEFT JOIN loans ol ON ol.open_archive_id = a.id
            GROUP BY u.id, u.code, u.name ORDER BY u.name`;
  } else {
    sql = `SELECT a.year AS code, NULL AS name, ${STATUS_SUMS} FROM archives a
             LEFT JOIN loans ol ON ol.open_archive_id = a.id
            ${year === undefined ? '' : 'WHERE a.year = ?'}
            GROUP BY a.year ORDER BY a.year`;
  }
  const { results } = await db.prepare(sql).bind(...yearParams).all<Record<string, unknown>>();
  const n = (v: unknown) => Number(v ?? 0);
  const rows = results.map((r) => ({
    label: group === 'classification' ? `${r.code} ${r.name}` : group === 'unit' ? String(r.name) : String(r.code),
    total: n(r.total),
    aktif: n(r.aktif),
    inaktif: n(r.inaktif),
    usul_musnah: n(r.usul_musnah),
    dipinjam: n(r.dipinjam),
  }));

  const loanWhere = year === undefined ? '' : 'WHERE l.requested_at >= ? AND l.requested_at <= ?';
  const loanParams = year === undefined ? [] : [`${year}-01-01 00:00:00`, `${year}-12-31 23:59:59`];
  const summary = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN l.status = 'dikembalikan' THEN 1 ELSE 0 END) AS dikembalikan,
              SUM(CASE WHEN (l.status = 'dipinjam' AND l.due_date < ?)
                        OR (l.status = 'dikembalikan' AND DATE(l.returned_at) > l.due_date) THEN 1 ELSE 0 END) AS terlambat
         FROM loans l ${loanWhere}`,
    )
    .bind(todaySql(), ...loanParams)
    .first<Record<string, unknown>>();
  const returned = await db
    .prepare(`SELECT l.decided_at, l.returned_at FROM loans l ${loanWhere ? `${loanWhere} AND` : 'WHERE'} l.status = 'dikembalikan' AND l.decided_at IS NOT NULL`)
    .bind(...loanParams)
    .all<{ decided_at: string; returned_at: string }>();
  const durations = returned.results.map((r) => (toTime(r.returned_at) - toTime(r.decided_at)) / dayMs).filter((d) => Number.isFinite(d));
  const average = durations.length ? Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 10) / 10 : 0;

  return c.json({
    rows,
    loans: { total: n(summary?.total), dikembalikan: n(summary?.dikembalikan), terlambat: n(summary?.terlambat), rata_hari: average },
  });
});
