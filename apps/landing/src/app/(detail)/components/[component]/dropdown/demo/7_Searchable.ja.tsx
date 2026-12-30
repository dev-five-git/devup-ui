'use client'

import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const CITIES = [
  {
    keywords: ['New York', 'USA', 'NYC', 'アメリカ'],
    label: 'ニューヨーク',
    value: 'nyc',
  },
  { keywords: ['Tokyo', '東京', '日本'], label: '東京', value: 'tyo' },
  { keywords: ['London', 'UK', 'イギリス'], label: 'ロンドン', value: 'lon' },
  {
    keywords: ['Bangkok', 'Krung Thep', 'タイ'],
    label: 'バンコク',
    value: 'bkk',
  },
  { keywords: ['Berlin', 'ドイツ'], label: 'ベルリン', value: 'ber' },
  { keywords: ['Seoul', '韓国'], label: 'ソウル', value: 'sel' },
  { keywords: ['Sydney', 'オーストラリア'], label: 'シドニー', value: 'syd' },
  { keywords: ['Singapore'], label: 'シンガポール', value: 'sin' },
  {
    keywords: ['Amsterdam', 'オランダ'],
    label: 'アムステルダム',
    value: 'ams',
  },
  { keywords: ['Paris', 'フランス'], label: 'パリ', value: 'par' },
]

export default function Searchable() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="city">都市</Label>
      <Dropdown
        defaultValue="sel"
        id="city"
        labels={{
          clear: 'クリア',
          empty: '該当する項目がありません',
          results: (count) => `${count}件`,
          search: '検索',
        }}
        options={CITIES}
        searchable
      />
    </Flex>
  )
}
