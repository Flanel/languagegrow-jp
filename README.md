# LinguaGrow JP — belajar bahasa Jepang pribadi (Rp0)

**Website produksi:** https://languagegrow-jp.vercel.app/

GitHub Pages lama (https://flanel.github.io/languagegrow-jp/) menjadi halaman pemindahan/pemulihan progres lokal; kedua alamat memiliki penyimpanan browser terpisah. Ekspor JSON dari alamat lama sebelum berganti alamat, lalu pulihkan di website produksi sebelum login. Jangan belajar bergantian di dua alamat tanpa akun sinkronisasi.

## Mulai belajar
1. Buka website dari Chrome di HP atau laptop. Gunakan **Mulai belajar** untuk belajar tanpa akun.
2. Untuk sinkronisasi, gunakan **Pengaturan → Sinkronisasi antarperangkat → Hubungkan akun** dengan akun pelajar Supabase yang sama. Saat pindah perangkat gunakan **Muat progres terbaru** atau refresh website. Project URL dan publishable key sudah dikonfigurasi.
3. Pada Android pilih Install app / Tambahkan ke layar utama dari menu browser; di iOS gunakan Safari → Share → Add to Home Screen. Sambungkan internet minimal sekali untuk cache.
4. Materi lokal dapat digunakan offline setelah cache berhasil. Offline cloud sync dan merge otomatis belum didukung; simpan ekspor JSON jika perlu.

## Teknologi dan isi
React + Vite, static PWA Vercel Hobby, Supabase Free PostgreSQL/Auth, pinned FSRS-6 via ts-fsrs, no cloud AI or paid APIs.
- 20 unit, 142 item, 284 soal kartu (pengenalan dan jawaban tertulis), termasuk 46 hiragana dan 46 katakana dasar. 13 modul praktik dengan 40 soal kontekstual: 8 dialog, 3 bacaan, 2 modul tata bahasa. Materi orisinal fondasi menuju N5, bukan N5–N2 lengkap.
- Jadwal review, checkpoint, progress, kana keyboard, tema dark/light, ekspor JSON.
- Praktik kontekstual: pilihan ganda, panduan/terjemahan, latihan peran dengan respons tersembunyi, dan pembahasan per soal. Skor praktik hanya selama sesi dan tidak mengubah FSRS.
- Font Open Sans dan subset Noto Sans CJK JP dilayani lokal dan dicache bersama aplikasi; lisensi di public/fonts/.
- Audio opsional via suara Jepang lokal browser; bukan listening formal atau penilaian pelafalan.
- Database: lima tabel dengan RLS, CAS revision, idempotency, dan RPC authenticated. Tidak ada secret key di frontend.

## Developer — bukan syarat belajar
```sh
npm ci
npm test
npm run dev
npm run build
```
Push source ke `main`; Vercel menjalankan `npm test && npm run build` dan menyajikan `dist/client` berdasarkan `vercel.json`. Folder `docs/` merupakan halaman pemindahan alamat dan build pemulihan lama, bukan target produksi.
Migration sudah diterapkan ke proyek Supabase yang dikonfigurasi. Lihat [setup](supabase/SETUP.md) untuk pengelolaan akun/recovery dan [QA](QA_REPORT.md).

## Biaya dan batasan
GitHub repo public, Vercel Hobby (penggunaan pribadi non-komersial), Supabase Free. Tidak ada layanan berbayar yang diperlukan; ikuti batas free tier (dapat berubah). Supabase Free dapat pause akibat inaktivitas; resume lewat dashboard, tanpa upgrade. G1b menggunakan full snapshot maksimum 1,5 MB, 256 receipt terbaru; incremental sync diperlukan kelak jika data membesar. Ekspor progres rutin.
