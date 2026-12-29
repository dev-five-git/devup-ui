'use client'

import { Table } from '@devup-ui/components'
import { useState } from 'react'

const ITEMS = [
  { item: '코튼 셔츠', kind: '상의', stock: 24 },
  { item: '울 스웨터', kind: '상의', stock: 8 },
  { item: '데님 팬츠', kind: '하의', stock: 13 },
  { item: '러닝화', kind: '신발', stock: 0 },
]

export default function Filter() {
  const [kinds, setKinds] = useState<string[]>(['상의'])

  return (
    <Table
      aria-label="재고 목록"
      columns={[
        { header: '상품', key: 'item' },
        {
          filter: {
            onChange: setKinds,
            options: [{ value: '상의' }, { value: '하의' }, { value: '신발' }],
            value: kinds,
          },
          header: '종류',
          key: 'kind',
          width: 160,
        },
        { align: 'end', header: '재고', key: 'stock', width: 104 },
      ]}
      labels={{ done: '완료', filtered: (count) => `${count}개 고름` }}
      rowKey={(item) => item.item}
      rows={ITEMS.filter(
        ({ kind }) => kinds.length === 0 || kinds.includes(kind),
      )}
    />
  )
}
