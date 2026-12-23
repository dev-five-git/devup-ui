import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { IconCircleAlert } from './icons'

interface FieldErrorProps {
  id: string
  className?: string
  /** For a field too narrow to break it in: it is as wide as the place the field is in */
  wide?: boolean
  /** In a row that takes the room under the field for it */
  inRow?: boolean
  children: ReactNode
}

/** What is wrong with a field, under it. It takes room there, and breaks at the width of the field */
export function FieldError({
  id,
  className,
  wide,
  inRow,
  children,
}: FieldErrorProps) {
  return (
    <Flex
      className={className}
      color="var(--error, light-dark(#DB0F50, #FA6F84))"
      flex={inRow ? '1' : 'none'}
      fontSize="12px"
      gap="4px"
      id={id}
      letterSpacing="-0.01em"
      // As tall as the icon, which is beside the first line
      lineHeight="16px"
      maxW="100%"
      minW={wide || inRow ? '0' : '100%'}
      mt={inRow ? '0' : '4px'}
      overflowWrap="anywhere"
      role="alert"
      styleOrder={1}
      w={wide || inRow ? 'auto' : '0'}
      // Korean goes to the next line between words
      wordBreak="keep-all"
    >
      <IconCircleAlert />
      <Box as="span" minW="0">
        {children}
      </Box>
    </Flex>
  )
}
