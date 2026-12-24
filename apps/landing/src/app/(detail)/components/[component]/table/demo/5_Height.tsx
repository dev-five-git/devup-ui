'use client'

import { Table } from '@devup-ui/components'

const DAYS = Array.from({ length: 24 }, (_, index) => ({
  date: `2026.12.${String(24 - index).padStart(2, '0')}`,
  orders: 40 + ((index * 17) % 23),
  visits: 1200 + ((index * 379) % 900),
}))

/**
 * **Height**
 * With a `height` the rows scroll under the header, which stays where it is.
 */
export default function Height() {
  return (
    <Table
      aria-label="Visits by day"
      columns={[
        { header: 'Date', key: 'date' },
        { align: 'end', header: 'Visits', key: 'visits', width: 160 },
        { align: 'end', header: 'Orders', key: 'orders', width: 160 },
      ]}
      height={240}
      rowKey={(day) => day.date}
      rows={DAYS}
    />
  )
}
