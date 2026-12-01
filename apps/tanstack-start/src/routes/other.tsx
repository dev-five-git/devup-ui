import { Box } from '@devup-ui/react'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/other')({ component: Other })

function Other() {
  return (
    <Box bg="#abcdef" data-testid="other" p={2}>
      Rendered by another route
    </Box>
  )
}
