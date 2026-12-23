import { Toggle } from '@devup-ui/components'
import { Flex, VStack } from '@devup-ui/react'

/**
 * **Size**
 * Use `size` for one that goes with text of 12px, 14px or 16px. All of them take presses in 28px at least.
 */
export default function Size() {
  return (
    <VStack gap="16px">
      {(['default', 'switch'] as const).map((variant) => (
        <Flex key={variant} alignItems="center" gap="24px">
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <Toggle
              key={size}
              aria-label={`${variant} ${size}`}
              defaultValue
              size={size}
              variant={variant}
            />
          ))}
        </Flex>
      ))}
    </VStack>
  )
}
