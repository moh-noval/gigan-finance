# Panduan Pengaturan Pengirim Email Resmi "Gigan Finance" (Custom SMTP & Template Profesional)

Agar email verifikasi pendaftaran dan pemulihan kata sandi **tidak dikirim atas nama `Supabase`** melainkan resmi atas nama **`Gigan Finance`**, ikuti pengaturan 2 menit berikut di Dashboard Supabase Anda:

## 1. Mengatur Custom SMTP (Pengirim Resmi Gigan Finance)
1. Buka **Supabase Dashboard -> Project Settings (ikon roda gigi) -> Authentication -> SMTP Settings**.
2. Aktifkan **Enable Custom SMTP**.
3. Isi identitas pengirim resmi:
   - **Sender email:** alamat email resmi Anda (contoh: `no-reply@giganfinance.com` atau akun Gmail resmi Gigan Finance Anda).
   - **Sender name:** `Gigan Finance Official`
4. Masukkan detail SMTP server Anda:
   - **Jika menggunakan Gmail / Google Workspace:**
     - **Host:** `smtp.gmail.com`
     - **Port:** `465` (SSL) atau `587` (TLS)
     - **Username:** alamat Gmail resmi Anda
     - **Password:** *Google App Password* 16 karakter (buat di Akun Google -> Keamanan -> Verifikasi 2 Langkah -> Sandi Aplikasi / App Passwords).
   - **Jika menggunakan Resend / Brevo (Gratis s/d 3.000 email/bulan):**
     - **Host:** `smtp.resend.com` (Port `465`, Username `resend`, Password API Key Resend).

## 2. Memasang Template Email Profesional Gigan Finance
1. Buka **Supabase Dashboard -> Authentication -> Email Templates**.
2. Pada tab **Confirm signup**:
   - **Subject heading:** `Verifikasi Akun Resmi Gigan Finance — Kode: {{ .Token }}`
   - **Message body (HTML):** Salin seluruh isi file [`supabase/templates/confirm_signup.html`](./templates/confirm_signup.html) lalu klik **Save**.
3. Pada tab **Reset Password**:
   - **Subject heading:** `Kode Pemulihan Kata Sandi Gigan Finance — {{ .Token }}`
   - **Message body (HTML):** Salin seluruh isi file [`supabase/templates/reset_password.html`](./templates/reset_password.html) lalu klik **Save**.

> **Keunggulan Alur Baru di Aplikasi Mobile:**
> Karena template di atas menyertakan **`{{ .Token }}` (Kode OTP 6 Digit)** selain tombol konfirmasi, pengguna dapat langsung mengetikkan 6 digit kode verifikasi atau kode reset password **langsung di dalam aplikasi Gigan Finance** tanpa harus membuka `localhost:3000` di browser!

