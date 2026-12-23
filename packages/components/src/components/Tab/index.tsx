'use client'

import { Box, Button, Flex } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  createContext,
  forwardRef,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { mergeRefs } from '../../utils/dom'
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
  // Without a default, the first enabled tab to mount is selected, quietly
  const selectFirst = (first: string) => {
    setInnerValue((current) => current ?? first)
  }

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
    disabledText?: string
    focus?: string
  }
}

const FOCUSABLE_TAB = '[role="tab"]:not(:disabled)'
/** Pixels kept beside a tab scrolled into view: the fade, and room for the focus ring */
const PEEK = 56

/** Scrolls the row to a tab, and only the row: `scrollIntoView` would move the page too */
function reveal(list: Element, tab: Element, behavior?: ScrollBehavior) {
  const row = list.getBoundingClientRect()
  const { left, right } = tab.getBoundingClientRect()
  const before = left - PEEK - row.left
  const after = right + PEEK - row.right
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
        setMoreBefore(scrollLeft > 1)
        setMoreAfter(scrollWidth - clientWidth > Math.max(scrollLeft, 0) + 1)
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
        maskImage="linear-gradient(to right, transparent, #000 var(--tabFadeBefore), #000 calc(100% - var(--tabFadeAfter)), transparent)"
        my="-2px"
        onKeyDown={handleKeyDown}
        overflowX="auto"
        p="2px"
        role="tablist"
        scrollBehavior="smooth"
        scrollPaddingInline="56px"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          tabText: colors?.text,
          inputDisabledText: colors?.disabledText,
          primaryFocus: colors?.focus,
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

/** Text as wide as it is in bold, so a tab turning bold does not move the ones after it */
function BoldWidth({ text }: { text: string }) {
  return (
    <Box
      _after={{
        content: 'attr(data-text)',
        fontWeight: 700,
        h: '0',
        letterSpacing: '-0.02em',
        overflow: 'hidden',
        visibility: 'hidden',
      }}
      as="span"
      data-text={text}
      display="inline-grid"
      justifyItems="center"
      styleOrder={1}
      whiteSpace="pre"
    >
      {text}
    </Box>
  )
}

/** The content of a tab with each run of text in a `BoldWidth` */
function holdBoldWidth(children: ReactNode) {
  const content: ReactNode[] = []
  let text = ''
  const endText = () => {
    if (text) content.push(<BoldWidth key={content.length} text={text} />)
    text = ''
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (typeof child === 'string' || typeof child === 'number') {
      text += child
    } else if (child != null && typeof child !== 'boolean') {
      endText()
      content.push(<Fragment key={content.length}>{child}</Fragment>)
    }
  }
  endText()
  return content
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
        _after={{
          bg: 'currentColor',
          content: '""',
          h: '2px',
          left: '0',
          opacity: selected ? 1 : 0,
          pos: 'absolute',
          right: '0',
          top: '100%',
          transformOrigin: 'left',
        }}
        _disabled={{
          color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
          cursor: 'not-allowed',
        }}
        _focusVisible={{
          fontWeight: 700,
          letterSpacing: '-0.02em',
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        }}
        _hover={!disabled && { fontWeight: 700, letterSpacing: '-0.02em' }}
        aria-controls={idOf(baseId, 'panel', value)}
        aria-selected={selected}
        bg="transparent"
        border="none"
        borderRadius="0"
        className={clsx(pageFont, className)}
        color={
          selected
            ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
            : 'var(--tabText, var(--caption, light-dark(#595963, #D4D4D9)))'
        }
        cursor="pointer"
        disabled={disabled}
        flexShrink="0"
        fontSize={['14px', null, null, null, '15px']}
        fontWeight={selected ? 700 : 400}
        id={idOf(baseId, 'tab', value)}
        letterSpacing={[
          '-0.02em',
          null,
          null,
          null,
          selected ? '-0.02em' : '-0.03em',
        ]}
        lineHeight="1.2"
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) select(value)
        }}
        pos="relative"
        px="20px"
        py="12px"
        role="tab"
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
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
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
