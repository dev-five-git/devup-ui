import { Meta, StoryObj } from '@storybook/react-vite'

import { Tab, TabList, TabPanel, TabTrigger } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Tab> = {
  title: 'Devfive/Tab',
  component: Tab,
}

const children = (
  <>
    <TabList aria-label="Settings">
      <TabTrigger value="profile">Profile</TabTrigger>
      <TabTrigger value="account">Account</TabTrigger>
      <TabTrigger disabled value="billing">
        Billing
      </TabTrigger>
    </TabList>
    <TabPanel value="profile">Profile panel</TabPanel>
    <TabPanel value="account">Account panel</TabPanel>
    <TabPanel value="billing">Billing panel</TabPanel>
  </>
)

export const Default: Story = {
  args: { children, defaultValue: 'profile' },
}

export const Manual: Story = {
  args: { activation: 'manual', children, defaultValue: 'profile' },
}

export default meta
