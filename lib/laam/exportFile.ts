import { readFile } from 'fs/promises'
import path from 'path'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { getLaamCatalog } from '@/lib/laam/catalog'
import { fillLaamIdColumns } from '@/lib/laam/mapProduct'
import type { LaamExportOptions, LaamExportRow } from '@/lib/laam/types'
import { productDownloadFilename, slugifyExportPart } from '@/lib/productColorExport'

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function templatePath(category: LaamExportOptions['category']): string {
  const file = category === 'Kids' ? 'girl-kurta-set.xlsx' : 'women-kurta-set.xlsx'
  return path.join(process.cwd(), 'lib/laam/templates', file)
}

export function laamExportFilename(
  options: LaamExportOptions,
  extra?: { productTitle?: string; color?: string }
): string {
  const productTitle = extra?.productTitle?.trim()
  if (productTitle) {
    return productDownloadFilename(productTitle, options.format, extra?.color)
  }
  const category = options.category.toLowerCase()
  const brand = options.brand
  const stamp = new Date().toISOString().slice(0, 10)
  const colorSlug = extra?.color ? slugifyExportPart(extra.color) : ''
  const colorPart = colorSlug ? `-${colorSlug}` : ''
  return `laam-${category}-${brand}${colorPart}-${stamp}.${options.format}`
}

export function buildLaamCsv(rows: LaamExportRow[], options: LaamExportOptions): string {
  const catalog = getLaamCatalog(options.category)
  const filled = rows.map((row) => fillLaamIdColumns(row, options))
  const lines = [catalog.productHeaders.map(escapeCsvCell).join(',')]
  for (const row of filled) {
    lines.push(catalog.productHeaders.map((header) => escapeCsvCell(row[header] ?? '')).join(','))
  }
  return `\uFEFF${lines.join('\n')}`
}

function blankToNull(value: string): string | null {
  return value === '' ? null : value
}

function formulaResult(raw: string): string | number {
  if (raw === '') return ''
  return Number.isFinite(Number(raw)) ? Number(raw) : raw
}

function cellFormula(cell: ExcelJS.Cell): string | null {
  const value = cell.value
  if (value && typeof value === 'object' && 'formula' in value && typeof value.formula === 'string' && value.formula) {
    return value.formula
  }
  return typeof cell.formula === 'string' && cell.formula ? cell.formula : null
}

export async function buildLaamWorkbook(rows: LaamExportRow[], options: LaamExportOptions): Promise<Buffer> {
  const catalog = getLaamCatalog(options.category)
  const workbook = new ExcelJS.Workbook()
  const template = await readFile(templatePath(options.category))
  await workbook.xlsx.load(template as unknown as Parameters<ExcelJS.Xlsx['load']>[0])
  const sheet = workbook.getWorksheet(catalog.sheetName)
  if (!sheet) throw new Error(`Laam template sheet ${catalog.sheetName} is missing.`)

  const filledRows = rows.map((row) => fillLaamIdColumns(row, options))
  const visibleHeaders = catalog.productHeaders.filter((header) => header && !header.endsWith(' ID') && header !== 'node_id')
  const idHeaders = catalog.productHeaders.filter((header) => header === 'node_id' || header.endsWith(' ID'))
  const lastColumn = Math.max(catalog.productHeaders.length, sheet.columnCount || 0)

  filledRows.forEach((row, index) => {
    const excelRow = sheet.getRow(index + 2)
    for (const header of visibleHeaders) {
      const col = catalog.productHeaders.indexOf(header) + 1
      if (col <= 0) continue
      const raw = row[header] ?? ''
      if ((header === 'Price' || header === 'Handling Days' || header === 'Sell Ahead') && raw !== '' && Number.isFinite(Number(raw))) {
        excelRow.getCell(col).value = Number(raw)
      } else {
        excelRow.getCell(col).value = blankToNull(raw)
      }
    }
    for (const header of idHeaders) {
      const col = catalog.productHeaders.indexOf(header) + 1
      if (col <= 0) continue
      const cell = excelRow.getCell(col)
      const formula = cellFormula(cell)
      if (!formula) continue
      cell.value = { formula, result: formulaResult(row[header] ?? '') }
    }
    excelRow.commit()
  })

  const lastTemplateRow = catalog.maxRows + 1
  for (let excelRowNumber = rows.length + 2; excelRowNumber <= lastTemplateRow; excelRowNumber += 1) {
    const excelRow = sheet.getRow(excelRowNumber)
    for (let col = 1; col <= lastColumn; col += 1) {
      excelRow.getCell(col).value = null
    }
    excelRow.commit()
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const restored = await restoreTemplateDefinedNames(template, Buffer.from(buffer))
  return trimUnusedLaamRows(restored, catalog.sheetName, rows.length + 1)
}

async function emptySharedStringIndexes(zip: JSZip): Promise<Set<number>> {
  const xml = await zip.file('xl/sharedStrings.xml')?.async('string')
  const indexes = new Set<number>()
  if (!xml) return indexes
  const items = xml.match(/<si\b[\s\S]*?<\/si>/g) ?? []
  items.forEach((item, index) => {
    const text = [...item.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => match[1]).join('')
    if (text === '') indexes.add(index)
  })
  return indexes
}

async function clearBlankLaamCells(zip: JSZip, sheetXml: string): Promise<string> {
  const emptyIndexes = await emptySharedStringIndexes(zip)
  return sheetXml.replace(/<c\b([^>]*)\/>|<c\b([^>]*)>([\s\S]*?)<\/c>/g, (full, selfAttrs: string, attrs: string, inner: string) => {
    if (selfAttrs) return full
    if (/<f[\s>]/.test(inner)) return full
    const attrText = attrs ?? ''
    if (/\bt="s"/.test(attrText)) {
      const index = Number(inner.match(/<v>(\d+)<\/v>/)?.[1] ?? NaN)
      if (emptyIndexes.has(index)) return ''
    }
    if (/\bt="inlineStr"/.test(attrText)) {
      const text = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => match[1]).join('')
      if (text === '') return ''
    }
    if (/<v\s*\/>|<v><\/v>/.test(inner) && !/<f[\s>]/.test(inner)) return ''
    return full
  })
}

async function trimUnusedLaamRows(buffer: Buffer, sheetName: string, lastDataRow: number): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer)
  const workbookXml = await zip.file('xl/workbook.xml')?.async('string')
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string')
  if (!workbookXml || !relsXml) return buffer

  const sheetTag = workbookXml.match(new RegExp(`<sheet[^>]*name="${sheetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*/>`))?.[0]
  const relId = sheetTag?.match(/r:id="([^"]+)"/)?.[1]
  const target = relId ? relsXml.match(new RegExp(`<Relationship[^>]*Id="${relId}"[^>]*Target="([^"]+)"`))?.[1] : ''
  if (!target) return buffer

  const sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`
  const sheetXml = await zip.file(sheetPath)?.async('string')
  if (!sheetXml) return buffer

  const trimmedRows = sheetXml.replace(/<row\b[^>]*\br="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/row>)/g, (full, rowNumber) =>
    Number(rowNumber) > lastDataRow ? '' : full
  )
  const withDimension = trimmedRows.replace(/<dimension ref="([A-Z]+1:[A-Z]+)\d+"\/>/, `<dimension ref="$1${lastDataRow}"/>`)
  const withoutBlankCells = await clearBlankLaamCells(zip, withDimension)
  const nextXml = shrinkLaamValidations(withoutBlankCells, lastDataRow)
  zip.file(sheetPath, nextXml)
  const trimmed = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  return Buffer.from(trimmed)
}

function shrinkLaamValidationSqref(sqref: string, lastDataRow: number): string {
  const parts: string[] = []
  for (const part of sqref.split(/\s+/).filter(Boolean)) {
    const match = part.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/)
    if (!match) {
      parts.push(part)
      continue
    }
    const startRow = Number(match[2])
    if (startRow > lastDataRow) continue
    if (!match[4]) {
      parts.push(`${match[1]}${startRow}`)
      continue
    }
    const endRow = Math.min(Number(match[4]), lastDataRow)
    if (startRow > endRow) continue
    parts.push(`${match[1]}${startRow}:${match[3]}${endRow}`)
  }
  return parts.join(' ')
}

function shrinkLaamValidations(sheetXml: string, lastDataRow: number): string {
  const shrunk = sheetXml.replace(/<dataValidation\b[^>]*>[\s\S]*?<\/dataValidation>/g, (full) => {
    const sqref = full.match(/sqref="([^"]*)"/)?.[1] ?? ''
    const nextSqref = shrinkLaamValidationSqref(sqref, lastDataRow)
    if (!nextSqref) return ''
    return full.replace(/sqref="[^"]*"/, `sqref="${nextSqref}"`)
  })
  const count = (shrunk.match(/<dataValidation\b/g) ?? []).length
  return shrunk.replace(/<dataValidations\b([^>]*)>/, (full, attrs: string) => {
    if (/\bcount="/.test(attrs)) return `<dataValidations${attrs.replace(/\bcount="\d+"/, `count="${count}"`)}>`
    return `<dataValidations count="${count}"${attrs}>`
  })
}

async function restoreTemplateDefinedNames(original: Buffer, generated: Buffer): Promise<Buffer> {
  const originalZip = await JSZip.loadAsync(original)
  const generatedZip = await JSZip.loadAsync(generated)
  const originalXml = await originalZip.file('xl/workbook.xml')?.async('string')
  const generatedXml = await generatedZip.file('xl/workbook.xml')?.async('string')
  if (!originalXml || !generatedXml) return generated

  const originalNames = originalXml.match(/<definedNames>[\s\S]*?<\/definedNames>/)?.[0]
  if (!originalNames) return generated

  const nextXml = generatedXml.includes('<definedNames>')
    ? generatedXml.replace(/<definedNames>[\s\S]*?<\/definedNames>/, originalNames)
    : generatedXml.replace('</workbook>', `${originalNames}</workbook>`)
  generatedZip.file('xl/workbook.xml', nextXml)
  const restored = await generatedZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  return Buffer.from(restored)
}
