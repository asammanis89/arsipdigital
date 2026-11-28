import { ACCESS_LABELS, type AccessLevel } from '../../shared/constants';
import { crudPage } from '../lib/crud-page';
import { html, options } from '../lib/dom';
import { MANAGERS, mountApp } from '../lib/layout';
import { accessPill, codeLabel, number, type Classification } from '../lib/ui';

await mountApp('classifications', MANAGERS);

crudPage<Classification>({
  endpoint: '/classifications',
  noun: 'klasifikasi',
  canWrite: true, // admin and arsiparis (the page is limited to both)
  columns: 6,
  deleteName: (c) => `${c.code} ${c.name}`,
  row: (c, actions) => html`<tr>
    <td data-label="Kode">${codeLabel(c.code)}</td>
    <td data-label="Nama"><span class="cell-strong">${c.name}</span>${c.description ? html`<div class="small text-muted">${c.description}</div>` : ''}</td>
    <td data-label="Retensi" class="small text-nowrap">Aktif ${c.retention_active_years} th · Inaktif ${c.retention_inactive_years} th</td>
    <td data-label="Akses bawaan">${accessPill(c.default_access)}</td>
    <td data-label="Arsip">${number(c.archive_count)}</td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="row g-3">
      <div class="col-sm-4"><label class="form-label" for="code">Kode *</label><input class="form-control mono" id="code" name="code" required maxlength="20" placeholder="mis. 800" aria-describedby="code-help" /></div>
      <div class="col-sm-8"><label class="form-label" for="name">Nama klasifikasi *</label><input class="form-control" id="name" name="name" required maxlength="120" placeholder="mis. Kepegawaian" /></div>
      <div class="col-12"><div class="form-text mt-0" id="code-help">Kode menjadi awalan kode arsip baru. Arsip lama tidak berubah kodenya.</div></div>
      <div class="col-12"><label class="form-label" for="description">Keterangan</label><input class="form-control" id="description" name="description" maxlength="300" /></div>
      <div class="col-6"><label class="form-label" for="retention_active_years">Retensi aktif (tahun) *</label><input type="number" class="form-control" id="retention_active_years" name="retention_active_years" required min="0" max="100" value="2" /></div>
      <div class="col-6"><label class="form-label" for="retention_inactive_years">Retensi inaktif (tahun) *</label><input type="number" class="form-control" id="retention_inactive_years" name="retention_inactive_years" required min="0" max="100" value="5" /></div>
      <div class="col-12"><label class="form-label" for="default_access">Akses bawaan *</label><select class="form-select" id="default_access" name="default_access" required>${options(
        (Object.keys(ACCESS_LABELS) as AccessLevel[]).map((a) => ({ value: a, label: ACCESS_LABELS[a] })),
        'biasa',
      )}</select><div class="form-text">Dipakai sebagai pilihan awal saat mencatat arsip baru.</div></div>
    </div>`,
}).load();
