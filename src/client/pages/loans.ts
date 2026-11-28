import { Modal } from 'bootstrap';
import { LOAN_STATUS_LABELS, MAX_LOAN_DAYS } from '../../shared/constants';
import { api, buildQuery } from '../lib/api';
import { $, clearFormErrors, confirmDialog, emptyState, formatDate, formatDateTime, html, loadingRows, options, pagination, raw, setHtml, showError, showFormErrors, toast, withLoading } from '../lib/dom';
import { MANAGERS, mountApp } from '../lib/layout';
import { codeLabel, invalid, loanPill, overduePill, type Loan, type Paged } from '../lib/ui';

const { user } = await mountApp('loans');
const manager = MANAGERS.includes(user.role);
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
const filters = $<HTMLFormElement>('#filters')!;
const statusSelect = $<HTMLSelectElement>('#f-status')!;
const tabs = $('#scope-tabs')!;

const params = new URLSearchParams(location.search);
type Scope = 'mine' | 'all';
let scope: Scope = manager && params.get('scope') !== 'mine' ? 'all' : 'mine';
let page = Math.max(1, Number(params.get('page')) || 1);
let items: Loan[] = [];
setHtml(statusSelect, options(Object.entries(LOAN_STATUS_LABELS).map(([value, label]) => ({ value, label })), params.get('status'), 'Semua status'));
if (manager) $('#loans-sub')!.textContent = 'Setujui, tolak, dan catat pengembalian arsip. Pengajuan baru dibuat dari halaman detail arsip.';

function renderTabs() {
  const list: [Scope, string, string][] = [['mine', 'Pinjaman saya', 'person']];
  if (manager) list.push(['all', 'Semua peminjaman', 'collection']);
  setHtml(
    tabs,
    html`${list.map(
      ([key, label, icon]) => html`<li class="nav-item"><button type="button" class="nav-link ${scope === key ? 'active' : ''}" data-scope="${key}" aria-pressed="${scope === key}"><i class="bi bi-${icon} me-1" aria-hidden="true"></i>${label}</button></li>`,
    )}`,
  );
}

tabs.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-scope]');
  if (!b || b.dataset.scope === scope) return;
  scope = b.dataset.scope as Scope;
  page = 1;
  renderTabs();
  load();
});

function actions(l: Loan) {
  if (!manager) return raw('');
  if (l.status === 'diajukan')
    return html`<button class="btn btn-sm btn-primary" data-approve="${l.id}"><i class="bi bi-check2 me-1" aria-hidden="true"></i>Setujui</button>
      <button class="btn btn-sm btn-light" data-reject="${l.id}"><i class="bi bi-x-lg me-1" aria-hidden="true"></i>Tolak</button>`;
  if (l.status === 'dipinjam') return html`<button class="btn btn-sm btn-light" data-return="${l.id}"><i class="bi bi-box-arrow-in-down-left me-1" aria-hidden="true"></i>Kembalikan</button>`;
  return raw('');
}

function statusCell(l: Loan) {
  return html`<div class="d-flex flex-wrap gap-1">${loanPill(l.status)}${l.overdue ? overduePill() : raw('')}</div>
    ${l.decision_note ? html`<div class="small text-muted mt-1">Catatan: ${l.decision_note}</div>` : raw('')}
    ${l.decided_by_name ? html`<div class="small text-muted">oleh ${l.decided_by_name}${l.decided_at ? `, ${formatDateTime(l.decided_at)}` : ''}</div>` : raw('')}
    ${l.returned_at ? html`<div class="small text-muted">Dikembalikan ${formatDateTime(l.returned_at)}</div>` : raw('')}`;
}

let requestNo = 0;
async function load() {
  const status = statusSelect.value;
  history.replaceState(null, '', `${location.pathname}${buildQuery({ scope, status, page: page > 1 ? page : undefined })}`);
  const mine = ++requestNo;
  setHtml(rows, loadingRows(7, 5));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const r = await api<Paged<Loan>>('/loans', { query: { scope, status, page } });
    if (mine !== requestNo) return;
    items = r.data;
    setHtml(
      rows,
      html`${items.map(
        (l) => html`<tr>
          <td data-label="Arsip">${codeLabel(l.archive_code, `/app/archive.html?id=${l.archive_id}`)}<div class="small mt-1">${l.archive_title}</div></td>
          <td data-label="Peminjam"><span class="cell-strong">${l.borrower_name}</span><div class="small text-muted">${l.unit_name ?? ''}</div></td>
          <td data-label="Keperluan" class="small" style="max-width:18rem">${l.purpose}</td>
          <td data-label="Status">${statusCell(l)}</td>
          <td data-label="Diajukan" class="small text-nowrap">${formatDateTime(l.requested_at)}</td>
          <td data-label="Jatuh tempo" class="small text-nowrap ${l.overdue ? 'fw-bold' : ''}">${l.due_date ? formatDate(l.due_date) : '—'}</td>
          <td class="text-end actions text-nowrap">${actions(l)}</td></tr>`,
      )}`,
    );
    if (!items.length) {
      setHtml(
        empty,
        status
          ? emptyState('funnel', `Tidak ada peminjaman berstatus "${LOAN_STATUS_LABELS[status as keyof typeof LOAN_STATUS_LABELS] ?? status}".`)
          : scope === 'mine'
            ? emptyState('journal', 'Anda belum pernah mengajukan peminjaman.', 'Buka detail arsip lalu tekan "Ajukan peminjaman".')
            : emptyState('journal', 'Belum ada peminjaman.'),
      );
    }
    pager.append(pagination(r.meta, (p) => ((page = p), load())));
  } catch (error) {
    if (mine !== requestNo) return;
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Daftar peminjaman belum dapat dimuat.', (error as Error).message));
    showError(error);
  }
}

// ---------- Approve / reject modal ----------
const modalEl = $('#action-modal')!;
const modal = new Modal(modalEl);
const actionForm = $<HTMLFormElement>('#action-form')!;
let onSubmit: (() => Promise<void>) | null = null;

function openModal(title: string, fields: ReturnType<typeof html>, submitText: string, submit: () => Promise<void>) {
  $('#action-title')!.textContent = title;
  setHtml($('#action-fields'), fields);
  $('#action-submit')!.textContent = submitText;
  clearFormErrors(actionForm);
  onSubmit = submit;
  modal.show();
  modalEl.addEventListener('shown.bs.modal', () => actionForm.querySelector<HTMLElement>('input,textarea')?.focus(), { once: true });
}

actionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!onSubmit) return;
  await withLoading($<HTMLButtonElement>('#action-submit'), async () => {
    try {
      await onSubmit!();
      modal.hide();
      await load();
    } catch (error) {
      showFormErrors(actionForm, error);
    }
  });
});

const summary = (l: Loan) => html`<div class="mb-3 small">${codeLabel(l.archive_code)}<div class="mt-1">${l.archive_title}</div><div class="text-muted">Peminjam: ${l.borrower_name}${l.unit_name ? ` · ${l.unit_name}` : ''}</div><div class="text-muted">Keperluan: ${l.purpose}</div></div>`;

function approve(l: Loan) {
  openModal(
    'Setujui peminjaman',
    html`${summary(l)}<label class="form-label" for="a-days">Lama pinjam (hari) *</label><input type="number" class="form-control" id="a-days" name="days" required min="1" max="${MAX_LOAN_DAYS}" value="${l.days ?? 7}" aria-describedby="a-days-help" />
      <div class="form-text" id="a-days-help">Diisi sesuai permintaan peminjam; boleh diubah (1–${MAX_LOAN_DAYS} hari). Jatuh tempo dihitung dari hari ini.</div>`,
    'Setujui',
    async () => {
      const days = Number((actionForm.elements.namedItem('days') as HTMLInputElement).value);
      if (!Number.isInteger(days) || days < 1 || days > MAX_LOAN_DAYS) throw invalid('days', `Lama pinjam 1–${MAX_LOAN_DAYS} hari.`);
      toast((await api(`/loans/${l.id}/approve`, { method: 'POST', body: { days } }))?.message ?? 'Peminjaman disetujui.');
    },
  );
}

function reject(l: Loan) {
  openModal(
    'Tolak peminjaman',
    html`${summary(l)}<label class="form-label" for="r-note">Alasan penolakan *</label><textarea class="form-control" id="r-note" name="note" rows="3" required minlength="5" maxlength="500" aria-describedby="r-note-help"></textarea>
      <div class="form-text" id="r-note-help">Minimal 5 karakter. Alasan ini dapat dibaca peminjam.</div>`,
    'Tolak pengajuan',
    async () => {
      const note = (actionForm.elements.namedItem('note') as HTMLTextAreaElement).value.trim();
      if (note.length < 5) throw invalid('note', 'Alasan minimal 5 karakter.');
      toast((await api(`/loans/${l.id}/reject`, { method: 'POST', body: { note } }))?.message ?? 'Pengajuan ditolak.');
    },
  );
}

async function giveBack(l: Loan, button: HTMLButtonElement) {
  const ok = await confirmDialog({
    title: 'Catat pengembalian?',
    message: `Arsip ${l.archive_code} dicatat sudah dikembalikan oleh ${l.borrower_name}.`,
    confirmText: 'Catat kembali',
    danger: false,
  });
  if (!ok) return;
  await withLoading(button, async () => {
    try {
      toast((await api(`/loans/${l.id}/return`, { method: 'POST' }))?.message ?? 'Pengembalian dicatat.');
      await load();
    } catch (error) {
      showError(error);
    }
  });
}

rows.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const find = (attr: string) => {
    const b = t.closest<HTMLButtonElement>(`[data-${attr}]`);
    return b ? { b, l: items.find((x) => String(x.id) === b.dataset[attr]) } : null;
  };
  const a = find('approve');
  if (a?.l) return approve(a.l);
  const r = find('reject');
  if (r?.l) return reject(r.l);
  const g = find('return');
  if (g?.l) return void giveBack(g.l, g.b);
});

filters.addEventListener('input', () => ((page = 1), load()));
filters.addEventListener('submit', (e) => e.preventDefault());

renderTabs();
load();
