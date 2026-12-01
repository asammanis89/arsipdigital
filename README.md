<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-on-dark.svg">
  <img src="public/brand/logo.svg" alt="ArsipDigital" height="64">
</picture>

### Arsip kantor tertata, mudah dicari, dan aman dipinjam

Aplikasi web untuk mencatat arsip dan dokumen kantor: setiap berkas punya kode, riwayat versi, hak akses, dan catatan peminjaman.

[**Coba demo langsung →**](https://arsipdigital-demo.space.fast/) &nbsp;·&nbsp; [Tentang aplikasi](https://arsipdigital-demo.space.fast/tentang.html) &nbsp;·&nbsp; [Panduan pengguna](docs/USER_GUIDE.md) &nbsp;·&nbsp; [Dokumentasi teknis](#dokumentasi)

![Demo live](https://img.shields.io/badge/demo-live-1F4D3A?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-1F4D3A?style=flat-square&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-1F4D3A?style=flat-square&logo=hono&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap_5.3-1F4D3A?style=flat-square&logo=bootstrap&logoColor=white)
![Tes](https://img.shields.io/badge/tes-59%2F59_lulus-D8C39A?style=flat-square)

<img src="docs/screenshots/02-dasbor.webp" alt="Dasbor ArsipDigital: jumlah arsip per status, pinjaman terlambat, grafik per klasifikasi dan per tahun" width="100%">

</div>

> **Demo portofolio independen.** Bukan sistem resmi dan tidak terhubung ke sistem pemerintah mana pun. "Kabupaten Contoh",
> unit kerja, orang, arsip, dan berkasnya **sintetis**. Skema klasifikasi (`UM.01`, `KP.01`, …) dan masa simpannya dibuat
> sederhana untuk demo ini, bukan klasifikasi atau jadwal retensi resmi.

## Apa ini?

Di banyak kantor, arsip masih tersebar di lemari, map, dan folder komputer. Mencari satu surat bisa makan waktu, dan tidak jelas
siapa yang sedang meminjamnya. ArsipDigital mengumpulkan semuanya di satu tempat:

- setiap arsip mendapat **kode otomatis**, misalnya `HK.01/BKD/2026/0001` (klasifikasi / unit / tahun / nomor urut);
- berkas PDF atau foto pindaian disimpan **beserta versinya**, jadi revisi lama tidak hilang;
- **hak akses per unit**: arsip *rahasia* tidak terlihat oleh staf, arsip unit lain hanya bisa diunduh setelah peminjaman disetujui;
- **peminjaman** tercatat dari pengajuan sampai pengembalian, lengkap dengan tanda terlambat.

## Alur kerjanya

<img src="docs/screenshots/00-alur.webp" alt="Alur: daftarkan arsip, kode otomatis, ajukan pinjam, disetujui arsiparis, unduh lalu kembalikan" width="100%">

## Fitur andalan

### Semua tentang satu arsip di satu halaman
Kode, lokasi rak, tingkat akses, berkas terbaru, riwayat versi, dan status peminjaman.

<img src="docs/screenshots/04-detail-arsip.webp" alt="Detail arsip" width="100%">

### Peminjaman yang tercatat
Arsiparis menyetujui atau menolak pengajuan, mencatat pengembalian, dan melihat yang terlambat.

<img src="docs/screenshots/05-peminjaman.webp" alt="Daftar peminjaman" width="100%">

### Cari arsip dalam hitungan detik
Kata kunci, klasifikasi, unit, tahun, tingkat akses, dan status bisa dikombinasikan.

<img src="docs/screenshots/03-daftar-arsip.webp" alt="Daftar arsip dengan filter" width="100%">

## Tampilan lain

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/01-masuk.webp" alt="Halaman masuk"><br><sub><b>Halaman masuk</b> — Pilih akun demo, langsung masuk.</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/06-laporan.webp" alt="Laporan"><br><sub><b>Laporan</b> — Rekap per klasifikasi, unit, atau tahun.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/07-dasbor-gelap.webp" alt="Tema gelap"><br><sub><b>Tema gelap</b> — Satu klik di tombol bulan/matahari.</sub></td>
    <td width="50%" align="center" valign="top"><img src="docs/screenshots/08-hp.webp" alt="Tampilan di HP" width="240"><br><sub><b>Di HP</b> — Nyaman di HP: menu pindah ke laci samping, tombol yang tidak muat masuk ke menu "Lainnya".</sub></td>
  </tr>
</table>

## Fitur utama

| | |
|---|---|
| **Kode arsip otomatis** | `{klasifikasi}/{unit}/{tahun}/{nomor}`, dibuat sekali dan tidak pernah berubah |
| **Berkas + versi** | PDF, JPG, PNG hingga 2 MB; jenis file dicek dari isinya, bukan dari namanya |
| **Pencarian & filter** | kata kunci, klasifikasi, unit, tahun, tingkat akses, status |
| **Hak akses** | tiga tingkat (*biasa*, *terbatas*, *rahasia*) dan tiga peran (administrator, arsiparis, staf) |
| **Peminjaman** | ajukan → setujui/tolak → kembalikan; satu pinjaman terbuka per arsip; tanda terlambat otomatis |
| **Riwayat lengkap** | setiap perubahan, unggahan versi, dan unduhan tercatat |
| **Dasbor & laporan** | grafik per klasifikasi dan tahun; rekap bisa diekspor ke Excel dan PDF |
| **Tampilan** | hanya dua warna (hijau hutan + krem kraft), tema terang/gelap, animasi halus |
| **Tampilan Situs** | admin bisa mengganti foto dan teks halaman masuk; di demo perubahan hanya tersimpan di browser sendiri |

## Coba sendiri

1. Buka **https://arsipdigital-demo.space.fast/**
2. Klik salah satu akun demo di halaman masuk (kata sandi semua akun: `Demo12345`).

| Peran | Email | Yang bisa dicoba |
|---|---|---|
| Administrator | `admin@arsip-demo.test` | semua fitur, data master, akun, log, Tampilan Situs |
| Arsiparis | `arsiparis@arsip-demo.test` | kelola semua arsip, ubah status, setujui pinjaman |
| Staf · BKD | `staf@arsip-demo.test` | arsip unitnya sendiri, ajukan pinjam arsip unit lain |
| Staf · DINKES | `staf.dinkes@arsip-demo.test` | sama seperti staf BKD, untuk unit lain |

> Coba ini: masuk sebagai **Staf BKD**, buka arsip milik unit lain, ajukan pinjam. Lalu masuk sebagai **Arsiparis** dan setujui.
> Kembali ke akun staf, tombol **Unduh** sekarang aktif.

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Tampilan | TypeScript, Vite (multi-halaman), Bootstrap 5.3, Chart.js, GSAP |
| Server | Hono di Spacefast Functions, validasi dengan zod |
| Database | Space DB (MySQL) di produksi, SQLite di komputer lokal |
| Ekspor | jsPDF + jspdf-autotable, write-excel-file |

## Kualitas & keamanan

- **59 tes otomatis** lulus di SQLite dan MariaDB 10.4: hak akses, unggah berkas, nomor kode, versi, peminjaman, laporan.
- Diuji di browser pada layar 1366 px, 375 px, dan 320 px, lalu dicek ulang di situs live.
- Kata sandi di-hash (PBKDF2), sesi aman (cookie HttpOnly), perlindungan CSRF, batas percobaan login.
- Setiap unduhan dicek hak aksesnya dan dicatat; berkas dikirim sebagai lampiran dengan `nosniff`.

Detail: [laporan uji](docs/TEST_REPORT.md) · [review keamanan](docs/SECURITY_REVIEW.md)

## Jalankan di komputer

Butuh Node.js 22.5 atau lebih baru.

```bash
npm install
npm run dev     # API http://127.0.0.1:8790 (SQLite, data demo terisi otomatis) + web http://localhost:5176
```

Hapus `.data/arsipdigital.sqlite` untuk mengulang dari data demo awal.

```bash
npm run typecheck && npm test && npm run build      # pemeriksaan sebelum rilis
```

## Dokumentasi

[Spesifikasi produk](docs/PRODUCT_SPEC.md) · [Arsitektur](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_DESIGN.md) ·
[API](docs/API_DOCUMENTATION.md) · [Sistem desain](docs/DESIGN_SYSTEM.md) · [Panduan pengguna](docs/USER_GUIDE.md) ·
[Laporan uji](docs/TEST_REPORT.md) · [Review keamanan](docs/SECURITY_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Atribusi open source](OPEN_SOURCE_ATTRIBUTIONS.md)

Bagian dari [portofolio 10 aplikasi web layanan publik](https://github.com/asammanis89/government-portfolio).
Foto halaman masuk: MChe Lee / Unsplash.

## Lisensi

Belum ada lisensi (`UNLICENSED`). Lisensi pustaka pihak ketiga: lihat [OPEN_SOURCE_ATTRIBUTIONS.md](OPEN_SOURCE_ATTRIBUTIONS.md).
