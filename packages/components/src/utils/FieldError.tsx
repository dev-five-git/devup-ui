import { Text } from '@devup-ui/react'
import type { ReactNode } from 'react'

interface FieldErrorProps {
  id: string
  className?: string
  /** For a field too narrow to break it in */
  oneLine?: boolean
  /** In a row that takes the room under the field for it */
  inRow?: boolean
  children: ReactNode
}

/** What is wrong with a field, under it. It takes room there, and breaks rather than widen the field */
export function FieldError({
  id,
  className,
  oneLine,
  inRow,
  children,
}: FieldErrorProps) {
  return (
    <Text
      className={className}
      color="var(--error, light-dark(#D52B2E, #FF5B5E))"
      flex={inRow ? '1' : 'none'}
      fontSize={['13px', null, null, null, '14px']}
      id={id}
      letterSpacing="-0.02em"
      lineHeight="1.2"
      minW={inRow ? '0' : '100%'}
      mt={inRow ? '0' : ['6px', null, null, null, '8px']}
      overflowWrap="anywhere"
      role="alert"
      styleOrder={1}
      w={inRow ? 'auto' : '0'}
      whiteSpace={oneLine ? 'nowrap' : 'normal'}
    >
      {children}
    </Text>
  )
}
