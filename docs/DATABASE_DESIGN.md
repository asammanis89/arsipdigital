# ArsipDigital — Database Design

Source: `src/server/db/migrations.ts` (5 migrations, MySQL or SQLite DDL; applied versions recorded in `schema_migrations`).

```mermaid
erDiagram
  units ||--o{ archives : "owning unit"
  units |o--o{ users : "staff unit"
  classifications ||--o{ archives : ""
  archives ||--o{ archive_versions : ""
  archive_versions ||--|| archive_files : "base64 bytes"
  archives |o--o| archive_versions : "current_version_id"
  archives ||--o{ archive_events : "history"
  archives ||--o{ loans : ""
  users ||--o{ loans : "borrower / decided_by / returned_by"
  users |o--o{ archive_versions : "uploaded_by"
  users ||--o{ sessions : ""
  users |o--o{ activity_logs : ""
```

| Table | Notes |
|---|---|
| `units` | `code` (2–15 A–Z/0–9) and `name` UNIQUE |
| `classifications` | `code` UNIQUE (e.g. `KP.01`), `name`, `description`, `retention_active_years`, `retention_inactive_years` (0–100), `default_access` |
| `users` | `role` ∈ admin/arsiparis/staf, `unit_id` FK RESTRICT (required for staf, checked in the route), `is_active`, `last_login_at` |
| `archives` | `code` UNIQUE, `code_prefix` + `seq` UNIQUE (race-safe sequence), title, description, `classification_id`/`unit_id` FK RESTRICT, `document_date`, `year`, `location`, `access_level`, `status`, `current_version_id` (no FK to avoid a cycle; kept in sync in batches), `created_by` FK SET NULL |
| `archive_versions` | (`archive_id`, `version_no`) UNIQUE, `original_name`, `mime_type` (detected), `size_bytes`, `sha256`, `note`, `uploaded_by`; CASCADE with archive |
| `archive_files` | PK `version_id` → version (CASCADE), `content_base64` LONGTEXT; kept apart so listings never load bytes |
| `archive_events` | `type` ∈ dibuat/diubah/versi_baru/status/diunduh/dipinjam/dikembalikan, `description`, `user_id` |
| `loans` | `archive_id`/`borrower_id` FK RESTRICT, `open_archive_id` UNIQUE (= archive while open, NULL when closed), `purpose`, `days`, `status` ∈ diajukan/dipinjam/dikembalikan/ditolak, `requested_at`, `decided_at`/`decided_by`/`decision_note`, `due_date`, `returned_at`/`returned_by` |
| `sessions` | `id` = SHA-256 of the cookie token, `expires_at` (8 h), IP, user agent; CASCADE with user |
| `rate_limits` | login attempts per `email|ip` |
| `activity_logs` | action, subject, description, sanitised `properties` JSON, IP, user agent; user FK SET NULL |

Indexes: `archives(unit_id)`, `(classification_id)`, `(year)`, `(status)`, `(access_level)`; `archive_events(archive_id, created_at)`,
`(created_at)`; `loans(status, due_date)`, `(archive_id)`, `(borrower_id)`; `users(role)`, `(unit_id)`; `sessions(user_id)`;
`rate_limits(throttle_key, attempted_at)`; `activity_logs(created_at)`, `(subject_type, subject_id)`, `(user_id)`.

Deleting a borrower fails on the loans FK (route answers 409 "nonaktifkan akun"); an archive delete removes files, versions and events
in one batch and is refused when any loan exists.

## Seed (`src/server/db/seed.ts`)
Deterministic (mulberry32, fixed seed) except loan dates, which are relative to "now" so open and overdue loans always exist.
- 6 fictional units of "Kabupaten Contoh" (SETDA, BKD, BAPPEDA, DISDIK, DINKES, DPUPR); 10 classifications of the demo's own scheme.
- 7 users: admin, arsiparis, 5 staff (BKD, DINKES, DISDIK, DPUPR, BAPPEDA); password `Demo12345`.
- 60 archives dated 2019–2026 with statuses derived from the retention years; 83 versions (one-page generated PDFs), 1–3 per archive.
- 15 loans: 3 diajukan, 5 dipinjam (2 overdue), 5 dikembalikan (1 returned late), 2 ditolak; matching archive events.
- `POST /api/setup/seed` returns `{units: 6, classifications: 10, users: 7, archives: 60, versions: 83, loans: 15}`.
