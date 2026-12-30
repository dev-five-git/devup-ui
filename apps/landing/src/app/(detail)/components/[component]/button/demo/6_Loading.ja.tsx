import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'

export default function Loading() {
  return (
    <Flex flexWrap="wrap" gap="12px" mb="16px">
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="保存中"
        variant="primary"
      >
        保存
      </Button>
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="保存中"
        loadingSpinner="partial"
      >
        保存
      </Button>
    </Flex>
  )
}
