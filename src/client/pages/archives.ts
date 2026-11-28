import { ACCESS_LABELS, ARCHIVE_STATUS_LABELS, type AccessLevel } from '../../shared/constants';
import { api, buildQuery } from '../lib/api';
import { $, emptyState, html, loadingRows, options, pagination, setHtml, showError } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { accessPill, codeLabel, fileTypePill, number, statusPill, type Archive, type Classification, type Paged, type Unit } from '../lib/ui';

const { user } = await mountApp('archives');
const form = $<HTMLFormElement>('#filters')!;
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
const count = $('#result-count')!;
if (user.role === 'staf') $('#list-sub')!.textContent = `Arsip unit ${user.unit_name ?? 'Anda'} dan arsip biasa dari unit lain.`;

const FIELDS = ['q', 'classification_id', 'unit_id', 'year', 'access_level', 'status'] as const;
const params = new URLSearchParams(location.search);
let page = Math.max(1, Number(params.get('page')) || 1);

// Staff never see "rahasia" archives, so the option is hidden for them.
const accessLevels = (Object.keys(ACCESS_LABELS) as AccessLevel[]).filter((a) => user.role !== 'staf' || a !== 'rahasia');
setHtml($('#f-access'), options(accessLevels.map((a) => ({ value: a, label: ACCESS_LABELS[a] })), params.get('access_level'), 'Semua'));
setHtml($('#f-status'), options(Object.entries(ARCHIVE_STATUS_LABELS).map(([value, label]) => ({ value, label })), params.get('status'), 'Semua'));
setHtml($('#f-classification'), options([], null, 'Memuat…'));
setHtml($('#f-unit'), options([], null, 'Memuat…'));
for (const f of FIELDS) {
  const el = form.elements.namedItem(f) as HTMLInputElement | HTMLSelectElement | null;
  if (el && el.tagName === 'INPUT') el.value = params.get(f) ?? '';
}

async function loadLookups() {
  try {
    const [cls, units] = await Promise.all([api<{ data: Classification[] }>('/classifications'), api<{ data: Unit[] }>('/units')]);
    setHtml($('#f-classification'), options(cls.data.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })), params.get('classification_id'), 'Semua'));
    setHtml($('#f-unit'), options(units.data.map((u) => ({ value: u.id, label: u.name })), params.get('unit_id'), 'Semua'));
  } catch (error) {
    setHtml($('#f-classification'), options([], null, 'Semua'));
    setHtml($('#f-unit'), options([], null, 'Semua'));
    showError(error);
  }
}

function currentFilters(): Record<string, string> {
  const data: Record<string, string> = {};
  for (const f of FIELDS) {
    const el = form.elements.namedItem(f) as HTMLInputElement | HTMLSelectElement | null;
    const value = el?.value.trim() ?? '';
    if (value) data[f] = value;
  }
  return data;
}

/** Keeps the address bar in sync so a filtered list can be bookmarked or shared. */
function syncUrl(filters: Record<string, string>) {
  const query = buildQuery({ ...filters, page: page > 1 ? page : undefined });
  history.replaceState(null, '', `${location.pathname}${query}`);
  const global = $<HTMLInputElement>('#global-q');
  if (global && document.activeElement !== global) global.value = filters.q ?? '';
}

let requestNo = 0;
async function load() {
  const filters = currentFilters();
  syncUrl(filters);
  const mine = ++requestNo;
  setHtml(rows, loadingRows(8, 6));
  setHtml(empty, html``);
  count.textContent = 'Memuat…';
  pager.replaceChildren();
  try {
    const r = await api<Paged<Archive>>('/archives', { query: { ...filters, page } });
    if (mine !== requestNo) return;
    setHtml(
      rows,
      html`${r.data.map(
        (a) => html`<tr>
          <td data-label="Kode">${codeLabel(a.code, `/app/archive.html?id=${a.id}`)}</td>
          <td data-label="Judul"><a class="cell-strong" href="/app/archive.html?id=${a.id}">${a.title}</a>${a.open_loan ? html`<div class="small text-muted"><i class="bi bi-journal-arrow-up me-1" aria-hidden="true"></i>${a.open_loan.status === 'dipinjam' ? 'Sedang dipinjam' : 'Ada pengajuan pinjam'}</div>` : ''}</td>
          <td data-label="Klasifikasi"><span class="mono">${a.classification_code}</span><div class="small text-muted">${a.classification_name}</div></td>
          <td data-label="Unit">${a.unit_name}</td>
          <td data-label="Tahun">${a.year}</td>
          <td data-label="Akses">${accessPill(a.access_level)}</td>
          <td data-label="Status">${statusPill(a.status)}</td>
          <td data-label="Berkas">${fileTypePill(a.current_version?.mime_type)}</td></tr>`,
      )}`,
    );
    count.textContent = `${number(r.meta.total)} arsip`;
    const filtered = Object.keys(filters).length > 0;
    if (!r.data.length) {
      setHtml(
        empty,
        filtered
          ? emptyState('search', 'Tidak ada arsip yang cocok dengan filter.', 'Coba kata kunci lain atau tekan "Reset".')
          : emptyState('archive', 'Belum ada arsip.', 'Tekan "Arsip Baru" untuk mencatat arsip pertama.'),
      );
    }
    pager.append(pagination(r.meta, (p) => ((page = p), load(), $('#main')?.scrollIntoView({ behavior: 'smooth' }))));
  } catch (error) {
    if (mine !== requestNo) return;
    setHtml(rows, html``);
    count.textContent = '';
    setHtml(empty, emptyState('exclamation-triangle', 'Daftar arsip belum dapat dimuat.', (error as Error).message));
    showError(error);
  }
}

let debounce: number | undefined;
form.addEventListener('input', (e) => {
  window.clearTimeout(debounce);
  const delay = (e.target as HTMLElement).tagName === 'SELECT' ? 0 : 350;
  debounce = window.setTimeout(() => ((page = 1), load()), delay);
});
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', () => setTimeout(() => ((page = 1), load()), 0));

// The top-bar search stays on this page: update the keyword filter instead of reloading.
$<HTMLFormElement>('.topbar-search')?.addEventListener('submit', (e) => {
  e.preventDefault();
  $<HTMLInputElement>('#f-q')!.value = $<HTMLInputElement>('#global-q')!.value;
  page = 1;
  load();
});

await loadLookups();
load();
