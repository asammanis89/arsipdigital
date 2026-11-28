# ArsipDigital — Architecture

Same platform shape as apps 01–03: static Vite pages + one Hono worker on Spacefast Functions + Space DB through the D1-style `Db`
interface (`src/server/db/types.ts`). This document covers what is specific to the archive system.

```mermaid
flowchart LR
  B[Browser: index.html + app/*.html, src/client] -->|fetch /api, cookie, X-Requested-With: fetch| W[Hono app src/server/app.ts]
  W --> R[routes: auth, archives, loans, dashboard, reports, master, users, activity, setup]
  R --> S[services: archives access rules, files, activity log]
  S --> D[(Db: Space DB MySQL in production, node:sqlite locally, mysql2 for parity tests)]
```
- **Entry points:** `src/worker.ts` (Spacefast, built to `dist/functions/api/[...rest].js`, wraps `env.DB` with `withNormalizedDates`),
  `src/server/dev-server.ts` (Node + SQLite, port 8790), `tests/helpers.ts` (in-memory SQLite or `TEST_MYSQL_URL`).
- **Shared code:** `src/shared/constants.ts` (roles, access levels, statuses, limits) and `src/shared/schemas.ts` (zod) are imported by
  browser and server; the server never trusts the browser's checks.
- **Pages:** `scripts/gen-pages.py` writes the HTML shells (sign-in + 12 app pages); each page script calls `mountApp()` in
  `src/client/lib/layout.ts`, which loads `/auth/me`, renders the rail/top bar and starts theme, motion and overflow menus.

## Access rules (`src/server/services/archives.ts`)
`visibilityClause(user)` is added to every archive, loan, dashboard and event query:
staff → `access_level <> 'rahasia' AND (unit_id = :own OR access_level = 'biasa')`; admin/arsiparis → no filter.
`findVisibleArchive()` loads an archive through the same clause and answers 404 when it is hidden, so existence is not revealed.
`toArchive()` computes `can_edit` (not staff, or own unit) and `can_download` (not staff, own unit, or the viewer holds a
`dipinjam` loan on it — `my_active_loans` subquery). The download route re-checks `can_download` before reading the file.

| Capability | admin | arsiparis | staf |
|---|:-:|:-:|:-:|
| See archives | all | all | own unit biasa/terbatas + other units biasa |
| Create archive + first file | ✔ any unit | ✔ any unit | own unit, not `rahasia` |
| Edit metadata / upload version | ✔ | ✔ | own unit, not `rahasia` |
| Download file | ✔ | ✔ | own unit, or while loan `dipinjam` |
| Change status | ✔ | ✔ | ✖ |
| Delete never-loaned archive | ✔ | ✖ | ✖ |
| Request loan | ✔ | ✔ | any visible archive |
| Approve / reject / return, `scope=all` | ✔ | ✔ | ✖ (own loans only) |
| Reports | ✔ | ✔ | ✖ |
| Classifications write | ✔ | ✔ | read |
| Units write, accounts, activity log, demo reset, Tampilan Situs | ✔ | ✖ | ✖ |

## Files (`src/server/services/files.ts`)
Spacefast Functions have no object-storage binding, so bytes are stored base64 in `archive_files` (one row per version, apart from the
metadata so lists never load them). `readMultipart` rejects bodies larger than 2 MB + 64 KB from `Content-Length` before parsing (413);
`readUploadedFile` checks size again, detects PDF/PNG/JPEG from magic bytes (415 otherwise), sanitises the filename and computes SHA-256.
Downloads stream the decoded bytes with the stored MIME type, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and
`Cache-Control: private, no-store`. Seed documents are tiny one-page PDFs built by `minimalPdf()`.

## Archive codes and versions
`createArchive()` computes `seq = MAX(seq) + 1` for the prefix `{classification}/{unit}/{year}` and inserts archive, version 1, file,
current-version pointer and `dibuat` event in one `atomic()` batch. `uq_archives_seq (code_prefix, seq)` makes a concurrent duplicate
fail; the function retries once, then answers 409. `addVersion()` works the same way with `uq_archive_versions_no`.

## Loans (`src/server/routes/loans.ts`)
`open_archive_id` equals `archive_id` while a loan is `diajukan`/`dipinjam` and is set to NULL on reject/return; its UNIQUE constraint
enforces one open loan per archive under concurrency (insert failure → 409). Approve sets `due_date = todaySql(days)` (UTC) from the
requested `days`; transitions use `WHERE status = …` guards and write an archive event in the same batch. Overdue is computed in SQL.

## Database portability
Migrations render MySQL or SQLite DDL from one definition (`columnTypes`). `withNormalizedDates` converts the broker's ISO date strings
back to `YYYY-MM-DD` / `YYYY-MM-DD HH:MM:SS`. LIKE uses `ESCAPE '!'`. The SQLite adapter refuses statements with more than 256 bound
parameters (the Spacefast broker limit), and the seed inserts in chunks below it.

## Client modules
`lib/api.ts` (fetch wrapper, CSRF header), `lib/dom.ts` (escaping `html` template, dialogs, toasts), `lib/ui.ts` (pills, stat cards,
charts + hidden tables, file checks), `lib/crud-page.ts` (classifications/units), `lib/exporters.ts` (Excel/PDF, loaded on demand),
`lib/theme.ts` + `public/theme-init.js`, `lib/motion.ts` (GSAP), `lib/overflow.ts` ("Lainnya" dropdown), `lib/site-overrides.ts`.
