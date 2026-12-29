'use client'
import { Center, Image } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { usePathname } from '@/i18n/navigation'
import { isRoot } from '@/utils/is-root'
import { replaceQuery } from '@/utils/use-query-param'

/** Stands for the field of the header where the names of the menu leave no room for it */
export function HeaderSearchButton() {
  const t = useTranslations('Header')
  const root = isRoot(usePathname())
  const router = useRouter()

  return root ? null : (
    <Center
      aria-label={t('search')}
      as="button"
      bg="$menuHover"
      border="none"
      borderRadius="8px"
      boxSize="40px"
      cursor="pointer"
      display={[null, null, null, null, 'none']}
      flexShrink={0}
      onClick={() => {
        replaceQuery(router, '?search=1')
      }}
      p="0"
      type="button"
    >
      <Image alt="" boxSize="24px" src="/search.svg" />
    </Center>
  )
}
