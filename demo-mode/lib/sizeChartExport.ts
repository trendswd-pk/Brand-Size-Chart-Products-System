import {
  allSizesInChart,
  garmentTypeLabel,
  measurementFieldsForGarment,
  sortSizeLabels,
  type FullMeasurements,
  type GarmentType,
  type SizeChart,
} from '@/lib/sizeCharts'
import type { MeasurementFieldsCatalog } from '@/lib/measurementFields'
import type { GarmentTypeRow } from '@/lib/sizeVariants'

export type SizeChartDisplaySection = {
  garment: GarmentType
  garmentLabel: string
  sizes: string[]
  fields: { key: string; label: string }[]
}

export type SizeChartExportLayout = 'women' | 'kids'

export type SizeChartExportOptions = {
  chart: SizeChart
  garmentTypeOptions: GarmentTypeRow[]
  catalog: MeasurementFieldsCatalog
  sizeLabels: string[]
  title?: string
  layout?: SizeChartExportLayout
}

type ExportCell = {
  text: string
  colSpan?: number
  bold?: boolean
  align?: 'left' | 'center'
  fontSize?: number
}

type ExportRow = {
  cells: ExportCell[]
}

type ExportTableModel = {
  title: string
  tableWidth: number
  rowHeight: number
  colCount: number
  firstColRatio: number
  rows: ExportRow[]
  bodyFontSize: number
  sectionFontSize: number
}

const EXPORT_SCALE = 2
const PAD_X = 24
const PAD_TOP = 20
const PAD_BOTTOM = 24
const TITLE_BLOCK = 46
const TITLE_GAP = 14
const WOMEN_TABLE_WIDTH = 772
const KIDS_TABLE_WIDTH = 912
const WOMEN_ROW_HEIGHT = 38
const KIDS_ROW_HEIGHT = 34
const BODY_FONT = 13
const KIDS_BODY_FONT = 12
const SECTION_FONT = 14
const TITLE_FONT = 22

function resolveExportLayout(chart: SizeChart, layout?: SizeChartExportLayout): SizeChartExportLayout {
  if (layout) return layout
  return chart.category === 'kids' ? 'kids' : 'women'
}

function sanitizeExportFilename(articleCode: string): string {
  const safe = articleCode
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return safe || 'size-chart'
}

function fieldsWithData(
  garment: GarmentType,
  sizes: string[],
  measurements: FullMeasurements,
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): { key: string; label: string }[] {
  const garmentData = measurements[garment] ?? {}
  const keysWithData = new Set<string>()
  for (const size of sizes) {
    for (const [key, value] of Object.entries(garmentData[size] ?? {})) {
      if (String(value).trim()) keysWithData.add(key)
    }
  }
  return measurementFieldsForGarment(garment, garmentTypeOptions, catalog)
    .filter((f) => keysWithData.has(f.key))
    .map((f) => ({ key: f.key, label: f.label }))
}

export function buildSizeChartDisplaySections(
  chart: SizeChart,
  garmentTypeOptions: GarmentTypeRow[],
  sizeLabels: string[],
  catalog: MeasurementFieldsCatalog
): SizeChartDisplaySection[] {
  return chart.garment_types.map((garment) => {
    const sizes = sortSizeLabels(chart.selected_sizes[garment] ?? [], sizeLabels)
    return {
      garment,
      garmentLabel: garmentTypeLabel(garment, garmentTypeOptions),
      sizes,
      fields: fieldsWithData(garment, sizes, chart.measurements, garmentTypeOptions, catalog),
    }
  })
}

function kidsMaxColCount(sections: SizeChartDisplaySection[]): number {
  return Math.max(2, ...sections.map((s) => s.fields.length + 1))
}

function buildWomenExportModel(
  options: SizeChartExportOptions,
  sections: SizeChartDisplaySection[]
): ExportTableModel {
  const { chart, title = "Women's Dress Size Chart", sizeLabels } = options
  const columnSizes = sortSizeLabels(allSizesInChart(chart), sizeLabels)
  const colCount = Math.max(columnSizes.length + 1, 2)
  const rows: ExportRow[] = []

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]
    rows.push({
      cells: [{ text: section.garmentLabel, colSpan: colCount, bold: true, fontSize: SECTION_FONT }],
    })

    if (i === 0) {
      rows.push({
        cells: [
          { text: 'SIZE', bold: true },
          ...columnSizes.map((size) => ({ text: size, bold: true })),
        ],
      })
    }

    for (const field of section.fields) {
      rows.push({
        cells: [
          { text: field.label, bold: true, align: 'left' as const },
          ...columnSizes.map((size) => {
            const inSection = section.sizes.includes(size)
            const raw = inSection ? chart.measurements[section.garment]?.[size]?.[field.key] ?? '' : ''
            return { text: String(raw).trim() }
          }),
        ],
      })
    }
  }

  rows.push({
    cells: [{ text: 'Note: All measurements are in inches.', colSpan: colCount, bold: true }],
  })

  return {
    title,
    tableWidth: WOMEN_TABLE_WIDTH,
    rowHeight: WOMEN_ROW_HEIGHT,
    colCount,
    firstColRatio: 0.34,
    rows,
    bodyFontSize: BODY_FONT,
    sectionFontSize: SECTION_FONT,
  }
}

function buildKidsExportModel(
  options: SizeChartExportOptions,
  sections: SizeChartDisplaySection[]
): ExportTableModel {
  const { chart, title = 'Kids Dress Size Chart' } = options
  const colCount = kidsMaxColCount(sections)
  const rows: ExportRow[] = []

  for (const section of sections) {
    rows.push({
      cells: [{ text: section.garmentLabel, colSpan: colCount, bold: true, fontSize: SECTION_FONT }],
    })

    rows.push({
      cells: [
        { text: 'SIZE', bold: true, fontSize: KIDS_BODY_FONT },
        ...section.fields.map((field) => ({ text: field.label, bold: true, fontSize: KIDS_BODY_FONT })),
        ...Array.from({ length: Math.max(0, colCount - section.fields.length - 1) }, () => ({
          text: '',
        })),
      ],
    })

    for (const size of section.sizes) {
      rows.push({
        cells: [
          { text: size, bold: true, fontSize: KIDS_BODY_FONT },
          ...section.fields.map((field) => {
            const raw = chart.measurements[section.garment]?.[size]?.[field.key] ?? ''
            return { text: String(raw).trim(), fontSize: KIDS_BODY_FONT }
          }),
          ...Array.from({ length: Math.max(0, colCount - section.fields.length - 1) }, () => ({
            text: '',
            fontSize: KIDS_BODY_FONT,
          })),
        ],
      })
    }
  }

  rows.push({
    cells: [{ text: 'Note: All measurements are in inches.', colSpan: colCount, bold: true, fontSize: KIDS_BODY_FONT }],
  })

  return {
    title,
    tableWidth: KIDS_TABLE_WIDTH,
    rowHeight: KIDS_ROW_HEIGHT,
    colCount,
    firstColRatio: 0.1,
    rows,
    bodyFontSize: KIDS_BODY_FONT,
    sectionFontSize: SECTION_FONT,
  }
}

function columnWidths(model: ExportTableModel): number[] {
  const first = model.tableWidth * model.firstColRatio
  const rest = model.colCount > 1 ? (model.tableWidth - first) / (model.colCount - 1) : 0
  return Array.from({ length: model.colCount }, (_, i) => (i === 0 ? first : rest))
}

function spanWidth(colWidths: number[], startCol: number, span: number): number {
  let w = 0
  for (let i = 0; i < span; i++) w += colWidths[startCol + i] ?? 0
  return w
}

function drawCellText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize: number,
  bold: boolean,
  align: 'left' | 'center'
): void {
  ctx.fillStyle = '#000000'
  ctx.font = `${bold ? 'bold ' : ''}${fontSize}px Arial, Helvetica, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = align
  const inset = align === 'left' ? 10 : 0
  const tx = align === 'left' ? x + inset : x + w / 2
  const ty = y + h / 2
  const maxWidth = w - inset * 2
  ctx.fillText(text, tx, ty, maxWidth > 0 ? maxWidth : w)
}

function renderExportTable(model: ExportTableModel): HTMLCanvasElement {
  const colWidths = columnWidths(model)
  const tableHeight = model.rows.length * model.rowHeight
  const contentWidth = model.tableWidth + PAD_X * 2
  const contentHeight = PAD_TOP + TITLE_BLOCK + TITLE_GAP + tableHeight + PAD_BOTTOM

  const canvas = document.createElement('canvas')
  canvas.width = contentWidth * EXPORT_SCALE
  canvas.height = contentHeight * EXPORT_SCALE

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Failed to create size chart canvas.')

  ctx.scale(EXPORT_SCALE, EXPORT_SCALE)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, contentWidth, contentHeight)

  drawCellText(ctx, model.title, PAD_X, PAD_TOP, model.tableWidth, TITLE_BLOCK, TITLE_FONT, true, 'center')

  const tableX = PAD_X
  const tableY = PAD_TOP + TITLE_BLOCK + TITLE_GAP

  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 1
  ctx.strokeRect(tableX, tableY, model.tableWidth, tableHeight)

  let rowY = tableY
  for (const row of model.rows) {
    let colX = tableX
    let colIndex = 0

    for (const cell of row.cells) {
      const span = cell.colSpan ?? 1
      const cellW = spanWidth(colWidths, colIndex, span)
      const cellH = model.rowHeight
      const fontSize = cell.fontSize ?? model.bodyFontSize
      const align = cell.align ?? 'center'

      ctx.strokeRect(colX, rowY, cellW, cellH)
      if (cell.text) {
        drawCellText(ctx, cell.text, colX, rowY, cellW, cellH, fontSize, Boolean(cell.bold), align)
      }

      colX += cellW
      colIndex += span
    }

    rowY += model.rowHeight
  }

  return canvas
}

function buildExportModel(
  options: SizeChartExportOptions,
  sections: SizeChartDisplaySection[]
): ExportTableModel {
  const layout = resolveExportLayout(options.chart, options.layout)
  return layout === 'kids'
    ? buildKidsExportModel(options, sections)
    : buildWomenExportModel(options, sections)
}

export type SizeChartPngPayload = {
  dataUrl: string
  /** Raw base64 without the data-URL prefix. */
  base64: string
  filename: string
  byteLength: number
}

export async function buildSizeChartPngPayload(options: SizeChartExportOptions): Promise<SizeChartPngPayload> {
  if (typeof document === 'undefined') {
    throw new Error('Size chart export is only available in the browser.')
  }

  const sections = buildSizeChartDisplaySections(
    options.chart,
    options.garmentTypeOptions,
    options.sizeLabels,
    options.catalog
  )
  if (sections.length === 0 || sections.every((s) => s.fields.length === 0)) {
    throw new Error('No measurement data to export for this size chart.')
  }

  const model = buildExportModel(options, sections)
  const canvas = renderExportTable(model)
  const dataUrl = canvas.toDataURL('image/png')
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '')
  const byteLength = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)
  const filename = `${sanitizeExportFilename(options.chart.article_code)}.png`

  return { dataUrl, base64, filename, byteLength }
}

export async function downloadSizeChartPng(options: SizeChartExportOptions): Promise<void> {
  const { dataUrl, filename } = await buildSizeChartPngPayload(options)
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  link.click()
}
