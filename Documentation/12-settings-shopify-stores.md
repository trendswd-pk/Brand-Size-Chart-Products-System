# Settings — Shopify Stores

**Version:** 1.1.0 · **Route:** `/settings/shopify-stores`

## Who can access

Users with **Shopify Stores** view permission. Connect, set default, and re-check require edit rights. Disconnect requires delete rights.

## Screenshot

![Settings Shopify Stores](./images/11-settings-shopify-stores.png)

## What this page does

Connects one or more Shopify stores by pasting the store domain. The Shopify app credentials stay on the server. On **Connect**, the app checks that the same installed app can issue a token for that store, then saves the store.

Products Details **Create on Shopify** uses the product POS Brand to pick the matching connected store. Women and Kids Size Chart **Update at Shopify** use the chart Brand to pick the matching connected store. POS Stock and STR Stock **Verify Shopify** use Brand to pick the matching connected store. STR Brand is the POS Stock Brand for the same SKU. Push actions ask which Brand to send, then write only that Brand to the matching store. The list shows **POS Brand** values that currently route to that store.

## Steps

1. Install this app on each Shopify store you want to use.
2. Open **Settings → Shopify Stores**.
3. Select **Connect** on the title row to open the form.
4. Paste a domain such as `your-store.myshopify.com` (a store handle or Admin store URL also works) and select **Save**. The list shows the shop name after a successful check.
5. Connect additional stores the same way. Keep shop names distinct so each POS Brand can match one store.
6. Use **Set default** to mark the preferred store on this list. Shopify create, update, verify, and push actions still follow Brand match.
7. Use **Re-check** to confirm the app is still installed, or **Disconnect** to remove a store.

## Notes

- Run `database/migrations/2026-12-22-shopify-stores.sql` once on the Supabase project before using this page in production.
- Run `database/migrations/2026-12-22-pos-stock-distinct-brands.sql` once so **POS Brand** matches load quickly on large catalogs.
- Run `database/migrations/2026-12-22-size-charts-brand.sql` once so Women and Kids size charts store a required **Brand**. Existing rows are set to **SHAPOSH**.
- Store domains are no longer required in `.env.local`. Keep `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET` on the server.

## Related

- [Settings — Users and Access](./09-settings-users-access.md)
- [POS Stock](./06-pos-stock.md)
- [STR Stock](./07-str-stock.md)
