import { Pagination } from '@devup-ui/components'

/**
 * **Default**
 * Give the number of pages with `totalPages`. It renders a `navigation` landmark named "Pagination"; the current page button has `aria-current="page"`, and previous and next are disabled at the ends.
 */
export default function Default() {
  return <Pagination totalPages={3} />
}
