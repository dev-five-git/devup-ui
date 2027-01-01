import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop of `TabList` to change the selected tab (`primary`), the other tabs (`text`, and `textHover` under the mouse or pressed), the disabled ones (`disabledText`) and the focus ring (`focus`).
 */
export default function Colors() {
  return (
    <Tab defaultValue="open">
      <TabList
        aria-label="Issues"
        colors={{ focus: '#8FD3A3', primary: '#2CA353' }}
      >
        <TabTrigger value="open">Open</TabTrigger>
        <TabTrigger value="closed">Closed</TabTrigger>
      </TabList>
      <TabPanel value="open">3 open issues</TabPanel>
      <TabPanel value="closed">12 closed issues</TabPanel>
    </Tab>
  )
}
