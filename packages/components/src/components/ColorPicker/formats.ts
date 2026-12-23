import {
  hexOf,
  hslOf,
  type Hsva,
  hsvOf,
  hsvOfHsl,
  readHex,
  rgbOf,
} from './color'

export type Format = 'HEX' | 'RGB' | 'HSL'
export const FORMATS: Format[] = ['HEX', 'RGB', 'HSL']

/** How opaque a number says a color is: `50%`, `50` or `0.5`, and all of it without one */
function shareOf(text = '100%') {
  const number = Number.parseFloat(text)
  const share = text.endsWith('%') || number > 1 ? number / 100 : number
  return Math.min(share, 1)
}

/** Three numbers in a text, none of them larger than it can be, and how opaque a fourth one says it is */
function numbersIn(text: string, most: [number, number, number]) {
  const found = text.match(/\d*\.?\d+%?/g) ?? []
  const [x = 0, y = 0, z = 0] = found.map((number) => Number.parseFloat(number))
  if (found.length !== 3 && found.length !== 4) return undefined
  if (x > most[0] || y > most[1] || z > most[2]) return undefined
  return { x, y, z, a: shareOf(found[3]) }
}

/** The code of a color, which tells how opaque it is where `alpha` counts and it is not all of it */
export function write(format: Format, color: Hsva, alpha: boolean): string {
  if (format === 'HEX') return `#${hexOf(rgbOf(color), alpha)}`
  const { r, g, b } = rgbOf(color)
  const { h, s, l } = hslOf(color)
  const share = Math.round(color.a * 100)
  return [
    ...(format === 'RGB' ? [r, g, b] : [h, `${s}%`, `${l}%`]),
    ...(alpha && share < 100 ? [`${share}%`] : []),
  ].join(', ')
}

/** The color in a text. The hue and the saturation of `near` stay where it has none of its own */
export function read(
  format: Format,
  text: string,
  near: Hsva,
): Hsva | undefined {
  if (format === 'HEX') {
    const color = readHex(text)
    return color && hsvOf(color, near)
  }
  if (format === 'RGB') {
    const found = numbersIn(text, [255, 255, 255])
    return (
      found && hsvOf({ r: found.x, g: found.y, b: found.z, a: found.a }, near)
    )
  }
  const found = numbersIn(text, [360, 100, 100])
  return (
    found &&
    hsvOfHsl({ h: found.x, s: found.y, l: found.z }, { ...near, a: found.a })
  )
}

/** Whether a HEX code has all its digits, so that it counts before it is left */
export function isFull(text: string, alpha: boolean): boolean {
  const digits = text.trim().replace(/^#/, '').length
  return digits === 6 || (alpha && digits === 8)
}
