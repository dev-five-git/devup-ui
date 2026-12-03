# @devup-ui/rollup-plugin

> **Not published yet (0.x).** The API may change before the first release.

Compiles [Devup UI](https://devup-ui.com) at build time in
[Rollup](https://rollupjs.org), [Rolldown](https://rolldown.rs) and
[tsdown](https://tsdown.dev). One package serves all three: Rolldown runs
Rollup plugins, and tsdown runs Rolldown plugins.

```sh
npm install @devup-ui/react
npm install -D @devup-ui/rollup-plugin
```

## Rollup

```js
// rollup.config.mjs
import commonjs from '@rollup/plugin-commonjs'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import replace from '@rollup/plugin-replace'
import swc from '@rollup/plugin-swc'
import { DevupUI } from '@devup-ui/rollup-plugin'

export default {
  input: 'src/main.tsx',
  output: { dir: 'dist', format: 'es' },
  plugins: [
    DevupUI(),
    nodeResolve({
      browser: true,
      extensions: ['.mjs', '.js', '.jsx', '.ts', '.tsx', '.json'],
    }),
    commonjs(),
    replace({
      preventAssignment: true,
      values: { 'process.env.NODE_ENV': JSON.stringify('production') },
    }),
    swc({
      swc: {
        jsc: {
          parser: { syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
        },
      },
    }),
  ],
}
```

The plugin's `transform` hook runs first (`order: 'pre'`), so it reads the
source as written, before the plugin that compiles TypeScript and JSX.

## Rolldown

```js
// rolldown.config.mjs
import { DevupUI } from '@devup-ui/rollup-plugin'
import { defineConfig } from 'rolldown'

export default defineConfig({
  input: 'src/main.tsx',
  output: { dir: 'dist' },
  plugins: [DevupUI()],
})
```

## tsdown

```ts
// tsdown.config.ts
import { DevupUI } from '@devup-ui/rollup-plugin'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.tsx'],
  plugins: [DevupUI()],
})
```

## Stylesheets

Rollup has no CSS pipeline of its own, so the plugin emits the stylesheets as
assets once every module is compiled:

- `devup-ui.css` holds the theme, the global styles and the shared styles;
- each chunk with styles gets a stylesheet named after it (`main.css`,
  `Lazy.css`, ...) with the styles of its modules.

With `singleCss: true`, every style is in `devup-ui.css`. The assets follow
`output.assetFileNames` (`assets/[name]-[hash][extname]` by default). Link them
from your HTML, or let an HTML plugin such as `@rollup/plugin-html` link every
emitted stylesheet. Nothing loads a stylesheet at runtime, so the stylesheet of
a lazily loaded chunk has to be linked up front as well; `singleCss: true` is
the simplest setup for an application with code splitting.

`process.env.DEVUP_UI_DEFAULT_THEME`, which `@devup-ui/react` reads, is
replaced with the default theme of `devup.json`, as Vite and Webpack define it.

## Library mode

A component library built with Devup UI can ship its components uncompiled and
let the application compile them, as with the Vite plugin:

```ts
// tsdown.config.ts
export default defineConfig({
  entry: ['src/index.tsx'],
  external: [/^@devup-ui\//, /^react/],
  plugins: [DevupUI({ extractCss: false })],
})
```

The application lists the library in `include`, or its components stay
uncompiled and throw "Cannot run on the runtime":

```js
DevupUI({ include: ['your-ui-library'] })
```

## Watch mode

`rollup --watch`, `rolldown --watch` and `tsdown --watch` rebuild the
stylesheets with every change. A change to `devup.json`, a config it
`extends` or the project's Tailwind CSS reloads the theme and compiles the
cached modules again; a deleted module's styles leave the stylesheets. A broken
`devup.json` fails a one-shot build, while a watcher reports it and keeps
running until it is fixed.

## Options

| Option | Default | |
| --- | --- | --- |
| `singleCss` | `false` | Emit every style in `devup-ui.css` |
| `extractCss` | `true` | `false` is library mode: no compilation, only the theme types |
| `include` | `[]` | Packages in `node_modules` whose Devup UI code is compiled as well |
| `root` | Rolldown's `cwd`, else the working directory | Where `devup.json`, `tsconfig.json` and the `src` and `app` source roots are read from |
| `devupFile` | `devup.json` | |
| `distDir` | `df` | Where the theme types (`df/theme.d.ts`) are written |
| `cssDir` | `df/devup-ui` | The stylesheet directory the compiled imports name |
| `prefix` | | A prefix for every class name |
| `debug` | `false` | Readable class names |
| `licenseBanner` | `true` | Start every stylesheet with the license comment |
| `engine` | `'native'` | `'wasm'` selects the WebAssembly engine |
| `package`, `importAliases`, `shorthands`, `stylex` | | As in the other plugins |

Atom hoisting (`atomHoist` of the Vite plugin) is not available: Rollup has no
notion of routes to count.
