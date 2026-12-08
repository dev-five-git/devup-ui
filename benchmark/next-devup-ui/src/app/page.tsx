import { A } from './A'
import { B } from './B'
import { Box } from '@devup-ui/react'

export default function Page() {
  return (
    <Box data-testid="root" m="2px">
      <A />
      <B />
    </Box>
  )
}
