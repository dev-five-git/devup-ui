'use client'

import { PaginationBar } from '@devup-ui/components'

export default function ItemsPerPage() {
  return (
    <PaginationBar
      defaultPage={4}
      formatPageSize={(size) => `${size}개`}
      formatRange={(first, last, total) => `${total}개 중 ${first}-${last}`}
      pageSizeLabel="한 쪽에"
      totalItems={315}
    />
  )
}
