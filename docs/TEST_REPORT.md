# ArsipDigital — Test Report

Date: 2026-11-28 · Windows 10, Node 22.19 · All results below come from runs in this session.

## Automated
| Check | Result |
|---|---|
| `npm run typecheck` | ✔ 0 errors |
| `npm test` (SQLite) | ✔ **59 / 59** in 7 files — auth 13, archives 13, loans 7, admin 11, normalize 3, site-overrides 5, theme-motion 7 |
| Same suite on MariaDB 10.4 (`TEST_MYSQL_URL`, isolated server on port 3307) | ✔ **59 / 59** |
| `npm run build` | ✔ worker 541.3 KiB |
| `npm audit --omit=dev` | ✔ 0 vulnerabilities (full `npm audit`: also 0) |

### What the tests cover
- **Auth (13):** demo login sets an HttpOnly cookie; only the SHA-256 of the token is stored; generic wrong-password message; payload
  validation; throttling after 5 failures; deactivated accounts refused; `/auth/me` includes the staff unit; health; logout invalidates
  the session; 401 without session; CSRF header and foreign Origin rejected; password change needs the current password; login and
  failed-login audit entries.
- **Archives (13):** seed has 60 archives over 2019–2026, each with a valid small PDF as current version; access matrix (admin sees all,
  staff never `rahasia` or other units' `terbatas`); hidden archives 404; other-unit download only during an approved loan; version of
  another archive 404; search over code/title/description/location; code generation `{classification}/{unit}/{year}/{seq4}` with the next
  sequence; staff bound to own unit and refused `rahasia`; upload validation (missing 422, wrong type 415, too large 413); versions
  increment and become current; staff edit only own unit, never to `rahasia`, code never changes; status change admin/arsiparis only
  with event; delete only never-loaned archives and only as admin.
- **Loans (7):** seed has every state incl. two overdue loans; request → approve (due = today + days) → return; one open loan per
  archive (409); reject with note frees the archive; purpose/days validation; overdue computed from the due date; staff see only their
  own loans and cannot ask for `scope=all`.
- **Admin (11):** master-data lists with usage counts; classifications writable by arsiparis, not staff, duplicate 409, in use 409; units
  admin-only, in use 409; admin and staff dashboard scopes; reports by classification/unit/year incl. loan summary; staff need a unit and
  borrowers cannot be deleted; CSRF; demo accounts protected in demo mode; setup endpoints need the token; activity log admin-only and
  records archive actions.
- **Unit tests (15):** broker date normalisation (3); Tampilan Situs image sniffing, validation, text cleaning (5); theme resolution and
  count-up figure parsing (7).

## Manual browser checks (local, 1366 px and 375 / 320 px)
- Sign-in, and all 13 app pages load their content without console errors.
- Create archive with a PDF upload → code `HK.01/BKD/2026/0001` generated and the detail page shown.
- Staff flow through the API in the browser: other-unit download 403 → loan request 201 → approve 200 → download 200 → return 200.
- Overflow "Lainnya" dropdown folds header buttons on phones (e.g. "Hapus" on the archive detail page); the moved button still opens
  its dialog.
- No horizontal scroll at 320 px.

## Live checks (https://arsipdigital-demo.space.fast/)
Health ok · seed via `POST /api/setup/seed` → units 6, classifications 10, users 7, archives 60, versions 83, loans 15 · staff sees
40 archives, only `biasa`/`terbatas` · staff other-unit download 403 · staff reports 403 · admin sees 60 · admin download 200
`application/pdf`, body starting with `%PDF-1.4` · admin reports 200 · CSP header present.

## Found during documentation review — fixed 2026-11-28
| Where | Issue | Fix |
|---|---|---|
| approve dialog (`loans.ts`) | `days` was dropped by the server | `loanApproveSchema` accepts optional `days` (1–14); dialog defaults to the requested days; test added (422 for 15, due date = today + 7) |
| status dialog (`archive.ts`) | required a note although the API does not | note is optional in the dialog |
| `.env.example` | copied from app 03 (port 8787, satudata.sqlite) | port 8790, `.data/arsipdigital.sqlite` |

## Not verified
Screen reader, Safari/Firefox, dark mode on the live site, files near the 2 MB limit on the live platform (covered by the 413 unit test
only), concurrent archive-code and loan races on the live database (covered by unique constraints and code review).
