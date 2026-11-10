# Panduan Arsitektur Database & Persiapan Migrasi (Supabase ➔ PostgreSQL + Express.js)

Seluruh kode pada **Mobile (`mobile/`)** dan **Web Admin (`web/`)** telah dirancang menggunakan **Repository / Adapter Pattern** agar saat ini berjalan penuh di atas **Supabase**, namun siap dialihkan ke **PostgreSQL Mandiri + Express.js REST API** kapan saja tanpa mengubah komponen UI.

---

## 1. Arsitektur Abstraksi Database

### A. Aplikasi Mobile (`mobile/src/repositories/adminBackendRepository.ts`)
- **Kontrak Interface:** `AdminBackendRepository`
- **Implementasi Aktif Saat Ini (`supabase`):** `SupabaseAdminBackendRepository`
- **Implementasi Siap Pakai (`express`):** `ExpressPostgresAdminBackendRepository`
- **Cara Beralih di Masa Depan:**
  Cukup ubah variabel di `mobile/.env`:
  ```env
  EXPO_PUBLIC_BACKEND_DRIVER=express
  EXPO_PUBLIC_API_BASE_URL=https://api.giganfinance.id/api/v1
  ```

### B. Aplikasi Web Developer / Admin Utama (`web/src/repositories/developerAdminRepository.ts`)
- **Kontrak Interface:** `DeveloperAdminRepository`
- **Implementasi Aktif Saat Ini (`supabase`):** `SupabaseDeveloperAdminRepository`
- **Implementasi Siap Pakai (`express`):** `ExpressPostgresDeveloperAdminRepository`
- **Cara Beralih di Masa Depan:**
  Cukup ubah variabel di `web/.env.local`:
  ```env
  NEXT_PUBLIC_BACKEND_DRIVER=express
  NEXT_PUBLIC_API_BASE_URL=https://api.giganfinance.id/api/v1
  ```

---

## 2. Langkah Menjalankan Migrasi SQL Baru di Supabase

Buka **Supabase Dashboard ➔ SQL Editor**, lalu jalankan isi file:
- `supabase/migrations/20261108000004_user_location_phone_device_lock.sql`

File SQL ini menambahkan:
1. Kolom `whatsapp_number`, `province`, `city`, `district`, `latitude`, `longitude`, `active_device_id`, `suspended_reason`, dan `suspended_at` pada tabel `public.profiles`.
2. Constraint unik **1 Akun = 1 Device, 1 Nomor WhatsApp, 1 Email** (`check_registration_uniqueness`, `complete_registration`, dan `register_device`).
3. Fungsi RPC khusus Developer/Admin Web:
   - `public.admin_list_users()` (memantau seluruh user, daerah asal, koordinat peta, dan perangkat).
   - `public.admin_set_user_status(p_user_id, p_status, p_reason)` (menonaktifkan user yang melanggar aturan atau mengaktifkan kembali).
   - `public.admin_reset_user_device(p_user_id)` (mereset kunci 1 perangkat jika user berganti HP).

---

## 3. Cara Menjalankan Web Dashboard Developer / Admin (`web/`)

```bash
cd web
npm install
npm run dev
```
Kemudian buka `http://localhost:3001` di browser dan login menggunakan akun email Developer/Admin Utama Anda.

