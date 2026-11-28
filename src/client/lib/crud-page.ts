import { Modal } from 'bootstrap';
import { api } from './api';
import { $, clearFormErrors, confirmDialog, emptyState, fillForm, formData, html, loadingRows, raw, setHtml, showError, showFormErrors, toast, withLoading } from './dom';

type Template = ReturnType<typeof html>;

/**
 * Small reusable list + modal-form page used by the master-data screens (units, positions).
 * The page HTML provides #rows, #empty, #add, #crud-modal, #crud-form, #crud-fields, #crud-title, #crud-submit.
 */
export function crudPage<T extends { id: number }>(config: {
  endpoint: string;
  noun: string;
  canWrite: boolean;
  columns: number;
  row: (item: T, actions: Template) => Template;
  fields: () => Template;
  deleteName: (item: T) => string;
}) {
  const rows = $('#rows')!;
  const empty = $('#empty')!;
  const modalEl = $('#crud-modal')!;
  const modal = new Modal(modalEl);
  const form = $<HTMLFormElement>('#crud-form')!;
  let items: T[] = [];
  let editing: T | null = null;

  const actions = (item: T) =>
    config.canWrite
      ? html`<button class="btn btn-sm btn-light btn-icon" data-edit="${item.id}" aria-label="Ubah ${config.deleteName(item)}" title="Ubah"><i class="bi bi-pencil" aria-hidden="true"></i></button>
          <button class="btn btn-sm btn-light btn-icon" data-delete="${item.id}" aria-label="Hapus ${config.deleteName(item)}" title="Hapus"><i class="bi bi-trash" aria-hidden="true"></i></button>`
      : raw('');

  async function load() {
    setHtml(rows, loadingRows(config.columns, 4));
    setHtml(empty, html``);
    try {
      items = (await api(config.endpoint)).data;
      setHtml(rows, html`${items.map((item) => config.row(item, actions(item)))}`);
      if (!items.length) setHtml(empty, emptyState('inbox', `Belum ada ${config.noun}.`, config.canWrite ? `Tekan "Tambah" untuk membuat ${config.noun} pertama.` : ''));
    } catch (error) {
      setHtml(rows, html``);
      setHtml(empty, emptyState('exclamation-triangle', 'Gagal memuat data.', (error as Error).message));
      showError(error);
    }
  }

  function open(item: T | null) {
    editing = item;
    $('#crud-title')!.textContent = `${item ? 'Ubah' : 'Tambah'} ${config.noun}`;
    setHtml($('#crud-fields'), config.fields());
    clearFormErrors(form);
    if (item) fillForm(form, item as Record<string, unknown>);
    modal.show();
    modalEl.addEventListener('shown.bs.modal', () => form.querySelector<HTMLElement>('input,select,textarea')?.focus(), { once: true });
  }

  if (!config.canWrite) $('#add')?.remove();
  $('#add')?.addEventListener('click', () => open(null));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await withLoading($<HTMLButtonElement>('#crud-submit'), async () => {
      try {
        const res = await api(editing ? `${config.endpoint}/${editing.id}` : config.endpoint, { method: editing ? 'PUT' : 'POST', body: formData(form) });
        toast(res?.message ?? `Data ${config.noun} disimpan.`);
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
    if (edit) return open(items.find((i) => String(i.id) === edit.dataset.edit) ?? null);
    const del = target.closest<HTMLButtonElement>('[data-delete]');
    if (!del) return;
    const item = items.find((i) => String(i.id) === del.dataset.delete);
    if (!item || !(await confirmDialog({ title: `Hapus ${config.noun}?`, message: `${config.deleteName(item)} akan dihapus permanen.` }))) return;
    await withLoading(del, async () => {
      try {
        toast((await api(`${config.endpoint}/${item.id}`, { method: 'DELETE' }))?.message ?? `Data ${config.noun} dihapus.`);
        await load();
      } catch (error) {
        showError(error);
      }
    });
  });

  return { load };
}
