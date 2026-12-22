'use client'

import { Box, Button, Flex } from '@devup-ui/react'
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
    text?: string
    disabledText?: string
    focus?: string
  }
}

const FOCUSABLE_TAB = '[role="tab"]:not(:disabled)'
/** Pixels around the tabs for the underline and the focus ring, which the scrolling row would cut off */
const RING = 2

/** The row of tabs; arrow keys, Home and End move between them */
export const TabList = forwardRef<HTMLDivElement, TabListProps>(
  function TabList({ onKeyDown, colors, ...props }, ref) {
    const { activation } = useTab()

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
      if (activation === 'automatic') tabs[next].click()
    }

    return (
      <Flex
        ref={ref}
        aria-orientation="horizontal"
        my="-2px"
        onKeyDown={handleKeyDown}
        overflowX="auto"
        p="2px"
        role="tablist"
        scrollPaddingInline="2px"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          tabText: colors?.text,
          inputDisabledText: colors?.disabledText,
          primaryFocus: colors?.focus,
        }}
        {...props}
      />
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
  function TabTrigger({ value, disabled, onClick, children, ...props }, ref) {
    const { value: selectedValue, select, selectFirst, baseId } = useTab()
    const selected = value === selectedValue
    const tabRef = useRef<HTMLButtonElement>(null)

    useEffect(() => {
      if (!disabled) selectFirst(value)
    }, [disabled, selectFirst, value])

    // Scrolls the row to the selected tab, and only the row: `scrollIntoView` would move the page too
    useEffect(() => {
      const tab = tabRef.current?.getBoundingClientRect()
      const list = tabRef.current?.closest('[role="tablist"]')
      if (!selected || !tab || !list) return
      const row = list.getBoundingClientRect()
      const before = tab.left - RING - row.left
      const after = tab.right + RING - row.right
      if (before < 0) list.scrollLeft += before
      else if (after > 0) list.scrollLeft += after
    }, [selected])

    return (
      <Button
        ref={mergeRefs(ref, tabRef)}
        _after={{
          bg: 'currentColor',
          content: '""',
          h: '2px',
          left: '0',
          opacity: selected ? 1 : 0,
          pos: 'absolute',
          right: '0',
          top: '100%',
        }}
        _disabled={{
          color: 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))',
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
        color={
          selected
            ? 'var(--primary, light-dark(#674DC7, #8163E1))'
            : 'var(--tabText, var(--caption, #787878))'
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
