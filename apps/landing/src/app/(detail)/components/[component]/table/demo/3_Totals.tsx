'use client'

import { Table } from '@devup-ui/components'

const SALES = [
  { amount: 435000, count: 5, item: 'Cotton shirt' },
  { amount: 384000, count: 3, item: 'Denim pants' },
  { amount: 90000, count: 2, item: 'Wool muffler' },
]

const won = (amount: number) => `₩${amount.toLocaleString('en')}`

/**
 * **Totals**
 * `footer` has what is under each column. `size="sm"` makes the rows 40px tall in place of 48px.
 */
export default function Totals() {
  return (
    <Table
      aria-label="Sales of the week"
      columns={[
        { header: 'Item', key: 'item' },
        { align: 'end', header: 'Sold', key: 'count', width: 104 },
        {
          align: 'end',
          cell: (sale) => won(sale.amount),
          header: 'Amount',
          key: 'amount',
          width: 160,
        },
      ]}
      footer={{ amount: won(909000), count: 10, item: 'Total' }}
      rowKey={(sale) => sale.item}
      rows={SALES}
      size="sm"
    />
  )
}
