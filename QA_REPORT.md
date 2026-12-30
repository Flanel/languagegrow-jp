# G0–G1b verification
- G0: Vite production build berhasil, lockfile pinned.
- G1a: starter pack validated by unit tests (12 units, 81 items, unique recognition options and accepted recall keys). Direct browser preview manual workflow: open Today, start 15-step first session, learn kana, show hint, reload and resume with hint classification retained, answer via keyboard kana, finish all 15 steps (10 answers correct), view 12 units. No application error observed during this flow. Responsive CSS written, mobile device physical verification pending.
- Domain/content: 10 automated Node tests passed; real FSRS-6 fixture, normalization, classification, idempotency, due/error queue.
- G1b: PostgreSQL migration executed and tested in PGlite with simulated auth identities, RLS, no direct writes, CAS, duplicate/replay, append-only reviews, and full domain round-trip. Not tested against hosted Supabase or two physical devices yet.
- Build service worker/static deploy assets generated, offline shell behavior not browser-verified in production.
- Local Playwright Chromium binary unavailable in execution environment; browser UI manual check used cloud preview. Reproducible Playwright smoke test included; not counted as passing.
- No AI API, no paid provider, no external deployment made. Supabase/Cloudflare actual project setup and final hosted acceptance need user account access. No account passwords or service secrets included.
- Standalone HTML production artifact juga dibuka pada browser preview: UI berhasil render, seluruh JS/CSS inline, tidak ada application error pada console yang teramati. Pembukaan langsung file:// pada perangkat pengguna belum diuji.

## G1b deployment update
- Supabase Free verified, both migrations applied; five tables have RLS, no anonymous read, no direct authenticated mutation. Security Advisor: 0 findings after private RPC wrappers.
- GitHub Pages deployment build uses path-relative assets, manifest and service worker scope; unit tests 10/10. Automated Chromium unavailable, so hosted and offline browser acceptance still required.
- No billing upgrade or paid service activated.

## Production Vercel verification — 28 Dec 2026
- Vercel Hobby (personal, no paid add-on) and Supabase Free verified. GitHub Vercel automatic deploy from main.
- Initial Vercel deploy READY but public URL returned 404. Fixed outputDirectory=dist/client, Node 24, npm ci, test-gated build in project and vercel.json. Production domain subsequently rendered.
- Live browser (desktop): opened Today → started 15-step session → recognition with hint → reload/restored exact step/hint → correct feedback classified assisted → kana keyboard → correct recall → intentionally answered remaining questions as unknown to test incorrect feedback → 15/15 steps completed, 10 answers, 2 correct, 5 items, 1 session. Review showed scheduled cards and repeated-error focus; Progress showed per-unit counts. No app-origin console errors observed; browser-extension logs unrelated. Runtime logs returned no errors/fatal entries for the scoped deployment (static site; no server function expected).
- 14/14 Node automated tests pass, including 2 generated-worker tests (root and legacy subpath, simulated offline cache and external/POST bypass), public-key validation and checkpoint-only import. Actual device installation and physical offline mode not tested. Local Chromium binary unavailable.
- Hosted database: Security Advisor and Health Advisor zero findings. Under simulated authenticated role, get RPC returned empty state/revision 0 and invalid commit was safely rejected. Actual login, canonical cloud write and multi-device round-trip blocked until a learner Auth account exists.
- Hardened sync import: persist request before import, retry on failure; retain local data, protect against revision conflict; manual refresh on device switch; sign-out errors visible. Requires live authenticated acceptance.
- Legacy GitHub Pages home is a migration bridge with local JSON export; legacy recovery remains accessible. No learner data is deleted; origin storage remains separate. Vercel domain is the sole production URL.


## Upgrade kualitas belajar — 30 Dec 2026
- 20 unit, 142 item, 284 soal dasar (2 per item), 40 soal kontekstual dalam 13 modul. Materi ditulis secara orisinal dan bukan soal resmi JLPT.
- Pemeriksaan kompatibilitas membandingkan semua 81 ID dan kunci jawaban lama; semuanya dipertahankan, termasuk alternatif jawaban sebelumnya. Tidak ada perubahan schema PostgreSQL, FSRS, format progres, atau kredensial.
- 16/16 automated tests lulus, termasuk validasi jumlah aksara dasar, kunci, pilihan unik, pembahasan, dan struktur modul baru. Build produksi berhasil; font lokal subset diverifikasi mencakup seluruh aksara Jepang yang ada di konten saat ini. Warning ukuran chunk masih ada (sekitar 172 KB gzip).
- Hasil praktik kontekstual bersifat sesi, terpisah dari penilaian mandiri FSRS. Latihan peran bukan chatbot dan tidak menilai pelafalan.
- Smoke test browser diperbarui untuk navigasi, pembahasan, latihan peran, dan hasil; perlu verifikasi browser produksi setelah deploy.
