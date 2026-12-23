import { Box, keyframes } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  type Dispatch,
  type ElementType,
  type RefObject,
  type SetStateAction,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { IconChevronDown } from '../../utils/icons'
import { useLeaving } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type HeaderItem, type HeaderPart, holds, keyOf } from './links'

const unfold = keyframes({
  from: { clipPath: 'inset(0 -8px 100%)' },
  to: { clipPath: 'inset(0 -8px -8px)' },
})
const fold = keyframes({
  from: { clipPath: 'inset(0 -8px -8px)' },
  to: { clipPath: 'inset(0 -8px 100%)' },
})
/** Milliseconds the pages under an item take to go, and wait for a mouse that left them */
const LEAVE = 150
/** The least room between them and the edge of the screen */
const MARGIN = 8

interface BarItemProps extends ComponentProps<'a'> {
  as: ElementType
  chosen: boolean
  /** Whether the pages under it show */
  open?: boolean
}

/** What can be pressed in the bar */
function BarItem({ as, chosen, open = false, ...props }: BarItemProps) {
  return (
    <Box
      _after={
        chosen && {
          bg: 'var(--headerPrimary, var(--primary, #634AF8))',
          bottom: '0',
          content: '""',
          h: '4px',
          left: '0',
          pos: 'absolute',
          right: '0',
          transition: 'background-color var(--headerMotion)',
        }
      }
      _focusVisible={{
        outline:
          '2px solid var(--headerPrimary, var(--primaryFocus, light-dark(#9385D3, #927CE4)))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            color:
              'var(--headerPrimary, var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF))))',
            opacity: 'var(--headerHover, 1)',
          },
        },
      }}
      alignItems="center"
      as={as}
      bg="transparent"
      border="none"
      boxSizing="border-box"
      // Not inherited, which would lag behind the color of the header as that changes
      color={
        chosen || open
          ? 'var(--headerPrimary, var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF))))'
          : 'var(--headerColor)'
      }
      cursor="pointer"
      display="flex"
      fontSize="18px"
      fontWeight="700"
      h="80px"
      letterSpacing="-0.01em"
      lineHeight="1.2"
      pos="relative"
      px="var(--headerSide)"
      py="0"
      styleOrder={1}
      textDecoration="none"
      transition="color var(--headerMotion)"
      w="100%"
      whiteSpace="nowrap"
      {...props}
    />
  )
}

/** A page under an item. What is under the mouse alone has a background */
function SubItem({ as, chosen, ...props }: BarItemProps) {
  return (
    <Box
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg: 'var(--headerActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
            color:
              'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))',
          },
        },
      }}
      as={as}
      color={
        chosen
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'inherit'
      }
      display="block"
      fontSize="16px"
      fontWeight="600"
      letterSpacing="-0.01em"
      lineHeight="24px"
      overflowWrap="anywhere"
      p="20px"
      styleOrder={1}
      textAlign="center"
      textDecoration="none"
      {...props}
    />
  )
}

interface BranchProps extends Omit<HeaderPart, 'items'> {
  item: Extract<HeaderItem, { items: unknown[] }>
  open: boolean
  onOpen: () => void
  onClose: () => void
}

/** A name with pages under it, which a mouse over it or a press shows */
function Branch({
  item,
  current,
  link,
  itemClassName,
  subItemClassName,
  open,
  onOpen,
  onClose,
}: BranchProps) {
  const id = useId()
  const itemRef = useRef<HTMLLIElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pointerRef = useRef('')
  const leaving = useLeaving(open, LEAVE)
  useEffect(() => () => clearTimeout(timerRef.current), [])

  const listRef = useRef<HTMLUListElement>(null)
  const [shift, setShift] = useState(0)

  // Under the middle of the item, as far as the screen goes
  useBrowserLayoutEffect(() => {
    const item = itemRef.current?.getBoundingClientRect()
    if (!open || !item || !listRef.current) return
    const half = listRef.current.offsetWidth / 2
    const middle = item.left + item.width / 2
    const last = document.documentElement.clientWidth - MARGIN - half
    setShift(Math.max(Math.min(middle, last), MARGIN + half) - middle)
  }, [open])

  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const pressedAway = (event: PointerEvent) => {
      if (!itemRef.current?.contains(event.target as Node)) closeRef.current()
    }
    document.addEventListener('pointerdown', pressedAway)
    return () => document.removeEventListener('pointerdown', pressedAway)
  }, [open])

  return (
    <Box
      ref={itemRef}
      as="li"
      flexShrink="0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.stopPropagation()
        onClose()
        event.currentTarget.querySelector('button')?.focus()
      }}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse') return
        clearTimeout(timerRef.current)
        onOpen()
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return
        timerRef.current = setTimeout(onClose, LEAVE)
      }}
      pos="relative"
      styleOrder={1}
    >
      <BarItem
        aria-controls={open ? id : undefined}
        aria-current={holds(item, current) ? 'true' : undefined}
        aria-expanded={open}
        as="button"
        chosen={holds(item, current)}
        className={clsx(pageFont, itemClassName)}
        onClick={(event) => {
          // A mouse has them open as it comes, and a press would close them at once
          const byMouse = event.detail > 0 && pointerRef.current === 'mouse'
          if (open && !byMouse) onClose()
          else onOpen()
        }}
        onPointerDown={(event) => {
          pointerRef.current = event.pointerType
        }}
        open={open}
        type="button"
      >
        {item.label}
        <Box
          _motionReduce={{ transition: 'none' }}
          as="span"
          display="flex"
          flexShrink="0"
          ml="10px"
          styleOrder={1}
          transform={open ? 'rotate(180deg)' : 'none'}
          transition={
            open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
          }
        >
          <IconChevronDown />
        </Box>
      </BarItem>
      {(open || leaving) && (
        <Box
          ref={listRef}
          _motionReduce={{ animation: 'none' }}
          animation={
            leaving
              ? `${fold} 150ms ease-in forwards`
              : `${unfold} 200ms ease-out`
          }
          as="ul"
          bg="var(--headerBackground, light-dark(#FFFFFF, #1B1B21))"
          boxShadow="0 2px 4px light-dark(#0000001A, #FFFFFF1A)"
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          id={id}
          left="50%"
          listStyle="none"
          m="0"
          maxH="calc(100dvh - 88px)"
          maxW="320px"
          minW="200px"
          overflowY="auto"
          p="0"
          pointerEvents={leaving ? 'none' : 'auto'}
          pos="absolute"
          styleOrder={1}
          styleVars={{ headerShift: `${shift}px` }}
          top="100%"
          transform="translateX(calc(-50% + var(--headerShift)))"
          w="max-content"
        >
          {item.items.map(({ label, href }) => (
            <li key={href}>
              <SubItem
                {...link(href)}
                chosen={href === current}
                className={subItemClassName}
              >
                {label}
              </SubItem>
            </li>
          ))}
        </Box>
      )}
    </Box>
  )
}

interface HeaderBarProps extends HeaderPart {
  label: string
  /** Around the items, whose widths tell whether they fit */
  listRef: RefObject<HTMLUListElement | null>
  /** Whether they do; if not, they are only there to be measured */
  fits: boolean
  /** The item whose pages show, if there is one */
  openKey: string | undefined
  setOpenKey: Dispatch<SetStateAction<string | undefined>>
}

/** The items in one row, for a screen with room for them */
export function HeaderBar({
  items,
  label,
  listRef,
  fits,
  openKey,
  setOpenKey,
  ...part
}: HeaderBarProps) {
  return (
    <Box
      aria-label={label}
      as="nav"
      display={['none', null, null, null, 'block']}
      pos={fits ? 'static' : 'absolute'}
      styleOrder={1}
      visibility={fits ? 'visible' : 'hidden'}
    >
      <Box
        ref={listRef}
        as="ul"
        display="flex"
        listStyle="none"
        m="0"
        p="0"
        styleOrder={1}
      >
        {items.map((item) => {
          const key = keyOf(item)
          return item.items ? (
            <Branch
              key={key}
              {...part}
              item={item}
              // Another one may be open by the time a mouse has left this one
              onClose={() =>
                setOpenKey((last) => (last === key ? undefined : last))
              }
              onOpen={() => setOpenKey(key)}
              open={openKey === key}
            />
          ) : (
            <Box key={key} as="li" flexShrink="0" styleOrder={1}>
              <BarItem
                {...part.link(item.href)}
                chosen={holds(item, part.current)}
                className={part.itemClassName}
              >
                {item.label}
              </BarItem>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
