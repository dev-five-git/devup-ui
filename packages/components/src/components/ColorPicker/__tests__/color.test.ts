import { describe, expect, it } from 'bun:test'

import {
  hexOf,
  hslOf,
  hsvOf,
  hsvOfHsl,
  overWhite,
  readCss,
  readHex,
  type Rgba,
  rgbOf,
} from '../color'

const rgb = (r: number, g: number, b: number, a = 1): Rgba => ({ r, g, b, a })

describe('readHex', () => {
  it.each([
    ['774CC5', rgb(119, 76, 197)],
    [' #774cc5 ', rgb(119, 76, 197)],
    ['F00', rgb(255, 0, 0)],
    ['#F008', rgb(255, 0, 0, 136 / 255)],
    ['774CC580', rgb(119, 76, 197, 128 / 255)],
    ['774CC', undefined],
    ['774CCG', undefined],
    ['##F00', undefined],
    ['', undefined],
  ])('reads "%s"', (text, color) => {
    expect(readHex(text)).toEqual(color)
  })
})

describe('hexOf', () => {
  it.each([
    [rgb(119, 76, 197), true, '774CC5'],
    [rgb(119, 76, 197, 0.5), true, '774CC580'],
    [rgb(119, 76, 197, 0.5), false, '774CC5'],
    [rgb(0, 10, 0, 0), true, '000A0000'],
    [rgb(0, 0, 0, 0.999), true, '000000'],
  ])('writes %p with alpha %p as %s', (color, alpha, text) => {
    expect(hexOf(color, alpha)).toBe(text)
  })
})

describe('overWhite', () => {
  it.each([
    [rgb(119, 76, 197), '#774CC5'],
    [rgb(119, 76, 197, 0), '#FFFFFF'],
    [rgb(0, 0, 0, 0.5), '#808080'],
  ])('looks through %p', (color, code) => {
    expect(overWhite(color)).toBe(code)
  })
})

describe('readCss', () => {
  it.each([
    ['rgb(119, 76, 197)', '#774CC5'],
    ['rgba(119, 76, 197, 0.5)', '#774CC5'],
    ['rgb(119 76 197)', '#774CC5'],
    ['#774cc5', '#774CC5'],
    ['color(srgb 1 0 0)', undefined],
    ['', undefined],
  ])('reads "%s"', (text, code) => {
    expect(readCss(text)).toBe(code)
  })
})

describe('hues', () => {
  it.each([
    ['red', rgb(255, 0, 0), { h: 0, s: 1, v: 1 }, { h: 0, s: 100, l: 50 }],
    [
      'yellow',
      rgb(255, 255, 0),
      { h: 60, s: 1, v: 1 },
      { h: 60, s: 100, l: 50 },
    ],
    [
      'green',
      rgb(0, 255, 0),
      { h: 120, s: 1, v: 1 },
      { h: 120, s: 100, l: 50 },
    ],
    ['blue', rgb(0, 0, 255), { h: 240, s: 1, v: 1 }, { h: 240, s: 100, l: 50 }],
    [
      'rose',
      rgb(255, 0, 128),
      { h: 329.88, s: 1, v: 1 },
      { h: 330, s: 100, l: 50 },
    ],
    ['white', rgb(255, 255, 255), { h: 0, s: 0, v: 1 }, { h: 0, s: 0, l: 100 }],
    ['black', rgb(0, 0, 0), { h: 0, s: 0, v: 0 }, { h: 0, s: 0, l: 0 }],
    [
      'violet',
      rgb(119, 76, 197),
      { h: 261.32, s: 0.614, v: 0.773 },
      { h: 261, s: 51, l: 54 },
    ],
  ])('of %s', (_, color, hsv, hsl) => {
    const found = hsvOf(color)
    expect(found.h).toBeCloseTo(hsv.h, 1)
    expect(found.s).toBeCloseTo(hsv.s, 2)
    expect(found.v).toBeCloseTo(hsv.v, 2)
    expect(hslOf(found)).toEqual(hsl)
    expect(rgbOf(found)).toEqual(color)
  })

  it('come back as they were from every sixteenth color', () => {
    for (let code = 0; code < 0x1000; code++) {
      const text = code.toString(16).padStart(3, '0').toUpperCase()
      const color = readHex(text)!
      expect(hexOf(rgbOf(hsvOf(color)))).toBe(text.replace(/./g, '$&$&'))
    }
  })

  it('stay for a color that has none', () => {
    const near = { h: 200, s: 0.4, v: 0.5, a: 1 }
    expect(hsvOf(rgb(128, 128, 128), near)).toMatchObject({ h: 200, s: 0 })
    expect(hsvOf(rgb(0, 0, 0), near)).toMatchObject({ h: 200, s: 0.4, v: 0 })
  })
})

describe('hsvOfHsl', () => {
  const near = { h: 200, s: 0.4, v: 0.5, a: 0.5 }
  it.each([
    [{ h: 0, s: 100, l: 50 }, 'FF000080'],
    [{ h: 360, s: 100, l: 50 }, 'FF000080'],
    [{ h: 120, s: 100, l: 25 }, '00800080'],
    [{ h: 999, s: 999, l: 999 }, 'FFFFFF80'],
    [{ h: 0, s: 0, l: 50 }, '80808080'],
    [{ h: 30, s: 50, l: 0 }, '00000080'],
  ])('%p is %s', (hsl, text) => {
    expect(hexOf(rgbOf(hsvOfHsl(hsl, near)), true)).toBe(text)
  })

  it('keeps the saturation of black', () => {
    expect(hsvOfHsl({ h: 30, s: 50, l: 0 }, near).s).toBe(0.4)
  })
})
