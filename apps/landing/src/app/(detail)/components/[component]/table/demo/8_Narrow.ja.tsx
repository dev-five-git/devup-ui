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
  { name: 'スターター', people: '3人', price: '0円', storage: '5GB' },
  { name: 'チーム', people: '20人', price: '2,900円', storage: '100GB' },
  {
    name: 'エンタープライズ',
    people: '無制限',
    price: '9,900円',
    storage: '1TB',
  },
]

const COLUMNS: TableColumn<Plan>[] = [
  { header: 'プラン', key: 'name' },
  { align: 'end', header: '月額料金', key: 'price' },
  { align: 'end', header: '人数', key: 'people' },
  { align: 'end', header: 'ストレージ', key: 'storage' },
]

const LABELS = {
  select: '選択',
  selectAll: 'すべて選択',
  selected: (count: number) => `${count}件選択中`,
}

export default function Narrow() {
  return (
    <Flex flexWrap="wrap" gap="24px">
      <Box maxW="100%" w="320px">
        <Table
          aria-label="料金プラン"
          columns={COLUMNS}
          defaultSelected={['チーム']}
          labels={LABELS}
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
      <Box maxW="100%" w="320px">
        <Table
          aria-label="横にスクロールする料金プラン"
          columns={COLUMNS}
          defaultSelected={['チーム']}
          labels={LABELS}
          narrow="scroll"
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
    </Flex>
  )
}
