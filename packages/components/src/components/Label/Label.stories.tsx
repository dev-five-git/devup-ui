import { Meta, StoryObj } from '@storybook/react-vite'

import { Label } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Label> = {
  title: 'Devfive/Label',
  component: Label,
  decorators: [
    (Story) => (
      <div style={{ padding: '10px' }}>
        <Story />
      </div>
    ),
  ],
}

export const Default: Story = {
  args: {
    children: 'Email',
  },
}

export const Required: Story = {
  args: {
    children: 'Email',
    required: true,
  },
}

export const Disabled: Story = {
  args: {
    children: 'Email',
    disabled: true,
  },
}

export default meta
