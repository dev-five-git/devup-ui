import { Meta, StoryObj } from '@storybook/react-vite'

import { Tab, TabList, TabPanel, TabTrigger } from './index'

type Story = StoryObj<typeof meta>

const meta: Meta<typeof Tab> = {
  title: 'Devfive/Tab',
  component: Tab,
  decorators: [
    (Story) => (
      <div style={{ padding: '10px', width: '400px' }}>
        <Story />
      </div>
    ),
  ],
}

export const Default: Story = {
  args: {
    defaultValue: 'tab1',
    children: (
      <>
        <TabList aria-label="Tabs">
          <TabTrigger value="tab1">Tab1</TabTrigger>
          <TabTrigger value="tab2">Tab2</TabTrigger>
          <TabTrigger value="tab3">Tab3</TabTrigger>
        </TabList>
        <TabPanel value="tab1">Panel 1</TabPanel>
        <TabPanel value="tab2">Panel 2</TabPanel>
        <TabPanel value="tab3">Panel 3</TabPanel>
      </>
    ),
  },
}

export default meta
