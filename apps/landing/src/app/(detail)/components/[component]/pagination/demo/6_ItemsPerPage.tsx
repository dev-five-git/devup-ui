import { PaginationBar } from '@devup-ui/components'

/**
 * **Items per Page**
 * Use `PaginationBar` with `totalItems` to tell the items on the page and let the user pick how many it has. A pick keeps the first item of the page in view. It takes one row from 720px of room, and two below.
 */
export default function ItemsPerPage() {
  return <PaginationBar defaultPage={4} totalItems={315} />
}
