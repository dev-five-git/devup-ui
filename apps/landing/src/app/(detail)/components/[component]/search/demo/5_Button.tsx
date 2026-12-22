'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Button**
 * Use `showButton` for a button that searches as `Enter` does. `labels.search` is its text.
 */
export default function Button() {
  const [submitted, setSubmitted] = useState('')

  return (
    <VStack gap="12px">
      <Search
        aria-label="Search with a button"
        onSearch={setSubmitted}
        placeholder="Search"
        showButton
        width="100%"
      />
      <Text as="p" color="$text" m="0" typography="bodyReg">
        {submitted ? `Searched for "${submitted}"` : 'Nothing searched yet'}
      </Text>
    </VStack>
  )
}
