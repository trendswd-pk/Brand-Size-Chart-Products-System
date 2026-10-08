# Products Details

**Version:** 1.0.1 · **Route:** `/products-details`

## Who can access

Users with **Products Details** view permission. Add/edit/delete require edit or delete rights (Viewer is read-only).

## Screenshots

![Products Details list](./images/03-products-details.png)

![Products filters](./images/04-products-filters.png)

## What this page does

Manages the product catalog: item codes, titles, pricing, description fields, variants, status workflow, and Shopify-oriented export/create actions.

## Layout at a glance

- Search and filter controls
- **Add** product (when permitted)
- Table or mobile cards of products
- Row actions for view/edit/status/export

## Steps

1. Search by item code, title, stuff, category, type, or status.
2. Open **Filter** to narrow by status, category, stuff, type, or discount.
3. Select **Add** to create a product (Details and Variants tabs).
4. Use row actions to open a product, change status (**Pending → Processing → Updated**), or export.

## Status workflow

| Status | Meaning |
|--------|---------|
| Pending | Not finished |
| Processing | In progress |
| Updated | Ready |

## Errors & edge cases

- Empty search results show a clear empty state.
- Viewers can browse but cannot use Add or destructive actions.

## Related

- [Dashboard](./02-dashboard.md)
- [POS Stock](./06-pos-stock.md)
