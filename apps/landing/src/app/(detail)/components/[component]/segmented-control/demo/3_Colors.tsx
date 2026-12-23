import { SegmentedControl } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change what is behind the options and the one that is chosen.
 */
export default function Colors() {
  return (
    <SegmentedControl
      aria-label="Unit"
      colors={{
        background: '#2CA3531A',
        primary: '#2CA353',
        selectedBackground: '#2CA353',
        selectedBorder: '#2CA353',
        selectedText: '#FFF',
      }}
      defaultValue="celsius"
      options={[
        { label: '°C', value: 'celsius' },
        { label: '°F', value: 'fahrenheit' },
      ]}
    />
  )
}
