import { Box, css, Flex } from '@devup-ui/react'
import { useState } from 'react'

import { Button } from '../Button'
import {
  type Limits,
  nearest,
  pad,
  partsOf,
  type Time,
  timeNow,
  toTime,
} from './times'
import type { Clock, Segment } from './typed'
import { Wheel } from './Wheel'
import type { Units, Words } from './words'

const range = (length: number, by = 1) =>
  Array.from({ length }, (_, index) => pad(index * by))
const HOURS = range(24)
const HOURS_OF_HALF = [
  '12',
  ...range(12)
    .slice(1)
    .map((hour) => String(Number(hour))),
]
const SIXTY = range(60)

const HALF_DAY = 12 * 60 * 60

const button = () => css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })

interface TimeWheelsProps {
  value: Time | undefined
  clock: Clock
  limits: Limits
  words: Words
  units: Units
  labels: Record<Segment | 'period' | 'cancel' | 'confirm', string>
  onPick: (time: Time) => void
  onCancel: () => void
}

/** A wheel for each part of a time, which counts once it is confirmed */
export function TimeWheels({
  value,
  clock: { hour12, seconds },
  limits,
  words,
  units,
  labels,
  onPick,
  onCancel,
}: TimeWheelsProps) {
  const [draft, setDraft] = useState(() =>
    value === undefined ? timeNow(limits) : nearest(value, limits),
  )
  const { hour, minute, second } = partsOf(draft)
  const turn = (part: Partial<ReturnType<typeof partsOf>>) =>
    setDraft((time) => toTime({ ...partsOf(time), ...part }))
  const [moving] = useState(() => new Set<Segment | 'period'>())
  const wheel = (part: Segment | 'period') => ({
    label: labels[part],
    onMove: () => {
      moving.add(part)
    },
    onStop: () => {
      moving.delete(part)
      // Back to the closest time there is, once all of them are still
      if (!moving.size) setDraft((time) => nearest(time, limits))
    },
  })
  const half = hour < 12 ? 0 : 12

  const period = hour12 && (
    <Wheel
      index={half / 12}
      {...wheel('period')}
      onTurn={(index) =>
        setDraft((time) => (time % HALF_DAY) + index * HALF_DAY)
      }
      values={[words.am, words.pm]}
    />
  )

  return (
    <>
      <Flex
        gap={seconds ? '8px' : '16px'}
        justifyContent="center"
        pos="relative"
        styleOrder={1}
      >
        {/* Behind what is picked */}
        <Box
          aria-hidden
          bg="var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent)))"
          borderRadius="8px"
          h="48px"
          inset="48px 0 auto"
          pos="absolute"
          styleOrder={1}
        />
        {words.periodFirst && period}
        <Wheel
          key={String(hour12)}
          around
          index={hour12 ? hour % 12 : hour}
          {...wheel('hour')}
          onTurn={(index) =>
            setDraft((time) => {
              const parts = partsOf(time)
              // The half of the day stays as it is, from 11 to 12 as well
              const from = hour12 && parts.hour >= 12 ? 12 : 0
              return toTime({ ...parts, hour: from + index })
            })
          }
          unit={units.hourUnit}
          values={hour12 ? HOURS_OF_HALF : HOURS}
        />
        <Wheel
          key={limits.step}
          around
          index={Math.floor(minute / limits.step)}
          {...wheel('minute')}
          onTurn={(index) => turn({ minute: index * limits.step })}
          unit={units.minuteUnit}
          values={SIXTY.filter((_, at) => at % limits.step === 0)}
        />
        {seconds && (
          <Wheel
            around
            index={second}
            {...wheel('second')}
            onTurn={(index) => turn({ second: index })}
            unit={units.secondUnit}
            values={SIXTY}
          />
        )}
        {!words.periodFirst && period}
      </Flex>
      <Flex gap="8px" pt="16px" styleOrder={1}>
        <Button className={button()} onClick={onCancel} size="lg">
          {labels.cancel}
        </Button>
        <Button
          className={button()}
          // It may still be turning
          onClick={() => onPick(nearest(draft, limits))}
          size="lg"
          variant="primary"
        >
          {labels.confirm}
        </Button>
      </Flex>
    </>
  )
}
