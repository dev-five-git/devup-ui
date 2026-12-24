/** The colors a theme derives from its main one, as the examples of the components take them */

/** What text on the main color is: `auto` is the one of white and black that is read on it */
export type OnColor = 'auto' | 'white' | 'black'

export interface ExampleColor {
  primary: string
  on: OnColor
}

/** The color the components have by themselves, whose own shades are not derived */
export const FIRST: ExampleColor = { on: 'auto', primary: '#634AF8' }

type Rgb = [number, number, number]

const WHITE = '#FFFFFF'
const BLACK = '#000000'
/** What the examples are on, and what is above it, as a calendar is */
const LIGHT = [WHITE]
const DARK = ['#1B1B21', '#2A2A32']

const channels = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb
const hexOf = (rgb: Rgb) =>
  `#${rgb
    .map((value) =>
      Math.round(Math.min(Math.max(value, 0), 255))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`
const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
const encoded = (value: number) =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055

/** How far apart two colors are, from 1 to 21, as WCAG tells it */
export function contrast(one: string, other: string): number {
  const [dark, light] = [one, other]
    .map((hex) => {
      const [r, g, b] = channels(hex).map((value) => linear(value / 255)) as Rgb
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    })
    .sort((a, b) => a - b) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** `share` of a color over another one */
const mixed = (hex: string, under: string, share: number) => {
  const below = channels(under)
  return hexOf(
    channels(hex).map(
      (value, at) => value * share + below[at]! * (1 - share),
    ) as Rgb,
  )
}

/** The lightness, the chroma and the hue of a color in OKLCH */
function oklch(hex: string): { l: number; c: number; h: number } {
  const [r, g, b] = channels(hex).map((value) => linear(value / 255)) as Rgb
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const green = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, green),
    h: Math.atan2(green, a),
  }
}

/** The same hue in another lightness, as strong as a screen can show it */
function toned(hue: { c: number; h: number }, lightness: number): string {
  let { c } = hue
  for (;;) {
    const a = c * Math.cos(hue.h)
    const b = c * Math.sin(hue.h)
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
    const rgb: Rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
    if (c < 0.001 || rgb.every((value) => value >= -0.0005 && value <= 1.0005))
      return hexOf(
        rgb.map(
          (value) => 255 * encoded(Math.min(Math.max(value, 0), 1)),
        ) as Rgb,
      )
    c *= 0.985
  }
}

/** The first color as far from all of those under it as it has to be, on the way to white or black */
function apart(hex: string, under: string[], least: number, up: boolean) {
  const from = oklch(hex)
  let { l } = from
  let found = hex
  while (
    under.some((color) => contrast(found, color) < least) &&
    (up ? l < 1 : l > 0)
  ) {
    l = Math.min(Math.max(l + (up ? 0.004 : -0.004), 0), 1)
    found = toned(from, l)
  }
  return found
}

/** A color under the mouse, and as it is pressed: darker, or lighter where text on it would not be read or it is dark already */
function states(solid: string, on: string): [string, string] {
  const from = oklch(solid)
  const by = (hover: number, pressed: number): [string, string] => [
    toned(from, Math.min(Math.max(from.l + hover, 0), 1)),
    toned(from, Math.min(Math.max(from.l + pressed, 0), 1)),
  ]
  if (on === WHITE)
    return from.l < 0.42
      ? [
          toned(from, Math.max(from.l + 0.07, 0.26)),
          toned(from, Math.max(from.l + 0.13, 0.32)),
        ]
      : by(-0.07, -0.13)
  const darker = by(-0.05, -0.09)
  return contrast(BLACK, darker[1]) < 4.5 ? by(0.05, 0.09) : darker
}

export interface Shades {
  solid: string
  hover: string
  pressed: string
  /** Text and marks on it */
  on: string
  /** As text, which is read on all it is on */
  text: string
  /** As a thin line */
  line: string
  selected: string
  range: string
}

export function shadesOf(
  { primary, on: wanted }: ExampleColor,
  dark: boolean,
): Shades {
  const under = dark ? DARK : LIGHT
  const surface = under[0]!
  const solid = apart(primary, under, dark ? 1.5 : 1.3, dark)
  const on =
    wanted === 'auto'
      ? contrast(solid, WHITE) >= 4.5
        ? WHITE
        : BLACK
      : wanted === 'white'
        ? WHITE
        : BLACK
  const [hover, pressed] = states(solid, on)
  const selected = mixed(solid, surface, dark ? 0.22 : 0.06)
  const range = mixed(solid, surface, dark ? 0.28 : 0.12)
  return {
    solid,
    hover,
    pressed,
    on,
    text: apart(primary, [surface, selected, range], 4.5, dark),
    line: apart(primary, [surface], 3, dark),
    selected,
    range,
  }
}

const isFirstPrimary = ({ primary }: ExampleColor) =>
  primary.toUpperCase() === FIRST.primary

export const isFirst = (color: ExampleColor) =>
  isFirstPrimary(color) && color.on === FIRST.on

/** The variables the examples take their colors from. Without any they have their own */
export function exampleVars(color: ExampleColor): Record<string, string> {
  if (isFirst(color)) return {}
  const [light, dark] = [shadesOf(color, false), shadesOf(color, true)]
  const both = (of: keyof Shades) => `light-dark(${light[of]},${dark[of]})`
  const own = {
    '--exampleActive': both('pressed'),
    '--exampleHover': both('hover'),
    '--exampleOn': both('on'),
  }
  // Its other shades are those it was designed with
  if (isFirstPrimary(color)) return own
  return {
    ...own,
    '--exampleBg': `light-dark(${light.selected},color-mix(in srgb,${dark.solid} 22%,transparent))`,
    '--exampleLine': both('line'),
    '--examplePrimary': both('solid'),
    '--exampleRange': `light-dark(${light.range},color-mix(in srgb,${dark.solid} 28%,transparent))`,
    '--exampleText': both('text'),
  }
}
