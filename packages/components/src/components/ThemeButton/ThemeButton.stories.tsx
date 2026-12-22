import { Meta, StoryObj } from '@storybook/react-vite'

import { ThemeButton } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof ThemeButton> = {
  title: 'Devfive/ThemeButton',
  component: ThemeButton,
}

export const Default: Story = {}

export const Small: Story = {
  args: { size: 'sm' },
}

export const Large: Story = {
  args: { size: 'lg' },
}

export default meta
