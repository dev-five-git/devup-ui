import { Meta, StoryObj } from '@storybook/react-vite'

import { Dropdown } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Dropdown> = {
  title: 'Devfive/Dropdown',
  component: Dropdown,
  args: {
    'aria-label': 'Fruit',
    options: [
      { label: 'Apple', value: 'apple' },
      { label: 'Banana', value: 'banana' },
      { disabled: true, label: 'Cherry', value: 'cherry' },
    ],
    placeholder: 'Choose a fruit',
    width: 300,
  },
}

export const Default: Story = {}

export const Disabled: Story = {
  args: { defaultValue: 'apple', disabled: true },
}

export const Error: Story = {
  args: { error: true, errorMessage: 'Choose a fruit' },
}

export default meta
