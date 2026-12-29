'use client'

import { Table } from '@devup-ui/components'

const SALES = [
  { amount: 43500, count: 5, item: 'コットンシャツ' },
  { amount: 38400, count: 3, item: 'デニムパンツ' },
  { amount: 9000, count: 2, item: 'ウールマフラー' },
]

const yen = (amount: number) => `${amount.toLocaleString('ja')}円`

export default function Totals() {
  return (
    <Table
      aria-label="今週の売上"
      columns={[
        { header: '商品', key: 'item' },
        { align: 'end', header: '販売数', key: 'count', width: 104 },
        {
          align: 'end',
          cell: (sale) => yen(sale.amount),
          header: '金額',
          key: 'amount',
          width: 160,
        },
      ]}
      footer={{ amount: yen(90900), count: 10, item: '合計' }}
      rowKey={(sale) => sale.item}
      rows={SALES}
      size="sm"
    />
  )
}
