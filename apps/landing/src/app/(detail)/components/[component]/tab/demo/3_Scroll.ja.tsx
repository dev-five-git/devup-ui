import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

const MONTHS = [
  '2026年1月',
  '2026年2月',
  '2026年3月',
  '2026年4月',
  '2026年5月',
  '2026年6月',
  '2026年7月',
  '2026年8月',
]

export default function Scroll() {
  return (
    <Tab defaultValue="2026年1月">
      <TabList aria-label="月">
        {MONTHS.map((month) => (
          <TabTrigger key={month} value={month}>
            {month}
          </TabTrigger>
        ))}
      </TabList>
      {MONTHS.map((month) => (
        <TabPanel key={month} value={month}>
          {month}のレポート
        </TabPanel>
      ))}
    </Tab>
  )
}
