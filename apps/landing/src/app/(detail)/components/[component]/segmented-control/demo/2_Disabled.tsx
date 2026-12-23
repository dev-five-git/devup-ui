import { SegmentedControl } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

const VIEWS = [
  { label: 'List', value: 'list' },
  { label: 'Board', value: 'board' },
  { label: 'Map', value: 'map' },
]

/**
 * **Disabled**
 * Use `disabled` for all of it, or for one of its options.
 */
export default function Disabled() {
  return (
    <VStack gap="12px">
      <SegmentedControl
        aria-label="View"
        defaultValue="list"
        options={VIEWS.map((view) => ({
          ...view,
          disabled: view.value === 'map',
        }))}
      />
      <SegmentedControl
        aria-label="View of the archive"
        defaultValue="list"
        disabled
        options={VIEWS}
      />
    </VStack>
  )
}
