// What a project's dependencies and generated files add to React's own
// types: `tw` as `@vercel/og` declares it (pulled in by `vinext/types`), and
// the `css` prop as `@devup-ui/react/compat/css-prop` declares it
import 'react'

declare module 'react' {
  // The name React gives the parameter: a merged declaration repeats it
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface HTMLAttributes<T> {
    tw?: string
  }
  interface Attributes {
    css?: string
  }
}
