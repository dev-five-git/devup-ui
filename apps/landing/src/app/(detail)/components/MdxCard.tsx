import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { Box, css, VStack } from '@devup-ui/react'
import ReactMarkdown from 'react-markdown'

import { Code } from '@/components/Code'
import { _components } from '@/mdx-components'

import Card from './Card'
import MdxCardFooter from './MdxCardFooter'

export default async function MdxCard({
  src,
  demo,
}: {
  src: string
  demo: React.ReactNode
}) {
  const content = await readFile(
    join(
      process.cwd(),
      'src/app/(detail)/components/[component]',
      src ?? 'button/demo/Variants.tsx',
    ),
    {
      encoding: 'utf-8',
    },
  )
  // extract comment
  const comment = content.match(/\/\*\*[\s\S]*?\*\//)?.[0]
  const code = comment ? content.replace(`\n${comment}`, '') : content
  const markdownComponents = _components as React.ComponentProps<
    typeof ReactMarkdown
  >['components']
  const normalizedCode = code
    .split('\n')
    .map((line) => line.replaceAll('  ', '    '))
    .join('\n')
  const normalizedComment = comment
    ?.replace(/\/\*\*|\*\//g, '')
    ?.replace(/^\s*\*\s*/gm, '')

  return (
    <Card
      className={css({
        _active: {
          transform: 'none',
        },
        _hover: {
          boxShadow: 'none',
        },
        borderRadius: '10px',
        border: '1px solid $border',
        bg: '$containerBackground',
        maxW: '100%',
        flexShrink: 0,
        cursor: 'default',
        mb: '20px',
        _lastChild: {
          mb: '0',
        },
        typography: 'bodyReg',
        color: '$text',
        whiteSpace: 'pre-wrap',
      })}
    >
      <VStack gap="30px" px="24px" py="32px">
        {/* The caption of the site is too faint for components, and other pages use it.
            Its dark cards are as dark as the lines of a calendar, the handle of a sheet, the line of a menu, the track of a slider and of a progress bar, and the ring of an uploader, which they hide.
            It has a title of a footer of its own too, and a secondary that hides the primary text on what is chosen */}
        <Box
          styleVars={{
            caption: 'light-dark(#787878, #A0A0A0)',
            footerTitle: '#F2F2F2',
            menuLine: 'light-dark(#E0E0E0, #4D4D4D)',
            popupBorder: 'light-dark(#E0E0E0, #4D4D4D)',
            secondary: 'light-dark(#E3E0F2, #272331)',
            sliderTrack: 'light-dark(#E0E0E0, #4D4D4D)',
            toggleBg: 'light-dark(#E4E4E4, #4D4D4D)',
            track: 'light-dark(#E0E0E0, #4D4D4D)',
            uploaderBorder: 'light-dark(#E0E0E0, #4D4D4D)',
          }}
        >
          {demo}
        </Box>
        <ReactMarkdown components={markdownComponents}>
          {normalizedComment ?? ''}
        </ReactMarkdown>
      </VStack>
      <MdxCardFooter code={normalizedCode}>
        <Code language="typescript" value={normalizedCode} />
      </MdxCardFooter>
    </Card>
  )
}
