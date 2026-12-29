'use client'

import { Table } from '@devup-ui/components'

const SALES = [
  { amount: 435000, count: 5, item: '코튼 셔츠' },
  { amount: 384000, count: 3, item: '데님 팬츠' },
  { amount: 90000, count: 2, item: '울 머플러' },
]

const won = (amount: number) => `${amount.toLocaleString('ko')}원`

export default function Totals() {
  return (
    <Table
      aria-label="이번 주 판매"
      columns={[
        { header: '상품', key: 'item' },
        { align: 'end', header: '판매 수', key: 'count', width: 104 },
        {
          align: 'end',
          cell: (sale) => won(sale.amount),
          header: '금액',
          key: 'amount',
          width: 160,
        },
      ]}
      footer={{ amount: won(909000), count: 10, item: '합계' }}
      rowKey={(sale) => sale.item}
      rows={SALES}
      size="sm"
    />
  )
}
