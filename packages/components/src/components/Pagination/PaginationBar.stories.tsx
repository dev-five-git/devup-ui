import { Meta, StoryObj } from '@storybook/react-vite'

import { PaginationBar } from './PaginationBar'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof PaginationBar> = {
  title: 'Devfive/PaginationBar',
  component: PaginationBar,
  args: { defaultPage: 4, totalItems: 315 },
}

export const Default: Story = {}

export const Empty: Story = { args: { totalItems: 0 } }

export default meta
