import { Box, css, keyframes } from '@devup-ui/react'
import { useState } from 'react'

import { CheckIcon } from './CheckIcon'

/** Once most of it is drawn, larger than it is for a moment */
const popIn = keyframes({
  '0%': { transform: 'none' },
  '30%': { transform: 'none' },
  '65%': { transform: 'scale(1.16)' },
  '85%': { transform: 'scale(0.98)' },
  '100%': { transform: 'none' },
})
const popOut = keyframes({
  '0%': { transform: 'none' },
  '45%': { transform: 'scale(0.86)' },
  '80%': { transform: 'scale(1.03)' },
  '100%': { transform: 'none' },
})
/** From its left. It starts before the line does, whose round end would be a dot there */
const draw = keyframes({
  from: { strokeDasharray: '1 2', strokeDashoffset: '1.01' },
  to: { strokeDasharray: '1 2', strokeDashoffset: '0' },
})
const stay = keyframes({
  from: { visibility: 'visible' },
  to: { visibility: 'visible' },
})

const drawn = css({
  _motionSafe: {
    animationDuration: '0.18s',
    animationName: draw,
    animationTimingFunction: 'cubic-bezier(0.3, 0, 0.4, 1)',
  },
  display: 'block',
  pos: 'relative',
  styleOrder: 1,
})
/** Seen until the one over it is drawn, which it would show at the edges of */
const under = css({
  _motionSafe: { animationDuration: '0.18s', animationName: stay },
  left: '0',
  pos: 'absolute',
  styleOrder: 1,
  top: '0',
  visibility: 'hidden',
})

/** A check without a box, which is there in gray while it is not checked */
export function CheckAlone({
  filled,
  mixed,
  disabled,
}: {
  filled: boolean
  mixed: boolean
  disabled?: boolean
}) {
  // What moves as it changes, and not when it is drawn first. The count starts it again where it moves already
  const [last, setLast] = useState<{
    filled: boolean
    mixed: boolean
    count: number
    motion?: 'draw' | 'swap' | 'empty'
  }>({ filled, mixed, count: 0 })
  if (last.filled !== filled || last.mixed !== mixed) {
    setLast({
      filled,
      mixed,
      count: last.count + 1,
      motion: last.filled === filled ? 'swap' : filled ? 'draw' : 'empty',
    })
  }
  const { count, motion } = last

  return (
    <Box
      key={count}
      _motionSafe={{
        animationDuration: filled ? '0.3s' : '0.2s',
        animationName: motion && (filled ? popIn : popOut),
        animationTimingFunction: 'ease-in-out',
      }}
      as="span"
      boxSize="20px"
      display="flex"
      // It would move again where it is hidden and shown
      onAnimationEnd={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget)
          setLast({ filled, mixed, count })
      }}
      pos="relative"
      styleOrder={1}
    >
      {motion === 'draw' && (
        <Box
          _media={{
            '(hover: hover)': {
              selectors: {
                'input:hover:not(:disabled) + * &': {
                  color: 'var(--inputIcon, light-dark(#75757F, #93939B))',
                },
              },
            },
          }}
          as="span"
          color={
            disabled
              ? 'var(--border, light-dark(#D4D4D9, #595963))'
              : 'var(--checkBorder, var(--borderBold, light-dark(#93939B, #75757F)))'
          }
          styleOrder={1}
        >
          <CheckIcon alone className={under} mixed={mixed} />
        </Box>
      )}
      <CheckIcon
        alone
        className={motion === 'draw' ? drawn : undefined}
        mixed={mixed}
      />
    </Box>
  )
}
