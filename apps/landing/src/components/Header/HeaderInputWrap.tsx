'use client'
import { Box } from '@devup-ui/react'
import { useRouter } from 'next/navigation'

import { usePathname } from '@/i18n/navigation'
import { openSearch } from '@/utils/search-modal'

import { isRoot } from '../../utils/is-root'

interface HeaderInputWrapProps {
  children: React.ReactNode
  /** Id of what has the focus after the search, where the field is gone by then */
  returnTo?: string
}

export function HeaderInputWrap({ children, returnTo }: HeaderInputWrapProps) {
  const path = usePathname()
  const root = isRoot(path)
  const router = useRouter()

  const open = (event: React.SyntheticEvent<HTMLElement>) => {
    openSearch(
      router,
      returnTo
        ? document.getElementById(returnTo)
        : event.currentTarget.querySelector('input'),
    )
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
