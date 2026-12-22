import { Meta, StoryObj } from '@storybook/react-vite'

import { BottomSheet } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof BottomSheet> = {
  title: 'Devfive/BottomSheet',
  component: BottomSheet,
}

export const Default: Story = {
  args: {
    'aria-label': 'About the update',
    children: 'The new version is ready. It opens the next time you start.',
    onClose: () => {},
    open: true,
  },
}

export const Action: Story = {
  args: {
    action: { label: 'Turn on', onClick: () => {} },
    'aria-label': 'Notifications',
    cancelLabel: 'Not now',
    children: 'We tell you when someone answers you.',
    onClose: () => {},
    open: true,
  },
}

export const Options: Story = {
  args: {
    onClose: () => {},
    open: true,
    options: [
      { label: '10', value: '10' },
      { label: '20', value: '20' },
      { label: '50', value: '50' },
    ],
    title: 'Items per page',
    value: '20',
  },
}

export default meta
