# no-runtime-responsive-value

Opt-in, type-aware guard for style props that receive a value read at runtime
whose type allows an array.

A responsive array becomes one class per breakpoint only where the build can
read it: written on the element, or in a constant the build resolves. A value
the build cannot read is set as a single CSS variable, so an array arriving at
runtime becomes one invalid value (`--h: 48px,,,,40px`) and the style silently
falls back.

```tsx
import { Center } from "@devup-ui/react";

function Button({ h }: { h?: string | (string | null)[] }) {
  return <Center h={h ?? "40px"} />; // report: `h` can be an array at runtime
}

function Sized({ h }: { h?: string }) {
  return <Center h={h ?? "40px"} />; // allowed: a single value
}

const a = <Center h={["48px", null, null, null, "40px"]} />; // allowed: the build reads it
```

The rule reports only when all of these hold:

1. The attribute is on a Devup UI component and is read as a style (not an
   event handler, a `data-`/`aria-` attribute or another prop the component
   passes through).
2. A value the expression can give is provably runtime-rooted, as in
   [`no-unknown-style-spread`](../no-unknown-style-spread/README.md): a
   parameter, a member of one, or a local alias of one. Each side of a
   conditional or a logical expression is read on its own.
3. That value's TypeScript type can be an array or a tuple, directly, in a
   union, or through a type parameter's constraint.

To fix a report, narrow the prop's type to a single value, or let callers pass
the breakpoints as separate props that the component writes as an array.

The rule reads TypeScript types, so it needs typed linting with
typescript-eslint's parser. Where the linter parses without it (oxlint, or
ESLint with another parser) the rule reports nothing.
