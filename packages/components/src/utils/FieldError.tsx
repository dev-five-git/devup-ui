import { Text } from '@devup-ui/react'
import type { ReactNode } from 'react'

interface FieldErrorProps {
  id: string
  className?: string
  /** For a field too narrow to break it in: it is as wide as the place the field is in */
  wide?: boolean
  children: ReactNode
}

/** What is wrong with a field, under it. It takes room there, and breaks at the width of the field */
export function FieldError({ id, className, wide, children }: FieldErrorProps) {
  return (
    <Text
      className={className}
      color="var(--error, light-dark(#D52B2E, #FF5B5E))"
      fontSize={['13px', null, null, null, '14px']}
      id={id}
      letterSpacing="-0.02em"
      lineHeight="1.2"
      maxW="100%"
      minW={wide ? '0' : '100%'}
      mt={['6px', null, null, null, '8px']}
      overflowWrap="anywhere"
      role="alert"
      styleOrder={1}
      w={wide ? 'auto' : '0'}
    >
      {children}
    </Text>
  )
}
