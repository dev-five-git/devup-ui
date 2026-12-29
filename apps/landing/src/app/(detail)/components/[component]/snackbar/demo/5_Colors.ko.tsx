'use client'

import { Snackbar } from '@devup-ui/components'

const PRIMARY = 'var(--primary, #634AF8)'
const ON_PRIMARY = 'var(--onPrimary, #FFF)'

export default function Colors() {
  return (
    <Snackbar
      action={{ label: '열기', onClick: () => {} }}
      colors={{
        action: ON_PRIMARY,
        background: PRIMARY,
        icon: ON_PRIMARY,
        text: ON_PRIMARY,
      }}
    >
      새 버전이 나왔습니다
    </Snackbar>
  )
}
