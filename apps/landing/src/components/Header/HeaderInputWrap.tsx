'use client'
import { Box } from '@devup-ui/react'
import { useRouter } from 'next/navigation'

import { usePathname } from '@/i18n/navigation'
import { replaceQuery } from '@/utils/use-query-param'

import { isRoot } from '../../utils/is-root'

interface HeaderInputWrapProps {
  children: React.ReactNode
}

export function HeaderInputWrap({ children }: HeaderInputWrapProps) {
  const path = usePathname()
  const root = isRoot(path)
  const router = useRouter()

  const open = () => {
    replaceQuery(router, '?search=1')
  }

  return root ? null : (
    <Box
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter') open()
      }}
    >
      {children}
    </Box>
  )
}
