/** A color as people pick it: a hue from 0 to 360, and shares from 0 to 1 */
export interface Hsva {
  h: number
  s: number
  v: number
  a: number
}

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

const clamp = (value: number, most: number) =>
  Math.min(Math.max(value, 0), most)
const byte = (share: number) => Math.round(clamp(share, 1) * 255)

export function rgbOf({ h, s, v, a }: Hsva): Rgba {
  const channel = (shift: number) => {
    const place = (shift + h / 60) % 6
    return byte(v - v * s * clamp(Math.min(place, 4 - place), 1))
  }
  return { r: channel(5), g: channel(3), b: channel(1), a }
}

/** The hue and the saturation of `near` stay where a color has none of its own: gray has no hue, and black no saturation */
export function hsvOf({ r, g, b, a }: Rgba, near?: Hsva): Hsva {
  const most = Math.max(r, g, b)
  const range = most - Math.min(r, g, b)
  const s = most === 0 ? (near?.s ?? 0) : range / most
  if (range === 0) return { h: near?.h ?? 0, s, v: most / 255, a }
  const sixth =
    most === r
      ? (g - b) / range
      : most === g
        ? 2 + (b - r) / range
        : 4 + (r - g) / range
  return { h: (sixth * 60 + 360) % 360, s, v: most / 255, a }
}

/** The color in a HEX code of 3, 4, 6 or 8 digits, with `#` or without */
export function readHex(text: string): Rgba | undefined {
  const digits = text.trim().replace(/^#/, '')
  if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(digits))
    return undefined
  const full =
    digits.length < 6 ? digits.replace(/./g, (digit) => digit + digit) : digits
  const [r = 0, g = 0, b = 0, a = 255] = (full.match(/../g) ?? []).map((pair) =>
    Number.parseInt(pair, 16),
  )
  return { r, g, b, a: a / 255 }
}

/** The six digits of a color, or eight of one that is not opaque where `alpha` counts */
export function hexOf({ r, g, b, a }: Rgba, alpha = false): string {
  const channels = [r, g, b, ...(alpha && byte(a) < 255 ? [byte(a)] : [])]
  return channels
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

/** The code of what a color looks like on white, for a handle that nothing shows through */
export function overWhite({ r, g, b, a }: Rgba): string {
  const [x, y, z] = [r, g, b].map((channel) =>
    Math.round(255 + (channel - 255) * a),
  ) as [number, number, number]
  return `#${hexOf({ r: x, g: y, b: z, a: 1 })}`
}

/** The code of an opaque color as `getComputedStyle` tells it, which is `rgb(119, 76, 197)` */
export function readCss(text: string): string | undefined {
  const [, r, g, b] =
    /^rgba?\((\d+),? (\d+),? (\d+)/.exec(text)?.map(Number) ?? []
  const color =
    r !== undefined && g !== undefined && b !== undefined
      ? { r, g, b, a: 1 }
      : readHex(text)
  return color && `#${hexOf(color)}`
}

export interface Hsl {
  h: number
  s: number
  l: number
}

/** Whole numbers, as they are written: a hue, and percents */
export function hslOf({ h, s, v }: Hsva): Hsl {
  const l = v * (1 - s / 2)
  const most = Math.min(l, 1 - l)
  return {
    h: Math.round(h) % 360,
    s: Math.round(most === 0 ? 0 : ((v - l) / most) * 100),
    l: Math.round(l * 100),
  }
}

export function hsvOfHsl({ h, s, l }: Hsl, near: Hsva): Hsva {
  const light = clamp(l / 100, 1)
  const v = light + (clamp(s, 100) / 100) * Math.min(light, 1 - light)
  return {
    h: clamp(h, 360) % 360,
    s: v === 0 ? near.s : 2 * (1 - light / v),
    v,
    a: near.a,
  }
}
