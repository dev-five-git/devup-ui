import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

/**
 * **Colors**
 * Use the `colors` prop to change the bubble (`background`) and its text (`text`). `openDelay` and `closeDelay` set how long the pointer rests before the tooltip opens and closes.
 */
export default function Colors() {
  return (
    <Center pt="48px">
      <Tooltip
        closeDelay={300}
        colors={{ background: '#2CA353', text: '#FFFFFF' }}
        content="Saved a minute ago"
        openDelay={0}
      >
        <Button>Saved</Button>
      </Tooltip>
    </Center>
  )
}
