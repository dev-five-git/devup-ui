import { join, resolve } from 'node:path'

import { collectReservationInputs, loadCompiler } from '@devup-ui/plugin-utils'
import { describe, expect, it } from 'bun:test'

import { fixture } from '../../../plugin-utils/src/__tests__/reservation-fixture'
import { createViteReservation } from '../reservation'
import { planStructureUpdate, type ServedModule } from '../structure-update'

const STYLED = (name: string) =>
  `import { Box } from '@devup-ui/react'\nexport const ${name} = () => <Box color="red" />\n`

/** A project whose entry imports A and lazily loads B; C is imported by nothing */
function project() {
  const files = fixture()
  files.write(
    'src/main.tsx',
    "import { A } from './A'\nexport const lazy = () => import('./B')\nexport const app = A\n",
  )
  files.write('src/A.tsx', STYLED('A'))
  files.write('src/B.tsx', STYLED('B'))
  files.write('src/C.tsx', STYLED('C'))
  files.write('src/util.ts', 'export const label = 1\n')
  return files
}

function inventory(root: string, entries = true) {
  return collectReservationInputs({
    roots: [join(root, 'src')],
    entries: entries ? [{ request: './src/main.tsx', context: root }] : [],
    cwd: root,
    package: '@devup-ui/react',
    importAliases: {},
  })
}

/** What the page was served of `path`, by default its code on disk */
function served(
  root: string,
  path: string,
  module: Partial<ServedModule> = {},
): [string, ServedModule] {
  const file = resolve(root, path)
  return [
    `${file.replaceAll('\\', '/')}${module.inert ? '' : '?v=1'}`,
    {
      file,
      input: module.input ?? 'code',
      read: true,
      output: 'out',
      inert: false,
      ...module,
    },
  ]
}

describe('planStructureUpdate', () => {
  it('extracts the imported modules, then the lazy ones, each in path order', () => {
    using files = project()
    const found = inventory(files.root)
    const code = (path: string) =>
      found.sources.get(resolve(files.root, path).replaceAll('\\', '/'))!
    const modules = ['src/B.tsx', 'src/main.tsx', 'src/A.tsx'].map((path) =>
      served(files.root, path, { input: code(path) }),
    )
    expect(
      planStructureUpdate(modules, found, () => true)?.map(([id]) => id),
    ).toEqual([modules[2]![0], modules[1]![0], modules[0]![0]])
  })

  it('leaves out deleted modules, inert unreached ones and changed files', () => {
    using files = project()
    const found = inventory(files.root)
    expect(
      planStructureUpdate(
        [
          // Deleted
          served(files.root, 'src/Gone.tsx'),
          // Inert and reached by nothing, in the inventory or not
          served(files.root, 'src/util.ts', { inert: true }),
          served(files.root, 'outside.ts', { inert: true }),
          // Changed since it was served: the dev server updates it
          served(files.root, 'src/A.tsx', { input: 'before' }),
        ],
        found,
        (path) => !path.endsWith('Gone.tsx'),
      ),
    ).toEqual([])
  })

  it('cannot tell the page holds what a fresh start would', () => {
    using files = project()
    const found = inventory(files.root)
    const exists = () => true
    // No entry tells what the page loads
    expect(
      planStructureUpdate([], inventory(files.root, false), exists),
    ).toBeUndefined()
    // A styled module no entry reaches, in the inventory or not
    for (const path of ['src/C.tsx', 'outside.tsx'])
      expect(
        planStructureUpdate([served(files.root, path)], found, exists),
      ).toBeUndefined()
    // A module whose code was not the file's when it was served
    expect(
      planStructureUpdate(
        [served(files.root, 'src/A.tsx', { read: false })],
        found,
        exists,
      ),
    ).toBeUndefined()
  })
})

describe('createViteReservation', () => {
  it('is not settled until what a restart runs once it settles is done', async () => {
    // Given: a reservation whose engine restarts once the files change
    using files = project()
    const wasm = loadCompiler('wasm')
    const started = Promise.withResolvers<void>()
    const done = Promise.withResolvers<void>()
    let settled = 0
    const reservation = createViteReservation(wasm, {
      package: '@devup-ui/react',
      include: [],
      importAliases: {},
      singleCss: true,
      cssDir: join(files.root, 'df/css'),
      distDir: join(files.root, 'df'),
      restructure: () => async () => {
        started.resolve()
        await done.promise
        settled++
      },
    })
    reservation.configure({ root: files.root })
    await reservation.reserve()
    // When: a file comes, and the restart runs
    files.write('src/E.tsx', STYLED('E'))
    reservation.invalidate(join(files.root, 'src/E.tsx'), undefined, 'create')
    const first = reservation.reserve()
    await started.promise
    // Then: the reservation found what it reserves, yet waits
    expect(reservation.prepared).toBe(reservation.revision)
    const second = reservation.reserve()
    done.resolve()
    await second
    expect(settled).toBe(1)
    await first
  })
})
