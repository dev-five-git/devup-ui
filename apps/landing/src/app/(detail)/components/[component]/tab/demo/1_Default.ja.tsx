import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

export default function Default() {
  return (
    <Tab defaultValue="profile">
      <TabList aria-label="設定">
        <TabTrigger value="profile">プロフィール</TabTrigger>
        <TabTrigger value="account">アカウント</TabTrigger>
        <TabTrigger value="team">チーム</TabTrigger>
      </TabList>
      <TabPanel value="profile">名前と写真</TabPanel>
      <TabPanel value="account">メールアドレスとパスワード</TabPanel>
      <TabPanel value="team">一緒に働くメンバー</TabPanel>
    </Tab>
  )
}
