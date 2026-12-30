import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Tab defaultValue="monthly">
      <TabList aria-label="料金プラン">
        <TabTrigger value="monthly">月払い</TabTrigger>
        <TabTrigger disabled value="yearly">
          年払い
        </TabTrigger>
        <TabTrigger value="team">チーム</TabTrigger>
      </TabList>
      <TabPanel value="monthly">毎月請求されます</TabPanel>
      <TabPanel value="yearly">年に1回請求されます</TabPanel>
      <TabPanel value="team">メンバーの人数分が請求されます</TabPanel>
    </Tab>
  )
}
