import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const CITIES = [
  { keywords: ['Netherlands', '암스테르담'], label: 'Amsterdam', value: 'ams' },
  {
    keywords: ['Thailand', 'Krung Thep', '방콕'],
    label: 'Bangkok',
    value: 'bkk',
  },
  { keywords: ['Germany', '베를린'], label: 'Berlin', value: 'ber' },
  { keywords: ['UK', 'England', '런던'], label: 'London', value: 'lon' },
  { keywords: ['USA', 'NYC', '뉴욕'], label: 'New York', value: 'nyc' },
  { keywords: ['France', '파리'], label: 'Paris', value: 'par' },
  { keywords: ['Korea', '서울'], label: 'Seoul', value: 'sel' },
  { keywords: ['Singapore', '싱가포르'], label: 'Singapore', value: 'sin' },
  { keywords: ['Australia', '시드니'], label: 'Sydney', value: 'syd' },
  { keywords: ['Japan', '東京', '도쿄'], label: 'Tokyo', value: 'tyo' },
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
