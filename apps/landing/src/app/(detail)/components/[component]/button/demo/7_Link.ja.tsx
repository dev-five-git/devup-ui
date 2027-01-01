import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'
import Link from 'next/link'

export default function AsLink() {
  return (
    <Flex flexWrap="wrap" gap="12px" mb="16px">
      <Button asChild className={css({ h: 'min-content' })} variant="primary">
        <Link href="/ja/docs/overview">ドキュメントを見る</Link>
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
