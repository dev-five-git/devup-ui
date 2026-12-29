'use client'

import { Table, type TableColumn } from '@devup-ui/components'
import { Box, Flex } from '@devup-ui/react'

interface Plan {
  name: string
  people: string
  price: string
  storage: string
}

const PLANS: Plan[] = [
  { name: '스타터', people: '3명', price: '0원', storage: '5GB' },
  { name: '팀', people: '20명', price: '29,000원', storage: '100GB' },
  { name: '기업', people: '제한 없음', price: '99,000원', storage: '1TB' },
]

const COLUMNS: TableColumn<Plan>[] = [
  { header: '요금제', key: 'name' },
  { align: 'end', header: '월 요금', key: 'price' },
  { align: 'end', header: '인원', key: 'people' },
  { align: 'end', header: '저장 공간', key: 'storage' },
]

const LABELS = {
  select: '고르기',
  selectAll: '전체 고르기',
  selected: (count: number) => `${count}개 고름`,
}

export default function Narrow() {
  return (
    <Flex flexWrap="wrap" gap="24px">
      <Box maxW="100%" w="320px">
        <Table
          aria-label="요금제"
          columns={COLUMNS}
          defaultSelected={['팀']}
          labels={LABELS}
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
      <Box maxW="100%" w="320px">
        <Table
          aria-label="옆으로 스크롤되는 요금제"
          columns={COLUMNS}
          defaultSelected={['팀']}
          labels={LABELS}
          narrow="scroll"
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
    </Flex>
  )
}
