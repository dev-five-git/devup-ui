import { describe, expect, it } from 'bun:test'

import { settle } from '../../e2e/binding/native-coverage/settle.mjs'

/** A report on one file, whose lines are given with their hits */
function report(lines: [number, number][]) {
  const hits = lines
    .map(([number, count]) => `<line number="${number}" hits="${count}"/>`)
    .join('')
  return `<?xml version="1.0"?><coverage lines-covered="0" lines-valid="${lines.length}" line-rate="0.5" version="1.9"><packages><package name="a" line-rate="0.5" branch-rate="0"><classes><class name="a" filename="a.rs" line-rate="0.5" branch-rate="0"><methods/><lines>${hits}</lines></class></classes></package></packages></coverage>`
}

const settled = (source: string, lines: [number, number][]) =>
  settle(report(lines), () => source)

describe('settle', () => {
  it('counts the head of a block whose inside runs', () => {
    const { uncovered, xml } = settled(
      'match a {\n    B => {\n        // why\n        c();\n    }\n}',
      [
        [1, 3],
        [2, 0],
        [4, 2],
      ],
    )
    expect(uncovered).toEqual([])
    expect(xml).toContain('<line number="2" hits="2"/>')
    expect(xml).toContain('lines-covered="3" lines-valid="3" line-rate="1"')
    expect(xml).not.toContain('line-rate="0.5"')
  })

  it('counts heads in heads', () => {
    const { uncovered } = settled('B => {\n    C => D(\n        e,', [
      [1, 0],
      [2, 0],
      [3, 1],
    ])
    expect(uncovered).toEqual([])
  })

  it.each([
    [
      'whose inside never runs',
      'B => {\n    c();\n}',
      [
        [1, 0],
        [2, 0],
      ],
      [1, 2],
    ],
    [
      'with nothing recorded inside',
      'B => {\n}\nd();',
      [
        [1, 0],
        [3, 1],
      ],
      [1],
    ],
    ['at the end of the file', 'B => {', [[1, 0]], [1]],
  ] as [string, string, [number, number][], number[]][])(
    'keeps a head %s',
    (_, source, lines, expected) => {
      const { uncovered, xml } = settled(source, lines)
      expect(uncovered.map(({ line }) => line)).toEqual(expected)
      expect(xml).toContain('<line number="1" hits="0"/>')
    },
  )

  it('counts a pattern whose guard is read, and a call the next line follows', () => {
    const { uncovered } = settled(
      'match a {\n    B(c)\n        if c.d() => {}\n}\nlet e = f\n    .collect();\ng();',
      [
        [2, 0],
        [3, 1],
        [6, 0],
        [7, 1],
      ],
    )
    expect(uncovered).toEqual([])
  })

  it.each([
    ['a statement', 'a();\nb();'],
    ['a call ending a block', '    .collect()\n}'],
    ['a pattern without a guard', 'B(c)\n| D(c) => e,'],
  ])('keeps %s that did not run', (_, source) => {
    const { uncovered } = settled(source, [
      [1, 0],
      [2, 1],
    ])
    expect(uncovered).toEqual([
      { file: 'a.rs', line: 1, text: source.split('\n')[0]!.trim() },
    ])
  })
})
