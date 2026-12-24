'use client'

import { Table } from '@devup-ui/components'

const MEMBERS = [
  {
    email: 'seoyeon@example.com',
    id: 'seoyeon',
    name: 'Seoyeon Kim',
    role: 'Owner',
  },
  {
    email: 'jihoon@example.com',
    id: 'jihoon',
    name: 'Jihoon Park',
    role: 'Editor',
  },
  {
    email: 'haeun@example.com',
    id: 'haeun',
    name: 'Haeun Lee',
    role: 'Editor',
  },
  { email: '', id: 'minjun', name: 'Minjun Choi', role: 'Viewer' },
]

/**
 * **Selection**
 * Rows have a checkbox with `selectable`, `selected` or `defaultSelected`, and `onSelect` gets the keys of those that are checked. `isRowSelectable` keeps some out of it.
 */
export default function Selection() {
  return (
    <Table
      aria-label="Members"
      columns={[
        { header: 'Name', key: 'name' },
        { header: 'Email', key: 'email', width: 200 },
        { header: 'Role', key: 'role', width: 120 },
      ]}
      defaultSelected={['jihoon', 'haeun']}
      isRowSelectable={(member) => member.role !== 'Owner'}
      rowKey={(member) => member.id}
      rows={MEMBERS}
    />
  )
}
