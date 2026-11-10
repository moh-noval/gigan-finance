# PROJECT: APLIKASI PENCATATAN KEUANGAN PERSONAL & KELUARGA

Bertindaklah sebagai Senior Software Architect, Senior React Native Developer, UI/UX Designer, Database Architect, dan Mobile Application Engineer.

Saya ingin membangun aplikasi mobile untuk pencatatan keuangan pribadi dan keluarga yang modern, cepat, akurat, aman, serta mendukung penggunaan online dan offline.

Aplikasi ini memungkinkan pengguna mencatat pemasukan, pengeluaran, tabungan, tujuan keuangan (financial goals), tabungan anak, dan berbagai kebutuhan keuangan lainnya.

Prioritas utama aplikasi adalah privasi pengguna. Data keuangan harus tetap berada di Google Spreadsheet milik masing-masing pengguna, sedangkan Supabase hanya digunakan untuk mengelola identitas pengguna, biodata, workspace, keanggotaan keluarga, statistik aplikasi, dan administrasi aplikasi.

Aplikasi harus benar-benar berfungsi, bukan sekadar prototype atau UI demonstrasi.

---

# 1. TEKNOLOGI YANG DIGUNAKAN

Gunakan teknologi berikut:

### Mobile Application
- React Native.
- TypeScript.
- Expo.
- Expo Router untuk navigasi.
- Component-based architecture.
- State management yang sesuai dengan kebutuhan aplikasi.
- SQLite untuk database lokal.
- Expo SecureStore untuk penyimpanan token dan informasi sensitif.
- Expo Camera atau library kamera yang kompatibel.
- Expo FileSystem untuk pengelolaan file lokal.

### Cloud Backend
- Supabase sebagai backend administrasi aplikasi.
- Supabase Authentication untuk registrasi dan autentikasi.
- Supabase PostgreSQL untuk data administrasi.
- Supabase Row Level Security (RLS) untuk pengamanan data.
- Google Sheets API sebagai database keuangan milik pengguna.
- Google Drive API untuk penyimpanan foto struk.
- AI API/OCR untuk membaca struk belanja.

### Application Update
- Expo EAS Update untuk pembaruan OTA yang kompatibel.
- Google Play Store untuk distribusi dan pembaruan native Android.
- Apple App Store untuk distribusi dan pembaruan native iOS.

### Code Quality
- ESLint.
- Prettier.
- TypeScript strict mode.
- Unit testing.
- Integration testing.

Aplikasi wajib mendukung Android dan iOS.

---

# 2. KONSEP UTAMA APLIKASI

Aplikasi memiliki dua jenis penggunaan:

1. Personal.
2. Family.

Ketika pertama kali digunakan, setiap pengguna wajib melakukan registrasi.

Setelah registrasi berhasil, aplikasi secara otomatis membuat personal workspace.

Pengguna dapat menggunakan aplikasi secara personal tanpa harus bergabung dengan keluarga.

Jika ingin menggunakan aplikasi bersama keluarga, pengguna dapat membuat workspace keluarga atau bergabung dengan workspace keluarga milik orang lain.

Satu pengguna dapat memiliki beberapa workspace sekaligus, misalnya:
- Personal.
- Keluarga sendiri.
- Keluarga orang tua.
- Workspace keluarga lainnya.

Pengguna dapat berpindah workspace tanpa mencampurkan data keuangan antar-workspace.

---

# 3. SISTEM REGISTRASI DAN AUTENTIKASI PENGGUNA

Gunakan Supabase Authentication.

### A. Registrasi

Setiap pengguna wajib melakukan registrasi sebelum menggunakan aplikasi.

Informasi yang wajib dikumpulkan:
- Nama lengkap.
- Alamat lengkap.

Informasi sistem:
- User ID (UUID).
- Email atau nomor telepon untuk autentikasi.
- Created_at.
- Updated_at.
- Status akun.
- Last_active_at.

Pertimbangkan metode autentikasi email/password atau OTP yang sesuai dengan kebutuhan aplikasi.

Alur registrasi:

1. Pengguna membuka aplikasi.
2. Menampilkan Splash Screen.
3. Menampilkan informasi privasi aplikasi.
4. Pengguna membaca dan menyetujui Privacy Policy dan Terms of Service.
5. Pengguna melakukan registrasi.
6. Sistem menyimpan identitas autentikasi di Supabase Auth.
7. Sistem menyimpan biodata di tabel profiles.
8. Sistem membuat personal workspace secara otomatis.
9. Pengguna diarahkan ke dashboard.

### B. Autentikasi

- Pengguna cukup melakukan registrasi satu kali.
- Sesi autentikasi disimpan dengan aman.
- Pengguna tidak perlu login setiap kali membuka aplikasi selama sesi masih valid.
- Sediakan fitur logout.
- Sediakan mekanisme pemulihan akun.
- Sediakan pengelolaan perangkat.
- Jangan menggunakan ID workspace sebagai pengganti autentikasi.

### C. Statistik Pengguna

Setiap akun yang berhasil diregistrasi dihitung sebagai satu pengguna unik.

Jika pengguna menggunakan dua atau lebih perangkat, tetap dihitung satu pengguna.

Jika pengguna bergabung dengan beberapa workspace keluarga, tetap dihitung satu pengguna.

---

# 4. SISTEM DATABASE DAN PEMISAHAN DATA

Terapkan pemisahan database secara tegas.

### A. Supabase

Supabase hanya digunakan untuk mengelola:

- Identitas pengguna.
- Biodata.
- Alamat pengguna.
- Informasi workspace.
- Relasi anggota keluarga.
- Invitation.
- Informasi perangkat.
- Statistik pengguna.
- Activity logs administrasi.
- Konfigurasi aplikasi.
- Informasi versi aplikasi.

Supabase TIDAK BOLEH digunakan untuk menyimpan data transaksi keuangan.

Jangan menyimpan:
- Nominal pemasukan.
- Nominal pengeluaran.
- Saldo.
- Riwayat transaksi.
- Tabungan.
- Financial goals.
- Rincian belanja.

### B. Google Sheets

Google Sheets menjadi database cloud untuk seluruh data keuangan pengguna.

Setiap pengguna atau workspace memiliki spreadsheet sendiri.

Struktur spreadsheet minimal:

1. Transactions.
2. Categories.
3. Financial Goals.
4. Savings.
5. Receipts.
6. Settings.

Jika satu keluarga menggunakan satu workspace, seluruh anggota yang memiliki akses dapat menggunakan spreadsheet workspace tersebut.

### C. SQLite

SQLite digunakan sebagai database lokal untuk:
- Cache data.
- Transaksi offline.
- Antrean sinkronisasi.
- Metadata sinkronisasi.
- Data kalender.
- Penyimpanan sementara foto struk.

### D. Google Drive

Gunakan Google Drive untuk menyimpan foto struk.

Simpan URL dan metadata foto di Google Sheets.

Jangan menyimpan file gambar berukuran besar langsung ke dalam cell Google Sheets.

### E. Abstraksi Database

Buat arsitektur repository dan data source agar suatu saat Google Sheets dapat diganti dengan PostgreSQL, Firebase, atau database lain tanpa mengubah seluruh business logic aplikasi.

---

# 5. SISTEM PRIVASI DAN TRANSPARANSI

Privasi merupakan salah satu nilai utama aplikasi.

Ketika pertama kali membuka aplikasi, tampilkan informasi berikut sebelum registrasi.

### Pesan Privasi kepada Pengguna

"Selamat Datang!

Privasi Keuangan Anda Adalah Prioritas Kami.

Aplikasi ini dirancang agar data keuangan Anda tetap berada dalam kendali Anda sendiri.

Seluruh data keuangan seperti pemasukan, pengeluaran, saldo, tabungan, dan tujuan keuangan disimpan menggunakan Google Spreadsheet milik Anda sendiri.

Kami sebagai pengembang tidak mengumpulkan data transaksi keuangan Anda ke database aplikasi.

Kami hanya mengelola informasi biodata dan administrasi akun, seperti nama, alamat, identitas pengguna, serta informasi keanggotaan keluarga untuk keperluan operasional aplikasi.

Kami tidak menyediakan dashboard bagi developer untuk melihat data keuangan pribadi maupun keluarga Anda.

Anda tetap memiliki kendali terhadap data keuangan Anda sendiri."

Sediakan:
- Tombol Daftar Sekarang.
- Privacy Policy.
- Terms of Service.

### Ketentuan Privasi

1. Developer hanya dapat melihat data administrasi aplikasi yang memang dikumpulkan.
2. Developer tidak boleh memiliki akses ke spreadsheet keuangan pengguna.
3. Jangan mengirim isi transaksi ke Supabase.
4. Jangan menyimpan token Google dalam bentuk terbuka.
5. Gunakan OAuth dengan scope akses Google seminimal mungkin.
6. Jelaskan bahwa foto struk dapat diproses oleh layanan AI pihak ketiga jika pengguna menggunakan fitur scan.
7. Jelaskan data apa yang dikumpulkan, alasan pengumpulan, pihak yang memprosesnya, dan masa retensinya.
8. Berikan fasilitas penghapusan akun sesuai kebijakan privasi.
9. Berikan informasi jika ada pemrosesan data oleh layanan eksternal.

Pernyataan privasi harus sesuai dengan implementasi teknis yang sebenarnya. Jangan menjanjikan bahwa developer atau pihak ketiga tidak mungkin mengakses data apabila arsitektur masih memberikan akses tersebut.

---

# 6. FITUR MENGHUBUNGKAN GOOGLE SPREADSHEET

Buat menu khusus untuk menghubungkan Google Spreadsheet.

Fitur:
- Connect Google Account.
- Buat spreadsheet baru.
- Gunakan spreadsheet yang sudah tersedia.
- Pilih spreadsheet.
- Lihat status koneksi.
- Putuskan koneksi.
- Sinkronisasi data.
- Validasi struktur spreadsheet.

Ketika pengguna pertama kali menghubungkan spreadsheet:

1. Autentikasi Google menggunakan OAuth.
2. Minta permission seminimal mungkin.
3. Buat spreadsheet jika belum tersedia.
4. Buat sheet sesuai struktur yang ditentukan.
5. Buat header secara otomatis.
6. Simpan spreadsheet ID secara aman.
7. Hubungkan spreadsheet dengan workspace aktif.
8. Lakukan sinkronisasi awal.

Pastikan setiap workspace menggunakan spreadsheet yang benar.

Untuk mode keluarga, seluruh anggota yang memiliki izin harus dapat menggunakan sumber data workspace yang sama melalui mekanisme akses yang aman.

Jangan menganggap spreadsheet dapat diakses hanya karena ID-nya diketahui.

---

# 7. SISTEM OFFLINE DAN ONLINE (OFFLINE-FIRST)

Aplikasi harus tetap berfungsi ketika tidak ada koneksi internet.

Gunakan SQLite sebagai penyimpanan lokal utama.

### A. Ketika Online

- Data diambil dari Google Sheets.
- Pengguna dapat menambahkan transaksi.
- Pengguna dapat mengedit transaksi.
- Pengguna dapat menghapus transaksi.
- Perubahan disinkronkan ke Google Sheets.
- Data lokal tetap digunakan sebagai cache.

### B. Ketika Offline

- Tampilkan data yang tersedia di SQLite.
- Pengguna tetap dapat mencatat pemasukan.
- Pengguna tetap dapat mencatat pengeluaran.
- Pengguna dapat mengedit dan menghapus data.
- Perubahan disimpan dalam Sync Queue.
- Foto struk disimpan sementara secara lokal.
- Fitur AI scan dinonaktifkan sementara apabila membutuhkan koneksi internet.
- Pengguna tetap dapat melakukan input manual.

### C. Batas Penyimpanan Offline

Data offline yang tersedia secara lokal maksimal mencakup satu bulan.

Ketentuan:
- Data lokal dapat dibersihkan jika sudah tersinkronisasi dengan sukses dan tidak lagi dibutuhkan sebagai cache.
- Data pending tidak boleh dihapus.
- Data failed tidak boleh dihapus.
- Data conflict tidak boleh dihapus.
- Data yang belum terkonfirmasi berhasil tersinkronisasi wajib dipertahankan.

Jika data offline telah melewati batas satu bulan, tampilkan pemberitahuan bahwa pengguna perlu melakukan sinkronisasi.

Jangan menghapus data sebelum server mengonfirmasi bahwa penyimpanan berhasil.

### D. Status Sinkronisasi

Gunakan status:
- Pending.
- Syncing.
- Synced.
- Failed.
- Conflict.

### E. Mekanisme Sinkronisasi

1. Auto sync ketika internet tersedia.
2. Manual sync melalui tombol.
3. Retry ketika gagal.
4. Batch processing.
5. Idempotency untuk menghindari duplikasi.
6. UUID untuk setiap transaksi.
7. Conflict resolution.
8. Logging sinkronisasi.
9. Progress indicator.
10. Informasi kesalahan yang mudah dipahami.

Buat strategi penanganan konflik jika data diubah oleh dua perangkat berbeda.

Jangan hanya menggunakan updated_at sebagai satu-satunya mekanisme penyelesaian konflik tanpa mempertimbangkan kehilangan perubahan.

Data yang belum tersinkronisasi tidak boleh hilang dalam kondisi apa pun.

---

# 8. SISTEM PERSONAL DAN FAMILY WORKSPACE

### A. Personal Workspace

Setiap pengguna otomatis memiliki personal workspace setelah registrasi.

Fitur:
- Mencatat pemasukan.
- Mencatat pengeluaran.
- Mengelola kategori.
- Membuat financial goals.
- Mengelola tabungan.
- Menghubungkan Google Spreadsheet.
- Melihat dashboard.
- Melihat laporan.

Data personal harus terpisah dari data keluarga.

### B. Family Workspace

Pengguna dapat membuat workspace keluarga.

Owner dapat:
- Membuat keluarga.
- Mengatur nama keluarga.
- Mengundang anggota.
- Melihat anggota.
- Menerima atau menolak permintaan bergabung.
- Menonaktifkan anggota.
- Mengaktifkan kembali anggota.
- Menghapus anggota.
- Mengelola workspace.

### C. Bergabung dengan Keluarga

Setiap anggota wajib melakukan registrasi biodata terlebih dahulu.

Setelah registrasi:
1. Pengguna membuka menu Gabung Keluarga.
2. Memasukkan kode undangan dari owner.
3. Sistem memvalidasi undangan melalui Supabase.
4. Owner dapat menyetujui permintaan jika diperlukan.
5. Sistem mencatat hubungan anggota dan workspace.
6. Anggota memperoleh hak akses sesuai role.
7. Anggota dapat mengakses spreadsheet keluarga sesuai izin.

### D. Manajemen Anggota

Informasi anggota:
- Member ID.
- User ID.
- Workspace ID.
- Role.
- Joined_at.
- Status.
- Created_at.
- Updated_at.

Role minimal:
- Owner.
- Member.

Sediakan kemungkinan role tambahan seperti Admin dan Viewer jika diperlukan.

### E. Workspace Switching

Pengguna dapat berpindah antara:
- Personal.
- Keluarga A.
- Keluarga B.
- Workspace lainnya.

Ketentuan:
1. Data tidak boleh tercampur.
2. Ketika personal aktif, hanya data personal yang tampil.
3. Ketika keluarga aktif, hanya data keluarga yang tampil.
4. Transaksi tidak boleh otomatis dipindahkan antar-workspace.
5. Data personal tetap tersimpan ketika pengguna bergabung dengan keluarga.
6. Pengguna dapat keluar dari workspace keluarga.
7. Pengguna dapat bergabung kembali.

### F. Multiple Workspace

Satu pengguna dapat:
- Memiliki satu personal workspace.
- Memiliki beberapa family workspace.
- Menjadi owner di satu keluarga.
- Menjadi anggota di keluarga lain.

Setiap workspace memiliki identitas dan database keuangan yang terpisah.

---

# 9. MANAJEMEN TRANSAKSI

Buat fitur pencatatan keuangan yang fleksibel.

### A. Pemasukan

Contoh:
- Gaji.
- Bonus.
- Hasil usaha.
- Pendapatan tambahan.
- Hadiah.
- Pemasukan lainnya.

### B. Pengeluaran

Contoh:
- Belanja kebutuhan rumah.
- Makanan.
- Transportasi.
- Pendidikan.
- Kesehatan.
- Tagihan.
- Hiburan.
- Pengeluaran lainnya.

### C. Tabungan

Contoh:
- Tabungan pribadi.
- Tabungan anak.
- Tabungan pendidikan.
- Tabungan liburan.
- Dana darurat.

### D. Financial Goals

Pengguna dapat membuat tujuan keuangan.

Informasi:
- Nama tujuan.
- Target nominal.
- Nominal terkumpul.
- Tanggal mulai.
- Target pencapaian.
- Kategori.
- Deskripsi.
- Status.

Tampilkan progress dalam bentuk persentase dan progress bar.

Pastikan perpindahan uang antara saldo, tabungan, dan goals tidak dihitung sebagai pemasukan atau pengeluaran baru secara keliru.

### E. Struktur Transaksi

Setiap transaksi memiliki:
- ID (UUID).
- Workspace ID.
- Transaction Type.
- Amount.
- Category ID.
- Transaction Date.
- Description.
- Receipt URL.
- Created_at.
- Updated_at.
- Created_by.
- Updated_by.
- Deleted_at.
- Sync Status.

Gunakan decimal atau integer satuan rupiah untuk menghindari kesalahan floating point.

---

# 10. AI SCAN STRUK BELANJA

Sediakan fitur untuk mengambil foto struk belanja menggunakan kamera atau galeri.

### Alur

1. Pengguna membuka fitur Scan Struk.
2. Mengambil foto atau memilih foto.
3. Sistem mengirim foto ke layanan AI/OCR jika online.
4. AI membaca informasi struk.
5. AI mengekstrak informasi transaksi.
6. Tampilkan hasil dalam form konfirmasi.
7. Pengguna dapat mengedit hasil.
8. Pengguna menyimpan transaksi.
9. Foto disimpan di Google Drive.
10. URL foto disimpan di Google Sheets.

### Informasi yang Diekstrak

- Nama toko.
- Tanggal transaksi.
- Waktu.
- Daftar barang.
- Kuantitas.
- Harga satuan.
- Subtotal.
- Pajak.
- Diskon.
- Total pembayaran.
- Metode pembayaran jika tersedia.

### Ketentuan

- AI tidak boleh langsung menyimpan transaksi tanpa konfirmasi.
- Pengguna dapat memperbaiki hasil ekstraksi.
- Validasi jumlah dan total transaksi.
- Foto tetap disimpan.
- Jika offline, pengguna dapat menyimpan foto sementara.
- Pemrosesan AI dilakukan setelah internet tersedia.
- Berikan informasi transparan mengenai layanan AI pihak ketiga yang digunakan.

---

# 11. MANAJEMEN KATEGORI

Buat menu khusus pengelolaan kategori.

Fitur:
- Tambah kategori.
- Edit kategori.
- Hapus kategori.
- Aktifkan kategori.
- Nonaktifkan kategori.
- Pilih icon.
- Pilih warna.
- Tentukan jenis kategori.

Jenis kategori:
- Pemasukan.
- Pengeluaran.
- Tabungan.
- Goals.
- Lainnya.

Sediakan kategori default.

Kategori yang sudah digunakan tidak boleh menyebabkan histori transaksi rusak jika dihapus. Gunakan soft delete atau archive.

Kategori disimpan di Google Sheets dan di-cache ke SQLite.

---

# 12. DASHBOARD / HOME

Buat dashboard yang modern dan informatif.

### Ringkasan Keuangan

Tampilkan:
- Total pemasukan.
- Total pengeluaran.
- Saldo bersih.
- Total tabungan.
- Progress goals.

### Grafik

Tampilkan:
- Grafik pemasukan dan pengeluaran.
- Pengeluaran berdasarkan kategori.
- Pemasukan berdasarkan kategori.
- Perbandingan mingguan.
- Perbandingan bulanan.

### Filter Periode

Sediakan:
- Harian.
- Mingguan.
- Bulanan.
- Rentang tanggal khusus.

### Detail Transaksi Harian

Dashboard juga harus menampilkan pemasukan dan pengeluaran harian.

Untuk setiap tanggal, tampilkan:
- Tanggal.
- Total pemasukan.
- Total pengeluaran.
- Saldo bersih.
- Jumlah transaksi.

Pengguna dapat mengklik tanggal atau ringkasan harian untuk melihat seluruh transaksi pada hari tersebut.

Tampilkan transaksi terbaru pada dashboard.

Seluruh informasi mengikuti workspace yang sedang aktif.

---

# 13. KALENDER KEUANGAN

Buat halaman kalender bulanan.

Ketentuan:
- Tampilan kalender seperti kalender pada umumnya.
- Tanggal dengan transaksi memiliki indikator.
- Tampilkan ringkasan pemasukan dan pengeluaran harian jika ruang memungkinkan.
- Pengguna dapat berpindah bulan.
- Pengguna dapat memilih tanggal.

Ketika tanggal diklik:
- Arahkan ke halaman detail tanggal.
- Tampilkan total pemasukan.
- Tampilkan total pengeluaran.
- Tampilkan saldo bersih.
- Tampilkan seluruh transaksi hari tersebut.

Setiap transaksi memiliki opsi:
- Detail.
- Edit.
- Hapus.

Sediakan tombol tambah transaksi dari halaman detail tanggal.

Gunakan data lokal untuk menampilkan kalender secara cepat.

---

# 14. LAPORAN KEUANGAN

Buat fitur laporan keuangan.

### Laporan Bulanan

Informasi:
- Total pemasukan.
- Total pengeluaran.
- Selisih pemasukan dan pengeluaran.
- Pengeluaran per kategori.
- Pemasukan per kategori.
- Grafik keuangan.
- Detail transaksi.
- Ringkasan tabungan.
- Progress financial goals.

### Fitur

- Filter bulan.
- Filter tahun.
- Filter kategori.
- Filter jenis transaksi.
- Download PDF.
- Preview laporan.
- Bagikan laporan.

Laporan harus mengikuti workspace aktif.

Gunakan desain PDF yang profesional dan mudah dicetak.

---

# 15. DASHBOARD DEVELOPER DAN MONITORING PENGGUNA

Sebagai pengembang, saya ingin mengetahui berapa banyak pengguna aplikasi saat ini, pertumbuhan pengguna, serta jumlah keluarga yang menggunakan aplikasi.

Gunakan Supabase sebagai sumber data administrasi.

Buat dashboard khusus developer yang terpisah dari aplikasi pengguna.

### A. Statistik Pengguna

Tampilkan:
- Total pengguna terdaftar.
- Total pengguna aktif.
- Total pengguna nonaktif.
- Pengguna baru hari ini.
- Pengguna baru minggu ini.
- Pengguna baru bulan ini.
- Total owner.
- Total anggota keluarga.
- Total workspace personal.
- Total workspace keluarga.

Definisikan pengguna aktif berdasarkan aktivitas aplikasi dalam 30 hari terakhir.

### B. User Management

Tampilkan:
- User ID.
- Nama lengkap.
- Alamat.
- Tanggal registrasi.
- Status akun.
- Last active.
- Jumlah workspace yang diikuti.

### C. Family Management

Tampilkan:
- Workspace ID.
- Nama keluarga.
- Owner.
- Jumlah anggota.
- Tanggal dibuat.
- Status workspace.

### D. Analytics

Buat grafik:
- Pertumbuhan pengguna harian.
- Pertumbuhan pengguna bulanan.
- Pertumbuhan keluarga.
- Jumlah registrasi.
- Jumlah pengguna aktif.

### E. Privasi Developer

Developer hanya boleh melihat informasi administrasi yang diperlukan.

Developer tidak boleh melihat:
- Transaksi.
- Nominal pemasukan.
- Nominal pengeluaran.
- Saldo.
- Tabungan.
- Financial goals.
- Isi spreadsheet pengguna.

Gunakan role administrator khusus dan RLS.

Jangan pernah menanamkan Supabase service role key di aplikasi mobile.

---

# 16. SISTEM UPDATE APLIKASI

Saya sebagai developer ingin dapat mengelola pembaruan aplikasi dan memberitahukan pengguna ketika terdapat versi terbaru.

Gunakan Supabase untuk menyimpan konfigurasi update dan Expo EAS Update untuk OTA yang kompatibel.

### A. Konfigurasi Versi

Buat tabel app_versions yang memiliki:
- ID.
- Platform (Android/iOS).
- Latest Version.
- Minimum Supported Version.
- Release Notes.
- Release Date.
- Update URL.
- Update Type.
- Is Active.
- Created_at.
- Updated_at.

### B. Pengecekan Update

Ketika aplikasi dibuka:
1. Baca versi aplikasi saat ini.
2. Ambil informasi versi terbaru dari Supabase.
3. Bandingkan versi aplikasi.
4. Jika tersedia versi baru, tampilkan notifikasi.

### C. Optional Update

Jika pembaruan opsional:
- Tampilkan versi terbaru.
- Tampilkan release notes.
- Tombol Update Sekarang.
- Tombol Nanti.

### D. Mandatory Update

Jika versi yang digunakan sudah tidak didukung:
- Tampilkan pemberitahuan wajib update.
- Tampilkan alasan pembaruan.
- Sediakan tombol Update Sekarang.
- Batasi akses aplikasi sampai versi minimum yang didukung terpenuhi.

### E. Mekanisme Update

Gunakan Expo EAS Update untuk perubahan JavaScript dan asset yang kompatibel dengan native runtime saat ini.

Untuk perubahan native:
- Arahkan Android ke Google Play Store.
- Arahkan iOS ke Apple App Store.

Jangan menganggap semua perubahan dapat dilakukan melalui OTA.

### F. Dashboard Developer

Developer dapat:
- Mengatur versi terbaru.
- Mengatur minimum version.
- Menentukan update wajib atau opsional.
- Menulis release notes.
- Mengatur URL update.
- Mengaktifkan atau menonaktifkan notifikasi update.
- Mengatur versi Android dan iOS secara terpisah.

### G. Keamanan Update

- Jangan menampilkan notifikasi berulang kali dalam satu sesi.
- Jangan menghapus database SQLite saat update.
- Jangan menghilangkan transaksi offline.
- Jangan menghapus Sync Queue.
- Pastikan kompatibilitas database.
- Buat strategi migrasi database lokal.
- Berikan informasi jika update gagal.

---

# 17. STRUKTUR DATABASE SUPABASE

Rancang database Supabase dengan tabel minimal berikut:

### profiles
- id (UUID, foreign key ke auth.users).
- full_name.
- address.
- created_at.
- updated_at.
- status.
- last_active_at.

### workspaces
- id.
- name.
- type (personal/family).
- owner_id.
- status.
- created_at.
- updated_at.

### workspace_members
- id.
- workspace_id.
- user_id.
- role.
- status.
- joined_at.
- created_at.
- updated_at.

### invitations
- id.
- workspace_id.
- invitation_code_hash.
- created_by.
- expires_at.
- max_uses.
- used_count.
- status.
- created_at.

### user_devices
- id.
- user_id.
- device_identifier.
- platform.
- app_version.
- last_active_at.
- created_at.

### activity_logs
- id.
- user_id.
- workspace_id.
- activity_type.
- description.
- created_at.

### app_versions
- id.
- platform.
- latest_version.
- minimum_supported_version.
- release_notes.
- update_url.
- update_type.
- is_active.
- created_at.
- updated_at.

### app_settings
- id.
- setting_key.
- setting_value.
- updated_at.

Tambahkan index, unique constraint, foreign key, dan RLS sesuai kebutuhan.

Gunakan database migration untuk mengelola perubahan schema.

Jangan menggunakan service role key di frontend.

Pastikan akses setiap pengguna hanya terhadap data yang memang menjadi haknya.

---

# 18. STRUKTUR GOOGLE SHEETS

Buat struktur sheet yang konsisten dan terdokumentasi.

### Transactions

Kolom:
- id.
- workspace_id.
- type.
- amount.
- category_id.
- transaction_date.
- description.
- receipt_url.
- created_at.
- updated_at.
- created_by.
- updated_by.
- deleted_at.

### Categories

Kolom:
- id.
- name.
- type.
- icon.
- color.
- is_active.
- created_at.
- updated_at.

### Financial Goals

Kolom:
- id.
- name.
- target_amount.
- current_amount.
- start_date.
- target_date.
- description.
- status.
- created_at.
- updated_at.

### Savings

Kolom:
- id.
- name.
- target_amount.
- current_amount.
- description.
- created_at.
- updated_at.

### Receipts

Kolom:
- id.
- transaction_id.
- file_name.
- file_url.
- uploaded_at.

Tambahkan sheet lain jika diperlukan, tetapi jangan menyimpan data administrasi sensitif secara berlebihan.

Gunakan UUID sebagai primary identifier.

---

# 19. STRUKTUR FOLDER REACT NATIVE

Gunakan struktur modular dan clean architecture.

Contoh:

src/
  app/
  components/
    common/
    forms/
    cards/
    charts/
    calendar/
    skeletons/
  features/
    auth/
    dashboard/
    transactions/
    categories/
    calendar/
    goals/
    savings/
    family/
    workspace/
    reports/
    receipts/
    settings/
    sync/
  navigation/
  hooks/
  services/
    supabase/
    google/
    ai/
    sync/
  repositories/
  database/
    migrations/
    models/
    repositories/
  entities/
  types/
  utils/
  constants/
  stores/
  theme/
  assets/

Pisahkan setiap domain berdasarkan tanggung jawab.

Jangan meletakkan seluruh business logic di dalam screen atau component.

---

# 20. STANDAR CODING DAN BEST PRACTICE

Wajib menerapkan ketentuan:

1. Gunakan TypeScript secara konsisten.
2. Hindari penggunaan any.
3. Gunakan reusable components.
4. Pisahkan UI dari business logic.
5. Gunakan clean architecture.
6. Terapkan separation of concerns.
7. Hindari duplikasi kode.
8. Gunakan naming convention yang konsisten.
9. Berikan komentar di atas fungsi-fungsi penting.
10. Gunakan error handling yang konsisten.
11. Gunakan validation schema.
12. Gunakan repository pattern.
13. Gunakan service layer.
14. Gunakan dependency injection jika diperlukan.
15. Gunakan state management yang sesuai.
16. Buat custom hooks untuk logic yang dapat digunakan kembali.
17. Gunakan ESLint dan Prettier.
18. Jangan membuat file terlalu besar.
19. Usahakan maksimal 200–300 baris per file.
20. Pecah file berdasarkan tanggung jawab jika melebihi batas tersebut.
21. Jangan menggunakan hardcoded mock data untuk menggantikan database sebenarnya.
22. Jangan membuat tombol yang hanya berupa dekorasi.
23. Setiap tombol harus mempunyai fungsi.
24. Setiap form harus mempunyai validasi.
25. Setiap proses harus memiliki loading dan error state.

Komentar di atas fungsi harus menjelaskan tujuan dan kegunaan fungsi, bukan sekadar mengulang nama fungsi.

---

# 21. DESAIN UI/UX

Buat desain yang:
- Modern.
- Minimalis.
- Bersih.
- Mudah dipahami.
- Responsif.
- Konsisten.
- Nyaman digunakan sehari-hari.

Gunakan:
- Splash Screen.
- Skeleton Loading.
- Empty State.
- Error State.
- Bottom Navigation.
- Modal.
- Bottom Sheet.
- Toast/Snackbar.
- Pull to Refresh.
- Progress Bar.
- Confirmation Dialog.

### Navigasi Utama

1. Home.
2. Kalender.
3. Tambah Transaksi.
4. Goals/Tabungan.
5. Pengaturan.

Menu tambahan:
- Manajemen Kategori.
- Workspace.
- Manajemen Keluarga.
- Laporan.
- Sinkronisasi.
- Google Spreadsheet.
- Pengaturan akun.

Sediakan pemilih workspace yang mudah dijangkau.

Gunakan format mata uang Rupiah (IDR) dan format tanggal Indonesia sebagai default, tetapi desain agar dapat mendukung lokal lain di masa depan.

---

# 22. SPLASH SCREEN DAN INITIALIZATION

Ketika aplikasi pertama kali dibuka:

1. Tampilkan Splash Screen.
2. Inisialisasi SQLite.
3. Jalankan migrasi database lokal.
4. Periksa sesi Supabase.
5. Periksa status registrasi.
6. Periksa workspace terakhir.
7. Periksa koneksi internet.
8. Periksa konfigurasi update.
9. Periksa status sinkronisasi.
10. Arahkan pengguna ke halaman yang sesuai.

Jangan memblokir aplikasi terlalu lama hanya karena proses sinkronisasi berjalan.

Gunakan loading yang sesuai pada masing-masing komponen.

---

# 23. KEAMANAN DAN PERFORMA

### Keamanan
- Terapkan RLS.
- Validasi seluruh input.
- Gunakan SecureStore.
- Gunakan OAuth.
- Lindungi token akses.
- Jangan menanamkan secret key di aplikasi.
- Jangan memberikan akses spreadsheet hanya berdasarkan ID.
- Pisahkan hak akses owner dan member.
- Gunakan soft delete jika diperlukan.
- Sediakan mekanisme revoke access.
- Lindungi dashboard developer.
- Audit aktivitas administratif.

### Performa
- Gunakan caching.
- Gunakan pagination.
- Gunakan batch request.
- Gunakan lazy loading.
- Hindari request berulang.
- Optimalkan render React Native.
- Gunakan memoization bila diperlukan.
- Optimalkan query SQLite.
- Pastikan kalender dapat dibuka dengan cepat.
- Pastikan sinkronisasi tidak membuat aplikasi freeze.

Perhatikan batas kuota Google Sheets API, batas akses Google Drive, dan kemungkinan concurrent writes ketika beberapa anggota keluarga melakukan perubahan secara bersamaan.

---

# 24. TESTING

Lakukan pengujian:

### Authentication
- Registrasi.
- Login.
- Logout.
- Pemulihan akun.
- Session persistence.

### Personal
- Membuat transaksi.
- Mengedit transaksi.
- Menghapus transaksi.
- Mengelola kategori.
- Membuat goals.
- Mengelola tabungan.

### Family
- Membuat workspace.
- Mengundang anggota.
- Bergabung dengan keluarga.
- Menolak undangan.
- Menghapus anggota.
- Menonaktifkan anggota.
- Berpindah workspace.
- Mengakses beberapa workspace.

### Offline
- Membuat transaksi tanpa internet.
- Mengedit transaksi offline.
- Menghapus transaksi offline.
- Sinkronisasi setelah online.
- Menangani sinkronisasi gagal.
- Menangani konflik.
- Memastikan data tidak hilang.

### AI
- Membaca foto struk.
- Menguji akurasi ekstraksi.
- Mengedit hasil AI.
- Menyimpan foto.
- Menangani kegagalan API.

### Reports
- Laporan bulanan.
- Laporan mingguan.
- Export PDF.
- Validasi perhitungan.

### Application Update
- Optional update.
- Mandatory update.
- Android update.
- iOS update.
- OTA update.
- Native update.
- Database migration.
- Retensi transaksi offline.

---

# 25. TAHAPAN PENGEMBANGAN

Jangan langsung membuat seluruh aplikasi dalam satu tahap.

Kerjakan secara bertahap dan pastikan setiap tahap dapat dijalankan.

### PHASE 1 - System Planning
- Analisis kebutuhan.
- Rancangan arsitektur.
- ERD Supabase.
- Struktur Google Sheets.
- Struktur SQLite.
- Alur registrasi.
- Alur workspace.
- Alur offline-first.
- Alur sinkronisasi.
- Rancangan UI/UX.

### PHASE 2 - Project Foundation
- Setup React Native.
- Setup Expo.
- Setup TypeScript.
- Setup Expo Router.
- Setup Supabase.
- Setup SQLite.
- Setup theme.
- Setup component library.
- Setup Splash Screen.
- Setup Skeleton Loading.

### PHASE 3 - Authentication
- Registrasi.
- Login.
- Logout.
- Biodata.
- Session management.
- Personal workspace.

### PHASE 4 - Core Financial Features
- Dashboard.
- Pemasukan.
- Pengeluaran.
- Kategori.
- Kalender.
- Goals.
- Tabungan.

### PHASE 5 - Google Sheets Integration
- Google OAuth.
- Spreadsheet connection.
- Spreadsheet initialization.
- Google Drive.
- CRUD transactions.

### PHASE 6 - Offline-First
- SQLite.
- Local cache.
- Sync Queue.
- Auto sync.
- Manual sync.
- Retry.
- Conflict resolution.

### PHASE 7 - Family Workspace
- Create family.
- Invitation.
- Join family.
- Member management.
- Role management.
- Workspace switching.

### PHASE 8 - AI Receipt Scanning
- Camera.
- Gallery.
- OCR.
- AI extraction.
- Confirmation form.
- Cloud upload.

### PHASE 9 - Reports
- Weekly reports.
- Monthly reports.
- Charts.
- PDF export.

### PHASE 10 - Developer Dashboard
- User analytics.
- User management.
- Family analytics.
- Workspace statistics.
- Application management.
- Version management.

### PHASE 11 - Application Update
- EAS Update.
- Version checking.
- Optional update.
- Mandatory update.
- Store redirect.

### PHASE 12 - Final Testing
- Unit tests.
- Integration tests.
- Security tests.
- Offline tests.
- Performance tests.
- Android build.
- iOS build.

---

# 26. ATURAN WAJIB KETIKA MENGERJAKAN PROYEK

Saya ingin Anda bertindak sebagai Senior Software Architect dan Senior React Native Developer.

Sebelum menulis kode, lakukan hal berikut:

1. Analisis seluruh kebutuhan.
2. Identifikasi kebutuhan yang berpotensi menimbulkan masalah teknis.
3. Tentukan arsitektur terbaik.
4. Buat ERD database Supabase.
5. Buat struktur Google Sheets.
6. Buat struktur SQLite.
7. Buat flow aplikasi.
8. Buat flow registrasi dan keluarga.
9. Buat flow sinkronisasi.
10. Buat struktur folder.
11. Buat rancangan UI/UX.

Jangan langsung menghasilkan seluruh kode sekaligus.

Ketika mulai coding:

- Jelaskan file yang akan dibuat.
- Sebutkan lokasi file.
- Berikan kode lengkap untuk setiap file.
- Jangan memberikan potongan kode yang tidak jelas penempatannya.
- Pastikan import dan dependency benar.
- Pastikan setiap fitur benar-benar berfungsi.
- Jangan mengganti implementasi nyata dengan mock data.
- Jangan membuat fungsi yang hanya berupa placeholder tanpa penjelasan.
- Jangan mengulang kode yang sudah dibuat.
- Jika ada perubahan, berikan versi file lengkap yang telah diperbarui.
- Pastikan kode dapat dijalankan sebelum melanjutkan ke fitur berikutnya.
- Berikan instruksi instalasi dependency.
- Berikan instruksi konfigurasi environment.
- Jangan menanamkan API key atau secret langsung ke source code.

Jika ada keputusan teknis yang belum ditentukan, berikan rekomendasi berdasarkan best practice sebelum implementasi.

Jika Google Sheets memiliki keterbatasan untuk kebutuhan tertentu, jelaskan keterbatasannya dan berikan solusi tanpa melanggar prinsip privasi aplikasi.

---

# 27. KRITERIA KEBERHASILAN PROYEK

Aplikasi dinyatakan berhasil jika:

1. Pengguna dapat melakukan registrasi.
2. Biodata pengguna tersimpan di Supabase.
3. Developer dapat mengetahui jumlah pengguna unik.
4. Developer dapat mengetahui jumlah workspace keluarga dan anggotanya.
5. Developer tidak memiliki akses ke data transaksi keuangan.
6. Pengguna dapat menghubungkan Google Spreadsheet miliknya.
7. Pengguna dapat melakukan pencatatan pemasukan dan pengeluaran.
8. Aplikasi dapat berjalan secara offline.
9. Data offline dapat disinkronkan dengan benar.
10. Data tidak hilang ketika sinkronisasi gagal.
11. Pengguna dapat membuat dan bergabung dengan keluarga.
12. Data personal dan keluarga tidak tercampur.
13. Pengguna dapat melakukan scan struk menggunakan AI.
14. Dashboard menampilkan laporan harian, mingguan, dan bulanan.
15. Kalender dapat menampilkan detail transaksi per tanggal.
16. Laporan dapat diunduh sebagai PDF.
17. Developer dapat mengelola versi aplikasi.
18. Pengguna mendapatkan notifikasi ketika tersedia update.
19. Aplikasi berjalan pada Android dan iOS.
20. Seluruh kode modular, clean, terdokumentasi, dan mudah dikembangkan.

---

# PRIORITAS UTAMA

Urutan prioritas proyek adalah:

1. Privasi dan keamanan data pengguna.
2. Akurasi pencatatan keuangan.
3. Keandalan sistem offline-first.
4. Sinkronisasi Google Sheets.
5. Isolasi data personal dan keluarga.
6. Kemudahan penggunaan.
7. Monitoring pengguna oleh developer tanpa mengakses data keuangan.
8. Kemudahan pemeliharaan dan pengembangan aplikasi.
9. Performa aplikasi.
10. Kesiapan distribusi Android dan iOS.

**Hasil akhir yang diharapkan adalah aplikasi pencatatan keuangan personal dan keluarga yang siap digunakan secara nyata, memiliki arsitektur yang kuat, menjaga privasi pengguna, dan dapat dikembangkan dalam jangka panjang.**