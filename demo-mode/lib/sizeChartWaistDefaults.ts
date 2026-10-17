import type { FullMeasurements, GarmentType } from '@/lib/sizeCharts'

/** Default Trouser / bottom WAIST values for letter sizes. */
export const WAIST_DEFAULTS_BY_SIZE: Record<string, string> = {
  S: '28-30',
  M: '30-32',
  L: '32-34',
  XL: '34-36',
}

/** Apply S/M/L/XL waist defaults onto a garment's measurement rows. */
export function applyWaistDefaultsToMeasurements(
  measurements: FullMeasurements,
  garment: GarmentType,
  sizes: string[]
): FullMeasurements {
  const nextGarment = { ...(measurements[garment] ?? {}) }
  let changed = false
  for (const size of sizes) {
    const sizeKey = size.trim().toUpperCase()
    const defaultValue = WAIST_DEFAULTS_BY_SIZE[sizeKey]
    if (!defaultValue) continue
    changed = true
    nextGarment[size] = {
      ...(nextGarment[size] ?? {}),
      waist: defaultValue,
    }
  }
  if (!changed) return measurements
  return { ...measurements, [garment]: nextGarment }
}
