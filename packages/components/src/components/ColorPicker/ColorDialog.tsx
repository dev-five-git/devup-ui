import { Box, css, Flex, keyframes } from '@devup-ui/react'
import { useId, useRef, useState } from 'react'

import { dismissEvents, useLeaving, useModal } from '../../utils/modal'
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
  labels: ColorDialogLabels
  className?: string
  onConfirm: (value: string) => void
  onCancel: () => void
}

/** The panel in the middle of a screen without a mouse, where a color counts once it is confirmed */
export function ColorDialog({ open, ...props }: ColorDialogProps) {
  const leaving = useLeaving(open, LEAVE)
  return open || leaving ? <Dialog {...props} leaving={leaving} /> : null
}

function Dialog({
  value,
  start,
  alpha,
  labels,
  className,
  leaving,
  onConfirm,
  onCancel,
}: Omit<ColorDialogProps, 'open'> & { leaving: boolean }) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value || start)
  useModal(dialogRef, (dialog) =>
    dialog.querySelector<HTMLElement>('[role="slider"]')?.focus(),
  )
  const button = css({
    flex: 1,
    h: '40px',
    minW: '0',
    px: '4px',
    styleOrder: 2,
  })

  return (
    <Box
      ref={dialogRef}
      _backdrop={{
        _motionReduce: { animation: 'none' },
        animation: leaving
          ? `${fadeOut} 160ms ease-in forwards`
          : `${fadeIn} 200ms ease-out`,
        bg: '#00000080',
      }}
      _motionReduce={{ animation: 'none' }}
      animation={
        leaving
          ? `${dialogOut} 160ms ease-in forwards`
          : `${dialogIn} 200ms ease-out`
      }
      aria-labelledby={id}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="none"
      borderRadius="10px"
      boxShadow="0 2px 4px light-dark(#0000001A, #FFFFFF1A)"
      boxSizing="border-box"
      className={className}
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      h="fit-content"
      inset="0"
      m="auto"
      maxH="calc(100dvh - 32px)"
      maxW="calc(100vw - 32px)"
      onClick={(event) => {
        // The page behind it, which the dialog stands for
        if (event.target === event.currentTarget) onCancel()
      }}
      overflowY="auto"
      p="0"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      styleOrder={1}
      w="328px"
      {...dismissEvents(onCancel)}
    >
      <Box
        fontSize="15px"
        fontWeight="700"
        id={id}
        letterSpacing="-0.01em"
        lineHeight="24px"
        py="16px"
        styleOrder={1}
        textAlign="center"
      >
        {labels.title}
      </Box>
      <Box maxW="100%" mx="auto" styleOrder={1} w="240px">
        <ColorPanel
          alpha={alpha}
          labels={labels}
          onChange={setDraft}
          start={start}
          touch
          value={draft}
        />
      </Box>
      <Flex gap="10px" p="10px" styleOrder={1}>
        <Button className={button} onClick={onCancel}>
          {labels.cancel}
        </Button>
        <Button
          className={button}
          onClick={() => onConfirm(draft)}
          variant="primary"
        >
          {labels.confirm}
        </Button>
      </Flex>
    </Box>
  )
}
