/** From this many links on they share the row, and fewer are together at its start */
export const MANY = 6
/** Pixels between fewer links where there is room, and the least such a link is wide */
const GAP = 20
const LEAST = 120

export interface Fit {
  /** Pixels between links */
  gap: number
  /** Whether links that share the row are as wide as each other, for which a name may be too long */
  alike: boolean
  /** Whether the links fit in one row at all */
  fits: boolean
}

/** How links with names as wide as given go in a row, which moves them closer first */
export function fitLinks(room: number, widths: number[]): Fit {
  const few = widths.length < MANY
  const taken = widths.reduce(
    (sum, width) => sum + (few ? Math.max(width, LEAST) : width),
    0,
  )
  const gap = Math.floor((room - taken) / Math.max(widths.length - 1, 1))
  return {
    gap: few ? Math.min(Math.max(gap, 0), GAP) : 0,
    alike: !few && Math.max(...widths) * widths.length <= room,
    fits: taken <= room,
  }
}
