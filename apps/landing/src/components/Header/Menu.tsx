'use client'
import { Text } from '@devup-ui/react'

import { usePathname } from '@/i18n/navigation'

interface MenuProps {
  children?: React.ReactNode
  keyword: string
}

export function Menu({ children, keyword }: MenuProps) {
  const path = usePathname()
  const selected = path.startsWith(`/${keyword}`)
  return (
    <Text
      _active={{
        opacity: '1',
        color: '$primary',
      }}
      _hover={{
        opacity: '1',
      }}
      color={selected ? '$primary' : '$title'}
      opacity={selected ? undefined : '0.6'}
      typography="buttonLsemiB"
      whiteSpace="nowrap"
    >
      {children}
    </Text>
  )
}
