'use client'

import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'
import { useState } from 'react'

const FRUITS = ['Apple', 'Banana', 'Cherry']

/**
 * **Indeterminate**
 * Use `indeterminate` on a checkbox for all of a list, while some of the list is checked.
 */
export default function Indeterminate() {
  const [checked, setChecked] = useState(['Apple'])

  return (
    <VStack gap="12px">
      <Checkbox
        checked={checked.length === FRUITS.length}
        indeterminate={checked.length > 0 && checked.length < FRUITS.length}
        onChange={(on) => setChecked(on ? FRUITS : [])}
      >
        All fruits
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
