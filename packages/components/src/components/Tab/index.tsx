'use client'

import { Box, Button, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  createContext,
  forwardRef,
  type KeyboardEvent,
  useContext,
  useEffect,
  useId,
  useState,
} from 'react'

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
  colors?: {
    primary?: string
    text?: string
    hoverText?: string
    selectedText?: string
    disabledText?: string
    border?: string
  }
}

/** Tabs that show one panel at a time, following the WAI-ARIA tabs pattern */
export const Tab = forwardRef<HTMLDivElement, TabProps>(function Tab(
  {
    value: valueProp,
    defaultValue,
    onValueChange,
    activation = 'automatic',
    colors,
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
      <Box
        ref={ref}
        id={id}
        styleVars={{
          primary: colors?.primary,
          tabText: colors?.text,
          hoverText: colors?.hoverText,
          selectedText: colors?.selectedText,
          disabledText: colors?.disabledText,
          border: colors?.border,
        }}
        {...props}
      >
        {children}
      </Box>
    </TabContext.Provider>
  )
})

export type TabListProps = Omit<ComponentProps<'div'>, 'role'>

const FOCUSABLE_TAB = '[role="tab"]:not(:disabled)'

/** The row of tabs; arrow keys, Home and End move between them */
export const TabList = forwardRef<HTMLDivElement, TabListProps>(
  function TabList({ onKeyDown, ...props }, ref) {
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
        borderBottom="1px solid var(--border, light-dark(#E4E4E4, #434343))"
        onKeyDown={handleKeyDown}
        overflowX="auto"
        role="tablist"
        styleOrder={1}
        {...props}
      />
    )
  },
)

export interface TabTriggerProps extends Omit<
  ComponentProps<'button'>,
  'value' | 'role' | 'type'
> {
  /** Names the tab and the panel it shows */
  value: string
}

/** One tab, which shows the panel with the same `value` */
export const TabTrigger = forwardRef<HTMLButtonElement, TabTriggerProps>(
  function TabTrigger({ value, disabled, onClick, ...props }, ref) {
    const { value: selectedValue, select, selectFirst, baseId } = useTab()
    const selected = value === selectedValue

    useEffect(() => {
      if (!disabled) selectFirst(value)
    }, [disabled, selectFirst, value])

    return (
      <Button
        ref={ref}
        _after={{
          bg: 'var(--primary, light-dark(#674DC7, #8163E1))',
          borderRadius: '3px 3px 0 0',
          bottom: '-1px',
          content: '""',
          h: '3px',
          left: '0',
          pos: 'absolute',
          right: '0',
          transform: selected ? 'scaleX(1)' : 'scaleX(0)',
          transition: 'transform 0.2s ease-in-out',
        }}
        _disabled={{
          color: 'var(--disabledText, light-dark(#C4C5D1, #5E5E62))',
          cursor: 'not-allowed',
        }}
        _focusVisible={{
          outline: '2px solid var(--primary, light-dark(#674DC7, #8163E1))',
          outlineOffset: '-2px',
        }}
        _hover={{
          color: selected
            ? 'var(--selectedText, var(--primary, light-dark(#674DC7, #8163E1)))'
            : 'var(--hoverText, light-dark(#272727, #F6F6F6))',
        }}
        aria-controls={idOf(baseId, 'panel', value)}
        aria-selected={selected}
        bg="transparent"
        border="none"
        borderRadius="4px 4px 0 0"
        color={
          selected
            ? 'var(--selectedText, var(--primary, light-dark(#674DC7, #8163E1)))'
            : 'var(--tabText, light-dark(#8D8C9A, #A9A8AB))'
        }
        cursor="pointer"
        disabled={disabled}
        flexShrink="0"
        fontSize="16px"
        fontWeight={selected ? '700' : '500'}
        id={idOf(baseId, 'tab', value)}
        letterSpacing="-0.02em"
        lineHeight="1.3"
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
        transition="color 0.2s ease-in-out"
        type="button"
        {...props}
      />
    )
  },
)

export interface TabPanelProps extends Omit<ComponentProps<'div'>, 'role'> {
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
          outline: '2px solid var(--primary, light-dark(#674DC7, #8163E1))',
          outlineOffset: '2px',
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
