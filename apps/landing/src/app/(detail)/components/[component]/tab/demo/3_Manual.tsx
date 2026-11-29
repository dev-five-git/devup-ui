import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Manual Activation**
 * With `activation="manual"`, arrow keys only move focus and `Enter` or `Space` selects the focused tab; use it when showing a panel is slow. A `disabled` tab is skipped by the arrow keys.
 */
export default function Manual() {
  return (
    <Tab activation="manual" defaultValue="mail">
      <TabList aria-label="Inbox">
        <TabTrigger value="mail">Mail</TabTrigger>
        <TabTrigger disabled value="archive">
          Archive
        </TabTrigger>
        <TabTrigger value="spam">Spam</TabTrigger>
      </TabList>
      <TabPanel value="mail">12 unread messages.</TabPanel>
      <TabPanel value="archive">Archived messages.</TabPanel>
      <TabPanel value="spam">No spam.</TabPanel>
    </Tab>
  )
}
