import { Box } from '@devup-ui/react'
import { type ComponentProps } from 'react'

export const Table = ({ ...props }: ComponentProps<'table'>) => {
  return (
    <Box borderRadius="0.5rem" overflowX="auto">
      <Box
        {...props}
        as="table"
        borderCollapse="collapse"
        borderSpacing={0}
        whiteSpace="nowrap"
      />
    </Box>
  )
}

/** Names that are read in pairs. They wrap in their cells, so that both of a pair are on the screen */
export const PairTable = ({ ...props }: ComponentProps<'table'>) => {
  return (
    <Box borderRadius="0.5rem" overflowX="auto">
      <Box
        {...props}
        as="table"
        borderCollapse="collapse"
        borderSpacing={0}
        selectors={{
          // Safari does not break after a hyphen where Korean is kept together
          '& code': { wordBreak: 'normal' },
          '& th': { w: [null, null, null, '300px'] },
        }}
      />
    </Box>
  )
}

export const TableBody = ({ ...props }: ComponentProps<'tbody'>) => {
  return <Box {...props} as="tbody" />
}

export const TableCell = ({ ...props }: ComponentProps<'th'>) => {
  return <Box {...props} as="td" padding="0.5rem 1rem" typography="bodyReg" />
}

/** Text of a cell that wraps. It is not on the cell, as browsers differ in what `max-width` does to one */
export const TableCellText = ({ ...props }: ComponentProps<'div'>) => {
  return (
    <Box
      {...props}
      maxW={['280px', '360px']}
      w="max-content"
      whiteSpace="normal"
    />
  )
}

export const TableHead = ({ ...props }: ComponentProps<'thead'>) => {
  return (
    <Box
      {...props}
      as="thead"
      selectors={{
        '& tr': {
          bg: '$cardBg',
        },
      }}
    />
  )
}

export const TableHeaderCell = ({ ...props }: ComponentProps<'th'>) => {
  return (
    <Box
      {...props}
      as="th"
      padding="0.5rem 1rem"
      textAlign="left"
      typography="bodyBold"
    />
  )
}

export const TableRow = ({ ...props }: ComponentProps<'tr'>) => {
  return (
    <Box
      {...props}
      as="tr"
      borderBottom="1px solid var(--border, #E4E4E4)"
      selectors={{
        '& + &:last-of-type': {
          borderBottom: 'none',
        },
      }}
    />
  )
}
