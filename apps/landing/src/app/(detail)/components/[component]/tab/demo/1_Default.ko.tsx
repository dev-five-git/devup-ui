import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Default() {
  return (
    <Tab defaultValue="profile">
      <TabList aria-label="설정">
        <TabTrigger value="profile">프로필</TabTrigger>
        <TabTrigger value="account">계정</TabTrigger>
        <TabTrigger value="team">팀</TabTrigger>
      </TabList>
      <TabPanel value="profile">이름과 사진</TabPanel>
      <TabPanel value="account">이메일과 비밀번호</TabPanel>
      <TabPanel value="team">함께 일하는 사람</TabPanel>
    </Tab>
  )
}
