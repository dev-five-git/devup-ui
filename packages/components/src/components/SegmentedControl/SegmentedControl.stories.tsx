import { Meta, StoryObj } from '@storybook/react-vite'

import { SegmentedControl } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof SegmentedControl> = {
  title: 'Devfive/SegmentedControl',
  component: SegmentedControl,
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
    'aria-label': 'Visits of',
    defaultValue: 'month',
    options: [
      { label: 'A week', value: 'week' },
      { label: 'A month', value: 'month' },
      { label: '3 months', value: 'quarter' },
    ],
  },
}

export const Fit: Story = {
  args: {
    'aria-label': 'Questions about',
    defaultValue: 'all',
    fit: true,
    options: [
      { label: 'All', value: 'all' },
      { label: 'Opening hours and tickets', value: 'visit' },
      { label: 'Members', value: 'members' },
    ],
  },
}

export default meta
