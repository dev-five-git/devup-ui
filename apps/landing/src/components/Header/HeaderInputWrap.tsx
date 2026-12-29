'use client'
import { Box } from '@devup-ui/react'
import { useRouter } from 'next/navigation'

import { usePathname } from '@/i18n/navigation'
import { openSearch } from '@/utils/search-modal'

import { isRoot } from '../../utils/is-root'

interface HeaderInputWrapProps {
  children: React.ReactNode
}

export function HeaderInputWrap({ children }: HeaderInputWrapProps) {
  const path = usePathname()
  const root = isRoot(path)
  const router = useRouter()

  const open = (event: React.SyntheticEvent<HTMLElement>) => {
    openSearch(router, event.currentTarget.querySelector('input'))
  }

  return root ? null : (
    <Box
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter') open(event)
      }}
    >
      {children}
    </Box>
  )
}
