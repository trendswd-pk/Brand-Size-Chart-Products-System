# POS Stock

**Version:** 1.0.0 · **Route:** `/pos-stock`

## Who can access

Users with **POS Stock** view permission. Add/import/delete require edit or delete rights.

## Screenshots

![POS Stock list](./images/07-pos-stock.png)

![Add POS stock](./images/08-pos-stock-add.png)

![POS Stock Actions with Verify Shopify](./images/22-pos-stock-shopify-store.png)

## What this page does

Tracks POS inventory rows (brand, SKU, barcode, size, color, quantities, prices). Supports import/export and Shopify verify/push actions in production (mocked in Demo Mode).

## Layout at a glance

- Search, **Actions** menu (columns, Shopify verify/push, import/export, delete), filters. **Filter** includes Shopify status, Brand, Stuff, Category, and quantity checkboxes. Dashboard links can open this list with **Not listed on any website** and **Hide zero quantity** already applied. **Not listed on any website** keeps unique names that have quantity available and no SKU on a connected store. Dashboard Stuff or Category rows also apply that exact Stuff or Category.
- Add button
- Stock table with Shopify status columns
- Click a **Name** to open tabs for that name. **All** lists every SKU, then each color has its own SKU list. Each row shows the barcode after the SKU

## Steps

1. Browse or search stock by SKU, brand, or other product fields. The default table shows **Name**, **Brand**, **SKU**, quantities, and Shopify columns. The table loads **one page at a time** from the server (same pattern as large courier shipment lists), so large catalogs stay fast. Select a **Name** to open that name’s popup. The **All** tab lists every SKU, with color, barcode, and quantity. Each following tab shows one color’s SKUs and barcodes.
2. Select **Add** to create a row. Brand is optional on the add/edit form.
3. Import from spreadsheet when bulk loading — matching **SKU** rows update existing stock, including Brand; new SKUs are created. Large files are written in server batches for speed.
4. Export CSV for offline review. The export includes a **Brand** column.
5. Use **Actions → Verify Shopify**. Every SKU is checked on the connected store that matches its **Brand**. If the SKU is on that store, the row is marked On Shopify, Draft, or Archived. The Shopify vendor name is not compared. Rows whose Brand does not uniquely match a connected store are skipped. Row **Shopify Sync** uses the same Brand routing.
6. Use **Actions → Push Net Qty**. The app first lists Brands that match a connected store. Click a Brand to set Shopify Available = Net Qty only for that Brand’s SKUs (Active, Draft, or Archived). Committed stays on Shopify; Available is replaced.
7. Use **Actions → Push Barcode** and **Actions → Push Prices** the same way: pick a Brand, then only that Brand’s barcodes or Compare at Price (base) and Price (sale) are updated on the matching store.

## Database

Run `database/migrations/2026-12-22-pos-stock-brand.sql` once on the Supabase project so POS Stock can store and list **Brand**. Existing rows keep an empty Brand until you edit or import them.

## Related

- [Products Details](./03-products-details.md)
