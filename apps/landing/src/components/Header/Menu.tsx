'use client'
import { Text } from '@devup-ui/react'
import { useLocale } from 'next-intl'

import { usePathname } from '@/i18n/navigation'

interface MenuProps {
  children?: React.ReactNode
  keyword: string
}

export function Menu({ children, keyword }: MenuProps) {
  const locale = useLocale()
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
      // The names are longer in Japanese
      fontSize={
        locale === 'ja' ? [null, null, null, '15px', '18px'] : undefined
      }
      opacity={selected ? undefined : '0.6'}
      typography="buttonLsemiB"
      whiteSpace="nowrap"
    >
      {children}
    </Text>
  )
}
