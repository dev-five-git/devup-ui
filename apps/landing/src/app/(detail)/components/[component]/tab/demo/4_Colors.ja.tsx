import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Colors() {
  return (
    <Tab defaultValue="open">
      <TabList
        aria-label="Issue"
        colors={{ focus: '#8FD3A3', primary: '#2CA353' }}
      >
        <TabTrigger value="open">オープン</TabTrigger>
        <TabTrigger value="closed">クローズ済み</TabTrigger>
      </TabList>
      <TabPanel value="open">オープンなIssue 3件</TabPanel>
      <TabPanel value="closed">クローズ済みのIssue 12件</TabPanel>
    </Tab>
  )
}
