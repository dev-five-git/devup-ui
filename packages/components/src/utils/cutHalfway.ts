/**
 * Where to cut what scrolls, with room for so many pixels: in the middle of one of its items, which tells that
 * there are more. Where not even one and a half have room, at the end of it
 */
export function cutHalfway(
  scroller: HTMLElement,
  items: Element[],
  room: number,
): number {
  const start = scroller.getBoundingClientRect().top - scroller.scrollTop
  const middles = items.map((item) => {
    const { top, height } = item.getBoundingClientRect()
    return top - start + height / 2
  })
  return middles.slice(1).findLast((middle) => middle <= room) ?? room
}
