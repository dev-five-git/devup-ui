import * as native from '@devup-ui/binding'
import * as wasm from '@devup-ui/wasm'
import { describe, expect, it } from 'bun:test'

import type { DevupCompiler } from '../compiler-types'

const rows: [string, string, string][] = Array.from(
  { length: 12 },
  (_, index) => [
    `src/view${index}.tsx`,
    `import {Box} from '@devup-ui/react'; export const view=<Box p={${index}} m={${index % 3}}/>;`,
    'df',
  ],
)

/** What a batch at `threads` gives: each source's code and the class map. */
function extract(compiler: DevupCompiler, threads?: number | null) {
  const extractBatch = compiler.extractBatch
  if (!extractBatch) throw new Error('the engine has no extractBatch')
  compiler.resetStateForTesting()
  try {
    const codes = extractBatch(
      rows,
      '@devup-ui/react',
      false,
      false,
      false,
      {},
      false,
      threads,
    ).map((output) => {
      if (output instanceof Error) return output.message
      using taken = output
      return taken.code
    })
    return { codes, classes: compiler.exportClassMap() }
  } finally {
    compiler.resetStateForTesting()
  }
}

describe('extractBatch thread counts', () => {
  for (const [name, compiler] of [
    ['native', native as DevupCompiler],
    ['wasm', wasm as DevupCompiler],
  ] as const) {
    it(`${name} extracts alike for any requested count`, () => {
      // Given: the outputs with the default count
      const expected = extract(compiler)
      expect(expected.codes.every((code) => code.includes('className='))).toBe(
        true,
      )

      // When / Then: a count of 1 to 8, one past 8, or no whole count from 1
      // up neither fails nor changes the outputs
      for (const threads of [
        null,
        1,
        2,
        8,
        64,
        2 ** 32 + 1,
        0,
        -1,
        2.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
      ])
        expect(extract(compiler, threads)).toEqual(expected)
    })
  }
})
