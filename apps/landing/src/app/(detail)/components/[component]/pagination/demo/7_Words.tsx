'use client'

import { PaginationBar } from '@devup-ui/components'

/**
 * **Words**
 * Use `formatRange` and `pageSizeLabel` for words of your own, and `pageSizes` for the numbers to pick from.
 */
export default function Words() {
  return (
    <PaginationBar
      defaultPageSize={15}
      formatRange={(first, last, total) => `${total}개 중 ${first}-${last}`}
      pageSizeLabel="페이지 당 항목 수"
      pageSizes={[15, 30, 60]}
      totalItems={128}
    />
  )
}
