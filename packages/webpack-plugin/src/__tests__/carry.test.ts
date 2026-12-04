import * as pluginUtils from '@devup-ui/plugin-utils'
import { describe, expect, it, spyOn } from 'bun:test'

import {
  dropCarry,
  type EngineCarry,
  keepCarry,
  recordResolutions,
  type ResolutionLog,
  resolvesAlike,
  sameInputs,
  spoilCarry,
  takeableCarry,
} from '../carry'

function createCarry(): EngineCarry {
  return {
    settings: '[]',
    inputs: [],
    plan: '[]',
    resolutions: new Map(),
    selections: undefined,
    reservedIds: [],
  }
}

describe('engine carry', () => {
  it('is takeable only once its build ended and while no other build runs', () => {
    // Given
    const engine = {}
    const carry = createCarry()
    using ownership = spyOn(pluginUtils, 'getBuildOwnership').mockReturnValue({
      running: 1,
      generation: 7,
    })
    keepCarry(engine, carry)
    // When / Then: its build still runs
    expect(takeableCarry(engine)).toBeUndefined()
    // Left as the build that ended last
    carry.generation = 8
    ownership.mockReturnValue({ running: 0, generation: 8 })
    expect(takeableCarry(engine)).toBe(carry)
    // Another build runs
    ownership.mockReturnValue({ running: 1, generation: 9 })
    expect(takeableCarry(engine)).toBeUndefined()
    // Another build began and ended since
    ownership.mockReturnValue({ running: 0, generation: 10 })
    expect(takeableCarry(engine)).toBeUndefined()
    carry.generation = 10
    expect(takeableCarry(engine)).toBe(carry)
    dropCarry(engine)
    expect(takeableCarry(engine)).toBeUndefined()
  })

  it('is spoiled for the engine it was kept for', () => {
    // Given
    const engine = {}
    const carry = createCarry()
    // When: nothing is kept yet
    spoilCarry(engine)
    keepCarry(engine, carry)
    expect(carry.spoiled).toBeUndefined()
    spoilCarry({})
    expect(carry.spoiled).toBeUndefined()
    spoilCarry(engine)
    // Then
    expect(carry.spoiled).toBe(true)
  })
})

describe('resolutions', () => {
  const module = (path: string, code = 'export const a = 1') => ({ path, code })

  it('records what each import resolved to, an error included', () => {
    // Given
    const log: ResolutionLog = new Map()
    const failure = new Error('unreadable')
    const resolve = recordResolutions((specifier, importer) => {
      if (specifier === './broken') throw failure
      return specifier === 'missing'
        ? undefined
        : module(`${importer}:${specifier}`)
    }, log)
    // When
    expect(resolve('./a', 'src/A.tsx')).toEqual(module('src/A.tsx:./a'))
    expect(resolve('./a', 'src/A.tsx')).toEqual(module('src/A.tsx:./a'))
    expect(resolve('missing', 'src/A.tsx')).toBeUndefined()
    expect(() => resolve('./broken', 'src/A.tsx')).toThrow(failure)
    // Then: once per import
    expect([...log.values()]).toEqual([
      ['./a', 'src/A.tsx', module('src/A.tsx:./a')],
      ['missing', 'src/A.tsx', undefined],
      ['./broken', 'src/A.tsx', false],
    ])
  })

  it('resolve alike only when every import resolves to the same module, none or an error', () => {
    // Given
    const log: ResolutionLog = new Map()
    const resolved = new Map<string, ReturnType<typeof module> | null>([
      ['./a', module('src/a.ts')],
      ['missing', null],
    ])
    const record = recordResolutions((specifier) => {
      if (specifier === './broken') throw new Error('unreadable')
      return resolved.get(specifier)
    }, log)
    record('./a', 'src/A.tsx')
    record('missing', 'src/A.tsx')
    expect(() => record('./broken', 'src/A.tsx')).toThrow('unreadable')
    const replay = (
      changes: Record<string, ReturnType<typeof module> | null | 'throw'>,
    ) =>
      resolvesAlike((specifier) => {
        const change = changes[specifier]
        if (
          change === 'throw' ||
          (change === undefined && specifier === './broken')
        )
          throw new Error('unreadable')
        return change === undefined ? resolved.get(specifier) : change
      }, log)
    // When / Then
    expect(replay({})).toBe(true)
    expect(replay({ './a': module('src/a.browser.ts') })).toBe(false)
    expect(replay({ './a': module('src/a.ts', 'export const a = 2') })).toBe(
      false,
    )
    expect(replay({ './a': null })).toBe(false)
    expect(replay({ './a': 'throw' })).toBe(false)
    expect(replay({ missing: module('src/missing.ts') })).toBe(false)
    expect(replay({ './broken': module('src/broken.ts') })).toBe(false)
  })
})

describe('inputs', () => {
  const input = (
    physicalPath: string,
    code = 'export {}',
    filename = physicalPath,
  ): pluginUtils.ReservationInput => ({ physicalPath, filename, code })

  it('are the same only file for file, in order', () => {
    const inputs = [input('/p/src/A.tsx'), input('/p/src/B.tsx')]
    expect(sameInputs([...inputs], inputs)).toBe(true)
    expect(sameInputs([], [])).toBe(true)
    expect(sameInputs(inputs.slice(1), inputs)).toBe(false)
    expect(sameInputs([...inputs].reverse(), inputs)).toBe(false)
    expect(
      sameInputs(
        [input('/p/src/A.tsx', 'export const a = 1'), inputs[1]!],
        inputs,
      ),
    ).toBe(false)
    expect(
      sameInputs(
        [input('/p/src/A.tsx', 'export {}', 'src/A.tsx'), inputs[1]!],
        inputs,
      ),
    ).toBe(false)
  })
})
