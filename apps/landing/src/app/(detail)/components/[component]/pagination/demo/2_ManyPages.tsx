import { Pagination } from '@devup-ui/components'

/**
 * **Many Pages**
 * With more than 20 pages, buttons at both ends lead to the first and the last page.
 */
export default function ManyPages() {
  return <Pagination defaultPage={7} totalPages={30} />
}
