# Piket Sampah

Aplikasi web minimalis (PWA) untuk mengelola antrian piket buang sampah kontrakan atau kos. Dirancang agar tetap bersih, cepat dibuka dari HP, dan **100% gratis** menggunakan **Supabase (Free Tier)** serta **Vercel**.

## Fitur Utama

- **Fokus pada Giliran Sekarang** — Menampilkan siapa yang bertugas saat ini dan daftar antrian berikutnya tanpa tampilan ramai.
- **Wajib Bukti Foto** — Setiap penyelesaian piket mewajibkan foto bukti langsung dari kamera HP. Foto otomatis dikompres di browser (~70–100 KB) agar hemat kuota storage.
- **Identitas Tanpa Ribet Login** — Pengguna cukup memilih namanya sekali di HP masing-masing. Setiap catatan di riwayat otomatis merekam siapa yang membuang sampah dan siapa yang mencatatnya.
- **Rotasi Antrian Adil** — Jika yang membuang sampah bukan orang di urutan pertama, nama pembuang yang sebenarnya akan dicatat dan pindah ke urutan terakhir, sementara giliran pertama tetap bertahan.
- **Riwayat & Pratinjau Foto** — Catatan kronologis lengkap dengan waktu dan *thumbnail* foto bukti yang bisa diperbesar.
- **Pengingat WhatsApp & Urungkan (Undo)** — Kirim pengingat 1 tap via WhatsApp, serta tombol *undo* jika terjadi salah pencet.
- **Kelola Anggota Fleksibel** — Ubah nama, tambah/hapus, dan atur urutan anggota langsung dari aplikasi.
- **Siap Di-install di HP (PWA)** — Bisa ditambahkan ke layar utama Android maupun iPhone seperti aplikasi native.
- **Mode Lokal Otomatis** — Bisa langsung dicoba di browser tanpa setup database; otomatis tersinkron secara *real-time* begitu Supabase dihubungkan.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **Backend & Realtime:** Supabase (PostgreSQL, Realtime, Storage)
- **Hosting:** Vercel (Free Tier)

## Menjalankan di Lokal

```bash
git clone <url-repo-ini>
cd <nama-folder>
npm install
npm run dev
```

Aplikasi langsung bisa dijalankan di `http://localhost:5173` dalam mode lokal (`localStorage`).

## Setup Supabase (Sinkronisasi Real-time Gratis)

1. Buat project gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor → New Query**, salin seluruh isi file [`supabase/schema.sql`](./supabase/schema.sql), lalu klik **Run**.
   - Script ini akan membuat tabel `queue_state` dan `queue_logs`, mengatur izin `anon` + RLS, mengaktifkan Realtime, serta membuat bucket Storage publik bernama `proofs`.
3. Ambil kredensial project:
   - **Project URL:** Buka **Settings → Data API** (ambil domain dasarnya, misal `https://xxxx.supabase.co`).
   - **Publishable Key:** Buka **Settings → API Keys** lalu salin **Publishable key** (`sb_publishable_...`). *Jangan gunakan Secret key.*
4. Salin `.env.example` menjadi `.env` lalu isi:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxx
   ```
5. Jalankan ulang `npm run dev`.

## Deploy Gratis ke Vercel

1. Push repository ke GitHub.
2. Buka [vercel.com](https://vercel.com) → **Add New → Project** → pilih repository ini.
3. Masukkan 2 **Environment Variables** (`VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`).
4. Klik **Deploy**.

### Memasang sebagai Aplikasi di HP (PWA)
- **Android (Chrome):** Buka link Vercel → menu `⋮` → **Install app / Tambahkan ke layar utama**.
- **iPhone (Safari):** Buka link Vercel → tombol **Share** → **Add to Home Screen**.

## Struktur Proyek

```text
├── public/                 # Asset PWA (manifest, icon, service worker)
├── src/
│   ├── components/         # CompleteSheet, IdentitySheet, MembersSheet
│   ├── lib/                # Supabase client, storage layer, kompresi foto, formatter
│   ├── App.tsx             # Halaman utama & state antrian
│   └── styles.css          # Design system minimalis
├── supabase/
│   └── schema.sql          # Skema tabel, RLS, Storage bucket, dan Realtime
└── .env.example            # Template environment variable
```

## Lisensi

MIT
