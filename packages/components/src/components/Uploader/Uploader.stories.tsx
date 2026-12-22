import { Meta, StoryObj } from '@storybook/react-vite'

import { Uploader } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Uploader> = {
  title: 'Devfive/Uploader',
  component: Uploader,
  args: {
    accept: '.pdf,.hwp',
    'aria-label': 'Attachments',
    maxFiles: 10,
    maxSize: 10 * 1024 * 1024,
    multiple: true,
  },
}

export const Default: Story = {}

export const Files: Story = {
  args: {
    defaultFiles: [
      { id: '1', name: 'sending.pdf', progress: 0.7 },
      { id: '2', name: 'done.pdf' },
      { error: 'The connection was lost', id: '3', name: 'failed.hwp' },
    ],
  },
}

export const Image: Story = { args: { accept: undefined, type: 'image' } }

export const Disabled: Story = { args: { disabled: true } }

export default meta
