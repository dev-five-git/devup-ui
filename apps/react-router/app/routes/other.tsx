import { Box } from '@devup-ui/react'

export function meta() {
  return [{ title: 'Another route' }]
}

export default function Other() {
  return (
    <Box bg="#abcdef" data-testid="other" p={2}>
      Rendered by another route
    </Box>
  )
}
