import { api } from '../lib/api';
import { $, emptyState, formatDateTime, html, loadingRows, options, pagination, setHtml, showError } from '../lib/dom';
import { mountApp } from '../lib/layout';

await mountApp('activity', ['admin']);

const ACTION_LABELS: Record<string, string> = {
  login: 'Masuk', logout: 'Keluar', login_failed: 'Gagal masuk', created: 'Tambah', updated: 'Ubah', deleted: 'Hapus',
  uploaded: 'Unggah berkas', downloaded: 'Unduh berkas', status_changed: 'Ubah status',
  loan_requested: 'Ajukan pinjam', loan_approved: 'Setujui pinjam', loan_rejected: 'Tolak pinjam', loan_returned: 'Pengembalian',
  exported: 'Ekspor', password_changed: 'Ganti sandi', demo_reset: 'Pulihkan demo',
};
const ACTION_ICONS: Record<string, string> = {
  login: 'box-arrow-in-right', logout: 'box-arrow-right', login_failed: 'exclamation-triangle', created: 'plus-circle', updated: 'pencil', deleted: 'trash',
  uploaded: 'upload', downloaded: 'download', status_changed: 'arrow-repeat', loan_requested: 'journal-arrow-up', loan_approved: 'check2-circle',
  loan_rejected: 'x-circle', loan_returned: 'journal-check', exported: 'file-earmark-arrow-down', password_changed: 'shield-lock', demo_reset: 'arrow-counterclockwise',
};
const label = (a: string) => ACTION_LABELS[a] ?? a.replace(/_/g, ' ');

const filters = $<HTMLFormElement>('#filters')!;
const actionSelect = $<HTMLSelectElement>('#f-action')!;
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
setHtml(actionSelect, options(Object.entries(ACTION_LABELS).map(([value, l]) => ({ value, label: l })), undefined, 'Semua aksi'));
let actionsFromServer = false;
let page = 1;

function changes(properties: string | null) {
  if (!properties) return html``;
  try {
    const parsed = JSON.parse(properties);
    if (!parsed.changes || !Object.keys(parsed.changes).length) return html``;
    return html`<details class="small mt-1"><summary class="text-muted">Perubahan (${Object.keys(parsed.changes).length})</summary>
      <ul class="mb-0 ps-3">${Object.entries(parsed.changes).map(([field, v]: [string, any]) => html`<li><span class="mono">${field}</span>: ${String(v.from ?? '—')} → ${String(v.to ?? '—')}</li>`)}</ul></details>`;
  } catch {
    return html``;
  }
}

async function load() {
  setHtml(rows, loadingRows(5, 6));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const q = Object.fromEntries(new FormData(filters).entries()) as Record<string, string>;
    const result = await api('/activity-logs', { query: { ...q, page } });
    // The server lists the actions it knows; use them so the filter never offers an action that cannot match.
    if (!actionsFromServer && Array.isArray(result.actions) && result.actions.length) {
      actionsFromServer = true;
      setHtml(actionSelect, options((result.actions as string[]).map((a) => ({ value: a, label: label(a) })), actionSelect.value, 'Semua aksi'));
    }
    setHtml(
      rows,
      html`${result.data.map(
        (a: any) => html`<tr>
          <td data-label="Waktu" class="small text-nowrap">${formatDateTime(a.created_at)}</td>
          <td data-label="Pengguna">${a.user_name ?? html`<span class="text-muted">Sistem / tamu</span>`}</td>
          <td data-label="Aksi"><span class="pill"><i class="bi bi-${ACTION_ICONS[a.action] ?? 'dot'}" aria-hidden="true"></i>${label(a.action)}</span></td>
          <td data-label="Deskripsi">${a.description}${changes(a.properties)}</td>
          <td data-label="IP" class="mono small">${a.ip_address ?? '—'}</td></tr>`,
      )}`,
    );
    if (!result.data.length) setHtml(empty, emptyState('clock-history', 'Tidak ada aktivitas yang cocok.'));
    pager.append(pagination(result.meta, (p) => ((page = p), load())));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Log aktivitas belum dapat dimuat.', (error as Error).message));
    showError(error);
  }
}

let debounce: number | undefined;
filters.addEventListener('input', () => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => ((page = 1), load()), 300);
});
filters.addEventListener('submit', (e) => e.preventDefault());
filters.addEventListener('reset', () => setTimeout(() => ((page = 1), load()), 0));
load();
