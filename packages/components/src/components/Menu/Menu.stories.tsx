import { Meta, StoryObj } from '@storybook/react-vite'

import { Menu } from './index'

type Story = StoryObj<typeof meta>

const icon = (
  <svg fill="none" height="24" viewBox="0 0 24 24" width="24">
    <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
)

const meta: Meta<typeof Menu> = {
  title: 'Devfive/Menu',
  component: Menu,
  args: {
    'aria-label': 'Main',
    current: '#returns',
    groups: [
      {
        title: 'Shop',
        items: [
          { badge: 3, href: '#messages', icon, label: 'Messages' },
          {
            icon,
            items: [
              { href: '#new', label: 'New orders' },
              { href: '#returns', label: 'Returns' },
            ],
            label: 'Orders',
          },
          {
            icon,
            items: [{ href: '#stock', label: 'Stock' }],
            label: 'Products',
          },
        ],
      },
      {
        title: 'Account',
        items: [{ href: '#settings', icon, label: 'Settings' }],
      },
    ],
  },
}

export const Default: Story = {}

export const WithoutIcons: Story = {
  args: {
    groups: [
      {
        items: [
          { href: '#start', label: 'Getting started' },
          {
            items: [{ href: '#returns', label: 'Returns' }],
            label: 'Orders',
          },
        ],
      },
    ],
  },
}

export default meta
