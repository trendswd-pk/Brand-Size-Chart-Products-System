# Dashboard

**Version:** 1.5.0 · **Route:** `/`

## Who can access

Users with **Dashboard** view permission. Each section appears only when the signed-in user can also view that page.

## Screenshots

![Dashboard](./images/02-dashboard.png)

![Navigation drawer](./images/14-sidebar-open.png)

## What this page does

Shows a live operations overview for products, size charts, POS stock, STR stock, and connected Shopify stores. Counts and lists come from the current catalog. Cards and rows open the matching list. Each section title has an info icon for the short helper text that used to sit under the title.

## Layout at a glance

- Greeting with the current date and a **Refresh** button
- Summary cards for Products, Size charts, POS stock, STR stock, and Shopify stores. The cards shrink on smaller screens and stretch to fill the row.
- **Product workflow** with Pending, Processing, and Updated progress, beside **Size chart readiness** when the screen is wide enough
- **Needs attention** for open products, pending charts, unchecked POS stock, POS SKUs not on Shopify, and unique POS names that have quantity available but are not listed on any website, beside **POS items not on any website** grouped by Stuff or Category
- POS stock by brand beside connected Shopify stores
- Pending size charts
- These panels stack and stretch to the full row on smaller screens
- Quick links to the pages the user can open

## Steps

1. Open the menu to reach other pages. Select the header business name or logo to return to the Dashboard from any page.
2. Review the summary cards and the **Needs attention** list.
3. Select a card, progress row, or attention item to open the matching filtered list. **POS items not on any website** opens POS Stock with **Not listed on any website** and **Hide zero quantity**. The matching panel groups those unique names by **Stuff** or **Category**. The dropdown sits in the panel header. **Stuff** is the default. Each row shows how many products are in that group. Select a group to open the same POS Stock filter with that Stuff or Category applied.
4. Use **Refresh** to reload the latest counts. Returning to the Dashboard from another page keeps the last overview on screen and refreshes the counts in the background.

## Related

- [Products Details](./03-products-details.md)
- [Women Size Chart](./04-women-size-chart.md)
- [Kids Size Chart](./05-kids-size-chart.md)
- [POS Stock](./06-pos-stock.md)
- [STR Stock](./07-str-stock.md)
