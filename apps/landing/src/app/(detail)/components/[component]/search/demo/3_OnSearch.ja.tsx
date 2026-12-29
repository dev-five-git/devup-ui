'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

export default function OnSearch() {
  const [submitted, setSubmitted] = useState('')

  return (
    <VStack gap="12px">
      <Search
        aria-label="Enterで検索"
        onSearch={setSubmitted}
        placeholder="入力してEnter"
      />
      <Text as="p" m="0" typography="bodyReg">
        {submitted ? `検索語: ${submitted}` : 'まだ検索していません'}
      </Text>
    </VStack>
  )
}
