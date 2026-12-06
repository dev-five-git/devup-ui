/**
 * Tests call a plugin's hooks directly. The bundler reads `transform`, `load`
 * and `resolveId` as `{ filter, handler }`; replace each with its handler, on
 * the plugin itself so the hooks keep their `this`.
 */
export function withHookHandlers<T>(plugin: T): T {
  const hooks = plugin as Record<string, unknown>
  for (const name of ['transform', 'load', 'resolveId']) {
    const hook = hooks[name]
    if (typeof hook === 'object' && hook !== null && 'handler' in hook)
      hooks[name] = hook.handler
  }
  return plugin
}
