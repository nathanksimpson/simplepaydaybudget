# Payday (simple-payday-budget)

Shows how much you can safely spend today. Cloudflare Worker + D1 database.

| File | What it does |
| --- | --- |
| `public/app.js` | Screens and clicks |
| `public/calc.js` | All money and date maths, no screen code |
| `public/data.js` | Shape of a saved budget, categories, backups, sample data |
| `public/alerts.js` | Reads Hana Card and KakaoBank payment alerts (used by the page and the server) |
| `public/matching.js` | Spots purchases that pay a listed bill |
| `public/qrcode.js` | Draws QR codes ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT) |
| `public/_headers` | Browser protections |
| `public/sorting.js` | Sorts spending into categories, finds repeat purchases |
| `public/sortable.js` | Drag to reorder |
| `server/index.js` | Sends each request to the right place, saves budgets |
| `server/auth.js` | Logging in, lockouts, two-step, recovery codes, devices, invites |
| `server/people.js` | Tools for the owner of the app: reset links, removing accounts |
| `server/budgets.js` | Extra budgets on one account |
| `server/spending.js` | Spending log, phone keys, `POST /api/alerts` |
| `test/` | `npm test` checks the maths and the alert reader |

Run locally: put `SESSION_SECRET="..."` and `OPEN_SIGNUPS="true"` in `.dev.vars`, then `npm run dev`.

New database tables and columns are added automatically on the first request. Nothing existing is changed or removed, so an older version can be put back safely.

Pushing to `main` deploys to Cloudflare automatically. The first one-page version is in the `old-one-page-app` branch.
