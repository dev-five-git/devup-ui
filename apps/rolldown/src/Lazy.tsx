import { Box } from '@devup-ui/react'

export default function Lazy() {
  return (
    <Box bg="#abcdef" data-testid="lazy" p={2}>
      Loaded from a lazy chunk
    </Box>
  )
}
