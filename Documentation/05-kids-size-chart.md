# Kids Size Chart

**Version:** 1.5.0 · **Route:** `/kids-size-chart`

## Who can access

Users with **Kids Size Chart** view permission. Editing requires edit rights.

## Screenshot

![Kids Size Chart list](./images/06-kids-size-chart.png)

![Update at Shopify](./images/21-kids-size-chart-shopify-store.png)

## What this page does

Same workflow as Women Size Chart, scoped to kids sizes and articles. Kids size labels are configured under Settings → Variants (for example numeric sizes).

## Layout at a glance

- Search, Brand filter, status filter, Add
- Kids charts with Brand, garment types, and status badges. On the desktop table, **Article Code** and **Action** stay fixed while the other columns scroll sideways.

## Steps

1. Filter by Brand or status, or search for an article.
2. Add or edit a kids chart. Choose **Brand** first (required), then the correct sizes and measurements.
3. Mark **Updated** when measurements are complete.
4. Export PNG as needed.
5. Use **Update at Shopify**. The chart Brand selects the matching connected store, then push the chart image to selected Shopify products on that store (`custom.products_size_chart`).
6. Run `database/migrations/2026-12-22-size-charts-brand.sql` once on Supabase so existing charts receive Brand **SHAPOSH**.

## Related

- [Women Size Chart](./04-women-size-chart.md)
- [Settings → Variants](./07-settings-variants.md)
