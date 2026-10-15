# Changelog

All notable changes to Trends WD Size Chart System are documented here.

## [1.0.1] — 2026-10-15

### Added
- Products Details: link a Women or Kids size chart on the product form (next to Variant Grams), filtered by the product category; linked chart appears in the product detail view.
- Products Details: Create on Shopify generates the linked size chart as a PNG, uploads it to Shopify Files, and saves it on the product metafield `custom.products_size_chart`.
- Products Details: Shopify Collections field for comma-separated collection handles (e.g. `formal, new-arrival, frock`); Create on Shopify joins those custom collections, and CSV export includes them.
- Products Details: searchable multi-select for Shopify collections (loads live from Shopify; chips for selected handles).
- Products Details: **Duplicate** action copies Description and Shopify Collections into a new editable product form (other fields stay blank).
- Women and Kids Size Chart: **Update at Shopify** action opens a product picker (live Shopify search), uploads the chart PNG once, and sets metafield `custom.products_size_chart` on each selected product; chart status becomes **Updated**.

### Changed
- Products Details: **Create on Shopify** is hidden for products with status **Updated**.
- Products Details: after a successful **Create on Shopify**, the product status and any linked size chart status are set to **Updated**.
- Products Details: bottom-wear length labels use **{Garment} Open at Bottom** (Trouser, Shalwar, Gharara, etc.) in the form preview and Shopify description HTML; shirt/dupatta keep **Length Small Size**.
- Settings → Variants: **Style Set** table (Maxi, Frock, etc.) for product description shirt styles.
- Settings → Variants: table cards use a responsive wrap grid (1 / 2 / 3 / 4 columns by screen width), similar to Bootstrap column wrapping.
- Products Details: shirt garment row includes a Style Set dropdown; selected style is printed in bold in the Shopify body HTML immediately before Cutline.
- Products Details: linking a size chart auto-checks matching description garment types and fills Small-size shirt **length** and bottom **open** values into the description length fields.
- Products Details: bottom open autofill skips values under **10"** (leave blank for manual entry).
- Products Details: **Load collection** next to Shopify Collections Refresh copies collection handles from another product on the same page list (newest products first).
- Products Details: variant color codes from POS SKUs use the segment before the trailing size (e.g. `…-N.BLU-L` → `N.BLU`), not the first token after the item code.
- Products Details: variant SKUs are taken from POS Stock by matching item name + color + size (full SKU, e.g. `…-FTF-N.BLU-S`), instead of building a short item-code + color-code + size string.
- Products Details: variant Sale Price, Retail Price, and Quantity fill from the same POS Stock row as the matched SKU (color + size), so prices/qty stay in sync with the full POS SKU.
- Products Details: auto title order is **Stuff + Type | Item Code** (Stuff first, then Type).
- Products Details: all Details tab fields are required (Item Code, Status, Category, Stuff, Type, Retail Price, Discount %, Sale Price, Variant Grams, Size Chart, Shopify Collections).

### Fixed
- Products Details: opening Add after saving a product no longer shows the previous product’s details or stale POS Stock autofill; Add remounts a clean form and refreshes the in-memory POS Stock lookup cache.
- Products Details: clearer Shopify error when `read_locations` is missing; optional `SHOPIFY_LOCATION_ID` env bypass for inventory location.
- Products Details: editing a product no longer drops a previously linked size chart (race on form open).
- Women and Kids Size Chart: re-edit no longer re-checks measurement fields (or sizes) the user had cleared — saves only selected measurement keys, and the edit form no longer reseeds from Auto defaults when settings catalogs refresh.
- Products Details / Size Chart Shopify upload: clearer error when `write_files` is missing (`stagedUploadsCreate` access denied) so size chart metafield failures explain how to reauthorize.
- Products Details / Size Chart Shopify upload: on `write_files` access denied, clears the cached Shopify token and retries once (stale token after adding scopes); message clarifies this is permissions, not product/metafield timing.
- Shopify size chart upload: checks that the live access token includes `write_files` and lists granted scopes when missing (localhost vs live are separate env — not browser cache).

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
