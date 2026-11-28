# ArsipDigital — Deployment (Spacefast)

> **DEPLOYED and verified 2026-11-28** — https://arsipdigital-demo.space.fast/ (Space `arsipdigital-demo`, team `ardha-team`,
> public, `noindex`). Environment: `SETUP_TOKEN` (secret), `DEMO_MODE=true`, `DB_DIALECT=mysql`.

Procedure (same as the other projects):
```bash
cd projects/04-arsipdigital
npm ci && npm run typecheck && npm test && npm run build      # build = typecheck + vite build + worker bundle
npx spacefast publish ./dist --prebuilt --team ardha-team --slug arsipdigital-demo --access public --noindex
node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))" > .setup-token   # git-ignored
npx spacefast env set SETUP_TOKEN --secret --value-from-stdin --space arsipdigital-demo < .setup-token
npx spacefast env set DEMO_MODE true --space arsipdigital-demo
npx spacefast env set DB_DIALECT mysql --space arsipdigital-demo
curl -X POST https://arsipdigital-demo.space.fast/api/setup/seed -H "Authorization: Bearer $(cat .setup-token)" -H "X-Requested-With: fetch"
```
- `dist/` holds the static pages plus `dist/functions/api/[...rest].js` (the Hono worker), which claims `/api/*`.
- `public/_headers` sets CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag: noindex` and
  `Cache-Control: no-store` for `/app/*`. API responses add Hono `secureHeaders` and `Cache-Control: no-store`.
- `/api/setup/seed` migrates first, refuses with 409 when users exist (add `?force=1` to wipe and re-seed). Without `SETUP_TOKEN` the
  setup endpoints answer 404.
- Local link state lives in `.spacefast/` (git-ignored); it records the last published version as v1.

## Verification (2026-11-28)
Seed → `{units: 6, classifications: 10, users: 7, archives: 60, versions: 83, loans: 15}`. Health ok; staff sees 40 archives (only
`biasa`/`terbatas`), other-unit download 403, reports 403; admin sees 60, download 200 `application/pdf` starting with `%PDF-1.4`,
reports 200; CSP header present. Details in `TEST_REPORT.md` → "Live checks".
