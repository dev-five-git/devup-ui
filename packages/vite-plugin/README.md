<div align="center">
  <img src="https://raw.githubusercontent.com/dev-five-git/devup-ui/main/media/logo.svg" alt="Devup UI logo" width="300" />
</div>

<h3 align="center">
    Zero Config, Zero FOUC, Zero Runtime, CSS in JS Preprocessor
</h3>

---

<div>
<img src='https://img.shields.io/npm/v/@devup-ui/react'>
<img src='https://img.shields.io/bundlephobia/minzip/@devup-ui/react'>
<img alt="Github Checks" src="https://badgen.net/github/checks/dev-five-git/devup-ui"/>
<img alt="Apache-2.0 License" src="https://img.shields.io/github/license/dev-five-git/devup-ui"/>
<a href="https://www.npmjs.com/package/@devup-ui/react">
<img alt="NPM Downloads" src="https://img.shields.io/npm/dm/@devup-ui/react.svg?style=flat"/>
</a>
<a href="https://badgen.net/github/stars/dev-five-git/devup-ui">
<img alt="Github Stars" src="https://badgen.net/github/stars/dev-five-git/devup-ui" />
</a>
<a href="https://discord.gg/8zjcGc7cWh">
<img alt="Discord" src="https://img.shields.io/discord/1321362173619994644.svg?label=&logo=discord&logoColor=ffffff&color=7389D8&labelColor=6A7EC2" />
</a>
<a href="https://codecov.io/gh/dev-five-git/devup-ui" >
 <img src="https://codecov.io/gh/dev-five-git/devup-ui/graph/badge.svg?token=8I5GMB2X5B"/>
</a>
</div>

---

English | [한국어](https://github.com/dev-five-git/devup-ui/blob/main/README_ko.md)

## Install

```sh
npm install @devup-ui/react

# on next.js
npm install @devup-ui/next-plugin

# on vite
npm install @devup-ui/vite-plugin

# on rsbuild
npm install @devup-ui/rsbuild-plugin

# on webpack
npm install @devup-ui/webpack-plugin
```

## Features

- Preprocessor
- Zero Config
- Zero FOUC
- Zero Runtime
- RSC Support
- Must not use JavaScript, client-side logic, or hybrid solutions
- Support Library mode
- Zero Cost Dynamic Theme Support based on CSS Variables
- Theme with Typing
- Smallest size, fastest speed

## Inspirations

- Styled System
- Chakra UI
- Theme UI
- Vanilla Extract
- Rainbow Sprinkles
- Kuma UI

## Comparison Benchmarks

<!-- benchmark:start -->

[Latest CI benchmark](https://github.com/dev-five-git/devup-ui/actions/runs/53081938925) (commit `53ad7d19`, Devup UI 1.1.3, 2027-01-01) on `ubuntu-26.04` with Next.js 16.5.3. Every row is the median of 3 cold builds that ran in rotating order, shown with the range of the samples. All Next.js builds use the native TypeScript 7 CLI for type checking. The English and Korean tables are generated from the same checked result file, `benchmark-results.json`, which CI refreshes after every merge to main and records in `benchmark/history.json`, one entry per commit, so a slower build can be traced to the merge that caused it.

Client Size is the JavaScript and CSS shipped to the browser, uncompressed: `.next/static/**/*.{js,css}` or vinext `dist/client/**/*.{js,css}`. Build Size is the deployable build output, uncompressed: what a deployment uploads, never the caches and type-check files a build leaves next to it. For Next.js it is `.next` without `cache/` (the Webpack/Turbopack and SWC caches and TypeScript's `.tsbuildinfo`), Turbopack's build-time `build/`, the generated `types/`, `diagnostics/`, the `trace` files, the output-tracing `*.nft.json` records and source maps, which is about what Next.js's `output: 'standalone'` copies plus `.next/static`; for vinext it is `dist` without source maps. The rule is `isDeployed` in `benchmark-output.js`; history entries recorded before it (no `bytesDefinition` in `benchmark/history.json`) counted the whole output directory. CSS Size counts only browser-shipped CSS: `.next/static/**/*.css` (Webpack `static/css` and Turbopack `static/chunks`) or vinext `dist/client/**/*.css`, excluding caches and server CSS. A missing browser-assets directory is an error; an existing directory with no CSS counts zero. Every size is measured on every sample and shown as the median; `benchmark-results.json` keeps the samples with their range, and rows measured before Client Size was recorded show n/a. Approved CSS measurement corrections are limited to explicitly named `devup-ui`, `devup-ui-single` and `vinext-devup-ui` rows. `bun benchmark-check.js --write-css-baseline devup-ui` retains the per-file mode; `bun benchmark-check.js --write-css-baseline devup-ui-single,vinext-devup-ui` selects only the other two rows in one comma-separated argument. Only selected existing rows' CSS bytes change; unlike `--write-baseline`, this preserves sample count, build bytes, ratios, tolerances, all unselected rows and calibration history. Missing or unsupported names and conflicting writer modes are rejected.

Webpack:

| Library                     | Version | Median Build Time | Range           | Client Size     | Build Size      | CSS Size     |
| --------------------------- | ------- | ----------------- | --------------- | --------------- | --------------- | ------------ |
| tailwindcss                 | 4.3.5   | 10.25s            | 10.15s - 11.04s | 928,552 bytes   | 1,811,063 bytes | 717 bytes    |
| styleX                      | 0.19.2  | 28.09s            | 27.62s - 28.22s | 2,053,735 bytes | 2,871,848 bytes | 661 bytes    |
| vanilla-extract             | 1.21.3  | 8.99s             | 8.86s - 9.04s   | 928,117 bytes   | 1,810,090 bytes | 398 bytes    |
| kuma-ui                     | 1.6.4   | 10.92s            | 10.79s - 11.05s | 960,501 bytes   | 1,873,419 bytes | 354 bytes    |
| panda-css                   | 2.8.0   | 10.95s            | 10.80s - 10.98s | 984,719 bytes   | 1,905,556 bytes | 18,567 bytes |
| chakra-ui                   | 3.38.0  | 19.53s            | 19.50s - 19.66s | 1,180,233 bytes | 2,455,735 bytes | 0 bytes      |
| mui                         | 9.6.0   | 12.17s            | 12.13s - 12.58s | 999,034 bytes   | 1,951,986 bytes | 0 bytes      |
| **devup-ui (per-file CSS)** | 1.1.3   | **8.24s**         | 8.16s - 8.24s   | 928,058 bytes   | 1,808,313 bytes | 323 bytes    |
| **devup-ui (single CSS)**   | 1.1.3   | **8.12s**         | 8.07s - 8.21s   | 928,058 bytes   | 1,808,481 bytes | 323 bytes    |

Turbopack:

| Library                                | Version | Median Build Time | Range         | Client Size   | Build Size      | CSS Size  |
| -------------------------------------- | ------- | ----------------- | ------------- | ------------- | --------------- | --------- |
| tailwindcss                            | 4.3.5   | 3.74s             | 3.62s - 3.75s | 573,336 bytes | 1,361,352 bytes | 653 bytes |
| **devup-ui (direct APIs, single CSS)** | 1.1.3   | **3.69s**         | 3.66s - 3.75s | 572,832 bytes | 1,360,831 bytes | 325 bytes |
| **devup-ui (static `.css.ts`)**        | 1.0.44  | **3.69s**         | 3.69s - 3.73s | 572,929 bytes | 1,361,069 bytes | 376 bytes |

The Turbopack sample ranges overlap. The median build with direct APIs and a single CSS file took 0.05s (1.2%) less time than Tailwind on this fixture. The 3 cold samples were Tailwind `3.62s, 3.75s, 3.74s`, direct Devup UI `3.75s, 3.66s, 3.69s`, and static `.css.ts` `3.69s, 3.73s, 3.69s`. The two apps use the same inline background on the first paragraph and the same plain button. The section above the button uses Tailwind utility classes in one app and typed Devup UI props in the other. These timings cover the entire build. Every `.css.ts` module runs on the full Boa evaluator, which adds about 20 ms for the first module and under 1 ms for each further one. CI compares the Devup UI rows with a checked baseline (see `benchmark-gate.js` for the rule) and fails on a regression beyond the measured noise.
<!-- benchmark:end -->

## How it works

Devup UI is a CSS in JS preprocessor that does not require runtime.
Devup UI eliminates the performance degradation of the browser through the CSS in JS preprocessor.
We develop a preprocessor that considers all grammatical cases.

Generated class and CSS variable names may change between versions, build state, and prefix settings; do not manually reuse them.

```tsx
const before = <Box bg="red" />

const after = <div className="a" />
```

Variables are fully supported.

```tsx
const before = <Box bg={colorVariable} />

const after = (
  <div
    className="a"
    style={{
      '--b': colorVariable,
    }}
  />
)
```

Various expressions and responsiveness are also fully supported.

```tsx
const before = <Box bg={['red', 'blue', a > b ? 'yellow' : variable]} />

const after = (
  <div
    className={`a b ${a > b ? 'c' : 'd'}`}
    style={{
      '--e': variable,
    }}
  />
)
```

Support Theme with Typing

`devup.json`

```json
{
  "theme": {
    "colors": {
      "default": {
        "text": "#000"
      },
      "dark": {
        "text": "white"
      }
    }
  }
}
```

```tsx
// Type Safe
<Text color="$text" />
```

Support Responsive And Pseudo Selector

You can use responsive and pseudo selector.

```tsx
// Responsive with Selector
const box = <Box _hover={{ bg: ['red', 'blue'] }} />

// Same
const box = <Box _hover={[{ bg: 'red' }, { bg: 'blue' }]} />
```

## Library mode

A UI library written with Devup UI is published uncompiled: its output keeps
the Devup UI components, and the application that uses it compiles them. Build
the library with `extractCss: false`, so no class names or stylesheet
are generated for it:

```ts
// vite.config.ts of the library
export default defineConfig({
  plugins: [react(), DevupUI({ extractCss: false })],
})
```

Every application that uses the library must list the package in `include`.
The plugin skips packages in `node_modules` otherwise, so the library's
components stay uncompiled and throw `Cannot run on the runtime` when they
render. Each name matches that whole package (`pkg` is not `pkg-extra` or
`@scope/pkg`).

```ts
// vite.config.ts of the application
export default defineConfig({
  plugins: [react(), DevupUI({ include: ['your-ui-library'] })],
})
```

See [`apps/vite-lib`](https://github.com/dev-five-git/devup-ui/tree/main/apps/vite-lib)
for a library built this way, and the
[installation guide](https://devup-ui.com/docs/installation) for the setup of
each bundler.

## Compiler engine

Vite uses the native compiler by default. Select either engine explicitly:

```ts
DevupUI()
DevupUI({ engine: 'native' })
DevupUI({ engine: 'wasm' })
```

Keep optional dependencies enabled for the native platform package. Native load
failures name that package and preserve the original error as their cause;
there is no automatic fallback. Select `engine: 'wasm'` on hosts without a
working native image or its required libraries. Invalid shorthands fail before
engine selection. Configuration, reservation, transforms and delayed callbacks
use the same selected compiler. Neither engine supports concurrent independent
builds in one process; Vite environments within a build share its compiler state.

## Browser targets

The stylesheets go through the tool Vite minifies CSS with, so `build.cssTarget`
(or `build.target`) adds the vendor prefixes those browsers need, as it does for
any other CSS of the app: `maskImage` also emits `-webkit-mask-image` for
`chrome111`. Like Vite, this runs where `build.cssMinify` is on.

`light-dark()`, which themes with a dark variant use, is kept as written. To have
it rewritten for browsers without it, include it. The page then needs a
`color-scheme`, which such a theme sets:

```ts
import { Features } from 'lightningcss'

export default defineConfig({
  css: { lightningcss: { include: Features.LightDark } },
})
```

## License banner

Every emitted stylesheet starts with a
`/*! devup-ui v… | Apache License 2.0 | https://devup-ui.com */` comment, which
minifiers keep. It is on by default; `licenseBanner: false` drops it from every
stylesheet. A stylesheet without any rule is emitted empty, banner included.

```ts
DevupUI({ licenseBanner: false })
```

## Project root

Relative `devupFile`, `distDir` and `cssDir` paths, and the `tsconfig.json` the
plugin reads, resolve against Vite's `root`, not against the directory the build
is started from. A build that a monorepo tool (turbo, nx, ...) runs from a parent
directory reads `<root>/devup.json` and writes `<root>/df`, as a build run from
the project itself does. Builds run from the project root are unchanged.

When `devupFile` is not set and the project root has no `devup.json` but the
working directory does, that file is still read and a one-time warning is
printed. Move `devup.json` into the project root, or set `devupFile` to the file
you want, to resolve it.

## Custom Shorthands

Custom shorthands are build-plugin options, not theme tokens. Every target
property receives the same value. Target names may use camelCase or CSS
kebab-case.

```ts
// vite.config.ts
export default defineConfig({
  plugins: [
    DevupUI({
      shorthands: {
        insetX: ['left', 'right'],
        scrollMarginX: ['scrollMarginLeft', 'scrollMarginRight'],
      },
    }),
  ],
})
```

After Vite runs, `df/theme.d.ts` includes the configured prop names. They are
then type-safe and autocompleted on components, responsive values, pseudo
selectors, and custom selectors. Restart Vite after changing this option.
If `tsconfig.json` only includes `src`, add `df/*.d.ts` (or your custom
`distDir`) to `include`.

```tsx
<Box insetX={[0, null, 'auto']} _hover={{ insetX: 4 }} />
```
