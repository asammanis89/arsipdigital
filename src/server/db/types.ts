/**
 * The subset of the Cloudflare D1 API that this app uses.
 *
 * In production, Spacefast Functions give the worker `env.DB` with this API.
 * Locally and in tests, `sqlite-adapter.ts` (node:sqlite) or `mysql-adapter.ts` (mysql2)
 * implement the same interface, so the application code never knows which engine it talks to.
 */
export interface DbResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { last_row_id?: number | null; changes?: number | null; [key: string]: unknown };
}

export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  all<T = Record<string, unknown>>(): Promise<DbResult<T>>;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  run(): Promise<DbResult>;
}

export interface Db {
  prepare(sql: string): DbStatement;
  batch?(statements: DbStatement[]): Promise<DbResult[]>;
}

/** SQL dialect of the engine behind `Db`. Only DDL and a few functions differ. */
export type Dialect = 'mysql' | 'sqlite';
