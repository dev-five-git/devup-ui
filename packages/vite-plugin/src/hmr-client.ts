/** The id of the module the dev server adds to every page */
export const HMR_CLIENT_ID = 'virtual:devup-ui-hmr'
/** The global each extracted module reports its evaluation to */
export const HMR_GLOBAL = '__DEVUP_UI_HMR__'
/** The page's greeting, once it can tell which modules it evaluated */
export const HMR_HELLO = 'devup-ui:hello'
/** Sent before the updates of the modules a restart changed */
export const HMR_STRUCTURE = 'devup-ui:structure'
/** Sent after them */
export const HMR_STRUCTURE_DONE = 'devup-ui:structure-done'
/** The page's answer, once it ran the updates and rendered */
export const HMR_APPLIED = 'devup-ui:applied'
/**
 * How long the dev server waits for a page to apply updates before it writes
 * the sheets the page holds
 */
export const HMR_APPLY_TIMEOUT = 3000

/** The modules a restart changed, each with the version the page must run */
export interface StructureUpdate {
  readonly modules: readonly (readonly [id: string, version: number])[]
}

/** The part of `import.meta.hot` the page module uses */
export interface HmrClientChannel {
  on(event: string, listener: (data: StructureUpdate) => void): void
  send(event: string): void
}

/**
 * What the dev server adds to every page, run with the page module's
 * `import.meta.hot`: it records the version of each extracted module the page
 * evaluates, and loads the page again once it may run a module whose class
 * names the sheets no longer hold. That is a module the restart changed that
 * evaluates in an older version afterwards (it was loading when the update
 * came), or one the page ran that did not run the version the restart sent
 * once its updates were applied (an update the page dropped, or one a module
 * could not accept). Vite applies the updates between the two events, in the
 * order the dev server sent them. Once they ran it answers, a moment later,
 * so that the dev server writes the sheets the page held before only once
 * the page renders the updated modules.
 *
 * Self-contained: the dev server serves its source.
 */
export function installHmrClient(
  hot: HmrClientChannel,
  reload: () => void,
  scope: Record<string, unknown>,
) {
  const evaluated = new Map<string, number>()
  const required = new Map<string, number>()
  let reloading = false
  const stale = () => {
    if (reloading) return
    reloading = true
    reload()
  }
  scope['__DEVUP_UI_HMR__'] = (id: string, version: number) => {
    evaluated.set(id, version)
    if (version < (required.get(id) ?? 0)) stale()
  }
  hot.on('devup-ui:structure', ({ modules }) => {
    for (const [id, version] of modules) required.set(id, version)
  })
  hot.on('devup-ui:structure-done', ({ modules }) => {
    for (const [id, version] of modules)
      if ((evaluated.get(id) ?? version) < version) return stale()
    // Once the updated modules rendered, the dev server writes the sheets
    setTimeout(() => hot.send('devup-ui:applied'), 100)
  })
  hot.send('devup-ui:hello')
}

/** The source of the page module (`HMR_CLIENT_ID`) */
export function hmrClientSource(): string {
  return `if (import.meta.hot) (${installHmrClient.toString()})(import.meta.hot, () => location.reload(), globalThis)\n`
}

/**
 * What an extracted module served to the page ends with: it reports its
 * evaluation, in `version`, to the page module
 */
export function hmrFooter(id: string, version: number): string {
  return `\n;globalThis.${HMR_GLOBAL}?.(${JSON.stringify(id)}, ${version});\n`
}
