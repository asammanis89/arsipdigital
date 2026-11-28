<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-on-dark.svg">
  <img src="public/brand/logo.svg" alt="ArsipDigital" height="64">
</picture>

### Arsip kantor tertata, mudah dicari, dan aman dipinjam

Aplikasi web untuk mencatat arsip dan dokumen kantor: setiap berkas punya kode, riwayat versi, hak akses, dan catatan peminjaman.

[**Coba demo langsung →**](https://arsipdigital-demo.space.fast/) &nbsp;·&nbsp; [Panduan pengguna](docs/USER_GUIDE.md) &nbsp;·&nbsp; [Dokumentasi teknis](#dokumentasi)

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

```mermaid
flowchart LR
  A[Staf atau arsiparis<br/>mendaftarkan arsip + berkas] --> B[Kode arsip dibuat otomatis]
  B --> C[Berkas bisa diperbarui<br/>versi 1, 2, 3 ...]
  B --> D[Staf unit lain<br/>mengajukan pinjam]
  D --> E{Arsiparis}
  E -- setujui --> F[Berkas bisa diunduh<br/>selama dipinjam]
  E -- tolak --> G[Pengajuan ditutup<br/>dengan alasan]
  F --> H[Dikembalikan<br/>akses ditutup lagi]
  H --> I[Laporan rekap<br/>Excel / PDF]
```

## Lihat tampilannya

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-masuk.webp" alt="Halaman masuk dengan foto rak arsip dan pilihan akun demo"><br><sub><b>Halaman masuk</b> — pilih akun demo, langsung masuk.</sub></td>
    <td width="50%"><img src="docs/screenshots/03-daftar-arsip.webp" alt="Daftar arsip dengan filter klasifikasi, unit, tahun, akses, dan status"><br><sub><b>Daftar arsip</b> — cari dengan kode, judul, atau lokasi rak.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/04-detail-arsip.webp" alt="Detail arsip berisi metadata, berkas saat ini, riwayat versi, dan status peminjaman"><br><sub><b>Detail arsip</b> — metadata, berkas, versi, dan riwayat.</sub></td>
    <td><img src="docs/screenshots/05-peminjaman.webp" alt="Daftar peminjaman dengan tombol setujui, tolak, dan kembalikan"><br><sub><b>Peminjaman</b> — setujui, tolak, atau catat pengembalian.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/06-laporan.webp" alt="Halaman laporan rekap per klasifikasi dengan ekspor Excel dan PDF"><br><sub><b>Laporan</b> — rekap per klasifikasi, unit, atau tahun.</sub></td>
    <td><img src="docs/screenshots/07-dasbor-gelap.webp" alt="Dasbor dalam tema gelap"><br><sub><b>Tema gelap</b> — satu klik di tombol bulan/matahari.</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/08-hp.webp" alt="Tampilan daftar arsip di layar HP" width="300"><br><sub>Nyaman dipakai di HP: menu pindah ke laci samping, tombol yang tidak muat masuk ke menu "Lainnya".</sub></p>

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
