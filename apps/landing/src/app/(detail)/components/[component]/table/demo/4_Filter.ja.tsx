'use client'

import { Table } from '@devup-ui/components'
import { useState } from 'react'

const ITEMS = [
  { item: 'コットンシャツ', kind: 'トップス', stock: 24 },
  { item: 'ウールセーター', kind: 'トップス', stock: 8 },
  { item: 'デニムパンツ', kind: 'ボトムス', stock: 13 },
  { item: 'ランニングシューズ', kind: 'シューズ', stock: 0 },
]

export default function Filter() {
  const [kinds, setKinds] = useState<string[]>(['トップス'])

  return (
    <Table
      aria-label="在庫一覧"
      columns={[
        { header: '商品', key: 'item' },
        {
          filter: {
            onChange: setKinds,
            options: [
              { value: 'トップス' },
              { value: 'ボトムス' },
              { value: 'シューズ' },
            ],
            value: kinds,
          },
          header: '種類',
          key: 'kind',
          width: 160,
        },
        { align: 'end', header: '在庫', key: 'stock', width: 104 },
      ]}
      labels={{ done: '完了', filtered: (count) => `${count}件選択中` }}
      rowKey={(item) => item.item}
      rows={ITEMS.filter(
        ({ kind }) => kinds.length === 0 || kinds.includes(kind),
      )}
    />
  )
}
