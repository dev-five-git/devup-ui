import { Box, Flex, keyframes } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  type ElementType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { IconChevronDown, IconX } from '../../utils/icons'
import { dismissEvents, useLeaving, useModal } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { type HeaderPart, holds, keyOf } from './links'

const slideIn = keyframes({
  from: { transform: 'translateX(100%)' },
  to: { transform: 'none' },
})
const slideOut = keyframes({
  from: { transform: 'none' },
  to: { transform: 'translateX(100%)' },
})
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
/** Milliseconds a closed panel takes to go */
const LEAVE = 200
/** Milliseconds pages take to unfold */
const UNFOLD = 200

interface PanelItemProps extends ComponentProps<'a'> {
  as: ElementType
  chosen: boolean
  sub?: boolean
}

/** What can be pressed in the panel */
function PanelItem({ as, chosen, sub = false, ...props }: PanelItemProps) {
  return (
    <Box
      _active={{
        bg: 'var(--headerActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg:
              chosen && as !== 'button'
                ? 'var(--headerActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
                : 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
          },
          _active: {
            bg: 'var(--headerActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
          },
        },
      }}
      alignItems="center"
      as={as}
      bg={
        chosen && as !== 'button'
          ? 'var(--headerActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
          : 'transparent'
      }
      border="none"
      borderRadius="8px"
      boxSizing="border-box"
      color={
        chosen
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      display="flex"
      fontSize={sub ? '15px' : '16px'}
      fontWeight={sub ? 600 : 700}
      gap="10px"
      justifyContent="space-between"
      letterSpacing={sub ? '-0.01em' : '0'}
      lineHeight={sub ? '24px' : '20px'}
      overflowWrap="anywhere"
      px={sub ? '32px' : '20px'}
      py="20px"
      styleOrder={1}
      textAlign="left"
      textDecoration="none"
      w="100%"
      {...props}
    />
  )
}

export interface HeaderPanelProps extends HeaderPart {
  open: boolean
  label: string
  closeLabel: string
  /** At the start of its first row */
  start: ReactNode
  className?: string
  onClose: () => void
}

/** The items under each other, over the whole screen or at the end of it, where there is no room for the bar */
export function HeaderPanel({ open, ...props }: HeaderPanelProps) {
  const leaving = useLeaving(open, LEAVE)
  return open || leaving ? <Panel {...props} leaving={leaving} /> : null
}

function Panel({
  items,
  current,
  link,
  itemClassName,
  subItemClassName,
  label,
  closeLabel,
  start,
  className,
  leaving,
  onClose,
}: Omit<HeaderPanelProps, 'open'> & { leaving: boolean }) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  // One at a time, the one with the current page at first
  const [openKey, setOpenKey] = useState(() => {
    const start = items.find((item) => item.items && holds(item, current))
    return start && keyOf(start)
  })
  useModal(dialogRef, () => closeRef.current?.focus())

  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timerRef.current), [])

  return (
    <Box
      ref={dialogRef}
      _backdrop={{
        _motionReduce: { animation: 'none' },
        animation: leaving
          ? `${fadeOut} 200ms ease-in forwards`
          : `${fadeIn} 240ms ease-out`,
        bg: '#00000080',
      }}
      _motionReduce={{ animation: 'none' }}
      animation={
        leaving
          ? `${slideOut} 200ms ease-in forwards`
          : `${slideIn} 240ms ease-out`
      }
      aria-label={label}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #1B1B21))"
      border="none"
      boxSizing="border-box"
      className={className}
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      display="flex"
      flexDirection="column"
      gap="20px"
      h="100dvh"
      inset="0 0 0 auto"
      m="0"
      maxH="none"
      maxW="none"
      onClick={(event) => {
        // The page beside it, which the dialog stands for
        if (event.target === event.currentTarget) onClose()
      }}
      overflow="hidden"
      p="14px 10px"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      styleOrder={1}
      w={['100%', null, '360px']}
      {...dismissEvents(onClose)}
    >
      <Flex
        alignItems="center"
        flexShrink="0"
        justifyContent="space-between"
        styleOrder={1}
      >
        <Flex styleOrder={1}>{start}</Flex>
        <Box
          ref={closeRef}
          _focusVisible={{
            outline:
              '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          }}
          aria-label={closeLabel}
          as="button"
          bg="transparent"
          border="none"
          borderRadius="4px"
          boxSize="32px"
          color="inherit"
          cursor="pointer"
          onClick={onClose}
          p="0"
          styleOrder={1}
          type="button"
        >
          <IconX size={20} />
        </Box>
      </Flex>
      <Box
        aria-label={label}
        as="nav"
        flex="1"
        minH="0"
        overflowY="auto"
        overscrollBehavior="contain"
        styleOrder={1}
      >
        <Box as="ul" listStyle="none" m="0" p="0" styleOrder={1}>
          {items.map((item) => {
            const key = keyOf(item)
            const chosen = holds(item, current)
            if (!item.items) {
              return (
                <li key={key}>
                  <PanelItem
                    {...link(item.href)}
                    chosen={chosen}
                    className={itemClassName}
                  >
                    {item.label}
                  </PanelItem>
                </li>
              )
            }
            const open = key === openKey
            const listId = `${id}${key.replace(/\s/g, '-')}`
            return (
              <li key={key}>
                <PanelItem
                  aria-controls={listId}
                  aria-current={chosen ? 'true' : undefined}
                  aria-expanded={open}
                  as="button"
                  chosen={chosen}
                  className={clsx(pageFont, itemClassName)}
                  onClick={({ currentTarget }) => {
                    setOpenKey(open ? undefined : key)
                    // One that folds over it may take it off the screen
                    clearTimeout(timerRef.current)
                    timerRef.current = setTimeout(
                      () =>
                        currentTarget.scrollIntoView?.({
                          behavior: 'smooth',
                          block: 'nearest',
                        }),
                      prefersReducedMotion() ? 0 : UNFOLD,
                    )
                  }}
                  type="button"
                >
                  {item.label}
                  <Box
                    _motionReduce={{ transition: 'none' }}
                    as="span"
                    display="flex"
                    flexShrink="0"
                    styleOrder={1}
                    transform={open ? 'rotate(180deg)' : 'none'}
                    transition={
                      open
                        ? 'transform 200ms ease-out'
                        : 'transform 150ms ease-in'
                    }
                  >
                    <IconChevronDown size={20} />
                  </Box>
                </PanelItem>
                <Box
                  _motionReduce={{ transition: 'none' }}
                  display="grid"
                  gridTemplateColumns="minmax(0, 1fr)"
                  gridTemplateRows={open ? '1fr' : '0fr'}
                  styleOrder={1}
                  transition={
                    open
                      ? 'grid-template-rows 200ms ease-out, visibility 200ms'
                      : 'grid-template-rows 150ms ease-in, visibility 150ms'
                  }
                  // Keeps what is folded from keys and screen readers
                  visibility={open ? 'visible' : 'hidden'}
                >
                  <Box
                    as="ul"
                    id={listId}
                    listStyle="none"
                    m="0"
                    minH="0"
                    overflow="hidden"
                    p="0"
                    styleOrder={1}
                  >
                    {item.items.map(({ label: name, href }) => (
                      <li key={href}>
                        <PanelItem
                          {...link(href)}
                          chosen={href === current}
                          className={subItemClassName}
                          sub
                        >
                          {name}
                        </PanelItem>
                      </li>
                    ))}
                  </Box>
                </Box>
              </li>
            )
          })}
        </Box>
      </Box>
    </Box>
  )
}
