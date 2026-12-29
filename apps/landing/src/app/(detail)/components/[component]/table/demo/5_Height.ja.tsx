'use client'

import { Table } from '@devup-ui/components'

const DAYS = Array.from({ length: 24 }, (_, index) => ({
  date: `2026.12.${String(24 - index).padStart(2, '0')}`,
  orders: 40 + ((index * 17) % 23),
  visits: 1200 + ((index * 379) % 900),
}))

export default function Height() {
  return (
    <Table
      aria-label="日別の訪問数"
      columns={[
        { header: '日付', key: 'date' },
        { align: 'end', header: '訪問数', key: 'visits', width: 160 },
        { align: 'end', header: '注文数', key: 'orders', width: 160 },
      ]}
      height={240}
      rowKey={(day) => day.date}
      rows={DAYS}
    />
  )
}
