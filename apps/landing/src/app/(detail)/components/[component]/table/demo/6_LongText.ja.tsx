'use client'

import { Table } from '@devup-ui/components'

const PRODUCTS = [
  {
    color: 'アイボリー · M',
    id: '12',
    item: '冬用 厚手ボア裏地 裏起毛フード付きジップアップジャケット（男女兼用）',
    maker: '山と川アウトドアウェア工房',
  },
  {
    color: 'ネイビー · 32',
    id: '11',
    item: 'デニムパンツ',
    maker: 'ブルーワークス',
  },
]

export default function LongText() {
  return (
    <Table
      aria-label="商品"
      columns={[
        {
          header: '商品',
          key: 'item',
          note: (product) => product.color,
          width: 264,
        },
        { header: 'メーカー', key: 'maker', width: 160 },
        { cell: () => null, header: 'メモ', key: 'memo' },
      ]}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(product) => `/products/${product.id}`}
      rowKey={(product) => product.item}
      rows={PRODUCTS}
    />
  )
}
