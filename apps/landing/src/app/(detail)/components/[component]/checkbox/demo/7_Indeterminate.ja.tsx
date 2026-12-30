'use client'

import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'
import { useState } from 'react'

const FRUITS = ['りんご', 'バナナ', 'さくらんぼ']

export default function Indeterminate() {
  const [checked, setChecked] = useState(['りんご'])

  return (
    <VStack gap="12px">
      <Checkbox
        checked={checked.length === FRUITS.length}
        indeterminate={checked.length > 0 && checked.length < FRUITS.length}
        onChange={(on) => setChecked(on ? FRUITS : [])}
      >
        すべての果物
      </Checkbox>
      <VStack gap="12px" pl="28px">
        {FRUITS.map((fruit) => (
          <Checkbox
            key={fruit}
            checked={checked.includes(fruit)}
            onChange={(on) =>
              setChecked(
                on
                  ? [...checked, fruit]
                  : checked.filter((other) => other !== fruit),
              )
            }
          >
            {fruit}
          </Checkbox>
        ))}
      </VStack>
    </VStack>
  )
}
