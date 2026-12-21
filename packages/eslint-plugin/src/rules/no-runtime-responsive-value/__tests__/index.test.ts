import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'
import { Linter } from 'eslint'

import { TypedRuleTester } from '../../no-unknown-style-spread/__tests__/typed-rule-tester'
import { noRuntimeResponsiveValue } from '../index'

describe('no-runtime-responsive-value', () => {
  const root = join(
    import.meta.dir,
    '../../no-unknown-style-spread/__tests__/fixtures',
  )
  const filename = join(root, 'case.tsx')
  const tester = new TypedRuleTester({
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: root },
    },
  })
  const imports =
    'import { Box, Center, type DevupProps } from "@devup-ui/react"; import * as UI from "@devup-ui/react";\n'
  const error = { messageId: 'runtimeResponsiveValue' as const }

  // Given real Devup types; When linting each source; Then only a value read
  // at runtime that can be an array reports.
  tester.run('no-runtime-responsive-value', noRuntimeResponsiveValue, {
    valid: [
      // The build reads an array written on the element
      'const a = <Box h={["48px", null, "40px"]} />',
      'function f(on: boolean) { return <Box h={on ? ["48px", null, "40px"] : "40px"} /> }',
      // A single value read at runtime becomes a CSS variable
      'function f(h: string) { return <Box h={h} /> }',
      'function f(h?: string | number) { return <Box h={h ?? "40px"} /> }',
      'function f(props: { h: string }) { return <Box h={props.h} /> }',
      'function f<T extends string>(h: T) { return <Box h={h} /> }',
      'function f<T>(h: T) { return <Box h={h as never} /> }',
      // Not a style: passed through to the element
      'function f(id: string[]) { return <Box id={id as never} className={id as never} /> }',
      'function f(items: string[]) { return <Box data-items={items} aria-label="x" /> }',
      'function f(h: string[]) { return <Box>{h}</Box> }',
      'function f(h: string[]) { return <Box h /> }',
      'function f(h: string[]) { return <Box h="1" w={/* none */} /> }',
      // Not a Devup component
      'function f(h: string[]) { return <div title={h as never} /> }',
      'function f(Box: (props: { h: string[] }) => null, h: string[]) { return <Box h={h} /> }',
      // Not read at runtime as far as the rule can prove
      'const sizes = ["48px", null, "40px"]; const a = <Box h={sizes} />',
      'declare function size(): string[]; const a = <Box h={size() as never} />',
    ].map((code) => ({ code: imports + code, filename })),
    invalid: [
      // The component of #1174
      'function Button({ h, ...props }: { h?: string | (string | null)[] }) { return <Center h={h ?? "40px"} /> }',
      'function f(h: string[]) { return <Box h={h} /> }',
      'function f(h: readonly (string | null)[]) { return <Box h={h} /> }',
      'function f(h: [string, null, string]) { return <Box h={h} /> }',
      'function f(props: { h: DevupProps["h"] }) { return <Box h={props.h} /> }',
      'function f(props: DevupProps) { return <Box minH={props.minH} /> }',
      'function f<T extends string | string[]>(h: T) { return <Box h={h} /> }',
      'function f(h: string | string[], on: boolean) { return <Box h={on ? h : "40px"} /> }',
      'function f(h: string | string[], on: boolean) { return <Box h={on && h} /> }',
      'function f(h: string[]) { return <UI.Flex px={h} /> }',
      'function f(h: string[]) { const height = h; return <Box h={height} /> }',
    ].map((code) => ({ code: imports + code, filename, errors: [error] })),
  })

  it('reports nothing under a parser that is not typescript-eslint', () => {
    const messages = new Linter().verify(
      'import { Box } from "@devup-ui/react"\nexport const App = (h) => <Box h={h} />\n',
      {
        files: ['**/*.jsx'],
        plugins: { devup: { rules: { rule: noRuntimeResponsiveValue } } },
        rules: { 'devup/rule': 'error' },
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      } as unknown as Linter.Config,
      'app.jsx',
    )
    expect(messages).toEqual([])
  })
})
