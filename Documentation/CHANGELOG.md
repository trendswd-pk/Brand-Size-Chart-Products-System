# Changelog

All notable changes to Trends WD Size Chart System are documented here.

## [1.5.0] — 2026-12-24

### Added
- **Brand** filter is now on every list that already has filters: Products Details, POS Stock, STR Stock, Women Size Chart, and Kids Size Chart. Products Details uses the POS Brand for each Item Code. STR Stock uses the POS Brand for each SKU. Size Chart lists filter by the chart Brand.
- Dashboard **Needs attention** now includes **POS items not on any website**: unique POS names that have quantity available and are not listed on a connected Shopify store. Names with no quantity are not counted. Opening that row shows POS Stock filtered to **Not listed on any website** and **Hide zero quantity**.
- POS Stock: click a **Name** to open a popup of every color for that name, with each color’s SKU list.
- Dashboard is now an operations overview with live counts for products, size charts, POS stock, STR stock, and connected Shopify stores.
- Dashboard shows product workflow progress, Women and Kids size chart readiness, items that need attention, recently updated products, POS stock by brand, and pending size charts.
- Dashboard **Refresh** reloads the latest counts. Summary cards and attention rows open the matching list.

### Changed
- Products Details **Create on Shopify**, including bulk create, now uses the product POS Brand to pick the matching connected store. The store list is no longer shown. Mixed Brands in a bulk create go to their matching stores.
- Products Details Shopify Collections and **Load collection** load from the store that matches the selected **Brand**. Size Chart **Update at Shopify** product search uses the chart Brand the same way.
- Documentation screenshots for Add Product collections and Women/Kids **Update at Shopify** now show Brand-matched store routing from the production app.
- Documentation screenshots for Products filters and Women/Kids Size Chart lists now show the Brand filter from the production app.
- Dashboard section titles now show their helper text from an info icon next to the title, instead of a line under the title.
- Dashboard **Recently updated products** is now **POS items not on any website**, grouped by Stuff or Category. Stuff is the default. Each group shows its product count and opens POS Stock with **Not listed on any website**, **Hide zero quantity**, and that Stuff or Category.
- Dashboard **POS items not on any website** now places the Stuff/Category dropdown in the panel header. The **View all** link was removed.
- Dashboard keeps the last overview on screen when you return from another page, then refreshes the counts in the background.
- POS Stock and STR Stock **Verify Shopify** now only check whether the SKU is on the Brand’s connected store. A found SKU is marked On Shopify, Draft, or Archived even when the Shopify vendor is Trends WD or another name. Rows that were previously marked **Brand mismatch** were rechecked against that store.
- POS Stock name popup now uses tabs. **All** lists every SKU for that name, then each color has its own tab.
- POS Stock name popup lists show **Barcode** after **SKU**.
- POS Stock name popup lists no longer show a **Size** column.
- POS Stock name popup rows highlight with a light shade on hover.
- Products Details and Size Chart tables: **Item Code** / **Article Code** and **Action** stay opaque while the list scrolls sideways, so other column text no longer shows through those columns.
- Header business name and logo now open the Dashboard from any page. Selecting that header link does not show a focus ring.
- Dashboard layout now follows light and dark mode, including the summary cards and section panels.
- Dashboard summary cards now shrink and stretch with the screen width, so a shorter last row fills the available space instead of leaving an empty gap.
- Dashboard panels for product workflow, size chart readiness, attention, recent products, POS brand stock, and Shopify stores now sit side by side when the screen is wide enough and stretch to fill the row.
- Dashboard panel links such as **Open POS** stay on one line on narrow screens.

## [1.4.0] — 2026-12-24

### Added
- Products Details: **Download Laam file** builds an Octain / Laam Excel or CSV from the official Women and Kids templates. Choose Women or Kids, SHAPOSH or SUBRANG, store, and size chart, then download. Files are not pushed to Laam.
- Laam export fills product and variant columns from Products Details and POS Stock Brand. Shaposh and Sub Rang brand, store, and size-chart IDs stay on the template lists. Default size charts are **Kurta Set** for Women and **Kids_Size_Chart** for Kids.
- Products Details row **Export** opens a popup for that product.
- Products Details **Export** popup lists each product color below a divider. **Shopify · color name** downloads that color as its own Shopify CSV. **Laam · color name** downloads that color as its own Laam Excel or CSV. The color name is shown on the download and in the file name.

### Changed
- Products Details row **Export** popup now shows only the Shopify store and Laam brand that match the product POS Brand. The full product can be downloaded from those two buttons.
- Laam export for one product now opens a review form with every file field, including dropdowns, variant rows, and Images. Correct any mismatch, then download the Excel or CSV.
- Laam review form: missing required fields show a red border. Download stays highlighted and does not start until those fields are complete, including Images, fabric details, and variant barcode.
- Laam review form: **Drop** stays optional. The Octane Drop list for Shaposh is empty, so an empty Drop does not block download.
- Laam review form: **Drop** is hidden. The downloaded file still includes an empty Drop column.
- Laam review form: dropdowns that still show **Not set** also get a red border, including Color Type Detail and Shirt Fabrics Detail when those lists have options. Download stays blocked until those values are selected.
- Laam review form: when Images is empty, the form fills one dummy URL from the matching brand website logo. SHAPOSH uses the Sha Posh logo, and SUBRANG uses the Sub Rang logo. One image URL is enough for this dummy download.
- Laam searchable dropdowns: after typing a search, use the up and down arrow keys and Enter to select an option from the keyboard.
- Products Details downloads now save with the product title as the file name. Color exports save as **title | color**.
- Download Laam file: Women exports now default the **Size chart** to **Kurta Set** for both SHAPOSH and SUBRANG. The dropdown can still be changed before download. Kids stays on **Kids_Size_Chart**.
- Download Laam file: **Handling days** now defaults to **6**, and **Sell ahead** now defaults to **1**. Both values can still be changed before download.

### Fixed
- Products Details **Export** popup: **Shopify · color name** buttons now keep readable text in dark mode.
- Download Laam file: the **Size chart** list now opens above the popup as a searchable menu, so the full template list can be scrolled and selected.
- Laam export now reads fabric detail names such as **Crinkle Chiffon** and fills both the fabric and the matching detail column.
- Laam Excel export no longer leaves the template **Category** value on unused rows. Category stays only on the exported product rows.
- Laam Excel export now clears unused template rows below the exported product rows, including leftover ID formulas. Those extra rows were making Laam treat blank rows as incomplete products.
- Laam Excel export now removes every row after the last product title row. Empty LAAM SKU and Barcode cells left on those unused rows were still being counted, which made Laam return **Fill all required fields**.
- Laam Excel export now also limits dropdown validation ranges to the last exported product row. Ranges that still reached row 1001 made spreadsheet apps restore the unused rows after the file was opened.
- Laam Excel export now clears every unused cell below the last product row across all columns, the same way Delete or Backspace empties those cells. Blank cells such as Drop stay fully empty, and ID formula cells keep their calculated values.
- Laam review form no longer fills one dummy brand-logo URL. **Images** stays highlighted until at least 3 different image URLs are entered, matching the Laam upload rule.
- Laam review form: when Images is empty, the form fills the matching brand website logo URL 3 times as a temporary Images value. SHAPOSH uses the Sha Posh logo, and SUBRANG uses the Sub Rang logo.
- Laam review form: **Images** now fetches every image URL from the matching Shopify store when that product handle exists. The Images box shows the product title and image titles. If the Shopify product is missing, the dummy brand image URLs stay.
- Laam review form: **Images** has a **Check Shopify** button. The button checks the matching store and fills the image URL box when that product is on Shopify. The image thumbnail grid is removed.
- Laam review form: dummy **Images** now use 3 different URLs from the matching brand website. Laam counts the same URL only once, so repeating one logo URL is not enough. If Shopify returns fewer than 3 images, dummy brand URLs fill the remaining slots.
- Laam review form: fields that this product does not need stay hidden, such as **Dupatta Fabrics** on a **2 Piece - Top & Bottom** product. Required fields for that product stay visible, including fabric and color details when those lists have options. Changing **Number of Pieces** shows the matching fields again.
- Laam review form and download: each **Images** URL now ends with a comma so the next URL stays separate.
- Laam export **Price** now uses each SKU’s compare-at price (Retail Price). Sale Price is no longer written into the Laam Price column.
- Kids Laam export now maps product sizes to Laam Kids sizes: **20** to **2-3Y**, **22** to **4-5Y**, **24** to **5-6Y**, **26** to **6-7Y**, **28** to **8-9Y**, **30** to **9-10Y**, **32** to **10-11Y**, **34** to **12-13Y**, **36** to **13-14Y**, **38** to **14-15Y**, and **40** to **16-17Y**.
- Laam export of a Women or Kids product with more than one color now writes each color as its own Laam product. Each color keeps its own **Product Title**, **Color Type**, and size rows, so a full-file download no longer puts every size under the first color. The review form shows **Color Type** and **Color Type Detail** for each color. Per-color downloads stay one color.
- Production build: the Shopify collections Brand mismatch message no longer uses unescaped quotes, so the Vercel build can complete.

## [1.3.0] — 2026-12-22

### Added
- Women Size Chart and Kids Size Chart: **Brand** column on the list and mobile cards.
- Women Size Chart and Kids Size Chart add/edit form: required **Brand** dropdown on the Article Code / Garment Type row. New charts must select a Brand before save.

### Changed
- Women Size Chart and Kids Size Chart **Update at Shopify** uses the chart **Brand** to pick the matching connected store. The store picker is no longer shown on these pages.
- Existing Women and Kids size charts are set to Brand **SHAPOSH** by `database/migrations/2026-12-22-size-charts-brand.sql`.
- Products Details add/edit form: Details tab layout is **Brand** then **Item Code**, **Title** then **Category**, then **Status**, **Stuff**, and **Type** on one row. Brand is shown as a required dropdown for setup.
- Products Details add/edit form: Shopify Collections load from the store that matches the selected **Brand**. The connected store list is no longer shown on this form.
- Products Details add/edit form: Details, Description, and Variants inputs and dropdowns now share the same control height.
- Products Details add/edit form: Brand / Item Code, Title / Category, and Variant Grams / Size Chart rows now share the same label-row height, control height, and dropdown line height so paired fields line up.
- Products Details add/edit form: selecting an **Item Code** (POS Stock Name) fills **Brand** from that POS Stock row and selects the matching Brand dropdown option. Brand can still be changed afterward.
- Products Details add/edit form: **Size Chart** lists charts for the selected **Brand** and auto-selects the chart whose article code matches the **Item Code** in that Brand.
- Products Details add/edit form: **Load collection** uses the store that matches the selected **Brand**. This page lists only products whose collections exist on that store, and the Shopify tab searches that store.
- Products Details edit form: the **Size Chart** required checkbox restores the last saved value for that product. New products still start with the box checked.
- Products Details edit/update: removing the **New Arrival** (`new-arrival`) collection from a saved product now stays removed. Edit no longer re-selects that default or writes it back on Save.
- Products Details edit/update: the **Description** tab restores the last saved garment types, fabric, lengths, style set, and disclaimer. Unchecked garment types stay unchecked on Save and are not filled back in from leftover fabric text.
- Add and edit forms across Products Details, Size Chart, POS Stock, STR Stock, Settings, Profile, and Login now use a consistent input and dropdown height. Size Chart measurement cells stay compact for table entry.

## [1.2.0] — 2026-12-22

### Added
- Connected store picker on every Shopify create, update, and pull action. Click a store name to run the action on that store.
- POS Stock: **Brand** column on the list (shown by default after Name). Brand can be set on add/edit, imported from CSV, exported, searched, filtered, and sorted.

### Changed
- Products Details: **Shopify Collections** and **Load collection** (Shopify tab) ask for a connected store before loading collections or searching Shopify products.
- Women / Kids Size Chart: **Update at Shopify** asks for a connected store, then lists products from that store.
- POS Stock: **Verify Shopify**, **Shopify Sync**, **Push Net Qty**, **Push Barcode**, and **Push Prices** ask for a connected store.
- STR Stock: **Verify Shopify** and **Push Stock** ask for a connected store.
- Settings → Shopify Stores: the **Default** store is a convenience label. Shopify actions use the store chosen in the picker.
- Documentation screenshots now include the connected store picker on Products Details, Size Chart, POS Stock, and STR Stock.
- POS Stock screenshots now show the **Brand** column and Brand field on the add form.
- POS Stock: **Verify Shopify**, **Shopify Sync**, **Push Net Qty**, **Push Barcode**, and **Push Prices** now use each item’s **Brand** to pick the matching connected store. Verify also checks Brand against the Shopify vendor and can mark **Brand mismatch**.
- Settings → Shopify Stores: the connected stores list shows **POS Brand** values that route to each store.
- POS Stock Shopify actions no longer ask for a store picker. Unmatched Brand rows are skipped.
- POS Stock **Verify Shopify** checks every SKU against the connected store that matches its Brand.
- POS Stock **Push Net Qty**, **Push Barcode**, and **Push Prices** first list matching Brands. Click a Brand to push only that Brand.
- STR Stock **Verify Shopify** checks every SKU on the connected store that matches the POS Brand for that SKU.
- STR Stock **Push Stock** first lists matching Brands. Click a Brand to add Received Quantity only for that Brand.

### Fixed
- Settings → Shopify Stores loads the connected stores list without waiting for a full POS catalog scan. POS Brand matches fill in after the list is shown.

## [1.1.0] — 2026-12-22

### Added
- **Settings → Shopify Stores** (`/settings/shopify-stores`) to connect one or more Shopify stores by pasting a `myshopify.com` domain.
- Connect checks that the same Shopify app already configured on the server (`SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET`) is installed on that store, then saves the shop name and domain.
- Connected stores list with **Set default**, **Re-check**, and **Disconnect**. The default store is marked in store pickers.
- Users & Access permission key **Shopify Stores** (`settings-shopify-stores`).

### Changed
- Shopify API calls no longer require a store domain in `.env`. App credentials stay in env; store domains are connected from Settings. `SHOPIFY_STORE_DOMAIN` remains an optional fallback if no store is connected yet.
- Shopify Stores: **Connect** sits on the page title row and opens a form modal to paste the domain and **Save**.
- Products Details **Create on Shopify** (single and bulk) opens a popup of connected stores. Click a store name to create the product on that store.

## [1.0.6] — 2026-10-31

### Added
- **STR Stock** page (`/str-stock`) in the sidebar after POS Stock, with table columns SKU, Barcode, Received Quantity, Shopify, and Action.
- Users & Access permission key **STR Stock** (`str-stock`) so non-admin roles can be granted view/edit/delete.
- STR Stock toolbar: **Add**, search, **Filter** (Shopify status), and **Actions** menu with **Verify Shopify** and **Import CSV** (upsert by SKU from a stock file).

### Fixed
- App shell no longer crashes with **Maximum call stack size exceeded** after load: Size Variants and Measurement Fields providers were re-broadcasting their own cache events in a synchronous loop.

### Changed
- STR Stock **Import CSV** auto-detects the header row (looks for **SKU** plus Barcode / Product Name / Received Quantity), so STOCK TRANSFER exports can upload without deleting title and metadata rows above the table.
- STR Stock list table matches POS Stock: sticky SKU + Action columns, gradient header, scroll shell, and the same pagination controls.
- STR Stock Actions: **Push Stock** adds each verified SKU’s Received Quantity onto current Shopify Available (Active / Draft / Archived) — plus-only, does not overwrite existing stock down.
- STR Stock Actions: **Delete filtered** clears all rows matching the current search/filters (or the full list when nothing is narrowed), same pattern as POS Stock.
- STR Stock table: wider sticky **SKU** column and a narrower **Barcode** column so SKUs are readable.
- STR Stock table: **Shopify Qty** column (after Received Quantity) stores Shopify Available stock synced on **Verify Shopify**; **Push Stock** refreshes it after adding.
- STR Stock import / success banners use higher-contrast colors so progress and result text stay readable.
- STR Stock **Push Stock** stays disabled until **Verify Shopify** has been run (tooltip explains why).
- STR Stock success messages (verify / import / push / delete) show as a bottom-left toast with close and auto-dismiss.
- Shopify status badges (On Shopify / Draft / etc.) use stronger contrast so labels stay readable on light and dark backgrounds.
- Shopify status badge styles moved into a scanned UI component so dark-mode text/background classes are not purged by Tailwind.
- STR Stock **SKU** links to the matching Shopify Admin variant after **Verify Shopify** (external icon).

## [1.0.5] — 2026-10-30

### Changed
- POS Stock import matches rows by **SKU**: existing SKUs update all stock fields from the file; new SKUs create rows. Duplicate SKUs in the same file use the last row. Import summary shows created / updated counts.
- POS Stock toolbar: Columns, Shopify verify/push, Export, Import, and Delete move into an **Actions** menu between Search and Filter.
- POS Stock **Verify Shopify** checks SKUs across Active, Draft, and Archived Shopify products and writes status into the **SHOPIFY** column (On Shopify / Draft / Archived / Not on Shopify / No SKU).
- POS Stock import progress banner contrast fixed so “Importing X / Y items…” stays readable in light and dark mode.
- POS Stock **Push Net Qty** overwrites Shopify Available with Net Qty for every matching SKU on Active, Draft, and Archived products (no longer skips draft/archived or unverified committed).
- POS Stock Actions: **Push Barcode & Prices** split into **Push Barcode** and **Push Prices** (Compare at + Sale price) as separate Shopify updates.
- POS Stock import/load performance: CSV import writes in large server batches (insert 500 / update 500 via RPC with fallback); SKU matching uses a light id+sku index or the already-loaded list; list fetch page size increased for faster load of large catalogs.
- POS Stock import mapping: Quantity prefers **Quantity on Hand** (and related on-hand headers) for auto-select.
- POS Stock list load fixed for catalogs over ~18k rows: fetch pages at Supabase’s 1000-row limit so all database rows appear in the UI.
- POS Stock list loads progressively (first 1,000 rows show immediately; remaining pages hydrate in the background) so large catalogs are usable without a long blank loading state.
- POS Stock list uses **Courier-style server pagination** (50 rows per page): search, filters, and sort run on the server so 45k–100k+ catalogs open instantly without loading the full table into the browser. Export / bulk actions fetch matching rows or ids in server batches.
- Products Details → Variants: Item Code (POS Stock Name) selects matching **sizes** on the Size picker; each color/size row fills **SKU**, **Barcode** (new column), Sale, Retail, and Quantity from that POS Stock row. Values refresh from POS when the name is connected or POS data changes. Shopify create/export include variant barcode.
- Products Details no longer downloads the full POS catalog for variant pricing (avoids hundreds of Supabase page calls); it uses the by-name API only.
- Products Details → Description: when Category is **Kids**, shirt/bottom length fields are hidden and are not auto-filled from the size chart (Women still syncs Small-size lengths).

## [1.0.4] — 2026-10-21

### Added
- Products Details: Size Chart label includes a checkbox (checked by default). While checked, Size Chart stays required; uncheck to make it optional and save without a linked chart.
- Products Details: toolbar **Shopify** button (left of Export) appears only after multi-select and creates the **selected** eligible products on Shopify (Draft + channels; skips already **Updated**); each success sets product and linked size chart status to **Updated**.
- Products Details: **Item Code** header list icon turns on multi-select (search/filter the list, check rows / select all); toolbar **Status** appears only after selection and updates status for all selected products at once.
- Products Details: toolbar **Export** exports only selected products when a selection exists; with no selection it exports the full current list (search/filter applied).

### Changed
- Products Details: Size Chart help text moved into an info icon tooltip next to the field label (no longer shown under the dropdown).
- Products Details: Shopify Collections, Details, and Item Code help text moved into info icon tooltips (Collections / Title / Item Code labels).
- Products Details: Description tab help notes (garment types, Cutline, Includes) moved into info icon tooltips.
- Products Details: Variants tab help notes (options overview, Color, Size, variant table) moved into info icon tooltips.
- Size Chart form: Article Code and Garment Type help notes moved into info icon tooltips; Garment selection tip and Update on Shopify pick help use the same pattern.
- Settings → Variants / Measurements: page and field help notes moved into info icon tooltips.
- Profile and Users & Access: password, business profile, logo, and email help notes moved into info icon tooltips; Profile business messages set to professional English.
- Shared `FieldInfoIcon` component used app-wide for consistent field help tooltips.
- Products Details: Size Chart is no longer always required on the server — empty is allowed when the form checkbox is unchecked.

## [1.0.3] — 2026-10-20

### Added
- Products Details: **View chart** in the product details popup opens the linked size chart preview on top (same as the product form).

## [1.0.2] — 2026-10-17

### Added
- Size Chart form: **Defaults** button on the WAIST measurement row fills S `28-30`, M `30-32`, L `32-34`, XL `34-36` for the selected sizes on that garment tab (Women charts only).
- Size Chart preview: the same WAIST **Defaults** button is available on Women charts (saves S/M/L/XL defaults for the active garment when the user can edit); hidden on Kids charts.
- Size Chart preview: **Update at Shopify** button in the header opens the product picker to push the chart PNG to selected Shopify products.
- Products Details: Item Code is a searchable dropdown of unique POS Stock **Name** values (select directly without opening POS Stock).
- Products Details: Item Code typeahead searches POS Stock names as you type (debounced, min 2 characters) instead of loading the full name list up front.
- Products Details: **View chart** link beside Size Chart opens the linked size chart preview on top of the product form (product form stays open).
- Products Details: Women size chart preview from **View chart** includes the WAIST **Defaults** button (saves S/M/L/XL defaults on the chart).
- Products Details: selecting an Item Code auto-links a Size Chart in the same category by matching article code — full name, then prefix before the first dash, then digits only (e.g. `K2P16551-IG-KD` → `16551`); manual selection remains available.
- Products Details: auto title uses a short code from Item Code — segment before the first dash; digits-only kept as-is, otherwise only the number after the last letter (e.g. `K2P16551-IG-KD` → `16551`).
- Products Details: auto title skips the first word of Type (e.g. `Kids Wear` → `Wear`); single-word types stay as-is.
- Products Details: **Load collection** also searches Shopify products (type 2+ characters) and copies that product’s collection handles into the form — not only products already on this page.
- Products Details: **Load collection** menu uses **This page** / **Shopify** tabs to choose where to pick a product for copying collections.
- Products Details: new product forms (and Duplicate / Load collection on create) pre-select the **New Arrival** (`new-arrival`) collection so it does not need to be chosen every time.
- Products Details: **Create on Shopify** keeps Status **Draft** and auto-enables all sales channels / catalogs (Publishing), so channels do not need to be turned on manually in Shopify Admin.

### Fixed
- Products Details: size chart auto-match uses the number after the last letter (`K2P16551` → `16551`), not all digits stripped (`216551`), so charts like article `16551` link correctly.
- Products Details: size chart auto-prefill no longer overwrites a saved or edited Description on Edit / rematch; Description is only filled on first auto-link (new product) or when Size Chart is changed manually.

### Changed
- Products Details: opening **Edit** re-fetches Retail Price and Discount % from POS Stock for the item code (Sale Price recalculates). If the item is not found in POS Stock, the previously saved prices stay unchanged.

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
