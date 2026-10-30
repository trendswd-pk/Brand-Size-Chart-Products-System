# POS Stock

**Version:** 1.0.0 · **Route:** `/pos-stock`

## Who can access

Users with **POS Stock** view permission. Add/import/delete require edit or delete rights.

## Screenshots

![POS Stock list](./images/07-pos-stock.png)

![Add POS stock](./images/08-pos-stock-add.png)

## What this page does

Tracks POS inventory rows (SKU, barcode, size, color, quantities, prices). Supports import/export and Shopify verify/push actions in production (mocked in Demo Mode).

## Layout at a glance

- Search, **Actions** menu (columns, Shopify verify/push, import/export, delete), filters
- Add button
- Stock table with Shopify status columns

## Steps

1. Browse or search stock by SKU or product fields.
2. Select **Add** to create a row.
3. Import from spreadsheet when bulk loading — matching **SKU** rows update existing stock; new SKUs are created.
4. Export CSV for offline review.
5. Use Shopify actions when connected (Demo Mode updates local status only).

## Related

- [Products Details](./03-products-details.md)
