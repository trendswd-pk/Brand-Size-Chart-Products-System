import { writeJson } from './demoStore'
import { DEFAULT_MEASUREMENT_FIELDS } from './measurementFields'
import type { BusinessProfile } from './businessProfile'
import type { ProductDetail } from './productDetails'
import type { SizeChart } from './sizeCharts'
import type { PosStockItem } from './posStock'
import type { StrStockItem } from './strStock'
import type { SizeVariants, SizeVariantRow, GarmentTypeRow } from './sizeVariants'
import type { PermissionRow } from './permissions'
import { permissionsForRole } from './demoUsers'
import { resetDemoShopifyStores } from './shopifyStores'

export type DemoAppUser = {
  id: string
  name: string
  email: string
  role: 'admin' | 'editor' | 'viewer'
  password?: string
  permissions: PermissionRow[]
  created_at: string
  updated_at: string
}

const NOW = '2026-09-01T10:00:00.000Z'
const LATER = '2026-09-05T14:30:00.000Z'
const RECENT = '2026-09-07T09:15:00.000Z'

function sizeRow(id: string, label: string, sort_order: number, auto_select = true): SizeVariantRow {
  return { id, label, sort_order, auto_select, created_at: NOW }
}

function garmentRow(
  id: string,
  label: string,
  slug: string,
  measurement_profile: GarmentTypeRow['measurement_profile'],
  sort_order: number
): GarmentTypeRow {
  return { id, label, slug, measurement_profile, sort_order, created_at: NOW }
}

function buildSizeVariants(): SizeVariants {
  const womenLabels = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
  const kidsLabels = ['20', '22', '24', '26', '28', '30', '32', '34', '36', '38', '40']
  const womenRows = womenLabels.map((label, i) => sizeRow(`seed-w-${i + 1}`, label, i + 1, true))
  const kidsRows = kidsLabels.map((label, i) => sizeRow(`seed-k-${i + 1}`, label, i + 1, true))
  const garmentTypeRows: GarmentTypeRow[] = [
    garmentRow('seed-g-shirt', 'Shirt', 'shirt', 'shirt', 1),
    garmentRow('seed-g-trouser', 'Trouser', 'trouser', 'bottom', 2),
    garmentRow('seed-g-shalwar', 'Shalwar', 'shalwar', 'bottom', 3),
    garmentRow('seed-g-dupatta', 'Dupatta', 'dupatta', 'dupatta', 4),
  ]
  return {
    womenRows,
    kidsRows,
    garmentTypeRows,
    womenSizes: womenLabels,
    kidsSizes: kidsLabels,
    garmentTypeSlugs: garmentTypeRows.map((r) => r.slug),
  }
}

function buildProducts(): ProductDetail[] {
  return [
    {
      id: 'seed-prod-1',
      title: 'Embroidered Lawn Shirt',
      item_code: 'TW-W-2401',
      stuff: 'Lawn',
      product_type: 'Ready to Wear',
      category: 'Women',
      status: 'Updated',
      discount_percent: 10,
      sale_price: 4500,
      retail_price: 5000,
      variant_grams: 280,
      size_chart_id: 'seed-sc-1',
      collection_handles: 'new-arrival, formal',
      body_html: '',
      description_data: {
        selected_garment_types: ['shirt'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Ivory', 'Mint'],
        color_codes: { Ivory: '#FFFFF0', Mint: '#98D8C8' },
        sizes: ['S', 'M', 'L'],
        rows: [
          { color: 'Ivory', size: 'S', sku: 'TW-W-2401-IVY-S', sale_price: '4500', retail_price: '5000', quantity: '12' },
          { color: 'Ivory', size: 'M', sku: 'TW-W-2401-IVY-M', sale_price: '4500', retail_price: '5000', quantity: '18' },
          { color: 'Ivory', size: 'L', sku: 'TW-W-2401-IVY-L', sale_price: '4500', retail_price: '5000', quantity: '9' },
          { color: 'Mint', size: 'S', sku: 'TW-W-2401-MNT-S', sale_price: '4500', retail_price: '5000', quantity: '8' },
          { color: 'Mint', size: 'M', sku: 'TW-W-2401-MNT-M', sale_price: '4500', retail_price: '5000', quantity: '14' },
          { color: 'Mint', size: 'L', sku: 'TW-W-2401-MNT-L', sale_price: '4500', retail_price: '5000', quantity: '6' },
        ],
        price_adjustment: '',
        discount_percent: '10',
      },
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-prod-2',
      title: 'Printed Cambric Trouser',
      item_code: 'TW-W-2402',
      stuff: 'Cambric',
      product_type: 'Bottoms',
      category: 'Women',
      status: 'Processing',
      discount_percent: null,
      sale_price: 2800,
      retail_price: 2800,
      variant_grams: 320,
      size_chart_id: 'seed-sc-2',
      collection_handles: 'new-arrival, formal',
      body_html: '',
      description_data: {
        selected_garment_types: ['trouser'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Black', 'Navy'],
        color_codes: { Black: '#111111', Navy: '#1B2A4A' },
        sizes: ['S', 'M', 'L', 'XL'],
        rows: [
          { color: 'Black', size: 'S', sku: 'TW-W-2402-BLK-S', sale_price: '2800', retail_price: '2800', quantity: '20' },
          { color: 'Black', size: 'M', sku: 'TW-W-2402-BLK-M', sale_price: '2800', retail_price: '2800', quantity: '25' },
          { color: 'Black', size: 'L', sku: 'TW-W-2402-BLK-L', sale_price: '2800', retail_price: '2800', quantity: '15' },
          { color: 'Black', size: 'XL', sku: 'TW-W-2402-BLK-XL', sale_price: '2800', retail_price: '2800', quantity: '10' },
          { color: 'Navy', size: 'M', sku: 'TW-W-2402-NVY-M', sale_price: '2800', retail_price: '2800', quantity: '12' },
          { color: 'Navy', size: 'L', sku: 'TW-W-2402-NVY-L', sale_price: '2800', retail_price: '2800', quantity: '11' },
        ],
        price_adjustment: '',
        discount_percent: '',
      },
      created_at: NOW,
      updated_at: LATER,
    },
    {
      id: 'seed-prod-3',
      title: 'Kids Cotton Kurta Set',
      item_code: 'TW-K-3105',
      stuff: 'Cotton',
      product_type: 'Kids Wear',
      category: 'Kids',
      status: 'Pending',
      discount_percent: 5,
      sale_price: 3200,
      retail_price: 3400,
      variant_grams: 220,
      size_chart_id: 'seed-sc-4',
      collection_handles: 'new-arrival, formal',
      body_html: '',
      description_data: {
        selected_garment_types: ['shirt', 'shalwar'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Sky Blue', 'Peach'],
        color_codes: { 'Sky Blue': '#87CEEB', Peach: '#FFCBA4' },
        sizes: ['24', '26', '28', '30'],
        rows: [
          { color: 'Sky Blue', size: '24', sku: 'TW-K-3105-SKY-24', sale_price: '3200', retail_price: '3400', quantity: '7' },
          { color: 'Sky Blue', size: '26', sku: 'TW-K-3105-SKY-26', sale_price: '3200', retail_price: '3400', quantity: '9' },
          { color: 'Sky Blue', size: '28', sku: 'TW-K-3105-SKY-28', sale_price: '3200', retail_price: '3400', quantity: '8' },
          { color: 'Peach', size: '26', sku: 'TW-K-3105-PCH-26', sale_price: '3200', retail_price: '3400', quantity: '6' },
          { color: 'Peach', size: '28', sku: 'TW-K-3105-PCH-28', sale_price: '3200', retail_price: '3400', quantity: '5' },
          { color: 'Peach', size: '30', sku: 'TW-K-3105-PCH-30', sale_price: '3200', retail_price: '3400', quantity: '4' },
        ],
        price_adjustment: '',
        discount_percent: '5',
      },
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: 'seed-prod-4',
      title: 'Chiffon Dupatta',
      item_code: 'TW-W-2410',
      stuff: 'Chiffon',
      product_type: 'Accessories',
      category: 'Women',
      status: 'Updated',
      discount_percent: null,
      sale_price: 1800,
      retail_price: 1800,
      variant_grams: 120,
      size_chart_id: null,
      collection_handles: 'accessories',
      body_html: '',
      description_data: {
        selected_garment_types: ['dupatta'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Gold', 'Rose'],
        color_codes: { Gold: '#D4AF37', Rose: '#E8B4B8' },
        sizes: [],
        rows: [
          { color: 'Gold', size: '', sku: 'TW-W-2410-GLD', sale_price: '1800', retail_price: '1800', quantity: '30' },
          { color: 'Rose', size: '', sku: 'TW-W-2410-RSE', sale_price: '1800', retail_price: '1800', quantity: '22' },
        ],
        price_adjustment: '',
        discount_percent: '',
      },
      created_at: LATER,
      updated_at: RECENT,
    },
    {
      id: 'seed-prod-5',
      title: 'Kids Denim Jacket',
      item_code: 'TW-K-3112',
      stuff: 'Denim',
      product_type: 'Outerwear',
      category: 'Kids',
      status: 'Processing',
      discount_percent: 15,
      sale_price: 4250,
      retail_price: 5000,
      variant_grams: 400,
      size_chart_id: 'seed-sc-5',
      collection_handles: 'new-arrival, formal',
      body_html: '',
      description_data: {
        selected_garment_types: ['shirt'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Indigo'],
        color_codes: { Indigo: '#3F51B5' },
        sizes: ['28', '30', '32', '34'],
        rows: [
          { color: 'Indigo', size: '28', sku: 'TW-K-3112-IND-28', sale_price: '4250', retail_price: '5000', quantity: '10' },
          { color: 'Indigo', size: '30', sku: 'TW-K-3112-IND-30', sale_price: '4250', retail_price: '5000', quantity: '12' },
          { color: 'Indigo', size: '32', sku: 'TW-K-3112-IND-32', sale_price: '4250', retail_price: '5000', quantity: '8' },
          { color: 'Indigo', size: '34', sku: 'TW-K-3112-IND-34', sale_price: '4250', retail_price: '5000', quantity: '5' },
        ],
        price_adjustment: '',
        discount_percent: '15',
      },
      created_at: LATER,
      updated_at: LATER,
    },
    {
      id: 'seed-prod-6',
      title: 'Embellished Shalwar Suit',
      item_code: 'TW-W-2425',
      stuff: 'Karandi',
      product_type: 'Unstitched',
      category: 'Women',
      status: 'Pending',
      discount_percent: null,
      sale_price: 7500,
      retail_price: 7500,
      variant_grams: 550,
      size_chart_id: 'seed-sc-3',
      collection_handles: 'new-arrival, formal',
      body_html: '',
      description_data: {
        selected_garment_types: ['shirt', 'shalwar', 'dupatta'],
        garment_materials: {},
        garment_lengths: {},
        cutline: '',
        includes: '',
        disclaimer: '',
      },
      variants_data: {
        colors: ['Maroon'],
        color_codes: { Maroon: '#800000' },
        sizes: ['S', 'M', 'L', 'XL'],
        rows: [
          { color: 'Maroon', size: 'S', sku: 'TW-W-2425-MRN-S', sale_price: '7500', retail_price: '7500', quantity: '4' },
          { color: 'Maroon', size: 'M', sku: 'TW-W-2425-MRN-M', sale_price: '7500', retail_price: '7500', quantity: '6' },
          { color: 'Maroon', size: 'L', sku: 'TW-W-2425-MRN-L', sale_price: '7500', retail_price: '7500', quantity: '5' },
          { color: 'Maroon', size: 'XL', sku: 'TW-W-2425-MRN-XL', sale_price: '7500', retail_price: '7500', quantity: '3' },
        ],
        price_adjustment: '',
        discount_percent: '',
      },
      created_at: RECENT,
      updated_at: RECENT,
    },
  ]
}

function shirtMeas(overrides: Record<string, string> = {}) {
  return {
    length: '',
    shoulder: '',
    chest: '',
    front_border: '',
    arm_hole: '',
    sleeve_length: '',
    sleeve_opening: '',
    ...overrides,
  }
}

function bottomMeas(overrides: Record<string, string> = {}) {
  return {
    waist: '',
    length: '',
    thigh: '',
    bottom: '',
    hip: '',
    ...overrides,
  }
}

function buildSizeCharts(): SizeChart[] {
  return [
    {
      id: 'seed-sc-1',
      article_code: 'TW-W-2401',
      category: 'women',
      garment_types: ['shirt'],
      selected_sizes: { shirt: ['S', 'M', 'L', 'XL'] },
      measurements: {
        shirt: {
          S: shirtMeas({ length: '38', shoulder: '13.5', chest: '18', sleeve_length: '20' }),
          M: shirtMeas({ length: '39', shoulder: '14', chest: '19', sleeve_length: '20.5' }),
          L: shirtMeas({ length: '40', shoulder: '14.5', chest: '20', sleeve_length: '21' }),
          XL: shirtMeas({ length: '41', shoulder: '15', chest: '21', sleeve_length: '21.5' }),
        },
      },
      status: 'Updated',
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-sc-2',
      article_code: 'TW-W-2402',
      category: 'women',
      garment_types: ['trouser'],
      selected_sizes: { trouser: ['S', 'M', 'L', 'XL'] },
      measurements: {
        trouser: {
          S: bottomMeas({ waist: '28', length: '38', thigh: '22', bottom: '14', hip: '36' }),
          M: bottomMeas({ waist: '30', length: '38.5', thigh: '23', bottom: '14.5', hip: '38' }),
          L: bottomMeas({ waist: '32', length: '39', thigh: '24', bottom: '15', hip: '40' }),
          XL: bottomMeas({ waist: '34', length: '39.5', thigh: '25', bottom: '15.5', hip: '42' }),
        },
      },
      status: 'Updated',
      created_at: NOW,
      updated_at: LATER,
    },
    {
      id: 'seed-sc-3',
      article_code: 'TW-W-2425',
      category: 'women',
      garment_types: ['shirt', 'shalwar', 'dupatta'],
      selected_sizes: {
        shirt: ['S', 'M', 'L'],
        shalwar: ['S', 'M', 'L'],
        dupatta: ['M'],
      },
      measurements: {
        shirt: {
          S: shirtMeas({ length: '42', shoulder: '14', chest: '19' }),
          M: shirtMeas({ length: '43', shoulder: '14.5', chest: '20' }),
          L: shirtMeas({ length: '44', shoulder: '15', chest: '21' }),
        },
        shalwar: {
          S: bottomMeas({ waist: '28', length: '37' }),
          M: bottomMeas({ waist: '30', length: '37.5' }),
          L: bottomMeas({ waist: '32', length: '38' }),
        },
        dupatta: {
          M: { length: '90', width: '36' },
        },
      },
      status: 'Pending',
      created_at: RECENT,
      updated_at: RECENT,
    },
    {
      id: 'seed-sc-4',
      article_code: 'TW-K-3105',
      category: 'kids',
      garment_types: ['shirt', 'shalwar'],
      selected_sizes: {
        shirt: ['24', '26', '28', '30'],
        shalwar: ['24', '26', '28', '30'],
      },
      measurements: {
        shirt: {
          '24': shirtMeas({ length: '28', shoulder: '10', chest: '14' }),
          '26': shirtMeas({ length: '29', shoulder: '10.5', chest: '14.5' }),
          '28': shirtMeas({ length: '30', shoulder: '11', chest: '15' }),
          '30': shirtMeas({ length: '31', shoulder: '11.5', chest: '15.5' }),
        },
        shalwar: {
          '24': bottomMeas({ waist: '20', length: '26' }),
          '26': bottomMeas({ waist: '21', length: '27' }),
          '28': bottomMeas({ waist: '22', length: '28' }),
          '30': bottomMeas({ waist: '23', length: '29' }),
        },
      },
      status: 'Updated',
      created_at: NOW,
      updated_at: LATER,
    },
    {
      id: 'seed-sc-5',
      article_code: 'TW-K-3112',
      category: 'kids',
      garment_types: ['shirt'],
      selected_sizes: { shirt: ['28', '30', '32', '34'] },
      measurements: {
        shirt: {
          '28': shirtMeas({ length: '32', shoulder: '12', chest: '16' }),
          '30': shirtMeas({ length: '33', shoulder: '12.5', chest: '16.5' }),
          '32': shirtMeas({ length: '34', shoulder: '13', chest: '17' }),
          '34': shirtMeas({ length: '35', shoulder: '13.5', chest: '17.5' }),
        },
      },
      status: 'Pending',
      created_at: LATER,
      updated_at: LATER,
    },
    {
      id: 'seed-sc-6',
      article_code: 'TW-K-3120',
      category: 'kids',
      garment_types: ['trouser'],
      selected_sizes: { trouser: ['26', '28', '30', '32'] },
      measurements: {
        trouser: {
          '26': bottomMeas({ waist: '22', length: '28', thigh: '16' }),
          '28': bottomMeas({ waist: '23', length: '29', thigh: '16.5' }),
          '30': bottomMeas({ waist: '24', length: '30', thigh: '17' }),
          '32': bottomMeas({ waist: '25', length: '31', thigh: '17.5' }),
        },
      },
      status: 'Updated',
      created_at: RECENT,
      updated_at: RECENT,
    },
  ]
}

function buildPosStock(): PosStockItem[] {
  return [
    {
      id: 'seed-pos-1',
      name: 'Embroidered Lawn Shirt — Ivory / M',
      sku: 'TW-W-2401-IVY-M',
      barcode: '8901002401011',
      brand: 'Trends WD Main',
      category: 'Women',
      product_type: 'Ready to Wear',
      size: 'M',
      color: 'Ivory',
      stuff: 'Lawn',
      quantity: 18,
      base_price: 5000,
      discount_percent: 10,
      sale_price: 4500,
      shopify_status: 'on_shopify',
      shopify_quantity: 18,
      shopify_available_quantity: 15,
      shopify_committed_quantity: 3,
      shopify_checked_at: RECENT,
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-pos-2',
      name: 'Embroidered Lawn Shirt — Mint / L',
      sku: 'TW-W-2401-MNT-L',
      barcode: '8901002401012',
      brand: 'Trends WD Main',
      category: 'Women',
      product_type: 'Ready to Wear',
      size: 'L',
      color: 'Mint',
      stuff: 'Lawn',
      quantity: 6,
      base_price: 5000,
      discount_percent: 10,
      sale_price: 4500,
      shopify_status: 'on_shopify',
      shopify_quantity: 6,
      shopify_available_quantity: 6,
      shopify_committed_quantity: 0,
      shopify_checked_at: RECENT,
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-pos-3',
      name: 'Printed Cambric Trouser — Black / M',
      sku: 'TW-W-2402-BLK-M',
      barcode: '8901002402011',
      brand: 'Trends WD Main',
      category: 'Women',
      product_type: 'Bottoms',
      size: 'M',
      color: 'Black',
      stuff: 'Cambric',
      quantity: 25,
      base_price: 2800,
      discount_percent: null,
      sale_price: 2800,
      shopify_status: 'not_on_shopify',
      shopify_quantity: null,
      shopify_available_quantity: null,
      shopify_committed_quantity: null,
      shopify_checked_at: LATER,
      created_at: NOW,
      updated_at: LATER,
    },
    {
      id: 'seed-pos-4',
      name: 'Kids Cotton Kurta Set — Sky Blue / 26',
      sku: 'TW-K-3105-SKY-26',
      barcode: '8901003105011',
      brand: 'Trends WD Outlet',
      category: 'Kids',
      product_type: 'Kids Wear',
      size: '26',
      color: 'Sky Blue',
      stuff: 'Cotton',
      quantity: 9,
      base_price: 3400,
      discount_percent: 5,
      sale_price: 3200,
      shopify_status: 'on_shopify',
      shopify_quantity: 9,
      shopify_available_quantity: 7,
      shopify_committed_quantity: 2,
      shopify_checked_at: RECENT,
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-pos-5',
      name: 'Chiffon Dupatta — Gold',
      sku: 'TW-W-2410-GLD',
      barcode: '8901002410011',
      brand: 'Trends WD Main',
      category: 'Women',
      product_type: 'Accessories',
      size: '',
      color: 'Gold',
      stuff: 'Chiffon',
      quantity: 30,
      base_price: 1800,
      discount_percent: null,
      sale_price: 1800,
      shopify_status: 'on_shopify',
      shopify_quantity: 30,
      shopify_available_quantity: 28,
      shopify_committed_quantity: 2,
      shopify_checked_at: RECENT,
      created_at: LATER,
      updated_at: RECENT,
    },
    {
      id: 'seed-pos-6',
      name: 'Kids Denim Jacket — Indigo / 30',
      sku: 'TW-K-3112-IND-30',
      barcode: '8901003112011',
      brand: 'Trends WD Outlet',
      category: 'Kids',
      product_type: 'Outerwear',
      size: '30',
      color: 'Indigo',
      stuff: 'Denim',
      quantity: 12,
      base_price: 5000,
      discount_percent: 15,
      sale_price: 4250,
      shopify_status: 'not_on_shopify',
      shopify_quantity: null,
      shopify_available_quantity: null,
      shopify_committed_quantity: null,
      shopify_checked_at: null,
      created_at: LATER,
      updated_at: LATER,
    },
    {
      id: 'seed-pos-7',
      name: 'Embellished Shalwar Suit — Maroon / M',
      sku: 'TW-W-2425-MRN-M',
      barcode: '8901002425011',
      brand: 'Trends WD Main',
      category: 'Women',
      product_type: 'Unstitched',
      size: 'M',
      color: 'Maroon',
      stuff: 'Karandi',
      quantity: 6,
      base_price: 7500,
      discount_percent: null,
      sale_price: 7500,
      shopify_status: 'draft_on_shopify',
      shopify_quantity: 6,
      shopify_available_quantity: 6,
      shopify_committed_quantity: 0,
      shopify_checked_at: RECENT,
      created_at: RECENT,
      updated_at: RECENT,
    },
    {
      id: 'seed-pos-8',
      name: 'Printed Cambric Trouser — Navy / L',
      sku: 'TW-W-2402-NVY-L',
      barcode: '8901002402012',
      brand: 'Trends WD Outlet',
      category: 'Women',
      product_type: 'Bottoms',
      size: 'L',
      color: 'Navy',
      stuff: 'Cambric',
      quantity: 11,
      base_price: 2800,
      discount_percent: null,
      sale_price: 2800,
      shopify_status: 'not_on_shopify',
      shopify_quantity: null,
      shopify_available_quantity: null,
      shopify_committed_quantity: null,
      shopify_checked_at: null,
      created_at: NOW,
      updated_at: NOW,
    },
  ]
}

function buildStrStock(): StrStockItem[] {
  return [
    {
      id: 'seed-str-1',
      sku: 'TW-W-2401-IVY-M',
      barcode: '8901002401011',
      received_quantity: 24,
      shopify_quantity: 15,
      shopify_admin_url: 'https://demo-store.myshopify.com/admin/products/10001/variants/20001',
      shopify_status: 'on_shopify',
      shopify_checked_at: RECENT,
      created_at: NOW,
      updated_at: RECENT,
    },
    {
      id: 'seed-str-2',
      sku: 'TW-W-2401-MNT-L',
      barcode: '8901002401012',
      received_quantity: 12,
      shopify_quantity: null,
      shopify_admin_url: null,
      shopify_status: null,
      shopify_checked_at: null,
      created_at: NOW,
      updated_at: LATER,
    },
    {
      id: 'seed-str-3',
      sku: 'TW-K-1102-NVY-8',
      barcode: '8901001102088',
      received_quantity: 40,
      shopify_quantity: null,
      shopify_admin_url: null,
      shopify_status: 'not_on_shopify',
      shopify_checked_at: RECENT,
      created_at: NOW,
      updated_at: RECENT,
    },
  ]
}

function buildAdminUsers(): DemoAppUser[] {
  return [
    {
      id: 'demo-editor',
      name: 'Demo Editor',
      email: 'editor@demo.com',
      role: 'editor',
      permissions: permissionsForRole('editor'),
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: 'demo-viewer',
      name: 'Demo Viewer',
      email: 'viewer@demo.com',
      role: 'viewer',
      permissions: permissionsForRole('viewer'),
      created_at: NOW,
      updated_at: NOW,
    },
  ]
}

/** Write professional seed data into the given user's localStorage sandbox. */
export function seedDemoData(userId: string): void {
  const profile: BusinessProfile = {
    businessName: 'Trends WD',
    logoUrl: '',
    updatedAt: NOW,
  }

  writeJson(userId, 'businessProfile', profile)
  writeJson(userId, 'sizeVariants', buildSizeVariants())
  writeJson(userId, 'measurementFields', { ...DEFAULT_MEASUREMENT_FIELDS })
  writeJson(userId, 'products', buildProducts())
  writeJson(userId, 'sizeCharts', buildSizeCharts())
  writeJson(userId, 'posStock', buildPosStock())
  writeJson(userId, 'strStock', buildStrStock())
  resetDemoShopifyStores()

  // Admin sandbox includes Users & Access demo rows (editor + viewer).
  if (userId === 'demo-admin') {
    writeJson(userId, 'users', buildAdminUsers())
  } else {
    writeJson(userId, 'users', [] as DemoAppUser[])
  }
}
