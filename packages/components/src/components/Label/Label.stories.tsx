import { Meta, StoryObj } from '@storybook/react-vite'

import { Label } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Label> = {
  title: 'Devfive/Label',
  component: Label,
  decorators: [
    (Story) => (
      <div style={{ padding: '60px' }}>
        <Story />
      </div>
    ),
  ],
}

export const Default: Story = {
  args: {
    children: 'label',
  },
}

export const Help: Story = {
  args: {
    children: 'label',
    help: 'Explains the field',
  },
}

export default meta
