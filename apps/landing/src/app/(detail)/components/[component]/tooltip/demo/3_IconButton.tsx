import { Input, Tooltip } from '@devup-ui/components'
import { Box, Flex, VStack } from '@devup-ui/react'

/**
 * **Info Icon**
 * Put an info button next to a field label to explain the field. The button needs its own `aria-label`; the tooltip text becomes its description.
 */
export default function InfoIcon() {
  return (
    <VStack gap="8px">
      <Flex alignItems="center" gap="4px">
        <Box
          as="label"
          color="$text"
          fontSize="14px"
          fontWeight="500"
          htmlFor="tooltip-demo-nickname"
        >
          Nickname
        </Box>
        <Tooltip
          content="Shown to other users instead of your name"
          placement="right"
        >
          <Box
            aria-label="About nickname"
            as="button"
            bg="transparent"
            border="none"
            color="$caption"
            cursor="pointer"
            display="inline-flex"
            p="0"
            type="button"
          >
            <svg fill="none" height="16" viewBox="0 0 16 16" width="16">
              <circle
                cx="8"
                cy="8"
                r="7"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M8 7v4M8 4.75v.5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.5"
              />
            </svg>
          </Box>
        </Tooltip>
      </Flex>
      <Input id="tooltip-demo-nickname" placeholder="devup" />
    </VStack>
  )
}
