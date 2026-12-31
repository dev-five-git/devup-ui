import { Box, Flex, keyframes } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { IconChevronDown, IconX } from '../../utils/icons'
import { REDUCED_LEAVE } from '../../utils/leaveBehind'
import { dismissEvents, useLeaving, useModal } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { slimScrollbar, useScrollbar } from '../../utils/scrollbar'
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
/** How it goes */
const MOTION = {
  duration: LEAVE,
  from: { transform: 'none' },
  to: { transform: 'translateX(100%)' },
}
/** Milliseconds pages take to unfold */
const UNFOLD = 200

interface PanelItemProps extends ComponentProps<'a'> {
  as: ElementType
  chosen: boolean
  sub?: boolean
}

/** What can be pressed in the panel */
function PanelItem({ as, chosen, sub = false, ...props }: PanelItemProps) {
  // A name with the page under it stands out by its text alone
  const here = chosen && as !== 'button'
  return (
    <Box
      _active={{
        bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
      }}
      _focusVisible={{
        boxShadow:
          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
        // Over the background of the one after it
        zIndex: 1,
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:active)': !here && {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
          },
        },
      }}
      alignItems="center"
      as={as}
      bg={
        here
          ? 'var(--headerActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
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
      fontSize={sub ? '14px' : '16px'}
      fontWeight={sub && !chosen ? 400 : 600}
      gap="8px"
      justifyContent="space-between"
      letterSpacing="-0.02em"
      lineHeight={sub ? '20px' : '24px'}
      minH="48px"
      overflowWrap="anywhere"
      pl={sub ? '24px' : '12px'}
      pos="relative"
      pr="12px"
      py={sub ? '14px' : '12px'}
      // Korean goes to the next line between words. Japanese has no spaces, and does between letters
      selectors={{ '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' } }}
      styleOrder={1}
      textAlign="left"
      textDecoration="none"
      w="100%"
      wordBreak="keep-all"
      {...props}
    />
  )
}

export interface HeaderPanelProps extends HeaderPart {
  open: boolean
  label: string
  closeLabel: string
  /** At the start of its first row, where it is in the bar */
  logo: ReactNode
  /** Before the button that closes it, if there is one */
  themeButton: ReactNode
  className?: string
  onClose: () => void
}

/** The items under each other, over the whole screen or at the end of it, where there is no room for the bar */
export function HeaderPanel({ open, ...props }: HeaderPanelProps) {
  const leaving = useLeaving(open, LEAVE, REDUCED_LEAVE)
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
  logo,
  themeButton,
  className,
  leaving,
  onClose,
}: Omit<HeaderPanelProps, 'open'> & { leaving: boolean }) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const scrollbarRef = useScrollbar()
  // One at a time, the one with the current page at first
  const [openKey, setOpenKey] = useState(() => {
    const start = items.find((item) => item.items && holds(item, current))
    return start && keyOf(start)
  })
  useModal(dialogRef, () => closeRef.current?.focus(), leaving, MOTION)

  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timerRef.current), [])

  return (
    <Box
      ref={dialogRef}
      _backdrop={{
        _motionReduce: {
          animation: leaving
            ? `${fadeOut} 100ms linear forwards`
            : `${fadeIn} 100ms linear`,
        },
        animation: leaving
          ? `${fadeOut} 200ms ease-in forwards`
          : `${fadeIn} 240ms ease-out`,
        bg: '#00000080',
      }}
      _motionReduce={{
        animation: leaving
          ? `${fadeOut} 100ms linear forwards`
          : `${fadeIn} 100ms linear`,
      }}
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
      p="0"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      styleOrder={1}
      w={['100%', null, '360px']}
      {...dismissEvents(onClose)}
    >
      <Flex
        alignItems="center"
        borderBottom="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
        boxSizing="border-box"
        flexShrink="0"
        gap="16px"
        h="56px"
        justifyContent="space-between"
        pl="16px"
        pr="8px"
        styleOrder={1}
      >
        <Flex alignItems="center" minW="0" styleOrder={1}>
          {logo}
        </Flex>
        <Flex flexShrink="0" styleOrder={1}>
          {themeButton}
          <Box
            ref={closeRef}
            _focusVisible={{
              boxShadow:
                'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // Shadows are not drawn in forced colors, where this one is
              outline: '2px solid transparent',
            }}
            _media={{
              '(hover: hover)': {
                _hover: {
                  bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                },
              },
            }}
            alignItems="center"
            aria-label={closeLabel}
            as="button"
            bg="transparent"
            border="none"
            borderRadius="8px"
            boxSize="40px"
            color="var(--text, light-dark(#43434C, #E6E6E9))"
            cursor="pointer"
            display="flex"
            justifyContent="center"
            onClick={onClose}
            p="0"
            styleOrder={1}
            type="button"
          >
            <IconX size={20} />
          </Box>
        </Flex>
      </Flex>
      <Box
        ref={scrollbarRef}
        aria-label={label}
        as="nav"
        className={slimScrollbar}
        flex="1"
        minH="0"
        overflowY="auto"
        overscrollBehavior="contain"
        pl="8px"
        pr="max(0px, calc(8px - 1px * var(--scrollbar, 0)))"
        py="8px"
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
                    color="var(--inputIcon, light-dark(#75757F, #93939B))"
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
                    // Cut above and below alone, for the ring around a focused link
                    overflowX="visible"
                    overflowY="clip"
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
