'use client'

import { Table } from '@devup-ui/components'
import { useState } from 'react'

const ITEMS = [
  { item: 'Cotton shirt', kind: 'Tops', stock: 24 },
  { item: 'Wool sweater', kind: 'Tops', stock: 8 },
  { item: 'Denim pants', kind: 'Bottoms', stock: 13 },
  { item: 'Running shoes', kind: 'Shoes', stock: 0 },
]

/**
 * **Filter**
 * A column with `filter` has a list in its header, which counts once `Done` is pressed. Give it the rows that are left. Cards have no headers, so keep a `Search` or a `Dropdown` over a table that is read on a phone.
 */
export default function Filter() {
  const [kinds, setKinds] = useState<string[]>(['Tops'])

  return (
    <Table
      aria-label="Stock"
      columns={[
        { header: 'Item', key: 'item' },
        {
          filter: {
            onChange: setKinds,
            options: [
              { value: 'Tops' },
              { value: 'Bottoms' },
              { value: 'Shoes' },
            ],
            value: kinds,
          },
          header: 'Kind',
          key: 'kind',
          width: 160,
        },
        { align: 'end', header: 'Stock', key: 'stock', width: 104 },
      ]}
      rowKey={(item) => item.item}
      rows={ITEMS.filter(
        ({ kind }) => kinds.length === 0 || kinds.includes(kind),
      )}
    />
  )
}
