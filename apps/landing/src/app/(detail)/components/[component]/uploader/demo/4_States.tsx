import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **States**
 * `progress` goes from 0 to 1, or is `unknown` where there is no telling. Leave it out for a file that is done, and set `error` for one that could not be sent.
 */
export default function States() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        aria-label="Documents"
        defaultFiles={[
          { id: '1', name: 'waiting.pdf', progress: 0 },
          { id: '2', name: 'sending.pdf', progress: 0.7 },
          { id: '3', name: 'unknown.pdf', progress: 'unknown' },
          {
            id: '4',
            name: 'A report with a name too long to show, final version.pdf',
          },
          { error: 'The connection was lost', id: '5', name: 'failed.hwp' },
        ]}
        maxFiles={10}
        multiple
      />
      <Uploader
        aria-label="Pictures"
        defaultFiles={[
          {
            id: '1',
            name: 'sending.png',
            progress: 0.7,
            src: '/og-image.png',
          },
          { id: '2', name: 'done.webp', src: '/top-banner.webp' },
          { error: 'The connection was lost', id: '3', name: 'failed.jpg' },
        ]}
        maxFiles={10}
        multiple
        type="image"
      />
    </Flex>
  )
}
