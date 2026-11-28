"""Generates page shells (head + #page markup + module script). Run: python -I scripts/gen-pages.py"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPINNER = '<div class="state-box"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Memuat…</span></div></div>'
DEMO = "Demo portofolio independen — bukan sistem resmi pemerintah. Seluruh data bersifat sintetis."


def page(path, title, body, script, extra="", wrap=True):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    content = f"""    <div id="page" hidden>
{body}
    </div>{extra}""" if wrap else body
    target.write_text(f"""<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <script src="/theme-init.js"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="ArsipDigital — demo sistem pengelolaan arsip dan dokumen (proyek portofolio independen, data sintetis)." />
    <meta name="robots" content="noindex" />
    <title>{title} · ArsipDigital</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  </head>
  <body>
{content}
    <script type="module" src="/src/client/pages/{script}.ts"></script>
  </body>
</html>
""", encoding="utf-8")


HERO_TITLE = "Arsip kantor tertata, mudah dicari, aman dipinjam."
HERO_TEXT = "Simulasi pengelolaan arsip dan dokumen: kode klasifikasi, versi berkas, riwayat perubahan, dan peminjaman dengan persetujuan. Semua arsip di sini adalah data sintetis untuk Kabupaten Contoh (fiktif)."

# ---------------------------------------------------------------- sign-in (split screen)
DEMO_ACCOUNTS = [
    ("admin@arsip-demo.test", "Administrator", "AD", "Semua fitur: master data, akun, log, tampilan"),
    ("arsiparis@arsip-demo.test", "Arsiparis", "AR", "Kelola arsip, status, dan persetujuan pinjam"),
    ("staf@arsip-demo.test", "Staf · BKD", "ST", "Arsip unit sendiri dan pengajuan pinjam"),
]
accounts = "\n".join(
    f"""              <button type="button" class="btn btn-light demo-account" data-email="{e}"><span class="avatar" aria-hidden="true">{ini}</span>
                <span><span class="fw-semibold d-block">{label}</span><span class="small text-muted">{e} — {hint}</span></span></button>"""
    for e, label, ini, hint in DEMO_ACCOUNTS
)
page("index.html", "Masuk", f"""    <a class="visually-hidden-focusable btn btn-light position-absolute m-2" style="z-index:1100" href="#login-form">Lewati ke formulir masuk</a>
    <div class="demo-banner" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>{DEMO}</div>
    <div class="auth-page">
      <section class="auth-hero" aria-label="Tentang aplikasi" data-editable-bg="banner">
        <div class="brand"><img src="/favicon.svg" alt="" width="44" height="44" /><span>ArsipDigital</span></div>
        <div><span class="eyebrow">Kabupaten Contoh · fiktif</span></div>
        <h1 data-editable="hero_title">{HERO_TITLE}</h1>
        <p class="lede" data-editable="hero_text">{HERO_TEXT}</p>
        <p class="credit">Foto: MChe Lee / Unsplash · Proyek portofolio independen, tidak berafiliasi dengan instansi pemerintah mana pun.</p>
      </section>
      <main class="auth-form" id="main">
        <button type="button" class="theme-toggle auth-theme" data-theme-toggle aria-label="Tema gelap" aria-pressed="false"><i class="bi bi-moon-stars-fill icon-to-dark" aria-hidden="true"></i><i class="bi bi-sun-fill icon-to-light" aria-hidden="true"></i></button>
        <div class="auth-card">
          <h2 class="mb-1">Masuk</h2>
          <p class="text-muted mb-4">Silakan masuk dengan akun Anda, atau pilih salah satu akun demo di bawah.</p>
          <div id="login-alert" class="alert d-none" role="alert"></div>
          <form id="login-form" novalidate>
            <div class="mb-3">
              <label for="email" class="form-label">Email</label>
              <input type="email" class="form-control form-control-lg" id="email" name="email" autocomplete="username" required maxlength="150" />
            </div>
            <div class="mb-3">
              <label for="password" class="form-label">Kata sandi</label>
              <div class="input-group">
                <input type="password" class="form-control form-control-lg" id="password" name="password" autocomplete="current-password" required maxlength="200" />
                <button class="btn btn-light" type="button" id="toggle-password" aria-label="Tampilkan kata sandi"><i class="bi bi-eye" aria-hidden="true"></i></button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-lg w-100" id="login-submit">Masuk</button>
          </form>
          <div class="mt-4">
            <div class="label-caps mb-2">Akun demo · kata sandi <code>Demo12345</code></div>
            <div class="d-grid gap-2">
{accounts}
            </div>
          </div>
        </div>
      </main>
    </div>""", "login", wrap=False)

# ---------------------------------------------------------------- dashboard
page("app/dashboard.html", "Dasbor", f"""      <div class="page-header"><div><h1>Dasbor</h1><p class="lead-sm" id="dash-sub">Ringkasan arsip dan peminjaman.</p></div>
        <a class="btn btn-primary" href="/app/archive-form.html"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Arsip Baru</a></div>
      <div id="dash-body">{SPINNER}</div>""", "dashboard")

# ---------------------------------------------------------------- archive list
page("app/archives.html", "Arsip", """      <div class="page-header"><div><h1>Arsip</h1><p class="lead-sm" id="list-sub">Daftar arsip yang dapat Anda lihat.</p></div>
        <a class="btn btn-primary" id="new-archive" href="/app/archive-form.html"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Arsip Baru</a></div>
      <div class="card mb-3"><div class="card-body"><form id="filters" class="row g-2 align-items-end filter-bar" role="search" aria-label="Saring arsip">
        <div class="col-12 col-lg-4"><label class="form-label" for="f-q">Kata kunci</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" placeholder="Kode, judul, deskripsi, atau lokasi" /></div>
        <div class="col-6 col-md-4 col-lg-2"><label class="form-label" for="f-classification">Klasifikasi</label><select class="form-select" id="f-classification" name="classification_id"></select></div>
        <div class="col-6 col-md-4 col-lg-2"><label class="form-label" for="f-unit">Unit</label><select class="form-select" id="f-unit" name="unit_id"></select></div>
        <div class="col-6 col-md-4 col-lg-1"><label class="form-label" for="f-year">Tahun</label><input type="number" class="form-control" id="f-year" name="year" min="1900" max="2100" inputmode="numeric" /></div>
        <div class="col-6 col-md-4 col-lg-1"><label class="form-label" for="f-access">Akses</label><select class="form-select" id="f-access" name="access_level"></select></div>
        <div class="col-6 col-md-4 col-lg-1"><label class="form-label" for="f-status">Status</label><select class="form-select" id="f-status" name="status"></select></div>
        <div class="col-6 col-md-4 col-lg-1"><button type="reset" class="btn btn-light w-100" title="Hapus semua filter"><i class="bi bi-x-circle me-1" aria-hidden="true"></i>Reset</button></div>
      </form></div></div>
      <div class="card"><div class="card-header justify-content-between"><span><i class="bi bi-archive me-1" aria-hidden="true"></i>Hasil</span><span class="filter-count" id="result-count" aria-live="polite"></span></div>
        <div class="table-responsive"><table class="table table-hover table-stack">
        <thead><tr><th>Kode</th><th>Judul</th><th>Klasifikasi</th><th>Unit</th><th>Tahun</th><th>Akses</th><th>Status</th><th>Berkas</th></tr></thead>
        <tbody id="rows"></tbody></table></div><div id="empty"></div><div id="pager"></div></div>""", "archives")

ACTION_MODAL = """
    <div class="modal fade" id="action-modal" tabindex="-1" aria-labelledby="action-title" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="action-form" novalidate>
        <div class="modal-header"><h2 class="modal-title fs-5" id="action-title">Aksi</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
        <div class="modal-body" id="action-fields"></div>
        <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button><button type="submit" class="btn btn-primary" id="action-submit">Kirim</button></div>
      </form></div>
    </div>"""

# ---------------------------------------------------------------- archive detail
page("app/archive.html", "Detail Arsip", f"""      <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/app/archives.html">Arsip</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Detail</li></ol></nav>
      <div id="detail">{SPINNER}</div>""", "archive", ACTION_MODAL)

# ---------------------------------------------------------------- archive form
page("app/archive-form.html", "Formulir Arsip", """      <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/app/archives.html">Arsip</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Arsip baru</li></ol></nav>
      <div class="page-header"><div><h1 id="form-title">Arsip Baru</h1><p class="lead-sm" id="form-lead">Isi data arsip dan unggah berkasnya. Kode arsip dibuat otomatis dari klasifikasi, unit, dan tahun.</p></div></div>
      <div id="form-state"></div>
      <form id="archive-form" class="card" novalidate hidden><div class="card-body"><div class="row g-3">
        <div class="col-12"><label class="form-label" for="title">Judul arsip *</label><input class="form-control" id="title" name="title" required minlength="5" maxlength="200" /></div>
        <div class="col-12"><label class="form-label" for="description">Deskripsi *</label><textarea class="form-control" id="description" name="description" rows="3" required minlength="10" maxlength="2000"></textarea></div>
        <div class="col-md-6"><label class="form-label" for="classification_id">Klasifikasi *</label><select class="form-select" id="classification_id" name="classification_id" required></select></div>
        <div class="col-md-6"><label class="form-label" for="unit_id">Unit pemilik *</label><select class="form-select" id="unit_id" name="unit_id" required aria-describedby="unit-help"></select><div class="form-text" id="unit-help"></div></div>
        <div class="col-md-4"><label class="form-label" for="document_date">Tanggal dokumen *</label><input type="date" class="form-control" id="document_date" name="document_date" required /></div>
        <div class="col-md-8"><label class="form-label" for="location">Lokasi fisik</label><input class="form-control" id="location" name="location" maxlength="150" placeholder="mis. Ruang Arsip 1 / Rak B / Boks 12" aria-describedby="location-help" /><div class="form-text" id="location-help">Tulis ruang, rak, dan boks tempat arsip fisik disimpan. Kosongkan bila hanya ada versi digital.</div></div>
        <div class="col-md-6"><label class="form-label" for="access_level">Tingkat akses *</label><select class="form-select" id="access_level" name="access_level" required aria-describedby="access-help"></select><div class="form-text" id="access-help">Biasa: dapat dilihat semua unit. Terbatas: berkas hanya untuk unit pemilik. Rahasia: hanya administrator dan arsiparis.</div></div>
        <div class="col-12" id="file-fields"><div class="row g-3">
          <div class="col-md-6"><label class="form-label" for="file">Berkas arsip *</label><input type="file" class="form-control" id="file" name="file" accept="application/pdf,image/jpeg,image/png" aria-describedby="file-help" /><div class="form-text" id="file-help">PDF, JPG, atau PNG, maksimal 2 MB.</div></div>
          <div class="col-md-6"><label class="form-label" for="note">Catatan versi</label><input class="form-control" id="note" name="note" maxlength="300" placeholder="mis. Hasil pindai dokumen asli" /></div>
        </div></div>
      </div></div>
      <div class="card-footer bg-transparent d-flex justify-content-end gap-2"><a class="btn btn-light" href="/app/archives.html" id="cancel">Batal</a><button type="submit" class="btn btn-primary" id="save"><i class="bi bi-check2 me-1" aria-hidden="true"></i>Simpan arsip</button></div></form>""", "archive-form")

# ---------------------------------------------------------------- loans
page("app/loans.html", "Peminjaman", """      <div class="page-header"><div><h1>Peminjaman</h1><p class="lead-sm" id="loans-sub">Pengajuan dan riwayat peminjaman arsip. Ajukan peminjaman dari halaman detail arsip.</p></div>
        <a class="btn btn-light" href="/app/archives.html"><i class="bi bi-search me-1" aria-hidden="true"></i>Cari arsip untuk dipinjam</a></div>
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
        <nav aria-label="Cakupan peminjaman"><ul class="nav nav-pills gap-2" id="scope-tabs"></ul></nav>
        <form id="filters" class="d-flex align-items-center gap-2" role="search" aria-label="Saring peminjaman"><label class="small text-muted text-nowrap" for="f-status">Status</label><select class="form-select form-select-sm" id="f-status" name="status"></select></form>
      </div>
      <div class="card"><div class="table-responsive"><table class="table table-hover table-stack">
        <thead><tr><th>Arsip</th><th>Peminjam</th><th>Keperluan</th><th>Status</th><th>Diajukan</th><th>Jatuh tempo</th><th class="text-end">Aksi</th></tr></thead>
        <tbody id="rows"></tbody></table></div><div id="empty"></div><div id="pager"></div></div>""", "loans", ACTION_MODAL)

# ---------------------------------------------------------------- master data (crud-page helper)
CRUD_MODAL = """
    <div class="modal fade" id="crud-modal" tabindex="-1" aria-labelledby="crud-title" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="crud-form" novalidate>
        <div class="modal-header"><h2 class="modal-title fs-5" id="crud-title">Data</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
        <div class="modal-body" id="crud-fields"></div>
        <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button><button type="submit" class="btn btn-primary" id="crud-submit">Simpan</button></div>
      </form></div>
    </div>"""


def crud_page(file, title, lead, thead, add):
    page(f"app/{file}.html", title, f"""      <div class="page-header"><div><h1>{title}</h1><p class="lead-sm">{lead}</p></div>
        <button class="btn btn-primary" id="add"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>{add}</button></div>
      <div class="card"><div class="table-responsive"><table class="table table-hover table-stack">
        <thead><tr>{thead}<th class="text-end">Aksi</th></tr></thead><tbody id="rows"></tbody></table></div><div id="empty"></div></div>""", file, CRUD_MODAL)


crud_page("classifications", "Klasifikasi Arsip", "Kode klasifikasi, masa simpan (retensi), dan tingkat akses bawaan. Klasifikasi yang masih dipakai arsip tidak dapat dihapus.",
          "<th>Kode</th><th>Nama</th><th>Retensi</th><th>Akses bawaan</th><th>Arsip</th>", "Tambah Klasifikasi")
crud_page("units", "Unit Kerja", "Unit pemilik arsip (fiktif). Kode unit menjadi bagian dari kode arsip.",
          "<th>Kode</th><th>Nama</th><th>Arsip</th><th>Akun</th>", "Tambah Unit")

# ---------------------------------------------------------------- reports
page("app/reports.html", "Laporan", f"""      <div class="page-header"><div><h1>Laporan Arsip</h1><p class="lead-sm">Rekap jumlah arsip menurut klasifikasi, unit, atau tahun, beserta ringkasan peminjaman.</p></div>
        <div class="d-flex flex-wrap gap-2 no-print"><button class="btn btn-light" id="export-xlsx" disabled><i class="bi bi-file-earmark-spreadsheet me-1" aria-hidden="true"></i>Unduh Excel</button>
        <button class="btn btn-light" id="export-pdf" disabled><i class="bi bi-file-earmark-pdf me-1" aria-hidden="true"></i>Unduh PDF</button></div></div>
      <div class="card mb-3"><div class="card-body"><form id="filters" class="row g-2 align-items-end filter-bar" aria-label="Pengaturan laporan">
        <div class="col-sm-6 col-md-4"><label class="form-label" for="f-group">Kelompokkan menurut</label><select class="form-select" id="f-group" name="group"><option value="classification">Klasifikasi</option><option value="unit">Unit kerja</option><option value="year">Tahun</option></select></div>
        <div class="col-sm-6 col-md-3"><label class="form-label" for="f-year">Tahun arsip</label><input type="number" class="form-control" id="f-year" name="year" min="1900" max="2100" inputmode="numeric" placeholder="Semua tahun" /></div>
      </form></div></div>
      <div id="report-body">{SPINNER}</div>""", "reports")

# ---------------------------------------------------------------- users
page("app/users.html", "Akun Pengguna", """      <div class="page-header">
        <div><h1>Akun Pengguna</h1><p class="lead-sm">Kelola akun administrator, arsiparis, dan staf. Staf wajib terhubung ke satu unit kerja. Tidak ada pendaftaran publik.</p></div>
        <button class="btn btn-primary" id="add"><i class="bi bi-person-plus me-1" aria-hidden="true"></i>Tambah Akun</button>
      </div>
      <div class="card mb-3"><div class="card-body">
        <form id="filters" class="row g-2 align-items-end filter-bar" role="search" aria-label="Saring akun">
          <div class="col-md-6"><label class="form-label" for="f-q">Cari nama / email</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" /></div>
          <div class="col-md-4"><label class="form-label" for="f-role">Peran</label><select class="form-select" id="f-role" name="role"></select></div>
        </form>
      </div></div>
      <div class="card">
        <div class="table-responsive">
          <table class="table table-hover table-stack">
            <thead><tr><th>Nama</th><th>Peran</th><th>Unit</th><th>Status</th><th>Login terakhir</th><th class="text-end">Aksi</th></tr></thead>
            <tbody id="rows"></tbody>
          </table>
        </div>
        <div id="empty"></div>
        <div id="pager"></div>
      </div>""", "users", """
    <div class="modal fade" id="user-modal" tabindex="-1" aria-labelledby="user-title" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered">
        <form class="modal-content" id="user-form" novalidate>
          <div class="modal-header"><h2 class="modal-title fs-5" id="user-title">Akun</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
          <div class="modal-body">
            <div class="mb-3"><label class="form-label" for="u-name">Nama *</label><input class="form-control" id="u-name" name="name" required maxlength="100" /></div>
            <div class="mb-3"><label class="form-label" for="u-email">Email *</label><input type="email" class="form-control" id="u-email" name="email" required maxlength="150" /></div>
            <div class="mb-3"><label class="form-label" for="u-role">Peran *</label><select class="form-select" id="u-role" name="role" required></select></div>
            <div class="mb-3"><label class="form-label" for="u-unit">Unit kerja <span id="unit-required">*</span></label><select class="form-select" id="u-unit" name="unit_id" aria-describedby="unit-help"></select><div class="form-text" id="unit-help">Wajib untuk peran staf.</div></div>
            <div class="mb-3"><label class="form-label" for="u-password">Kata sandi <span id="pw-required">*</span></label>
              <input type="password" class="form-control" id="u-password" name="password" autocomplete="new-password" maxlength="100" aria-describedby="pw-help" />
              <div class="form-text" id="pw-help">Minimal 8 karakter, mengandung huruf dan angka.</div></div>
            <div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="u-active" name="is_active" checked /><label class="form-check-label" for="u-active">Akun aktif</label></div>
          </div>
          <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button><button type="submit" class="btn btn-primary" id="user-submit">Simpan</button></div>
        </form>
      </div>
    </div>""")

# ---------------------------------------------------------------- activity log
page("app/activity.html", "Log Aktivitas", """      <div class="page-header"><div><h1>Log Aktivitas</h1><p class="lead-sm">Jejak audit: siapa melakukan apa dan kapan. Log tidak dapat diubah melalui aplikasi.</p></div></div>
      <div class="card mb-3"><div class="card-body">
        <form id="filters" class="row g-2 align-items-end filter-bar" role="search" aria-label="Saring log">
          <div class="col-md-4"><label class="form-label" for="f-q">Cari deskripsi / pengguna</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" /></div>
          <div class="col-md-3"><label class="form-label" for="f-action">Aksi</label><select class="form-select" id="f-action" name="action"></select></div>
          <div class="col-6 col-md-2"><label class="form-label" for="f-from">Dari</label><input type="date" class="form-control" id="f-from" name="from" /></div>
          <div class="col-6 col-md-2"><label class="form-label" for="f-to">Sampai</label><input type="date" class="form-control" id="f-to" name="to" /></div>
          <div class="col-md-1"><button type="reset" class="btn btn-light w-100">Reset</button></div>
        </form>
      </div></div>
      <div class="card">
        <div class="table-responsive">
          <table class="table table-stack">
            <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Deskripsi</th><th>IP</th></tr></thead>
            <tbody id="rows"></tbody>
          </table>
        </div>
        <div id="empty"></div>
        <div id="pager"></div>
      </div>""", "activity")

# ---------------------------------------------------------------- account
page("app/account.html", "Kata Sandi", """      <div class="page-header"><div><h1>Akun &amp; Kata Sandi</h1><p class="lead-sm">Informasi akun Anda dan penggantian kata sandi.</p></div></div>
      <div class="row g-3">
        <div class="col-lg-5"><div class="card h-100"><div class="card-header"><i class="bi bi-person-badge" aria-hidden="true"></i>Informasi akun</div><div class="card-body"><dl class="dl-grid" id="account-info"></dl></div></div></div>
        <div class="col-lg-7"><form class="card" id="password-form" novalidate>
          <div class="card-header"><i class="bi bi-shield-lock" aria-hidden="true"></i>Ganti kata sandi</div>
          <div class="card-body">
            <div class="alert alert-info alert-note small"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Akun demo dipakai bersama. Data demo dapat dipulihkan administrator kapan saja.</div>
            <div class="mb-3"><label class="form-label" for="current_password">Kata sandi saat ini *</label><input type="password" class="form-control" id="current_password" name="current_password" autocomplete="current-password" required /></div>
            <div class="mb-3"><label class="form-label" for="password">Kata sandi baru *</label><input type="password" class="form-control" id="password" name="password" autocomplete="new-password" required minlength="8" maxlength="100" aria-describedby="password-help" /><div class="form-text" id="password-help">Minimal 8 karakter, mengandung huruf dan angka. Sesi di perangkat lain akan diakhiri.</div></div>
            <div><label class="form-label" for="password_confirmation">Ulangi kata sandi baru *</label><input type="password" class="form-control" id="password_confirmation" name="password_confirmation" autocomplete="new-password" required /></div>
          </div>
          <div class="card-footer bg-transparent text-end"><button type="submit" class="btn btn-primary" id="password-submit">Simpan kata sandi</button></div>
        </form></div>
      </div>""", "account")

# ---------------------------------------------------------------- site appearance (browser-only overrides)
page("app/site.html", "Tampilan Situs", f"""      <div class="page-header"><div><h1>Tampilan Situs</h1><p class="lead-sm">Ganti foto dan teks di halaman masuk.</p></div>
        <div class="d-flex flex-wrap gap-2"><a class="btn btn-light" href="/"><i class="bi bi-eye me-1" aria-hidden="true"></i>Lihat hasil</a>
        <button type="button" class="btn btn-outline-ink" id="reset-site"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Kembalikan ke bawaan</button></div></div>
      <div class="alert alert-info alert-note small" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Perubahan di halaman ini hanya tersimpan di browser Anda. Pengunjung lain tetap melihat tampilan bawaan.</div>
      <div class="row g-3">
        <div class="col-lg-7"><div class="card h-100">
          <div class="card-header"><i class="bi bi-image" aria-hidden="true"></i>Foto halaman masuk</div>
          <div class="card-body">
            <img class="preview-img rounded-3 mb-3" id="banner-preview" src="/img/shelves.webp" alt="Pratinjau foto halaman masuk" width="800" height="450" />
            <div class="dropzone" id="banner-drop">
              <i class="bi bi-cloud-arrow-up fs-2 text-primary d-block mb-1" aria-hidden="true"></i>
              <p class="mb-3">Seret foto ke sini, atau pilih dari perangkat Anda.</p>
              <div class="text-start mx-auto" style="max-width: 26rem">
                <label class="form-label" for="banner-file">Pilih foto</label>
                <input class="form-control" type="file" id="banner-file" name="banner" accept="image/jpeg,image/png,image/webp" aria-describedby="banner-file-help banner-file-error" />
                <div class="invalid-feedback" id="banner-file-error"></div>
                <div class="form-text" id="banner-file-help">JPG, PNG, atau WebP, maksimal 2 MB. Foto tegak atau lebar (mis. 1600 × 1000 piksel) sama-sama pas.</div>
              </div>
            </div>
          </div>
        </div></div>
        <div class="col-lg-5"><form class="card h-100" id="text-form" novalidate>
          <div class="card-header"><i class="bi bi-fonts" aria-hidden="true"></i>Teks halaman masuk</div>
          <div class="card-body">
            <div class="mb-3"><label class="form-label" for="hero_title">Judul</label><input class="form-control" id="hero_title" name="hero_title" placeholder="{HERO_TITLE}" aria-describedby="text-help" /></div>
            <div class="mb-3"><label class="form-label" for="hero_text">Keterangan</label><textarea class="form-control" id="hero_text" name="hero_text" rows="4" placeholder="{HERO_TEXT}" aria-describedby="text-help"></textarea></div>
            <div class="form-text" id="text-help">Biarkan kosong untuk memakai teks bawaan.</div>
          </div>
          <div class="card-footer bg-transparent text-end"><button type="submit" class="btn btn-primary" id="text-submit">Simpan teks</button></div>
        </form></div>
      </div>""", "site")
print("pages written")
