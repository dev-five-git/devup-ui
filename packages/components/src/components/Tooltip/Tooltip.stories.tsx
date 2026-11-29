import { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '../Button'
import { Tooltip } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Tooltip> = {
  title: 'Devfive/Tooltip',
  component: Tooltip,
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
    children: <Button>Hover me</Button>,
    content: 'Tooltip',
  },
}

export const Open: Story = {
  args: {
    children: <Button>Trigger</Button>,
    content: 'Tooltip',
    defaultOpen: true,
    placement: 'bottom',
  },
}

export default meta
