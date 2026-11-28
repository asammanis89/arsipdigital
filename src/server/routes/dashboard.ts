import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { todaySql } from '../db/migrations';
import { visibilityClause } from '../services/archives';
import { LOAN_COLUMNS, LOAN_FROM, loanScope, toLoan } from './loans';

/** Dashboard summary. Every number is limited to what the signed-in user may see (staff: visible archives, own loans). */
export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const today = todaySql();
  const vis = visibilityClause(user);
  const loans = loanScope(user, false);

  const [archiveCounts, loanCounts, byClassification, byYear, due, recent] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN a.status = 'aktif' THEN 1 ELSE 0 END) AS aktif,
                SUM(CASE WHEN a.status = 'inaktif' THEN 1 ELSE 0 END) AS inaktif,
                SUM(CASE WHEN a.status = 'usul_musnah' THEN 1 ELSE 0 END) AS usul_musnah
           FROM archives a WHERE ${vis.sql}`,
      )
      .bind(...vis.params)
      .first<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT SUM(CASE WHEN l.status = 'dipinjam' THEN 1 ELSE 0 END) AS dipinjam,
                SUM(CASE WHEN l.status = 'dipinjam' AND l.due_date < ? THEN 1 ELSE 0 END) AS terlambat,
                SUM(CASE WHEN l.status = 'diajukan' THEN 1 ELSE 0 END) AS menunggu
           FROM loans l JOIN archives a ON a.id = l.archive_id WHERE ${loans.sql}`,
      )
      .bind(today, ...loans.params)
      .first<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT k.code, k.name, COUNT(*) AS total FROM archives a JOIN classifications k ON k.id = a.classification_id
          WHERE ${vis.sql} GROUP BY k.id, k.code, k.name ORDER BY k.code`,
      )
      .bind(...vis.params)
      .all<{ code: string; name: string; total: number }>(),
    db
      .prepare(`SELECT a.year, COUNT(*) AS total FROM archives a WHERE ${vis.sql} GROUP BY a.year ORDER BY a.year`)
      .bind(...vis.params)
      .all<{ year: number; total: number }>(),
    db
      .prepare(`SELECT ${LOAN_COLUMNS} ${LOAN_FROM} WHERE ${loans.sql} AND l.status = 'dipinjam' ORDER BY l.due_date ASC, l.id ASC LIMIT 5`)
      .bind(today, ...loans.params)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT e.id, e.type, e.description, u.name AS user_name, e.created_at, a.code AS archive_code, a.title AS archive_title
           FROM archive_events e JOIN archives a ON a.id = e.archive_id LEFT JOIN users u ON u.id = e.user_id
          WHERE ${vis.sql} ORDER BY e.created_at DESC, e.id DESC LIMIT 8`,
      )
      .bind(...vis.params)
      .all<Record<string, unknown>>(),
  ]);

  const n = (v: unknown) => Number(v ?? 0);
  return c.json({
    counts: {
      total: n(archiveCounts?.total),
      aktif: n(archiveCounts?.aktif),
      inaktif: n(archiveCounts?.inaktif),
      usul_musnah: n(archiveCounts?.usul_musnah),
      dipinjam: n(loanCounts?.dipinjam),
      terlambat: n(loanCounts?.terlambat),
      menunggu: n(loanCounts?.menunggu),
    },
    by_classification: byClassification.results.map((r) => ({ label: `${r.code} ${r.name}`, total: n(r.total) })),
    by_year: byYear.results.map((r) => ({ label: String(r.year), total: n(r.total) })),
    loans_due: due.results.map(toLoan),
    recent: recent.results.map((r) => ({ ...r, id: n(r.id) })),
  });
});
