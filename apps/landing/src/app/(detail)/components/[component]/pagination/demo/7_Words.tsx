'use client'

import { PaginationBar } from '@devup-ui/components'

/**
 * **Words**
 * Use `formatRange`, `pageSizeLabel` and `formatPageSize` for words of your own, and `pageSizes` for the numbers to pick from.
 */
export default function Words() {
  return (
    <PaginationBar
      defaultPageSize={15}
      formatPageSize={(size) => `${size}개`}
      formatRange={(first, last, total) => `${total}개 중 ${first}-${last}`}
      pageSizeLabel="한 쪽에"
      pageSizes={[15, 30, 60]}
      totalItems={128}
    />
  )
}
