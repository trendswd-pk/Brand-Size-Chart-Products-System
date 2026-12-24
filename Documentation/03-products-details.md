# Products Details

**Version:** 1.5.0 · **Route:** `/products-details`

## Who can access

Users with **Products Details** view permission. Add/edit/delete require edit or delete rights (Viewer is read-only).

## Screenshots

![Products Details list](./images/03-products-details.png)

![Products filters](./images/04-products-filters.png)

![Add Product form](./images/19-products-add-store.png)

## What this page does

Manages the product catalog: item codes, titles, pricing, description fields, variants, linked Women/Kids size charts, status workflow, and Shopify-oriented export/create actions.

## Layout at a glance

- Search and filter controls
- **Add** product (when permitted)
- Table or mobile cards of products. On the desktop table, **Item Code** and **Action** stay fixed while the other columns scroll sideways.
- Row actions for view/edit/status/export

## Steps

1. Search by item code, title, Brand, stuff, category, type, or status.
2. Open **Filter** to narrow by status, Brand, category, stuff, type, or discount. Brand comes from POS Stock for that Item Code.
3. Select **Add** to create a product (Details, Description, and Variants tabs). On Details, search **Item Code** by POS Stock Name — the matching **Brand** is selected from that POS Stock row (Brand remains editable). Variants then select matching sizes and fill each color/size row’s SKU, Barcode, prices, and quantity from POS Stock (updates when POS Stock changes). Title sits with Category; Status, Stuff, and Type share the next row.
4. On Details, choose **Category** (Women or Kids). **Size Chart** lists charts for the selected **Brand** and auto-selects the chart whose article code matches the **Item Code** in that Brand (full name, then prefix before the first dash, then digits). Manual selection remains available. Then pick **Shopify Collections**. Collections load from the store that matches the selected **Brand** (handles like `formal`, `new-arrival`, `frock`). **Load collection** uses that same Brand store: **This page** lists products whose collections exist on the store, and **Shopify** searches products on that store.
5. Use row actions to open a product (details popup includes **View chart** for a linked size chart), **Duplicate** (copies Description + Collections only into a new form), change status (**Pending → Processing → Updated**), **Export**, or **Create on Shopify**. The product POS Brand for that **Item Code** selects the matching connected store. The product is created as **Draft** on that store, all sales channels / catalogs are enabled, and the selected collections are joined. When a size chart is linked, its image is pushed to metafield `custom.products_size_chart`. Use the **Item Code** list icon to multi-select products; toolbar **Status** and **Shopify** appear after selection. Status updates them together. Shopify creates each selected eligible product on the store that matches that product’s POS Brand, including mixed Brands in one selection, and skips already **Updated** products. Size Chart is required by default on a new product; uncheck the box beside the label to save without one. On edit, the checkbox restores the last saved value. New products pre-select the **New Arrival** (`new-arrival`) collection; on edit, Shopify Collections restore the last saved handles, including when New Arrival was removed. On edit, the **Description** tab restores the last saved garment types and field values, including garment types that were unchecked.
6. Row **Export** opens a popup for that product. The popup shows only the **Shopify** store and **Laam** brand that match the POS Brand. **Shopify** downloads that store CSV. **Laam** opens a review form with every Laam file field, including dropdowns, sizes, SKU, barcode, price, and Images. When the product has more than one color, the full Laam download writes each color as its own Laam product, with that color in the product title and that color’s **Color Type**. The review form shows **Color Type** and **Color Type Detail** for each color. Correct any mismatch, then download. Required fields that are still empty, including dropdowns that still show **Not set**, show a red border. **Download** stays highlighted and does not start until those fields are complete. Searchable dropdowns can be filtered by typing, then selected with the up and down arrow keys and Enter. The saved file name is the product title. Below the divider, **Export by color** lists each color name. **Shopify · {color}** downloads that color as a separate Shopify CSV. **Laam · {color}** opens the same review form for that color. Color files use the color name in the product title, and the download file name is the product title with the color at the end.
7. Use **Download Laam file** to save an Octain / Laam Excel or CSV. Choose **Women** or **Kids**, then **SHAPOSH** or **SUBRANG**. Open **Size chart** to search and pick a chart from the template list. The download includes matching products from the current selection, or from the current list when nothing is selected. When the download contains one product, the same review form opens so every Laam field can be checked before download, and the saved file name is that product title. Missing required fields stay highlighted until they are filled. **Images** needs at least 3 different image URLs. Each URL ends with a comma so the next URL stays separate. The same URL repeated does not count as extra images. **Check Shopify** sits beside the **Images** title. The button checks the matching Shopify store and fills the image URL box when that product handle is on the store. When that Shopify product is missing, the form fills 3 different image URLs from the matching brand website as a temporary value. If Shopify returns fewer than 3 images, dummy brand URLs fill the remaining slots. **Drop** is hidden on the review form. The file still includes an empty Drop column. Fields that the selected **Number of Pieces** does not need also stay hidden, such as **Dupatta Fabrics** on a **2 Piece - Top & Bottom** product. Required fields for that product stay visible. A fabric or color detail dropdown appears only when that selected value has a detail list. Changing **Number of Pieces** shows the matching fields again. Brand comes from POS Stock by Item Code. Size charts stay on the template list. Women defaults to **Kurta Set**, and Kids defaults to **Kids_Size_Chart**. **Handling days** defaults to **6**, and **Sell ahead** defaults to **1**. The size chart can still be changed from the dropdown before download. Description fabric text fills the matching Laam fabric and detail columns, including detail names such as **Crinkle Chiffon**. The Excel file ends at the last exported product row. Unused template rows below that row are cleared across every column and then removed, and dropdown ranges stop at that last row, so Laam does not count empty rows as incomplete products. Blank cells such as Drop stay fully empty, and ID columns keep their calculated values. Each variant **Price** is that SKU’s compare-at price (Retail Price). Kids sizes map to Laam Kids sizes: **20** = **2-3Y**, **22** = **4-5Y**, **24** = **5-6Y**, **26** = **6-7Y**, **28** = **8-9Y**, **30** = **9-10Y**, **32** = **10-11Y**, **34** = **12-13Y**, **36** = **13-14Y**, **38** = **14-15Y**, **40** = **16-17Y**. A product with more than one color is written as one Laam product per color, so each color keeps its own title, Color Type, and sizes. The file downloads only and is not uploaded to Laam.

## Status workflow

| Status | Meaning |
|--------|---------|
| Pending | Not finished |
| Processing | In progress |
| Updated | Ready |

## Errors & edge cases

- Empty search results show a clear empty state.
- Viewers can browse but cannot use Add or destructive actions. Viewers with Products Details access can download Laam files.
- Laam export skips products whose category or POS Brand does not match the selected Women/Kids and SHAPOSH/SUBRANG pair.
- Run `database/migrations/2026-12-22-product-details-size-chart-required.sql` once so edit restores the last saved **Size Chart** required checkbox. Existing products without a linked chart are set to unchecked.

## Related

- [Dashboard](./02-dashboard.md)
- [Women Size Chart](./04-women-size-chart.md)
- [Kids Size Chart](./05-kids-size-chart.md)
- [POS Stock](./06-pos-stock.md)
