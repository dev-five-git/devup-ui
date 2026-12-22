import { Meta, StoryObj } from '@storybook/react-vite'

import { Confirm } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Confirm> = {
  title: 'Devfive/Confirm',
  component: Confirm,
}

export const Default: Story = {
  args: {
    children: 'You cannot get it back.',
    onCancel: () => {},
    onConfirm: () => {},
    open: true,
    title: 'Delete this file?',
  },
}

export const Alert: Story = {
  args: {
    children: 'Check your connection and try again.',
    confirmLabel: 'OK',
    onConfirm: () => {},
    open: true,
    title: 'The message was not sent',
  },
}

export default meta
