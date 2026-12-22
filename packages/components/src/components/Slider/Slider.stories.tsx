import { Meta, StoryObj } from '@storybook/react-vite'

import { Slider } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Slider> = {
  title: 'Devfive/Slider',
  component: Slider,
  args: { 'aria-label': 'Volume', defaultValue: 315, max: 1000, min: 1 },
}

export const Default: Story = {}

export const Track: Story = { args: { showInput: false, showRange: false } }

export const Disabled: Story = { args: { disabled: true } }

export default meta
