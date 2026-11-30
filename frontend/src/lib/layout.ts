export const NAV_RAIL_WIDTH = 92
export const MIN_CONTENT_WIDTH = 628
export const INSPECTOR_WIDTH = { min: 280, default: 320, max: 520 } as const

export const inspectorWidthFor = (preferred: number, windowWidth: number) =>
  Math.max(INSPECTOR_WIDTH.min, Math.min(preferred, INSPECTOR_WIDTH.max, windowWidth - NAV_RAIL_WIDTH - MIN_CONTENT_WIDTH))
