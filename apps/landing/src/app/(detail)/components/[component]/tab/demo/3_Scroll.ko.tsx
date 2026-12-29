import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

const MONTHS = [
  '2026년 1월',
  '2026년 2월',
  '2026년 3월',
  '2026년 4월',
  '2026년 5월',
  '2026년 6월',
  '2026년 7월',
  '2026년 8월',
]

export default function Scroll() {
  return (
    <Tab defaultValue="2026년 1월">
      <TabList aria-label="월">
        {MONTHS.map((month) => (
          <TabTrigger key={month} value={month}>
            {month}
          </TabTrigger>
        ))}
      </TabList>
      {MONTHS.map((month) => (
        <TabPanel key={month} value={month}>
          {month} 보고서
        </TabPanel>
      ))}
    </Tab>
  )
}
