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
  { name: 'Starter', people: '3', price: '₩0', storage: '5GB' },
  { name: 'Team', people: '20', price: '₩29,000', storage: '100GB' },
  { name: 'Company', people: 'Any', price: '₩99,000', storage: '1TB' },
]

const COLUMNS: TableColumn<Plan>[] = [
  { header: 'Plan', key: 'name' },
  { align: 'end', header: 'A month', key: 'price' },
  { align: 'end', header: 'People', key: 'people' },
  { align: 'end', header: 'Storage', key: 'storage' },
]

/**
 * **Narrow**
 * In less than 640px of room each row is a card. `narrow="scroll"` keeps the table for rows that are compared, and its first column stays as the others scroll.
 */
export default function Narrow() {
  return (
    <Flex flexWrap="wrap" gap="24px">
      <Box maxW="100%" w="320px">
        <Table
          aria-label="Plans"
          columns={COLUMNS}
          defaultSelected={['Team']}
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
      <Box maxW="100%" w="320px">
        <Table
          aria-label="Plans side by side"
          columns={COLUMNS}
          defaultSelected={['Team']}
          narrow="scroll"
          rowKey={(plan) => plan.name}
          rows={PLANS}
        />
      </Box>
    </Flex>
  )
}
