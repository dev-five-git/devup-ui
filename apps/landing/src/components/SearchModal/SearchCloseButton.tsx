'use client'
import { Center } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import IconClose from '@/app/(detail)/components/[component]/IconClose'
import { closeSearch } from '@/utils/search-modal'

/** For small screens, where there is next to nothing around the search to press */
export function SearchCloseButton() {
  const t = useTranslations('Search')
  const router = useRouter()

  return (
    <Center
      _focusVisible={{
        outline: '2px solid $primary',
        outlineOffset: '2px',
      }}
      _media={{ '(hover: hover)': { _hover: { color: '$title' } } }}
      _motionReduce={{ transition: 'none' }}
      aria-label={t('close')}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      boxSize="40px"
      color="$captionBold"
      cursor="pointer"
      display={[null, null, 'none']}
      flexShrink={0}
      onClick={() => {
        closeSearch(router)
      }}
      p="0"
      transition="color 200ms"
      type="button"
    >
      <IconClose size={24} />
    </Center>
  )
}
