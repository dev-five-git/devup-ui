'use client'

import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const CITIES = [
  { keywords: ['New York', 'USA', 'NYC', '미국'], label: '뉴욕', value: 'nyc' },
  { keywords: ['Tokyo', '東京', '일본'], label: '도쿄', value: 'tyo' },
  { keywords: ['London', 'UK', '영국'], label: '런던', value: 'lon' },
  { keywords: ['Bangkok', 'Krung Thep', '태국'], label: '방콕', value: 'bkk' },
  { keywords: ['Berlin', '독일'], label: '베를린', value: 'ber' },
  { keywords: ['Seoul', '한국'], label: '서울', value: 'sel' },
  { keywords: ['Sydney', '호주'], label: '시드니', value: 'syd' },
  { keywords: ['Singapore'], label: '싱가포르', value: 'sin' },
  { keywords: ['Amsterdam', '네덜란드'], label: '암스테르담', value: 'ams' },
  { keywords: ['Paris', '프랑스'], label: '파리', value: 'par' },
]

export default function Searchable() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="city">도시</Label>
      <Dropdown
        defaultValue="sel"
        id="city"
        labels={{
          clear: '지우기',
          empty: '찾는 항목이 없습니다',
          results: (count) => `${count}개`,
          search: '검색',
        }}
        options={CITIES}
        searchable
      />
    </Flex>
  )
}
