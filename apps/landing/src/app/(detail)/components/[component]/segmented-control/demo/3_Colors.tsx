import { SegmentedControl } from '@devup-ui/components'

const PRIMARY = 'var(--primary, #634AF8)'

/**
 * **Colors**
 * Use the `colors` prop to change what is behind the options and the one that is chosen. Here they go by `primary` of the theme.
 */
export default function Colors() {
  return (
    <SegmentedControl
      aria-label="Unit"
      colors={{
        background: `color-mix(in srgb, ${PRIMARY} 10%, transparent)`,
        hoverBackground: `color-mix(in srgb, ${PRIMARY} 10%, transparent)`,
        selectedBackground: PRIMARY,
        selectedBorder: PRIMARY,
        selectedText: 'var(--onPrimary, #FFF)',
      }}
      defaultValue="celsius"
      options={[
        { label: '°C', value: 'celsius' },
        { label: '°F', value: 'fahrenheit' },
      ]}
    />
  )
}
