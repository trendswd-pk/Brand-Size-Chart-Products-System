# STR Stock

**Version:** 1.0.6 · **Route:** `/str-stock`

## Who can access

Users with **STR Stock** view permission (Admins always). Edit permission is required for Add, Import, and Verify Shopify. Delete permission is required for row delete.

## Screenshots

![STR Stock list](./images/23-str-stock.png)

![STR Stock list with Shopify actions](./images/24-str-stock-shopify-store.png)

## What this page does

STR Stock tracks store-received inventory by SKU. The toolbar matches POS Stock:

| Control | Notes |
|--------|--------|
| **Add** | Create a row (SKU required, barcode, received quantity) |
| **Search** | Filter by SKU or barcode |
| **Filter** | Shopify status (On Shopify, Not on Shopify, Brand mismatch, No SKU, Not checked) and Brand. Brand comes from POS Stock for that SKU. **Delete filtered** uses the same Brand filter. |
| **Actions** | **Verify Shopify** checks every SKU on the connected store that matches the POS Brand for that SKU. **Push Stock** lists matching Brands first; click a Brand to add Received Quantity onto that store’s Shopify Available. Push is enabled only after Verify. Also **Import CSV** and **Delete filtered** (clears matching search/filters or the full list). |

### Table columns

| Column | Notes |
|--------|--------|
| SKU | Stock keeping unit — after Verify, opens the matching Shopify Admin variant when available |
| Brand | POS Stock Brand for the same SKU. Used to pick the matching connected Shopify store |
| Barcode | Barcode for the SKU |
| Received Quantity | Quantity received |
| Shopify Qty | Shopify Available quantity, filled when you run **Verify Shopify** |
| Shopify | Status from Verify Shopify: On Shopify, Draft, Archived, or Not on Shopify, based on whether the SKU is on the Brand’s store |
| Action | Edit, Verify, Push Stock, Delete |

### CSV import

Import a CSV with a **SKU** column. Optional columns: **Barcode**, **Received Quantity** (also accepts STR Quantity / Quantity / Qty / Quantity on Hand). Existing SKUs update; new SKUs insert.

Title and metadata rows above the table (for example STOCK TRANSFER Request invoice details) are skipped automatically — the importer finds the header row that contains **SKU**.

## Related

- [POS Stock](./06-pos-stock.md)
- [Users and Access](./09-settings-users-access.md)
