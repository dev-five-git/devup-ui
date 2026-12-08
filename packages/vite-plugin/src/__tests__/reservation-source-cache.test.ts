import * as fs from 'node:fs'
import { join, resolve } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { expect, it, spyOn } from 'bun:test'

import {
  fixture,
  STYLE,
} from '../../../plugin-utils/src/__tests__/reservation-fixture'
import { createViteReservation } from '../reservation'

const wasm: utils.DevupCompiler & utils.ReservationEngine =
  utils.loadCompiler('wasm')

/** The cache `readSource` reads through now, as plugin-utils keeps it */
const activeSourceCache = () =>
  (globalThis as { __devupSourceCache?: utils.SourceCache }).__devupSourceCache

function reservation(
  root: string,
  reading?: <T>(scan: () => T) => T,
): ReturnType<typeof createViteReservation> {
  const slots = createViteReservation(wasm, {
    package: '@devup-ui/react',
    include: [],
    importAliases: {},
    singleCss: true,
    cssDir: join(root, 'df/css'),
    distDir: join(root, 'df'),
    reading,
  })
  slots.configure({ root })
  return slots
}

it('reads each source once per reservation, from a fresh cache each time', async () => {
  // Given: a source the extraction resolves an import into
  using project = fixture()
  project.write('src/A.tsx', `${STYLE}; import { tone } from './tone'`)
  project.write('src/tone.ts', 'export const tone = 1')
  const caches: (utils.SourceCache | undefined)[] = []
  let resolver: Parameters<typeof wasm.setModuleResolver>[0] = null
  using setResolver = spyOn(wasm, 'setModuleResolver').mockImplementation(
    (next) => {
      resolver = next
    },
  )
  using reserve = spyOn(wasm, 'reserveClassSlots').mockImplementation(() => {
    caches.push(activeSourceCache())
    resolver?.('./tone', join(project.root, 'src/A.tsx'))
  })
  using read = spyOn(fs, 'readFileSync')
  const slots = reservation(project.root)
  // When
  await slots.reserve()
  slots.invalidate()
  await slots.reserve()
  // Then: the discovery and the extraction read tone.ts once per reservation
  const tone = resolve(project.root, 'src/tone.ts')
  const reads = read.mock.calls.filter(
    ([path]) => resolve(String(path)) === tone,
  )
  expect(setResolver).toHaveBeenCalled()
  expect(reserve).toHaveBeenCalledTimes(2)
  expect(reads).toHaveLength(2)
  expect(caches[0]).toBeInstanceOf(Map)
  expect(caches[1]).toBeInstanceOf(Map)
  expect(caches[1]).not.toBe(caches[0])
  expect(activeSourceCache()).toBeUndefined()
})

it('reads through the cache of the one-shot build it runs in', async () => {
  using project = fixture()
  project.write('src/A.tsx', STYLE)
  const build: utils.SourceCache = new Map()
  const caches: (utils.SourceCache | undefined)[] = []
  using reserve = spyOn(wasm, 'reserveClassSlots').mockImplementation(() => {
    caches.push(activeSourceCache())
  })
  const slots = reservation(project.root, (scan) =>
    utils.withSourceCache(scan, build),
  )
  await slots.reserve()
  expect(reserve).toHaveBeenCalledTimes(1)
  expect(caches).toEqual([build])
})
