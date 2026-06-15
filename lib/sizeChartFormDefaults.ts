import {
  measurementFieldsForGarment,
  sortSizeLabels,
  type GarmentSizeSelection,
  type GarmentType,
  type SizeChartCategory,
} from '@/lib/sizeCharts'
import type { GarmentTypeRow } from '@/lib/sizeVariants'
import type { MeasurementFieldsCatalog } from '@/lib/measurementFields'
import { buildDefaultMeasurementSelection, type GarmentMeasurementSelection } from '@/components/size-chart/GarmentSelectionModal'

const DEFAULT_GARMENT_SLUG = 'shirt'

function resolveDefaultGarmentSlug(garmentTypeOptions: GarmentTypeRow[]): GarmentType | null {
  if (garmentTypeOptions.length === 0) return null
  const match = garmentTypeOptions.find((row) => row.slug === DEFAULT_GARMENT_SLUG)
  return match?.slug ?? garmentTypeOptions[0]?.slug ?? null
}

/** Default garment selection when adding a new size chart (not edit). */
export function defaultNewChartGarmentState(
  category: SizeChartCategory,
  sizeLabels: string[],
  autoSelectSizes: string[],
  garmentTypeOptions: GarmentTypeRow[],
  measurementCatalog: MeasurementFieldsCatalog
): {
  garment_types: GarmentType[]
  selected_sizes: GarmentSizeSelection
  selected_measurement_fields: GarmentMeasurementSelection
} {
  void category
  const defaultGarment = resolveDefaultGarmentSlug(garmentTypeOptions)
  if (!defaultGarment) {
    return { garment_types: [], selected_sizes: {}, selected_measurement_fields: {} }
  }

  const garment_types = [defaultGarment]
  const selected_sizes: GarmentSizeSelection = {
    [defaultGarment]: sortSizeLabels([...autoSelectSizes], sizeLabels),
  }
  const selected_measurement_fields = buildDefaultMeasurementSelection(
    garment_types,
    garmentTypeOptions,
    measurementCatalog
  )

  return { garment_types, selected_sizes, selected_measurement_fields }
}
