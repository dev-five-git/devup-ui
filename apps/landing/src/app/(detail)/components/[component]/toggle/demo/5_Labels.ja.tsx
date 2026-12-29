import { Toggle } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Labels() {
  return (
    <VStack gap="16px">
      <Toggle aria-label="サウンド" labels={{ off: 'オフ', on: 'オン' }} />
      <Toggle
        aria-label="バイブレーション"
        defaultValue
        labels={{ off: 'オフ', on: 'オン' }}
      />
      <Toggle
        aria-label="夜間モード"
        defaultValue
        disabled
        labels={{ off: 'オフ', on: 'オン' }}
      />
    </VStack>
  )
}
