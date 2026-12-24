import { Meta, StoryObj } from '@storybook/react-vite'

import { Table } from './index'

interface Order {
  amount: number
  buyer: string
  id: string
  item: string
}

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Table<Order>> = {
  title: 'Devfive/Table',
  component: Table<Order>,
  args: {
    'aria-label': 'Orders',
    columns: [
      { header: 'Item', key: 'item' },
      { header: 'Buyer', key: 'buyer', width: 160 },
      {
        align: 'end',
        compare: (a, b) => a.amount - b.amount,
        header: 'Amount',
        key: 'amount',
        width: 160,
      },
    ],
    rowKey: (order) => order.id,
    rows: [
      { amount: 87000, buyer: 'Seoyeon Kim', id: '3', item: 'Cotton shirt' },
      { amount: 128000, buyer: 'Jihoon Park', id: '2', item: 'Denim pants' },
      { amount: 45000, buyer: 'Haeun Lee', id: '1', item: 'Wool muffler' },
    ],
  },
}

export const Default: Story = {}

export const Selection: Story = { args: { defaultSelected: ['2'] } }

export const Loading: Story = { args: { loading: true, rows: [] } }

export const Empty: Story = { args: { rows: [] } }

export default meta
