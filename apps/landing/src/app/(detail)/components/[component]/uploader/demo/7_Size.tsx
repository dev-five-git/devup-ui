import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Size**
 * Use `size="sm"` for one that is 72px tall. It is so by itself where there is no mouse, or less than 480px of room.
 */
export default function Size() {
  return (
    <Flex flexDirection="column" gap="16px">
      <Uploader
        accept=".pdf"
        aria-label="Contract"
        maxSize={10 * 1024 * 1024}
        size="sm"
      />
      <Uploader
        aria-label="Cover"
        defaultFiles={[
          {
            id: '1',
            name: 'banner.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
        ]}
        size="sm"
        type="image"
      />
    </Flex>
  )
}
