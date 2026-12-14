# LaundryKu

Aplikasi web laundry sederhana untuk kasir. Dibuat untuk satu laundry dulu,
dipakai nyata, tanpa biaya rilis. Dirancang multi-tenant sejak awal, jadi
nanti laundry lain bisa ikut tanpa bongkar ulang.

Fitur:

- Login kasir
- Input order dengan harga otomatis (nama, nomor WA, layanan, berat/jumlah,
  perkiraan selesai, status pembayaran)
- Nota digital dengan link berkode acak, dikirim lewat WhatsApp (link wa.me,
  gratis, kasir tinggal klik kirim)
- Cetak nota untuk arsip
- Ubah status cucian: diterima → diproses → selesai → sudah diambil
- Tombol WhatsApp "cucian selesai" ke pelanggan
- Laporan harian: jumlah order, omzet, yang belum lunas
- Pengaturan nama/nomor WA laundry dan layanan beserta harganya

Teknologi: Next.js (App Router, TypeScript) + Supabase (Postgres + Auth).
Bahasa tampilan: Bahasa Indonesia.

> Catatan: nama laundry, nomor WA, dan harga layanan yang terpasang awal
> adalah **contoh**, bukan data asli. Ganti di halaman **Pengaturan**
> setelah login pertama.

## 1. Buat proyek Supabase gratis

1. Buka https://supabase.com lalu daftar/masuk (bisa pakai akun GitHub).
2. Klik **New project**. Beri nama, misalnya `laundryku`. Buat kata sandi
   database dan simpan baik-baik. Pilih region terdekat (Singapore).
3. Tunggu proyek selesai dibuat (beberapa menit).

## 2. Jalankan skema database

1. Di dashboard Supabase, buka menu **SQL Editor**.
2. Buka file `supabase/schema.sql` di repo ini, salin **seluruh** isinya,
   tempel ke SQL Editor, lalu klik **Run**.
3. Skema ini membuat tabel `laundries`, `profiles`, `services`,
   `customers`, `orders`, `order_items`, mengaktifkan Row Level Security
   (kasir hanya bisa mengakses data laundry-nya sendiri), fungsi nota
   publik `get_public_nota(token)`, serta seed contoh satu laundry dan
   empat layanan contoh.

## 3. Buat user kasir

1. Di dashboard Supabase, buka **Authentication → Users → Add user**.
2. Isi email dan kata sandi kasir. Centang **Auto Confirm User**.
3. Salin **UUID** user yang baru dibuat.
4. Kembali ke **SQL Editor**, jalankan perintah di bagian paling bawah
   `supabase/schema.sql` (yang diawali `insert into public.profiles`),
   dengan UUID tadi menggantikan tulisan `GANTI-DENGAN-UUID-USER-KASIR`.

Tanpa langkah 4, kasir bisa login tapi belum terhubung ke laundry mana pun,
dan aplikasi akan menampilkan petunjuknya.

## 4. Isi variabel lingkungan (env)

Di dashboard Supabase buka **Project Settings → API**. Salin:

- **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
- **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Untuk jalan di komputer sendiri, salin `.env.example` menjadi `.env.local`
lalu isi kedua nilai itu. Untuk hosting, isi di pengaturan environment
variables hosting-nya (lihat langkah 6).

Kunci `anon` memang aman ditaruh di aplikasi web: keamanan data dijaga oleh
Row Level Security di database, bukan oleh kerahasiaan kunci ini. Jangan
pernah memakai kunci `service_role` di aplikasi ini.

## 5. Jalankan di komputer sendiri

```bash
npm install
npm run dev
```

Buka http://localhost:3000 lalu masuk dengan email kasir dari langkah 3.
Setelah masuk, buka **Pengaturan** dan ganti nama laundry, nomor WA, dan
harga layanan contoh menjadi data asli.

## 6. Deploy gratis

Pilihan paling mudah: **Netlify** (gratis, mendukung Next.js langsung).

1. Push repo ini ke GitHub.
2. Buka https://app.netlify.com, daftar/masuk dengan GitHub.
3. **Add new site → Import an existing project**, pilih repo `laundryku`.
4. Netlify mendeteksi Next.js otomatis (build command `npm run build`).
5. Di **Site settings → Environment variables**, tambahkan
   `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
6. Deploy. Alamat gratisnya berbentuk `https://nama-situs.netlify.app`.
   Kasir cukup membuka alamat itu di HP lalu memilih "Tambahkan ke layar
   utama" agar terasa seperti aplikasi.

Alternatif **Cloudflare Pages**: juga gratis, tetapi Next.js di sana butuh
adapter tambahan (mis. `@cloudflare/next-on-pages` atau OpenNext). Kalau
baru pertama kali, Netlify lebih sederhana. Domain sendiri bisa menyusul
kapan pun, tidak wajib.

## 7. Cadangan data berkala (penting)

Paket gratis Supabase tidak punya cadangan otomatis yang lengkap. Ekspor
data secara berkala, misalnya seminggu sekali:

1. Dashboard Supabase → **Table Editor**, pilih tabel `orders`.
2. Klik menu ekspor/unduh (ikon unduh) untuk menyimpan CSV.
3. Ulangi untuk `order_items` dan `customers`. Simpan file-nya di tempat
   aman (mis. Google Drive).

Karena aplikasi dipakai setiap hari, proyek Supabase gratis tidak akan
"tidur" karena tidak aktif. Kalau nanti order sudah sangat ramai atau
laundry lain ikut bergabung, baru pertimbangkan paket berbayar.

## Keamanan nota publik

Pelanggan membuka nota lewat link `/nota/<token>` tanpa login. Token adalah
32 karakter acak (128-bit) yang dibuat database untuk tiap order, sehingga
tidak bisa ditebak. Aplikasi tidak membuka tabel `orders` untuk publik;
satu-satunya jalan adalah fungsi `get_public_nota(token)` di database yang
hanya mengembalikan satu nota yang tokennya cocok persis, dengan field
seperlunya untuk nota. Data order lain tidak pernah terekspos.

## Struktur proyek

```
app/                 halaman (beranda, login, order, nota, laporan, pengaturan)
components/Shell.tsx kerangka menu + petunjuk pengaturan
lib/                 klien Supabase, tipe data, format rupiah/WA, hook auth
supabase/schema.sql  skema database + RLS + seed contoh
public/              manifest PWA + ikon
```
