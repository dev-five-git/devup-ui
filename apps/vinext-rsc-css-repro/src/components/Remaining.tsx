import { Box, keyframes } from '@devup-ui/react'

const spin = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })

export function Remaining() {
  return (
    <Box
      _hover={{ color: 'rgb(9, 8, 7)' }}
      animationName={spin}
      bg="rgb(1, 2, 3)"
      data-remaining=""
      letterSpacing="3px"
      p="7px"
    >
      remaining
    </Box>
  )
}
