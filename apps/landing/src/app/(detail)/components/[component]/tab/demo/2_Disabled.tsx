import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Disabled**
 * A `disabled` tab cannot be selected, and the arrow keys skip it.
 */
export default function Disabled() {
  return (
    <Tab defaultValue="monthly">
      <TabList aria-label="Plan">
        <TabTrigger value="monthly">Monthly</TabTrigger>
        <TabTrigger disabled value="yearly">
          Yearly
        </TabTrigger>
        <TabTrigger value="team">Team</TabTrigger>
      </TabList>
      <TabPanel value="monthly">Pay every month</TabPanel>
      <TabPanel value="yearly">Pay once a year</TabPanel>
      <TabPanel value="team">Pay for each member</TabPanel>
    </Tab>
  )
}
