import { createRequire } from 'node:module'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { ResolvedConfig } from 'vite'

/** What Vite settled on for the CSS of one environment */
export interface CssBuildConfig {
  readonly build?: Partial<
    Pick<ResolvedConfig['build'], 'cssMinify' | 'cssTarget'>
  >
  readonly css?: {
    readonly lightningcss?: { include?: number; exclude?: number }
  }
}

/** The parts used here of the tools Vite minifies CSS with */
interface LightningCss {
  Features: { LightDark: number }
  transform(options: object): { code: Uint8Array }
}
interface Esbuild {
  transformSync(code: string, options: object): { code: string }
}

/**
 * Loads a tool Vite depends on, from the Vite this plugin runs in: the one the
 * plugin finds itself, or else the one of the project at `root`.
 */
export function requireFromVite(root: string): (name: string) => unknown {
  return (name) => {
    // CJS build substitutes module.filename; ESM keeps its own file URL.
    const location = import.meta.url
    const here = isAbsolute(location) ? location : fileURLToPath(location)
    let failure: unknown
    for (const from of [here, join(root, 'package.json')]) {
      try {
        return createRequire(createRequire(from).resolve('vite'))(name)
      } catch (error) {
        failure ??= error
      }
    }
    throw failure
  }
}

/** The browsers of each ECMAScript year, as Vite reads `es2020` for CSS */
const ES_TARGETS: Record<string, string[]> = {
  2015: ['chrome49', 'edge13', 'safari10', 'ios10', 'firefox44', 'opera36'],
  2016: ['chrome50', 'edge13', 'safari10', 'ios10', 'firefox43', 'opera37'],
  2017: ['chrome58', 'edge15', 'safari11', 'ios11', 'firefox52', 'opera45'],
  2018: ['chrome63', 'edge79', 'safari12', 'ios12', 'firefox58', 'opera50'],
  2019: ['chrome73', 'edge79', 'safari12.1', 'ios12.1', 'firefox64', 'opera60'],
  2020: ['chrome80', 'edge80', 'safari14.1', 'ios14.5', 'firefox80', 'opera67'],
  2021: ['chrome85', 'edge85', 'safari14.1', 'ios14.5', 'firefox80', 'opera71'],
  2022: ['chrome94', 'edge94', 'safari16.4', 'ios16.4', 'firefox93', 'opera80'],
  2023: [
    'chrome110',
    'edge110',
    'safari16.4',
    'ios16.4',
    'firefox146',
    'opera96',
  ],
  2024: [
    'chrome119',
    'edge119',
    'safari17.4',
    'ios17.4',
    'firefox145',
    'opera105',
  ],
  2025: [
    'chrome136',
    'edge136',
    'safari26.0',
    'ios26.0',
    'firefox138',
    'opera121',
  ],
  2026: [
    'chrome147',
    'edge147',
    'safari26.4',
    'ios26.4',
    'firefox147',
    'opera131',
  ],
}

/**
 * `build.cssTarget` as Lightning CSS takes it: the lowest version of each
 * browser. Vite reports a target it does not know before this runs, so one is
 * left out here, as are engines without CSS such as `node20`.
 */
export function lightningTargets(
  cssTarget: string | readonly string[] | false | undefined,
): Record<string, number> | undefined {
  const targets: Record<string, number> = {}
  const entries = [cssTarget || []].flat().flatMap((entry) => {
    const year = /^es(6|\d{4})$/.exec(entry)?.[1]
    return year ? (ES_TARGETS[year === '6' ? 2015 : year] ?? []) : entry
  })
  for (const entry of entries) {
    const match =
      /^(chrome|edge|firefox|ie|ios|opera|safari)(\d+)(?:\.(\d+))?/.exec(entry)
    if (!match) continue
    const browser = match[1] === 'ios' ? 'ios_saf' : match[1]
    const version = (Number(match[2]) << 16) | (Number(match[3] ?? 0) << 8)
    targets[browser] = Math.min(targets[browser] ?? version, version)
  }
  return Object.keys(targets).length > 0 ? targets : undefined
}

/**
 * Finish `css` for the browsers of `build.cssTarget`, as Vite does with the
 * stylesheets it bundles: it adds vendor prefixes and rewrites syntax where it
 * minifies. The devup-ui sheets replace what Vite has bundled by then, so they
 * have to go through the same tool here.
 *
 * `light-dark()` stays as written unless `css.lightningcss.include` asks for
 * it. What Lightning CSS writes instead gives no color at all on a page whose
 * CSS sets no `color-scheme`, and settles theme tokens once at the root, so an
 * element with its own `color-scheme` no longer changes them; Vite's default
 * target would bring that to every app.
 */
export function finishCss(
  css: string,
  config: CssBuildConfig | undefined,
  load: (name: string) => unknown,
  isRolldown: boolean,
): string {
  const { cssMinify, cssTarget } = config?.build ?? {}
  if (!css || !cssMinify) return css
  // `true` is esbuild before Vite moved to Rolldown
  if (cssMinify === 'esbuild' || (cssMinify === true && !isRolldown))
    return (load('esbuild') as Esbuild).transformSync(css, {
      loader: 'css',
      minify: true,
      target: cssTarget || undefined,
    }).code
  const { Features, transform } = load('lightningcss') as LightningCss
  const options = config?.css?.lightningcss
  const { code } = transform({
    ...options,
    filename: 'devup-ui.css',
    code: Buffer.from(css),
    minify: true,
    targets: lightningTargets(cssTarget),
    exclude:
      (options?.exclude ?? 0) | (Features.LightDark & ~(options?.include ?? 0)),
    cssModules: undefined,
    visitor: undefined,
    customAtRules: undefined,
  })
  return Buffer.from(code).toString()
}

/**
 * What a sheet is named after besides its text: the same text ships as other
 * CSS once the target changes, which a browser must not take from its cache.
 */
export function cssTargetKey(config: CssBuildConfig | undefined): string {
  const { cssMinify, cssTarget } = config?.build ?? {}
  const { include, exclude } = config?.css?.lightningcss ?? {}
  return cssMinify
    ? JSON.stringify([cssMinify, cssTarget, include, exclude])
    : ''
}
