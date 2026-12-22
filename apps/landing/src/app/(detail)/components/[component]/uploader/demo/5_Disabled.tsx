import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Disabled**
 * Use `disabled` to take no files, and to keep those there are.
 */
export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        accept=".pdf"
        aria-label="Contract"
        disabled
        maxSize={10 * 1024 * 1024}
      />
      <Uploader
        aria-label="Signature"
        defaultFiles={[
          { id: '1', name: 'signature.webp', src: '/top-banner.webp' },
        ]}
        disabled
        multiple
        type="image"
      />
    </Flex>
  )
}
