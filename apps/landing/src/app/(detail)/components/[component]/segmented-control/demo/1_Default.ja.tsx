'use client'

import { SegmentedControl } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

const VISITS = { month: '12,480', quarter: '35,912', week: '2,934' }

export default function Default() {
  const [span, setSpan] = useState<keyof typeof VISITS>('month')

  return (
    <VStack gap="12px">
      <SegmentedControl
        aria-label="訪問数の期間"
        onChange={setSpan}
        options={[
          { label: '1週間', value: 'week' },
          { label: '1か月', value: 'month' },
          { label: '3か月', value: 'quarter' },
        ]}
        value={span}
      />
      <Text aria-live="polite" color="light-dark(#1B1B21, #FAFAFB)">
        訪問数 {VISITS[span]}回
      </Text>
    </VStack>
  )
}
