# Benchmark fixtures

Each comparison fixture renders the same page, so build time and CSS size are
measured for the same styling. The devup-ui-only stress apps
(`next-devup-ui-collapse` and the extra `vinext-devup-ui` routes) are not part
of this comparison.

The `next-devup-ui-large*` apps are written by `large-app.mjs`: 30 routes, each
rendering 10 of 300 components through one barrel.
`next-devup-ui-large-styled-turbo` runs it with `--styled`, which adds one
`styled(Link)` (`next/link`) to each of the 300 components, so the gate tracks
how `styled(Component)` compiles without changing the other large apps.

`next-tailwind-large` (Webpack) and `next-tailwind-large-turbo` (Turbopack) run
it with `--tailwind`, which writes the same routes, components and styles with
Tailwind utility classes. They are the controls of the large Devup UI rows
(`control` in `benchmark-manifest.json`): `devup-ui-large` and
`devup-ui-large-wasm` are compared with `tailwind-large`, and the other
Turbopack large rows with `tailwind-large-turbo`. The shared tokens become `@theme`
colors; a Devup UI number is 4px per unit, as in the Tailwind spacing scale, so
padding and gap use `p-*` and `gap-*`, while the radius and font size use
arbitrary pixel values and the 480px breakpoint is `min-[480px]:`. Tailwind
wraps `hover:` in `@media (hover: hover)`. The generated sources are
gitignored, which Tailwind's source detection skips, so `global.css` names them
with `@source`.

The styled variant also renders one `next/link` per component, and those 300
links cost a build time of their own: in Next.js each one is a client
component a server component renders. `next-tailwind-large-link-turbo` runs
`large-app.mjs` with `--tailwind --styled`, which renders the same link in each
Tailwind component, colored and without the underline as `styled(Link)` gives
it. It is the control of `devup-ui-large-styled-turbo`, so that row measures
the styled app against an app that renders the same links.
`bun benchmark-refresh.js --trend devup-ui-large-styled-turbo tailwind-large-turbo`
still prints its history against the Tailwind app without links.

## Page spec

| Element                                   | Styling                                                                                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<p>` Track & field champions:            | Inline `style={{ backgroundColor: 'blue' }}`, the same in every fixture                                                                                        |
| `<section data-testid="box">`             | `background: var(--text)`, `color` from state (`yellow`, then `blue`), `cursor: pointer`, `font-size: 32px`, `position: relative`, 28px top and bottom padding |
| `<section>:hover`                         | `background: yellow`, `cursor: cell`                                                                                                                           |
| Two `<div>hello</div>` inside the section | Unstyled                                                                                                                                                       |
| `<span>text</span>`                       | `color: var(--text)`                                                                                                                                           |
| `<div>hello</div>`                        | `color: green` when enabled, otherwise `blue`, `font-size: 32px`, `padding-right: 20px`                                                                        |
| `<div>hello</div>`                        | `font-size: 12px`, and `32px` at `min-width: 480px`, the second Devup UI breakpoint                                                                            |
| `<button>Change</button>`                 | Unstyled; switches the color to `blue` and toggles the enabled state                                                                                           |

No fixture applies a CSS reset. `--text` is left undefined, as in the Devup UI
fixture, which has no `devup.json`.

## How each library expresses it

| Fixture                                                                        | Notes                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next-devup-ui`, `-single`, `-turbo`, `-single-turbo`, `vinext-devup-ui` (`/`) | Style props. A numeric `fontSize` is scaled by 4, so the page uses `fontSize={8}` for 32px and `fontSize={[3, 8]}` for 12px/32px. The dynamic color compiles to a CSS variable.                                                                                                                                                                 |
| `next-vanilla-extract`, `next-vanilla-extract-devup-ui`                        | `style()` with `@media`. The dynamic color goes through a `--box-color` variable that the page sets inline, since `@vanilla-extract/dynamic` is not a dependency.                                                                                                                                                                               |
| `next-tailwind`, `next-tailwind-turbo`                                         | Arbitrary values (`text-[32px]`, `bg-(--text)`, `min-[480px]:`) for the exact values, and `text-(--box-color)` with an inline variable for the dynamic color. Preflight is left out by importing only `theme.css` and `utilities.css`. Tailwind wraps `hover:` in `@media (hover: hover)`.                                                      |
| `next-tailwind-turbo-devup-ui`                                                 | The same classes compiled by Devup UI, except `sm:` for the 480px breakpoint, because `sm` maps to the second Devup UI breakpoint and `min-[…]` is not supported there. Hover is also wrapped in `@media (hover: hover)`.                                                                                                                       |
| `next-stylex`, `next-stylex-turbo`, `next-stylex-turbo-devup-ui`               | `stylex.create` with a dynamic style function for the color and a media query on `fontSize`. StyleX adds `:not(#\#)` specificity guards and an `@property` rule for its dynamic variable.                                                                                                                                                       |
| `next-kuma-ui`                                                                 | Style props, with `kuma.config.ts` setting the `sm` breakpoint to 480px. Kuma UI falls back to its runtime for the dynamic and conditional colors, so those rules are not in the static CSS.                                                                                                                                                    |
| `next-panda-css`                                                               | Style props with string sizes, `preflight: false`, and `sm` set to `30rem` (480px). Panda cannot extract a runtime value, so the color uses a `--box-color` variable. Its hover selector also matches `[data-hover]`, and the CSS still contains the `@pandacss/preset-panda` token variables.                                                  |
| `next-chakra-ui`                                                               | Style props with string sizes and the default `sm` breakpoint (30rem, 480px). Preflight is turned off with `createSystem(defaultConfig, { preflight: false })`, but Chakra still injects its token variables and global styles at runtime, and wraps hover in `@media (hover: hover)`. Styles are injected by Emotion, so there is no CSS file. |
| `next-mui`                                                                     | `sx` with `bgcolor` and a raw `@media (min-width: 480px)` key, since the default MUI `sm` breakpoint is 600px. Styles are injected by Emotion, so there is no CSS file.                                                                                                                                                                         |

All Next.js fixtures use `next.config.ts`, except `next-devup-ui-single-turbo`
and the mixed `*-devup-ui` fixtures, which keep `next.config.mjs`. A
`next.config.ts` is part of the TypeScript program, so the extension changes
the size of `.tsbuildinfo` (about 28 KB).

## Dev-server benchmark

`benchmark-dev.js` (the `benchmark-dev` CI job) runs the dev server of each
target in `benchmark-dev-manifest.json` and measures, from a cold start (the
bundler cache and `df/` removed):

- **Ready**: spawn until the dev server prints that it is ready.
- **First styled page**: spawn until headless Chromium computes the styled
  `font-size: 32px` of `[data-testid=box]`.
- **HMR**: the write of a plain style edit (the background of
  `[data-testid=box]`, a new color each time) until the page computes it.

Each Devup UI app is compared with the Tailwind app of the same bundler: the
page spec above for Next.js with Turbopack (`next-devup-ui-turbo`,
`next-tailwind-turbo`) and with Webpack (`next-devup-ui`, `next-tailwind`),
and the same page as a client-rendered React app for Vite (`vite-devup-ui`,
`vite-tailwind` with `@tailwindcss/vite`) and Rsbuild (`rsbuild-devup-ui`,
`rsbuild-tailwind` with `@tailwindcss/postcss`, the integration Tailwind
documents for Rsbuild). The Devup UI edit changes `bg="$text"`, the Tailwind
edit changes `bg-(--text)` to an arbitrary `bg-[#…]`.

Sessions run in rounds in a rotating order; the first round and the first
edits of every session are warm-ups and dropped, and every metric is the
median of the rest. `benchmark-dev-check.js` fails a Devup UI row whose
ratio to its control grows beyond the noise measured over the calibration
runs in `benchmark-dev-baseline.json` (the rule is in `benchmark-dev-gate.js`),
and every run on main is recorded in `benchmark/dev-history.json`.
