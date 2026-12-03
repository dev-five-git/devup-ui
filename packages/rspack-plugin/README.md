# @devup-ui/rspack-plugin

> **Not published yet (0.x).** The API may change before the first release.

Compiles [Devup UI](https://devup-ui.com) at build time in
[Rspack](https://rspack.rs) without Rsbuild. With Rsbuild, use
`@devup-ui/rsbuild-plugin` instead.

```sh
npm install @devup-ui/react
npm install -D @devup-ui/rspack-plugin
```

```js
// rspack.config.mjs
import { DevupUIRspackPlugin } from '@devup-ui/rspack-plugin'
import { rspack } from '@rspack/core'

export default {
  entry: './src/main.tsx',
  resolve: { extensions: ['.tsx', '.ts', '.jsx', '.js'] },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
        exclude: /node_modules/,
        loader: 'builtin:swc-loader',
        options: {
          jsc: {
            parser: { syntax: 'typescript', tsx: true },
            transform: { react: { runtime: 'automatic' } },
          },
        },
        type: 'javascript/auto',
      },
      // Devup UI emits plain CSS imports; Rspack bundles them natively
      { test: /\.css$/, type: 'css/auto' },
    ],
  },
  plugins: [
    new DevupUIRspackPlugin({
      // Write the stylesheets the dev server reloads
      watch: process.env.NODE_ENV === 'development',
    }),
    new rspack.HtmlRspackPlugin(),
  ],
}
```

Rspack implements the Webpack plugin and loader APIs that
`@devup-ui/webpack-plugin` uses, so this package runs that plugin and its
loaders against the Rspack compiler. The options are the Webpack plugin's:

| Option | Default | |
| --- | --- | --- |
| `singleCss` | `false` | Emit every style in one stylesheet instead of one per chunk |
| `watch` | `false` | For a development compiler (`rspack dev`, or `mode: 'development'` with Rspack's default cache): keep the stylesheets in step with every rebuild |
| `include` | `[]` | Packages in `node_modules` whose Devup UI code is compiled as well |
| `atomHoist` | `2` | Hoist styles shared by this many entries into `devup-ui.css`; `0` disables it |
| `devupFile` | `devup.json` | |
| `distDir` | `df` | Where the theme types (`df/theme.d.ts`) are written |
| `cssDir` | `df/devup-ui` | Where the stylesheets the compiled imports name are written |
| `prefix` | | A prefix for every class name |
| `debug` | `false` | Readable class names |
| `licenseBanner` | `true` | Start every stylesheet with the license comment |
| `engine` | `'native'` | `'wasm'` selects the WebAssembly engine |
| `package`, `importAliases`, `shorthands`, `stylex` | | As in the other plugins |
