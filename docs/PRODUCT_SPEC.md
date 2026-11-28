# ArsipDigital — Product Specification

> Independent portfolio demonstration of an internal records system for a fictional regency ("Kabupaten Contoh"). Not an official
> system, no integration with any government system. Synthetic data only. The classification scheme and retention periods are a
> simplified scheme made for this demo, not an official archive classification or retention schedule.

## Problem
Office records are kept as paper folders and loose scans. Nobody knows which version is current, who borrowed a folder, or who opened
a confidential file. Finding a record means asking the person who filed it.

## Users
| Role | Needs |
|---|---|
| Staf (unit employee) | Register and find their unit's records, upload new versions, borrow another unit's record and download it during the loan |
| Arsiparis (archivist) | See every record, keep the classification scheme, change record status (aktif → inaktif → usul musnah), approve/reject loans, record returns, run reports |
| Administrator | Everything, plus work units, accounts, activity log, demo reset and "Tampilan Situs" |

## Archive and loan life-cycle
```mermaid
stateDiagram-v2
  [*] --> aktif: create with first file (code generated)
  aktif --> inaktif: status change (admin/arsiparis)
  inaktif --> usul_musnah: status change
  usul_musnah --> aktif: status change (any other status allowed)
  state Loan {
    [*] --> diajukan: request (purpose ≥ 10 chars, 1–14 days)
    diajukan --> dipinjam: approve → due date = approval day + requested days
    diajukan --> ditolak: reject with note (≥ 5 chars)
    dipinjam --> dikembalikan: return recorded by admin/arsiparis
  }
```
"Terlambat" (overdue) is not stored: a loan is overdue while it is `dipinjam` and its due date is before today (UTC).

## Acceptance criteria (selection)
- **Archive code:** `{classification_code}/{unit_code}/{year of document date}/{seq4}`, sequence per prefix starting at 0001;
  concurrent creates cannot get the same code (unique constraint + one retry, then 409). The code never changes, even when
  classification, date, unit code or classification code are edited later.
- **Upload:** required on create; PDF, JPEG or PNG detected from the first bytes; > 2 MB → 413, other types → 415, missing → 422;
  filename sanitised and given the detected extension; SHA-256 stored per version.
- **Versions:** each upload adds version N+1 with a change note (≥ 5 chars) and becomes the current version; old versions stay.
- **Visibility (staff):** own unit `biasa` + `terbatas`, other units `biasa` only, `rahasia` never; a hidden archive answers 404.
- **Download:** admin/arsiparis always; staff for own-unit archives or while holding a `dipinjam` loan on it; otherwise 403.
  Each download writes an archive event and an audit-log entry.
- **Edit (staff):** metadata and new versions only for own-unit archives; staff can never set `rahasia` (422) and always file for
  their own unit (any `unit_id` in the request is ignored).
- **Loans:** one open loan (`diajukan` or `dipinjam`) per archive, second request 409; staff see only their own loans.
- **Delete:** admin only, only archives that were never loaned (409 otherwise); classifications/units in use cannot be deleted (409).
- **Reports:** admin/arsiparis; rows per classification, unit or year (optional archive year) with status split and lent-out count;
  loan summary (total, returned, late incl. returned after due date, average loan length in days); Excel and PDF export.
- **Dashboard:** every number limited to what the signed-in user may see.

## Non-functional
Same security baseline as apps 01–03 (sessions, PBKDF2, CSRF guard, CSP, audit log); responsive down to 320 px with an overflow
"Lainnya" menu for button rows; charts mirrored as tables; light/dark theme; motion off under `prefers-reduced-motion`.

## Out of scope
Official classification or retention schedules, real destruction workflow, OCR/full-text search inside files, in-browser file preview,
e-signatures, integration with any government archive or correspondence system, email notifications.
