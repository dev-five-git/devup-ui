import { Meta, StoryObj } from '@storybook/react-vite'

import { Snackbar } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Snackbar> = {
  title: 'Devfive/Snackbar',
  component: Snackbar,
}

export const Success: Story = {
  args: {
    duration: null,
    message: 'File uploaded',
    open: true,
    variant: 'success',
  },
}

export const Error: Story = {
  args: {
    duration: null,
    message: 'Could not upload the file',
    open: true,
    variant: 'error',
  },
}

export default meta
