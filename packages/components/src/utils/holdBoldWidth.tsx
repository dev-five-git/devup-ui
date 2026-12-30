import { Box } from '@devup-ui/react'
import { Fragment, type ReactNode } from 'react'

/** Text as wide as it is in bold, so what turns bold does not move the ones after it */
function BoldWidth({ text }: { text: string }) {
  return (
    <Box
      _after={{
        content: 'attr(data-text)',
        fontWeight: 600,
        h: '0',
        letterSpacing: '-0.02em',
        overflow: 'hidden',
        visibility: 'hidden',
      }}
      as="span"
      data-text={text}
      display="inline-grid"
      justifyItems="center"
      selectors={{ '&:lang(ja)::after': { letterSpacing: '0' } }}
      styleOrder={1}
      whiteSpace="pre"
    >
      {text}
    </Box>
  )
}

/** Content with each run of text in a `BoldWidth` */
export function holdBoldWidth(children: ReactNode) {
  const content: ReactNode[] = []
  let text = ''
  const endText = () => {
    if (text) content.push(<BoldWidth key={content.length} text={text} />)
    text = ''
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (typeof child === 'string' || typeof child === 'number') {
      text += child
    } else if (child != null && typeof child !== 'boolean') {
      endText()
      content.push(<Fragment key={content.length}>{child}</Fragment>)
    }
  }
  endText()
  return content
}
