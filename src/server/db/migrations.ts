import type { Db, Dialect } from './types';

/**
 * Versioned schema migrations.
 *
 * Spacefast only migrates schemas for its "Zero" runtime, so a Functions worker owns its tables.
 * Each migration is written once and rendered for MySQL (production on Spacefast) or SQLite
 * (local development + tests) through the small column-type helper below.
 */
interface ColumnTypes {
  pk: string;
  fk: string;
  str: (length: number) => string;
  text: string;
  longText: string;
  date: string;
  dateTime: string;
  int: string;
  bool: string;
  tableSuffix: string;
}

function columnTypes(dialect: Dialect): ColumnTypes {
  if (dialect === 'mysql') {
    return {
      pk: 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY',
      fk: 'INT UNSIGNED',
      str: (length) => `VARCHAR(${length})`,
      text: 'TEXT',
      longText: 'LONGTEXT',
      date: 'DATE',
      dateTime: 'DATETIME',
      int: 'INT',
      bool: 'TINYINT(1)',
      tableSuffix: ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
    };
  }
  return {
    pk: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    fk: 'INTEGER',
    str: () => 'TEXT',
    text: 'TEXT',
    longText: 'TEXT',
    date: 'TEXT',
    dateTime: 'TEXT',
    int: 'INTEGER',
    bool: 'INTEGER',
    tableSuffix: '',
  };
}

export interface Migration {
  version: string;
  statements: (t: ColumnTypes) => string[];
}

export const migrations: Migration[] = [
  {
    version: '2026_11_28_000001_create_units_classifications',
    statements: (t) => [
      `CREATE TABLE units (
        id ${t.pk},
        code ${t.str(15)} NOT NULL,
        name ${t.str(150)} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_units_code UNIQUE (code),
        CONSTRAINT uq_units_name UNIQUE (name)
      )${t.tableSuffix}`,
      `CREATE TABLE classifications (
        id ${t.pk},
        code ${t.str(20)} NOT NULL,
        name ${t.str(100)} NOT NULL,
        description ${t.str(500)},
        retention_active_years ${t.int} NOT NULL,
        retention_inactive_years ${t.int} NOT NULL,
        default_access ${t.str(10)} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_classifications_code UNIQUE (code)
      )${t.tableSuffix}`,
    ],
  },
  {
    version: '2026_11_28_000002_create_users_sessions_rate_limits',
    statements: (t) => [
      `CREATE TABLE users (
        id ${t.pk},
        name ${t.str(100)} NOT NULL,
        email ${t.str(150)} NOT NULL,
        password_hash ${t.str(255)} NOT NULL,
        role ${t.str(20)} NOT NULL,
        unit_id ${t.fk},
        is_active ${t.bool} NOT NULL DEFAULT 1,
        last_login_at ${t.dateTime},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_users_email UNIQUE (email),
        CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
      )${t.tableSuffix}`,
      `CREATE INDEX idx_users_role ON users (role)`,
      `CREATE INDEX idx_users_unit ON users (unit_id)`,
      `CREATE TABLE sessions (
        id ${t.str(64)} NOT NULL PRIMARY KEY,
        user_id ${t.fk} NOT NULL,
        expires_at ${t.dateTime} NOT NULL,
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE INDEX idx_sessions_user ON sessions (user_id)`,
      `CREATE TABLE rate_limits (
        id ${t.pk},
        throttle_key ${t.str(191)} NOT NULL,
        attempted_at ${t.dateTime} NOT NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_rate_limits_key ON rate_limits (throttle_key, attempted_at)`,
    ],
  },
  {
    version: '2026_11_28_000003_create_archives',
    statements: (t) => [
      // code = {classification_code}/{unit_code}/{year}/{seq4}. code_prefix + seq make the sequence race-safe:
      // two concurrent inserts that computed the same next seq collide on uq_archives_seq and one retries.
      // current_version_id has no FK constraint (archives <-> versions would be circular); it is kept in sync in batches.
      `CREATE TABLE archives (
        id ${t.pk},
        code ${t.str(60)} NOT NULL,
        code_prefix ${t.str(50)} NOT NULL,
        seq ${t.int} NOT NULL,
        title ${t.str(200)} NOT NULL,
        description ${t.text} NOT NULL,
        classification_id ${t.fk} NOT NULL,
        unit_id ${t.fk} NOT NULL,
        document_date ${t.date} NOT NULL,
        year ${t.int} NOT NULL,
        location ${t.str(150)},
        access_level ${t.str(10)} NOT NULL,
        status ${t.str(20)} NOT NULL,
        current_version_id ${t.fk},
        created_by ${t.fk},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_archives_code UNIQUE (code),
        CONSTRAINT uq_archives_seq UNIQUE (code_prefix, seq),
        CONSTRAINT fk_archives_classification FOREIGN KEY (classification_id) REFERENCES classifications(id) ON DELETE RESTRICT,
        CONSTRAINT fk_archives_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT,
        CONSTRAINT fk_archives_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_archives_unit ON archives (unit_id)`,
      `CREATE INDEX idx_archives_classification ON archives (classification_id)`,
      `CREATE INDEX idx_archives_year ON archives (year)`,
      `CREATE INDEX idx_archives_status ON archives (status)`,
      `CREATE INDEX idx_archives_access ON archives (access_level)`,
      `CREATE TABLE archive_versions (
        id ${t.pk},
        archive_id ${t.fk} NOT NULL,
        version_no ${t.int} NOT NULL,
        original_name ${t.str(255)} NOT NULL,
        mime_type ${t.str(50)} NOT NULL,
        size_bytes ${t.int} NOT NULL,
        sha256 ${t.str(64)} NOT NULL,
        note ${t.str(500)},
        uploaded_by ${t.fk},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_archive_versions_no UNIQUE (archive_id, version_no),
        CONSTRAINT fk_archive_versions_archive FOREIGN KEY (archive_id) REFERENCES archives(id) ON DELETE CASCADE,
        CONSTRAINT fk_archive_versions_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      // File bytes (base64) live apart from the metadata, so listing versions never loads them.
      `CREATE TABLE archive_files (
        version_id ${t.fk} NOT NULL PRIMARY KEY,
        content_base64 ${t.longText} NOT NULL,
        CONSTRAINT fk_archive_files_version FOREIGN KEY (version_id) REFERENCES archive_versions(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE TABLE archive_events (
        id ${t.pk},
        archive_id ${t.fk} NOT NULL,
        user_id ${t.fk},
        type ${t.str(20)} NOT NULL,
        description ${t.str(255)} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_archive_events_archive FOREIGN KEY (archive_id) REFERENCES archives(id) ON DELETE CASCADE,
        CONSTRAINT fk_archive_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_archive_events_archive ON archive_events (archive_id, created_at)`,
      `CREATE INDEX idx_archive_events_created ON archive_events (created_at)`,
    ],
  },
  {
    version: '2026_11_28_000004_create_loans',
    statements: (t) => [
      // open_archive_id = archive_id while the loan is open (diajukan/dipinjam), NULL once closed.
      // Its UNIQUE constraint enforces "one open loan per archive" even under concurrent requests
      // (both MySQL and SQLite allow many NULLs in a unique column).
      `CREATE TABLE loans (
        id ${t.pk},
        archive_id ${t.fk} NOT NULL,
        open_archive_id ${t.fk},
        borrower_id ${t.fk} NOT NULL,
        purpose ${t.str(500)} NOT NULL,
        days ${t.int} NOT NULL,
        status ${t.str(20)} NOT NULL,
        requested_at ${t.dateTime} NOT NULL,
        decided_at ${t.dateTime},
        decided_by ${t.fk},
        decision_note ${t.str(500)},
        due_date ${t.date},
        returned_at ${t.dateTime},
        returned_by ${t.fk},
        CONSTRAINT uq_loans_open UNIQUE (open_archive_id),
        CONSTRAINT fk_loans_archive FOREIGN KEY (archive_id) REFERENCES archives(id) ON DELETE RESTRICT,
        CONSTRAINT fk_loans_borrower FOREIGN KEY (borrower_id) REFERENCES users(id) ON DELETE RESTRICT,
        CONSTRAINT fk_loans_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT fk_loans_returner FOREIGN KEY (returned_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_loans_status ON loans (status, due_date)`,
      `CREATE INDEX idx_loans_archive ON loans (archive_id)`,
      `CREATE INDEX idx_loans_borrower ON loans (borrower_id)`,
    ],
  },
  {
    version: '2026_11_28_000005_create_activity_logs',
    statements: (t) => [
      `CREATE TABLE activity_logs (
        id ${t.pk},
        user_id ${t.fk},
        user_name ${t.str(150)},
        action ${t.str(30)} NOT NULL,
        subject_type ${t.str(50)},
        subject_id ${t.fk},
        description ${t.str(255)} NOT NULL,
        properties ${t.text},
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_activity_created ON activity_logs (created_at)`,
      `CREATE INDEX idx_activity_subject ON activity_logs (subject_type, subject_id)`,
      `CREATE INDEX idx_activity_user ON activity_logs (user_id)`,
    ],
  },
];

const MIGRATIONS_TABLE = 'schema_migrations';

/** Applies every migration that has not run yet. Returns the versions applied in this call. */
export async function migrate(db: Db, dialect: Dialect): Promise<string[]> {
  const t = columnTypes(dialect);
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (version ${t.str(191)} NOT NULL PRIMARY KEY, applied_at ${t.dateTime} NOT NULL)${t.tableSuffix}`,
    )
    .run();
  const { results } = await db.prepare(`SELECT version FROM ${MIGRATIONS_TABLE}`).all<{ version: string }>();
  const applied = new Set(results.map((row) => row.version));
  const done: string[] = [];
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    for (const sql of migration.statements(t)) {
      await db.prepare(sql).run();
    }
    await db
      .prepare(`INSERT INTO ${MIGRATIONS_TABLE} (version, applied_at) VALUES (?, ?)`)
      .bind(migration.version, nowSql())
      .run();
    done.push(migration.version);
  }
  return done;
}

/** Current UTC time as `YYYY-MM-DD HH:MM:SS`, accepted by both MySQL DATETIME and SQLite TEXT. */
export function nowSql(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** UTC date as `YYYY-MM-DD`, optionally shifted by whole days. Loan due dates are compared against it. */
export function todaySql(offsetDays = 0, date = new Date()): string {
  return new Date(date.getTime() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}
