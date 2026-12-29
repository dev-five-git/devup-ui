'use client'

import { Table } from '@devup-ui/components'

const PRODUCTS = [
  {
    color: '아이보리 · M',
    id: '12',
    item: '겨울용 두꺼운 양털 안감 기모 후드 집업 재킷 (남녀 공용)',
    maker: '산과 강 아웃도어 의류 공방',
  },
  { color: '네이비 · 32', id: '11', item: '데님 팬츠', maker: '블루웍스' },
]

export default function LongText() {
  return (
    <Table
      aria-label="상품"
      columns={[
        {
          header: '상품',
          key: 'item',
          note: (product) => product.color,
          width: 264,
        },
        { header: '제조사', key: 'maker', width: 160 },
        { cell: () => null, header: '메모', key: 'memo' },
      ]}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(product) => `/products/${product.id}`}
      rowKey={(product) => product.item}
      rows={PRODUCTS}
    />
  )
}
