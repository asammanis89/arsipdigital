import { api } from '../lib/api';
import { $, emptyState, html, setHtml, showError, toast, withLoading } from '../lib/dom';
import { MANAGERS, mountApp } from '../lib/layout';
import type { LoanSummary, ReportRow } from '../lib/exporters';
import { barChart, chartTable, errorBox, number, unwrap } from '../lib/ui';

await mountApp('reports', MANAGERS);
const form = $<HTMLFormElement>('#filters')!;
const body = $('#report-body')!;
const groupSelect = $<HTMLSelectElement>('#f-group')!;
const yearInput = $<HTMLInputElement>('#f-year')!;
const exportButtons = [$<HTMLButtonElement>('#export-xlsx')!, $<HTMLButtonElement>('#export-pdf')!];

const GROUP_LABELS: Record<string, string> = { classification: 'Klasifikasi', unit: 'Unit kerja', year: 'Tahun' };
const params = new URLSearchParams(location.search);
const initialGroup = params.get('group');
if (initialGroup && GROUP_LABELS[initialGroup]) groupSelect.value = initialGroup;
yearInput.value = params.get('year') ?? '';

let current: { rows: ReportRow[]; loans: LoanSummary } | null = null;
const yearValue = () => (/^\d{4}$/.test(yearInput.value.trim()) ? yearInput.value.trim() : '');
const subtitle = () => `Menurut ${GROUP_LABELS[groupSelect.value]!.toLowerCase()} · ${yearValue() ? `tahun ${yearValue()}` : 'semua tahun'}`;
const avgDays = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }));

function loanCards(l: LoanSummary) {
  const card = (label: string, icon: string, value: string, extra = '', hint = '') =>
    html`<div class="col-6 col-lg-3"><div class="stat-card ${extra}"><div class="stat-top"><span>${label}</span><i class="bi bi-${icon}" aria-hidden="true"></i></div><div class="stat-value">${value}</div>${hint ? html`<div class="stat-hint">${hint}</div>` : ''}</div></div>`;
  return html`<section class="row g-3 mb-3" aria-label="Ringkasan peminjaman">
    ${card('Total peminjaman', 'journal-arrow-up', number(l.total))}
    ${card('Sudah dikembalikan', 'journal-check', number(l.dikembalikan))}
    ${card('Terlambat', 'exclamation-triangle', number(l.terlambat), l.terlambat ? 'accent' : '')}
    ${card('Rata-rata lama pinjam', 'hourglass', avgDays(l.rata_hari), '', 'hari')}
  </section>`;
}

let requestNo = 0;
async function load() {
  const group = groupSelect.value;
  const year = yearValue();
  const q = new URLSearchParams({ group, ...(year ? { year } : {}) });
  history.replaceState(null, '', `${location.pathname}?${q}`);
  const mine = ++requestNo;
  exportButtons.forEach((b) => (b.disabled = true));
  setHtml(body, html`<div class="state-box"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Menyusun laporan…</span></div></div>`);
  try {
    const r = unwrap<{ rows: ReportRow[]; loans: LoanSummary }>(await api('/reports', { query: { group, year } }));
    if (mine !== requestNo) return;
    current = r;
    const labels = r.rows.map((x) => String(x.label));
    const series = [
      { label: 'Total arsip', data: r.rows.map((x) => Number(x.total)), series: 0 as const },
      { label: 'Sedang dipinjam', data: r.rows.map((x) => Number(x.dipinjam)), series: 1 as const },
    ];
    const sum = (k: keyof ReportRow) => r.rows.reduce((s, x) => s + Number(x[k] ?? 0), 0);
    const groupLabel = GROUP_LABELS[group]!;
    const lower = groupLabel.toLowerCase();
    setHtml(
      body,
      html`${loanCards(r.loans)}
        ${r.rows.length
          ? html`<div class="card mb-3"><div class="card-header justify-content-between flex-wrap"><span><i class="bi bi-bar-chart-line me-2" aria-hidden="true"></i>Grafik per ${lower}</span>
              <span class="small fw-normal text-muted"><span class="legend-dot s1" aria-hidden="true"></span>Total arsip <span class="legend-dot s2 ms-3" aria-hidden="true"></span>Sedang dipinjam</span></div><div class="card-body">
              <div class="chart-box" style="height:${group === 'year' ? 280 : Math.max(240, labels.length * 40)}px"><canvas id="report-chart" role="img" aria-label="Grafik jumlah arsip dan arsip yang sedang dipinjam per ${lower}. Rincian ada pada tabel di bawah."></canvas></div>
              ${chartTable(`Jumlah arsip per ${lower}`, labels, series)}</div></div>
            <div class="card"><div class="card-header flex-wrap"><i class="bi bi-table" aria-hidden="true"></i>Rekap per ${lower} <span class="small fw-normal text-muted ms-auto">${subtitle()}</span></div>
              <div class="table-responsive"><table class="table table-hover table-stack">
                <thead><tr><th>${groupLabel}</th><th class="text-end">Total</th><th class="text-end">Aktif</th><th class="text-end">Inaktif</th><th class="text-end">Usul musnah</th><th class="text-end">Sedang dipinjam</th></tr></thead>
                <tbody>${r.rows.map(
                  (x) => html`<tr><td data-label="${groupLabel}" class="cell-strong">${x.label}</td><td data-label="Total" class="text-end fw-semibold">${number(x.total)}</td><td data-label="Aktif" class="text-end">${number(x.aktif)}</td>
                    <td data-label="Inaktif" class="text-end">${number(x.inaktif)}</td><td data-label="Usul musnah" class="text-end">${number(x.usul_musnah)}</td><td data-label="Sedang dipinjam" class="text-end">${number(x.dipinjam)}</td></tr>`,
                )}</tbody>
                <tfoot><tr class="fw-bold"><td data-label="${groupLabel}">Jumlah</td><td data-label="Total" class="text-end">${number(sum('total'))}</td><td data-label="Aktif" class="text-end">${number(sum('aktif'))}</td><td data-label="Inaktif" class="text-end">${number(sum('inaktif'))}</td><td data-label="Usul musnah" class="text-end">${number(sum('usul_musnah'))}</td><td data-label="Sedang dipinjam" class="text-end">${number(sum('dipinjam'))}</td></tr></tfoot>
              </table></div></div>`
          : html`<div class="card">${emptyState('bar-chart', 'Tidak ada arsip untuk pilihan ini.', year ? 'Coba tahun lain atau kosongkan isian tahun.' : '')}</div>`}`,
    );
    const canvas = $<HTMLCanvasElement>('#report-chart');
    if (canvas) await barChart(canvas, labels, series, { horizontal: group !== 'year', legend: false });
    exportButtons.forEach((b) => (b.disabled = !r.rows.length));
  } catch (error) {
    if (mine !== requestNo) return;
    current = null;
    setHtml(body, errorBox('Laporan belum dapat disusun.', error));
    showError(error);
    $('#retry')?.addEventListener('click', load);
  }
}

async function exportAs(kind: 'xlsx' | 'pdf', button: HTMLButtonElement) {
  if (!current) return;
  const data = current;
  await withLoading(button, async () => {
    try {
      const { exportReportExcel, exportReportPdf } = await import('../lib/exporters');
      const groupLabel = GROUP_LABELS[groupSelect.value]!;
      if (kind === 'xlsx') await exportReportExcel('Laporan Arsip', subtitle(), groupLabel, data.rows, data.loans);
      else await exportReportPdf('Laporan Arsip', subtitle(), groupLabel, data.rows, data.loans);
      toast(kind === 'xlsx' ? 'Berkas Excel sedang diunduh.' : 'Berkas PDF sedang diunduh.');
    } catch (error) {
      showError(error);
    }
  });
}
exportButtons[0]!.addEventListener('click', (e) => exportAs('xlsx', e.currentTarget as HTMLButtonElement));
exportButtons[1]!.addEventListener('click', (e) => exportAs('pdf', e.currentTarget as HTMLButtonElement));

let debounce: number | undefined;
form.addEventListener('input', (e) => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(load, (e.target as HTMLElement).tagName === 'SELECT' ? 0 : 400);
});
form.addEventListener('submit', (e) => e.preventDefault());
load();
