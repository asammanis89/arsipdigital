# ArsipDigital — Panduan Pengguna

> **Demo portofolio independen.** ArsipDigital bukan sistem resmi dan tidak terhubung dengan sistem pemerintah mana pun.
> "Kabupaten Contoh", unit kerja, nama orang, arsip, dan berkasnya adalah **data sintetis**. Skema klasifikasi (`UM.01`, `KP.01`, dan
> seterusnya) beserta masa retensinya adalah **skema sederhana buatan sendiri untuk demo ini**, bukan klasifikasi arsip atau jadwal
> retensi arsip resmi.

## Masuk
Buka https://arsipdigital-demo.space.fast/, lalu pilih salah satu tombol akun demo atau ketik email dan kata sandi. Kata sandi semua
akun demo adalah `Demo12345`.

| Akun | Peran |
|---|---|
| `admin@arsip-demo.test` | Administrator |
| `arsiparis@arsip-demo.test` | Arsiparis |
| `staf@arsip-demo.test` | Staf Badan Kepegawaian Daerah (BKD) |
| `staf.dinkes@arsip-demo.test` | Staf Dinas Kesehatan (DINKES) |

Setelah 5 kali gagal masuk dalam 1 menit, tunggu sebentar sebelum mencoba lagi. Sesi berakhir setelah 8 jam.

## Tampilan aplikasi
- Menu ada di **lajur ikon kiri**. Di ponsel atau layar sempit, tekan tombol menu (☰) di kiri atas.
- Kotak **Cari arsip** di bagian atas mencari kode, judul, deskripsi, atau lokasi arsip.
- Bila tombol di bagian atas halaman tidak muat, sebagian tombol pindah ke menu **Lainnya** (ikon titik tiga).
- Tombol bulan/matahari mengganti tema terang dan gelap. Pilihan disimpan di browser; kunjungan pertama mengikuti pengaturan perangkat.

## Tingkat akses dan status arsip
| Tingkat akses | Siapa yang dapat melihat | Siapa yang dapat mengunduh berkas |
|---|---|---|
| **Biasa** | semua akun (staf unit lain hanya melihat datanya) | unit pemilik, arsiparis, administrator, peminjam yang disetujui |
| **Terbatas** | unit pemilik, arsiparis, administrator | unit pemilik, arsiparis, administrator |
| **Rahasia** | hanya arsiparis dan administrator | hanya arsiparis dan administrator |

Status arsip: **Aktif** (masih sering dipakai), **Inaktif** (disimpan di depo), **Usul musnah** (diusulkan untuk dimusnahkan). Status ini
hanya simulasi dan tidak mengikuti prosedur penyusutan arsip resmi.

## Staf
1. **Dasbor** menampilkan jumlah arsip yang dapat Anda lihat, grafik per klasifikasi dan per tahun, pinjaman Anda, dan aktivitas terbaru.
2. **Arsip** menampilkan daftar arsip. Saring dengan kata kunci, klasifikasi, unit, tahun, tingkat akses, atau status. Tekan **Reset**
   untuk menghapus semua saringan.
3. **Arsip Baru**: isi judul (minimal 5 karakter), deskripsi (minimal 10 karakter), klasifikasi, tanggal dokumen (tidak boleh di masa
   depan), lokasi fisik bila ada (mis. "Ruang Arsip 1 / Rak B / Boks 12"), dan tingkat akses. Unggah berkas PDF, JPG, atau PNG paling
   besar 2 MB. Arsip otomatis menjadi milik unit Anda, dan staf tidak dapat memilih tingkat akses Rahasia.
4. Setelah disimpan, sistem membuat **kode arsip** dengan pola `klasifikasi/unit/tahun/nomor urut`, misalnya `HK.01/BKD/2026/0001`.
   Kode ini tidak berubah walaupun data arsip diubah kemudian.
5. Di halaman detail arsip unit Anda, tekan **Ubah data** untuk mengubah data arsip, atau **Unggah versi baru** untuk menambah berkas
   versi berikutnya dengan catatan perubahan (minimal 5 karakter). Versi lama tetap tersimpan dan dapat diunduh.
6. **Meminjam arsip unit lain:** buka detail arsip, tekan **Ajukan peminjaman**, isi keperluan (minimal 10 karakter) dan lama pinjam
   (1–14 hari). Setelah arsiparis menyetujui, tombol **Unduh berkas** muncul selama masa pinjam. Satu arsip hanya dapat memiliki satu
   pengajuan atau pinjaman yang masih berjalan.
7. **Peminjaman → Pinjaman saya** menampilkan status pengajuan Anda: Menunggu persetujuan, Dipinjam, Dikembalikan, atau Ditolak
   (dengan catatan alasan). Tanda **Terlambat** muncul bila arsip belum dikembalikan setelah jatuh tempo.

## Arsiparis
Arsiparis dapat melihat dan mengunduh semua arsip, termasuk yang Rahasia, serta mencatat arsip untuk unit mana pun.
- **Ubah status** di halaman detail arsip: pilih status baru dan, bila perlu, tulis catatan. Catatan tersimpan di riwayat arsip.
- **Peminjaman → Semua peminjaman**: tekan **Setujui** (lama pinjam terisi sesuai permintaan dan boleh diubah, 1–14 hari) atau **Tolak** (alasan minimal 5 karakter) pada pengajuan, dan **Kembalikan**
  saat arsip sudah kembali. Jatuh tempo dihitung dari tanggal persetujuan ditambah lama pinjam yang diajukan peminjam.
- **Laporan**: kelompokkan menurut klasifikasi, unit kerja, atau tahun, dan isi tahun arsip bila perlu. Laporan menampilkan jumlah arsip
  per status, arsip yang sedang dipinjam, dan ringkasan peminjaman (total, sudah kembali, terlambat, rata-rata lama pinjam).
  Tekan **Unduh Excel** atau **Unduh PDF** untuk menyimpan laporan.
- **Klasifikasi**: tambah atau ubah kode klasifikasi, masa retensi aktif dan inaktif, serta tingkat akses bawaan. Klasifikasi yang masih
  dipakai arsip tidak dapat dihapus. Mengubah kode klasifikasi tidak mengubah kode arsip yang sudah ada.

## Administrator
Semua fitur arsiparis, ditambah:
- **Hapus** arsip di halaman detail. Arsip yang pernah dipinjam tidak dapat dihapus; ubah statusnya bila perlu.
- **Unit kerja**: tambah, ubah, atau hapus unit. Unit yang masih memiliki arsip atau akun tidak dapat dihapus.
- **Akun pengguna**: buat akun baru, ubah peran, unit, atau status aktif, dan atur ulang kata sandi. Akun staf wajib memilih unit kerja.
  Akun yang memiliki riwayat peminjaman tidak dapat dihapus, jadi nonaktifkan saja. Empat akun demo bersama dilindungi: email, peran,
  status, dan kata sandinya tidak dapat diubah, dan akunnya tidak dapat dihapus.
- **Log aktivitas**: jejak masuk, keluar, perubahan data, unggahan, unduhan, dan peminjaman. Saring menurut kata kunci, aksi, dan tanggal.
- **Pulihkan data demo** (tombol di bagian bawah dasbor): menghapus semua perubahan dan mengisi ulang data demo. Setelah itu semua
  pengguna perlu masuk kembali.

## Tampilan Situs (khusus administrator)
Menu **Tampilan Situs** dipakai untuk mengganti foto dan teks di halaman masuk.
1. Pilih atau seret foto ke kotak **Foto halaman masuk**. Format JPG, PNG, atau WebP, paling besar 2 MB. Berkas lain, termasuk SVG, ditolak.
2. Ubah **Judul** dan **Keterangan**, lalu tekan **Simpan teks**. Kolom yang dikosongkan kembali ke teks bawaan.
3. Tekan **Lihat hasil** untuk membuka halaman masuk.
4. **Kembalikan ke bawaan** menghapus semua perubahan.

Karena ini demo publik, perubahan hanya tersimpan di browser yang Anda pakai (IndexedDB/localStorage). Pengunjung lain tetap melihat
tampilan bawaan, dan perubahan hilang bila data situs di browser dihapus.

## Kata sandi
Menu **Kata sandi** dipakai untuk mengganti kata sandi akun Anda sendiri (minimal 8 karakter, berisi huruf dan angka). Sesi di perangkat
lain akan diakhiri. Kata sandi akun demo bersama tidak dapat diganti; buat akun baru melalui **Akun pengguna** untuk mencoba fitur ini.
