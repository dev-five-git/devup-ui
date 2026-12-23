import { Uploader } from '@devup-ui/components'

/**
 * **Image**
 * Use `type="image"` to show a picture of each file, in a row that scrolls. `src` is the address of one that was uploaded before.
 */
export default function Image() {
  return (
    <Uploader
      accept=".jpg,.jpeg,.png,.webp,.svg"
      aria-label="Photos"
      defaultFiles={[
        {
          id: '1',
          name: 'banner.webp',
          size: 820 * 1024,
          src: '/top-banner.webp',
        },
        {
          id: '2',
          name: 'open-graph.png',
          size: 96 * 1024,
          src: '/og-image.png',
        },
      ]}
      maxFiles={5}
      maxSize={5 * 1024 * 1024}
      multiple
      type="image"
    />
  )
}
