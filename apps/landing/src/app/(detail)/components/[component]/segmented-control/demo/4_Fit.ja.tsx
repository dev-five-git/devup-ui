import { SegmentedControl } from '@devup-ui/components'
import { Box } from '@devup-ui/react'

export default function Fit() {
  return (
    <Box maxW="100%" overflowX="auto">
      <SegmentedControl
        aria-label="お問い合わせの種類"
        defaultValue="all"
        fit
        options={[
          { label: 'すべて', value: 'all' },
          { label: '営業時間とチケット', value: 'visit' },
          { label: '会員', value: 'members' },
          { label: 'その他', value: 'other' },
        ]}
      />
    </Box>
  )
}
