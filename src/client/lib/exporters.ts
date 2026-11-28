/**
 * Report exports generated in the browser (loaded on demand, pattern from SIMPEG Lite): Excel via write-excel-file,
 * PDF via jsPDF + jspdf-autotable. Two-colour rule: the PDF header uses forest green only, everything else is neutral.
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile from 'write-excel-file/browser';

export interface ReportRow { label: string; total: number; aktif: number; inaktif: number; usul_musnah: number; dipinjam: number }
export interface LoanSummary { total: number; dikembalikan: number; terlambat: number; rata_hari: number | null }

const FOOTER = 'Data sintetis — demo portofolio';
const GREEN: [number, number, number] = [31, 77, 58];
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const avg = (v: number | null) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }));

const HEAD = ['No', 'Kelompok', 'Total', 'Aktif', 'Inaktif', 'Usul musnah', 'Sedang dipinjam'];

export async function exportReportExcel(title: string, subtitle: string, groupLabel: string, rows: ReportRow[], loans: LoanSummary) {
  const head = [...HEAD];
  head[1] = groupLabel;
  const bold = { fontWeight: 'bold' as const };
  const data: any[] = [
    [{ value: `${title} — ArsipDigital`, ...bold, span: head.length }],
    [{ value: subtitle, span: head.length }],
    [{ value: `Dibuat: ${new Date().toLocaleString('id-ID')} · ${FOOTER}`, span: head.length }],
    head.map((value) => ({ value, ...bold, backgroundColor: '#E8EFEB' })),
    ...rows.map((r, i) => [i + 1, r.label, r.total, r.aktif, r.inaktif, r.usul_musnah, r.dipinjam].map((value) => ({ value }))),
    [
      { value: '' },
      { value: 'Jumlah', ...bold },
      ...(['total', 'aktif', 'inaktif', 'usul_musnah', 'dipinjam'] as const).map((k) => ({ value: rows.reduce((s, r) => s + Number(r[k] ?? 0), 0), ...bold })),
    ],
    [],
    [{ value: 'Ringkasan peminjaman', ...bold, span: 2 }],
    [{ value: 'Total peminjaman' }, { value: loans.total }],
    [{ value: 'Sudah dikembalikan' }, { value: loans.dikembalikan }],
    [{ value: 'Terlambat' }, { value: loans.terlambat }],
    [{ value: 'Rata-rata lama pinjam (hari)' }, { value: avg(loans.rata_hari) }],
  ];
  await writeXlsxFile(data, { sheet: 'Laporan', stickyRowsCount: 4, columns: [6, 34, 10, 10, 10, 14, 16].map((width) => ({ width })) }).toFile(`laporan-arsip-${stamp()}.xlsx`);
}

export async function exportReportPdf(title: string, subtitle: string, groupLabel: string, rows: ReportRow[], loans: LoanSummary) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  // Green header band.
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, width, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${title} — ArsipDigital`, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${subtitle} · dibuat ${new Date().toLocaleString('id-ID')}`, 14, 18);
  doc.setTextColor(28, 28, 28);

  const head = [...HEAD];
  head[1] = groupLabel;
  const sum = (k: keyof ReportRow) => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  autoTable(doc, {
    startY: 32,
    head: [head],
    body: rows.map((r, i) => [i + 1, r.label, r.total, r.aktif, r.inaktif, r.usul_musnah, r.dipinjam]),
    foot: [['', 'Jumlah', sum('total'), sum('aktif'), sum('inaktif'), sum('usul_musnah'), sum('dipinjam')]],
    styles: { fontSize: 9, cellPadding: 1.8, textColor: [28, 28, 28], lineColor: [226, 224, 217], lineWidth: 0.1 },
    headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [236, 234, 228], textColor: [28, 28, 28], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 245, 241] },
    columnStyles: { 0: { cellWidth: 10 }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    margin: { bottom: 18 },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(92, 91, 87);
      doc.text(FOOTER, 14, height - 8);
      doc.text(`Halaman ${doc.getNumberOfPages()}`, width - 32, height - 8);
      doc.setTextColor(28, 28, 28);
    },
  });

  const y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Ringkasan peminjaman', 14, y);
  autoTable(doc, {
    startY: y + 3,
    theme: 'plain',
    tableWidth: 100,
    styles: { fontSize: 9, cellPadding: 1.4, textColor: [28, 28, 28] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70 }, 1: { halign: 'right' } },
    body: [
      ['Total peminjaman', loans.total],
      ['Sudah dikembalikan', loans.dikembalikan],
      ['Terlambat', loans.terlambat],
      ['Rata-rata lama pinjam (hari)', avg(loans.rata_hari)],
    ],
    margin: { bottom: 18 },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(92, 91, 87);
      doc.text(FOOTER, 14, height - 8);
      doc.setTextColor(28, 28, 28);
    },
  });
  doc.save(`laporan-arsip-${stamp()}.pdf`);
}
