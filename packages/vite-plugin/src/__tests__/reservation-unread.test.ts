import { EventEmitter } from 'node:events'
import { rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it, mock, spyOn } from 'bun:test'

import {
  fixture,
  STYLE,
} from '../../../plugin-utils/src/__tests__/reservation-fixture'
import { createViteReservation, readKey, recordReads } from '../reservation'
import { createServerWatch } from '../server-watch'

const wasm: utils.DevupCompiler & utils.ReservationEngine =
  utils.loadCompiler('wasm')

function reservation(root: string, relevant?: (file: string) => boolean) {
  const slots = createViteReservation(wasm, {
    package: '@devup-ui/react',
    include: [],
    importAliases: {},
    singleCss: true,
    cssDir: join(root, 'df/css'),
    distDir: join(root, 'df'),
    relevant,
  })
  slots.configure({ root })
  return slots
}

/** A project with one source under `src` and a generated file outside it */
function project() {
  const files = fixture()
  files.write('src/A.tsx', `${STYLE}; import '../outside/tone'`)
  files.write('outside/tone.ts', 'export const tone = 1')
  files.write('.next/types/routes.d.ts', 'export type Routes = "/"')
  return files
}

describe('readKey', () => {
  it('names a file by its absolute path in one case', () => {
    expect(readKey('/App/Src/Tone.ts')).toBe(readKey('/app/src/tone.ts'))
    expect(readKey('/app/src/tone.ts')).toBe(
      resolve('/app/src/tone.ts').toLowerCase(),
    )
  })
})

describe('recordReads', () => {
  it('adds the path of every module it resolves to', () => {
    const read = new Set<string>()
    const module = { path: '/app/src/tone.ts', code: '' }
    const resolver = recordReads((specifier) => {
      return specifier === './tone' ? module : undefined
    }, read)
    expect(resolver('./tone', '/app/src/a.ts')).toBe(module)
    expect(resolver('./missing', '/app/src/a.ts')).toBeUndefined()
    expect([...read]).toEqual([readKey('/app/src/tone.ts')])
  })
})

describe('a changed file the reservation did not read', () => {
  it('leaves the settled reservation as it is', async () => {
    // Given
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    const revision = slots.revision
    // When
    const generated = join(files.root, '.next/types/routes.d.ts')
    slots.invalidate(generated, 1, 'update')
    slots.invalidate(generated, undefined, 'update')
    await slots.reserve()
    // Then
    expect(slots.revision).toBe(revision)
    expect(passes).toHaveBeenCalledTimes(1)
  })

  it.each(['create', 'delete', undefined] as const)(
    'reserves again once it is %s, which can change what imports resolve to',
    async (event) => {
      using files = project()
      using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
        () => {},
      )
      using passes = spyOn(wasm, 'setModuleResolver')
      const slots = reservation(files.root)
      await slots.reserve()
      slots.invalidate(join(files.root, '.next/types/routes.d.ts'), 1, event)
      await slots.reserve()
      expect(passes).toHaveBeenCalledTimes(2)
    },
  )

  it('reserves again before the first reservation settles', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    const revision = slots.revision
    slots.invalidate(join(files.root, '.next/types/routes.d.ts'), 1, 'update')
    expect(slots.revision).toBe(revision + 1)
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(1)
  })

  it('reserves again while a reservation is still to run', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    files.write('src/A.tsx', `${STYLE}; import '../outside/tone'; 1`)
    slots.invalidate(join(files.root, 'src/A.tsx'), 1, 'update')
    const revision = slots.revision
    slots.invalidate(join(files.root, '.next/types/routes.d.ts'), 2, 'update')
    expect(slots.revision).toBe(revision + 1)
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(2)
  })

  it('reserves again once a file the plugin calls relevant changes', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const generated = join(files.root, '.next/types/routes.d.ts')
    const slots = reservation(files.root, (file) => file === generated)
    await slots.reserve()
    slots.invalidate(generated, 1, 'update')
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(2)
  })
})

describe('a changed file the reservation read', () => {
  it.each(['src/A.tsx', 'outside/tone.ts', 'tsconfig.json'])(
    'reserves %s again',
    async (file) => {
      using files = project()
      using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
        () => {},
      )
      using passes = spyOn(wasm, 'setModuleResolver')
      const slots = reservation(files.root)
      await slots.reserve()
      files.write(file, '{}')
      slots.invalidate(join(files.root, file), 1, 'update')
      await slots.reserve()
      expect(passes).toHaveBeenCalledTimes(2)
    },
  )

  it('reserves a file again whatever case its change names it in', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    slots.invalidate(join(files.root, 'OUTSIDE/Tone.ts'), 1, 'update')
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(2)
  })

  it('reserves a module only the extraction resolved again', async () => {
    // Given: the engine resolves a module the discovery never reached
    using files = project()
    files.write('elsewhere/deep.ts', 'export const deep = 1')
    const deep = join(files.root, 'elsewhere/deep.ts')
    let resolver: Parameters<typeof wasm.setModuleResolver>[0] = null
    using setResolver = spyOn(wasm, 'setModuleResolver').mockImplementation(
      (next) => {
        resolver = next
      },
    )
    using reserve = spyOn(wasm, 'reserveClassSlots').mockImplementation(() => {
      resolver?.('../elsewhere/deep', join(files.root, 'src/A.tsx'))
    })
    const slots = reservation(files.root)
    await slots.reserve()
    // When
    slots.invalidate(deep, 1, 'update')
    await slots.reserve()
    // Then
    expect(setResolver).toHaveBeenCalledTimes(2)
    expect(reserve).toHaveBeenCalled()
  })
})

describe('a file that holds the code the reservation read', () => {
  it('leaves the settled reservation as it is when the dev server reports it once more', async () => {
    // Given: the watcher reported the change and the reservation read it
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    const source = join(files.root, 'src/A.tsx')
    files.write('src/A.tsx', `${STYLE}; import '../outside/tone'; 1`)
    slots.invalidate(source, undefined, 'update')
    await slots.reserve()
    const revision = slots.revision
    // When: the update hook reports the same change
    slots.invalidate(source, 1, 'update')
    await slots.reserve()
    // Then
    expect(slots.revision).toBe(revision)
    expect(passes).toHaveBeenCalledTimes(2)
  })

  it('reserves again once the file changes after the reservation read it', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    files.write('src/A.tsx', `${STYLE}; import '../outside/tone'; 1`)
    slots.invalidate(join(files.root, 'src/A.tsx'), 1, 'update')
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(2)
  })

  it('reserves again once the file can no longer be read', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    await slots.reserve()
    const source = join(files.root, 'src/A.tsx')
    rmSync(source)
    slots.invalidate(source, 1, 'update')
    await slots.reserve()
    expect(passes).toHaveBeenCalledTimes(2)
  })
})

describe('server watch events', () => {
  it('tells a change from a created or deleted file', async () => {
    using files = project()
    using _engine = spyOn(wasm, 'reserveClassSlots').mockImplementation(
      () => {},
    )
    using passes = spyOn(wasm, 'setModuleResolver')
    const slots = reservation(files.root)
    const watcher = Object.assign(new EventEmitter(), { add: mock() })
    const watching = createServerWatch(watcher, slots, () => {})
    try {
      await slots.reserve()
      const generated = join(files.root, '.next/types/routes.d.ts')
      watcher.emit('all', 'change', generated)
      await slots.reserve()
      expect(passes).toHaveBeenCalledTimes(1)
      watcher.emit('all', 'add', generated)
      await slots.reserve()
      expect(passes).toHaveBeenCalledTimes(2)
      watcher.emit('all', 'unlink', generated)
      await slots.reserve()
      expect(passes).toHaveBeenCalledTimes(3)
    } finally {
      watching.close()
    }
  })
})
