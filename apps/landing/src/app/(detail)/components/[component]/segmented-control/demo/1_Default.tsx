'use client'

import { SegmentedControl } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

const VISITS = { month: '12,480', quarter: '35,912', week: '2,934' }

/**
 * **Default**
 * Give it `options` and an `aria-label`. What it changes should change at once. Arrow keys move between the options, and choose them.
 */
export default function Default() {
  const [span, setSpan] = useState<keyof typeof VISITS>('month')

  return (
    <VStack gap="12px">
      <SegmentedControl
        aria-label="Visits of"
        onChange={setSpan}
        options={[
          { label: 'A week', value: 'week' },
          { label: 'A month', value: 'month' },
          { label: '3 months', value: 'quarter' },
        ]}
        value={span}
      />
      <Text aria-live="polite" color="light-dark(#1B1B21, #FAFAFB)">
        {VISITS[span]} visits
      </Text>
    </VStack>
  )
}
