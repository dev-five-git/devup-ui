'use client'

import { PaginationBar } from '@devup-ui/components'

export default function Words() {
  return (
    <PaginationBar
      defaultPageSize={15}
      formatPageSize={(size) => `${size}件`}
      formatRange={(first, last, total) => `${total}件中 ${first}-${last}件`}
      pageSizeLabel="1ページに"
      pageSizes={[15, 30, 60]}
      totalItems={128}
    />
  )
}
