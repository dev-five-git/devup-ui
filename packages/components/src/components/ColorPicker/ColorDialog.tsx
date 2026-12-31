import { Box, css, Flex, keyframes } from '@devup-ui/react'
import { useId, useRef, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { REDUCED_LEAVE } from '../../utils/leaveBehind'
import { dismissEvents, useLeaving, useModal } from '../../utils/modal'
import { popupScrollbar, useScrollbar } from '../../utils/scrollbar'
import { useKeyboardRoom } from '../../utils/useKeyboardRoom'
import { Button } from '../Button'
import { ColorPanel, type ColorPanelLabels } from './ColorPanel'

const dialogIn = keyframes({
  from: { opacity: 0, transform: 'scale(0.96)' },
  to: { opacity: 1, transform: 'none' },
})
const dialogOut = keyframes({
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: 'scale(0.96)' },
})
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
/** Milliseconds a closed dialog takes to go */
const LEAVE = 160
/** How it goes */
const MOTION = {
  duration: LEAVE,
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: 'scale(0.96)' },
}

export interface ColorDialogLabels extends ColorPanelLabels {
  title: string
  cancel: string
  confirm: string
}

interface ColorDialogProps {
  open: boolean
  value: string
  /** The color it starts from where there is none */
  start: string
  alpha: boolean
  swatch: boolean
  swatchClassName?: string
  labels: ColorDialogLabels
  className?: string
  onConfirm: (value: string) => void
  onCancel: () => void
}

/** The panel in the middle of a screen without a mouse, where a color counts once it is confirmed */
export function ColorDialog({ open, ...props }: ColorDialogProps) {
  const leaving = useLeaving(open, LEAVE, REDUCED_LEAVE)
  return open || leaving ? <Dialog {...props} leaving={leaving} /> : null
}

function Dialog({
  value,
  start,
  alpha,
  swatch,
  swatchClassName,
  labels,
  className,
  leaving,
  onConfirm,
  onCancel,
}: Omit<ColorDialogProps, 'open'> & { leaving: boolean }) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const scrollbarRef = useScrollbar()
  const [draft, setDraft] = useState(value || start)
  useModal(
    dialogRef,
    (dialog) => dialog.querySelector<HTMLElement>('[role="slider"]')?.focus(),
    leaving,
    MOTION,
  )
  useKeyboardRoom(dialogRef)
  const button = css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })

  return (
    <Box
      ref={mergeRefs(dialogRef, scrollbarRef)}
      _backdrop={{
        _motionReduce: {
          animation: leaving
            ? `${fadeOut} 100ms linear forwards`
            : `${fadeIn} 100ms linear`,
        },
        animation: leaving
          ? `${fadeOut} 160ms ease-in forwards`
          : `${fadeIn} 200ms ease-out`,
        bg: '#00000080',
      }}
      _motionReduce={{
        animation: leaving
          ? `${fadeOut} 100ms linear forwards`
          : `${fadeIn} 100ms linear`,
      }}
      animation={
        leaving
          ? `${dialogOut} 160ms ease-in forwards`
          : `${dialogIn} 200ms ease-out`
      }
      aria-labelledby={id}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      borderRadius="16px"
      boxShadow="0 16px 48px light-dark(#1010151F, #00000080)"
      boxSizing="border-box"
      className={clsx(popupScrollbar, className)}
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      h="fit-content"
      // In the middle of what the keyboard of a phone leaves
      inset="calc(1px * var(--keyboardTop, 0)) 0 calc(1px * var(--keyboard, 0))"
      m="auto"
      maxH="calc(100dvh - 32px - 1px * var(--keyboard, 0) - 1px * var(--keyboardTop, 0))"
      maxW="calc(100vw - 32px)"
      onClick={(event) => {
        // The page behind it, which the dialog stands for
        if (event.target === event.currentTarget) onCancel()
      }}
      overflowY="auto"
      // The line around it is a part of the 24px
      pb="23px"
      pl="23px"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      pr="calc(23px - 1px * var(--scrollbar, 0))"
      pt="23px"
      styleOrder={1}
      w="320px"
      {...dismissEvents(onCancel)}
    >
      <Box
        fontSize="16px"
        fontWeight="600"
        id={id}
        letterSpacing="-0.02em"
        lineHeight="24px"
        pb="16px"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
      >
        {labels.title}
      </Box>
      <ColorPanel
        alpha={alpha}
        labels={labels}
        onChange={setDraft}
        start={start}
        swatch={swatch}
        swatchClassName={swatchClassName}
        touch
        value={draft}
      />
      <Flex gap="8px" pt="24px" styleOrder={1}>
        <Button className={button} onClick={onCancel} size="lg">
          {labels.cancel}
        </Button>
        <Button
          className={button}
          onClick={() => onConfirm(draft)}
          size="lg"
          variant="primary"
        >
          {labels.confirm}
        </Button>
      </Flex>
    </Box>
  )
}
