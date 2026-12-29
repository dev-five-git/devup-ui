'use client'

import { Box } from '@devup-ui/react'
import { useRouter } from 'next/navigation'

import { closeSearch } from '@/utils/search-modal'
import { useQueryParam } from '@/utils/use-query-param'

export function SearchModalWrap({ children }: { children?: React.ReactNode }) {
  const search = useQueryParam('search')
  const router = useRouter()

  return search !== '1' ? null : (
    <Box
      bg="rgba(0, 0, 0, 0.70)"
      boxSize="100%"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeSearch(router)
      }}
      onKeyDown={(event) => {
        // Escape first ends a word that is being composed, as in Korean
        if (event.key === 'Escape' && !event.nativeEvent.isComposing)
          closeSearch(router)
      }}
      pos="fixed"
      zIndex={10000}
    >
      {children}
    </Box>
  )
}
