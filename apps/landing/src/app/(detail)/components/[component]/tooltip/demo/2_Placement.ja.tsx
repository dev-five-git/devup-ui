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

export default function Placement() {
  return (
    <Center py="40px">
      <Grid gap="16px 8px" gridTemplateColumns="repeat(3, 1fr)">
        {PLACEMENTS.map((placement) => (
          <Center key={placement}>
            <Tooltip content="ツールチップ" placement={placement}>
              <Button>{placement}</Button>
            </Tooltip>
          </Center>
        ))}
      </Grid>
    </Center>
  )
}
