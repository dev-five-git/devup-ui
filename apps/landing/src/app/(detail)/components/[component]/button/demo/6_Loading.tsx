import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'

/**
 * **Loading**
 * Use `loading` while the button waits for something. It cannot be pressed meanwhile, unless `disableWhileLoading` is `false`, and `loadingLabel` is read to those who do not see the spinner.
 */
export default function Loading() {
  return (
    <Flex flexWrap="wrap" gap="12px" mb="16px">
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="Saving"
        variant="primary"
      >
        Save
      </Button>
      <Button
        className={css({ h: 'min-content' })}
        loading
        loadingLabel="Saving"
        loadingSpinner="partial"
      >
        Save
      </Button>
    </Flex>
  )
}
