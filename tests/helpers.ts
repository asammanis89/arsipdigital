import { createApp } from '../src/server/app';
import { migrate } from '../src/server/db/migrations';
import { DEMO_PASSWORD, seed } from '../src/server/db/seed';
import { createMysqlDb } from '../src/server/db/mysql-adapter';
import { createSqliteDb } from '../src/server/db/sqlite-adapter';
import type { Db, Dialect } from '../src/server/db/types';
import { minimalPdf } from '../src/server/services/files';

/**
 * TEST_MYSQL_URL=mysql://user:pass@127.0.0.1:3307/arsip_test runs the whole suite against MySQL/MariaDB
 * (same engine family as Spacefast's database). Without it, an in-memory SQLite database is used.
 */
const MYSQL_URL = process.env.TEST_MYSQL_URL;
let mysqlDb: ReturnType<typeof createMysqlDb> | null = null;

async function freshDatabase(): Promise<{ db: Db; dialect: Dialect }> {
  if (!MYSQL_URL) return { db: createSqliteDb(':memory:'), dialect: 'sqlite' };
  mysqlDb ??= createMysqlDb(MYSQL_URL);
  const conn = await mysqlDb.pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await conn.query('SHOW TABLES');
    for (const row of tables as Record<string, string>[]) await conn.query(`DROP TABLE \`${Object.values(row)[0]}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    conn.release();
  }
  return { db: mysqlDb, dialect: 'mysql' };
}

export async function closeTestDatabase() {
  await mysqlDb?.end();
  mysqlDb = null;
}

export const ACCOUNTS = {
  admin: 'admin@arsip-demo.test',
  arsiparis: 'arsiparis@arsip-demo.test',
  staf: 'staf@arsip-demo.test',
  stafDinkes: 'staf.dinkes@arsip-demo.test',
} as const;

export const SETUP_TOKEN = 'test-setup-token-0123456789abcdef';

/** Fresh database + app per test (file). */
export async function createTestApp(options: { demoMode?: boolean } = {}) {
  const { db, dialect } = await freshDatabase();
  await migrate(db, dialect);
  await seed(db);
  const app = createApp(() => ({ db, dialect, setupToken: SETUP_TOKEN, demoMode: options.demoMode ?? false, secureCookies: false }));

  const request = (path: string, init: RequestInit & { cookie?: string; json?: unknown } = {}) => {
    const headers = new Headers(init.headers);
    if (init.cookie) headers.set('cookie', init.cookie);
    if (init.json !== undefined) headers.set('content-type', 'application/json');
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && !headers.has('x-requested-with')) headers.set('x-requested-with', 'fetch');
    return app.request(`http://localhost/api${path}`, {
      ...init,
      method,
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
  };

  const login = async (role: keyof typeof ACCOUNTS, password = DEMO_PASSWORD) => {
    const res = await request('/auth/login', { method: 'POST', json: { email: ACCOUNTS[role], password } });
    if (res.status !== 200) throw new Error(`login ${role} failed: ${res.status} ${await res.text()}`);
    return res.headers.get('set-cookie')!.split(';')[0]!;
  };

  /** Ids by code, for the seeded master data. */
  const unitId = async (code: string) => Number(await db.prepare('SELECT id FROM units WHERE code = ?').bind(code).first<number>('id'));
  const classificationId = async (code: string) => Number(await db.prepare('SELECT id FROM classifications WHERE code = ?').bind(code).first<number>('id'));

  /** First seeded archive matching a SQL condition on `a` (archives) and `u` (units). */
  const findArchive = async (where: string, ...params: unknown[]) => {
    const row = await db
      .prepare(`SELECT a.id, a.code, a.unit_id, a.access_level, a.current_version_id FROM archives a JOIN units u ON u.id = a.unit_id WHERE ${where} ORDER BY a.id LIMIT 1`)
      .bind(...params)
      .first<{ id: number; code: string; unit_id: number; access_level: string; current_version_id: number }>();
    if (!row) throw new Error(`no seeded archive for ${where}`);
    return { ...row, id: Number(row.id), current_version_id: Number(row.current_version_id) };
  };

  return { app, db, dialect, request, login, unitId, classificationId, findArchive };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export function pdfFile(name = 'surat.pdf', title = 'Dokumen Uji') {
  return new File([minimalPdf(title, ['Berkas uji otomatis.'])], name, { type: 'application/pdf' });
}

/** Multipart form for POST /archives. */
export function archiveForm(fields: Record<string, string | number>, file: File | null = pdfFile()) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
  if (file) form.set('file', file);
  return form;
}

export function validArchive(overrides: Record<string, string | number> = {}) {
  return {
    title: 'Laporan Uji Coba Sistem Kearsipan',
    description: 'Dokumen sintetis yang dibuat oleh pengujian otomatis.',
    document_date: '2026-03-10',
    location: 'Ruang Arsip Uji, Rak A-1, Boks 01',
    access_level: 'biasa',
    ...overrides,
  };
}
