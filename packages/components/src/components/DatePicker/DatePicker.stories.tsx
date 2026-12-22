import { Meta, StoryObj } from '@storybook/react-vite'

import { DatePicker } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof DatePicker> = {
  title: 'Devfive/DatePicker',
  component: DatePicker,
  args: { 'aria-label': 'Date', defaultValue: '2024-11-21', width: 300 },
}

export const Default: Story = {}

export const Limits: Story = {
  args: { max: '2024-12-20', min: '2024-11-05' },
}

export const Korean: Story = { args: { locale: 'ko' } }

export const Disabled: Story = { args: { disabled: true } }

export default meta
