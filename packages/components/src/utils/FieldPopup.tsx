import { Box, keyframes } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { type FieldPopupState, POPUP_GAP } from './useFieldPopup'

// With room for the shadow of the popup
const unfoldDown = keyframes({
  from: { clipPath: 'inset(0 -32px 100%)' },
  to: { clipPath: 'inset(-32px)' },
})
const foldDown = keyframes({
  from: { clipPath: 'inset(-32px)' },
  to: { clipPath: 'inset(0 -32px 100%)' },
})
const unfoldUp = keyframes({
  from: { clipPath: 'inset(100% -32px 0)' },
  to: { clipPath: 'inset(-32px)' },
})
const foldUp = keyframes({
  from: { clipPath: 'inset(-32px)' },
  to: { clipPath: 'inset(100% -32px 0)' },
})

interface FieldPopupProps {
  popup: FieldPopupState
  id: string
  label: string
  /** Pixels with the line around it, or as wide as the field */
  width: number | 'field'
  role?: 'dialog' | 'group'
  className?: string
  children: ReactNode
}

/** What a field opens under it, or over it where there is no room under it */
export function FieldPopup({
  popup: { leaving, place, popupRef },
  id,
  label,
  width,
  role = 'dialog',
  className,
  children,
}: FieldPopupProps) {
  return (
    <Box
      ref={popupRef}
      _motionReduce={{ animation: 'none' }}
      animation={
        place.up
          ? leaving
            ? `${foldUp} 150ms ease-in forwards`
            : `${unfoldUp} 200ms ease-out`
          : leaving
            ? `${foldDown} 150ms ease-in forwards`
            : `${unfoldDown} 200ms ease-out`
      }
      aria-label={label}
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="1px solid var(--popupBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
      borderRadius="12px"
      bottom={place.up ? 'calc(100% + 4px)' : 'auto'}
      boxShadow="0 8px 24px light-dark(#1010151F, #00000080)"
      boxSizing="border-box"
      className={className}
      color="inherit"
      data-side={place.up ? 'top' : 'bottom'}
      id={id}
      left="calc(-1 * var(--popupShift))"
      m="0"
      maxH="var(--popupRoom)"
      maxW="calc(100vw - 16px)"
      overflowY="auto"
      p="0"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="absolute"
      right="auto"
      role={role}
      style={
        place.field && {
          position: 'fixed',
          left: place.field.left - place.shift,
          ...(width === 'field' && { width: place.field.width }),
          ...(place.up
            ? {
                top: 'auto',
                bottom:
                  document.documentElement.clientHeight -
                  place.field.top +
                  POPUP_GAP,
              }
            : { top: place.field.bottom + POPUP_GAP, bottom: 'auto' }),
        }
      }
      styleOrder={1}
      styleVars={{
        popupRoom: Number.isFinite(place.room) ? `${place.room}px` : 'none',
        popupShift: `${place.shift}px`,
        popupWidth: width === 'field' ? '100%' : `${width}px`,
      }}
      top={place.up ? 'auto' : 'calc(100% + 4px)'}
      w="var(--popupWidth)"
      zIndex={1}
    >
      {children}
    </Box>
  )
}
