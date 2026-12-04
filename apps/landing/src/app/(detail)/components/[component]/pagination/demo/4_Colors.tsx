'use client'

import { Pagination } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the current page (`primary`, `selectedBackground`), the buttons (`text`, `border`, `inputBackground`) and disabled arrows (`disabledText`). `previousLabel`, `nextLabel` and `getPageLabel` name the buttons in another language.
 */
export default function Colors() {
  return (
    <Pagination
      colors={{ primary: '#2CA353', selectedBackground: '#D9F2E1' }}
      defaultPage={2}
      getPageLabel={(page) => `${page} 페이지`}
      nextLabel="다음 페이지"
      previousLabel="이전 페이지"
      totalPages={5}
    />
  )
}
