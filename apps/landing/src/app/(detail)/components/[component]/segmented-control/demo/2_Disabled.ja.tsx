import { SegmentedControl } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

const VIEWS = [
  { label: 'リスト', value: 'list' },
  { label: 'ボード', value: 'board' },
  { label: '地図', value: 'map' },
]

export default function Disabled() {
  return (
    <VStack gap="12px">
      <SegmentedControl
        aria-label="表示形式"
        defaultValue="list"
        options={VIEWS.map((view) => ({
          ...view,
          disabled: view.value === 'map',
        }))}
      />
      <SegmentedControl
        aria-label="アーカイブの表示形式"
        defaultValue="list"
        disabled
        options={VIEWS}
      />
    </VStack>
  )
}
