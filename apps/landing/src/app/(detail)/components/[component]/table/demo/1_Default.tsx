'use client'

import {
  Button,
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
  Table,
} from '@devup-ui/components'

const ORDERS = [
  {
    amount: 87000,
    buyer: 'Seoyeon Kim',
    date: '2026.12.23',
    id: '1025',
    item: 'Cotton shirt',
  },
  {
    amount: 128000,
    buyer: 'Jihoon Park',
    date: '2026.12.22',
    id: '1024',
    item: 'Denim pants and 1 more',
  },
  {
    amount: 45000,
    buyer: 'Haeun Lee',
    date: '2026.12.22',
    id: '1023',
    item: 'Wool muffler',
  },
  {
    amount: 119000,
    buyer: 'Minjun Choi',
    date: '2026.12.21',
    id: '1022',
    item: 'Running shoes',
  },
  {
    amount: 35000,
    buyer: 'Yujin Jung',
    date: '2026.12.20',
    id: '1021',
    item: 'Canvas bag',
  },
]

const won = (amount: number) => `₩${amount.toLocaleString('en')}`

/**
 * **Default**
 * Give it `columns`, `rows` and a `rowKey`. With `rowHref` the first column is a link, which is pressed anywhere in the row. A column with `compare` sorts the rows, and `actions` are at the end of each. `onNavigate` is only here to keep the rows from leaving this page.
 */
export default function Default() {
  return (
    <Table
      actions={(order) => (
        <Select>
          <SelectTrigger asChild>
            <Button
              aria-label={`More of ${order.item}`}
              icon={
                <svg
                  fill="currentColor"
                  height="16"
                  viewBox="0 0 24 24"
                  width="16"
                >
                  <circle cx="5" cy="12" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="19" cy="12" r="1.75" />
                </svg>
              }
              size="sm"
              variant="ghost"
            />
          </SelectTrigger>
          <SelectContainer>
            <SelectOption value="copy">Copy its number</SelectOption>
            <SelectOption danger value="cancel">
              Cancel the order
            </SelectOption>
          </SelectContainer>
        </Select>
      )}
      aria-label="Orders"
      columns={[
        { header: 'Item', key: 'item' },
        { header: 'Buyer', key: 'buyer', width: 128 },
        {
          compare: (a, b) => a.date.localeCompare(b.date),
          header: 'Date',
          key: 'date',
          width: 120,
        },
        {
          align: 'end',
          cell: (order) => won(order.amount),
          compare: (a, b) => a.amount - b.amount,
          header: 'Amount',
          key: 'amount',
          width: 120,
        },
      ]}
      defaultSort={{ direction: 'desc', key: 'date' }}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(order) => `/orders/${order.id}`}
      rowKey={(order) => order.id}
      rows={ORDERS}
    />
  )
}
