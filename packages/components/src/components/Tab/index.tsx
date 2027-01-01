'use client'

import { Box, Button, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  createContext,
  forwardRef,
  type KeyboardEvent,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { holdBoldWidth } from '../../utils/holdBoldWidth'
import { pageFont } from '../../utils/pageFont'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'

interface TabContextValue {
  value: string | undefined
  select: (value: string) => void
  selectFirst: (value: string) => void
  baseId: string
  activation: 'automatic' | 'manual'
}

const TabContext = createContext<TabContextValue | null>(null)

function useTab(): TabContextValue {
  const context = useContext(TabContext)
  if (!context) {
    throw new Error('TabList, TabTrigger and TabPanel must be used inside Tab')
  }
  return context
}

/** Ids may not hold whitespace, which values can */
function idOf(baseId: string, part: 'tab' | 'panel', value: string) {
  return `${baseId}-${part}-${value.replace(/\s/g, '_')}`
}

export interface TabProps extends Omit<ComponentProps<'div'>, 'onChange'> {
  /** The value of the selected tab, for controlled tabs */
  value?: string
  /** The value of the tab selected at first; the first enabled tab when left out */
  defaultValue?: string
  /** Called with the value of the tab the user selects */
  onValueChange?: (value: string) => void
  /** `automatic` selects a tab as arrow keys focus it; `manual` waits for Enter or Space */
  activation?: 'automatic' | 'manual'
}

/** Tabs that show one panel at a time, following the WAI-ARIA tabs pattern */
export const Tab = forwardRef<HTMLDivElement, TabProps>(function Tab(
  {
    value: valueProp,
    defaultValue,
    onValueChange,
    activation = 'automatic',
    children,
    id,
    ...props
  },
  ref,
) {
  const generatedId = useId()
  // The id of the root, when given, names its tabs and panels
  const baseId = id ?? generatedId
  const [innerValue, setInnerValue] = useState(defaultValue)
  const value = valueProp ?? innerValue

  const select = (next: string) => {
    if (next === value) return
    setInnerValue(next)
    onValueChange?.(next)
  }
  // Without a default, the first enabled tab to mount is selected, quietly.
  // The same function on every render, as each tab calls it in an effect
  const selectFirst = useCallback((first: string) => {
    setInnerValue((current) => current ?? first)
  }, [])

  return (
    <TabContext.Provider
      value={{ value, select, selectFirst, baseId, activation }}
    >
      <div ref={ref} id={id} {...props}>
        {children}
      </div>
    </TabContext.Provider>
  )
})

export interface TabListProps extends Omit<ComponentProps<'div'>, 'role'> {
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    text?: string
    /** `text` of a tab that is under the mouse, or pressed. That of the theme without it */
    textHover?: string
    disabledText?: string
    focus?: string
  }
}

const FOCUSABLE_TAB = '[role="tab"]:not(:disabled)'
/** Pixels kept beside a tab scrolled into view, as far as there is room: 8px between tabs, 32px of the next one and the fade */
const PEEK = 88

/** Scrolls the row to a tab, and only the row: `scrollIntoView` would move the page too */
function reveal(list: Element, tab: Element, behavior?: ScrollBehavior) {
  const row = list.getBoundingClientRect()
  const { left, right } = tab.getBoundingClientRect()
  const peek = Math.max(
    Math.min(PEEK, (row.right - row.left - (right - left)) / 2),
    0,
  )
  const before = left - peek - row.left
  const after = right + peek - row.right
  // Also when it is in view: the row may be on its way to another tab
  list.scrollTo?.({
    behavior,
    left: list.scrollLeft + (before < 0 ? before : Math.max(after, 0)),
  })
}

/** The underline of the selected tab, and where it set off from: pixels to the right of the tab, and wider than it */
interface Underline {
  tab: HTMLElement
  x: number
  wider: number
  motion?: Animation
}

/** Slides the underline to a tab from where it is, which is between two tabs when it has not arrived yet */
function slideUnderline(from: Underline, tab: HTMLElement): Underline {
  const start = from.tab.getBoundingClientRect()
  const end = tab.getBoundingClientRect()
  const still = { tab, x: 0, wider: 0 }
  // Without a layout there is nowhere to slide from
  if (!start.width || !end.width || prefersReducedMotion()) return still
  const ahead = 1 - (from.motion?.effect?.getComputedTiming().progress ?? 1)
  const x = start.left + from.x * ahead - end.left
  const width = start.width + from.wider * ahead
  const motion = tab.animate?.(
    { transform: [`translateX(${x}px) scaleX(${width / end.width})`, 'none'] },
    { duration: 200, easing: 'ease-out', pseudoElement: '::after' },
  )
  return { tab, x, wider: width - end.width, motion }
}

/** The row of tabs; arrow keys, Home and End move between them, and a side with more tabs to scroll to fades out */
export const TabList = forwardRef<HTMLDivElement, TabListProps>(
  function TabList({ onKeyDown, colors, children, ...props }, ref) {
    const { activation, value } = useTab()
    const listRef = useRef<HTMLDivElement>(null)
    const underlineRef = useRef<Underline>(undefined)
    const [moreBefore, setMoreBefore] = useState(false)
    const [moreAfter, setMoreAfter] = useState(false)
    const moreRef = useRef({ before: false, after: false })

    // Before the new tab is painted with its underline
    useBrowserLayoutEffect(() => {
      const from = underlineRef.current
      const list = listRef.current
      const tab = list?.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      )
      if (!list || !tab) {
        underlineRef.current = undefined
        return
      }
      underlineRef.current = from
        ? slideUnderline(from, tab)
        : { tab, x: 0, wider: 0 }
      // The first tab is in its place at once
      reveal(list, tab, from ? 'auto' : 'instant')
    }, [value])

    useEffect(() => {
      const list = listRef.current
      if (!list) return
      const update = () => {
        const { clientWidth, scrollLeft, scrollWidth } = list
        // Scroll positions can stop a fraction of a pixel short of the end, and
        // go below 0 where a row pulled past its start bounces back
        const before = scrollLeft > 1
        const after = scrollWidth - clientWidth > Math.max(scrollLeft, 0) + 1
        // Only what has changed. This runs after every render, and React can
        // queue an update for the same value too. Typing in a panel without a
        // pause then piles them up until React throws and the key is lost
        const more = moreRef.current
        if (before !== more.before) setMoreBefore(before)
        if (after !== more.after) setMoreAfter(after)
        moreRef.current = { before, after }
      }
      update()
      list.addEventListener('scroll', update, { passive: true })
      // The row and its tabs change size with the screen and as fonts load
      const observer =
        typeof ResizeObserver === 'undefined'
          ? undefined
          : new ResizeObserver(update)
      for (const element of [list, ...list.children]) observer?.observe(element)
      return () => {
        list.removeEventListener('scroll', update)
        observer?.disconnect()
      }
    }, [children])

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented) return
      const tabs = Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>(FOCUSABLE_TAB),
      )
      const current = tabs.indexOf(event.target as HTMLButtonElement)
      if (current === -1) return
      const last = tabs.length - 1
      const next = {
        ArrowRight: current === last ? 0 : current + 1,
        ArrowLeft: current === 0 ? last : current - 1,
        Home: 0,
        End: last,
      }[event.key]
      if (next === undefined) return
      event.preventDefault()
      tabs[next].focus()
      reveal(event.currentTarget, tabs[next])
      if (activation === 'automatic') tabs[next].click()
    }

    return (
      <Flex
        ref={mergeRefs(ref, listRef)}
        _motionReduce={{ scrollBehavior: 'auto' }}
        aria-orientation="horizontal"
        // The line under all of them, which stays as the row scrolls
        backgroundImage="linear-gradient(var(--border, light-dark(#E6E6E9, #43434C)), var(--border, light-dark(#E6E6E9, #43434C)))"
        backgroundOrigin="content-box"
        backgroundPosition="bottom"
        backgroundRepeat="no-repeat"
        backgroundSize="100% 1px"
        gap="8px"
        maskImage="linear-gradient(to right, transparent, #000 var(--tabFadeBefore), #000 calc(100% - var(--tabFadeAfter)), transparent)"
        // Room for the ring of a tab with focus
        my="-3px"
        onKeyDown={handleKeyDown}
        overflowX="auto"
        p="3px"
        role="tablist"
        // A row that fades out has more of it, and a scrollbar would be as tall as the tabs
        scrollbarWidth="none"
        scrollBehavior="smooth"
        scrollPaddingInline="88px"
        selectors={{ '&::-webkit-scrollbar': { display: 'none' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          tabText: colors?.text,
          tabTextHover: colors?.textHover,
          inputDisabledText: colors?.disabledText,
          primaryFocus: colors?.focus ?? (colors?.primary && 'initial'),
          tabFadeBefore: moreBefore ? '48px' : '0px',
          tabFadeAfter: moreAfter ? '48px' : '0px',
        }}
        {...props}
      >
        {children}
      </Flex>
    )
  },
)

export interface TabTriggerProps extends Omit<
  ComponentProps<'button'>,
  'id' | 'role' | 'type' | 'value'
> {
  /** Names the tab and the panel it shows */
  value: string
}

/** One tab, which shows the panel with the same `value` */
export const TabTrigger = forwardRef<HTMLButtonElement, TabTriggerProps>(
  function TabTrigger(
    { value, disabled, onClick, children, className, ...props },
    ref,
  ) {
    const { value: selectedValue, select, selectFirst, baseId } = useTab()
    const selected = value === selectedValue

    useEffect(() => {
      if (!disabled) selectFirst(value)
    }, [disabled, selectFirst, value])

    return (
      <Button
        ref={ref}
        // What a mouse is over, for a finger as well
        _active={
          !disabled &&
          !selected && {
            color:
              'var(--tabTextHover, var(--text, light-dark(#1B1B21, #FAFAFB)))',
          }
        }
        _after={{
          bg: 'var(--primaryLine, var(--primary, #634AF8))',
          bottom: '0',
          content: '""',
          h: '2px',
          left: '0',
          opacity: selected ? 1 : 0,
          pos: 'absolute',
          right: '0',
          transformOrigin: 'left',
        }}
        _disabled={{
          color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
          cursor: 'not-allowed',
        }}
        _focusVisible={{
          borderColor:
            'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
          borderRadius: '8px',
          boxShadow:
            '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          // Shadows are not drawn in forced colors, where this one is
          outline: '2px solid transparent',
        }}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            _hover: !disabled &&
              !selected && {
                color:
                  'var(--tabTextHover, var(--text, light-dark(#1B1B21, #FAFAFB)))',
              },
          },
        }}
        aria-controls={idOf(baseId, 'panel', value)}
        aria-selected={selected}
        bg="transparent"
        border="1px solid transparent"
        borderRadius="0"
        boxSizing="border-box"
        className={clsx(pageFont, className)}
        color={
          selected
            ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
            : 'var(--tabText, var(--caption, light-dark(#595963, #D4D4D9)))'
        }
        cursor="pointer"
        disabled={disabled}
        flexShrink="0"
        fontSize="14px"
        fontWeight={selected ? 600 : 400}
        id={idOf(baseId, 'tab', value)}
        letterSpacing="-0.02em"
        lineHeight="20px"
        minH="40px"
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) select(value)
        }}
        pos="relative"
        px="11px"
        py="9px"
        role="tab"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
        tabIndex={selected ? 0 : -1}
        type="button"
        whiteSpace="nowrap"
        {...props}
      >
        {holdBoldWidth(children)}
      </Button>
    )
  },
)

export interface TabPanelProps extends Omit<
  ComponentProps<'div'>,
  'id' | 'role'
> {
  /** The value of the tab that shows this panel */
  value: string
}

/** The content shown while the tab with the same `value` is selected */
export const TabPanel = forwardRef<HTMLDivElement, TabPanelProps>(
  function TabPanel({ value, ...props }, ref) {
    const { value: selectedValue, baseId } = useTab()

    return (
      <Box
        ref={ref}
        _focusVisible={{
          borderRadius: '8px',
          boxShadow:
            '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          outline: '2px solid transparent',
        }}
        aria-labelledby={idOf(baseId, 'tab', value)}
        hidden={value !== selectedValue}
        id={idOf(baseId, 'panel', value)}
        py="16px"
        role="tabpanel"
        styleOrder={1}
        tabIndex={0}
        {...props}
      />
    )
  },
)
