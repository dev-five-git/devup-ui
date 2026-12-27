import { Box } from '@devup-ui/react'
import type { KeyboardEvent, PointerEvent } from 'react'

import { hexOf, type Hsva, rgbOf } from './color'

const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}
const share = (value: number) => Math.min(Math.max(value, 0), 1)
const percent = (value: number) => Math.round(value * 100)

interface ColorAreaProps {
  color: Hsva
  label: string
  saturationLabel: string
  brightnessLabel: string
  onPick: (color: Hsva) => void
}

/** The saturations of a hue from left to right, and its brightness from the bottom up */
export function ColorArea({
  color,
  label,
  saturationLabel,
  brightnessLabel,
  onPick,
}: ColorAreaProps) {
  const pickAt = (event: PointerEvent<HTMLElement>) => {
    const area = event.currentTarget.getBoundingClientRect()
    onPick({
      ...color,
      s: share((event.clientX - area.left) / area.width),
      v: 1 - share((event.clientY - area.top) / area.height),
    })
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const by = event.shiftKey ? 10 : 1
    onPick({
      ...color,
      s: share((percent(color.s) + step[0] * by) / 100),
      v: share((percent(color.v) + step[1] * by) / 100),
    })
  }

  return (
    <Box
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent(color.s)}
      aria-valuetext={`${saturationLabel} ${percent(color.s)}%, ${brightnessLabel} ${percent(color.v)}%`}
      borderRadius="8px"
      cursor="crosshair"
      h="160px"
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId)
        pickAt(event)
      }}
      onPointerMove={(event) => {
        if (event.buttons > 0) pickAt(event)
      }}
      outline="none"
      pos="relative"
      role="slider"
      style={{
        background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #FFF, hsl(${color.h} 100% 50%))`,
      }}
      styleOrder={1}
      tabIndex={0}
      // A finger picks here, and does not scroll
      touchAction="none"
      userSelect="none"
      // Safari on iOS knows only the prefixed name
      WebkitUserSelect="none"
    >
      <Box
        aria-hidden
        border="2px solid #FFF"
        borderRadius="50%"
        boxShadow="0 0 4px #00000040"
        boxSize="16px"
        boxSizing="border-box"
        pos="absolute"
        selectors={{
          '[role=slider]:focus-visible > &': {
            outline:
              '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
            outlineOffset: '2px',
          },
        }}
        style={{
          background: `#${hexOf(rgbOf(color))}`,
          left: `${color.s * 100}%`,
          top: `${(1 - color.v) * 100}%`,
        }}
        styleOrder={1}
        transform="translate(-50%, -50%)"
      />
    </Box>
  )
}
