import { globalCss } from '@devup-ui/react'

/**
 * The class name of buttons and fields that take the font of the page. Browsers draw them in a font
 * of their own.
 */
export const pageFont = 'devup-page-font'

// In the base layer and with no specificity, so a `typography` and any other font they are given win
globalCss({ ':where(.devup-page-font)': { fontFamily: 'inherit' } })

// Next.js writes `light-dark(a, b)` as `var(--lightningcss-light, a) var(--lightningcss-dark, b)`,
// and empties one of the two where a page has a `color-scheme`. A page without one got both, which is
// no color at all. An empty dark one leaves the light color, as `light-dark()` does by itself, and
// does not give the page a `color-scheme` it did not ask for. It has to be in the base layer: the
// theme says the same of its dark variant in a layer above, and would lose to a rule without one
void globalCss`
  @layer b {
    :where(:root) {
      --lightningcss-dark: ;
    }
  }
`
