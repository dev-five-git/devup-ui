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

/** Three numbers in a text, none of them larger than it can be */
function numbersIn(text: string, most: [number, number, number]) {
  const found = text.match(/\d+/g)?.map(Number) ?? []
  const [a, b, c] = found
  if (found.length !== 3 || a === undefined || b === undefined) return undefined
  if (c === undefined || a > most[0] || b > most[1] || c > most[2]) {
    return undefined
  }
  return [a, b, c] as const
}

export function write(format: Format, color: Hsva): string {
  if (format === 'HEX') return hexOf(rgbOf(color))
  if (format === 'HSL') return Object.values(hslOf(color)).join(', ')
  const { r, g, b } = rgbOf(color)
  return [r, g, b].join(', ')
}

/** The color in a text, as transparent as `near` where the text does not say */
export function read(
  format: Format,
  text: string,
  near: Hsva,
): Hsva | undefined {
  if (format === 'HEX') {
    const color = readHex(text)
    if (!color) return undefined
    const says = /^#?(?:.{4}|.{8})$/.test(text.trim())
    return hsvOf(says ? color : { ...color, a: near.a }, near)
  }
  if (format === 'RGB') {
    const found = numbersIn(text, [255, 255, 255])
    return (
      found && hsvOf({ r: found[0], g: found[1], b: found[2], a: near.a }, near)
    )
  }
  const found = numbersIn(text, [360, 100, 100])
  return found && hsvOfHsl({ h: found[0], s: found[1], l: found[2] }, near)
}

/** Whether a HEX code has all its digits, so that it counts before it is left */
export function isFull(text: string, alpha: boolean): boolean {
  const digits = text.trim().replace(/^#/, '').length
  return digits === 6 || (alpha && digits === 8)
}
