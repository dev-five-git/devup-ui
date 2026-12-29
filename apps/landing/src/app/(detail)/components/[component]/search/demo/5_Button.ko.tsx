'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

export default function Button() {
  const [submitted, setSubmitted] = useState('')

  return (
    <VStack gap="12px">
      <Search
        aria-label="버튼으로 검색"
        labels={{ search: '검색' }}
        onSearch={setSubmitted}
        placeholder="검색어 입력"
        showButton
        width="100%"
      />
      <Text as="p" m="0" typography="bodyReg">
        {submitted ? `검색어: ${submitted}` : '아직 검색하지 않았습니다'}
      </Text>
    </VStack>
  )
}
