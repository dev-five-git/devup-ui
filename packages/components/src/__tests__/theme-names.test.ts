import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

const root = join(import.meta.dir, '../components')
const theme = JSON.parse(
  readFileSync(join(import.meta.dir, '../../devup.json'), 'utf8'),
).theme.colors.light

/** Names of colors that components take, and the color of the theme each stands for */
const names: Record<string, string> = {
  base10: 'negative10',
  dateActive: 'secondary',
  headerActive: 'secondary',
  inputBackground: 'inputBg',
  inputDisabledBackground: 'inputDisabledBg',
  menuPressed: 'secondary',
  primaryBackground: 'primaryBg',
  selectedBackground: 'secondary',
}
const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.tsx?$/.test(file) && !/__tests__|stories/.test(file),
)

describe('colors of components', () => {
  it.each(Object.entries(names))(
    '%s follows %s of the theme',
    (name, color) => {
      expect(theme).toHaveProperty(color)
      const uses = files.flatMap((file) =>
        [
          ...readFileSync(join(root, file), 'utf8').matchAll(
            new RegExp(`var\\(--${name}\\b[^)]{0,40}`, 'g'),
          ),
        ].map(([use]) => use.replace(/\s+/g, ' ')),
      )
      expect(uses.length).toBeGreaterThan(0)
      expect(
        uses.filter((use) => !use.startsWith(`var(--${name}, var(--${color},`)),
      ).toEqual([])
    },
  )
})
