import { css } from '@devup-ui/react'

/** The class name of a `BottomSheet` whose content has buttons at its end, which need no more room under them */
export const pickerSheet = css({
  pb: 'calc(10px + env(safe-area-inset-bottom))',
  styleOrder: 2,
})
