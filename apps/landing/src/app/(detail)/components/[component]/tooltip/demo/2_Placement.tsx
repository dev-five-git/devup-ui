import { Button, Tooltip } from '@devup-ui/components'
import { Center, Grid } from '@devup-ui/react'

/**
 * **Placement**
 * Use `placement` to show the tooltip on the `top` (default), `bottom`, `left` or `right` of its trigger.
 */
export default function Placement() {
  return (
    <Center py="40px">
      <Grid
        alignItems="center"
        gap="16px 24px"
        gridTemplateAreas={`". top ." "left . right" ". bottom ."`}
        justifyItems="center"
      >
        <Center gridArea="top">
          <Tooltip content="Top" placement="top">
            <Button>Top</Button>
          </Tooltip>
        </Center>
        <Center gridArea="left">
          <Tooltip content="Left" placement="left">
            <Button>Left</Button>
          </Tooltip>
        </Center>
        <Center gridArea="right">
          <Tooltip content="Right" placement="right">
            <Button>Right</Button>
          </Tooltip>
        </Center>
        <Center gridArea="bottom">
          <Tooltip content="Bottom" placement="bottom">
            <Button>Bottom</Button>
          </Tooltip>
        </Center>
      </Grid>
    </Center>
  )
}
