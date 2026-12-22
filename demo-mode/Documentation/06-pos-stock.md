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

- Search, **Actions** menu (columns, Shopify verify/push, import/export, delete), filters
- Add button
- Stock table with Shopify status columns

## Steps

1. Browse or search stock by SKU, brand, or other product fields. The default table shows **Name**, **Brand**, **SKU**, quantities, and Shopify columns.
2. Select **Add** to create a row. Brand is optional on the add/edit form.
3. Import from spreadsheet when bulk loading — matching **SKU** rows update existing stock, including Brand; new SKUs are created.
4. Export CSV for offline review. The export includes a **Brand** column.
5. Use **Actions → Verify Shopify**. Each row is checked on the connected store that matches its **Brand**. The check also compares Brand with the Shopify vendor. Status appears in the **SHOPIFY** column, including **Brand mismatch** when the SKU is found but the vendor does not match. Rows whose Brand does not uniquely match a connected store are skipped. Row **Shopify Sync** uses the same Brand routing.
6. Use **Actions → Push Net Qty** to set Shopify Available = Net Qty for each matching SKU on the store that matches Brand (Active, Draft, or Archived). Committed stays on Shopify; Available is replaced.
7. Use **Actions → Push Barcode** and **Actions → Push Prices** to update barcodes or Compare at Price (base) and Price (sale) on the store that matches Brand.

## Database

Demo Mode stores Brand in the local demo catalog. Production uses `database/migrations/2026-12-22-pos-stock-brand.sql` on the Supabase project.

## Related

- [Products Details](./03-products-details.md)
