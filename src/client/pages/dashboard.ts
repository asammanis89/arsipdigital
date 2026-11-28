import { api } from '../lib/api';
import { $, confirmDialog, emptyState, formatDate, formatDateTime, html, raw, setHtml, showError, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { barChart, chartTable, codeLabel, errorBox, loanPill, overduePill, statCard, unwrap, type ArchiveEvent, type Loan } from '../lib/ui';

const { user } = await mountApp('dashboard');
const body = $('#dash-body')!;
const manager = user.role !== 'staf';

interface Dashboard {
  counts: { total: number; aktif: number; inaktif: number; usul_musnah: number; dipinjam: number; terlambat: number; menunggu: number };
  by_classification: { label: string; total: number }[];
  by_year: { label: string; total: number }[];
  loans_due: Loan[];
  recent: ArchiveEvent[];
}

$('#dash-sub')!.textContent = manager
  ? 'Ringkasan seluruh arsip, peminjaman yang perlu ditindaklanjuti, dan aktivitas terbaru.'
  : `Ringkasan arsip yang dapat Anda lihat${user.unit_name ? ` (unit ${user.unit_name} dan arsip biasa unit lain)` : ''}.`;

const EVENT_ICONS: Record<string, string> = { dibuat: 'plus-circle', diubah: 'pencil', versi_baru: 'file-earmark-arrow-up', status: 'arrow-repeat', diunduh: 'download', dipinjam: 'journal-arrow-up', dikembalikan: 'journal-check' };

async function load() {
  setHtml(body, html`<div class="state-box"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Memuat dasbor…</span></div></div>`);
  try {
    const d = unwrap<Dashboard>(await api('/dashboard'));
    const c = d.counts;
    const clsLabels = d.by_classification.map((r) => r.label);
    const clsSeries = [{ label: 'Jumlah arsip', data: d.by_classification.map((r) => Number(r.total)), series: 0 as const }];
    const yearLabels = d.by_year.map((r) => String(r.label));
    const yearSeries = [{ label: 'Jumlah arsip', data: d.by_year.map((r) => Number(r.total)), series: 1 as const }];
    const loansHref = manager ? '/app/loans.html?scope=all' : '/app/loans.html?scope=mine';
    setHtml(
      body,
      html`<section aria-label="Ringkasan angka"><div class="row g-3 mb-3">
          ${statCard('archive', c.total, 'Total arsip', { href: '/app/archives.html' })}
          ${statCard('folder2-open', c.aktif, 'Aktif', { href: '/app/archives.html?status=aktif' })}
          ${statCard('archive', c.inaktif, 'Inaktif', { href: '/app/archives.html?status=inaktif' })}
          ${statCard('hourglass-bottom', c.usul_musnah, 'Usul musnah', { href: '/app/archives.html?status=usul_musnah' })}
        </div><div class="row g-3 mb-4">
          ${statCard('journal-arrow-up', c.dipinjam, 'Sedang dipinjam', { href: `${loansHref}&status=dipinjam`, col: 'col-12 col-md-4' })}
          ${statCard('exclamation-triangle', c.terlambat, 'Terlambat dikembalikan', { href: `${loansHref}&status=dipinjam`, accent: c.terlambat > 0, col: 'col-6 col-md-4', hint: c.terlambat > 0 ? 'Perlu ditindaklanjuti' : 'Tidak ada' })}
          ${statCard('hourglass-split', c.menunggu, 'Menunggu persetujuan', { href: `${loansHref}&status=diajukan`, accent: manager && c.menunggu > 0, col: 'col-6 col-md-4' })}
        </div></section>
        <div class="row g-3 mb-3">
          <div class="col-lg-7"><div class="card h-100"><div class="card-header"><i class="bi bi-diagram-3" aria-hidden="true"></i>Arsip per klasifikasi</div><div class="card-body">
            ${clsLabels.length
              ? html`<div class="chart-box" style="height:${Math.max(220, clsLabels.length * 34)}px"><canvas id="cls-chart" role="img" aria-label="Grafik batang jumlah arsip per klasifikasi. Rincian ada pada tabel berikut."></canvas></div>${chartTable('Jumlah arsip per klasifikasi', clsLabels, clsSeries)}`
              : emptyState('bar-chart', 'Belum ada arsip.')}
          </div></div></div>
          <div class="col-lg-5"><div class="card h-100"><div class="card-header"><i class="bi bi-calendar3" aria-hidden="true"></i>Arsip per tahun dokumen</div><div class="card-body">
            ${yearLabels.length
              ? html`<div class="chart-box" style="height:260px"><canvas id="year-chart" role="img" aria-label="Grafik batang jumlah arsip per tahun. Rincian ada pada tabel berikut."></canvas></div>${chartTable('Jumlah arsip per tahun', yearLabels, yearSeries)}`
              : emptyState('calendar3', 'Belum ada arsip.')}
          </div></div></div>
        </div>
        <div class="row g-3">
          <div class="col-lg-6"><div class="card h-100"><div class="card-header justify-content-between"><span><i class="bi bi-alarm me-2" aria-hidden="true"></i>Jatuh tempo</span><a class="small fw-normal" href="${loansHref}">Semua peminjaman</a></div>
            ${d.loans_due.length
              ? html`<ul class="list-group list-group-flush">${d.loans_due.map(
                  (l) => html`<li class="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <span class="min-w-0">${codeLabel(l.archive_code, `/app/archive.html?id=${l.archive_id}`)}<span class="d-block small mt-1">${l.archive_title}</span><span class="d-block small text-muted">${l.borrower_name}${l.unit_name ? ` · ${l.unit_name}` : ''}</span></span>
                    <span class="text-end"><span class="d-block small fw-semibold">${l.due_date ? formatDate(l.due_date) : '—'}</span>${l.overdue ? overduePill() : loanPill(l.status)}</span></li>`,
                )}</ul>`
              : html`<div class="card-body">${emptyState('check2-all', 'Tidak ada pinjaman yang mendekati jatuh tempo.')}</div>`}
          </div></div>
          <div class="col-lg-6"><div class="card h-100"><div class="card-header"><i class="bi bi-clock-history" aria-hidden="true"></i>Aktivitas terbaru</div>
            ${d.recent.length
              ? html`<div class="card-body"><ol class="timeline">${d.recent.map(
                  (e) => html`<li><div class="d-flex gap-2"><i class="bi bi-${EVENT_ICONS[e.type] ?? 'dot'} text-muted" aria-hidden="true"></i><div>
                    <div>${e.description}</div>
                    ${e.archive_code ? html`<div class="mt-1">${codeLabel(e.archive_code, e.archive_id ? `/app/archive.html?id=${e.archive_id}` : undefined)} <span class="small">${e.archive_title ?? ''}</span></div>` : raw('')}
                    <div class="when">${e.user_name ?? 'Sistem'} · ${formatDateTime(e.created_at)}</div></div></div></li>`,
                )}</ol></div>`
              : html`<div class="card-body">${emptyState('clock-history', 'Belum ada aktivitas.')}</div>`}
          </div></div>
        </div>
        ${user.role === 'admin'
          ? html`<div class="d-flex justify-content-end mt-4"><button class="btn btn-outline-ink btn-sm" id="demo-reset"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Pulihkan data demo</button></div>`
          : raw('')}`,
    );
    const cls = $<HTMLCanvasElement>('#cls-chart');
    if (cls) await barChart(cls, clsLabels, clsSeries, { horizontal: true, legend: false });
    const year = $<HTMLCanvasElement>('#year-chart');
    if (year) await barChart(year, yearLabels, yearSeries, { legend: false });
    $('#demo-reset')?.addEventListener('click', async (e) => {
      const ok = await confirmDialog({
        title: 'Pulihkan data demo?',
        message: 'Semua arsip, berkas unggahan, peminjaman, akun baru, dan log akan dihapus, lalu data sintetis awal dibuat ulang. Anda perlu masuk kembali.',
        confirmText: 'Pulihkan',
      });
      if (!ok) return;
      await withLoading(e.currentTarget as HTMLButtonElement, async () => {
        try {
          await api('/setup/demo-reset', { method: 'POST' });
          location.href = '/?logout=1';
        } catch (error) {
          showError(error);
        }
      });
    });
  } catch (error) {
    setHtml(body, errorBox('Dasbor belum dapat dimuat.', error));
    showError(error);
    $('#retry')?.addEventListener('click', load);
  }
}

load();
