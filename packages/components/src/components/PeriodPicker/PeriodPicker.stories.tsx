import { Meta, StoryObj } from '@storybook/react-vite'

import { PeriodPicker } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof PeriodPicker> = {
  title: 'Devfive/PeriodPicker',
  component: PeriodPicker,
  args: {
    'aria-label': 'Period',
    defaultValue: { end: '2024-11-12', start: '2024-10-30' },
    width: 320,
  },
}

export const Default: Story = {}

export const Limits: Story = {
  args: { max: '2024-12-20', maxDays: 14, min: '2024-10-05' },
}

export const Korean: Story = { args: { locale: 'ko' } }

export const Disabled: Story = { args: { disabled: true } }

export default meta
