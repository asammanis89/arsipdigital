import mysql from 'mysql2/promise';
import type { Db, DbResult, DbStatement } from './types';

/**
 * D1-compatible wrapper around mysql2 — used to run the same API and test suite against MySQL/MariaDB
 * locally, because production on Spacefast reaches a MySQL database through the D1-style `env.DB`.
 * `dateStrings` keeps DATE/DATETIME as strings, the same shape the app writes.
 */
export function createMysqlDb(url: string): Db & { end(): Promise<void>; pool: mysql.Pool } {
  const pool = mysql.createPool({ uri: url, dateStrings: true, connectionLimit: 4, multipleStatements: false, timezone: 'Z' });

  const normalize = (value: unknown) => (value === undefined ? null : typeof value === 'boolean' ? (value ? 1 : 0) : value);

  class MysqlStatement implements DbStatement {
    constructor(
      private readonly sql: string,
      private readonly params: unknown[] = [],
      private readonly conn: mysql.Pool | mysql.PoolConnection = pool,
    ) {}

    bind(...values: unknown[]): DbStatement {
      return new MysqlStatement(this.sql, values.map(normalize), this.conn);
    }

    withConnection(conn: mysql.PoolConnection) {
      return new MysqlStatement(this.sql, this.params, conn);
    }

    async all<T>(): Promise<DbResult<T>> {
      // query() (client-side escaping) instead of execute(): MySQL rejects numeric LIMIT placeholders in server-side prepares.
      const [rows] = await this.conn.query(this.sql, this.params);
      return { results: rows as T[], success: true, meta: {} };
    }

    async first<T>(column?: string): Promise<T | null> {
      const { results } = await this.all<Record<string, unknown>>();
      const row = results[0];
      if (!row) return null;
      return (column ? row[column] : row) as T;
    }

    async run(): Promise<DbResult> {
      const [result] = await this.conn.query(this.sql, this.params);
      const header = result as mysql.ResultSetHeader;
      return { results: [], success: true, meta: { last_row_id: header.insertId ?? null, changes: header.affectedRows ?? null } };
    }
  }

  return {
    pool,
    prepare: (sql: string) => new MysqlStatement(sql),
    async batch(statements: DbStatement[]) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const results: DbResult[] = [];
        for (const statement of statements) results.push(await (statement as MysqlStatement).withConnection(conn).run());
        await conn.commit();
        return results;
      } catch (error) {
        await conn.rollback();
        throw error;
      } finally {
        conn.release();
      }
    },
    end: () => pool.end(),
  };
}
