# @devup-ui/eslint-plugin

ESLint checks for Devup UI. Syntax-only rules follow the build's style positions and refusals. The opt-in typed spread guard additionally warns when style-capable runtime props would be passed through rather than styled.

## Usage

```js
// eslint.config.mjs
import devupUi from "@devup-ui/eslint-plugin";

export default [...devupUi.configs.recommended];
```

For the opt-in [type-aware unknown-spread guard](src/rules/no-unknown-style-spread/README.md),
use `configs.recommendedTypeChecked` and configure your lint project's parser services:

```js
export default [
  ...devupUi.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
];
```

The typed rule uses the separate `@devup-ui/type-checked` namespace so the presets
compose without redefining the existing plugin. `recommended` remains syntax-only.

The guard follows verified build value flow: style-capable runtime defaults and
runtime-first `rest || fallback` / `rest ?? fallback` spreads report because they
pass through without extracting styles. Known-first imported controls compose and
remain allowed. Mixed conditionals already refused by the build receive no extra
typed-spread diagnostic; unclassified expressions remain the build's decision.

## Rules

| Rule                                                                             | Checks                                                                                                                                                                           | Fix |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| [`css-utils-literal-only`](src/rules/css-utils-literal-only/README.md)           | values of `css`, `globalCss`, `keyframes`, `createGlobalStyle` and `<Global styles>` are known at build time, and `.css.ts` stylesheets read no global that does not exist there | no  |
| [`no-runtime-read`](src/rules/no-runtime-read/README.md)                         | what the build compiles away (`css`, `keyframes`, `styled`, `Box`...) is read only where it is called or rendered                                                                | no  |
| [`no-unknown-style-spread`](src/rules/no-unknown-style-spread/README.md)         | opt-in typed guard for runtime-rooted spreads whose types can carry Devup styles; concrete DOM-only props remain allowed                                                         | no  |
| [`no-runtime-responsive-value`](src/rules/no-runtime-responsive-value/README.md) | opt-in typed guard for style props given a runtime value whose type allows a responsive array, which only the build can expand                                                   | no  |
| [`no-duplicate-value`](src/rules/no-duplicate-value/README.md)                   | consecutive duplicate values of a responsive array                                                                                                                               | yes |
| [`no-useless-responsive`](src/rules/no-useless-responsive/README.md)             | responsive arrays with a single value                                                                                                                                            | yes |
| [`no-useless-fallback`](src/rules/no-useless-fallback/README.md)                 | fallback arrays in Emotion and vanilla-extract rules where only the last value applies                                                                                           | no  |
| [`no-useless-tailing-nulls`](src/rules/no-useless-tailing-nulls/README.md)       | trailing `null`s of a responsive array                                                                                                                                           | yes |
| [`no-typography-token-prefix`](src/rules/no-typography-token-prefix/README.md)   | `$` before a `typography` key                                                                                                                                                    | yes |
| [`prefer-media-shorthand`](src/rules/prefer-media-shorthand/README.md)           | `_media` entries and `@media` keys that have a shorthand prop                                                                                                                    | yes |
| [`style-order-range`](src/rules/style-order-range/README.md)                     | `styleOrder` is a number from 1 to 254                                                                                                                                           | no  |

Each rule's README shows only that rule's diagnostics. With a preset, one piece
of code can be reported by several rules: `css({ w: [1] })` is correct for
`css-utils-literal-only` but reported by `no-useless-responsive`, and
`[1, 1, null]` is reported by both `no-duplicate-value` and
`no-useless-tailing-nulls`.

## What counts as a style

The rules follow the build: the style props of Devup UI components, the arguments of `css`, `globalCss`, `keyframes` and `createGlobalStyle`, and the same through the import aliases the build compiles by default: `@emotion/react`, `@emotion/styled`, `styled-components` and `@vanilla-extract/css` (`styled`, `Global`, `style`, `globalStyle`). Props the component passes through (`data-*`, `aria-*`, handlers, `props`, `styleVars`), `.attrs()` arguments and plain data elsewhere are left alone. Vanilla-extract stylesheets (`.css.ts`, `.css.js`) are run as they are by the build, so the style rules skip them.

In the rules of Emotion, styled-components and vanilla-extract, the build reads a property's array as these libraries do, not as breakpoints: Emotion and vanilla-extract declare each value as a fallback (`color: ['red', 'blue']` becomes `color:red;color:blue`), and styled-components joins them with commas into one declaration. So `no-duplicate-value`, `no-useless-responsive` and `no-useless-tailing-nulls` skip those arrays, and `no-useless-fallback` warns where only the last fallback can apply. Packages added with `importAliases` read arrays as Devup UI does, so the rules check them.

## Build options

When the build plugin is given `package` or `importAliases`, give the rules the same values in the shared settings, so they read the same imports as the build:

```js
// eslint.config.mjs
export default [
  ...devupUi.configs.recommended,
  {
    settings: {
      "@devup-ui": {
        package: "@acme/ui",
        importAliases: { "@acme/styled": "styled", "@emotion/styled": false },
      },
    },
  },
];
```

The values merge with the default aliases as the build merges them: a string reads the default export as that export, `true` reads the named exports and `false` turns a default alias off. A value the build plugin would not take stops the lint run with the path of that setting.
