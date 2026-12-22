import { Meta, StoryObj } from '@storybook/react-vite'

import { Snackbar } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Snackbar> = {
  title: 'Devfive/Snackbar',
  component: Snackbar,
}

export const Success: Story = {
  args: { children: 'Your changes are saved' },
}

export const Failure: Story = {
  args: { children: 'Your changes could not be saved', type: 'error' },
}

export const Warning: Story = {
  args: {
    action: { label: 'Stay', onClick: () => {} },
    children: 'You will be signed out in a minute',
    type: 'warning',
  },
}

export default meta
