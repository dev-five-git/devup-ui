import { Flex } from '@devup-ui/react'
import { useRef } from 'react'

import { ColorNumber } from './ColorNumber'
import { MOST, type NumberFormat, type Numbers } from './formats'

const PARTS = {
  RGB: ['red', 'green', 'blue'],
  HSL: ['hue', 'saturation', 'lightness'],
} as const

export type ColorNumbersLabels = Record<
  (typeof PARTS)[NumberFormat][number] | 'code',
  string
>

interface ColorNumbersProps {
  format: NumberFormat
  value: Numbers
  labels: ColorNumbersLabels
  onNumbers: (value: Numbers) => void
  /** Takes the code of a whole color that is pasted into one of them */
  onCode: (text: string) => void
}

/** The three numbers of a color */
export function ColorNumbers({
  format,
  value,
  labels,
  onNumbers,
  onCode,
}: ColorNumbersProps) {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])

  return (
    <Flex
      aria-label={labels.code}
      flex="1"
      gap="4px"
      minW="0"
      role="group"
      styleOrder={1}
    >
      {PARTS[format].map((part, at) => (
        <ColorNumber
          key={part}
          ref={(input) => {
            inputsRef.current[at] = input
          }}
          label={labels[part]}
          most={MOST[format][at]!}
          onCode={onCode}
          onNext={() => inputsRef.current[at + 1]?.focus()}
          onNumber={(number) =>
            onNumbers(
              value.map((own, index) =>
                index === at ? number : own,
              ) as Numbers,
            )
          }
          // All but the hue, which is an angle
          percent={format === 'HSL' && at > 0}
          value={value[at]!}
        />
      ))}
    </Flex>
  )
}
