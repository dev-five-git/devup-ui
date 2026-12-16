import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it, mock, spyOn } from 'bun:test'

import { DevupUI } from '../plugin'
import { withHookHandlers } from './hook-handlers'

const wasm = utils.loadCompiler('wasm')
const PKG = '@devup-ui/react'

/** A small deterministic random source, so a failing sequence replays */
function random(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  return {
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
    shuffle: <T>(list: readonly T[]): T[] => {
      const out = [...list]
      for (let index = out.length - 1; index > 0; index--) {
        const other = Math.floor(next() * (index + 1))
        ;[out[index], out[other]] = [out[other]!, out[index]!]
      }
      return out
    },
  }
}
type Rand = ReturnType<typeof random>

type DevPlugin = {
  configResolved(config: object): Promise<void>
  configureServer(server: object): void
  buildStart(this: object): Promise<void>
  transform(
    this: object,
    code: string,
    id: string,
  ): Promise<{ code: string } | undefined>
  watchChange(id: string, change: { event: string }): Promise<void>
  closeBundle(): void
}

function isDevPlugin(value: unknown): value is DevPlugin {
  return (
    typeof value === 'object' &&
    value !== null &&
    [
      'configResolved',
      'configureServer',
      'buildStart',
      'transform',
      'watchChange',
      'closeBundle',
    ].every(
      (hook) => typeof (value as Record<string, unknown>)[hook] === 'function',
    )
  )
}

/** A component of the project: what it imports and how it looks */
type Component = {
  color: string
  pad: number
  /** Components it renders */
  imports: string[]
  /** Components it loads lazily */
  lazy: string[]
  /** Unstyled modules it reads a label from */
  utils: string[]
  /** Whether it imports a hook from a package */
  hook: boolean
  /**
   * Components it loads through `import.meta.glob`, which the page loads
   * but the dev server's discovery does not follow
   */
  globs?: string[]
}

const COLORS = ['red', 'blue', 'green', '#123', 'teal', '$primary']

function componentSource(name: string, component: Component): string {
  return [
    `import { Box } from '${PKG}'`,
    ...(component.hook ? ["import { useState } from 'react'"] : []),
    ...component.imports.map(
      (other) => `import { ${other} } from './${other}'`,
    ),
    ...component.utils.map(
      (util) => `import { label as ${util} } from './${util}'`,
    ),
    ...component.lazy.map(
      (other) => `export const load${other} = () => import('./${other}')`,
    ),
    ...(component.globs ?? []).map(
      (other) =>
        `export const glob${other} = import.meta.glob('./${other}.tsx', { eager: true })`,
    ),
    `export function ${name}() {`,
    `  return <Box bg="${component.color}" p={${component.pad}}>${[
      ...component.imports.map((other) => `<${other} />`),
      ...component.utils.map((util) => `{${util}}`),
    ].join('')}</Box>`,
    '}',
    '',
  ].join('\n')
}

/** The project's files, from its components and unstyled modules */
function sources(
  components: ReadonlyMap<string, Component>,
  utilities: ReadonlyMap<string, string>,
  orphans: ReadonlyMap<string, string>,
): Map<string, string> {
  const files = new Map<string, string>([
    ['src/main.tsx', "import { App } from './App'\nexport const root = App\n"],
  ])
  for (const [name, component] of components)
    files.set(`src/${name}.tsx`, componentSource(name, component))
  for (const [name, label] of utilities)
    files.set(`src/${name}.ts`, `export const label = '${label}'\n`)
  for (const [path, code] of orphans) files.set(path, code)
  return files
}

/** The edits a developer makes, one per step */
function edit(
  rand: Rand,
  components: Map<string, Component>,
  utilities: Map<string, string>,
  orphans: Map<string, string>,
  counter: { next: number },
): string {
  const names = [...components.keys()]
  const nonApp = names.filter((name) => name !== 'App')
  const later = (name: string) => names.filter((other) => other > name)
  const kind = rand.pick([
    'style',
    'style',
    'util',
    'util',
    'hook',
    'hook',
    'add',
    'orphan',
    'unstyled-orphan',
    'drop',
    'delete',
    'rename',
    'lazy',
    'glob',
    'two',
  ] as const)
  const target = components.get(rand.pick(names))!
  switch (kind) {
    case 'style':
      target.color = rand.pick(COLORS)
      break
    case 'util': {
      // Read a label from an unstyled module, new or not, or stop reading one
      if (target.utils.length && rand.int(2)) target.utils.pop()
      else {
        const util =
          utilities.size && rand.int(2)
            ? rand.pick([...utilities.keys()])
            : `u${counter.next++}`
        if (!utilities.has(util)) utilities.set(util, util)
        if (!target.utils.includes(util)) target.utils.push(util)
      }
      break
    }
    case 'hook':
      target.hook = !target.hook
      break
    case 'add': {
      // Rendered by one or two components
      const name = `N${counter.next++}`
      components.set(name, {
        color: rand.pick(COLORS),
        pad: rand.int(8),
        imports: [],
        lazy: [],
        utils: [],
        hook: false,
      })
      for (const importer of new Set([rand.pick(names), rand.pick(names)]))
        components.get(importer)!.imports.push(name)
      break
    }
    case 'orphan':
      orphans.set(
        `src/O${counter.next++}.tsx`,
        `import { Box } from '${PKG}'\nexport const O = () => <Box color="${rand.pick(COLORS)}" />\n`,
      )
      break
    case 'unstyled-orphan':
      orphans.set(`src/x${counter.next++}.ts`, 'export const x = 1\n')
      break
    case 'drop':
      if (target.imports.length) target.imports.shift()
      break
    case 'delete': {
      if (nonApp.length < 3) break
      const gone = rand.pick(nonApp)
      components.delete(gone)
      for (const component of components.values()) {
        component.imports = component.imports.filter((name) => name !== gone)
        component.lazy = component.lazy.filter((name) => name !== gone)
        component.globs = component.globs?.filter((name) => name !== gone)
      }
      break
    }
    case 'rename': {
      if (!nonApp.length) break
      const old = rand.pick(nonApp)
      const name = `R${counter.next++}`
      components.set(name, components.get(old)!)
      components.delete(old)
      for (const component of components.values()) {
        component.imports = component.imports.map((other) =>
          other === old ? name : other,
        )
        component.lazy = component.lazy.map((other) =>
          other === old ? name : other,
        )
        component.globs = component.globs?.map((other) =>
          other === old ? name : other,
        )
      }
      break
    }
    case 'lazy': {
      const name = rand.pick(names)
      const others = later(name).filter(
        (other) => !components.get(name)!.lazy.includes(other),
      )
      if (others.length) components.get(name)!.lazy.push(rand.pick(others))
      break
    }
    case 'glob': {
      // Loaded through a glob instead of an import
      const name = rand.pick(nonApp)
      const importer = [...components.values()].find((component) =>
        component.imports.includes(name),
      )
      if (!importer) break
      importer.imports = importer.imports.filter((other) => other !== name)
      importer.globs = [...(importer.globs ?? []), name]
      break
    }
    case 'two':
      // Two files read a new unstyled module at once
      for (const name of new Set([rand.pick(names), rand.pick(names)])) {
        const util = `u${counter.next++}`
        utilities.set(util, util)
        components.get(name)!.utils.push(util)
      }
      break
  }
  return kind
}

/** The files `path` imports, statically and lazily, as written */
function importsOf(code: string): string[] {
  return [
    ...code.matchAll(/(?:from |import\(|glob\()'\.\/(\w+)(?:\.tsx)?'/g),
  ].map((match) => match[1]!)
}

/** What the page loads: everything the entry reaches, lazy routes rendered */
function reached(root: string): string[] {
  const out = new Set<string>()
  const visit = (path: string) => {
    if (out.has(path)) return
    out.add(path)
    for (const name of importsOf(readFileSync(join(root, path), 'utf8')))
      for (const candidate of [`src/${name}.tsx`, `src/${name}.ts`])
        if (existsSync(join(root, candidate))) visit(candidate)
  }
  visit('src/main.tsx')
  return [...out].sort()
}

/**
 * A Vite dev server around the plugin, on an engine session of its own, and
 * the page it serves: what the page last loaded of each module.
 */
async function devServer(
  root: string,
  singleCss: boolean,
  session: utils.CompilerSession,
  pages = true,
) {
  const plugins = (() => {
    using _compiler = spyOn(utils, 'loadCompiler').mockReturnValue(
      session.compiler,
    )
    return DevupUI({
      engine: 'wasm',
      singleCss,
      distDir: join(root, 'df'),
      cssDir: join(root, 'df/css'),
      devupFile: join(root, 'devup.json'),
    })
  })()
  assert(Array.isArray(plugins))
  const plugin: unknown = withHookHandlers(plugins[0])
  assert(isDevPlugin(plugin))
  const config = { root, command: 'serve' as const }
  await plugin.configResolved(config)
  const watcher = Object.assign(new EventEmitter(), { add() {} })
  const send = mock()
  const invalidateAll = mock()
  // The page tells which modules it evaluated, as the page module does
  const listeners = new Map<string, (data: unknown, page: unknown) => void>()
  const reloadModule = mock(async (_node: { id: string }) => {})
  // A page that tells what it runs applies the updates
  let ready: object | undefined
  const hotSend = mock((payload: { event: string }) => {
    if (payload.event === 'devup-ui:structure-done')
      listeners.get('devup-ui:applied')?.(undefined, ready)
  })
  plugin.configureServer({
    config,
    watcher,
    environments: {
      client: {
        name: 'client',
        config: { ...config, consumer: 'client' },
        moduleGraph: {
          invalidateAll,
          getModulesByFile: () => undefined,
          getModuleById: (id: string) => ({ id, file: id }),
        },
        ...(pages
          ? {
              hot: {
                on: (
                  event: string,
                  listener: (data: unknown, page: unknown) => void,
                ) => listeners.set(event, listener),
                send: hotSend,
              },
              reloadModule,
            }
          : {}),
      },
    },
    ws: { send },
  })
  /** Connect a page, which tells what it runs unless `silent` */
  const connect = (page: object, silent = false) => {
    listeners.get('vite:client:connect')?.(undefined, page)
    if (!silent) {
      ready = page
      listeners.get('devup-ui:hello')?.(undefined, page)
    }
    return () => listeners.get('vite:client:disconnect')?.(undefined, page)
  }
  connect({})
  const context = { environment: { name: 'client' }, addWatchFile() {} }
  const page = new Map<string, string>()
  return {
    plugin,
    page,
    send,
    reloadModule,
    hotSend,
    connect,
    watcher,
    context,
    async load(paths: readonly string[]) {
      for (const path of paths) {
        const id = join(root, path).replaceAll('\\', '/')
        const code = readFileSync(join(root, path), 'utf8')
        const result = await plugin.transform.call(context, code, id)
        page.set(path, result?.code ?? code)
      }
    },
    snapshot(paths: readonly string[]) {
      const sheets = new Set<string>()
      for (const path of paths)
        for (const match of page.get(path)!.matchAll(/devup-ui-(\d+)\.css/g))
          sheets.add(match[1]!)
      return {
        classes: session.compiler.exportClassMap(),
        files: session.compiler.exportFileMap(),
        sheet: session.compiler.exportSheet(),
        css: [null, ...[...sheets].sort().map(Number)].map((sheet) =>
          session.compiler.getCss(sheet, false),
        ),
        // Without the report of each version, which differs between servers
        page: Object.fromEntries(
          paths.map((path) => [
            path,
            page
              .get(path)!
              .replace(/\n;globalThis\.__DEVUP_UI_HMR__[^\n]*\n$/, ''),
          ]),
        ),
      }
    },
  }
}

/**
 * Replay random edits on a dev server and its page. The page follows the
 * server: it loads again on a full reload, and otherwise loads the modules
 * whose files changed and the ones it newly reaches, as Vite's own updates
 * do. After every edit that started the engine again, the page and the
 * engine hold what a fresh start that loads the same page holds.
 */
async function replay(
  seed: number,
  steps: number,
  singleCss: boolean,
  pages: boolean,
) {
  const rand = random(seed)
  const root = join(tmpdir(), `devup-vite-structure-hmr-${process.pid}`)
  rmSync(root, { recursive: true, force: true })
  const components = new Map<string, Component>()
  for (const name of ['App', 'A', 'B', 'C', 'D'])
    components.set(name, {
      color: rand.pick(COLORS),
      pad: rand.int(8),
      imports: [],
      lazy: [],
      utils: [],
      hook: false,
    })
  components.get('App')!.imports.push('A', 'B')
  components.get('A')!.imports.push('C')
  components.get('B')!.lazy.push('D')
  const utilities = new Map<string, string>()
  const orphans = new Map<string, string>()
  const counter = { next: 0 }
  let written = new Map<string, string>()
  const write = () => {
    const next = sources(components, utilities, orphans)
    const changed: [string, string][] = []
    for (const [path, code] of next)
      if (written.get(path) !== code) {
        mkdirSync(dirname(join(root, path)), { recursive: true })
        writeFileSync(join(root, path), code)
        changed.push([path, written.has(path) ? 'change' : 'add'])
      }
    for (const path of written.keys())
      if (!next.has(path)) {
        rmSync(join(root, path))
        changed.push([path, 'unlink'])
      }
    written = next
    return changed
  }
  const outcomes = {
    kept: [] as string[],
    updated: [] as string[],
    reloaded: [] as string[],
  }
  mkdirSync(root, { recursive: true })
  writeFileSync(
    join(root, 'devup.json'),
    JSON.stringify({ theme: { colors: { default: { primary: 'navy' } } } }),
  )
  writeFileSync(
    join(root, 'index.html'),
    '<script type="module" src="/src/main.tsx"></script>',
  )
  write()
  const session = utils.openCompilerSession(wasm)
  const live = await devServer(root, singleCss, session, pages)
  try {
    await live.plugin.buildStart.call(live.context)
    await live.load(rand.shuffle(reached(root)))
    for (let index = 0; index < steps; index++) {
      const kind = edit(rand, components, utilities, orphans, counter)
      using reset = spyOn(wasm, 'resetBuildState')
      live.send.mockClear()
      live.reloadModule.mockClear()
      // Now and then a second page that does not tell what it runs
      const leave = rand.int(6) ? undefined : live.connect({}, true)
      const changed = write()
      // What the watcher and the hooks report of each file
      for (const [path, event] of changed) {
        const file = join(root, path)
        live.watcher.emit('all', event, file)
        if (event === 'unlink')
          await live.plugin.watchChange(file, { event: 'delete' })
      }
      await live.plugin.buildStart.call(live.context)
      const paths = reached(root)
      const reloaded = live.send.mock.calls.some(
        ([payload]) => payload.type === 'full-reload',
      )
      leave?.()
      if (reloaded) live.page.clear()
      // The modules the dev server updates load again
      const updated = live.reloadModule.mock.calls.map(([node]) =>
        relative(root, node.id).replaceAll('\\', '/'),
      )
      await live.load(
        rand.shuffle(
          paths.filter(
            (path) =>
              !live.page.has(path) ||
              updated.includes(path) ||
              changed.some(([changedPath]) => changedPath === path),
          ),
        ),
      )
      if (!reset.mock.calls.length) continue
      if (leave)
        expect({ seed, step: index, updated }).toEqual({
          seed,
          step: index,
          updated: [],
        })
      ;(reloaded
        ? outcomes.reloaded
        : updated.length
          ? outcomes.updated
          : outcomes.kept
      ).push(kind)
      const state = live.snapshot(paths)
      const freshSession = utils.openCompilerSession(wasm)
      const fresh = await devServer(root, singleCss, freshSession)
      try {
        await fresh.plugin.buildStart.call(fresh.context)
        await fresh.load(rand.shuffle(paths))
        expect({ seed, step: index, kind, reloaded, state }).toEqual({
          seed,
          step: index,
          kind,
          reloaded,
          state: fresh.snapshot(paths),
        })
      } finally {
        fresh.plugin.closeBundle()
        freshSession.close()
      }
    }
  } finally {
    live.plugin.closeBundle()
    session.close()
    rmSync(root, { recursive: true, force: true })
  }
  return outcomes
}

describe('dev server after structural changes', () => {
  for (const singleCss of [false, true])
    for (const pages of [true, false])
      it(`keeps the page, updates it or loads it again, as a fresh start holds it (singleCss=${singleCss}, pages tell what they run=${pages})`, async () => {
        const counts = { kept: 0, updated: 0, reloaded: 0 }
        const updated = new Set<string>()
        for (let seed = 1; seed <= 8; seed++) {
          const outcomes = await replay(seed, 14, singleCss, pages)
          counts.kept += outcomes.kept.length
          counts.updated += outcomes.updated.length
          counts.reloaded += outcomes.reloaded.length
          for (const kind of outcomes.updated) updated.add(kind)
        }
        console.info(JSON.stringify({ singleCss, pages, ...counts }))
        // Kept, updated and loaded again, often
        expect(counts.kept).toBeGreaterThan(5)
        expect(counts.reloaded).toBeGreaterThan(pages ? 0 : 5)
        if (pages) {
          expect(counts.updated).toBeGreaterThan(5)
          for (const kind of ['add', 'rename', 'delete'])
            expect({ kind, updated: updated.has(kind) }).toEqual({
              kind,
              updated: true,
            })
        } else expect(counts.updated).toBe(0)
      }, 240_000)
})
