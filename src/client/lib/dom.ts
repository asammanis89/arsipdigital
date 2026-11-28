import { Modal, Toast } from 'bootstrap';
import { ApiError } from './api';

/**
 * XSS-safe HTML templating: every interpolated value is escaped unless it is wrapped with raw().
 * All page rendering goes through this tag, so user-entered text can never become markup.
 */
const RAW = Symbol('raw');
type RawHtml = { [RAW]: string };

export function raw(value: string): RawHtml {
  return { [RAW]: value };
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  if (typeof value === 'object' && RAW in (value as object)) return (value as RawHtml)[RAW];
  return escapeHtml(value);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): RawHtml {
  let out = strings[0] ?? '';
  values.forEach((value, i) => {
    out += render(value) + (strings[i + 1] ?? '');
  });
  return raw(out);
}

export function setHtml(target: Element | null, content: RawHtml) {
  if (target) target.innerHTML = content[RAW];
}

export const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);
export const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => [...root.querySelectorAll<T>(selector)];

// ---------- Formatting (Indonesian locale) ----------

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function formatDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? String(value) : dateFmt.format(d);
}

/** Server timestamps are UTC (`YYYY-MM-DD HH:MM:SS`); show them in the browser's time zone. */
export function formatDateTime(value: unknown): string {
  if (!value) return '—';
  const d = new Date(`${String(value).replace(' ', 'T').slice(0, 19)}Z`);
  return Number.isNaN(d.getTime()) ? String(value) : dateTimeFmt.format(d);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

export function yearsSince(isoDate: unknown): number {
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  const now = new Date();
  let years = now.getUTCFullYear() - d.getUTCFullYear();
  if (now.getUTCMonth() < d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() < d.getUTCDate())) years--;
  return years;
}

// ---------- Feedback: toasts, confirm dialog, loading buttons, form errors ----------

export function toast(message: string, variant: 'success' | 'danger' | 'warning' | 'info' = 'success') {
  let container = $('#toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    container.setAttribute('aria-live', 'polite');
    document.body.append(container);
  }
  const icon = { success: 'check-circle-fill', danger: 'x-octagon-fill', warning: 'exclamation-triangle-fill', info: 'info-circle-fill' }[variant];
  // Two-colour palette: success = green, info/warning = neutral; Bootstrap danger is kept for errors only.
  const tone = variant === 'success' ? 'toast-success' : variant === 'danger' ? 'text-bg-danger' : 'toast-neutral';
  const el = document.createElement('div');
  el.className = `toast align-items-center ${tone} border-0`;
  el.setAttribute('role', variant === 'danger' ? 'alert' : 'status');
  setHtml(el, html`<div class="d-flex"><div class="toast-body"><i class="bi bi-${icon} me-2" aria-hidden="true"></i>${message}</div>
    <button type="button" class="btn-close ${variant === 'success' || variant === 'danger' ? 'btn-close-white' : ''} me-2 m-auto" data-bs-dismiss="toast" aria-label="Tutup"></button></div>`);
  container.append(el);
  const instance = new Toast(el, { delay: variant === 'danger' ? 7000 : 4000 });
  el.addEventListener('hidden.bs.toast', () => el.remove());
  instance.show();
}

export function showError(error: unknown) {
  toast(error instanceof Error ? error.message : 'Terjadi kesalahan.', 'danger');
}

export function confirmDialog(options: { title: string; message: string; confirmText?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'modal fade';
    el.tabIndex = -1;
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('role', 'dialog');
    setHtml(el, html`<div class="modal-dialog modal-dialog-centered"><div class="modal-content">
      <div class="modal-header"><h2 class="modal-title fs-5">${options.title}</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
      <div class="modal-body">${options.message}</div>
      <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="button" class="btn ${options.danger === false ? 'btn-primary' : 'btn-ink'}" data-confirm>${options.confirmText ?? 'Hapus'}</button></div>
    </div></div>`);
    document.body.append(el);
    const modal = new Modal(el);
    let confirmed = false;
    el.querySelector('[data-confirm]')!.addEventListener('click', () => {
      confirmed = true;
      modal.hide();
    });
    el.addEventListener('hidden.bs.modal', () => {
      el.remove();
      resolve(confirmed);
    });
    modal.show();
  });
}

/** Disables a button and shows a spinner while `task` runs (prevents double submission). */
export async function withLoading<T>(button: HTMLButtonElement | null, task: () => Promise<T>): Promise<T> {
  if (!button) return task();
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Memproses…';
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
}

/** Shows server-side 422 errors next to the matching inputs (`name` attribute = field key). */
export function showFormErrors(form: HTMLFormElement, error: unknown) {
  clearFormErrors(form);
  if (!(error instanceof ApiError) || !Object.keys(error.errors).length) {
    showError(error);
    return;
  }
  let first: HTMLElement | null = null;
  for (const [field, messages] of Object.entries(error.errors)) {
    const input = form.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`);
    if (!input) continue;
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    const feedback = document.createElement('div');
    feedback.className = 'invalid-feedback';
    feedback.id = `${field}-error`;
    feedback.textContent = messages.join(' ');
    input.setAttribute('aria-describedby', feedback.id);
    (input.closest('.input-group') ?? input).insertAdjacentElement('afterend', feedback);
    first ??= input;
  }
  toast(error.message, 'danger');
  first?.focus();
}

export function clearFormErrors(form: HTMLFormElement) {
  form.querySelectorAll('.is-invalid').forEach((el) => {
    el.classList.remove('is-invalid');
    el.removeAttribute('aria-invalid');
  });
  form.querySelectorAll('.invalid-feedback').forEach((el) => el.remove());
}

/** Reads a form into a plain object; checkboxes become booleans. */
export function formData(form: HTMLFormElement): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || el.disabled) continue;
    data[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return data;
}

export function fillForm(form: HTMLFormElement, values: Record<string, unknown>) {
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || !(el.name in values)) continue;
    const value = values[el.name];
    if (el.type === 'checkbox') el.checked = Boolean(Number(value)) || value === true;
    else el.value = value === null || value === undefined ? '' : String(value).slice(0, el.type === 'date' ? 10 : undefined);
  }
}

export function options(items: { value: string | number; label: string }[], selected?: unknown, placeholder?: string) {
  return html`${placeholder !== undefined ? html`<option value="">${placeholder}</option>` : ''}${items.map(
    (item) => html`<option value="${item.value}" ${String(item.value) === String(selected ?? '') ? raw('selected') : ''}>${item.label}</option>`,
  )}`;
}

export function loadingRows(columns: number, rows = 5) {
  return html`${Array.from({ length: rows }, () => html`<tr>${Array.from({ length: columns }, () => html`<td><div class="skeleton"></div></td>`)}</tr>`)}`;
}

export function emptyState(icon: string, title: string, hint = '') {
  return html`<div class="state-box"><i class="bi bi-${icon}" aria-hidden="true"></i><div class="fw-semibold text-body">${title}</div>${hint ? html`<div class="small mt-1">${hint}</div>` : ''}</div>`;
}

export function pagination(meta: { page: number; last_page: number; total: number; per_page: number }, onPage: (page: number) => void): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'd-flex flex-wrap justify-content-between align-items-center gap-2 p-3 border-top';
  nav.setAttribute('aria-label', 'Navigasi halaman');
  const from = meta.total ? (meta.page - 1) * meta.per_page + 1 : 0;
  const to = Math.min(meta.total, meta.page * meta.per_page);
  const pages: number[] = [];
  for (let p = Math.max(1, meta.page - 2); p <= Math.min(meta.last_page, meta.page + 2); p++) pages.push(p);
  setHtml(nav, html`<span class="small text-muted">Menampilkan ${from}–${to} dari ${meta.total} data</span>
    <ul class="pagination pagination-sm mb-0">
      <li class="page-item ${meta.page <= 1 ? 'disabled' : ''}"><button class="page-link" data-page="${meta.page - 1}" aria-label="Sebelumnya">&laquo;</button></li>
      ${pages.map((p) => html`<li class="page-item ${p === meta.page ? 'active' : ''}"><button class="page-link" data-page="${p}" ${p === meta.page ? raw('aria-current="page"') : ''}>${p}</button></li>`)}
      <li class="page-item ${meta.page >= meta.last_page ? 'disabled' : ''}"><button class="page-link" data-page="${meta.page + 1}" aria-label="Berikutnya">&raquo;</button></li>
    </ul>`);
  nav.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-page]');
    if (button && !button.closest('.disabled') && !button.closest('.active')) onPage(Number(button.dataset.page));
  });
  return nav;
}
