/** Pixels at both sides of an item of the bar where there is room, and where there is least */
const MOST = 50
const LEAST = 16

export interface Fit {
  /** Pixels at both sides of every item */
  side: number
  /** Whether the items fit in one row at all */
  fits: boolean
}

/** Shares the room that names leave among the sides of all items alike */
export function fitItems(room: number, names: number, count: number): Fit {
  const side = count > 0 ? Math.floor((room - names) / count / 2) : MOST
  return { side: Math.min(Math.max(side, LEAST), MOST), fits: side >= LEAST }
}
