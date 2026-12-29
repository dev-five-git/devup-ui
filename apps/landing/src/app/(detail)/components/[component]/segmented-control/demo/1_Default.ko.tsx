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
        aria-label="방문 기간"
        onChange={setSpan}
        options={[
          { label: '일주일', value: 'week' },
          { label: '한 달', value: 'month' },
          { label: '세 달', value: 'quarter' },
        ]}
        value={span}
      />
      <Text aria-live="polite" color="light-dark(#1B1B21, #FAFAFB)">
        방문 {VISITS[span]}회
      </Text>
    </VStack>
  )
}
