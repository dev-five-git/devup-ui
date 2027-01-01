import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'
import Link from 'next/link'

/**
 * **Link**
 * Use `asChild` with a link in the button for what goes to another page. It looks like a button, and is a link to open in a new tab or to copy the address of. The link of a router works as well.
 */
export default function AsLink() {
  return (
    <Flex flexWrap="wrap" gap="12px" mb="16px">
      <Button asChild className={css({ h: 'min-content' })} variant="primary">
        <Link href="/docs/overview">Read the docs</Link>
      </Button>
      <Button asChild className={css({ h: 'min-content' })}>
        <a
          href="https://github.com/dev-five-git/devup-ui"
          rel="noreferrer"
          target="_blank"
        >
          GitHub
        </a>
      </Button>
    </Flex>
  )
}
