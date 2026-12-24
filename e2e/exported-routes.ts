import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

import {
  TRANSLATED_LOCALES,
  type TranslatedLocale,
} from '../apps/landing/src/i18n/locales'

/**
 * Which bundler produced the artifact under test. `vinext` (the deployed
 * build) is the default; `next` is the CI-only build that keeps
 * `@devup-ui/next-plugin`'s Turbopack production path covered by this same
 * suite. Both must satisfy every assertion in `e2e/`.
 */
export const LANDING_BUILD_MODE =
  process.env.LANDING_BUILD_MODE === 'next' ? 'next' : 'vinext'

export const LANDING_OUTPUT_ROOT = resolve(
  process.cwd(),
  process.env.LANDING_OUTPUT_ROOT ??
    join(
      'apps',
      'landing',
      ...(LANDING_BUILD_MODE === 'next' ? ['out'] : ['dist', 'client']),
    ),
)

const ENGLISH_EXPORTED_ROUTES = [
  '/',
  '/components/bottom-sheet',
  '/components/button',
  '/components/checkbox',
  '/components/color-picker',
  '/components/confirm',
  '/components/date-picker',
  '/components/dropdown',
  '/components/footer',
  '/components/header',
  '/components/label',
  '/components/menu',
  '/components/overview',
  '/components/pagination',
  '/components/period-picker',
  '/components/progress-bar',
  '/components/radio',
  '/components/search',
  '/components/segmented-control',
  '/components/select',
  '/components/slider',
  '/components/snackbar',
  '/components/stepper',
  '/components/tab',
  '/components/table',
  '/components/textarea',
  '/components/textbox',
  '/components/theme-button',
  '/components/time-picker',
  '/components/toggle',
  '/components/tooltip',
  '/components/uploader',
  '/docs/api/box',
  '/docs/api/button',
  '/docs/api/center',
  '/docs/api/css',
  '/docs/api/custom-shorthands',
  '/docs/api/flex',
  '/docs/api/grid',
  '/docs/api/group-selector',
  '/docs/api/image',
  '/docs/api/input',
  '/docs/api/selector',
  '/docs/api/style-props',
  '/docs/api/text',
  '/docs/api/v-stack',
  '/docs/build-errors',
  '/docs/core-concepts/nm-base',
  '/docs/core-concepts/no-dependencies',
  '/docs/core-concepts/optimize-css',
  '/docs/core-concepts/style-storage',
  '/docs/core-concepts/type-inference-system',
  '/docs/core-concepts/zero-runtime',
  '/docs/devup/breakpoints',
  '/docs/devup/colors',
  '/docs/devup/devup-json',
  '/docs/devup/figma-plugin',
  '/docs/devup/length',
  '/docs/devup/shadow',
  '/docs/devup/typography',
  '/docs/features',
  '/docs/figma-and-theme-integration/devup-figma-plugin',
  '/docs/figma-and-theme-integration/devup-json',
  '/docs/installation',
  '/docs/limitations',
  '/docs/migration/overview',
  '/docs/migration/styled-components',
  '/docs/migration/stylex',
  '/docs/migration/tailwind',
  '/docs/migration/vanilla-extract',
  '/docs/overview',
  '/docs/quick-start',
  '/docs/react-native',
  '/showcase',
  '/team',
] as const

export const EXPECTED_EXPORTED_ROUTES = [
  ...ENGLISH_EXPORTED_ROUTES,
  // Every translated locale exports every English route, translated or not.
  ...TRANSLATED_LOCALES.flatMap((locale) =>
    ENGLISH_EXPORTED_ROUTES.map(
      (route) => `/${locale}${route === '/' ? '' : route}`,
    ),
  ),
] as const

/**
 * Not-found documents are artifacts of the static host contract, not routable
 * pages, so they are asserted separately from `EXPECTED_EXPORTED_ROUTES`.
 * Next's export additionally emits `_not-found.html` next to `404.html`;
 * vinext emits `404.html` alone.
 */
export const NOT_FOUND_HTML_FILES =
  LANDING_BUILD_MODE === 'next' ? ['404.html', '_not-found.html'] : ['404.html']

export const EXPECTED_EXPORTED_HTML_FILES = [
  ...NOT_FOUND_HTML_FILES,
  ...EXPECTED_EXPORTED_ROUTES.map((route) =>
    route === '/' ? 'index.html' : `${route.slice(1)}.html`,
  ),
].sort()

function walkFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? walkFiles(path) : path
  })
}

/**
 * The `/<locale>` routes with a translated page: a `page.<locale>.mdx` or
 * `page.<locale>.tsx` beside the English one. Route groups and the dynamic
 * `[component]` segment are not part of the URL. Every other `/<locale>`
 * route falls back to its English page.
 */
export function getTranslatedRoutes(locale: TranslatedLocale = 'ko'): string[] {
  const appRoot = resolve(process.cwd(), 'apps', 'landing', 'src', 'app')
  const pageFile = new RegExp(`[\\\\/]page\\.${locale}\\.(?:mdx|tsx)$`, 'u')
  return walkFiles(appRoot)
    .filter((path) => pageFile.test(path))
    .map((path) => {
      const segments = relative(appRoot, path)
        .split(sep)
        .slice(0, -1)
        .filter((segment) => !/^(?:\(.*\)|\[.*\])$/u.test(segment))
      return ['', locale, ...segments].join('/')
    })
    .sort()
}

/**
 * The `/<locale>` routes without a translated page, each answered by an HTML
 * refresh to its English page. Empty once every page is translated.
 */
export function getUntranslatedRoutes(
  locale: TranslatedLocale = 'ko',
): string[] {
  const translated = new Set(getTranslatedRoutes(locale))
  return EXPECTED_EXPORTED_ROUTES.filter(
    (route) =>
      (route === `/${locale}` || route.startsWith(`/${locale}/`)) &&
      !translated.has(route),
  )
}

function toOutputPath(path: string): string {
  return relative(LANDING_OUTPUT_ROOT, path).split(sep).join('/')
}

export function getExportedHtmlFiles(): string[] {
  return walkFiles(LANDING_OUTPUT_ROOT)
    .filter((path) => path.endsWith('.html'))
    .map(toOutputPath)
    .filter((path) => !path.startsWith('storybook/'))
    .sort()
}

export function getExportedRoutes(): string[] {
  return getExportedHtmlFiles()
    .filter((path) => !NOT_FOUND_HTML_FILES.includes(path))
    .map((path) =>
      path === 'index.html' ? '/' : `/${path.replace(/\.html$/, '')}`,
    )
    .sort()
}

export function getLocalAssetPaths(): string[] {
  const assetPaths = new Set<string>()
  const files = walkFiles(LANDING_OUTPUT_ROOT)

  for (const path of files) {
    if (!path.endsWith('.html') && !path.endsWith('.css')) continue

    const content = readFileSync(path, 'utf8')
    const htmlAssetPattern =
      /<(?:img|link|script|source)\b[^>]*?\b(?:href|src)=["']([^"'<>]+)["']/giu
    const cssAssetPattern = /url\(\s*["']?(\/[^)'"\s]+)["']?\s*\)/giu

    for (const match of content.matchAll(htmlAssetPattern)) {
      if (match[1].startsWith('/')) assetPaths.add(match[1])
    }

    for (const match of content.matchAll(cssAssetPattern)) {
      assetPaths.add(match[1])
    }
  }

  return [...assetPaths].sort()
}
