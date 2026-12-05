'use strict'
const { boundary, withAccess, resolverCause } = require('./interop.cjs')
exports.createBinding = function createBinding(raw) {
  raw.init()
  const call = withAccess
  const index = (value) => (value == null ? undefined : value >>> 0)
  function codeExtract(
    filename,
    code,
    packageName,
    cssDir,
    singleCss,
    importCode,
    importCss,
    aliases,
  ) {
    return call(raw.extract, [
      filename,
      code,
      packageName,
      cssDir,
      singleCss,
      importCode,
      importCss,
      aliases,
      true,
    ])
  }
  function codeExtractWithoutSourceMap(
    filename,
    code,
    packageName,
    cssDir,
    singleCss,
    importCode,
    importCss,
    aliases,
  ) {
    return call(raw.extract, [
      filename,
      code,
      packageName,
      cssDir,
      singleCss,
      importCode,
      importCss,
      aliases,
      false,
    ])
  }
  function extractBatch(
    rows,
    packageName,
    singleCss,
    importCode,
    importCss,
    aliases,
    sourceMap,
    threads,
  ) {
    return call(raw.extractBatch, [
      rows,
      packageName,
      singleCss,
      importCode,
      importCss,
      aliases,
      sourceMap,
      threads == null ? undefined : threads >>> 0,
    ]).map((result) =>
      typeof result === 'string' ? new Error(result) : result,
    )
  }
  function setModuleResolver(resolver) {
    raw.setResolver(
      resolver == null
        ? undefined
        : (specifier, importer) => {
            try {
              const result = resolver.call(null, specifier, importer)
              if (result == null) return undefined
              if (typeof result !== 'object' || Array.isArray(result))
                return 'malformed module resolver result: expected an object {path:string,code:string} or null/undefined'
              const path = Reflect.get(result, 'path')
              if (typeof path !== 'string')
                return 'malformed module resolver result: `path` must be a string'
              if (path.length === 0)
                return 'malformed module resolver result: `path` must be a non-empty string'
              const code = Reflect.get(result, 'code')
              if (typeof code !== 'string')
                return 'malformed module resolver result: `code` must be a string'
              return { path, code }
            } catch (error) {
              return resolverCause(error)
            }
          },
    )
  }
  function seedFileMap(files) {
    raw.seedFileMap(files)
  }
  if (Symbol.dispose)
    raw.Output.prototype[Symbol.dispose] = raw.Output.prototype.free
  return boundary.wrap({
    Output: raw.Output,
    codeExtract,
    codeExtractWithoutSourceMap,
    codeExtractNative: (filename, code, pkg, platform, runtime, reanimated) =>
      raw.extractNative(filename, code, pkg, platform, runtime, reanimated),
    createSession: () => raw.createSession(),
    dropSession: (id) => raw.dropSession(id),
    exportCanonicalMap: raw.exportCanonicalMap,
    exportClassMap: raw.exportClassMap,
    exportFileMap: raw.exportFileMap,
    exportSheet: raw.exportSheet,
    extractBatch,
    getCss: (file, main) => raw.getCss(index(file), main),
    getDefaultTheme: raw.getDefaultTheme,
    getPrefix: raw.getPrefix,
    getThemeInterface: (pkg, color, typography, length, shadows, theme) =>
      raw.getThemeInterface(pkg, [color, typography, length, shadows, theme]),
    getUnreservedClassSlotCount: raw.getUnreservedClassSlotCount,
    hasDevupUI: (file, code, pkg, aliases) =>
      call(raw.hasDevupUi, [file, code, pkg, aliases]),
    importCanonicalMap: (value) => call(raw.importCanonicalMap, value),
    importClassMap: (value) => call(raw.importClassMap, value),
    importFileMap: (value) => call(raw.importFileMap, value),
    importFileRoutes: (value) => call(raw.importFileRoutes, value),
    importSheet: (value) => call(raw.importSheet, value),
    isDebug: raw.isDebug,
    isLicenseBanner: raw.isLicenseBanner,
    registerShorthands: (value) => call(raw.registerShorthands, value),
    registerTheme: (value) => call(raw.registerTheme, value),
    removeFile: (filename) => raw.removeFile(filename),
    reserveClassSlots: (rows, pkg, single, code, css, aliases) =>
      call(raw.reserve, [rows, pkg, single, code, css, aliases]),
    resetBuildState: () => raw.reset(false),
    resetStateForTesting: () => raw.reset(true),
    seedFileMap,
    selectSession: (id) => raw.selectSession(id),
    setAtomHoist: (value) => raw.setAtomHoist(index(value)),
    setDebug: (value) => raw.setDebug(value),
    setLicenseBanner: (value) => raw.setLicenseBanner(value),
    setModuleResolver,
    setPrefix: (value) => raw.setPrefix(value == null ? undefined : value),
    setStylexStyleResolution: (value) =>
      raw.setStylexStyleResolution(value == null ? undefined : value),
  })
}
