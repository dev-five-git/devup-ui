'use client'

import { Table } from '@devup-ui/components'

const PRODUCTS = [
  {
    color: 'Ivory, M',
    id: '12',
    item: 'Thick fleece lined hoodie with a zip for the winter',
    maker: 'Mountain and river clothing',
  },
  { color: 'Navy, 32', id: '11', item: 'Denim pants', maker: 'Blue works' },
]

/**
 * **Long text**
 * Text that is too long for its column is cut off, and a tooltip shows all of it. `note` is a smaller line under it.
 */
export default function LongText() {
  return (
    <Table
      aria-label="Products"
      columns={[
        {
          header: 'Item',
          key: 'item',
          note: (product) => product.color,
          width: 264,
        },
        { header: 'Maker', key: 'maker', width: 160 },
        { cell: () => null, header: 'Memo', key: 'memo' },
      ]}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(product) => `/products/${product.id}`}
      rowKey={(product) => product.item}
      rows={PRODUCTS}
    />
  )
}
