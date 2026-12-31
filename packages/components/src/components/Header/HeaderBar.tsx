import { Box, keyframes } from '@devup-ui/react'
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

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { IconChevronDown } from '../../utils/icons'
import { useLeaving } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { popupScrollbar, useScrollbar } from '../../utils/scrollbar'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type HeaderItem, type HeaderPart, holds, keyOf } from './links'

// With room for the shadow around them
const unfold = keyframes({
  from: { clipPath: 'inset(-4px -32px 100%)' },
  to: { clipPath: 'inset(-24px -32px -40px)' },
})
const fold = keyframes({
  from: { clipPath: 'inset(-24px -32px -40px)' },
  to: { clipPath: 'inset(-4px -32px 100%)' },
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
      _focusVisible={{
        boxShadow:
          'inset 0 0 0 1px var(--headerPrimary, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))), 0 0 0 3px var(--headerRing, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg: 'var(--headerHoverBg)',
            opacity: 'var(--headerHover, 1)',
          },
        },
      }}
      alignItems="center"
      as={as}
      bg={open ? 'var(--headerHoverBg)' : 'transparent'}
      border="none"
      borderRadius="8px"
      boxSizing="border-box"
      // Not inherited, which would lag behind the color of the header as that changes
      color={
        chosen
          ? 'var(--headerPrimary, var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF))))'
          : 'var(--headerColor)'
      }
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight={chosen ? 600 : 400}
      gap="4px"
      h="40px"
      letterSpacing="-0.02em"
      lineHeight="20px"
      pos="relative"
      px="12px"
      py="0"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      textDecoration="none"
      transition="color var(--headerMotion)"
      whiteSpace="nowrap"
      {...props}
    />
  )
}

/** A page under an item */
function SubItem({ as, chosen, ...props }: BarItemProps) {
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
            '&:hover:not(:active)': !chosen && {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
          },
        },
      }}
      as={as}
      bg={
        chosen
          ? 'var(--headerActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
          : 'transparent'
      }
      borderRadius="8px"
      color={
        chosen
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'inherit'
      }
      display="block"
      fontSize="14px"
      fontWeight={chosen ? 600 : 400}
      letterSpacing="-0.02em"
      lineHeight="20px"
      overflowWrap="anywhere"
      pos="relative"
      px="8px"
      py="10px"
      // Korean goes to the next line between words. Japanese has no spaces, and does between letters
      selectors={{ '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' } }}
      styleOrder={1}
      textDecoration="none"
      wordBreak="keep-all"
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
  const scrollbarRef = useScrollbar()
  const [shift, setShift] = useState(0)

  // Their names start under the name of the item, as far as the screen goes
  useBrowserLayoutEffect(() => {
    const item = itemRef.current?.getBoundingClientRect()
    if (!open || !item || !listRef.current) return
    const last =
      document.documentElement.clientWidth -
      MARGIN -
      listRef.current.offsetWidth
    setShift(Math.min(last - item.left, 0))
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
      alignItems="center"
      as="li"
      // As tall as the bar, for a mouse on its way down
      display="flex"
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
          color={
            holds(item, current)
              ? 'var(--headerPrimary, light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF))))'
              : 'var(--headerPrimary, var(--inputIcon, light-dark(#75757F, #93939B)))'
          }
          display="flex"
          flexShrink="0"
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
          ref={mergeRefs(listRef, scrollbarRef)}
          _motionReduce={{ animation: 'none' }}
          animation={
            leaving
              ? `${fold} 150ms ease-in forwards`
              : `${unfold} 200ms ease-out`
          }
          as="ul"
          bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
          border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
          borderRadius="12px"
          boxShadow="0 8px 24px light-dark(#1010151F, #00000080)"
          boxSizing="border-box"
          className={popupScrollbar}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          id={id}
          left="0"
          listStyle="none"
          m="0"
          maxH="calc(100dvh - 76px)"
          maxW="320px"
          minW="216px"
          overflowY="auto"
          pl="3px"
          pointerEvents={leaving ? 'none' : 'auto'}
          pos="absolute"
          // Less by a scrollbar, which is a part of the 4px around the items
          pr="max(0px, calc(3px - 1px * var(--scrollbar, 0)))"
          py="3px"
          styleOrder={1}
          styleVars={{ headerShift: `${shift}px` }}
          top="calc(100% + 4px)"
          transform="translateX(var(--headerShift))"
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
      h={fits ? '100%' : '0'}
      // Without room it is only there to be measured, and makes nothing scroll
      inset={fits ? 'auto' : '0 0 auto'}
      overflow={fits ? 'visible' : 'hidden'}
      pos={fits ? 'static' : 'absolute'}
      styleOrder={1}
      visibility={fits ? 'visible' : 'hidden'}
    >
      <Box
        ref={listRef}
        as="ul"
        display="flex"
        gap="4px"
        h="100%"
        listStyle="none"
        m="0"
        p="0"
        styleOrder={1}
        w="max-content"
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
            <Box
              key={key}
              alignItems="center"
              as="li"
              display="flex"
              flexShrink="0"
              styleOrder={1}
            >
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
