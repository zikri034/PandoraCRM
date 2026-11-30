# Pandora CRM Final (Supabase Edition)

Sistem Manajemen Hubungan Pelanggan untuk **Rental PS Pandora** berbasis strategi **TOWS Kuadran III (Turn-around)** — Kelompok 67 (UAS P16).

## Fitur & Modul Utama
- **Modul 0 — Autentikasi & Reset Data Demo:** Supabase Auth (`admin@pandora.test` / `demo123` atau alias `admin_pandora`) + tombol masuk 1-klik + Reset Data Demo 2-klik.
- **Modul 1 — Pelanggan & ID Member (`WO1`):** CRUD member dengan ID otomatis `PDR-XXX`, validasi nomor WA `62...` unik, **hashing SHA-256 satu arah (`no_wa_hash`) + masking (`no_wa_masked`) tanpa menyimpan nomor asli di database**, dan flag `setuju_promo`.
- **Modul 2 — Reservasi & Billing (`WO2`):** Deteksi bentrok jadwal unit otomatis, penukaran E-Voucher VIP 1 jam, serta tombol **Salin Nota** & **Kirim WA**.
- **Modul 3 — Keluhan & Tiket (`WT1`):** Auto-PIC berdasarkan kategori, banner & label SLA realtime (>10 mnt / >24 jam), toast notifikasi Realtime ke PIC, tombol **Notif PIC via WA**, dan **Selesai Langsung (FCR)**.
- **Modul 4 — Win-Back (`ST2`):** Filter member pasif opt-in UU PDP, CRUD Multi-Template pesan, kirim via `wa.me`, log pengiriman, dan pelacakan konversi kembali reservasi.
- **Modul 5 — Poin Jam Main & VIP (`ST1`):** Akumulasi jam main 30 hari terakhir, status VIP (`> 20 jam`), dan penerbitan E-Voucher 1 jam.
- **Modul 6 — Survei Kepuasan (`CSAT`):** Penilaian bintang 1–5 dan komentar pasca-main pada reservasi berstatus `Selesai`.
- **Modul 7 — Dashboard 7 KPI (`WT2`):** 7 KPI otomatis lengkap dengan penjelasan awam, target, status warna, dan grafik batang Reservasi 7 Hari Terakhir (Recharts).
- **Modul 8 — Pengaturan (`Settings`):** Konfigurasi tarif/jam, jumlah unit, batas pasif, batas VIP, dan SLA secara dinamis.

---

## Panduan Setup Supabase

1. **Buat Proyek Supabase Baru** di [supabase.com](https://supabase.com).
2. **Jalankan Skema Database:**
   Buka **SQL Editor** di Dashboard Supabase, lalu salin dan jalankan isi file [`supabase/schema.sql`](./supabase/schema.sql).
   *(Jika Anda sudah menjalankan skema versi lama yang masih memiliki kolom `no_wa`, jalankan [`supabase/migrate_phone_hash.sql`](./supabase/migrate_phone_hash.sql) untuk mengonversi data menjadi `no_wa_hash` + `no_wa_masked` dan menghapus kolom `no_wa`.)*
3. **Tanam Data Awal (Seed Demo):**
   Jalankan isi file [`supabase/seed.sql`](./supabase/seed.sql) di SQL Editor (atau gunakan tombol **Reset Data Demo** setelah login).
4. **Buat Akun Demo di Supabase Auth:**
   - Buka **Authentication -> Users -> Add user -> Create new user**.
   - Email: `admin@pandora.test`
   - Password: `demo123`
   - Centang **Auto Confirm User**.
5. **Konfigurasi Environment Lokal:**
   ```bash
   cp .env.example .env
   ```
   Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dari **Project Settings -> API**.
6. **Jalankan Aplikasi Lokal:**
   ```bash
   npm install
   npm run dev
   ```

---

## Panduan Deploy Publik (Vercel / Netlify)

### Deploy ke Vercel
1. Push folder `pandora-crm-final` ke repository GitHub (atau hubungkan root directory ke `pandora-crm-final`).
2. Import project di [vercel.com](https://vercel.com) dengan Framework Preset **Vite**.
3. Tambahkan Environment Variables di Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Klik **Deploy**.

### Deploy ke Netlify
1. Build command: `npm run build`
2. Publish directory: `dist`
3. Tambahkan Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) di Site Configuration.
4. Untuk SPA routing, tambahkan rule redirect `/* -> /index.html 200` (opsional karena navigasi menggunakan state aplikasi).

---

## Akun Pengujian Demo
- **Email / Alias:** `admin@pandora.test` (atau `admin_pandora`)
- **Password:** `demo123`
- *Catatan: Akun demo khusus pengujian sistem, bukan kredensial pribadi.*
