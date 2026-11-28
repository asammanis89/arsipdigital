import { Modal } from 'bootstrap';
import { ALLOWED_MIME, ARCHIVE_STATUS_LABELS, MAX_LOAN_DAYS, type ArchiveStatus } from '../../shared/constants';
import { api, ApiError } from '../lib/api';
import { $, clearFormErrors, confirmDialog, emptyState, formatBytes, formatDate, formatDateTime, html, options, raw, setHtml, showError, showFormErrors, toast, withLoading } from '../lib/dom';
import { flashNext, MANAGERS, mountApp, pageId } from '../lib/layout';
import { accessPill, checkFile, codeLabel, downloadFile, errorBox, fileType, invalid, loanPill, statusPill, unwrap, type Archive, type ArchiveEvent, type Version } from '../lib/ui';

const { user } = await mountApp('archives');
const detail = $('#detail')!;
const id = pageId();
const manager = MANAGERS.includes(user.role);

const modalEl = $('#action-modal')!;
const modal = new Modal(modalEl);
const actionForm = $<HTMLFormElement>('#action-form')!;
let onSubmit: ((form: HTMLFormElement) => Promise<void>) | null = null;

type Detail = Archive & { versions: Version[]; events: ArchiveEvent[] };
let archive: Detail | null = null;

const EVENT_ICONS: Record<string, string> = { dibuat: 'plus-circle', diubah: 'pencil', versi_baru: 'file-earmark-arrow-up', status: 'arrow-repeat', diunduh: 'download', dipinjam: 'journal-arrow-up', dikembalikan: 'journal-check' };

/** Opens the shared modal with the given title/fields; `submit` runs on save and closes the modal on success. */
function openModal(title: string, fields: ReturnType<typeof html>, submitText: string, submit: (form: HTMLFormElement) => Promise<void>) {
  $('#action-title')!.textContent = title;
  setHtml($('#action-fields'), fields);
  $('#action-submit')!.textContent = submitText;
  clearFormErrors(actionForm);
  onSubmit = submit;
  modal.show();
  modalEl.addEventListener('shown.bs.modal', () => actionForm.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')?.focus(), { once: true });
}

actionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!onSubmit) return;
  await withLoading($<HTMLButtonElement>('#action-submit'), async () => {
    try {
      await onSubmit!(actionForm);
      modal.hide();
    } catch (error) {
      showFormErrors(actionForm, error);
    }
  });
});

const versionUrl = (vid: number) => `/api/archives/${id}/versions/${vid}/file`;

function render(a: Detail) {
  document.title = `${a.code} · ArsipDigital`;
  $('#crumb')!.textContent = a.code;
  const current = a.current_version;
  const type = fileType(current?.mime_type);
  const canRequest = !a.open_loan;
  const loanLine = a.open_loan
    ? html`<div class="d-flex flex-wrap justify-content-between gap-2 align-items-start">
        <div><div class="fw-semibold">${a.open_loan.status === 'dipinjam' ? 'Sedang dipinjam' : 'Ada pengajuan peminjaman'}</div>
          <div class="small text-muted">${a.open_loan.borrower_name}${a.open_loan.due_date ? ` · jatuh tempo ${formatDate(a.open_loan.due_date)}` : ''}</div></div>
        ${loanPill(a.open_loan.status)}</div>
        <a class="small d-inline-block mt-2" href="/app/loans.html?scope=${manager ? 'all' : 'mine'}">Lihat di halaman peminjaman</a>`
    : html`<div class="fw-semibold">Tidak sedang dipinjam</div><p class="small text-muted mb-2">Ajukan peminjaman bila Anda memerlukan arsip fisik atau berkas digitalnya.</p>
        <button type="button" class="btn btn-light btn-sm" data-act="loan"><i class="bi bi-journal-arrow-up me-1" aria-hidden="true"></i>Ajukan peminjaman</button>`;

  setHtml(
    detail,
    html`<div class="page-header"><div>
        <div class="mb-2">${codeLabel(a.code)} <span class="ms-1">${statusPill(a.status)}</span> <span>${accessPill(a.access_level)}</span></div>
        <h1>${a.title}</h1><p class="lead-sm">${a.classification_name} · ${a.unit_name}</p></div>
        <div class="d-flex flex-wrap gap-2">
          ${a.can_edit ? html`<a class="btn btn-light" href="/app/archive-form.html?id=${a.id}"><i class="bi bi-pencil me-1" aria-hidden="true"></i>Ubah data</a>` : raw('')}
          ${manager ? html`<button class="btn btn-light" data-act="status"><i class="bi bi-arrow-repeat me-1" aria-hidden="true"></i>Ubah status</button>` : raw('')}
          ${user.role === 'admin' ? html`<button class="btn btn-outline-ink" data-act="delete"><i class="bi bi-trash me-1" aria-hidden="true"></i>Hapus</button>` : raw('')}
        </div></div>
      <div class="row g-3">
        <div class="col-lg-8 d-grid gap-3 align-content-start">
          <div class="card"><div class="card-header"><i class="bi bi-card-list" aria-hidden="true"></i>Data arsip</div><div class="card-body"><dl class="dl-grid">
            <div><dt>Kode arsip</dt><dd class="mono">${a.code}</dd></div>
            <div><dt>Klasifikasi</dt><dd><span class="mono">${a.classification_code}</span> ${a.classification_name}</dd></div>
            <div><dt>Unit pemilik</dt><dd>${a.unit_name}</dd></div>
            <div><dt>Tanggal dokumen</dt><dd>${formatDate(a.document_date)}</dd></div>
            <div><dt>Lokasi fisik</dt><dd>${a.location ?? html`<span class="text-muted fw-normal">Hanya versi digital</span>`}</dd></div>
            <div><dt>Status</dt><dd>${ARCHIVE_STATUS_LABELS[a.status]}</dd></div>
            <div><dt>Dicatat</dt><dd>${formatDateTime(a.created_at)}</dd></div>
            <div><dt>Diperbarui</dt><dd>${formatDateTime(a.updated_at)}</dd></div>
            <div class="wide"><dt>Deskripsi</dt><dd>${a.description}</dd></div>
          </dl></div></div>

          <div class="card"><div class="card-header justify-content-between"><span><i class="bi bi-files me-2" aria-hidden="true"></i>Riwayat versi (${a.versions.length})</span>
            ${a.can_edit ? html`<button class="btn btn-primary btn-sm" data-act="upload"><i class="bi bi-upload me-1" aria-hidden="true"></i>Unggah versi baru</button>` : raw('')}</div>
            ${a.versions.length
              ? html`<ul class="list-group list-group-flush version-list">${a.versions.map(
                  (v) => html`<li class="list-group-item">
                    <div class="min-w-0"><span class="version-no">v${v.version_no}</span> <span class="fw-semibold text-break">${v.original_name}</span>
                      ${current && v.id === current.id ? html` <span class="pill pill-green ms-1"><i class="bi bi-check2" aria-hidden="true"></i>Terbaru</span>` : raw('')}
                      <div class="small text-muted">${fileType(v.mime_type)?.label ?? v.mime_type} · ${formatBytes(v.size_bytes)} · ${v.uploaded_by_name} · ${formatDateTime(v.created_at)}</div>
                      ${v.note ? html`<div class="small mt-1">${v.note}</div>` : raw('')}</div>
                    ${a.can_download ? html`<button class="btn btn-light btn-sm" data-download="${v.id}" aria-label="Unduh versi ${v.version_no}: ${v.original_name}"><i class="bi bi-download me-1" aria-hidden="true"></i>Unduh</button>` : raw('')}
                  </li>`,
                )}</ul>`
              : html`<div class="card-body">${emptyState('files', 'Belum ada versi berkas.')}</div>`}
          </div>

          <div class="card"><div class="card-header"><i class="bi bi-clock-history" aria-hidden="true"></i>Riwayat arsip</div><div class="card-body">
            ${a.events.length
              ? html`<ol class="timeline">${a.events.map(
                  (e) => html`<li><div class="d-flex gap-2"><i class="bi bi-${EVENT_ICONS[e.type] ?? 'dot'} text-muted" aria-hidden="true"></i><div>
                    <div>${e.description}</div><div class="when">${e.user_name ?? 'Sistem'} · ${formatDateTime(e.created_at)}</div></div></div></li>`,
                )}</ol>`
              : emptyState('clock-history', 'Belum ada riwayat.')}
          </div></div>
        </div>

        <div class="col-lg-4 d-grid gap-3 align-content-start">
          <div class="card"><div class="card-header"><i class="bi bi-file-earmark" aria-hidden="true"></i>Berkas saat ini</div><div class="card-body">
            ${current
              ? html`<div class="file-box mb-3"><span class="file-ico"><i class="bi bi-${type?.icon ?? 'file-earmark'}" aria-hidden="true"></i></span>
                  <div class="min-w-0"><div class="name">${current.original_name}</div><div class="small text-muted">${type?.label ?? current.mime_type} · ${formatBytes(current.size_bytes)} · versi ${current.version_no}</div></div></div>`
              : html`<p class="text-muted">Belum ada berkas.</p>`}
            ${current && a.can_download
              ? html`<button class="btn btn-primary w-100" data-download="${current.id}"><i class="bi bi-download me-1" aria-hidden="true"></i>Unduh berkas</button>`
              : current
                ? html`<div class="alert alert-info alert-note small mb-2"><i class="bi bi-lock me-1" aria-hidden="true"></i>Berkas ini hanya dapat diunduh oleh unit pemilik, arsiparis, atau peminjam yang pengajuannya sudah disetujui.</div>
                    ${canRequest
                      ? html`<button class="btn btn-primary w-100" data-act="loan"><i class="bi bi-journal-arrow-up me-1" aria-hidden="true"></i>Ajukan peminjaman</button>`
                      : html`<p class="small text-muted mb-0">Arsip ini sedang dalam proses peminjaman.</p>`}`
                : raw('')}
          </div></div>
          <div class="loan-box"><div class="label-caps mb-2">Peminjaman</div>${loanLine}</div>
        </div>
      </div>`,
  );
}

async function load() {
  if (!id) {
    setHtml(detail, html`<div class="card">${emptyState('question-circle', 'Arsip tidak ditemukan.', 'Alamat halaman tidak lengkap.')}</div>`);
    return;
  }
  try {
    archive = unwrap<Detail>(await api(`/archives/${id}`));
    archive.versions ??= [];
    archive.events ??= [];
    render(archive);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
      setHtml(detail, html`<div class="card">${emptyState('archive', 'Arsip tidak ditemukan atau tidak dapat Anda lihat.', 'Kembali ke daftar arsip untuk mencari arsip lain.')}</div>`);
      return;
    }
    setHtml(detail, errorBox('Detail arsip belum dapat dimuat.', error));
    showError(error);
    $('#retry')?.addEventListener('click', load);
  }
}

function openLoanRequest() {
  if (!archive) return;
  const a = archive;
  openModal(
    'Ajukan peminjaman',
    html`<p class="small mb-3">${codeLabel(a.code)} <span class="ms-1">${a.title}</span></p>
      <div class="mb-3"><label class="form-label" for="purpose">Keperluan *</label><textarea class="form-control" id="purpose" name="purpose" rows="3" required minlength="10" maxlength="500" aria-describedby="purpose-help"></textarea><div class="form-text" id="purpose-help">Minimal 10 karakter, mis. "Bahan penyusunan laporan tahunan bidang".</div></div>
      <div><label class="form-label" for="days">Lama pinjam (hari) *</label><input type="number" class="form-control" id="days" name="days" required min="1" max="${MAX_LOAN_DAYS}" value="7" aria-describedby="days-help" /><div class="form-text" id="days-help">1–${MAX_LOAN_DAYS} hari. Arsiparis dapat menyesuaikan saat menyetujui.</div></div>`,
    'Kirim pengajuan',
    async (form) => {
      const purpose = (form.elements.namedItem('purpose') as HTMLTextAreaElement).value.trim();
      const days = Number((form.elements.namedItem('days') as HTMLInputElement).value);
      if (purpose.length < 10) throw invalid('purpose', 'Keperluan minimal 10 karakter.');
      if (!Number.isInteger(days) || days < 1 || days > MAX_LOAN_DAYS) throw invalid('days', `Lama pinjam 1–${MAX_LOAN_DAYS} hari.`);
      const res = await api('/loans', { method: 'POST', body: { archive_id: a.id, purpose, days } });
      toast(res?.message ?? 'Pengajuan peminjaman terkirim. Mohon tunggu persetujuan arsiparis.');
      await load();
    },
  );
}

function openUpload() {
  openModal(
    'Unggah versi baru',
    html`<div class="mb-3"><label class="form-label" for="v-file">Berkas *</label><input type="file" class="form-control" id="v-file" name="file" required accept="${ALLOWED_MIME.join(',')}" aria-describedby="v-file-help" /><div class="form-text" id="v-file-help">PDF, JPG, atau PNG, maksimal 2 MB. Versi lama tetap tersimpan.</div></div>
      <div><label class="form-label" for="v-note">Catatan perubahan *</label><input class="form-control" id="v-note" name="note" required minlength="5" maxlength="300" placeholder="mis. Pindaian ulang, halaman 3 lebih jelas" /></div>`,
    'Unggah',
    async (form) => {
      const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
      const note = (form.elements.namedItem('note') as HTMLInputElement).value.trim();
      const fileProblem = checkFile(file);
      if (fileProblem) throw invalid('file', fileProblem);
      if (note.length < 5) throw invalid('note', 'Catatan minimal 5 karakter.');
      const body = new FormData();
      body.append('file', file!);
      body.append('note', note);
      const res = await api(`/archives/${id}/versions`, { method: 'POST', body });
      toast(res?.message ?? 'Versi baru berhasil diunggah.');
      await load();
    },
  );
}

function openStatus() {
  if (!archive) return;
  openModal(
    'Ubah status arsip',
    html`<div class="mb-3"><label class="form-label" for="s-status">Status baru *</label><select class="form-select" id="s-status" name="status" required>${options(
      Object.entries(ARCHIVE_STATUS_LABELS).map(([value, label]) => ({ value, label })),
      archive.status,
    )}</select></div>
      <div><label class="form-label" for="s-note">Catatan *</label><textarea class="form-control" id="s-note" name="note" rows="3" required minlength="5" maxlength="500" placeholder="mis. Masa aktif sudah lewat, dipindah ke arsip inaktif"></textarea><div class="form-text">Catatan tersimpan di riwayat arsip.</div></div>`,
    'Simpan status',
    async (form) => {
      const status = (form.elements.namedItem('status') as HTMLSelectElement).value as ArchiveStatus;
      const note = (form.elements.namedItem('note') as HTMLTextAreaElement).value.trim();
      if (note.length < 5) throw invalid('note', 'Catatan minimal 5 karakter.');
      const res = await api(`/archives/${id}/status`, { method: 'POST', body: { status, note } });
      toast(res?.message ?? `Status diubah menjadi ${ARCHIVE_STATUS_LABELS[status]}.`);
      await load();
    },
  );
}

async function remove(button: HTMLButtonElement) {
  if (!archive) return;
  const ok = await confirmDialog({
    title: 'Hapus arsip?',
    message: `Arsip ${archive.code} beserta semua versi berkasnya akan dihapus permanen. Arsip yang pernah dipinjam tidak dapat dihapus.`,
  });
  if (!ok) return;
  await withLoading(button, async () => {
    try {
      const res = await api(`/archives/${id}`, { method: 'DELETE' });
      flashNext(res?.message ?? `Arsip ${archive!.code} dihapus.`);
      location.href = '/app/archives.html';
    } catch (error) {
      showError(error);
    }
  });
}

detail.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  const dl = target.closest<HTMLButtonElement>('[data-download]');
  if (dl && archive) {
    const vid = Number(dl.dataset.download);
    const v = archive.versions.find((x) => x.id === vid) ?? (archive.current_version?.id === vid ? archive.current_version : null);
    await withLoading(dl, async () => {
      try {
        await downloadFile(versionUrl(vid), v?.original_name ?? `${archive!.code.replace(/\//g, '-')}.bin`);
        toast('Unduhan dimulai.');
        void load(); // the download is recorded in the history
      } catch (error) {
        showError(error);
      }
    });
    return;
  }
  const act = target.closest<HTMLButtonElement>('[data-act]');
  if (!act) return;
  if (act.dataset.act === 'loan') openLoanRequest();
  else if (act.dataset.act === 'upload') openUpload();
  else if (act.dataset.act === 'status') openStatus();
  else if (act.dataset.act === 'delete') void remove(act);
});

await load();
// "Ajukan peminjaman" can be opened directly from other pages with ?pinjam=1.
const loaded = archive as Detail | null;
if (new URLSearchParams(location.search).has('pinjam') && loaded && !loaded.open_loan) openLoanRequest();
