import { Pagination } from '@devup-ui/components'

/**
 * **Default**
 * Shows five page numbers with the current one in the middle, or fewer where there is no room for them. An arrow with nowhere to go is disabled.
 */
export default function Default() {
  return <Pagination defaultPage={3} totalPages={10} />
}
