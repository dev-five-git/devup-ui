import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **States**
 * `progress` goes from 0 to 1, or is `unknown` where there is no telling. Leave it out for a file that is done, and set `error` for one that could not be sent. `size` is for one that is on a server already, and so is `href`, which downloads it by its name.
 */
export default function States() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        aria-label="Documents"
        defaultFiles={[
          { href: '/og-image.png', id: '1', name: 'done.png', size: 1258291 },
          { id: '2', name: 'sending.pdf', progress: 0.64 },
          { id: '3', name: 'unknown.pdf', progress: 'unknown' },
          {
            id: '4',
            name: 'A report with a name too long to show, final version.pdf',
            size: 96 * 1024,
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
            progress: 0.64,
            src: '/og-image.png',
          },
          {
            id: '2',
            name: 'done.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
          { error: 'The connection was lost', id: '3', name: 'failed.jpg' },
        ]}
        maxFiles={10}
        multiple
        type="image"
      />
    </Flex>
  )
}
