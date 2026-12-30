'use client'

import { PaginationBar } from '@devup-ui/components'

export default function ItemsPerPage() {
  return (
    <PaginationBar
      defaultPage={4}
      formatPageSize={(size) => `${size}件`}
      formatRange={(first, last, total) => `${total}件中 ${first}-${last}件`}
      pageSizeLabel="表示件数"
      totalItems={315}
    />
  )
}
