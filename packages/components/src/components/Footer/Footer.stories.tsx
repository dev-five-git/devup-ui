import { Meta, StoryObj } from '@storybook/react-vite'

import { Footer, type FooterProps } from './index'

type Story = StoryObj<FooterProps>

const meta: Meta<FooterProps> = {
  title: 'Devfive/Footer',
  component: Footer,
  parameters: { layout: 'fullscreen' },
  args: {
    children: 'Devfive Inc.',
    copyright: 'Copyright © Devfive. All Rights Reserved.',
    logo: <b>DEVFIVE</b>,
    policies: [
      { href: '#privacy', label: 'Privacy policy', strong: true },
      { href: '#terms', label: 'Terms of use' },
    ],
  },
}

export const Default: Story = {
  args: {
    contact: {
      email: 'contact@devfive.kr',
      hours: '09:00 ~ 18:00',
      tel: '010-1234-5678',
      title: 'Customer center',
    },
  },
}

export const Rows: Story = {
  args: {
    familySites: [{ href: 'https://devfive.kr', label: 'Devfive' }],
    language: 'en',
    languages: [
      { label: '한국어', value: 'ko' },
      { label: 'English', value: 'en' },
    ],
    links: [
      { href: '#privacy', label: 'Privacy' },
      { href: '#terms', label: 'Terms' },
    ],
    linksDivider: 'line',
    social: [
      { href: 'https://www.youtube.com', type: 'youtube' },
      { href: 'https://x.com', type: 'x' },
    ],
  },
}

export const Menus: Story = {
  args: {
    menus: [
      { items: [{ href: '#pay', label: 'Pay' }], title: 'Products' },
      { items: [{ href: '#team', label: 'Team' }], title: 'Company' },
    ],
  },
}

export default meta
