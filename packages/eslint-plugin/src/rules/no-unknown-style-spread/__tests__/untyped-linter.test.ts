import { describe, expect, it } from 'bun:test'
import { Linter } from 'eslint'
import { parser } from 'typescript-eslint'

import { noUnknownStyleSpread } from '../index'

describe('no-unknown-style-spread without type information', () => {
  const code =
    'import { Box } from "@devup-ui/react"\nexport const App = (props) => <Box {...props} />\n'
  const config = {
    files: ['**/*.{jsx,tsx}'],
    plugins: { devup: { rules: { rule: noUnknownStyleSpread } } },
    rules: { 'devup/rule': 'error' },
  } as unknown as Linter.Config

  it('reports nothing under a parser that is not typescript-eslint', () => {
    const messages = new Linter().verify(
      code,
      {
        ...config,
        languageOptions: {
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      'app.jsx',
    )
    expect(messages).toEqual([])
  })

  it('still fails under typescript-eslint without type information', () => {
    expect(() =>
      new Linter().verify(
        code,
        { ...config, languageOptions: { parser } } as Linter.Config,
        'app.tsx',
      ),
    ).toThrow('requires type information')
  })
})
