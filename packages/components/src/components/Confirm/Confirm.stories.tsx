import { Meta, StoryObj } from '@storybook/react-vite'

import { Confirm } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Confirm> = {
  title: 'Devfive/Confirm',
  component: Confirm,
}

export const Default: Story = {
  args: {
    description: 'Changes you made will not be saved.',
    onCancel: () => {},
    onConfirm: () => {},
    open: true,
    title: 'Leave this page?',
  },
}

export const Danger: Story = {
  args: {
    confirmText: 'Delete',
    danger: true,
    description: 'The project will be deleted for good.',
    onCancel: () => {},
    onConfirm: () => {},
    open: true,
    title: 'Delete this project?',
  },
}

export default meta
