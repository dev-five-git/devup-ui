import { Button, Tooltip } from '@devup-ui/components'
import { Center, Grid } from '@devup-ui/react'

const PLACEMENTS = [
  'top-start',
  'top',
  'top-end',
  'left-start',
  'left',
  'left-end',
  'right-start',
  'right',
  'right-end',
  'bottom-start',
  'bottom',
  'bottom-end',
] as const

/**
 * **Placement**
 * Use `placement` to show the tooltip on the `top` (default), `bottom`, `left` or `right` of its trigger. Add `-start` or `-end` to line it up with an edge of the trigger instead of its center.
 */
export default function Placement() {
  return (
    <Center py="40px">
      <Grid gap="16px" gridTemplateColumns="repeat(3, 1fr)">
        {PLACEMENTS.map((placement) => (
          <Center key={placement}>
            <Tooltip content="Tooltip" placement={placement}>
              <Button>{placement}</Button>
            </Tooltip>
          </Center>
        ))}
      </Grid>
    </Center>
  )
}
