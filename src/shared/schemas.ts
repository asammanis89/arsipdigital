import { z } from 'zod';
import { ACCESS_LEVELS, ARCHIVE_STATUSES, LOAN_STATUSES, MAX_LOAN_DAYS, ROLES } from './constants';

const trimmed = (min: number, max: number) =>
  z.string().trim().min(min, min > 1 ? `Minimal ${min} karakter.` : 'Wajib diisi.').max(max, `Maksimal ${max} karakter.`);
const optionalText = (max: number) =>
  z.string().trim().max(max, `Maksimal ${max} karakter.`).optional().nullable().transform((v) => (v ? v : null));
const bool = z
  .union([z.boolean(), z.literal('true'), z.literal('false'), z.literal('on'), z.literal('1'), z.literal('0'), z.literal('')])
  .optional()
  .transform((v) => v === true || v === 'true' || v === 'on' || v === '1');
const id = z.coerce.number({ message: 'Wajib dipilih.' }).int('Wajib dipilih.').positive('Wajib dipilih.');
/** Optional foreign key from a form: '', null or missing → null. */
const optionalId = z
  .union([z.coerce.number().int().positive(), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v ? Number(v) : null));
const email = z.string().trim().toLowerCase().email('Format email tidak valid.').max(150);
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.');

/** A real calendar date (rejects 2026-02-30). */
const calendarDate = isoDate.refine((v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}, 'Tanggal tidak valid.');

/** Document dates may not lie in the future (one day of slack for time zones ahead of UTC, e.g. WIB). */
const documentDate = calendarDate
  .refine((v) => v >= '1950-01-01', 'Tanggal dokumen tidak wajar.')
  .refine((v) => v <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'Tanggal dokumen tidak boleh di masa depan.');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Wajib diisi.').max(200) });

/* ---------------------------------------------------------------- archives */

const archiveMeta = {
  title: trimmed(5, 200),
  description: trimmed(10, 2000),
  classification_id: id,
  document_date: documentDate,
  location: optionalText(150),
  access_level: z.enum(ACCESS_LEVELS, { message: 'Pilih tingkat akses.' }),
};

/** PUT /archives/:id — metadata only; the archive code and unit never change. */
export const archiveUpdateSchema = z.object(archiveMeta);

/** POST /archives (multipart). Staff are bound to their own unit server-side, so `unit_id` is optional here. */
export const archiveCreateSchema = z.object({
  ...archiveMeta,
  unit_id: optionalId,
  note: optionalText(500),
});

/** POST /archives/:id/versions (multipart `file` + `note`). */
export const versionSchema = z.object({ note: trimmed(5, 500) });

export const archiveStatusSchema = z.object({
  status: z.enum(ARCHIVE_STATUSES, { message: 'Pilih status arsip.' }),
  note: optionalText(500),
});

const page = z.coerce.number().int().min(1).optional().default(1).catch(1);
const filterId = z.coerce.number().int().positive().optional().catch(undefined);

export const archiveFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default('').catch(''),
  classification_id: filterId,
  unit_id: filterId,
  year: z.coerce.number().int().min(1900).max(2100).optional().catch(undefined),
  access_level: z.enum(ACCESS_LEVELS).optional().catch(undefined),
  status: z.enum(ARCHIVE_STATUSES).optional().catch(undefined),
  page,
});

/* ------------------------------------------------------------------- loans */

export const loanCreateSchema = z.object({
  archive_id: id,
  purpose: trimmed(10, 500),
  days: z.coerce
    .number({ message: 'Isi lama peminjaman.' })
    .int('Lama peminjaman berupa bilangan bulat.')
    .min(1, 'Minimal 1 hari.')
    .max(MAX_LOAN_DAYS, `Maksimal ${MAX_LOAN_DAYS} hari.`),
});
/** The approver may shorten or extend the requested period (1–MAX_LOAN_DAYS); omitted = the borrower's request. */
export const loanApproveSchema = z.object({
  note: optionalText(500),
  days: z.coerce.number().int().min(1, 'Minimal 1 hari.').max(MAX_LOAN_DAYS, `Maksimal ${MAX_LOAN_DAYS} hari.`).optional(),
});
export const loanRejectSchema = z.object({ note: trimmed(5, 500) });

/** `terlambat` is a computed filter (dipinjam and past due), not a stored status. */
export const loanFilterSchema = z.object({
  scope: z.enum(['mine', 'all']).optional().catch(undefined),
  status: z.enum([...LOAN_STATUSES, 'terlambat']).optional().catch(undefined),
  page,
});

export const reportQuerySchema = z.object({
  group: z.enum(['classification', 'unit', 'year']).optional().default('classification').catch('classification'),
  year: z.coerce.number().int().min(1900).max(2100).optional().catch(undefined),
});

/* ------------------------------------------------------------- master data */

const years = (label: string) =>
  z.coerce.number({ message: `Isi ${label}.` }).int('Berupa bilangan bulat.').min(0, 'Minimal 0 tahun.').max(100, 'Maksimal 100 tahun.');

export const classificationSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,6}(\.[A-Z0-9]{1,6}){0,3}$/, 'Kode berupa huruf/angka dipisah titik, mis. KP.01.')
    .max(20, 'Maksimal 20 karakter.'),
  name: trimmed(3, 100),
  description: optionalText(500),
  retention_active_years: years('retensi aktif'),
  retention_inactive_years: years('retensi inaktif'),
  default_access: z.enum(ACCESS_LEVELS, { message: 'Pilih tingkat akses bawaan.' }),
});

export const unitSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,15}$/, 'Huruf besar/angka, 2–15 karakter.'),
  name: trimmed(3, 150),
});

/* ------------------------------------------------------------------- users */

const passwordRule = z.string().min(8, 'Minimal 8 karakter.').max(100).regex(/[A-Za-z]/, 'Harus mengandung huruf.').regex(/[0-9]/, 'Harus mengandung angka.');

export const userCreateSchema = z.object({
  name: trimmed(3, 100),
  email,
  role: z.enum(ROLES, { message: 'Pilih peran.' }),
  /** Required for `staf` (checked server-side); optional for other roles. */
  unit_id: optionalId,
  is_active: bool,
  password: passwordRule,
});
export const userUpdateSchema = userCreateSchema.extend({
  password: z.union([passwordRule, z.literal('')]).optional().transform((v) => (v ? v : null)),
});

export const changePasswordSchema = z
  .object({ current_password: z.string().min(1, 'Wajib diisi.'), password: passwordRule, password_confirmation: z.string() })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: 'Konfirmasi tidak sama.' });
