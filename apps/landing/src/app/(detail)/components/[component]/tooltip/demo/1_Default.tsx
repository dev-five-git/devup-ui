import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

/**
 * **Default**
 * Wrap one focusable element, such as a button or a link. The tooltip opens when the pointer rests on it or when it is focused or tapped, closes on `Escape` or a press outside, and describes the element through `aria-describedby`.
 */
export default function Default() {
  return (
    <Center pt="48px">
      <Tooltip content="Copies the link to the clipboard">
        <Button>Copy link</Button>
      </Tooltip>
    </Center>
  )
}
