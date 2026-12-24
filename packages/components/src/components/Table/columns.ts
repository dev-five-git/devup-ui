import type { TableColumn } from './types'

/** Pixels: 16 before a checkbox of 20, and an icon button of 32 with 12 beside it */
export const CHECK = 36
const ACTIONS = 56
/** The least pixels of columns without a width. The first one is as wide with a checkbox as it is without, but for 24 */
const FIRST = 152
const FIRST_CHECKED = 140
const OTHERS = 128

/** The columns of a grid, which each row is by itself, and how many pixels the table takes at least */
export function layOut<T>(
  columns: TableColumn<T>[],
  selectable: boolean,
  actions: boolean,
) {
  const first = selectable ? FIRST_CHECKED : FIRST
  const least = columns.map(
    ({ width }, index) => width ?? (index === 0 ? first : OTHERS),
  )
  const tracks = columns.map(({ width }, index) =>
    width === undefined ? `minmax(${least[index]}px, 1fr)` : `${width}px`,
  )
  const check = selectable ? CHECK : 0
  return {
    template: [selectable && `${CHECK}px`, ...tracks, actions && `${ACTIONS}px`]
      .filter(Boolean)
      .join(' '),
    width:
      least.reduce((sum, width) => sum + width, check) +
      (actions ? ACTIONS : 0),
    /** Pixels of what stays as the table is scrolled sideways */
    frozen: check + (least[0] ?? 0),
  }
}
