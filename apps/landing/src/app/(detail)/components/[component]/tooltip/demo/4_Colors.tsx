import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

const PRIMARY = 'var(--primary, #634AF8)'
const ON_PRIMARY = 'var(--onPrimary, #FFF)'

/**
 * **Colors**
 * Use the `colors` prop to change the bubble (`background`) and its text (`text`). Here they go by the main color of the theme. `openDelay` and `closeDelay` set how long the pointer rests before the tooltip opens and closes.
 */
export default function Colors() {
  return (
    <Center pt="48px">
      <Tooltip
        closeDelay={300}
        colors={{ background: PRIMARY, text: ON_PRIMARY }}
        content="Saved a minute ago"
        openDelay={0}
      >
        <Button>Saved</Button>
      </Tooltip>
    </Center>
  )
}
