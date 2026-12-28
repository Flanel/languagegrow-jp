# LinguaGrow JP — belajar bahasa Jepang pribadi (Rp0)

**Website:** https://flanel.github.io/languagegrow-jp/ (aktif setelah GitHub Pages menerbitkan main/docs).

## Mulai belajar
1. Buka website dari Chrome di HP atau laptop. Gunakan **Mulai belajar** untuk belajar tanpa akun.
2. Untuk sinkronisasi, gunakan **Pengaturan → Sinkronisasi antarperangkat → Hubungkan akun** dengan akun pelajar Supabase yang sama. Project URL dan publishable key sudah dikonfigurasi.
3. Pada Android pilih Install app / Tambahkan ke layar utama dari menu browser; di iOS gunakan Safari → Share → Add to Home Screen. Sambungkan internet minimal sekali untuk cache.
4. Materi lokal dapat digunakan offline setelah cache berhasil. Offline cloud sync dan merge otomatis belum didukung; simpan ekspor JSON jika perlu.

## Teknologi dan isi
React + Vite, static PWA GitHub Pages Free, Supabase Free PostgreSQL/Auth, pinned FSRS-6 via ts-fsrs, no cloud AI or paid APIs.
- 12 unit, 81 item, 162 variasi latihan pengenalan dan recall (fondasi menuju N5, bukan N5–N2 lengkap).
- Jadwal review, checkpoint, progress, kana keyboard, tema dark/light, ekspor JSON.
- Audio opsional via suara Jepang lokal browser; bukan listening formal.
- Database: lima tabel dengan RLS, CAS revision, idempotency, dan RPC authenticated. Tidak ada secret key di frontend.

## Developer — bukan syarat belajar
```sh
npm ci
npm test
npm run dev
npm run build:pages
```
Commit source dan folder `docs/` yang baru terbangun, lalu push main. GitHub Settings → Pages → Deploy from a branch → main /docs. Tidak perlu runner build tambahan milik aplikasi. `docs/` dibuat dari source, jangan edit langsung.
Migration sudah diterapkan ke proyek Supabase yang dikonfigurasi. Lihat [setup](supabase/SETUP.md) untuk pengelolaan akun/recovery dan [QA](QA_REPORT.md).

## Biaya dan batasan
GitHub repo public + Pages Free, Supabase Free. Tidak ada layanan berbayar yang diperlukan; ikuti batas free tier (dapat berubah). Supabase Free dapat pause akibat inaktivitas; resume lewat dashboard, tanpa upgrade. G1b menggunakan full snapshot maksimum 1,5 MB, 256 receipt terbaru; incremental sync diperlukan kelak jika data membesar. Ekspor progres rutin.
