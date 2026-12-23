import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'

import * as icons from '../icons'

describe('icons', () => {
  it.each(Object.entries(icons))('%s has all of its shapes', (_, Icon) => {
    const { container } = render(<Icon />)
    const shapes = [...container.querySelector('svg')!.children]
    expect(shapes.length).toBeGreaterThan(0)
    // Where it is drawn, or how: one without either is not seen
    for (const { attributes, localName } of shapes)
      expect(attributes.length).toBeGreaterThanOrEqual(
        { circle: 3, line: 4, path: 1, rect: 4 }[localName]!,
      )
  })

  it.each([undefined, 16, 20, 24] as const)(
    'has a line of 1.5px in one of %p',
    (size) => {
      const { container } = render(<icons.IconCheck size={size} />)
      const svg = container.querySelector('svg')!
      const width = Number(svg.getAttribute('width'))
      expect(width).toBe(size ?? 16)
      expect((Number(svg.getAttribute('stroke-width')) * width) / 24).toBe(1.5)
    },
  )
})
