import { Meta, StoryObj } from '@storybook/react-vite'

import { Pagination } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Pagination> = {
  title: 'Devfive/Pagination',
  component: Pagination,
  decorators: [
    (Story) => (
      <div style={{ padding: '10px' }}>
        <Story />
      </div>
    ),
  ],
}

export const Default: Story = {
  args: {
    defaultPage: 2,
    totalPages: 3,
  },
}

export const ManyPages: Story = {
  args: {
    defaultPage: 10,
    totalPages: 20,
  },
}

export default meta
