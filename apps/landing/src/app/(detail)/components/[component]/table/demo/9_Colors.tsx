'use client'

import { Table } from '@devup-ui/components'

const PAGES = [
  { page: '/', views: '12,480' },
  { page: '/docs', views: '8,204' },
  { page: '/components', views: '6,911' },
]

/**
 * **Colors**
 * Pass `colors` to customize the table.
 */
export default function Colors() {
  return (
    <Table
      aria-label="Pages"
      colors={{
        border: 'light-dark(#BFE3D3, #1F4D3B)',
        headBackground: 'light-dark(#E6F6EF, #10291F)',
        hover: 'light-dark(#F3FBF7, #16382B)',
        primary: '#0E8A5F',
      }}
      columns={[
        { header: 'Page', key: 'page' },
        { align: 'end', header: 'Views', key: 'views', width: 160 },
      ]}
      defaultSelected={['/docs']}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(page) => page.page}
      rowKey={(page) => page.page}
      rows={PAGES}
    />
  )
}
