import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Default**
 * `Tab` holds a `TabList` of `TabTrigger`s and one `TabPanel` per trigger with the same `value`. Name the list with `aria-label`. Arrow keys, `Home` and `End` move between tabs, and only the selected tab is in the tab order.
 */
export default function Default() {
  return (
    <Tab defaultValue="overview">
      <TabList aria-label="Project">
        <TabTrigger value="overview">Overview</TabTrigger>
        <TabTrigger value="activity">Activity</TabTrigger>
        <TabTrigger value="settings">Settings</TabTrigger>
      </TabList>
      <TabPanel value="overview">A summary of the project.</TabPanel>
      <TabPanel value="activity">Recent commits and comments.</TabPanel>
      <TabPanel value="settings">Name, visibility and members.</TabPanel>
    </Tab>
  )
}
