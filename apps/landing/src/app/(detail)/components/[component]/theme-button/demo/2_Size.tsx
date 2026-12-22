import { ThemeButton } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Size**
 * Use `size` for an icon of 16px, 24px or 32px. All of them take presses in 32px at least.
 */
export default function Size() {
  return (
    <Flex alignItems="center" gap="24px">
      <ThemeButton size="sm" />
      <ThemeButton size="md" />
      <ThemeButton size="lg" />
    </Flex>
  )
}
