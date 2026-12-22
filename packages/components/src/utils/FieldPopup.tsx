import { Box, keyframes } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { type FieldPopupState, POPUP_GAP } from './useFieldPopup'

const unfoldDown = keyframes({
  from: { clipPath: 'inset(0 -8px 100%)' },
  to: { clipPath: 'inset(-8px -8px -8px)' },
})
const foldDown = keyframes({
  from: { clipPath: 'inset(-8px -8px -8px)' },
  to: { clipPath: 'inset(0 -8px 100%)' },
})
const unfoldUp = keyframes({
  from: { clipPath: 'inset(100% -8px 0)' },
  to: { clipPath: 'inset(-8px -8px -8px)' },
})
const foldUp = keyframes({
  from: { clipPath: 'inset(-8px -8px -8px)' },
  to: { clipPath: 'inset(100% -8px 0)' },
})

interface FieldPopupProps {
  popup: FieldPopupState
  id: string
  label: string
  /** Pixels, or as wide as the field */
  width: number | 'field'
  /** Pixels */
  radius: number
  role?: 'dialog' | 'group'
  className?: string
  children: ReactNode
}

/** What a field opens under it, or over it where there is no room under it */
export function FieldPopup({
  popup: { closeToButton, leaving, place, popupRef },
  id,
  label,
  width,
  radius,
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
      bg="var(--containerBackground, light-dark(#FFFFFF, #1E1E1E))"
      border="none"
      borderRadius="var(--popupRadius)"
      bottom={place.up ? 'calc(100% + 4px)' : 'auto'}
      boxShadow="0 0 0 1px var(--popupBorder, var(--border, light-dark(#E4E4E4, #434343))), 0 2px 4px light-dark(#0000001A, #FFFFFF1A)"
      className={className}
      color="inherit"
      data-side={place.up ? 'top' : 'bottom'}
      id={id}
      left="calc(-1 * var(--popupShift))"
      m="0"
      maxH="var(--popupRoom)"
      maxW="calc(100vw - 16px)"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // A dialog around it stays open
        event.preventDefault()
        event.stopPropagation()
        closeToButton()
      }}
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
        popupRadius: `${radius}px`,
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
