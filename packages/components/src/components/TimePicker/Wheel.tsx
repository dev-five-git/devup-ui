import { Box, css } from '@devup-ui/react'
import { memo, useEffect, useRef, useState } from 'react'

import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'

/** Pixels a value is tall */
export const ROW = 48
/** Values there are at least in a wheel that goes around, far more than one turn of a finger passes */
const ROWS = 400
/** Milliseconds without a move after which it has stopped */
export const STILL = 120

const STEPS: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 }

interface WheelProps {
  label: string
  /** What there is to pick, as it is written */
  values: string[]
  /** Which of them is picked */
  index: number
  /** Whether the first one follows the last one */
  around?: boolean
  /** Written after what is picked */
  unit?: string
  onTurn: (index: number) => void
  /** Called as a finger is on it, or it moves */
  onMove: () => void
  /** Called once it has stopped after that */
  onStop: () => void
}

/** Values that a finger turns, with the one that is picked in the middle */
export function Wheel({
  label,
  values,
  index,
  around = false,
  unit = '',
  onTurn,
  onMove,
  onStop,
}: WheelProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const count = values.length
  // As many before the middle as after it
  const copies = around && count > 1 ? Math.ceil(ROWS / count) | 1 : 1
  const home = ((copies - 1) / 2) * count
  const [row, setRow] = useState(home + index)
  const toldRef = useRef(index)
  /** Whether it is on its way to a value it was given, not to one of a finger */
  const guidedRef = useRef(false)
  const touchedRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const tell = (at: number) => {
    const next = at % count
    if (next === toldRef.current) return
    toldRef.current = next
    onTurn(next)
  }
  const show = (at: number, smooth: boolean) =>
    listRef.current?.scrollTo({
      behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'instant',
      top: at * ROW,
    })
  const stop = () => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      // A finger that rests on it is not done
      if (touchedRef.current || !listRef.current) return
      const at = Math.round(listRef.current.scrollTop / ROW)
      guidedRef.current = false
      tell(at)
      // Back to the middle, where the same values are on both sides
      const same = home + (at % count)
      if (same !== at) {
        setRow(same)
        show(same, false)
      }
      onStop()
    }, STILL)
  }
  useEffect(() => () => clearTimeout(timerRef.current), [])

  useBrowserLayoutEffect(() => {
    listRef.current?.scrollTo({ behavior: 'instant', top: row * ROW })
    // Where it opens is where it was, whatever is picked since
  }, [])
  useBrowserLayoutEffect(() => {
    if (index === toldRef.current) return
    toldRef.current = index
    guidedRef.current = true
    const ahead = index - (row % count)
    // The short way around
    const turns = around ? Math.round(ahead / count) * count : 0
    show(row + ahead - turns, true)
  }, [index])

  return (
    <Box
      ref={listRef}
      _focusVisible={{
        outline:
          '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
        outlineOffset: '-2px',
      }}
      aria-label={label}
      aria-valuemax={count - 1}
      aria-valuemin={0}
      aria-valuenow={index}
      aria-valuetext={`${values[index]}${unit}`}
      borderRadius="8px"
      boxSizing="border-box"
      cursor="pointer"
      flex="0 1 88px"
      h="144px"
      minW="0"
      onClick={(event) => {
        const { height, top } = event.currentTarget.getBoundingClientRect()
        const away = Math.round((event.clientY - top - height / 2) / ROW)
        const last = copies * count - 1
        show(Math.min(Math.max(row + away, 0), last), true)
      }}
      onKeyDown={(event) => {
        const step = STEPS[event.key]
        if (!step) return
        event.preventDefault()
        const last = copies * count - 1
        show(Math.min(Math.max(row + step, 0), last), false)
      }}
      onScroll={(event) => {
        const { scrollTop } = event.currentTarget
        const at = Math.min(
          Math.max(Math.round(scrollTop / ROW), 0),
          copies * count - 1,
        )
        setRow(at)
        onMove()
        if (!guidedRef.current) tell(at)
        stop()
      }}
      onTouchCancel={() => {
        touchedRef.current = false
        stop()
      }}
      onTouchEnd={() => {
        touchedRef.current = false
        stop()
      }}
      onTouchStart={(event) => {
        touchedRef.current = true
        onMove()
        if (!guidedRef.current) return
        // It would go on to its value under the finger, which would turn nothing
        guidedRef.current = false
        // Where it is, which may be news to its state
        show(Math.round(event.currentTarget.scrollTop / ROW), false)
      }}
      overflowY="auto"
      overscrollBehavior="contain"
      // So that the first and the last one get to the middle
      pos="relative"
      py="48px"
      role="spinbutton"
      scrollbarWidth="none"
      scrollSnapType="y mandatory"
      selectors={{ '&::-webkit-scrollbar': { display: 'none' } }}
      styleOrder={1}
      tabIndex={0}
      userSelect="none"
      // Safari on iOS knows only the prefixed name
      WebkitUserSelect="none"
    >
      <Box aria-hidden styleOrder={1}>
        {Array.from({ length: copies * count }, (_, at) => (
          <Value key={at} chosen={at === row}>
            {at === row ? `${values[at % count]}${unit}` : values[at % count]!}
          </Value>
        ))}
      </Box>
    </Box>
  )
}

const value = css({
  color: 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
  fontSize: '16px',
  h: '48px',
  selectors: { '&:lang(ja)': { letterSpacing: '0' } },
  letterSpacing: '-0.02em',
  lineHeight: '48px',
  overflow: 'hidden',
  scrollSnapAlign: 'center',
  styleOrder: 1,
  textAlign: 'center',
  whiteSpace: 'nowrap',
})
const chosenValue = css({
  color: 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))',
  fontSize: '16px',
  fontWeight: 600,
  h: '48px',
  selectors: { '&:lang(ja)': { letterSpacing: '0' } },
  letterSpacing: '-0.02em',
  lineHeight: '48px',
  overflow: 'hidden',
  scrollSnapAlign: 'center',
  styleOrder: 1,
  textAlign: 'center',
  whiteSpace: 'nowrap',
})

/** One of hundreds, of which two change as it turns */
const Value = memo(function Value({
  chosen,
  children,
}: {
  chosen: boolean
  children: string
}) {
  return <div className={chosen ? chosenValue : value}>{children}</div>
})
