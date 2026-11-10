# Gigan Finance — Aplikasi Pencatatan Keuangan Personal & Keluarga

Aplikasi mobile React Native (Expo + TypeScript) berarsitektur **Offline-First & Privacy-First** sesuai spesifikasi lengkap di `flow.md`.

## Prinsip Privasi Utama
1. **Data Keuangan 100% di Kendali Pengguna:** Seluruh transaksi, kategori, saldo, tabungan, tabungan anak, dan tujuan keuangan (*financial goals*) disimpan di **Google Spreadsheet** milik pengguna sendiri dan di-cache secara lokal di **SQLite** perangkat.
2. **Pemisahan Database Tegas:** **Supabase** hanya menyimpan identitas autentikasi, biodata wajib (`full_name`, `address`), administrasi workspace personal & keluarga, undangan (hash SHA-256), perangkat, dan versi aplikasi. Supabase **tidak pernah** menerima nominal uang atau isi transaksi.
3. **Mode Keluarga Tanpa Verifikasi Google:** Ketika bergabung ke workspace keluarga, Owner cukup membagikan akses **Editor** ke email Google anggota melalui tombol **Share / Bagikan** di Google Sheets. Jika anggota mencoba menambah/mengedit data sebelum diberi akses Editor, aplikasi menampilkan pesan informasi langsung dari Google Spreadsheet beserta alamat email Google yang harus diberi izin.

---

## Struktur Proyek

```
gigan-finance/
├── flow.md                                       # Spesifikasi kebutuhan sistem
├── supabase/
│   ├── migrations/
│   │   ├── 20261105000001_core_schema.sql        # Tabel profiles, workspaces, members, invitations, dll.
│   │   ├── 20261105000002_rls_and_rpc.sql        # Row Level Security (RLS) & fungsi RPC aman
│   │   └── 20261105000003_seed_app_config.sql    # Seed konfigurasi app_versions & app_settings
│   └── functions/
│       ├── receipt-ocr/index.ts                  # Edge Function proxy OCR struk belanja (Gemini Vision)
│       └── delete-account/index.ts               # Edge Function penghapusan akun permanen
└── mobile/                                       # Aplikasi React Native + Expo Router + TypeScript
    ├── src/
    │   ├── app/                                  # Expo Router screens ((tabs), auth, privacy, family, sync, dll.)
    │   ├── components/                           # Reusable UI components (common, forms, cards, charts, calendar, skeletons)
    │   ├── constants/                            # Kategori default & konstanta keuangan
    │   ├── database/                             # SQLite client & sistem migrasi berversi (PRAGMA user_version)
    │   ├── entities/                             # Domain entities (finance & admin)
    │   ├── hooks/                                # Custom hooks (useLiveQuery, useAutoSync)
    │   ├── repositories/                         # Local SQLite repository & RemoteFinanceDataSource interface
    │   ├── services/                             # Supabase, Google Auth/Sheets/Drive, Sync Engine, AI OCR, PDF Reports, Updates
    │   ├── stores/                               # Zustand global state store
    │   ├── theme/                                # Light & Dark mode tokens
    │   ├── utils/                                # Money (integer IDR), Date, Error mapper, Version, Zod validation
    │   └── __tests__/                            # Unit & integration tests (Jest)
    ├── app.json
    ├── eas.json
    └── .env.example
```

---

## Panduan Konfigurasi & Menjalankan Aplikasi

### 1. Setup Database Supabase
1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** di dashboard Supabase lalu jalankan isi file migrasi secara berurutan:
   - `supabase/migrations/20261105000001_core_schema.sql`
   - `supabase/migrations/20261105000002_rls_and_rpc.sql`
   - `supabase/migrations/20261105000003_seed_app_config.sql`
3. (Opsional untuk fitur AI Scan Struk & Hapus Akun) Deploy Supabase Edge Functions:
   ```bash
   supabase secrets set GEMINI_API_KEY=your_gemini_api_key
   supabase functions deploy receipt-ocr
   supabase functions deploy delete-account
   ```

### 2. Setup Google OAuth (Tanpa Verifikasi Publik)
1. Buka [Google Cloud Console](https://console.cloud.google.com/).
2. Aktifkan **Google Sheets API** dan **Google Drive API**.
3. Pada **OAuth consent screen**, tambahkan scope:
   - `https://www.googleapis.com/auth/spreadsheets`   
   - `https://www.googleapis.com/auth/drive.file`
4. Buat **OAuth 2.0 Client IDs** untuk **Android**, **iOS**, dan **Web application** (Web Client ID diperlukan oleh `@react-native-google-signin/google-signin`).

### 3. Konfigurasi Environment Mobile (`.env`)
Salin `mobile/.env.example` menjadi `mobile/.env` lalu isi:
```env
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=xxxx.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=xxxx.apps.googleusercontent.com
```

### 4. Instalasi & Menjalankan Aplikasi
```bash
cd mobile
npm install --legacy-peer-deps

# Menjalankan pengecekan TypeScript & Unit Test
npm run typecheck
npm test

# Menjalankan server pengembangan Expo
npx expo start
```
> **Catatan Development Build:** Untuk menguji login Google OAuth native di perangkat Android/iOS, bangun Development Build dengan `npx expo run:android` / `npx expo run:ios` atau melalui EAS Build (`npx eas-cli@latest build --profile development`).

