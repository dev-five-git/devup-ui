import { globalCss } from '@devup-ui/react'

/**
 * The class name of buttons and fields that take the font of the page. Browsers draw them in a font
 * of their own.
 */
export const pageFont = 'devup-page-font'

// In the base layer and with no specificity, so a `typography` and any other font they are given win
globalCss({ ':where(.devup-page-font)': { fontFamily: 'inherit' } })
