import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Colors() {
  return (
    <Tab defaultValue="open">
      <TabList
        aria-label="이슈"
        colors={{ focus: '#8FD3A3', primary: '#2CA353' }}
      >
        <TabTrigger value="open">열림</TabTrigger>
        <TabTrigger value="closed">닫힘</TabTrigger>
      </TabList>
      <TabPanel value="open">열린 이슈 3개</TabPanel>
      <TabPanel value="closed">닫힌 이슈 12개</TabPanel>
    </Tab>
  )
}
