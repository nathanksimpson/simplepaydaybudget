# Payday Calculator (simple-payday-budget)

Cloudflare Worker + D1 app. Rebuilt from the live Worker on 2026-12-22 (server/index.js is the
deployed bundle, so it is plain JavaScript rather than the original TypeScript).

- `public/` – the page (index.html, styles.css, app.js), served as Worker static assets
- `server/index.js` – the API: /api/login, /api/register, /api/logout, /api/me, /api/budget, /api/rates
- `wrangler.jsonc` – Worker name, D1 binding `DB` (payday-budget), keeps dashboard vars on deploy

Run locally: put `SESSION_SECRET="..."` and `SEED_DEMO_USER="true"` in `.dev.vars`, then `npx wrangler dev`.
Deploy: `npx wrangler deploy` (or connect this repo in Cloudflare Workers Builds).
