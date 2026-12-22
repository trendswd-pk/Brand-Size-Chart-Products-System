/**
 * Playwright screenshot capture for Trends WD Size Chart System Demo Mode.
 * Writes PNGs to ../Documentation/images/ and SCREENSHOT-INDEX.md
 *
 * Usage (from demo-mode/):
 *   DOCS_URL=http://localhost:3000 DOCS_EMAIL=admin@admin.com DOCS_PASSWORD=admin123 node capture-docs.js
 */
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE_URL = process.env.DOCS_URL || 'http://localhost:3000'
const EMAIL = process.env.DOCS_EMAIL || 'admin@admin.com'
const PASSWORD = process.env.DOCS_PASSWORD || 'admin123'
const OUT_DIR = path.resolve(__dirname, '../Documentation/images')
const DESKTOP = { width: 1280, height: 800 }
const MOBILE = { width: 375, height: 812 }

const indexRows = []
let counter = 0

function pad(n) {
  return String(n).padStart(2, '0')
}

async function waitReady(page) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(400)
}

async function shot(page, name, route, what, notes = '') {
  counter += 1
  const file = `${pad(counter)}-${name}.png`
  const full = path.join(OUT_DIR, file)
  await waitReady(page)
  await page.screenshot({ path: full, fullPage: false })
  indexRows.push({ n: counter, file, route, what, notes })
  console.log(`saved ${file}`)
  return file
}

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' })
  await waitReady(page)
  await shot(page, 'login', '/login', 'Demo Mode login with account cards')
  await page.fill('#email', EMAIL)
  await page.fill('#password', PASSWORD)
  await Promise.all([
    page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 20000 }),
    page.click('button[type="submit"]'),
  ])
  await waitReady(page)
}

async function gotoPath(page, route) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' })
  await waitReady(page)
}

async function tryClick(page, selector) {
  const el = page.locator(selector).locator('visible=true').first()
  if ((await el.count()) === 0) return false
  await el.click()
  await waitReady(page)
  return true
}

async function closeOverlay(page) {
  const close = page.locator('button[aria-label="Close"]').first()
  if ((await close.count()) > 0 && (await close.isVisible().catch(() => false))) {
    await close.click()
    await waitReady(page)
    return
  }
  const cancel = page.getByRole('button', { name: /cancel|close|back/i }).first()
  if ((await cancel.count()) > 0 && (await cancel.isVisible().catch(() => false))) {
    await cancel.click()
    await waitReady(page)
  }
}

async function captureDesktop(page) {
  await page.setViewportSize(DESKTOP)
  await login(page)

  await shot(page, 'dashboard', '/', 'Dashboard overview with product and size chart stats')

  await gotoPath(page, '/products-details')
  await shot(page, 'products-details', '/products-details', 'Products Details list with seeded rows')
  if (await tryClick(page, 'button[aria-label="Filter products"]')) {
    await shot(page, 'products-filters', '/products-details', 'Products filter panel')
    await page.keyboard.press('Escape').catch(() => {})
    await closeOverlay(page)
  }

  await gotoPath(page, '/women-size-chart')
  await shot(page, 'women-size-chart', '/women-size-chart', 'Women Size Chart list')

  await gotoPath(page, '/kids-size-chart')
  await shot(page, 'kids-size-chart', '/kids-size-chart', 'Kids Size Chart list')

  await gotoPath(page, '/pos-stock')
  await shot(page, 'pos-stock', '/pos-stock', 'POS Stock list with seeded inventory')
  if (await tryClick(page, 'button[aria-label="Add stock item"], button[aria-label="Add POS stock"]')) {
    await shot(page, 'pos-stock-add', '/pos-stock', 'Add POS stock form')
    await closeOverlay(page)
  } else if (await tryClick(page, 'button:has-text("Add")')) {
    await shot(page, 'pos-stock-add', '/pos-stock', 'Add POS stock form')
    await closeOverlay(page)
  }

  await gotoPath(page, '/settings/variants')
  await shot(page, 'settings-variants', '/settings/variants', 'Settings → Variants (sizes and garment types)')

  await gotoPath(page, '/settings/measurements')
  await shot(page, 'settings-measurements', '/settings/measurements', 'Settings → Measurements')

  await gotoPath(page, '/settings/shopify-stores')
  await shot(page, 'settings-shopify-stores', '/settings/shopify-stores', 'Settings → Shopify Stores (connected stores)')

  await gotoPath(page, '/settings/users-access')
  await shot(page, 'settings-users-access', '/settings/users-access', 'Settings → Users and Access (Admin)')

  await gotoPath(page, '/profile')
  await shot(page, 'profile', '/profile', 'Profile — branding and password')

  await page.setViewportSize(DESKTOP)
  await page.locator('button[aria-label="Open menu"]').click()
  await waitReady(page)
  await shot(page, 'sidebar-open', '/', 'Desktop sidebar / navigation drawer open', 'opened from dashboard path after revisit')
  await page.keyboard.press('Escape').catch(() => {})
}

async function captureMobile(page) {
  await page.setViewportSize(MOBILE)
  await gotoPath(page, '/login')
  // ensure logged out? session may persist — go dashboard
  await gotoPath(page, '/')
  await waitReady(page)
  if (page.url().includes('/login')) {
    await page.fill('#email', EMAIL)
    await page.fill('#password', PASSWORD)
    await Promise.all([
      page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 20000 }),
      page.click('button[type="submit"]'),
    ])
    await waitReady(page)
  }

  await shot(page, 'mobile-dashboard', '/', 'Mobile dashboard', '375×812')
  await page.locator('button[aria-label="Open menu"]').click()
  await waitReady(page)
  await shot(page, 'mobile-nav', '/', 'Mobile navigation drawer open', '375×812')
  await page.keyboard.press('Escape').catch(() => {})
  await page.locator('body').click({ position: { x: 350, y: 100 } }).catch(() => {})

  await gotoPath(page, '/products-details')
  await shot(page, 'mobile-products', '/products-details', 'Mobile Products Details', '375×812')

  await gotoPath(page, '/profile')
  await shot(page, 'mobile-profile', '/profile', 'Mobile Profile', '375×812')
}

async function captureStorePickers(page) {
  await page.setViewportSize(DESKTOP)
  await waitReady(page)

  await gotoPath(page, '/products-details')
  await page.locator('button[aria-label="Add product"]').locator('visible=true').first().waitFor({ timeout: 15000 }).catch(() => {})
  if (await tryClick(page, 'button[aria-label="Add product"]')) {
    const storePrompt = page.getByText('Select the connected store whose collections should be loaded.')
    await storePrompt.waitFor({ timeout: 8000 }).catch(() => {})
    await page.getByRole('button', { name: /Trends WD Main/ }).waitFor({ timeout: 8000 }).catch(() => {})
    await page.locator('[role="dialog"] .overflow-y-auto').first().evaluate((el) => {
      el.scrollTop = el.scrollHeight
    }).catch(() => {})
    await shot(page, 'products-add-store', '/products-details', 'Add Product form with connected Shopify store list')
    await closeOverlay(page)
  }

  await gotoPath(page, '/women-size-chart')
  const womenActions = page.locator('button[aria-label^="Actions for "]').locator('visible=true').first()
  await womenActions.waitFor({ timeout: 15000 }).catch(() => {})
  if ((await womenActions.count()) > 0 && (await womenActions.isVisible().catch(() => false))) {
    await womenActions.click()
    await waitReady(page)
    if (await tryClick(page, 'button:has-text("Update at Shopify")')) {
      await page.getByText('Select the connected store whose products should receive this size chart.').waitFor({ timeout: 8000 }).catch(() => {})
      await shot(page, 'women-size-chart-shopify-store', '/women-size-chart', 'Update at Shopify connected store picker')
      await closeOverlay(page)
    }
  }

  await gotoPath(page, '/kids-size-chart')
  const kidsActions = page.locator('button[aria-label^="Actions for "]').locator('visible=true').first()
  await kidsActions.waitFor({ timeout: 15000 }).catch(() => {})
  if ((await kidsActions.count()) > 0 && (await kidsActions.isVisible().catch(() => false))) {
    await kidsActions.click()
    await waitReady(page)
    if (await tryClick(page, 'button:has-text("Update at Shopify")')) {
      await page.getByText('Select the connected store whose products should receive this size chart.').waitFor({ timeout: 8000 }).catch(() => {})
      await shot(page, 'kids-size-chart-shopify-store', '/kids-size-chart', 'Kids Size Chart Update at Shopify connected store picker')
      await closeOverlay(page)
    }
  }

  await gotoPath(page, '/pos-stock')
  if (await tryClick(page, 'button[aria-label="POS stock actions"]')) {
    await page.getByRole('menuitem', { name: 'Verify Shopify' }).waitFor({ timeout: 8000 }).catch(() => {})
    await shot(page, 'pos-stock-shopify-store', '/pos-stock', 'POS Stock Actions with Verify Shopify (Brand routing)')
    await closeOverlay(page)
  }

  await gotoPath(page, '/str-stock')
  await shot(page, 'str-stock', '/str-stock', 'STR Stock list with seeded inventory')
  if (await tryClick(page, 'button[aria-label="STR stock actions"]')) {
    if (await tryClick(page, '[role="menuitem"]:has-text("Verify Shopify")')) {
      await page.getByText('Select the connected store to check STR SKUs against.').waitFor({ timeout: 8000 }).catch(() => {})
      await shot(page, 'str-stock-shopify-store', '/str-stock', 'STR Stock Verify Shopify connected store picker')
      await closeOverlay(page)
    }
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (/^\d+-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT_DIR, f))
  }

  // health check
  const res = await fetch(BASE_URL).catch(() => null)
  if (!res || !res.ok) {
    console.error(`Demo not reachable at ${BASE_URL}. Start with: cd demo-mode && npm run dev`)
    process.exit(1)
  }

  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    viewport: DESKTOP,
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()

  try {
    await captureDesktop(page)
    await captureMobile(page)
    await captureStorePickers(page)
  } finally {
    await browser.close()
  }

  const when = new Date().toISOString()
  const md = [
    '# Screenshot index',
    '',
    `- Captured: ${when}`,
    `- Base URL: ${BASE_URL}`,
    `- User: ${EMAIL}`,
    `- Count: ${indexRows.length} PNG files`,
    '',
    '| # | File | Route | What | Notes |',
    '|---|------|-------|------|-------|',
    ...indexRows.map(
      (r) => `| ${r.n} | ${r.file} | \`${r.route}\` | ${r.what} | ${r.notes || ''} |`
    ),
    '',
  ].join('\n')

  fs.writeFileSync(path.join(OUT_DIR, 'SCREENSHOT-INDEX.md'), md)
  console.log(`\nWrote ${indexRows.length} screenshots → ${OUT_DIR}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
