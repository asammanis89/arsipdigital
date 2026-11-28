import { crudPage } from '../lib/crud-page';
import { html } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { number, type Unit } from '../lib/ui';

await mountApp('units', ['admin']);

crudPage<Unit>({
  endpoint: '/units',
  noun: 'unit kerja',
  canWrite: true,
  columns: 5,
  deleteName: (u) => `${u.code} ${u.name}`,
  row: (u, actions) => html`<tr>
    <td data-label="Kode"><span class="mono fw-semibold">${u.code}</span></td>
    <td data-label="Nama"><span class="cell-strong">${u.name}</span></td>
    <td data-label="Arsip">${number(u.archive_count)}</td>
    <td data-label="Akun">${number(u.user_count)}</td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="mb-3"><label class="form-label" for="code">Kode unit *</label><input class="form-control mono" id="code" name="code" required maxlength="15" placeholder="mis. BKD" aria-describedby="code-help" /><div class="form-text" id="code-help">Huruf besar atau angka. Menjadi bagian dari kode arsip baru.</div></div>
    <div><label class="form-label" for="name">Nama unit *</label><input class="form-control" id="name" name="name" required maxlength="150" placeholder="mis. Badan Kepegawaian Daerah" /></div>`,
}).load();
