import { SegmentedControl } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

const VIEWS = [
  { label: '목록', value: 'list' },
  { label: '보드', value: 'board' },
  { label: '지도', value: 'map' },
]

export default function Disabled() {
  return (
    <VStack gap="12px">
      <SegmentedControl
        aria-label="보기 방식"
        defaultValue="list"
        options={VIEWS.map((view) => ({
          ...view,
          disabled: view.value === 'map',
        }))}
      />
      <SegmentedControl
        aria-label="보관함 보기 방식"
        defaultValue="list"
        disabled
        options={VIEWS}
      />
    </VStack>
  )
}
