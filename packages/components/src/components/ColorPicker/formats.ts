import { hslOf, type Hsva, hsvOf, hsvOfHsl, readHex, rgbOf } from './color'

/** One that tells a color in three numbers */
export type NumberFormat = 'RGB' | 'HSL'
export type Format = 'HEX' | NumberFormat
export const FORMATS: Format[] = ['HEX', 'RGB', 'HSL']

export type Numbers = [number, number, number]
/** The largest that each of the numbers can be */
export const MOST: Record<NumberFormat, Numbers> = {
  RGB: [255, 255, 255],
  HSL: [360, 100, 100],
}

/** How opaque a number says a color is: `50%`, `50` or `0.5` */
function shareOf(text: string) {
  const number = Number.parseFloat(text)
  const share = text.endsWith('%') || number > 1 ? number / 100 : number
  return Math.min(share, 1)
}

/** The numbers of a color, as they are written */
export function numbersOf(format: NumberFormat, color: Hsva): Numbers {
  if (format === 'RGB') {
    const { r, g, b } = rgbOf(color)
    return [r, g, b]
  }
  const { h, s, l } = hslOf(color)
  return [h, s, l]
}

/** The color of three numbers, as opaque as `near`. The hue and the saturation of that stay where it has none of its own */
export function colorOf(
  format: NumberFormat,
  [x, y, z]: Numbers,
  near: Hsva,
): Hsva {
  return format === 'RGB'
    ? hsvOf({ r: x, g: y, b: z, a: near.a }, near)
    : hsvOfHsl({ h: x, s: y, l: z }, near)
}

export interface Code {
  format: NumberFormat
  numbers: Numbers
  /** How opaque it is, where it says so */
  a?: number
}

/** The numbers in a code of any format, which are those of `format` where it does not tell its own */
export function readCode(format: NumberFormat, text: string): Code | undefined {
  // Three digits alone are a number, and not a HEX code
  const hex = /[#a-f]/i.test(text) ? readHex(text) : undefined
  if (hex) {
    const hasAlpha = text.trim().replace(/^#/, '').length % 4 === 0
    return {
      format: 'RGB',
      numbers: [hex.r, hex.g, hex.b],
      a: hasAlpha ? hex.a : undefined,
    }
  }
  const [, name] = /^\s*(rgb|hsl)/i.exec(text) ?? []
  const own = (name?.toUpperCase() as NumberFormat | undefined) ?? format
  const [x, y, z, share, ...more] = text.match(/\d*\.?\d+%?/g) ?? []
  if (!x || !y || !z || more.length > 0) return undefined
  const whole = (number: string, at: 0 | 1 | 2) =>
    Math.min(Math.round(Number.parseFloat(number)), MOST[own][at])
  return {
    format: own,
    numbers: [whole(x, 0), whole(y, 1), whole(z, 2)],
    a: share ? shareOf(share) : undefined,
  }
}

/** Whether a HEX code has all its digits, so that it counts before it is left */
export function isFull(text: string, alpha: boolean): boolean {
  const digits = text.trim().replace(/^#/, '').length
  return digits === 6 || (alpha && digits === 8)
}
