# Agent notes

Follow `.cursor/rules/portfolio-product.mdc`.
Portfolio pipeline: `demo-mode/` + `Documentation/` (screenshots in `Documentation/images/`).
On changes: update CHANGELOG and version files per the rule — do not wait to be asked.

## Cursor Cloud specific instructions

- Install both apps from the repo root: `npm ci`, then `npm ci --prefix demo-mode`. For documentation screenshots, also run `npm --prefix demo-mode exec -- playwright install chromium` before `npm run screenshots` inside `demo-mode`.
- The app that runs without secrets is Demo Mode: `cd demo-mode && npx next dev -H 0.0.0.0 -p 3000`. Open http://localhost:3000/login and use the Admin account card. Product data stays in browser localStorage.
- Root `npm run lint` and `npm run build` target the production app. `next build` exits during page-data collection unless `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. Placeholder values are enough to compile. Live login needs a real Supabase project (`cp .env.example .env.local`). Shopify variables and `CRON_SECRET` are only required for those integrations.
- Demo Mode checks that do not need an env file: `npm run lint` and `npm run build` inside `demo-mode`.
