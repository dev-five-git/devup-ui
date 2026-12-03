import { Box, Text } from '@devup-ui/react'

/**
 * Published uncompiled (library mode): the application that renders it
 * compiles its Devup UI elements, with the application's theme.
 */
export function TsdownLib() {
  return (
    <Box
      _hover={{ bg: '$primary' }}
      bg="#fedcba"
      data-testid="library"
      px={3}
      py={2}
    >
      <Text color="$primary">From a library built with tsdown</Text>
    </Box>
  )
}
