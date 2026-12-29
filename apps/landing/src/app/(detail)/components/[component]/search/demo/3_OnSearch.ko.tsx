'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

export default function OnSearch() {
  const [submitted, setSubmitted] = useState('')

  return (
    <VStack gap="12px">
      <Search
        aria-label="Enter로 검색"
        onSearch={setSubmitted}
        placeholder="입력 후 Enter"
      />
      <Text as="p" m="0" typography="bodyReg">
        {submitted ? `검색어: ${submitted}` : '아직 검색하지 않았습니다'}
      </Text>
    </VStack>
  )
}
