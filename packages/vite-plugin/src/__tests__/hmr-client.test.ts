import { describe, expect, it, mock } from 'bun:test'

import {
  hmrClientSource,
  hmrFooter,
  installHmrClient,
  type StructureUpdate,
} from '../hmr-client'

/** A page running the page module, with Vite's channel and its updates */
function page() {
  const listeners = new Map<string, (data: StructureUpdate) => void>()
  const sent: string[] = []
  const reload = mock()
  const scope: Record<string, unknown> = {}
  installHmrClient(
    {
      on: (event, listener) => listeners.set(event, listener),
      send: (event) => sent.push(event),
    },
    reload,
    scope,
  )
  const evaluate = scope['__DEVUP_UI_HMR__'] as (
    id: string,
    version: number,
  ) => void
  return {
    sent,
    reload,
    evaluate,
    /** The dev server's update of `modules`, the page evaluating `between` */
    update(modules: StructureUpdate['modules'], between: () => void) {
      listeners.get('devup-ui:structure')!({ modules })
      between()
      listeners.get('devup-ui:structure-done')!({ modules })
    },
  }
}

describe('installHmrClient', () => {
  it('tells the dev server it reports what it evaluates', () => {
    expect(page().sent).toEqual(['devup-ui:hello'])
  })

  it('keeps the page when every module it ran runs what the update sent', async () => {
    const tab = page()
    tab.evaluate('A', 1)
    tab.evaluate('B', 2)
    // B was never loaded by this page, and loads in its new version later
    tab.update(
      [
        ['A', 3],
        ['C', 4],
      ],
      () => tab.evaluate('A', 3),
    )
    tab.evaluate('C', 4)
    tab.evaluate('A', 5)
    expect(tab.reload).not.toHaveBeenCalled()
    // It tells the dev server it applied them, once they rendered
    expect(tab.sent).toEqual(['devup-ui:hello'])
    await Bun.sleep(150)
    expect(tab.sent).toEqual(['devup-ui:hello', 'devup-ui:applied'])
  })

  it('loads the page again when a module it ran did not take the update', () => {
    const tab = page()
    tab.evaluate('A', 1)
    tab.update([['A', 3]], () => {})
    expect(tab.reload).toHaveBeenCalledTimes(1)
    expect(tab.sent).toEqual(['devup-ui:hello'])
  })

  it('loads the page again, once, when a module that was loading evaluates its old version', () => {
    const tab = page()
    tab.update([['A', 3]], () => {})
    tab.evaluate('A', 2)
    tab.evaluate('A', 1)
    expect(tab.reload).toHaveBeenCalledTimes(1)
  })

  it('serves a page module that installs it with the page', () => {
    const scope: Record<string, unknown> = {}
    const on = mock()
    const send = mock()
    const source = hmrClientSource().replace('import.meta.hot', 'hot')
    new Function(
      'hot',
      'location',
      'globalThis',
      source.replaceAll('import.meta.hot', 'hot'),
    )({ on, send }, { reload() {} }, scope)
    expect(send).toHaveBeenCalledWith('devup-ui:hello')
    expect(typeof scope['__DEVUP_UI_HMR__']).toBe('function')
  })

  it('ends a module with the report of the version it runs', () => {
    const reported = mock()
    new Function('globalThis', hmrFooter('/src/A.tsx', 7))({
      __DEVUP_UI_HMR__: reported,
    })
    expect(reported).toHaveBeenCalledWith('/src/A.tsx', 7)
    // A page without the page module runs it all the same
    new Function('globalThis', hmrFooter('/src/A.tsx', 7))({})
  })
})
