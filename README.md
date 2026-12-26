# Piket Sampah

Aplikasi web minimalis untuk antrian buang sampah kontrakan (10 orang). Dibangun dengan **React + Vite**, gratis 100% menggunakan **Supabase (Free Tier)** dan **Vercel**.

## Fitur
- **Identitas tanpa ribet login**: Pilih nama sekali di HP masing-masing; setiap klik **Sudah buang** otomatis mencatat siapa pelakunya.
- **Wajib bukti foto**: Saat klik **Sudah buang**, langsung buka kamera HP. Foto otomatis dikompres (~80 KB) lalu disimpan ke Supabase Storage gratis (bucket `proofs`).
- **Giliran sekarang**: Menampilkan siapa yang bertugas saat ini dan tombol **Sudah buang**.
- **Ingatkan via WhatsApp**: Membuka WhatsApp dengan pesan pengingat siap kirim.
- **Urungkan (Undo)**: Membatalkan jika salah klik.
- **Riwayat + pratinjau foto**: Mencatat riwayat piket, siapa yang mencatat, dan thumbnail foto bukti yang bisa diperbesar.
- **Atur Anggota**: Mengubah 10 nama anggota dan urutan antrian langsung dari aplikasi.
- **Mode Lokal Otomatis**: Bisa langsung dicoba tanpa setup database; saat Supabase dihubungkan, semua HP otomatis tersinkron secara *real-time*.

## Menjalankan di Lokal
```bash
npm install
npm run dev
```

## Setup Gratis agar Tersinkron di Semua HP (Supabase + Vercel)
1. Buat akun gratis di [supabase.com](https://supabase.com) lalu buat 1 project baru.
2. Buka **SQL Editor** di Supabase, salin isi file `supabase/schema.sql`, lalu klik **Run**.
3. Buka **Project Settings → API**, salin **Project URL** dan **anon public key**.
4. Buat file `.env` dari `.env.example` dan isi:
   ```env
   VITE_SUPABASE_URL=https://xxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. Deploy gratis ke [vercel.com](https://vercel.com) (hubungkan repo GitHub, masukkan 2 Environment Variables di atas, lalu klik **Deploy**).
6. Taruh link Vercel di deskripsi grup WhatsApp kontrakan.
