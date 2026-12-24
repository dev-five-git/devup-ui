import { ThemeButton } from '@devup-ui/components'
import { Flex, VStack } from '@devup-ui/react'

/**
 * **Variant**
 * Use `variant="filled"` beside icons that are filled, such as those of GitHub and Discord. It is `line` without it.
 */
export default function Variant() {
  return (
    <VStack gap="16px">
      <Flex alignItems="center" gap="24px">
        <ThemeButton size="sm" variant="line" />
        <ThemeButton size="md" variant="line" />
        <ThemeButton size="lg" variant="line" />
      </Flex>
      <Flex alignItems="center" gap="24px">
        <ThemeButton size="sm" variant="filled" />
        <ThemeButton size="md" variant="filled" />
        <ThemeButton size="lg" variant="filled" />
      </Flex>
    </VStack>
  )
}
