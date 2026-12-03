import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the indicator (`primary`), the tab text (`text`, `hoverText`, `selectedText`, `disabledText`) and the line under the tabs (`border`).
 */
export default function Colors() {
  return (
    <Tab
      colors={{
        primary: '#2CA353',
        selectedText: '#2CA353',
        border: 'transparent',
      }}
      defaultValue="day"
    >
      <TabList aria-label="Period">
        <TabTrigger value="day">Day</TabTrigger>
        <TabTrigger value="week">Week</TabTrigger>
        <TabTrigger value="month">Month</TabTrigger>
      </TabList>
      <TabPanel value="day">Today</TabPanel>
      <TabPanel value="week">This week</TabPanel>
      <TabPanel value="month">This month</TabPanel>
    </Tab>
  )
}
