import { SegmentedControl } from '@devup-ui/components'

const PRIMARY = 'var(--primary, #634AF8)'

export default function Colors() {
  return (
    <SegmentedControl
      aria-label="온도 단위"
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
