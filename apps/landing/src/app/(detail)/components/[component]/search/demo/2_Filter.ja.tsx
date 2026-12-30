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
        aria-label="フレームワークを検索"
        onChange={(e) => setQuery(e.target.value)}
        placeholder="フレームワークを検索"
        value={query}
      />
      <Text as="p" m="0" typography="bodyReg">
        {matches.length ? matches.join(', ') : '該当する項目がありません'}
      </Text>
    </VStack>
  )
}
