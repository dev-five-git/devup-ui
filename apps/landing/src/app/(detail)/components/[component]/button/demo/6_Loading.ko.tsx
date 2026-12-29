import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'

export default function Loading() {
  return (
    <Flex flexWrap="wrap" gap="12px" mb="16px">
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="저장하는 중"
        variant="primary"
      >
        저장
      </Button>
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="저장하는 중"
        loadingSpinner="partial"
      >
        저장
      </Button>
    </Flex>
  )
}
