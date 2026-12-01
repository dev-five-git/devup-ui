import { DevupUIRspackPlugin } from '@devup-ui/rspack-plugin'
import { defineConfig } from '@rspack/cli'
import { rspack } from '@rspack/core'

const development = process.env.NODE_ENV === 'development'

export default defineConfig({
  entry: './src/main.tsx',
  output: { clean: true },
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
      { test: /\.css$/, type: 'css/auto' },
    ],
  },
  plugins: [
    new DevupUIRspackPlugin({ watch: development }),
    new rspack.HtmlRspackPlugin({
      title: 'Devup UI on Rspack',
      templateContent:
        '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>Devup UI on Rspack</title></head><body><div id="root"></div></body></html>',
    }),
  ],
})
