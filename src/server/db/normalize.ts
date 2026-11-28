import type { Db, DbResult, DbStatement } from './types';

/**
 * Spacefast's database broker returns MySQL DATE/DATETIME values as ISO strings
 * (`2026-11-01T00:00:00.000000Z`), while the app writes and compares `YYYY-MM-DD` / `YYYY-MM-DD HH:MM:SS`.
 * This wrapper converts results back to the app's format so every engine returns the same shape
 * (and the audit log does not report unchanged dates as changes).
 */
const ISO_MIDNIGHT = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z$/;
const DATE_ONLY_COLUMNS = /(^|_)date$|^d$/;

export function normalizeValue(key: string, value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (DATE_ONLY_COLUMNS.test(key)) {
    const m = ISO_MIDNIGHT.exec(value) ?? ISO_DATETIME.exec(value);
    return m ? m[1] : value;
  }
  const dt = ISO_DATETIME.exec(value);
  return dt ? `${dt[1]} ${dt[2]}` : value;
}

function normalizeRow<T>(row: T): T {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row as Record<string, unknown>)) out[key] = normalizeValue(key, value);
  return out as T;
}

class NormalizingStatement implements DbStatement {
  constructor(readonly inner: DbStatement) {}
  bind(...values: unknown[]): DbStatement {
    return new NormalizingStatement(this.inner.bind(...values));
  }
  async all<T>(): Promise<DbResult<T>> {
    const result = await this.inner.all<T>();
    return { ...result, results: result.results.map(normalizeRow) };
  }
  async first<T>(column?: string): Promise<T | null> {
    if (column) return normalizeValue(column, await this.inner.first(column)) as T | null;
    return normalizeRow(await this.inner.first<T>());
  }
  run(): Promise<DbResult> {
    return this.inner.run();
  }
}

export function withNormalizedDates(db: Db): Db {
  return {
    prepare: (sql) => new NormalizingStatement(db.prepare(sql)),
    batch: db.batch ? (statements) => db.batch!(statements.map((s) => (s instanceof NormalizingStatement ? s.inner : s))) : undefined,
  };
}
