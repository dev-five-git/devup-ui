'use client'

import { Tab, TabList, TabPanel, TabTrigger } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

const TABS = ['Tab1', 'Tab2', 'Tab3']

/**
 * **Controlled**
 * Pass `value` and `onValueChange` to keep the selected tab in your own state, for example to sync it with the URL.
 */
export default function Controlled() {
  const [value, setValue] = useState('Tab1')

  return (
    <VStack gap="8px">
      <Tab onValueChange={setValue} value={value}>
        <TabList aria-label="Controlled tabs">
          {TABS.map((tab) => (
            <TabTrigger key={tab} value={tab}>
              {tab}
            </TabTrigger>
          ))}
        </TabList>
        {TABS.map((tab) => (
          <TabPanel key={tab} value={tab}>
            Content of {tab}
          </TabPanel>
        ))}
      </Tab>
      <Text color="$caption" typography="caption">
        Selected: {value}
      </Text>
    </VStack>
  )
}
