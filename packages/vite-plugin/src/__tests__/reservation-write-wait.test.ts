import { join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { expect, it, spyOn } from 'bun:test'

import {
  fixture,
  STYLE,
} from '../../../plugin-utils/src/__tests__/reservation-fixture'
import { createViteReservation } from '../reservation'

const wasm: utils.DevupCompiler & utils.ReservationEngine =
  utils.loadCompiler('wasm')

/** A reservation of `root` that counts the times its plan changes */
function reservation(root: string) {
  const changes = { count: 0 }
  const slots = createViteReservation(wasm, {
    package: '@devup-ui/react',
    include: [],
    importAliases: {},
    singleCss: true,
    cssDir: join(root, 'df/css'),
    distDir: join(root, 'df'),
    restructure() {
      changes.count++
      return undefined
    },
  })
  slots.configure({ root })
  return { slots, changes }
}

const NEXT = `${STYLE}; export const B=()=> <Box color='blue' />;`

it('waits for a file read between being truncated and written', async () => {
  // Given
  using files = fixture()
  files.write('src/A.tsx', STYLE)
  using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(() => {})
  const { slots, changes } = reservation(files.root)
  await slots.reserve()
  const planned = changes.count
  const file = join(files.root, 'src/A.tsx')
  // When: the watcher reports the file truncated, and the write lands later
  files.write('src/A.tsx', '')
  slots.invalidate(file, undefined, 'update')
  const reserved = slots.reserve()
  setTimeout(() => files.write('src/A.tsx', NEXT), 25)
  await reserved
  // Then: the plan never saw the empty file
  expect(changes.count).toBe(planned)
  expect(slots.source(file)).toBe(NEXT)
})

it('plans from a file that stays empty once it waited', async () => {
  // Given
  using files = fixture()
  files.write('src/A.tsx', STYLE)
  using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(() => {})
  const { slots, changes } = reservation(files.root)
  await slots.reserve()
  const planned = changes.count
  const file = join(files.root, 'src/A.tsx')
  // When
  files.write('src/A.tsx', '')
  slots.invalidate(file, undefined, 'update')
  await slots.reserve()
  // Then
  expect(changes.count).toBe(planned + 1)
  expect(slots.source(file)).toBe('')
})
