import { Meta, StoryObj } from '@storybook/react-vite'

import { Pagination } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Pagination> = {
  title: 'Devfive/Pagination',
  component: Pagination,
}

export const Default: Story = {
  args: { defaultPage: 3, totalPages: 10 },
}

export const ManyPages: Story = {
  args: { defaultPage: 7, totalPages: 30 },
}

export const Ends: Story = {
  args: { defaultPage: 6, ends: 'numbers', totalPages: 12 },
}

export const Circle: Story = {
  args: { defaultPage: 3, totalPages: 10, variant: 'circle' },
}

export const Clear: Story = {
  args: { defaultPage: 3, totalPages: 10, variant: 'clear' },
}

export const Input: Story = {
  args: { totalPages: 30, type: 'input' },
}

export default meta
