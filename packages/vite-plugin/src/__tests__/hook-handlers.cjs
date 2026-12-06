/**
 * Tests call a plugin's hooks directly. The bundler reads `transform`, `load`
 * and `resolveId` as `{ filter, handler }`; replace each with its handler, on
 * the plugin itself so the hooks keep their `this`.
 *
 * @template T
 * @param {T} plugin
 * @returns {T}
 */
function withHookHandlers(plugin) {
  for (const name of ['transform', 'load', 'resolveId']) {
    const hook = plugin[name]
    if (typeof hook === 'object' && hook !== null) plugin[name] = hook.handler
  }
  return plugin
}

module.exports = { withHookHandlers }
