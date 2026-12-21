import { join } from 'node:path'

import { describe } from 'bun:test'

import { noUnknownStyleSpread } from '../index'
import { TypedRuleTester } from './typed-rule-tester'

// A project's program augments React's interfaces: `@vercel/og` adds `tw` to
// `HTMLAttributes`, the `css` prop types add `css` to `Attributes`. An element
// takes those props like any other, so a DOM-typed spread carries no Devup
// style by them.
describe('no-unknown-style-spread with React augmented', () => {
  const root = join(import.meta.dir, 'fixtures-augmented')
  const filename = join(root, 'case.tsx')
  const tester = new TypedRuleTester({
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: root },
    },
  })
  const imports =
    'import { Box, type DevupProps } from "@devup-ui/react"; import type * as React from "react";\n'

  tester.run('no-unknown-style-spread', noUnknownStyleSpread, {
    valid: [
      'function f(props: React.HTMLAttributes<HTMLDivElement>) { return <Box {...props} /> }',
      'function f(props: React.ImgHTMLAttributes<HTMLImageElement>) { return <Box as="img" {...props} /> }',
      'function f(props: React.ComponentProps<"div">) { return <Box {...props} /> }',
      'function f(props: Omit<React.HTMLAttributes<HTMLDivElement>, "color">) { return <Box {...props} /> }',
      'function f({ children, ...props }: React.ComponentProps<"div">) { return <Box {...props}>{children}</Box> }',
      'function f(props: { tw?: string }) { return <Box {...props} /> }',
      'function f(props: { css?: string }) { return <Box {...props} /> }',
    ].map((code) => ({ code: imports + code, filename })),
    invalid: [
      'function f(props: DevupProps) { return <Box {...props} /> }',
      'function f(props: { bg?: string }) { return <Box {...props} /> }',
      'function f(props: React.HTMLAttributes<HTMLDivElement> & { bg?: string }) { return <Box {...props} /> }',
    ].map((code) => ({
      code: imports + code,
      filename,
      errors: [{ messageId: 'unknownStyleSpread' as const }],
    })),
  })
})
