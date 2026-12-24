# Women Size Chart

**Version:** 1.5.0 · **Route:** `/women-size-chart`

## Who can access

Users with **Women Size Chart** view permission. Editing requires edit rights.

## Screenshot

![Women Size Chart list](./images/05-women-size-chart.png)

![Update at Shopify](./images/20-women-size-chart-shopify-store.png)

## What this page does

Lists women garment size charts by article code and Brand. You can search, filter by Brand and status, add or edit charts, review measurements, export PNG charts, and push a chart image to selected Shopify products on the store that matches the chart Brand.

## Layout at a glance

- Search by article code or Brand
- Brand filter
- Status filter (**Pending** / **Updated**)
- **Add** size chart
- Table or cards with Brand, garment types, and actions. On the desktop table, **Article Code** and **Action** stay fixed while the other columns scroll sideways.

## Steps

1. Search or filter the list by Brand or status.
2. Select **Add** to create a chart. Choose **Brand** first (required), then article code, garments, sizes, and measurements.
3. Open a row to review details or edit. Brand can be changed on edit.
4. Export PNG when the chart is ready for sharing.
5. Use **Update at Shopify**. The chart Brand selects the matching connected store, then pick Shopify products on that store and save the chart PNG to metafield `custom.products_size_chart`.
6. Run `database/migrations/2026-12-22-size-charts-brand.sql` once on Supabase so existing charts receive Brand **SHAPOSH**.

## Status workflow

**Pending → Updated**

## Related

- [Kids Size Chart](./05-kids-size-chart.md)
- [Settings → Variants](./07-settings-variants.md)
- [Settings → Measurements](./08-settings-measurements.md)
