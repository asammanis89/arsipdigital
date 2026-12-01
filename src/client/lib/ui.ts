import type { Chart as ChartJs } from 'chart.js';
import {
  ACCESS_LABELS,
  ALLOWED_MIME,
  MAX_UPLOAD_BYTES,
  ARCHIVE_STATUS_LABELS,
  LOAN_STATUS_LABELS,
  type AccessLevel,
  type ArchiveStatus,
  type LoanStatus,
} from '../../shared/constants';
import { ApiError } from './api';
import { formatBytes, html, raw } from './dom';

// chart.js (~60 KB gzip) is loaded only by pages that draw a chart, not by every page that uses this module.
let Chart: typeof ChartJs | null = null;
async function chartLib() {
  if (!Chart) {
    const m = await import('chart.js');
    m.Chart.register(m.BarController, m.BarElement, m.CategoryScale, m.LinearScale, m.Tooltip, m.Legend);
    m.Chart.defaults.font.family = "'Source Sans 3', system-ui, sans-serif";
    m.Chart.defaults.font.size = 13;
    Chart = m.Chart;
    syncChartTheme();
  }
  return Chart;
}

// ---------- Shapes from docs/API_DOCUMENTATION.md ----------

export interface VersionRef { id: number; version_no: number; original_name: string; mime_type: string; size_bytes: number; created_at: string }
export interface Archive {
  id: number; code: string; title: string; description: string; document_date: string; year: number; location: string | null;
  access_level: AccessLevel; status: ArchiveStatus; unit_id: number; unit_name: string; unit_code: string;
  classification_id: number; classification_code: string; classification_name: string; version_count: number;
  current_version: VersionRef | null; open_loan: { id: number; status: LoanStatus; borrower_name: string; due_date: string | null } | null;
  can_download: boolean; can_edit: boolean; created_at: string; updated_at: string;
}
export interface Version { id: number; version_no: number; original_name: string; mime_type: string; size_bytes: number; note: string; uploaded_by_name: string; created_at: string }
export interface ArchiveEvent { id: number; type: string; description: string; user_name: string | null; created_at: string; archive_code?: string; archive_title?: string; archive_id?: number }
export interface Loan {
  id: number; archive_id: number; archive_code: string; archive_title: string; borrower_id: number; borrower_name: string; unit_name: string;
  purpose: string; status: LoanStatus; requested_at: string; decided_at: string | null; decided_by_name: string | null;
  decision_note: string | null; due_date: string | null; returned_at: string | null; overdue: boolean; days: number;
}
export interface Classification { id: number; code: string; name: string; description: string | null; retention_active_years: number; retention_inactive_years: number; default_access: AccessLevel; archive_count: number }
export interface Unit { id: number; code: string; name: string; archive_count: number; user_count: number }
export interface Meta { total: number; page: number; per_page: number; last_page: number }
export interface Paged<T> { data: T[]; meta: Meta }

/** Some endpoints wrap the payload in `{data}`; accept both. */
export const unwrap = <T>(res: any): T => (res && typeof res === 'object' && 'data' in res && !('meta' in res) ? res.data : res) as T;

// ---------- Formatting ----------

export const number = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('id-ID') : n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('id-ID'));

const FILE_TYPES: Record<string, { label: string; icon: string }> = {
  'application/pdf': { label: 'PDF', icon: 'file-earmark-pdf' },
  'image/jpeg': { label: 'JPG', icon: 'file-earmark-image' },
  'image/png': { label: 'PNG', icon: 'file-earmark-image' },
};
export const fileType = (mime: string | null | undefined) => (mime ? (FILE_TYPES[mime] ?? { label: mime.split('/').pop()!.toUpperCase(), icon: 'file-earmark' }) : null);

// ---------- Labels and neutral pills (no status colours: icon + text) ----------

export const codeLabel = (code: string, href?: string) =>
  href ? html`<a class="code-label" href="${href}">${code}</a>` : html`<span class="code-label">${code}</span>`;

const STATUS_ICONS: Record<ArchiveStatus, string> = { aktif: 'folder2-open', inaktif: 'archive', usul_musnah: 'hourglass-bottom' };
export const statusPill = (s: ArchiveStatus) =>
  html`<span class="pill"><i class="bi bi-${STATUS_ICONS[s] ?? 'circle'}" aria-hidden="true"></i>${ARCHIVE_STATUS_LABELS[s] ?? s}</span>`;

const ACCESS_ICONS: Record<AccessLevel, string> = { biasa: 'unlock', terbatas: 'lock', rahasia: 'lock-fill' };
export const accessPill = (a: AccessLevel) =>
  html`<span class="pill ${a === 'rahasia' ? 'pill-strong' : ''}"><i class="bi bi-${ACCESS_ICONS[a] ?? 'circle'}" aria-hidden="true"></i>${ACCESS_LABELS[a] ?? a}</span>`;

const LOAN_ICONS: Record<LoanStatus, string> = { diajukan: 'hourglass-split', dipinjam: 'box-arrow-up-right', dikembalikan: 'check2-circle', ditolak: 'x-circle' };
export const loanPill = (s: LoanStatus) =>
  html`<span class="pill ${s === 'dipinjam' ? 'pill-green' : ''}"><i class="bi bi-${LOAN_ICONS[s] ?? 'circle'}" aria-hidden="true"></i>${LOAN_STATUS_LABELS[s] ?? s}</span>`;
export const overduePill = () => html`<span class="pill pill-strong"><i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>Terlambat</span>`;

export const fileTypePill = (mime: string | null | undefined) => {
  const t = fileType(mime);
  return t ? html`<span class="pill pill-outline"><i class="bi bi-${t.icon}" aria-hidden="true"></i>${t.label}</span>` : html`<span class="text-muted">—</span>`;
};

export function statCard(icon: string, value: unknown, label: string, opts: { href?: string; hint?: string; accent?: boolean; col?: string } = {}) {
  const inner = html`<div class="stat-top"><span>${label}</span><i class="bi bi-${icon}" aria-hidden="true"></i></div>
    <div class="stat-value">${number(value)}</div>${opts.hint ? html`<div class="stat-hint">${opts.hint}</div>` : raw('')}`;
  return html`<div class="${opts.col ?? 'col-6 col-md-4 col-xl'}">${opts.href
    ? html`<a class="stat-card ${opts.accent ? 'accent' : ''}" href="${opts.href}">${inner}</a>`
    : html`<div class="stat-card ${opts.accent ? 'accent' : ''}">${inner}</div>`}</div>`;
}

// ---------- Charts: green (series 1) and cream (series 2) only, theme-aware ----------

const cssVar = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
const palette = () => ({
  text: cssVar('--chart-text', '#5c5b57'),
  grid: cssVar('--chart-grid', '#e2e0d9'),
  s1: cssVar('--chart-1', '#1f4d3a'),
  s2: cssVar('--chart-2', '#d8c39a'),
  s2line: cssVar('--chart-2-line', '#8a7444'),
});

function syncChartTheme() {
  const C = Chart;
  if (!C) return;
  const p = palette();
  C.defaults.color = p.text;
  C.defaults.borderColor = p.grid;
  for (const chart of Object.values(C.instances)) {
    chart.data.datasets.forEach((ds, i) => {
      const series = (ds as { _series?: number })._series ?? i;
      Object.assign(ds, series === 0 ? { backgroundColor: p.s1, borderColor: p.s1 } : { backgroundColor: p.s2, borderColor: p.s2line });
    });
    const scales = chart.options.scales as Record<string, { ticks?: { color?: string }; grid?: { color?: string } }> | undefined;
    for (const s of Object.values(scales ?? {})) {
      if (s.ticks) s.ticks.color = p.text;
      if (s.grid) s.grid.color = p.grid;
    }
    chart.update('none');
  }
}
syncChartTheme();
document.addEventListener('themechange', () => requestAnimationFrame(syncChartTheme));

export interface Series { label: string; data: number[]; series?: 0 | 1 }

/** Bar chart in the two-colour palette. Series 1 = green, series 2 = cream with a kraft edge (3:1 on white). */
export async function barChart(canvas: HTMLCanvasElement, labels: string[], series: Series[], opts: { horizontal?: boolean; stacked?: boolean; legend?: boolean } = {}) {
  await document.fonts.ready;
  const C = await chartLib();
  C.getChart(canvas)?.destroy();
  const p = palette();
  return new C(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: series.map((s, i) => {
        const idx = s.series ?? i;
        return {
          label: s.label,
          data: s.data,
          _series: idx,
          backgroundColor: idx === 0 ? p.s1 : p.s2,
          borderColor: idx === 0 ? p.s1 : p.s2line,
          borderWidth: idx === 0 ? 0 : 1.5,
          borderRadius: 4,
          maxBarThickness: 38,
        } as any;
      }),
    },
    options: {
      indexAxis: opts.horizontal ? 'y' : 'x',
      maintainAspectRatio: false,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : undefined,
      plugins: { legend: { display: opts.legend ?? series.length > 1, position: 'bottom', labels: { boxWidth: 12, color: p.text } } },
      scales: {
        x: { stacked: opts.stacked, ticks: { color: p.text, precision: 0 }, grid: { color: p.grid, display: Boolean(opts.horizontal) } },
        y: { stacked: opts.stacked, beginAtZero: true, ticks: { color: p.text, precision: 0 }, grid: { color: p.grid, display: !opts.horizontal } },
      },
    },
  });
}

/** Hidden table that mirrors a chart for screen readers. */
export function chartTable(caption: string, labels: string[], series: Series[]) {
  return html`<table class="visually-hidden"><caption>${caption}</caption>
    <thead><tr><th scope="col">Kategori</th>${series.map((s) => html`<th scope="col">${s.label}</th>`)}</tr></thead>
    <tbody>${labels.map((l, i) => html`<tr><th scope="row">${l}</th>${series.map((s) => html`<td>${number(s.data[i] ?? 0)}</td>`)}</tr>`)}</tbody></table>`;
}

// ---------- Inline error with retry ----------

export function errorBox(title: string, error: unknown, retryId = 'retry') {
  return html`<div class="inline-error" role="alert"><div class="d-flex flex-wrap align-items-center gap-3">
    <i class="bi bi-exclamation-triangle fs-4" aria-hidden="true"></i>
    <div class="flex-grow-1"><div class="fw-semibold">${title}</div><div class="small text-muted">${error instanceof Error ? error.message : 'Terjadi kesalahan.'}</div></div>
    <button type="button" class="btn btn-light btn-sm" id="${retryId}"><i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Coba lagi</button></div></div>`;
}

/** Downloads a stored file through fetch so errors (403/404) become a toast instead of a JSON page. */
export async function downloadFile(url: string, fallbackName: string) {
  let response: Response;
  try {
    response = await fetch(url, { credentials: 'same-origin' });
  } catch {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  }
  if (!response.ok) {
    let message = `Gagal mengunduh berkas (${response.status}).`;
    try {
      message = (await response.json()).message ?? message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition);
  const name = match ? decodeURIComponent(match[1] ?? match[2] ?? fallbackName) : fallbackName;
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ---------- Client-side checks (the server re-checks everything) ----------

/** Pre-checks an upload by its declared type and size: PDF, JPG or PNG up to 2 MB. Returns a message or null. */
export function checkFile(file: File | undefined | null): string | null {
  if (!file) return 'Pilih berkas terlebih dahulu.';
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) return 'Format berkas harus PDF, JPG, atau PNG.';
  if (file.size === 0) return 'Berkas kosong.';
  if (file.size > MAX_UPLOAD_BYTES) return `Ukuran berkas maksimal ${formatBytes(MAX_UPLOAD_BYTES)} (berkas ini ${formatBytes(file.size)}).`;
  return null;
}

/** A field error in the same shape as a server 422, so showFormErrors() can place it next to the input. */
export const invalid = (field: string, message: string) => new ApiError(422, message, { [field]: [message] });
