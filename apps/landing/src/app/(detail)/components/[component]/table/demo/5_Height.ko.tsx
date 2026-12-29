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
      aria-label="날짜별 방문"
      columns={[
        { header: '날짜', key: 'date' },
        { align: 'end', header: '방문', key: 'visits', width: 160 },
        { align: 'end', header: '주문', key: 'orders', width: 160 },
      ]}
      height={240}
      rowKey={(day) => day.date}
      rows={DAYS}
    />
  )
}
