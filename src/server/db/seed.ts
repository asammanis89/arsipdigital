import type { AccessLevel, ArchiveStatus } from '../../shared/constants';
import { hashPassword, sha256Hex } from '../auth/password';
import { minimalPdf, toBase64 } from '../services/files';
import { nowSql, todaySql } from './migrations';
import type { Db } from './types';

/**
 * Synthetic archive collection for a fictional regency ("Kabupaten Contoh"). Units, classification scheme,
 * titles and people are invented; files are tiny generated PDFs. Archive data is deterministic (fixed seed and
 * fixed dates); loan dates are relative to "now" so that the demo always shows open and overdue loans.
 */
export const DEMO_PASSWORD = 'Demo12345';
export const DEMO_ACCOUNTS = [
  { name: 'Admin Demo', email: 'admin@arsip-demo.test', role: 'admin', unit: null },
  { name: 'Arsiparis Demo', email: 'arsiparis@arsip-demo.test', role: 'arsiparis', unit: null },
  { name: 'Staf BKD Demo', email: 'staf@arsip-demo.test', role: 'staf', unit: 'BKD' },
  { name: 'Staf Dinkes Demo', email: 'staf.dinkes@arsip-demo.test', role: 'staf', unit: 'DINKES' },
] as const;

const EXTRA_STAFF = [
  { name: 'Staf Disdik Demo', email: 'staf.disdik@arsip-demo.test', unit: 'DISDIK' },
  { name: 'Staf DPUPR Demo', email: 'staf.dpupr@arsip-demo.test', unit: 'DPUPR' },
  { name: 'Staf Bappeda Demo', email: 'staf.bappeda@arsip-demo.test', unit: 'BAPPEDA' },
];

export function isProtectedDemoAccount(demoMode: boolean, email: string | null | undefined): boolean {
  return demoMode && DEMO_ACCOUNTS.some((a) => a.email === email);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_UNITS: [code: string, name: string][] = [
  ['SETDA', 'Sekretariat Daerah Kabupaten Contoh'],
  ['BKD', 'Badan Kepegawaian Daerah Kabupaten Contoh'],
  ['BAPPEDA', 'Badan Perencanaan Pembangunan Daerah Kabupaten Contoh'],
  ['DISDIK', 'Dinas Pendidikan Kabupaten Contoh'],
  ['DINKES', 'Dinas Kesehatan Kabupaten Contoh'],
  ['DPUPR', 'Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Contoh'],
];

/** Own simplified scheme for the demo, not an official classification list. */
export const SEED_CLASSIFICATIONS: [code: string, name: string, description: string, active: number, inactive: number, access: AccessLevel][] = [
  ['UM.01', 'Umum dan Persuratan', 'Surat-menyurat, agenda, undangan, dan notulen rapat.', 2, 3, 'biasa'],
  ['KP.01', 'Kepegawaian', 'Kepangkatan, formasi, kinerja, cuti, dan pengembangan pegawai.', 5, 10, 'terbatas'],
  ['KU.01', 'Keuangan', 'Anggaran, realisasi, dan penatausahaan keuangan.', 5, 5, 'terbatas'],
  ['PR.01', 'Perencanaan dan Program', 'Rencana kerja, renstra, musrenbang, dan evaluasi program.', 3, 5, 'biasa'],
  ['HK.01', 'Hukum dan Peraturan', 'Rancangan peraturan, keputusan, dan kerja sama.', 5, 10, 'biasa'],
  ['PL.01', 'Perlengkapan dan Aset', 'Inventaris, persediaan, dan serah terima barang.', 3, 5, 'biasa'],
  ['PW.01', 'Pengawasan Internal', 'Hasil pemeriksaan internal dan tindak lanjutnya.', 5, 5, 'rahasia'],
  ['PD.01', 'Pendidikan', 'Data dan program satuan pendidikan.', 3, 5, 'biasa'],
  ['KS.01', 'Kesehatan', 'Program, layanan, dan surveilans kesehatan.', 3, 5, 'terbatas'],
  ['PU.01', 'Pekerjaan Umum dan Tata Ruang', 'Perencanaan teknis, jalan, jembatan, dan tata ruang.', 5, 5, 'biasa'],
];

const TEMPLATES: [classification: string, units: string[], titles: string[]][] = [
  ['UM.01', ['SETDA', 'BKD', 'BAPPEDA', 'DISDIK', 'DINKES', 'DPUPR'], [
    'Surat Edaran Penyesuaian Jam Kerja Tahun {y}',
    'Agenda Surat Masuk dan Keluar Triwulan I Tahun {y}',
    'Undangan Rapat Koordinasi Pimpinan Perangkat Daerah Tahun {y}',
    'Notulen Rapat Staf Bulanan Tahun {y}',
    'Laporan Penggunaan Ruang Rapat Tahun {y}',
  ]],
  ['KP.01', ['BKD', 'BKD', 'BKD', 'SETDA', 'DINKES'], [
    'Rekapitulasi Usulan Kenaikan Pangkat Periode April {y}',
    'Daftar Urut Kepangkatan Pegawai Tahun {y}',
    'Rekap Hasil Penilaian Kinerja Pegawai Tahun {y}',
    'Usulan Formasi Kebutuhan Pegawai Tahun {y}',
    'Laporan Pelaksanaan Pelatihan Kepemimpinan Tahun {y}',
    'Rekap Data Cuti Pegawai Semester II Tahun {y}',
  ]],
  ['KU.01', ['SETDA', 'BKD', 'BAPPEDA', 'DISDIK', 'DINKES', 'DPUPR'], [
    'Dokumen Pelaksanaan Anggaran Tahun {y}',
    'Laporan Realisasi Anggaran Semester I Tahun {y}',
    'Buku Kas Umum Bendahara Pengeluaran Tahun {y}',
    'Rekap Surat Perintah Pencairan Dana Triwulan III Tahun {y}',
  ]],
  ['PR.01', ['BAPPEDA', 'BAPPEDA', 'DISDIK', 'DINKES', 'DPUPR'], [
    'Rencana Kerja Perangkat Daerah Tahun {y}',
    'Notulen Musrenbang Kecamatan Tahun {y}',
    'Laporan Evaluasi Capaian Program Triwulan IV Tahun {y}',
    'Rencana Strategis Perangkat Daerah Tahun {y}',
  ]],
  ['HK.01', ['SETDA'], [
    'Rancangan Peraturan Bupati tentang Tata Naskah Dinas Tahun {y}',
    'Keputusan Bupati tentang Tim Pengelola Arsip Tahun {y}',
    'Nota Kesepahaman Kerja Sama Pelatihan Aparatur Tahun {y}',
    'Kajian Hukum Penataan Aset Daerah Tahun {y}',
  ]],
  ['PL.01', ['SETDA', 'DPUPR', 'DISDIK', 'BKD'], [
    'Berita Acara Serah Terima Barang Inventaris Tahun {y}',
    'Kartu Inventaris Barang Ruangan Tahun {y}',
    'Laporan Stock Opname Persediaan Akhir Tahun {y}',
    'Daftar Kendaraan Dinas Operasional Tahun {y}',
  ]],
  ['PW.01', ['SETDA', 'BKD', 'DINKES'], [
    'Laporan Hasil Pemeriksaan Internal Tahun {y}',
    'Tindak Lanjut Temuan Audit Kinerja Tahun {y}',
    'Berkas Klarifikasi Pengaduan Disiplin Pegawai Tahun {y}',
  ]],
  ['PD.01', ['DISDIK'], [
    'Data Pokok Satuan Pendidikan Tahun Ajaran {y}',
    'Laporan Penyaluran Bantuan Operasional Sekolah Tahun {y}',
    'Rekap Hasil Asesmen Sekolah Dasar Tahun {y}',
    'Pemetaan Kebutuhan Guru Sekolah Menengah Pertama Tahun {y}',
  ]],
  ['KS.01', ['DINKES'], [
    'Profil Kesehatan Kabupaten Contoh Tahun {y}',
    'Laporan Cakupan Imunisasi Dasar Tahun {y}',
    'Rekap Kunjungan Puskesmas Triwulan II Tahun {y}',
    'Laporan Surveilans Penyakit Menular Tahun {y}',
  ]],
  ['PU.01', ['DPUPR'], [
    'Dokumen Perencanaan Teknis Rehabilitasi Jalan Kabupaten Tahun {y}',
    'Laporan Kondisi Jembatan Kabupaten Tahun {y}',
    'Berita Acara Pemeriksaan Pekerjaan Drainase Tahun {y}',
    'Rencana Detail Tata Ruang Kawasan Perkotaan Tahun {y}',
  ]],
];

const VERSION_NOTES = ['Versi awal', 'Perbaikan lampiran dan penomoran halaman', 'Penambahan lembar pengesahan (simulasi)'];

export const SEED_ARCHIVE_COUNT = 60;

/** Inserts rows in chunks so no statement binds more than 256 parameters (Spacefast broker limit). */
async function bulkInsert(db: Db, table: string, columns: string[], rows: unknown[][], maxRows = Infinity) {
  const size = Math.max(1, Math.min(maxRows, Math.floor(256 / columns.length)));
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    await db
      .prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ${chunk.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ')}`)
      .bind(...chunk.flat())
      .run();
  }
}

const WIPE_ORDER = ['activity_logs', 'sessions', 'rate_limits', 'loans', 'archive_events', 'archive_files', 'archive_versions', 'archives', 'users', 'classifications', 'units'];

export async function wipe(db: Db) {
  for (const table of WIPE_ORDER) await db.prepare(`DELETE FROM ${table}`).run();
}

interface SeedArchive {
  code: string;
  prefix: string;
  seq: number;
  title: string;
  description: string;
  classification: string;
  unit: string;
  date: string;
  year: number;
  location: string | null;
  access: AccessLevel;
  status: ArchiveStatus;
  versions: number;
  createdAt: string;
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0');
const addDays = (date: string, days: number, time = '09:00:00') =>
  `${new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)} ${time}`;

function buildArchives(): SeedArchive[] {
  const rand = mulberry32(20261128);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const classInfo = new Map(SEED_CLASSIFICATIONS.map((k) => [k[0], k]));
  const unitName = new Map(SEED_UNITS);
  const pairs = TEMPLATES.flatMap(([k, units, titles]) => titles.map((title) => ({ k, units, title })));
  const used = new Set<string>();
  const items: Omit<SeedArchive, 'code' | 'prefix' | 'seq'>[] = [];

  for (let i = 0; i < SEED_ARCHIVE_COUNT; i++) {
    const { k, units, title } = pairs[i % pairs.length]!;
    let year = int(2019, 2026);
    while (used.has(`${title}|${year}`)) year = year === 2026 ? 2019 : year + 1;
    used.add(`${title}|${year}`);
    const unit = pick(units);
    const info = classInfo.get(k)!;
    const date = `${year}-${pad(int(1, year === 2026 ? 10 : 12))}-${pad(int(1, 28))}`;
    let access: AccessLevel = info[5];
    if (access === 'biasa' && rand() < 0.15) access = 'terbatas';
    const age = 2026 - year;
    let status: ArchiveStatus = 'aktif';
    if (age > info[3]) status = rand() < 0.8 ? 'inaktif' : 'aktif';
    if (age >= info[3] + info[4] - 1 && rand() < 0.7) status = 'usul_musnah';
    const room = status === 'aktif' ? `Ruang Arsip ${unit}` : 'Depo Arsip Inaktif Kabupaten Contoh';
    const location = rand() < 0.1 ? null : `${room}, Rak ${'ABCDEF'[int(0, 5)]}-${int(1, 9)}, Boks ${pad(int(1, 40))}`;
    items.push({
      title: title.replace('{y}', String(year)),
      description: `Arsip ${info[1].toLowerCase()} ${unitName.get(unit)} tahun ${year}. Dokumen sintetis untuk demo ArsipDigital, bukan dokumen resmi.`,
      classification: k,
      unit,
      date,
      year,
      location,
      access,
      status,
      versions: i % 11 === 4 ? 3 : i % 5 === 2 ? 2 : 1,
      createdAt: addDays(date, int(1, 12), `${pad(int(8, 15))}:${pad(int(0, 59))}:00`),
    });
  }
  // Sequence numbers follow the document date within each {classification}/{unit}/{year} prefix.
  items.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date.localeCompare(b.date)));
  const counters = new Map<string, number>();
  return items.map((item) => {
    const prefix = `${item.classification}/${item.unit}/${item.year}`;
    const seq = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, seq);
    return { ...item, prefix, seq, code: `${prefix}/${pad(seq, 4)}` };
  });
}

export async function seed(db: Db) {
  const now = new Date();
  const stamp = nowSql(now);
  const notAfterNow = (at: string) => (at > stamp ? stamp : at);
  const ago = (days: number, hour = 9) => nowSql(new Date(now.getTime() - days * 86_400_000 + (hour - 9) * 3_600_000));

  await bulkInsert(db, 'units', ['code', 'name', 'created_at', 'updated_at'], SEED_UNITS.map(([code, name]) => [code, name, stamp, stamp]));
  await bulkInsert(
    db,
    'classifications',
    ['code', 'name', 'description', 'retention_active_years', 'retention_inactive_years', 'default_access', 'created_at', 'updated_at'],
    SEED_CLASSIFICATIONS.map(([code, name, description, active, inactive, access]) => [code, name, description, active, inactive, access, stamp, stamp]),
  );
  const unitId = new Map((await db.prepare('SELECT id, code FROM units').all<{ id: number; code: string }>()).results.map((u) => [u.code, Number(u.id)]));
  const classId = new Map((await db.prepare('SELECT id, code FROM classifications').all<{ id: number; code: string }>()).results.map((k) => [k.code, Number(k.id)]));

  const hash = await hashPassword(DEMO_PASSWORD);
  await bulkInsert(
    db,
    'users',
    ['name', 'email', 'password_hash', 'role', 'unit_id', 'is_active', 'created_at', 'updated_at'],
    [
      ...DEMO_ACCOUNTS.map((a) => [a.name, a.email, hash, a.role, a.unit ? unitId.get(a.unit)! : null, 1, stamp, stamp]),
      ...EXTRA_STAFF.map((a) => [a.name, a.email, hash, 'staf', unitId.get(a.unit)!, 1, stamp, stamp]),
    ],
  );
  const users = (await db.prepare('SELECT id, email, role, unit_id, name FROM users').all<{ id: number; email: string; role: string; unit_id: number | null; name: string }>())
    .results.map((u) => ({ ...u, id: Number(u.id), unit_id: u.unit_id == null ? null : Number(u.unit_id) }));
  const arsiparis = users.find((u) => u.role === 'arsiparis')!.id;
  const admin = users.find((u) => u.role === 'admin')!.id;
  const staffOfUnit = new Map(users.filter((u) => u.role === 'staf').map((u) => [u.unit_id!, u.id]));

  /* archives ---------------------------------------------------------------- */
  const archives = buildArchives().map((a) => ({ ...a, createdAt: notAfterNow(a.createdAt) }));
  const creator = (a: SeedArchive) => (a.access !== 'rahasia' && staffOfUnit.get(unitId.get(a.unit)!)) || arsiparis;
  await bulkInsert(
    db,
    'archives',
    ['code', 'code_prefix', 'seq', 'title', 'description', 'classification_id', 'unit_id', 'document_date', 'year', 'location', 'access_level', 'status', 'created_by', 'created_at', 'updated_at'],
    archives.map((a) => [
      a.code, a.prefix, a.seq, a.title, a.description, classId.get(a.classification)!, unitId.get(a.unit)!, a.date, a.year, a.location,
      a.access, a.status, creator(a), a.createdAt, a.createdAt,
    ]),
  );
  const archiveId = new Map((await db.prepare('SELECT id, code FROM archives').all<{ id: number; code: string }>()).results.map((r) => [r.code, Number(r.id)]));

  /* versions + files -------------------------------------------------------- */
  const versionRows: unknown[][] = [];
  const fileByKey = new Map<string, string>();
  const events: unknown[][] = [];
  for (const a of archives) {
    const id = archiveId.get(a.code)!;
    const by = creator(a);
    for (let n = 1; n <= a.versions; n++) {
      const at = n === 1 ? a.createdAt : notAfterNow(addDays(a.createdAt.slice(0, 10), n * 17, '10:30:00'));
      const bytes = minimalPdf(a.title, [
        `Nomor arsip: ${a.code}`,
        `Unit pengolah: ${SEED_UNITS.find((u) => u[0] === a.unit)![1]}`,
        `Tanggal dokumen: ${a.date}`,
        `Versi berkas: ${n}`,
        'Dokumen sintetis untuk demo ArsipDigital (proyek portofolio independen). Bukan dokumen resmi pemerintah.',
      ]);
      const name = `${a.title.replace(/[^\p{L}\p{N} -]/gu, '').replace(/\s+/g, '-').slice(0, 80)}${n > 1 ? `-v${n}` : ''}.pdf`;
      versionRows.push([id, n, name, 'application/pdf', bytes.length, await sha256Hex(bytes), VERSION_NOTES[n - 1]!, by, at]);
      fileByKey.set(`${id}|${n}`, toBase64(bytes));
      events.push(n === 1 ? [id, by, 'dibuat', `Arsip dibuat dengan berkas ${name} (versi 1)`, at] : [id, by, 'versi_baru', `Versi ${n} diunggah: ${VERSION_NOTES[n - 1]}`, at]);
    }
    if (a.status !== 'aktif') {
      const label = a.status === 'inaktif' ? 'Inaktif' : 'Usul musnah';
      events.push([id, arsiparis, 'status', `Status diubah dari Aktif menjadi ${label}: penilaian retensi berkala (simulasi)`, notAfterNow(addDays(`${Math.min(a.year + 3, 2026)}-01-15`, 0, '13:00:00'))]);
    }
  }
  await bulkInsert(db, 'archive_versions', ['archive_id', 'version_no', 'original_name', 'mime_type', 'size_bytes', 'sha256', 'note', 'uploaded_by', 'created_at'], versionRows);
  const versions = (await db.prepare('SELECT id, archive_id, version_no FROM archive_versions').all<{ id: number; archive_id: number; version_no: number }>()).results;
  // Each file is ~1.5 KB of base64; small chunks keep every statement modest in size.
  await bulkInsert(db, 'archive_files', ['version_id', 'content_base64'], versions.map((v) => [Number(v.id), fileByKey.get(`${Number(v.archive_id)}|${Number(v.version_no)}`)!]), 20);
  await db.prepare('UPDATE archives SET current_version_id = (SELECT MAX(v.id) FROM archive_versions v WHERE v.archive_id = archives.id)').run();

  /* loans ------------------------------------------------------------------- */
  const visibleTo = (a: SeedArchive, unit: number | null) => a.access !== 'rahasia' && (unitId.get(a.unit) === unit || a.access === 'biasa');
  const borrowers = users.filter((u) => u.role === 'staf');
  const taken = new Set<string>();
  const pickArchive = (borrower: (typeof users)[number], preferOtherUnit: boolean) => {
    const pool = archives.filter((a) => a.year <= 2025 && !taken.has(a.code) && visibleTo(a, borrower.unit_id));
    const preferred = pool.filter((a) => (unitId.get(a.unit) !== borrower.unit_id) === preferOtherUnit);
    const chosen = (preferred.length ? preferred : pool)[0]!;
    taken.add(chosen.code);
    return chosen;
  };
  type Plan = { status: 'diajukan' | 'dipinjam' | 'dikembalikan' | 'ditolak'; requested: number; days: number; decided?: number; returned?: number };
  const plans: Plan[] = [
    { status: 'diajukan', requested: 1, days: 7 },
    { status: 'diajukan', requested: 2, days: 5 },
    { status: 'diajukan', requested: 3, days: 14 },
    { status: 'dipinjam', requested: 6, days: 14, decided: 5 },
    { status: 'dipinjam', requested: 4, days: 7, decided: 3 },
    { status: 'dipinjam', requested: 3, days: 10, decided: 2 },
    { status: 'dipinjam', requested: 22, days: 7, decided: 20 }, // overdue by 13 days
    { status: 'dipinjam', requested: 13, days: 7, decided: 12 }, // overdue by 5 days
    { status: 'dikembalikan', requested: 60, days: 7, decided: 59, returned: 54 },
    { status: 'dikembalikan', requested: 48, days: 14, decided: 47, returned: 36 },
    { status: 'dikembalikan', requested: 40, days: 5, decided: 39, returned: 30 }, // returned 4 days late
    { status: 'dikembalikan', requested: 30, days: 10, decided: 29, returned: 21 },
    { status: 'dikembalikan', requested: 18, days: 3, decided: 17, returned: 15 },
    { status: 'ditolak', requested: 35, days: 7, decided: 34 },
    { status: 'ditolak', requested: 9, days: 14, decided: 8 },
  ];
  const purposes = [
    'Bahan penyusunan laporan kinerja tahunan unit kerja.',
    'Rujukan penyusunan rencana kerja tahun berikutnya.',
    'Verifikasi data untuk keperluan rapat koordinasi internal.',
    'Bahan pembanding untuk penyusunan kajian kebijakan.',
    'Pemeriksaan kelengkapan dokumen pendukung kegiatan.',
  ];
  const loanRows: unknown[][] = [];
  plans.forEach((plan, i) => {
    const borrower = borrowers[i % borrowers.length]!;
    const archive = pickArchive(borrower, i % 3 !== 2);
    const id = archiveId.get(archive.code)!;
    const open = plan.status === 'diajukan' || plan.status === 'dipinjam';
    const approved = plan.status === 'dipinjam' || plan.status === 'dikembalikan';
    const decider = i % 2 ? arsiparis : admin;
    const dueDate = approved ? todaySql(plan.days - plan.decided!, now) : null;
    loanRows.push([
      id, open ? id : null, borrower.id, purposes[i % purposes.length]!, plan.days, plan.status, ago(plan.requested, 8),
      plan.decided === undefined ? null : ago(plan.decided, 10), plan.decided === undefined ? null : decider,
      plan.status === 'ditolak' ? 'Arsip sedang digunakan untuk pemeriksaan internal (simulasi).' : null,
      dueDate, plan.returned === undefined ? null : ago(plan.returned, 14), plan.returned === undefined ? null : arsiparis,
    ]);
    if (approved) events.push([id, decider, 'dipinjam', `Dipinjam oleh ${borrower.name} sampai ${dueDate}`, ago(plan.decided!, 10)]);
    if (plan.returned !== undefined) {
      const late = plan.returned < plan.decided! - plan.days ? ' (terlambat)' : '';
      events.push([id, arsiparis, 'dikembalikan', `Dikembalikan oleh ${borrower.name}${late}`, ago(plan.returned, 14)]);
    }
    if (plan.status === 'dipinjam' && i % 2 === 0) events.push([id, borrower.id, 'diunduh', 'Berkas versi 1 diunduh', ago(plan.decided!, 11)]);
  });
  await bulkInsert(
    db,
    'loans',
    ['archive_id', 'open_archive_id', 'borrower_id', 'purpose', 'days', 'status', 'requested_at', 'decided_at', 'decided_by', 'decision_note', 'due_date', 'returned_at', 'returned_by'],
    loanRows,
  );

  /* a few metadata edits, then all events ----------------------------------- */
  archives.filter((_, i) => i % 9 === 3).forEach((a) => {
    events.push([archiveId.get(a.code)!, arsiparis, 'diubah', 'Metadata diubah: lokasi', notAfterNow(addDays(a.createdAt.slice(0, 10), 30, '11:00:00'))]);
  });
  events.sort((x, y) => String(x[4]).localeCompare(String(y[4])));
  await bulkInsert(db, 'archive_events', ['archive_id', 'user_id', 'type', 'description', 'created_at'], events);

  return {
    units: SEED_UNITS.length,
    classifications: SEED_CLASSIFICATIONS.length,
    users: users.length,
    archives: archives.length,
    versions: versionRows.length,
    loans: loanRows.length,
  };
}
