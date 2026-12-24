'use client'
import { Box, css, Flex, Text } from '@devup-ui/react'

import { Link, usePathname } from '@/i18n/navigation'
import { isOnPage } from '@/utils/is-on-page'

import { OpenMenuItem } from './OpenMenuItem'

export interface MenuItemProps {
  children?: React.ReactNode
  to?: string
  subMenu?: {
    children?: React.ReactNode
    to?: string
  }[]
}

export function MenuItem(props: MenuItemProps) {
  const { children, to, subMenu } = props
  const path = usePathname()
  const selected = isOnPage(path, to)

  if (subMenu) return <OpenMenuItem {...props} subMenu={subMenu} />
  const inner = (
    <Flex
      _active={{
        bg: '$menuActive',
      }}
      _hover={
        selected
          ? undefined
          : {
              bg: '$menuHover',
            }
      }
      alignItems="center"
      bg={selected ? '$menuActive' : undefined}
      borderRadius="6px"
      gap="10px"
      p={['10px', null, '6px 10px']}
    >
      {selected && <Box bg="$primary" borderRadius="100%" boxSize="8px" />}
      <Text
        color={selected ? '$title' : '$text'}
        flex="1"
        opacity={selected ? '1' : '0.8'}
        typography={selected ? 'buttonS' : 'buttonSmid'}
      >
        {children}
      </Text>
    </Flex>
  )
  return to ? (
    <Link
      aria-current={selected ? 'page' : undefined}
      className={css({
        textDecoration: 'none',
      })}
      href={to}
    >
      {inner}
    </Link>
  ) : (
    inner
  )
}
