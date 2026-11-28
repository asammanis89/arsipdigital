# ArsipDigital — Security Review

Self-review 2026-11-28. Shared baseline as in apps 01–03: server-side sessions, PBKDF2 passwords, CSRF guard, parameterised SQL,
escaping `html` template, CSP, demo-account protection, generic errors, audit log. Specific to an archive system:

| Risk | Control | Evidence |
|---|---|---|
| Unauthenticated access | every route except `/health`, `/auth/login` and token-guarded `/setup/*` sits behind `requireAuth` (`app.ts`) | tests (401 without session) |
| Privilege escalation | `requireRole` on the server: reports admin/arsiparis; users, units write, activity log, demo reset admin; hidden buttons are never the control | tests (staff reports 403, live 403) |
| Reading archives of other units / `rahasia` (IDOR) | `visibilityClause` on every archive, loan, dashboard and event query; `findVisibleArchive` answers **404** for hidden archives | tests (access matrix, 404), live (staff sees 40, only biasa/terbatas) |
| Downloading files without right | download route re-checks `can_download` (own unit, or an active `dipinjam` loan held by the viewer); 403 otherwise; every download writes an archive event and an audit entry | tests, live (staff other-unit 403, admin 200 `%PDF-1.4`) |
| Malicious uploads | type from magic bytes only (PDF/JPEG/PNG; 415 otherwise), ≤ 2 MB checked from `Content-Length` and from the bytes (413), filename sanitised and given the detected extension, SHA-256 stored | tests |
| Stored file served as active content | `Content-Disposition: attachment`, stored MIME type, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`; no inline preview | code review |
| Double lending under concurrency | one open loan enforced by the UNIQUE `open_archive_id` column; state transitions guarded by `WHERE status = …` | tests (409) |
| Staff raising their own records to `rahasia` or filing for another unit | 422 for `rahasia`; `unit_id` forced to the staff unit on create, unit never editable | tests |
| CSRF | SameSite=Lax cookie, required `X-Requested-With: fetch` on writes, Origin must match the host | tests |
| Credential attacks | PBKDF2-SHA256 100,000 iterations, constant-time compare, dummy hash for unknown emails, login throttled to 5 per minute per email+IP, generic error message | tests |
| Session theft from a DB dump | only the SHA-256 of the cookie token is stored; 8 h expiry; other sessions ended on password/role/status change | tests |
| Demo vandalism | in DEMO_MODE the four shared demo accounts cannot change email/role/status/password or be deleted | tests |
| "Tampilan Situs" defacing the public demo | overrides stay in the visitor's browser (IndexedDB/localStorage), never sent to the server; images sniffed as JPEG/PNG/WebP, SVG rejected; texts trimmed to 240 chars and rendered as text | unit tests |
| XSS | all rendering through the escaping `html` template; CSP `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'` (`public/_headers`) | review, live CSP header |
| Audit log leaking secrets | `password*`, `current_password`, `content_base64` redacted from properties; log is read-only through the API | code review |
| Setup endpoints | `/setup/migrate` and `/setup/seed` need `Bearer SETUP_TOKEN` (≥ 24 chars, constant-time compare) and answer 404 when it is unset | tests |

## Accepted risks
- Staff can see **metadata** (code, title, description, location) of other units' `biasa` archives by design; the file needs a loan.
- `POST /api/setup/demo-reset` is admin-only and only active with `DEMO_MODE=true`; it **wipes** all data and restores the demo seed.
- Download counts (`diunduh` archive events and `downloaded` audit entries) can be inflated by repeated downloads (no deduplication
  or rate limit on downloads).
- Files are stored base64 in the database (no object storage on Spacefast Functions); acceptable for ≤ 2 MB demo files.
- Dates and overdue status use UTC, so "today" can differ by one day from local time (WIB) around midnight.

`npm audit --omit=dev`: 0 vulnerabilities (2026-11-28).
