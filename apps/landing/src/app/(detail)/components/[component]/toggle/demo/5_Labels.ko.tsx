import { Toggle } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Labels() {
  return (
    <VStack gap="16px">
      <Toggle aria-label="소리" labels={{ off: '꺼짐', on: '켜짐' }} />
      <Toggle
        aria-label="진동"
        defaultValue
        labels={{ off: '꺼짐', on: '켜짐' }}
      />
      <Toggle
        aria-label="야간 모드"
        defaultValue
        disabled
        labels={{ off: '꺼짐', on: '켜짐' }}
      />
    </VStack>
  )
}
