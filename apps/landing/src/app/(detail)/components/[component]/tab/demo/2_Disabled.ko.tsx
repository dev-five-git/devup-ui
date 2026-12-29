import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Tab defaultValue="monthly">
      <TabList aria-label="요금제">
        <TabTrigger value="monthly">월간</TabTrigger>
        <TabTrigger disabled value="yearly">
          연간
        </TabTrigger>
        <TabTrigger value="team">팀</TabTrigger>
      </TabList>
      <TabPanel value="monthly">매달 결제합니다</TabPanel>
      <TabPanel value="yearly">1년에 한 번 결제합니다</TabPanel>
      <TabPanel value="team">팀원 수만큼 결제합니다</TabPanel>
    </Tab>
  )
}
