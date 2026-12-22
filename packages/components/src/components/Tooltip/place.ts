export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
export type TooltipAlign = 'start' | 'center' | 'end'

/** A side of the trigger, and the edge of the trigger the tooltip lines up with (its center when left out) */
export type TooltipPlacement =
  TooltipSide | `${TooltipSide}-start` | `${TooltipSide}-end`

export interface TooltipPosition {
  side: TooltipSide
  align: TooltipAlign
  /** Pixels the tooltip moves along the trigger to stay on the screen */
  shift: number
}

interface Size {
  width: number
  height: number
}

type Edges = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>

/** Between the trigger and the tooltip: a 4px gap and the 6px arrow */
const GAP = 10
/** The least room between the tooltip and the edge of the area it shows in */
const MARGIN = 8

/** The sides to try, in order: the one asked for, the opposite one, then above and below */
const SIDES: Record<TooltipSide, TooltipSide[]> = {
  top: ['top', 'bottom'],
  bottom: ['bottom', 'top'],
  left: ['left', 'right', 'top', 'bottom'],
  right: ['right', 'left', 'top', 'bottom'],
}

/** Where a tooltip goes when nothing is in its way */
export function restingPosition(placement: TooltipPlacement): TooltipPosition {
  const [side, align = 'center'] = placement.split('-') as [
    TooltipSide,
    TooltipAlign?,
  ]
  return { side, align, shift: 0 }
}

const CLIPS = /auto|clip|hidden|scroll/

/** The part of the screen an element can show in: ancestors that hide or scroll their overflow cut the rest off */
export function visibleArea(element: Element): Edges {
  const { clientWidth, clientHeight } = document.documentElement
  const area = { top: 0, bottom: clientHeight, left: 0, right: clientWidth }
  // The overflow of the body is the screen's own
  for (
    let parent = element.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(parent)
    const edges = parent.getBoundingClientRect()
    if (CLIPS.test(overflowX)) {
      area.left = Math.max(area.left, edges.left)
      area.right = Math.min(area.right, edges.right)
    }
    if (CLIPS.test(overflowY)) {
      area.top = Math.max(area.top, edges.top)
      area.bottom = Math.min(area.bottom, edges.bottom)
    }
  }
  return area
}

const isVertical = (side: TooltipSide) => side === 'top' || side === 'bottom'

/** Where a tooltip goes in an area: on a side with room for it, moved along the trigger until it fits */
export function placeTooltip(
  placement: TooltipPlacement,
  trigger: Edges,
  tooltip: Size,
  area: Edges,
): TooltipPosition {
  const resting = restingPosition(placement)
  const room: Record<TooltipSide, number> = {
    top: trigger.top - area.top - GAP - tooltip.height,
    bottom: area.bottom - trigger.bottom - GAP - tooltip.height,
    left: trigger.left - area.left - GAP - tooltip.width,
    right: area.right - trigger.right - GAP - tooltip.width,
  }
  const sides = SIDES[resting.side]
  // With no room anywhere, a tooltip above or below stays there; one beside goes above
  const side =
    sides.find((candidate) => room[candidate] >= MARGIN) ??
    sides[sides.length - 2]
  const vertical = isVertical(side)
  // The edges it was lined up with belong to the sides it left
  const align = vertical === isVertical(resting.side) ? resting.align : 'center'

  const [start, end, size, from, to] = vertical
    ? [trigger.left, trigger.right, tooltip.width, area.left, area.right]
    : [trigger.top, trigger.bottom, tooltip.height, area.top, area.bottom]
  const natural = {
    start,
    center: (start + end - size) / 2,
    end: end - size,
  }[align]
  const inside = Math.max(from + MARGIN, Math.min(natural, to - MARGIN - size))

  return { side, align, shift: inside - natural }
}
