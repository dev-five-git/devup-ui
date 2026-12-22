import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Default**
 * Give a `TabTrigger` and its `TabPanel` the same `value`. Arrow keys, Home and End move between the tabs, and `defaultValue` is the tab selected at first.
 */
export default function Default() {
  return (
    <Tab defaultValue="profile">
      <TabList aria-label="Settings">
        <TabTrigger value="profile">Profile</TabTrigger>
        <TabTrigger value="account">Account</TabTrigger>
        <TabTrigger value="team">Team</TabTrigger>
      </TabList>
      <TabPanel value="profile">Your name and picture</TabPanel>
      <TabPanel value="account">Your email and password</TabPanel>
      <TabPanel value="team">The people you work with</TabPanel>
    </Tab>
  )
}
