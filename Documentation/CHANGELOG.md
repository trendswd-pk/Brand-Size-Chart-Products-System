# Changelog

All notable changes to Trends WD Size Chart System are documented here.

## [1.0.1] — 2026-10-08

### Added
- Local development notes for running Demo Mode without Supabase, and for compiling the production app when public Supabase variables are present.

## [1.0.0] — 2026-09-08

### Added
- Initial Demo Mode with offline localStorage sandboxes, login account cards, and professional seed data.
- Documentation guides for Login, Dashboard, Products, Size Charts, POS Stock, Settings, Profile, and Mobile.
- Playwright screenshot set under `Documentation/images/` with screenshot index.
- Trends WD branding defaults across the product and demo.
- Portfolio Cursor rules for changelog and version discipline.

### Changed
- Refreshed root README with product overview, Demo Mode / docs pointers, and embedded screenshots from `Documentation/images/`.

### Fixed
- Excluded `demo-mode/` from the production Next.js TypeScript/ESLint build so Vercel deploys succeed.
