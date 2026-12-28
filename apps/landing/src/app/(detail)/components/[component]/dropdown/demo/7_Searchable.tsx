import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const CITIES = [
  { keywords: ['Netherlands'], label: 'Amsterdam', value: 'ams' },
  { keywords: ['Thailand', 'Krung Thep'], label: 'Bangkok', value: 'bkk' },
  { keywords: ['Germany'], label: 'Berlin', value: 'ber' },
  { keywords: ['UK', 'England'], label: 'London', value: 'lon' },
  { keywords: ['USA', 'NYC'], label: 'New York', value: 'nyc' },
  { keywords: ['France'], label: 'Paris', value: 'par' },
  { keywords: ['Korea', '서울'], label: 'Seoul', value: 'sel' },
  { keywords: ['Singapore'], label: 'Singapore', value: 'sin' },
  { keywords: ['Australia'], label: 'Sydney', value: 'syd' },
  { keywords: ['Japan', '東京'], label: 'Tokyo', value: 'tyo' },
]

/**
 * **Searchable**
 * Use `searchable` for many options. It leaves those with the text in their `label` or `keywords`, as `USA` finds New York, and Enter chooses the first. Korean is found while a syllable is typed, and by its first letters.
 */
export default function Searchable() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="city">City</Label>
      <Dropdown defaultValue="sel" id="city" options={CITIES} searchable />
    </Flex>
  )
}
