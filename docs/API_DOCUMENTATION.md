# ArsipDigital — API contract

Base `/api`. JSON in/out (multipart for uploads). Session cookie `arsip_session` (HttpOnly, SameSite=Lax, 8 h). Every POST/PUT/PATCH/DELETE
needs header `X-Requested-With: fetch`, and an `Origin` header, when present, must match the host (403 otherwise). Errors:
`{"message": "...", "errors"?: {field: [msg]}}` with 400 (bad JSON/form) / 401 / 403 / 404 / 409 / 413 / 415 / 422 / 429. Roles: `admin`,
`arsiparis`, `staf`. Constants and zod schemas live in `src/shared/constants.ts` and `src/shared/schemas.ts` and are imported by both
browser and server. Lists are paged by 15 (activity log by 30).

## Shapes
```ts
Archive = { id, code, title, description, document_date: 'YYYY-MM-DD', year, location: string|null,
  access_level: 'biasa'|'terbatas'|'rahasia', status: 'aktif'|'inaktif'|'usul_musnah',
  unit_id, unit_name, unit_code, classification_id, classification_code, classification_name,
  version_count, current_version: { id, version_no, original_name, mime_type, size_bytes, created_at } | null,
  open_loan: { id, status, borrower_name, due_date|null } | null,
  can_download: boolean, can_edit: boolean, created_at, updated_at }
Version = { id, version_no, original_name, mime_type, size_bytes, note, uploaded_by_name, created_at }
Event   = { id, type, description, user_name, created_at }
Loan    = { id, archive_id, archive_code, archive_title, borrower_id, borrower_name, unit_name, purpose, days,
  status: 'diajukan'|'dipinjam'|'dikembalikan'|'ditolak', requested_at, decided_at|null, decided_by_name|null, decision_note|null,
  due_date|null, returned_at|null, overdue: boolean }
Classification = { id, code, name, description|null, retention_active_years, retention_inactive_years, default_access, archive_count }
Unit = { id, code, name, archive_count, user_count }
Paged<T> = { data: T[], meta: { total, page, per_page, last_page } }
```

## Endpoints
| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/health` | — | `{status: 'ok', app: 'ArsipDigital', demo}` |
| POST | `/auth/login` | — | `{email, password}` → `{message, role}` + cookie; generic 422 on failure; 429 after 5 failures/min per email+IP |
| POST · GET · POST | `/auth/logout` · `/auth/me` · `/auth/password` | signed in | `me` → `{user: {id, name, email, role, unit_id, unit_name}}`; `password` `{current_password, password, password_confirmation}` (403 for demo accounts in demo mode) |
| GET | `/dashboard` | all | `{counts: {total, aktif, inaktif, usul_musnah, dipinjam, terlambat, menunggu}, by_classification: [{label,total}], by_year: [{label,total}], loans_due: Loan[≤5], recent: Event&{archive_code,archive_title}[≤8]}` — staff: visible archives and own loans only |
| GET | `/archives?q&classification_id&unit_id&year&access_level&status&page` | all | `Paged<Archive>`, newest document date first; `q` matches code/title/description/location; staff see own-unit (biasa+terbatas) and other units' `biasa`, never `rahasia` |
| POST | `/archives` | admin, arsiparis, staf | multipart: `title` (5–200), `description` (10–2000), `classification_id`, `unit_id`, `document_date` (not in the future), `location?` (≤ 150), `access_level`, `note?` (≤ 500), `file` (required). Code generated `{classification_code}/{unit_code}/{year}/{seq4}`; staff: unit forced to own unit, `rahasia` → 422. File missing 422, > 2 MB 413, not PDF/JPEG/PNG 415 → 201 `{message, data: Archive}` |
| GET | `/archives/:id` | visible (else 404) | `{data: Archive & {versions: Version[], events: Event[]}}` |
| PUT | `/archives/:id` | admin, arsiparis; staf own unit (else 403) | JSON metadata only (title, description, classification_id, document_date, location, access_level); code and unit never change; staff `rahasia` → 422 |
| POST | `/archives/:id/versions` | same as PUT | multipart `file` + `note` (5–500) → 201 |
| GET | `/archives/:id/versions/:vid/file` | `can_download` (else 403) | file bytes with stored MIME, `Content-Disposition: attachment`, `nosniff`; logs `diunduh` event + `downloaded` activity |
| POST | `/archives/:id/status` | admin, arsiparis | `{status, note?}` (note ≤ 500); same status → 422 |
| DELETE | `/archives/:id` | admin | only if never loaned, else 409 |
| GET | `/loans?scope=mine|all&status&page` | all (`all` = admin, arsiparis; staff → 403) | `Paged<Loan>`; default scope `mine` for staff, `all` for others; `status` also accepts `terlambat` (dipinjam and past due) |
| POST | `/loans` | all | `{archive_id, purpose (10–500), days (1–14)}`; archive must be visible (404); 409 if an open loan exists → 201 |
| POST | `/loans/:id/approve` | admin, arsiparis | `{note?, days?}` (days 1–14, default = requested days); sets `due_date = today (UTC) + days`, status `dipinjam`; not `diajukan` → 409 |
| POST | `/loans/:id/reject` | admin, arsiparis | `{note}` (5–500); status `ditolak`; frees the archive |
| POST | `/loans/:id/return` | admin, arsiparis | status `dikembalikan`; only from `dipinjam` (else 409) |
| GET/POST/PUT/DELETE | `/classifications[/:id]` · `/units[/:id]` | read all; write classifications admin + arsiparis, units admin | delete in use → 409; duplicate code/name → 409 |
| GET | `/reports?group=classification|unit|year&year` | admin, arsiparis | `{rows: [{label, total, aktif, inaktif, usul_musnah, dipinjam}], loans: {total, dikembalikan, terlambat, rata_hari}}`; `terlambat` counts loans still out past due and loans returned after due; `year` filters archives by year and loans by request year |
| GET/POST/PUT/DELETE | `/users[/:id]` `?q&role&page` | admin | `unit_id` required for `staf`; demo accounts protected in demo mode (403); deleting a borrower → 409 |
| GET | `/activity-logs?q&action&from&to&page` | admin | `Paged` + `actions: string[]`; read-only |
| POST | `/setup/migrate` · `/setup/seed[?force=1]` | `Authorization: Bearer SETUP_TOKEN` | 404 when no token is configured; seed → 409 if users exist unless `force=1` |
| POST | `/setup/demo-reset` | admin, `DEMO_MODE=true` | wipes and re-seeds demo data |

`can_download`: admin/arsiparis always; staf if archive unit = own unit, or the staf has a `dipinjam` loan on it.
`can_edit`: admin/arsiparis always; staf if archive unit = own unit.
