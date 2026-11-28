import type { Db, DbResult, DbStatement } from './types';

/**
 * Runs several write statements atomically.
 * D1's `batch()` executes its statements as one transaction; both local adapters implement it the same way.
 * If an engine lacks `batch`, statements run sequentially (documented limitation, not silently ignored).
 */
export async function atomic(db: Db, statements: DbStatement[]): Promise<DbResult[]> {
  if (db.batch) return db.batch(statements);
  const results: DbResult[] = [];
  for (const statement of statements) results.push(await statement.run());
  return results;
}
