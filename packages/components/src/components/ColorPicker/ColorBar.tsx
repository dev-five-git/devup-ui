import { Input } from '@devup-ui/react'

const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowDown: -1,
}

interface ColorBarProps {
  label: string
  value: number
  max: number
  text: string
  /** Colors from one end to the other */
  track: string
  /** The color of the handle */
  fill: string
  /** Whether it is as tall as a finger needs */
  touch: boolean
  onPick: (value: number) => void
}

/** A native range input over a row of colors */
export function ColorBar({
  label,
  value,
  max,
  text,
  track,
  fill,
  touch,
  onPick,
}: ColorBarProps) {
  return (
    <Input
      appearance="none"
      aria-label={label}
      aria-valuetext={text}
      bg="transparent"
      border="none"
      cursor="pointer"
      display="block"
      h={touch ? '24px' : '16px'}
      m="0"
      max={max}
      min={0}
      minW="0"
      onChange={(event) => onPick(event.target.valueAsNumber)}
      onKeyDown={(event) => {
        const step = STEPS[event.key]
        if (!step || !event.shiftKey) return
        event.preventDefault()
        onPick(Math.min(Math.max(value + step * 10, 0), max))
      }}
      outline="none"
      p="0"
      selectors={{
        '&::-webkit-slider-runnable-track': {
          background: 'var(--barTrack)',
          borderRadius: '4px',
          h: '8px',
        },
        '&::-moz-range-track': {
          background: 'var(--barTrack)',
          borderRadius: '4px',
          h: '8px',
        },
        '&::-webkit-slider-thumb': {
          appearance: 'none',
          background: 'var(--barFill)',
          border: '2px solid #FFF',
          borderRadius: '100px',
          boxShadow: '0 0 4px #00000040',
          boxSize: '16px',
          boxSizing: 'border-box',
          mt: '-4px',
        },
        '&::-moz-range-thumb': {
          background: 'var(--barFill)',
          border: '2px solid #FFF',
          borderRadius: '100px',
          boxShadow: '0 0 4px #00000040',
          boxSize: '16px',
          boxSizing: 'border-box',
        },
        '&:focus-visible::-webkit-slider-thumb': {
          outline:
            '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
          outlineOffset: '2px',
        },
        '&:focus-visible::-moz-range-thumb': {
          outline:
            '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
          outlineOffset: '2px',
        },
      }}
      styleOrder={1}
      styleVars={{ barTrack: track, barFill: fill }}
      // A finger moves the handle here, and does not scroll
      touchAction="none"
      type="range"
      value={value}
      w="100%"
    />
  )
}
