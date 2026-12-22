import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
]

/**
 * **Scroll**
 * Tabs that do not fit stay in one row, which scrolls. The selected tab and the focused one move into view.
 */
export default function Scroll() {
  return (
    <Tab defaultValue="January">
      <TabList aria-label="Month">
        {MONTHS.map((month) => (
          <TabTrigger key={month} value={month}>
            {month}
          </TabTrigger>
        ))}
      </TabList>
      {MONTHS.map((month) => (
        <TabPanel key={month} value={month}>
          {month} report
        </TabPanel>
      ))}
    </Tab>
  )
}
