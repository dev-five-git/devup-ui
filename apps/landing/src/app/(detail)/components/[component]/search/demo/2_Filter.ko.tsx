'use client'

import { Search } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

const FRAMEWORKS = ['Next.js', 'Vite', 'Rsbuild', 'Webpack', 'Bun']

export default function Filter() {
  const [query, setQuery] = useState('')
  const matches = FRAMEWORKS.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <VStack gap="12px">
      <Search
        aria-label="프레임워크 검색"
        onChange={(e) => setQuery(e.target.value)}
        placeholder="프레임워크 검색"
        value={query}
      />
      <Text as="p" m="0" typography="bodyReg">
        {matches.length ? matches.join(', ') : '찾는 항목이 없습니다'}
      </Text>
    </VStack>
  )
}
