import { Button } from '@devup-ui/components'
import { css, Flex } from '@devup-ui/react'

/**
 * **Variant & Size**
 * `variant` is `default`, `primary` or `ghost`. `size` is how tall the button is: 32px, 40px or 48px. `xl` is as large as `lg`.
 */
export default function Variants() {
  return (
    <>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ h: 'min-content' })}
          size="sm"
          variant="primary"
        >
          Primary sm
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          size="md"
          variant="primary"
        >
          Primary md
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          size="lg"
          variant="primary"
        >
          Primary lg
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          size="xl"
          variant="primary"
        >
          Primary xl
        </Button>
      </Flex>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button className={css({ h: 'min-content' })} size="sm">
          Default sm
        </Button>
        <Button className={css({ h: 'min-content' })} size="md">
          Default md
        </Button>
        <Button className={css({ h: 'min-content' })} size="lg">
          Default lg
        </Button>
      </Flex>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button className={css({ h: 'min-content' })} size="sm" variant="ghost">
          Ghost sm
        </Button>
        <Button className={css({ h: 'min-content' })} size="md" variant="ghost">
          Ghost md
        </Button>
        <Button className={css({ h: 'min-content' })} size="lg" variant="ghost">
          Ghost lg
        </Button>
      </Flex>
    </>
  )
}
