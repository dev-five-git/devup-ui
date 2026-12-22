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

export const Placements: Story = {
  args: {
    children: <Button>Trigger</Button>,
    content: 'Tooltip',
  },
  render: () => (
    <div
      style={{
        display: 'grid',
        gap: '64px 120px',
        gridTemplateColumns: 'repeat(3, max-content)',
        padding: '20px 60px',
      }}
    >
      {(
        [
          'top-start',
          'top',
          'top-end',
          'left-start',
          'left',
          'left-end',
          'right-start',
          'right',
          'right-end',
          'bottom-start',
          'bottom',
          'bottom-end',
        ] as const
      ).map((placement) => (
        <Tooltip key={placement} content="Tooltip" open placement={placement}>
          <Button>{placement}</Button>
        </Tooltip>
      ))}
    </div>
  ),
}

export default meta
