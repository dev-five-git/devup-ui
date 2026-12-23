import { ThemeButton } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Size**
 * Use `size` for a button of 32px, 40px or 48px. Its icon is 16px, 20px or 24px large.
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
