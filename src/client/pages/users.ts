import { Modal } from 'bootstrap';
import { ROLE_LABELS, ROLES, type Role } from '../../shared/constants';
import { api } from '../lib/api';
import { $, clearFormErrors, confirmDialog, emptyState, fillForm, formatDateTime, formData, html, loadingRows, options, pagination, raw, setHtml, showError, showFormErrors, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { invalid, type Unit } from '../lib/ui';

const { user: me } = await mountApp('users', ['admin']);
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
const filters = $<HTMLFormElement>('#filters')!;
const form = $<HTMLFormElement>('#user-form')!;
const modalEl = $('#user-modal')!;
const modal = new Modal(modalEl);
const roleSelect = $<HTMLSelectElement>('#u-role')!;
const unitSelect = $<HTMLSelectElement>('#u-unit')!;

const roleItems = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
setHtml($('#f-role'), options(roleItems, '', 'Semua peran'));
setHtml(roleSelect, options(roleItems, 'staf'));

let units: Unit[] = [];
try {
  units = (await api<{ data: Unit[] }>('/units')).data;
} catch (error) {
  showError(error);
}

// Staff accounts must belong to a unit; for other roles the unit is optional.
const syncUnit = () => {
  const staff = roleSelect.value === 'staf';
  $('#unit-required')!.hidden = !staff;
  unitSelect.required = staff;
  $('#unit-help')!.textContent = staff ? 'Wajib untuk staf: menentukan arsip unit mana yang dapat dikelola.' : 'Tidak wajib untuk administrator dan arsiparis.';
};
roleSelect.addEventListener('change', syncUnit);

let page = 1;
let items: any[] = [];
let editing: any = null;

async function load() {
  setHtml(rows, loadingRows(6, 4));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const q = Object.fromEntries(new FormData(filters).entries()) as Record<string, string>;
    const result = await api('/users', { query: { ...q, page } });
    items = result.data;
    setHtml(
      rows,
      html`${items.map(
        (u) => html`<tr>
          <td data-label="Nama"><span class="cell-strong">${u.name}</span><div class="small text-muted">${u.email}</div></td>
          <td data-label="Peran"><span class="pill">${ROLE_LABELS[u.role as Role] ?? u.role}</span></td>
          <td data-label="Unit">${u.unit_name ?? u.unit_code ?? html`<span class="text-muted">—</span>`}</td>
          <td data-label="Status">${Number(u.is_active) ? html`<span class="pill pill-green"><i class="bi bi-check2" aria-hidden="true"></i>Aktif</span>` : html`<span class="pill"><i class="bi bi-slash-circle" aria-hidden="true"></i>Nonaktif</span>`}</td>
          <td data-label="Login terakhir" class="small">${formatDateTime(u.last_login_at)}</td>
          <td class="text-end actions text-nowrap">
            <button class="btn btn-sm btn-light btn-icon" data-edit="${u.id}" aria-label="Ubah ${u.name}" title="Ubah"><i class="bi bi-pencil" aria-hidden="true"></i></button>
            ${u.id === me.id ? raw('') : html`<button class="btn btn-sm btn-light btn-icon" data-delete="${u.id}" aria-label="Hapus ${u.name}" title="Hapus"><i class="bi bi-trash" aria-hidden="true"></i></button>`}
          </td></tr>`,
      )}`,
    );
    if (!items.length) setHtml(empty, emptyState('people', 'Tidak ada akun yang cocok.'));
    pager.append(pagination(result.meta, (p) => ((page = p), load())));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Daftar akun belum dapat dimuat.', (error as Error).message));
    showError(error);
  }
}

function open(user: any | null) {
  editing = user;
  $('#user-title')!.textContent = user ? `Ubah akun: ${user.name}` : 'Tambah akun';
  clearFormErrors(form);
  form.reset();
  setHtml(unitSelect, options(units.map((u) => ({ value: u.id, label: `${u.code} — ${u.name}` })), user?.unit_id, 'Tanpa unit'));
  if (user) fillForm(form, user);
  else roleSelect.value = 'staf';
  syncUnit();
  $('#pw-required')!.hidden = Boolean(user);
  $('#pw-help')!.textContent = user ? 'Kosongkan jika tidak ingin mengganti kata sandi. Minimal 8 karakter, huruf dan angka.' : 'Minimal 8 karakter, mengandung huruf dan angka.';
  // Admins cannot demote or deactivate themselves (also enforced by the server).
  const self = user?.id === me.id;
  roleSelect.disabled = self;
  $<HTMLInputElement>('#u-active')!.disabled = self;
  modal.show();
  modalEl.addEventListener('shown.bs.modal', () => $<HTMLInputElement>('#u-name')!.focus(), { once: true });
}

$('#add')!.addEventListener('click', () => open(null));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(form);
  await withLoading($<HTMLButtonElement>('#user-submit'), async () => {
    try {
      const body = formData(form);
      if (editing?.id === me.id) Object.assign(body, { role: 'admin', is_active: true });
      if (body.role === 'staf' && !body.unit_id) throw invalid('unit_id', 'Pilih unit kerja untuk akun staf.');
      body.unit_id = body.unit_id ? Number(body.unit_id) : null;
      const res = await api(editing ? `/users/${editing.id}` : '/users', { method: editing ? 'PUT' : 'POST', body });
      toast(res?.message ?? 'Akun disimpan.');
      modal.hide();
      await load();
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});

rows.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  const edit = target.closest<HTMLElement>('[data-edit]');
  if (edit) return open(items.find((u) => String(u.id) === edit.dataset.edit));
  const del = target.closest<HTMLButtonElement>('[data-delete]');
  if (!del) return;
  const u = items.find((x) => String(x.id) === del.dataset.delete);
  if (!u || !(await confirmDialog({ title: 'Hapus akun?', message: `Akun ${u.email} akan dihapus. Arsip dan riwayat yang pernah dibuat tetap tersimpan.` }))) return;
  await withLoading(del, async () => {
    try {
      toast((await api(`/users/${u.id}`, { method: 'DELETE' }))?.message ?? 'Akun dihapus.');
      await load();
    } catch (error) {
      showError(error);
    }
  });
});

let debounce: number | undefined;
filters.addEventListener('input', () => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => ((page = 1), load()), 300);
});
filters.addEventListener('submit', (e) => e.preventDefault());

load();
