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
