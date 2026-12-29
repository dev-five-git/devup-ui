import { Box, css, Text } from '@devup-ui/react'
import type { MDXComponents } from 'mdx/types'
import { isValidElement, type ReactNode } from 'react'

import { Code } from './components/Code'
import {
  Table,
  TableBody,
  TableCell,
  TableCellText,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './components/mdx/components/Table'
import { Link } from './i18n/navigation'

interface MarkdownCodeProps extends React.ComponentProps<'code'> {
  inline?: boolean
  node?: unknown
}

function getNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(getNodeText).join('')
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return getNodeText(node.props.children)
  }
  return ''
}

function getHeadingId(children: ReactNode): string {
  return getNodeText(children)
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

/** Bold text in a heading is as bold as the heading, which is bold itself */
const heading = css({ selectors: { '& strong': { fontWeight: 'inherit' } } })

export const _components = {
  a({ href, ...props }: React.ComponentProps<'a'>) {
    return <Link {...props} href={href ?? '#'} />
  },
  code({ inline, className, children, ...props }: MarkdownCodeProps) {
    const match = /language-(\w+)/.exec(className || '')
    return !inline && match ? (
      <Code
        language={match[1]}
        value={String(children).replace(/\n$/, '')}
        {...props}
      />
    ) : (
      <code className={className} {...props}>
        {children}
      </code>
    )
  },
  h1({ children }: { children: React.ReactNode }) {
    return (
      <Text
        as="h1"
        className={heading}
        color="$title"
        id={getHeadingId(children)}
        scrollMarginTop="100px"
        typography="h1"
      >
        {children}
      </Text>
    )
  },
  h2({ children }: { children: React.ReactNode }) {
    return (
      <Text
        as="h2"
        className={heading}
        color="$title"
        id={getHeadingId(children)}
        scrollMarginTop="100px"
        typography="h2"
      >
        {children}
      </Text>
    )
  },
  h3({ children }: { children: React.ReactNode }) {
    return (
      <Text
        as="h3"
        className={heading}
        color="$title"
        id={getHeadingId(children)}
        scrollMarginTop="100px"
        typography="h3"
      >
        {children}
      </Text>
    )
  },
  h4({ children }: { children: React.ReactNode }) {
    return (
      <Text
        as="h4"
        className={heading}
        color="$title"
        id={getHeadingId(children)}
        scrollMarginTop="100px"
        typography="h6"
      >
        {children}
      </Text>
    )
  },
  ul({ children }: { children: React.ReactNode }) {
    return (
      <Box as="ul" pl="24px">
        {children}
      </Box>
    )
  },
  ol({ children, start }: React.ComponentProps<'ol'>) {
    return (
      <Box as="ol" pl="24px" start={start}>
        {children}
      </Box>
    )
  },
  li({ children }: { children: React.ReactNode }) {
    return (
      <Box
        as="li"
        selectors={{ '& + &, & > ul, & > ol': { mt: '4px' } }}
        typography="bodyReg"
      >
        {children}
      </Box>
    )
  },
  p({ children }: { children: React.ReactNode }) {
    return (
      <Text as="p" color="$text" m="0" typography="bodyReg">
        {children}
      </Text>
    )
  },
  pre({ children }: { children: React.ReactNode }) {
    return <Box as="pre">{children}</Box>
  },
  table({ children }: { children: React.ReactNode }) {
    return <Table>{children}</Table>
  },
  thead({ children }: { children: React.ReactNode }) {
    return <TableHead>{children}</TableHead>
  },
  tbody({ children }: { children: React.ReactNode }) {
    return <TableBody>{children}</TableBody>
  },
  tr({ children }: { children: React.ReactNode }) {
    return <TableRow>{children}</TableRow>
  },
  th({ children }: { children: React.ReactNode }) {
    return <TableHeaderCell>{children}</TableHeaderCell>
  },
  td({ children }: { children: React.ReactNode }) {
    return (
      <TableCell>
        <TableCellText>{children}</TableCellText>
      </TableCell>
    )
  },
}

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    ...components,
    ..._components,
  }
}
