'use client'

import { Pagination } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

const ITEMS = Array.from({ length: 42 }, (_, index) => `Item ${index + 1}`)
const PER_PAGE = 5

/**
 * **Controlled**
 * Pass `page` and `onPageChange` to keep the page in your own state and show the items of that page. Name the landmark with `aria-label` when a page has more than one pagination.
 */
export default function Controlled() {
  const [page, setPage] = useState(1)
  const totalPages = Math.ceil(ITEMS.length / PER_PAGE)

  return (
    <VStack gap="16px">
      <Text color="$text" typography="body">
        {ITEMS.slice((page - 1) * PER_PAGE, page * PER_PAGE).join(', ')}
      </Text>
      <Pagination
        aria-label="Items"
        onPageChange={setPage}
        page={page}
        totalPages={totalPages}
      />
    </VStack>
  )
}
