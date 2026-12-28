import { SegmentedControl } from '@devup-ui/components'
import { Box } from '@devup-ui/react'

/**
 * **Fit**
 * Use `fit` for labels of very different lengths, so that each option is as wide as its own. It gets no narrower than they are: put it in a box that scrolls where there may be less room.
 */
export default function Fit() {
  return (
    <Box maxW="100%" overflowX="auto">
      <SegmentedControl
        aria-label="Questions about"
        defaultValue="all"
        fit
        options={[
          { label: 'All', value: 'all' },
          { label: 'Opening hours and tickets', value: 'visit' },
          { label: 'Members', value: 'members' },
          { label: 'Other', value: 'other' },
        ]}
      />
    </Box>
  )
}
