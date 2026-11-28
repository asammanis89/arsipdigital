/** Domain vocabulary shared by API and browser (ArsipDigital — demo archive system, synthetic data). */

export const ROLES = ['admin', 'arsiparis', 'staf'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  arsiparis: 'Arsiparis',
  staf: 'Staf',
};

/** Who may see an archive and its file. `rahasia` is never listed for staff. */
export const ACCESS_LEVELS = ['biasa', 'terbatas', 'rahasia'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export const ACCESS_LABELS: Record<AccessLevel, string> = {
  biasa: 'Biasa',
  terbatas: 'Terbatas',
  rahasia: 'Rahasia',
};

/** Life-cycle of a record (simplified demo, not an official retention procedure). */
export const ARCHIVE_STATUSES = ['aktif', 'inaktif', 'usul_musnah'] as const;
export type ArchiveStatus = (typeof ARCHIVE_STATUSES)[number];
export const ARCHIVE_STATUS_LABELS: Record<ArchiveStatus, string> = {
  aktif: 'Aktif',
  inaktif: 'Inaktif',
  usul_musnah: 'Usul musnah',
};

/**
 * Loan simulation:
 *   diajukan ──approve──▶ dipinjam ──return──▶ dikembalikan
 *       └──reject──▶ ditolak        (overdue = dipinjam and due_date < today, computed, not stored)
 * One open loan (diajukan or dipinjam) per archive.
 */
export const LOAN_STATUSES = ['diajukan', 'dipinjam', 'dikembalikan', 'ditolak'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];
export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  diajukan: 'Menunggu persetujuan',
  dipinjam: 'Dipinjam',
  dikembalikan: 'Dikembalikan',
  ditolak: 'Ditolak',
};

export const EVENT_TYPES = ['dibuat', 'diubah', 'versi_baru', 'status', 'diunduh', 'dipinjam', 'dikembalikan'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Uploads: PDF, JPEG or PNG, checked by magic bytes server-side. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_LOAN_DAYS = 14;
export const PAGE_SIZE = 15;
