'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

export default function Button() {
  const [submitted, setSubmitted] = useState('')

  return (
    <VStack gap="12px">
      <Search
        aria-label="ボタンで検索"
        labels={{ search: '検索' }}
        onSearch={setSubmitted}
        placeholder="キーワードを入力"
        showButton
        width="100%"
      />
      <Text as="p" m="0" typography="bodyReg">
        {submitted ? `検索語: ${submitted}` : 'まだ検索していません'}
      </Text>
    </VStack>
  )
}
