'use client'
import { Flex, Image, Input } from '@devup-ui/react'
import { useTranslations } from 'next-intl'

export function HeaderInput(props: React.ComponentProps<'input'>) {
  const t = useTranslations('Header')
  return (
    <Flex
      alignItems="center"
      bg="$menuHover"
      borderRadius="8px"
      gap="10px"
      p="8px 8px 6px"
      selectors={{
        // Read only it opens the search, and is no field to type in
        '&:has([readonly])': { cursor: 'pointer' },
        '& [readonly]': { cursor: 'pointer' },
        '&:has([readonly]:focus-visible)': {
          outline: '2px solid $primary',
          outlineOffset: '2px',
        },
      }}
      w="100%"
    >
      <Image boxSize="24px" src="/search.svg" />
      <Input
        // Safari on phones enlarges the page for a field with smaller text
        _media={{ '(pointer: coarse)': { fontSize: '16px', py: '0' } }}
        _placeholder={{
          color: '$caption',
        }}
        bg="transparent"
        border="none"
        color="$text"
        outline="none"
        placeholder={t('searchPlaceholder')}
        typography="caption"
        w="100%"
        {...props}
      />
    </Flex>
  )
}
