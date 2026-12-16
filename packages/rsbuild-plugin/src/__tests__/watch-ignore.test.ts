import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { DevupUI } from '../plugin'
import { ignoreToo, ownSheets } from '../watch-ignore'

// `rsbuild dev` writes the stylesheets it serves while it compiles and builds
// them again in the same compilation; its watcher ignores those writes, or
// every edit would compile twice

describe('ownSheets', () => {
  it('matches the per-file stylesheets of the directory under either separator', () => {
    const sheets = ownSheets('C:\\app\\df\\devup-ui', false)
    expect(sheets.test('C:\\app\\df\\devup-ui\\devup-ui-0.css')).toBe(true)
    expect(sheets.test('C:/app/df/devup-ui/devup-ui-12.css')).toBe(true)
    expect(sheets.test('C:/app/df/devup-ui/devup-ui.css')).toBe(false)
    expect(sheets.test('C:/app/df/devup-ui/devup-ui-0.css.map')).toBe(false)
    expect(sheets.test('C:/app/df/devup-ui/devup-ui-a.css')).toBe(false)
    expect(sheets.test('C:/other/df/devup-ui/devup-ui-0.css')).toBe(false)
    expect(sheets.test('C:/app/src/devup-ui-0.css')).toBe(false)
  })

  it('matches the shared base too when asked', () => {
    const sheets = ownSheets('/app/df/devup-ui', true)
    expect(sheets.test('/app/df/devup-ui/devup-ui.css')).toBe(true)
    expect(sheets.test('/app/df/devup-ui/devup-ui-3.css')).toBe(true)
    expect(sheets.test('/app/df/devup-ui/theme.css')).toBe(false)
  })

  it('takes the characters of the directory literally', () => {
    const sheets = ownSheets('/a (1)/df+[x]/devup-ui', false)
    expect(sheets.test('/a (1)/df+[x]/devup-ui/devup-ui-0.css')).toBe(true)
    expect(sheets.test('/a 1/dfx/devup-ui/devup-ui-0.css')).toBe(false)
  })
})

describe('ignoreToo', () => {
  const sheets = ownSheets('/app/df/devup-ui', false)
  const sheet = '/app/df/devup-ui/devup-ui-0.css'

  it("keeps Rspack's default when nothing is ignored yet", () => {
    const ignored = ignoreToo(undefined, sheets)
    expect(ignored).toBeInstanceOf(RegExp)
    const test = (path: string) => (ignored as RegExp).test(path)
    expect(test(sheet)).toBe(true)
    expect(test('/app/node_modules/react/index.js')).toBe(true)
    expect(test('C:\\app\\.git\\HEAD')).toBe(true)
    expect(test('/app/src/App.tsx')).toBe(false)
  })

  it('adds to a regular expression without its global or sticky flag', () => {
    const ignored = ignoreToo(/LEGACY/giy, sheets) as RegExp
    expect(ignored.flags).toBe('i')
    // The same answer however often a path is tested
    for (let i = 0; i < 3; i++) {
      expect(ignored.test('/app/legacy/a.js')).toBe(true)
      expect(ignored.test(sheet)).toBe(true)
    }
    expect(ignored.test('/app/node_modules/a.js')).toBe(false)
  })

  it('adds to a function', () => {
    const ignored = ignoreToo(
      (path: string) => path.includes('legacy'),
      sheets,
    ) as (path: string) => boolean
    expect(ignored('/app/legacy/a.js')).toBe(true)
    expect(ignored(sheet)).toBe(true)
    expect(ignored('/app/src/App.tsx')).toBe(false)
  })

  it('keeps globs as they are', () => {
    expect(ignoreToo('**/legacy', sheets)).toBe('**/legacy')
    const globs = ['**/legacy', '**/old']
    expect(ignoreToo(globs, sheets)).toBe(globs)
  })
})

describe('the watch of rsbuild dev', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'devup-rsbuild-watch-ignore-'))
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(root, 'devup.json'), '{}')
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  type Ignored = RegExp | ((path: string) => boolean) | string | string[]
  interface Compiler {
    options: {
      entry: object
      context: string
      watchOptions?: { aggregateTimeout?: number; ignored?: Ignored }
    }
    hooks: Record<string, unknown>
    rspack: object
  }

  /** The compilers of the environments after the plugin applied to them */
  async function compilers(
    action: string,
    environments: string[],
    watchOptions?: Compiler['options']['watchOptions'],
  ) {
    const rspackConfigs: ((
      config: { plugins?: { apply(compiler: object): void }[] },
      utils: { environment: { name: string; entry: object } },
    ) => void)[] = []
    await DevupUI({
      engine: 'wasm',
      distDir: join(root, 'df'),
      cssDir: join(root, 'df', 'devup-ui'),
      devupFile: join(root, 'devup.json'),
    }).setup({
      context: { rootPath: root, action },
      onCloseBuild() {},
      modifyRspackConfig: (fn: (typeof rspackConfigs)[number]) =>
        rspackConfigs.push(fn),
      onBeforeBuild() {},
      modifyRsbuildConfig() {},
      transform() {},
    } as unknown as Parameters<ReturnType<typeof DevupUI>['setup']>[0])
    const hook = { tap() {}, tapPromise() {} }
    // Rsbuild modifies the config of every environment, then creates the
    // compilers
    const configs = environments.map((name) => {
      const config: { plugins?: { apply(compiler: object): void }[] } = {}
      rspackConfigs[1]!(config, { environment: { name, entry: {} } })
      return config
    })
    return configs.map((config) => {
      const compiler: Compiler = {
        options: {
          entry: {},
          context: root,
          ...(watchOptions && { watchOptions }),
        },
        hooks: new Proxy({}, { get: () => hook }),
        rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
      }
      for (const plugin of config.plugins ?? []) plugin.apply(compiler)
      return compiler
    })
  }

  const sheet = (name: string) => join(root, 'df', 'devup-ui', name)

  it('ignores the stylesheets the dev server writes, the shared base with one environment', async () => {
    const [web] = await compilers('dev', ['web'], { aggregateTimeout: 7 })
    const ignored = web!.options.watchOptions!.ignored as RegExp
    expect(web!.options.watchOptions!.aggregateTimeout).toBe(7)
    expect(ignored.test(sheet('devup-ui-0.css'))).toBe(true)
    expect(ignored.test(sheet('devup-ui.css'))).toBe(true)
    expect(ignored.test(join(root, 'src', 'App.tsx'))).toBe(false)
    expect(ignored.test(join(root, 'node_modules', 'a.js'))).toBe(true)
  })

  it('watches the shared base another environment may change', async () => {
    for (const compiler of await compilers('dev', ['web', 'node'])) {
      const ignored = compiler.options.watchOptions!.ignored as RegExp
      expect(ignored.test(sheet('devup-ui-0.css'))).toBe(true)
      expect(ignored.test(sheet('devup-ui.css'))).toBe(false)
    }
  })

  it('leaves the watch of a build as it was', async () => {
    const [web] = await compilers('build', ['web'])
    expect(web!.options.watchOptions).toBeUndefined()
  })
})
