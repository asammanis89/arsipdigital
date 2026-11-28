import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Db, DbResult, DbStatement } from './types';

/** Converts JS values into something node:sqlite accepts (booleans → 0/1, undefined → null). */
function normalize(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return value as SQLInputValue;
}

class SqliteStatement implements DbStatement {
  constructor(
    private readonly database: DatabaseSync,
    private readonly sql: string,
    private readonly params: SQLInputValue[] = [],
  ) {}

  bind(...values: unknown[]): DbStatement {
    // Mirror the Spacefast broker limit so tests catch statements production would reject.
    if (values.length > 256) throw new Error(`Database statement has ${values.length} bound parameters; the limit is 256.`);
    return new SqliteStatement(this.database, this.sql, values.map(normalize));
  }

  async all<T>(): Promise<DbResult<T>> {
    const rows = this.database.prepare(this.sql).all(...this.params) as T[];
    return { results: rows.map((r) => ({ ...(r as object) }) as T), success: true, meta: {} };
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.database.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (column ? row[column] : { ...row }) as T;
  }

  async run(): Promise<DbResult> {
    const info = this.database.prepare(this.sql).run(...this.params);
    return {
      results: [],
      success: true,
      meta: { last_row_id: Number(info.lastInsertRowid), changes: Number(info.changes) },
    };
  }
}

/** D1-compatible wrapper around node:sqlite, used for local development and automated tests. */
export function createSqliteDb(filename = ':memory:'): Db & { raw: DatabaseSync } {
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA foreign_keys = ON;');
  return {
    raw: database,
    prepare: (sql: string) => new SqliteStatement(database, sql),
    async batch(statements: DbStatement[]) {
      const results: DbResult[] = [];
      database.exec('BEGIN');
      try {
        for (const statement of statements) results.push(await statement.run());
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      return results;
    },
  };
}
