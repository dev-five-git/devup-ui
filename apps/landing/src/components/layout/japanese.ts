import { css } from '@devup-ui/react'

/** The faces of Pretendard JP, each with some of the letters. A browser gets only the ones a page needs */
export const JAPANESE_FONT =
  '/fonts/pretendard-jp/pretendardvariable-jp-dynamic-subset.css'

/**
 * The type of the Japanese pages. The sizes are those of the theme. Kanji fill their whole square, so they need
 * the room between letters that the theme takes away, and more of it between lines.
 */
export const japanese = css({
  lineBreak: 'strict',
  // No letter or two alone in the last line
  textWrap: 'pretty',
  selectors: {
    '&, & :not(code, pre, .typo-code, :is(code, pre, .typo-code) *)': {
      fontFamily: "'Pretendard JP Variable', Pretendard, sans-serif",
    },
    '& :is(code, .typo-code)': {
      fontFamily: "D2Coding, 'Pretendard JP Variable', monospace",
      letterSpacing: '0',
    },
    '& [class*="typo-"]': { letterSpacing: '0' },
    '& :is(.typo-textL, .typo-body, .typo-bodyReg, .typo-bodyBold)': {
      lineHeight: '1.7',
    },
    '& :is(.typo-textS, .typo-textSbold, .typo-caption, .typo-captionBold, .typo-small, .typo-smallBold, .typo-footerMenu)':
      { lineHeight: '1.5' },
    '& :is(.typo-h1, .typo-h2, .typo-h3, .typo-h4, .typo-h5, .typo-h6, .typo-h6Reg)':
      {
        lineHeight: '1.4',
        overflowWrap: 'break-word',
        wordBreak: 'auto-phrase',
      },
    '& :is(button, [class*="typo-button"])': {
      overflowWrap: 'break-word',
      wordBreak: 'auto-phrase',
    },
  },
})
