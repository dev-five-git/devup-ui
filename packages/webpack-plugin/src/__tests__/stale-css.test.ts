import { afterEach, describe, expect, it, mock } from 'bun:test'

import { servedCss } from '../served-css'
import { compileOnStaleCss, servesStale, type ServingHooks } from '../stale-css'

type Callback = (...args: never[]) => void

/** Hooks that call their taps when the test says */
function createHooks() {
  const taps = new Map<string, Callback[]>()
  const hook = (name: string) => ({
    tap: (_: string, callback: Callback) => {
      taps.set(name, [...(taps.get(name) ?? []), callback])
    },
  })
  const hooks = {
    watchRun: hook('watchRun'),
    afterDone: hook('afterDone'),
    failed: hook('failed'),
    watchClose: hook('watchClose'),
  } as unknown as ServingHooks
  const call = (name: string, ...args: unknown[]) => {
    for (const callback of taps.get(name) ?? [])
      (callback as (...args: unknown[]) => void)(...args)
  }
  return { hooks, call }
}

/** An engine that holds `css` for every stylesheet */
function createEngine(css: Record<string, string>) {
  return {
    getCss: (fileNum: number | null) => css[String(fileNum)] ?? '',
  }
}

/** A compilation that served `served` */
function compilation(served: Record<string, string>) {
  const compilation = {}
  for (const [path, css] of Object.entries(served))
    servedCss(compilation).set(path, css)
  return { compilation }
}

const settle = () => new Promise((resolve) => setImmediate(resolve))

const closes: (() => void)[] = []
afterEach(() => {
  for (const close of closes.splice(0)) close()
  delete globalThis.__devupUiServingWatches
})

function watch(engine: ReturnType<typeof createEngine>) {
  const { hooks, call } = createHooks()
  const invalidate = mock()
  compileOnStaleCss(hooks, engine, invalidate)
  closes.push(() => call('watchClose'))
  return { call, invalidate }
}

describe('servesStale', () => {
  it('tells whether the engine holds another stylesheet than one served', () => {
    const engine = createEngine({ '1': 'a', null: 'base' })
    expect(servesStale(engine, new Map())).toBe(false)
    expect(
      servesStale(
        engine,
        new Map([
          ['/df/devup-ui-1.css', 'a'],
          ['/df/devup-ui.css', 'base'],
        ]),
      ),
    ).toBe(false)
    expect(servesStale(engine, new Map([['/df/devup-ui-1.css', 'b']]))).toBe(
      true,
    )
    expect(servesStale(engine, new Map([['/df/devup-ui.css', 'old']]))).toBe(
      true,
    )
  })
})

describe('compileOnStaleCss', () => {
  it('compiles again an idle watch whose stylesheet another compiler changed', async () => {
    // Given a server and a client watch that served the same stylesheet
    const css = { '1': 'old' }
    const engine = createEngine(css)
    const server = watch(engine)
    const client = watch(engine)
    client.call('watchRun')
    client.call('afterDone', compilation({ '/df/devup-ui-1.css': 'old' }))
    server.call('watchRun')
    // When the server extracts a change the client's watcher never sees
    css['1'] = 'new'
    server.call('afterDone', compilation({ '/df/devup-ui-1.css': 'new' }))
    await settle()
    // Then only the client compiles again, once
    expect(client.invalidate).toHaveBeenCalledTimes(1)
    expect(server.invalidate).not.toHaveBeenCalled()
    server.call('watchRun')
    server.call('afterDone', compilation({ '/df/devup-ui-1.css': 'new' }))
    await settle()
    expect(client.invalidate).toHaveBeenCalledTimes(1)
    // And once it served the stylesheet the engine holds, nothing compiles
    client.call('watchRun')
    client.call('afterDone', compilation({ '/df/devup-ui-1.css': 'new' }))
    await settle()
    expect(client.invalidate).toHaveBeenCalledTimes(1)
    expect(server.invalidate).not.toHaveBeenCalled()
  })

  it('leaves a compiling watch to check itself when it ends', async () => {
    const css = { '1': 'old' }
    const engine = createEngine(css)
    const server = watch(engine)
    const client = watch(engine)
    client.call('afterDone', compilation({ '/df/devup-ui-1.css': 'old' }))
    await settle()
    // Given a client compiling while the server ends
    client.call('watchRun')
    css['1'] = 'new'
    server.call('afterDone', compilation({ '/df/devup-ui-1.css': 'new' }))
    await settle()
    expect(client.invalidate).not.toHaveBeenCalled()
    // When the client ends with a stylesheet the server changed since
    css['1'] = 'newer'
    client.call('afterDone', compilation({ '/df/devup-ui-1.css': 'new' }))
    await settle()
    // Then the client compiles again, and so does the server
    expect(client.invalidate).toHaveBeenCalledTimes(1)
    expect(server.invalidate).toHaveBeenCalledTimes(1)
  })

  it('checks a watch whose compilation failed again', async () => {
    const css = { '1': 'old' }
    const engine = createEngine(css)
    const server = watch(engine)
    const client = watch(engine)
    client.call('afterDone', compilation({ '/df/devup-ui-1.css': 'old' }))
    client.call('watchRun')
    client.call('failed', new Error('failed'))
    css['1'] = 'new'
    server.call('afterDone', compilation({}))
    await settle()
    expect(client.invalidate).toHaveBeenCalledTimes(1)
  })

  it('leaves the watches of another engine and closed watches alone', async () => {
    const css = { '1': 'old' }
    const engine = createEngine(css)
    const other = watch(createEngine({ '1': 'other' }))
    other.call('afterDone', compilation({ '/df/devup-ui-1.css': 'old' }))
    const closed = watch(engine)
    closed.call('afterDone', compilation({ '/df/devup-ui-1.css': 'old' }))
    closed.call('watchClose')
    const server = watch(engine)
    await settle()
    expect(other.invalidate).toHaveBeenCalledTimes(1)
    css['1'] = 'new'
    server.call('afterDone', compilation({}))
    await settle()
    expect(other.invalidate).toHaveBeenCalledTimes(1)
    expect(closed.invalidate).not.toHaveBeenCalled()
  })
})
