import { Meta, StoryObj } from '@storybook/react-vite'

import { TimePicker } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof TimePicker> = {
  title: 'Devfive/TimePicker',
  component: TimePicker,
  args: { 'aria-label': 'Time', defaultValue: '15:43', width: 300 },
}

export const Default: Story = {}

export const Seconds: Story = {
  args: { defaultValue: '15:43:11', seconds: true },
}

export const Korean: Story = {
  args: {
    labels: { hourUnit: '시', minuteUnit: '분', secondUnit: '초' },
    locale: 'ko',
    separator: 'unit',
  },
}

export const Limits: Story = {
  args: { max: '18:00', min: '09:00', minuteStep: 10 },
}

export const Disabled: Story = { args: { disabled: true } }

export default meta
