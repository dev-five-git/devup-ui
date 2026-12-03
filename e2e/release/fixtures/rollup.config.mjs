import { DevupUI } from '@devup-ui/rollup-plugin'
import commonjs from '@rollup/plugin-commonjs'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import replace from '@rollup/plugin-replace'
import ts from '@typescript/typescript6'

import { htmlPage } from './html-page.mjs'

export default {
  input: 'src/main.jsx',
  output: { dir: 'dist', format: 'es' },
  plugins: [
    DevupUI({ singleCss: process.env.RELEASE_SINGLE_CSS === '1' }),
    nodeResolve({
      browser: true,
      extensions: ['.mjs', '.js', '.jsx', '.json'],
    }),
    commonjs(),
    replace({
      preventAssignment: true,
      values: { 'process.env.NODE_ENV': JSON.stringify('production') },
    }),
    {
      name: 'release-jsx',
      transform(code, id) {
        if (!id.endsWith('.jsx')) return null
        return ts.transpileModule(code, {
          compilerOptions: {
            jsx: ts.JsxEmit.ReactJSX,
            target: ts.ScriptTarget.ESNext,
            module: ts.ModuleKind.ESNext,
          },
          fileName: id,
        }).outputText
      },
    },
    htmlPage(),
  ],
}
