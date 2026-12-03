import { DevupUIRspackPlugin } from '@devup-ui/rspack-plugin'
import { rspack } from '@rspack/core'

export default {
  mode: 'production',
  entry: './src/main.jsx',
  resolve: { extensions: ['.jsx', '...'] },
  output: { clean: true },
  optimization: { minimize: false },
  module: {
    rules: [
      {
        test: /\.jsx$/,
        loader: 'builtin:swc-loader',
        options: {
          jsc: {
            parser: { syntax: 'ecmascript', jsx: true },
            transform: { react: { runtime: 'automatic' } },
          },
        },
        type: 'javascript/auto',
      },
      { test: /\.css$/, type: 'css/auto' },
    ],
  },
  plugins: [
    new DevupUIRspackPlugin({
      singleCss: process.env.RELEASE_SINGLE_CSS === '1',
    }),
    new rspack.HtmlRspackPlugin({
      publicPath: '/',
      templateContent:
        '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Release compatibility</title></head><body><div id="root"></div></body></html>',
    }),
  ],
}
