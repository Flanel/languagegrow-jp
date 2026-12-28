# Sinkronisasi gratis (G1b) — Supabase

LinguaGrow-JP sudah dapat belajar secara lokal tanpa akun atau AI. Langkah ini **opsional hingga kamu memerlukan sinkronisasi**; gunakan Supabase Free dan jangan memasukkan metode pembayaran atau mengaktifkan fitur berbayar.

## 1. Buat database pribadi

1. Buka <https://supabase.com/dashboard> dan masuk/daftar dengan akunmu.
2. Buat satu **New project**. Pilih organisasi/plan **Free**, nama misalnya `linguagrow-jp`, region yang dekat, serta database password yang kuat. Simpan password tersebut sendiri; **jangan masukkan ke app, chat, atau source code**.
3. Tunggu project siap. Buka **SQL Editor → New query**.
4. Untuk proyek baru, jalankan [0001_initial.sql](migrations/0001_initial.sql) lalu [0002_private_rpc.sql](migrations/0002_private_rpc.sql). Proyek produksi LinguaGrow sudah menerima kedua migration; jangan jalankan ulang. Jalankan hanya pada project LinguaGrow baru. SQL ini membuat lima tabel, RLS owner-only, dan dua RPC. Tidak ada secret/service-role key yang dibutuhkan app.

## 2. Akun pelajar milikmu saja

1. Di Dashboard, buka **Authentication → Users → Add user / Create new user**. Buat user untuk emailmu sendiri dengan password unik. Jika ada opsi auto-confirm email, gunakan untuk akun pribadi yang benar-benar milikmu. (Nama menu dapat berbeda sedikit.)
2. Pada konfigurasi Authentication, pastikan **Email/password** aktif. Matikan **Allow new users to sign up** dan **Allow anonymous sign-ins** supaya orang lain tidak bisa mendaftarkan diri. Jangan menonaktifkan email sebagai metode login.
3. Cek kembali bahwa hanya user yang kamu buat terdapat di Authentication → Users.

Jangan bagikan kata sandi atau login melalui chat. Masukkan sendiri ke pengaturan app.

## 3. Sambungkan LinguaGrow-JP

- Di Dashboard project, pilih **Connect** dan salin **Project URL** (mis. `https://xxxxx.supabase.co`) serta **Publishable key** (`sb_publishable_...`) dari Settings → API Keys. Legacy **anon/public** key juga didukung jika masih tersedia.
- Gunakan **hanya** publishable/anon key (aman untuk client dengan RLS). Jangan gunakan secret key `sb_secret_...`, `service_role`, atau DB password.
- Buka LinguaGrow-JP melalui browser. **Pengaturan → Sinkronisasi antarperangkat**. URL dan public key proyek produksi sudah terisi. Isi email dan password lalu pilih **Hubungkan akun**.
- Jika cloud masih kosong dan perangkat sudah memiliki sesi, app menawarkan pemindahan progres. Cadangkan lokal lewat Ekspor JSON sebelum melakukan perpindahan. Jika cloud sudah berisi data, server canonical menjadi sumber utama.

Konfigurasi alternatif untuk build sendiri (tidak wajib; app menerima pengaturan URL dan public key di UI):

```dotenv
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

Simpan di `.env.local`, bukan Git; jangan sertakan password atau secret key.

## 4. Verifikasi nyata pada dua perangkat

1. Gunakan build app yang sama di perangkat A dan B (hosting statis HTTPS gratis diperlukan agar HP tidak bergantung pada laptop yang hidup).
2. Login akun pelajar yang sama pada keduanya.
3. Perangkat A: selesaikan satu soal, lihat perubahan progres tersimpan/sinkron aktif.
4. Perangkat B: buka ulang/refresh app. Periksa progres, sesi, dan checkpoint sama.
5. A lalu B: lakukan perubahan dari revision yang sama; app harus menolak perubahan usang dan memuat canonical server, bukan menimpa progres baru.
6. Dashboard SQL Editor (admin project) dapat memeriksa keberadaan lima tabel dan aktivitas. Jangan menyimpan/menyebarkan isi data profil pribadi.

## Ketika jaringan atau Free project tidak aktif

Jangan buat project baru atau meng-upgrade hanya untuk mengatasi gangguan. Gunakan latihan lokal; progres perangkat dan cloud tidak otomatis digabung jika koneksi gagal. Simpan ekspor JSON. Supabase Free dapat pause setelah 7 hari aktivitas rendah; pulihkan melalui Dashboard jika tersedia, bukan dengan trafik palsu atau langganan berbayar. Free saat diperiksa menyediakan 500 MB database, tetapi kuota/ketentuan dapat berubah. Tidak ada jaminan SLA atau akses cloud selalu tersedia.

## Struktur dan pengujian database

Lima tabel: `profiles` (preferensi dan revision), `sessions` (checkpoint terbaru), `card_states` (FSRS), `attempts` (append-only), `review_events` (review cold-only). RPC menggunakan row lock, compare-and-swap dan 256 receipt ID terbaru per pengguna. Retry receipt lama yang terhapus akan ditolak sebagai revision conflict, bukan dijalankan ulang. Setiap RPC mengirim snapshot lengkap maksimal 1,5 MB; batas ini dipilih untuk aplikasi personal kecil. Ekspor rutin; kelak perlu fitur delta sebelum riwayat mencapai batas. Tidak ada RPC penghapusan riwayat, agar kesalahan klien tidak menghilangkan attempt/review.

Migration diuji pada PostgreSQL/WASM PGlite dengan simulasi `auth.uid()` dan role Supabase: initial commit, replay, stale conflict, review cards/attempts, isolation, RLS, direct write rejection. Kedua migration sudah diterapkan pada project hosted LinguaGrow. Lakukan uji pengguna dua perangkat setelah akun owner tersedia.

Bila ingin mengulang uji lokal migration secara opsional dari root project (tidak diperlukan untuk belajar):

```sh
npm install --no-save --package-lock=false @electric-sql/pglite
node supabase/test.mjs
```

## Dokumentasi resmi

- <https://supabase.com/docs/guides/getting-started/api-keys>
- <https://supabase.com/docs/guides/auth/general-configuration>
- <https://supabase.com/docs/guides/platform/free-project-pausing>
- <https://supabase.com/kb/faqs/platform/free-postgres-for-side-projects>
