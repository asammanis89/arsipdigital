# ArsipDigital — API contract

Base `/api`. JSON in/out. Session cookie auth (same as apps 01–03). Every write needs header `X-Requested-With: fetch` and a same-origin
`Origin`. Errors: `{"message": "...", "errors"?: {field: [msg]}}` with 401/403/404/409/413/415/422. Roles: `admin`, `arsiparis`, `staf`.
Constants and zod schemas live in `src/shared/constants.ts` and `src/shared/schemas.ts` and are imported by both browser and server.

## Shapes
```ts
Archive = { id, code, title, description, document_date: 'YYYY-MM-DD', year, location: string|null,
  access_level: 'biasa'|'terbatas'|'rahasia', status: 'aktif'|'inaktif'|'usul_musnah',
  unit_id, unit_name, unit_code, classification_id, classification_code, classification_name,
  version_count, current_version: { id, version_no, original_name, mime_type, size_bytes, created_at } | null,
  open_loan: { id, status, borrower_name, due_date } | null,
  can_download: boolean, can_edit: boolean, created_at, updated_at }
Version = { id, version_no, original_name, mime_type, size_bytes, note, uploaded_by_name, created_at }
Event   = { id, type, description, user_name, created_at }
Loan    = { id, archive_id, archive_code, archive_title, borrower_id, borrower_name, unit_name, purpose,
  status, requested_at, decided_at|null, decided_by_name|null, decision_note|null, due_date|null, returned_at|null, overdue: boolean }
Classification = { id, code, name, description|null, retention_active_years, retention_inactive_years, default_access, archive_count }
Unit = { id, code, name, archive_count, user_count }
Paged<T> = { data: T[], meta: { total, page, per_page, last_page } }
```

## Endpoints
| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/auth/login` · `/auth/logout` · GET `/auth/me` | — | as apps 01–03; `me` adds `unit_id`, `unit_name` |
| GET | `/dashboard` | all | `{counts: {total, aktif, inaktif, usul_musnah, dipinjam, terlambat, menunggu}, by_classification: [{label,total}], by_year: [{label,total}], loans_due: Loan[≤5], recent: Event&{archive_code,archive_title}[≤8]}` — staff counts are limited to what they may see |
| GET | `/archives?q&classification_id&unit_id&year&access_level&status&page` | all | `Paged<Archive>`; `q` matches code/title/description/location; staff see own-unit (biasa+terbatas) and other units' `biasa`, never `rahasia` |
| POST | `/archives` | admin, arsiparis, staf | multipart: metadata fields + `file` (required) + `note`; code generated `{classification_code}/{unit_code}/{year}/{seq4}`; staff: unit forced to own unit, `rahasia` not allowed → 422 |
| GET | `/archives/:id` | visible | `{data: Archive & {versions: Version[], events: Event[]}}` |
| PUT | `/archives/:id` | admin, arsiparis; staf own unit | metadata only (title, description, classification_id, document_date, location, access_level); code never changes |
| POST | `/archives/:id/versions` | same as PUT | multipart `file` + `note` (≥ 5 chars) |
| GET | `/archives/:id/versions/:vid/file` | `can_download` | streams file with original MIME, `Content-Disposition: attachment`; logs `diunduh` event + activity |
| POST | `/archives/:id/status` | admin, arsiparis | `{status, note}` |
| DELETE | `/archives/:id` | admin | only if never loaned |
| GET | `/loans?scope=mine|all&status&page` | all (`all` = admin, arsiparis) | `Paged<Loan>` |
| POST | `/loans` | all | `{archive_id, purpose (≥ 10), days (1–14)}`; 409 if an open loan exists; staff may request any archive they can see |
| POST | `/loans/:id/approve` · `/loans/:id/reject` | admin, arsiparis | approve sets `due_date = today + days`, status `dipinjam`; reject needs `note` ≥ 5 |
| POST | `/loans/:id/return` | admin, arsiparis | status `dikembalikan` |
| GET/POST/PUT/DELETE | `/classifications[/:id]` · `/units[/:id]` | read all, write admin (classifications also arsiparis) | delete in use → 409 |
| GET | `/reports?group=classification|unit|year&year` | admin, arsiparis | `{rows: [{label, total, aktif, inaktif, usul_musnah, dipinjam}], loans: {total, dikembalikan, terlambat, rata_hari}}` |
| — | `/users`, `/activity-logs`, `/setup/*` | admin | as other apps; users have `unit_id` (required for `staf`) |

`can_download`: admin/arsiparis always; staf if archive unit = own unit, or the staf has a `dipinjam` loan on it.
