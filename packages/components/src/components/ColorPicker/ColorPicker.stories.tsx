import { Meta, StoryObj } from '@storybook/react-vite'

import { ColorPicker } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof ColorPicker> = {
  title: 'Devfive/ColorPicker',
  component: ColorPicker,
  args: { 'aria-label': 'Color', defaultValue: '#774CC5' },
}

export const Default: Story = {}

export const Alpha: Story = { args: { alpha: true } }

export const Swatch: Story = { args: { swatch: true } }

export const Empty: Story = { args: { defaultValue: undefined } }

export const Disabled: Story = { args: { disabled: true } }

export default meta
