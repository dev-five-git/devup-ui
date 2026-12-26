<div align="center">
  <img src="https://raw.githubusercontent.com/dev-five-git/devup-ui/main/media/logo.svg" alt="Devup UI logo" width="300" />
</div>

<h3 align="center">
    Zero Config, Zero FOUC, Zero Runtime, CSS in JS Preprocessor
</h3>

---

<div>
<img src='https://img.shields.io/npm/v/@devup-ui/components'>
<img src='https://img.shields.io/bundlephobia/minzip/@devup-ui/components'>
<img alt="Github Checks" src="https://badgen.net/github/checks/dev-five-git/devup-ui"/>
<img alt="Apache-2.0 License" src="https://img.shields.io/github/license/dev-five-git/devup-ui"/>
<a href="https://www.npmjs.com/package/@devup-ui/components">
<img alt="NPM Downloads" src="https://img.shields.io/npm/dm/@devup-ui/components.svg?style=flat"/>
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
npm install @devup-ui/components @devup-ui/react

# on next.js
npm install @devup-ui/next-plugin

# on vite
npm install @devup-ui/vite-plugin

# on rsbuild
npm install @devup-ui/rsbuild-plugin

# on webpack
npm install @devup-ui/webpack-plugin
```

## Usage

`@devup-ui/components` ships ready-made components (`BottomSheet`, `Button`,
`Checkbox`, `ColorPicker`, `Confirm`, `DatePicker`, `Dropdown`, `Footer`,
`Header`, `Input`, `Label`, `Menu`, `Pagination`, `PaginationBar`,
`PeriodPicker`, `ProgressBar`, `Radio`, `RadioGroup`, `Search`,
`SegmentedControl`, `Select`, `Slider`, `Snackbar`, `Stepper`, `Tab`,
`Table`, `Textarea`, `ThemeButton`, `TimePicker`, `Toggle`, `Tooltip`, `Uploader`).
Their styles are compiled by the Devup UI build plugin like your own code; the
plugins compile `@devup-ui/*` packages in `node_modules` by default.

```tsx
import { Button, Input, Toggle } from '@devup-ui/components'

export function Form() {
  return (
    <form>
      <Input aria-label="Email" name="email" placeholder="Email" />
      <Toggle aria-label="Subscribe" name="subscribe" />
      <Button type="submit" variant="primary">
        Submit
      </Button>
    </form>
  )
}
```

See the [component documentation](https://devup-ui.com/components/overview)
for each component's props.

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

[Latest CI benchmark](https://github.com/dev-five-git/devup-ui/actions/runs/51876048168) (commit `223aa9ce`, Devup UI 1.1.2, 2026-12-26) on `ubuntu-26.04` with Next.js 16.5.3. Every row is the median of 3 cold builds that ran in rotating order, shown with the range of the samples. All Next.js builds use the native TypeScript 7 CLI for type checking. The English and Korean tables are generated from the same checked result file, `benchmark-results.json`, which CI refreshes after every merge to main and records in `benchmark/history.json`, one entry per commit, so a slower build can be traced to the merge that caused it.

Client Size is the JavaScript and CSS shipped to the browser, uncompressed: `.next/static/**/*.{js,css}` or vinext `dist/client/**/*.{js,css}`. Build Size is the deployable build output, uncompressed: what a deployment uploads, never the caches and type-check files a build leaves next to it. For Next.js it is `.next` without `cache/` (the Webpack/Turbopack and SWC caches and TypeScript's `.tsbuildinfo`), Turbopack's build-time `build/`, the generated `types/`, `diagnostics/`, the `trace` files, the output-tracing `*.nft.json` records and source maps, which is about what Next.js's `output: 'standalone'` copies plus `.next/static`; for vinext it is `dist` without source maps. The rule is `isDeployed` in `benchmark-output.js`; history entries recorded before it (no `bytesDefinition` in `benchmark/history.json`) counted the whole output directory. CSS Size counts only browser-shipped CSS: `.next/static/**/*.css` (Webpack `static/css` and Turbopack `static/chunks`) or vinext `dist/client/**/*.css`, excluding caches and server CSS. A missing browser-assets directory is an error; an existing directory with no CSS counts zero. Every size is measured on every sample and shown as the median; `benchmark-results.json` keeps the samples with their range, and rows measured before Client Size was recorded show n/a. Approved CSS measurement corrections are limited to explicitly named `devup-ui`, `devup-ui-single` and `vinext-devup-ui` rows. `bun benchmark-check.js --write-css-baseline devup-ui` retains the per-file mode; `bun benchmark-check.js --write-css-baseline devup-ui-single,vinext-devup-ui` selects only the other two rows in one comma-separated argument. Only selected existing rows' CSS bytes change; unlike `--write-baseline`, this preserves sample count, build bytes, ratios, tolerances, all unselected rows and calibration history. Missing or unsupported names and conflicting writer modes are rejected.

Webpack:

| Library                     | Version | Median Build Time | Range           | Client Size     | Build Size      | CSS Size     |
| --------------------------- | ------- | ----------------- | --------------- | --------------- | --------------- | ------------ |
| tailwindcss                 | 4.3.5   | 9.73s             | 9.35s - 10.17s  | 928,552 bytes   | 1,811,063 bytes | 717 bytes    |
| styleX                      | 0.19.2  | 26.17s            | 26.12s - 26.34s | 2,053,735 bytes | 2,871,848 bytes | 661 bytes    |
| vanilla-extract             | 1.21.3  | 8.34s             | 8.29s - 8.38s   | 928,119 bytes   | 1,810,104 bytes | 398 bytes    |
| kuma-ui                     | 1.6.4   | 10.14s            | 10.08s - 10.27s | 960,499 bytes   | 1,873,417 bytes | 354 bytes    |
| panda-css                   | 2.8.0   | 10.03s            | 9.89s - 10.22s  | 984,719 bytes   | 1,905,556 bytes | 18,567 bytes |
| chakra-ui                   | 3.38.0  | 18.27s            | 18.20s - 18.29s | 1,180,233 bytes | 2,455,735 bytes | 0 bytes      |
| mui                         | 9.6.0   | 11.24s            | 11.23s - 11.33s | 999,034 bytes   | 1,951,986 bytes | 0 bytes      |
| **devup-ui (per-file CSS)** | 1.1.2   | **7.67s**         | 7.59s - 7.71s   | 928,060 bytes   | 1,808,315 bytes | 325 bytes    |
| **devup-ui (single CSS)**   | 1.1.2   | **7.65s**         | 7.56s - 7.67s   | 928,060 bytes   | 1,808,483 bytes | 325 bytes    |

Turbopack:

| Library                                | Version | Median Build Time | Range         | Client Size   | Build Size      | CSS Size  |
| -------------------------------------- | ------- | ----------------- | ------------- | ------------- | --------------- | --------- |
| tailwindcss                            | 4.3.5   | 3.52s             | 3.37s - 3.54s | 573,336 bytes | 1,361,352 bytes | 653 bytes |
| **devup-ui (direct APIs, single CSS)** | 1.1.2   | **3.46s**         | 3.41s - 3.49s | 572,832 bytes | 1,360,831 bytes | 325 bytes |
| **devup-ui (static `.css.ts`)**        | 1.0.44  | **3.38s**         | 3.33s - 3.42s | 572,929 bytes | 1,361,069 bytes | 376 bytes |

The Turbopack ranges overlap, so the direct-API median is 0.05s (1.5%) ahead of Tailwind on this fixture and the two are effectively at parity. The 3 cold samples were Tailwind `3.37s, 3.52s, 3.54s`, direct Devup UI `3.49s, 3.41s, 3.46s`, and static `.css.ts` `3.33s, 3.38s, 3.42s`. The fixtures have comparable app shapes, not pixel-identical styling: Tailwind styles the leading paragraph and button more heavily, while Devup UI exercises typed component/style props. Treat these as build-pipeline results rather than a per-rule microbenchmark. Every `.css.ts` module runs on the full Boa evaluator, which adds about 20 ms for the first module and under 1 ms for each further one. CI compares the Devup UI rows with a checked baseline (see `benchmark-gate.js` for the rule) and fails on a regression beyond the measured noise.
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
