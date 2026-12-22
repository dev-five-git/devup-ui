import { Pagination } from '@devup-ui/components'

/**
 * **Input**
 * Use `type="input"` to type the page instead. It moves on Enter or when the field loses focus, to the first or the last page when there is no such page.
 */
export default function Input() {
  return <Pagination defaultPage={1} totalPages={30} type="input" />
}
