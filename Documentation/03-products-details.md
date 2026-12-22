# Products Details

**Version:** 1.0.1 · **Route:** `/products-details`

## Who can access

Users with **Products Details** view permission. Add/edit/delete require edit or delete rights (Viewer is read-only).

## Screenshots

![Products Details list](./images/03-products-details.png)

![Products filters](./images/04-products-filters.png)

![Add Product connected store list](./images/19-products-add-store.png)

## What this page does

Manages the product catalog: item codes, titles, pricing, description fields, variants, linked Women/Kids size charts, status workflow, and Shopify-oriented export/create actions.

## Layout at a glance

- Search and filter controls
- **Add** product (when permitted)
- Table or mobile cards of products
- Row actions for view/edit/status/export

## Steps

1. Search by item code, title, stuff, category, type, or status.
2. Open **Filter** to narrow by status, category, stuff, type, or discount.
3. Select **Add** to create a product (Details, Description, and Variants tabs). On Details, search **Item Code** by POS Stock Name — the matching **Brand** is selected from that POS Stock row (Brand remains editable). Variants then select matching sizes and fill each color/size row’s SKU, Barcode, prices, and quantity from POS Stock (updates when POS Stock changes). Title sits with Category; Status, Stuff, and Type share the next row.
4. On Details, choose **Category** (Women or Kids). **Size Chart** lists charts for the selected **Brand** and auto-selects the chart whose article code matches the **Item Code** in that Brand (full name, then prefix before the first dash, then digits). Manual selection remains available. Then pick **Shopify Collections**. Collections load from the store that matches the selected **Brand** (handles like `formal`, `new-arrival`, `frock`). **Load collection** uses that same Brand store: **This page** lists products whose collections exist on the store, and **Shopify** searches products on that store.
5. Use row actions to open a product (details popup includes **View chart** for a linked size chart), **Duplicate** (copies Description + Collections only into a new form), change status (**Pending → Processing → Updated**), export, or **Create on Shopify** (opens the connected store list; click a store to create as **Draft** on that store, enable all sales channels / catalogs, and join the selected collections; when a size chart is linked, its image is pushed to metafield `custom.products_size_chart`). Use the **Item Code** list icon to multi-select products; toolbar **Status** and **Shopify** appear after selection — Status updates them together, Shopify asks for a connected store and creates the selected eligible products there (skips already **Updated**). Size Chart is required by default on a new product; uncheck the box beside the label to save without one. On edit, the checkbox restores the last saved value. New products pre-select the **New Arrival** (`new-arrival`) collection; on edit, Shopify Collections restore the last saved handles, including when New Arrival was removed. On edit, the **Description** tab restores the last saved garment types and field values, including garment types that were unchecked.

## Status workflow

| Status | Meaning |
|--------|---------|
| Pending | Not finished |
| Processing | In progress |
| Updated | Ready |

## Errors & edge cases

- Empty search results show a clear empty state.
- Viewers can browse but cannot use Add or destructive actions.
- Run `database/migrations/2026-12-22-product-details-size-chart-required.sql` once so edit restores the last saved **Size Chart** required checkbox. Existing products without a linked chart are set to unchecked.

## Related

- [Dashboard](./02-dashboard.md)
- [Women Size Chart](./04-women-size-chart.md)
- [Kids Size Chart](./05-kids-size-chart.md)
- [POS Stock](./06-pos-stock.md)
