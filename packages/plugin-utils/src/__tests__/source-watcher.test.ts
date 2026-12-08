import * as fs from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect, it, mock, spyOn } from 'bun:test'

import { watchSourceFiles } from '../source-watcher'

const roots: string[] = []
function makeRoot(): string {
  const root = fs.mkdtempSync(join(process.cwd(), '.tmp-source-watcher-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true })
})

async function waitFor(check: () => boolean) {
  const until = Date.now() + 5000
  while (!check()) {
    if (Date.now() > until) throw new Error('timed out')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

it('hands over the source files that come or go, in batches', async () => {
  // Given
  const root = makeRoot()
  fs.mkdirSync(join(root, 'app'))
  fs.mkdirSync(join(root, 'node_modules'))
  fs.mkdirSync(join(root, '.cache'))
  fs.writeFileSync(join(root, 'app', 'kept.tsx'), '')
  const seen = new Set<string>()
  const stop = watchSourceFiles([root, join(root, 'missing')], (paths) => {
    for (const path of paths) seen.add(path)
  })
  await new Promise((resolve) => setTimeout(resolve, 100))
  // When: files come and go, in and out of the skipped directories
  fs.writeFileSync(join(root, 'node_modules', 'a.tsx'), '')
  fs.writeFileSync(join(root, '.cache', 'a.tsx'), '')
  fs.writeFileSync(join(root, 'app', 'a.css'), '')
  fs.writeFileSync(join(root, 'app', 'a.tsx'), '')
  fs.rmSync(join(root, 'app', 'kept.tsx'))
  // Then
  await waitFor(
    () =>
      seen.has(join(root, 'app', 'a.tsx')) &&
      seen.has(join(root, 'app', 'kept.tsx')),
  )
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect([...seen].sort()).toEqual(
    [join(root, 'app', 'a.tsx'), join(root, 'app', 'kept.tsx')].sort(),
  )
  // Stopped, it hands over nothing more
  stop()
  seen.clear()
  fs.writeFileSync(join(root, 'app', 'b.tsx'), '')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(seen.size).toBe(0)
})

it('leaves out content changes and events without a name, stops a pending batch and drops a watcher that fails', () => {
  const listeners: ((event: string, name: string | null) => void)[] = []
  const errors: (() => void)[] = []
  const close = mock()
  using _ = spyOn(fs, 'watch').mockImplementation(((
    _root: string,
    _options: object,
    listener: (event: string, name: string | null) => void,
  ) => {
    listeners.push(listener)
    return {
      close,
      unref() {},
      on: (_event: string, handler: () => void) => {
        errors.push(handler)
      },
    }
  }) as never)
  const onChange = mock()
  const stop = watchSourceFiles(['root'], onChange)
  listeners[0]?.('change', 'a.tsx')
  listeners[0]?.('rename', null)
  listeners[0]?.('rename', 'a.tsx')
  errors[0]?.()
  expect(close).toHaveBeenCalledTimes(1)
  stop()
  expect(onChange).not.toHaveBeenCalled()
})
