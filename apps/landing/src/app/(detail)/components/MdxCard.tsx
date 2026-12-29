import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { Box, css, VStack } from '@devup-ui/react'
import type { Locale } from 'next-intl'
import ReactMarkdown from 'react-markdown'

import { Code } from '@/components/Code'
import { _components } from '@/mdx-components'
import joinKoreanParticles from '@/utils/join-korean-particles'

import Card from './Card'
import MdxCardFooter from './MdxCardFooter'

export default async function MdxCard({
  src,
  demo,
  locale = 'en',
}: {
  src: string
  demo: React.ReactNode
  locale?: Locale
}) {
  const file = join(
    process.cwd(),
    'src/app/(detail)/components/[component]',
    src ?? 'button/demo/Variants.tsx',
  )
  const content = await readFile(file, {
    encoding: 'utf-8',
  })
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
  // `1_Default.ko.md` beside `1_Default.tsx` and `1_Default.ko.tsx`, or the English comment where there is none
  const translation =
    locale === 'en'
      ? undefined
      : await readFile(
          file.replace(/(?:\.[a-z]{2})?\.tsx$/u, `.${locale}.md`),
          {
            encoding: 'utf-8',
          },
        ).catch(() => undefined)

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
      {/* Examples show the colors a component has by itself. Names the theme of the site has as well are
          taken away here, so what the package falls back to is what is seen, or a color that is chosen for all
          examples. A name whose value is not there is as one that is taken away. The rule of the site for the
          breaks of Korean ends here as well, as a component has its own */}
      <Box
        bg="light-dark(#FFFFFF, #1B1B21)"
        borderRadius="9px 9px 0 0"
        pb="28px"
        pt="32px"
        px="24px"
        styleVars={{
          base: 'initial',
          border: 'initial',
          caption: 'initial',
          containerBackground: 'initial',
          error: 'initial',
          footerTitle: 'initial',
          inputDisabledText: 'initial',
          onPrimary: 'var(--exampleOn)',
          primary: 'var(--examplePrimary)',
          primaryActive: 'var(--exampleActive)',
          primaryBg: 'var(--exampleBg)',
          primaryHover: 'var(--exampleHover)',
          primaryLine: 'var(--exampleLine)',
          primaryText: 'var(--exampleText)',
          secondary: 'var(--exampleRange)',
          success: 'initial',
          text: 'initial',
          title: 'initial',
        }}
        wordBreak="normal"
      >
        {demo}
      </Box>
      <VStack pb="32px" pt="20px" px="24px">
        <ReactMarkdown
          components={markdownComponents}
          rehypePlugins={[joinKoreanParticles]}
        >
          {translation ?? normalizedComment ?? ''}
        </ReactMarkdown>
      </VStack>
      <MdxCardFooter code={normalizedCode}>
        <Code language="typescript" value={normalizedCode} />
      </MdxCardFooter>
    </Card>
  )
}
