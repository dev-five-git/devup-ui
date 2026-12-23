import { Pagination } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the current page (`primary`), what is under the mouse (`primaryBackground`) and the rest. Longer numbers make their buttons wider.
 */
export default function Colors() {
  return (
    <Pagination
      colors={{
        primary: '#1C7A3B',
        primaryBackground: 'light-dark(#DDF3E3, #1F3A28)',
      }}
      defaultPage={120}
      totalPages={250}
    />
  )
}
