import { Meta, StoryObj } from '@storybook/react-vite'

import { Header } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Header> = {
  title: 'Devfive/Header',
  component: Header,
  parameters: { layout: 'fullscreen' },
  args: {
    current: '#send',
    items: [
      { href: '#docs', label: 'Docs' },
      {
        items: [
          { href: '#pay', label: 'Pay' },
          { href: '#send', label: 'Send' },
        ],
        label: 'Products',
      },
      { items: [{ href: '#team', label: 'Team' }], label: 'Company' },
    ],
    logo: <b>Logo</b>,
  },
  decorators: [
    (Story) => (
      <div style={{ height: '200vh' }}>
        <Story />
        <div style={{ background: '#674DC7', height: 400 }} />
      </div>
    ),
  ],
}

export const Default: Story = {}

export const Overlay: Story = { args: { overlay: true } }

export default meta
