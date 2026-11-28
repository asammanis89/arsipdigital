import { ACCESS_LABELS, ALLOWED_MIME, type AccessLevel } from '../../shared/constants';
import { api, ApiError } from '../lib/api';
import { $, clearFormErrors, emptyState, fillForm, html, options, setHtml, showError, showFormErrors, withLoading } from '../lib/dom';
import { flashNext, mountApp, pageId } from '../lib/layout';
import { checkFile, codeLabel, errorBox, invalid, unwrap, type Archive, type Classification, type Unit } from '../lib/ui';

const { user } = await mountApp('archives');
const id = pageId();
const editing = id !== null;
const form = $<HTMLFormElement>('#archive-form')!;
const state = $('#form-state')!;
const staff = user.role === 'staf';
const fileInput = $<HTMLInputElement>('#file')!;
const accessSelect = $<HTMLSelectElement>('#access_level')!;
const classSelect = $<HTMLSelectElement>('#classification_id')!;
const unitSelect = $<HTMLSelectElement>('#unit_id')!;
fileInput.accept = ALLOWED_MIME.join(',');

let classifications: Classification[] = [];
let archive: Archive | null = null;

// Staff may not mark an archive "rahasia"; the server rejects it too.
const accessLevels = (Object.keys(ACCESS_LABELS) as AccessLevel[]).filter((a) => !staff || a !== 'rahasia');
setHtml(accessSelect, options(accessLevels.map((a) => ({ value: a, label: ACCESS_LABELS[a] })), 'biasa'));
if (staff) $('#access-help')!.textContent = 'Biasa: dapat dilihat semua unit. Terbatas: berkas hanya untuk unit Anda. Arsip rahasia hanya dapat dicatat arsiparis.';

async function init() {
  setHtml(state, html`<div class="card"><div class="state-box"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Memuat formulir…</span></div></div></div>`);
  form.hidden = true;
  try {
    const [cls, units, existing] = await Promise.all([
      api<{ data: Classification[] }>('/classifications'),
      api<{ data: Unit[] }>('/units'),
      editing ? api(`/archives/${id}`).then((r) => unwrap<Archive>(r)) : Promise.resolve(null),
    ]);
    classifications = cls.data;
    archive = existing;
    if (archive && !archive.can_edit) {
      setHtml(state, html`<div class="card">${emptyState('lock', 'Anda tidak dapat mengubah arsip ini.', 'Hanya unit pemilik, arsiparis, dan administrator yang dapat mengubah data arsip.')}
        <div class="text-center pb-4"><a class="btn btn-light" href="/app/archive.html?id=${id}">Kembali ke detail arsip</a></div></div>`);
      return;
    }
    setHtml(classSelect, options(classifications.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })), archive?.classification_id, 'Pilih klasifikasi'));
    const unitItems = units.data.map((u) => ({ value: u.id, label: `${u.code} — ${u.name}` }));
    setHtml(unitSelect, options(unitItems, archive?.unit_id ?? (staff ? user.unit_id : undefined), 'Pilih unit'));

    if (editing && archive) {
      document.title = `Ubah ${archive.code} · ArsipDigital`;
      $('#form-title')!.textContent = 'Ubah Data Arsip';
      $('#crumb')!.textContent = archive.code;
      setHtml($('#form-lead'), html`${codeLabel(archive.code)} <span class="ms-1">Kode arsip tidak berubah walaupun klasifikasi diganti. Untuk mengganti berkas, unggah versi baru dari halaman detail.</span>`);
      fillForm(form, archive as unknown as Record<string, unknown>);
      if (staff && archive.access_level === 'rahasia') accessSelect.disabled = true;
      $('#file-fields')!.remove();
      unitSelect.disabled = true;
      $('#unit-help')!.textContent = 'Unit pemilik tidak dapat diubah setelah arsip dicatat.';
      $<HTMLAnchorElement>('#cancel')!.href = `/app/archive.html?id=${id}`;
      $('#save')!.lastChild!.textContent = 'Simpan perubahan';
    } else {
      $<HTMLInputElement>('#document_date')!.value = new Date().toISOString().slice(0, 10);
      if (staff) {
        unitSelect.disabled = true;
        $('#unit-help')!.textContent = 'Arsip yang Anda catat otomatis menjadi milik unit Anda.';
      }
    }
    state.replaceChildren();
    form.hidden = false;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
      setHtml(state, html`<div class="card">${emptyState('archive', 'Arsip tidak ditemukan atau tidak dapat Anda lihat.')}</div>`);
      return;
    }
    setHtml(state, errorBox('Formulir belum dapat dimuat.', error));
    showError(error);
    $('#retry')?.addEventListener('click', init);
  }
}

// New archive: follow the classification's default access level (the user can still change it).
classSelect.addEventListener('change', () => {
  if (editing) return;
  const c = classifications.find((x) => String(x.id) === classSelect.value);
  if (c && accessLevels.includes(c.default_access)) accessSelect.value = c.default_access;
});

fileInput.addEventListener('change', () => {
  clearFormErrors(form);
  const problem = fileInput.files?.[0] ? checkFile(fileInput.files[0]) : null;
  if (problem) showFormErrors(form, invalid('file', problem));
});

function value(name: string) {
  return ((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '').trim();
}

function validate() {
  if (value('title').length < 5) throw invalid('title', 'Judul minimal 5 karakter.');
  if (value('description').length < 10) throw invalid('description', 'Deskripsi minimal 10 karakter.');
  if (!value('classification_id')) throw invalid('classification_id', 'Pilih klasifikasi.');
  if (!editing && !staff && !value('unit_id')) throw invalid('unit_id', 'Pilih unit pemilik.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value('document_date'))) throw invalid('document_date', 'Isi tanggal dokumen.');
  if (!editing) {
    const problem = checkFile(fileInput.files?.[0]);
    if (problem) throw invalid('file', problem);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(form);
  await withLoading($<HTMLButtonElement>('#save'), async () => {
    try {
      validate();
      const fields = {
        title: value('title'),
        description: value('description'),
        classification_id: value('classification_id'),
        document_date: value('document_date'),
        location: value('location'),
        access_level: accessSelect.disabled ? (archive?.access_level ?? 'biasa') : accessSelect.value,
      };
      if (editing) {
        const res = await api(`/archives/${id}`, { method: 'PUT', body: { ...fields, location: fields.location || null } });
        flashNext(res?.message ?? 'Perubahan data arsip disimpan.');
        location.href = `/app/archive.html?id=${id}`;
        return;
      }
      const body = new FormData();
      for (const [k, v] of Object.entries(fields)) body.append(k, v);
      body.append('unit_id', staff ? String(user.unit_id ?? '') : value('unit_id'));
      body.append('file', fileInput.files![0]!);
      body.append('note', value('note') || 'Versi pertama');
      const res = await api('/archives', { method: 'POST', body });
      const saved = unwrap<Partial<Archive>>(res) ?? {};
      const newId = saved.id ?? res?.id;
      const code = saved.code ?? res?.code;
      flashNext(code ? `Arsip tersimpan dengan kode ${code}.` : (res?.message ?? 'Arsip tersimpan.'));
      location.href = newId ? `/app/archive.html?id=${newId}` : '/app/archives.html';
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});

init();
