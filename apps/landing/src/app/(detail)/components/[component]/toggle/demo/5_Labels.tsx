import { Toggle } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Labels**
 * Use `labels` to write what it is off and on at its sides. A press on the other one switches to it. A screen reader hears the switch, not its labels, so give it an `aria-label`.
 */
export default function Labels() {
  return (
    <VStack gap="16px">
      <Toggle aria-label="Sound" labels={{ off: 'OFF', on: 'ON' }} />
      <Toggle
        aria-label="Vibration"
        defaultValue
        labels={{ off: 'OFF', on: 'ON' }}
      />
      <Toggle
        aria-label="Night mode"
        defaultValue
        disabled
        labels={{ off: 'OFF', on: 'ON' }}
      />
    </VStack>
  )
}
