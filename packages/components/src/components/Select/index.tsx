'use client'

import {
  Box,
  Center,
  css,
  type DevupThemeTypographyKeys,
  Flex,
  keyframes,
  VStack,
} from '@devup-ui/react'
import {
  ComponentProps,
  ComponentPropsWithoutRef,
  forwardRef,
  Fragment,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { SelectContext, useSelect } from '../../contexts/useSelect'
import { SelectType, SelectValue } from '../../types/select'
import { clsx } from '../../utils/clsx'
import { cutHalfway } from '../../utils/cutHalfway'
import { elementRef, loadedChild, mergeRefs } from '../../utils/dom'
import { IconCheck, IconChevronLeft, IconChevronRight } from '../../utils/icons'
import { useLeaving } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { popupScrollbar, useScrollbar } from '../../utils/scrollbar'
import { Button } from '../Button'
import { CheckIcon } from '../Checkbox/CheckIcon'

/** Milliseconds a list takes to go */
const LEAVE = 150
/** Pixels between a list and the end of the screen */
const MARGIN = 10
/** Pixels between a list and what opens it, and between two lists */
const GAP = 4
/** Pixels between the edge of a list and its options */
const PADDING = 4
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })

interface SelectProps extends Omit<
  ComponentPropsWithoutRef<'div'>,
  'onChange'
> {
  defaultValue?: SelectValue<SelectType>
  value?: SelectValue<SelectType>
  onChange?: (value: string) => void
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
  type?: SelectType
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    border?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    /** @deprecated Has no effect: the shadow of a list is the same with any theme */
    base10?: string
    title?: string
    selectDisabled?: string
    primaryBg?: string
    /** @deprecated Has no effect: an option that is pressed is gray */
    primary20?: string
    selectBoxBg?: string
    /** @deprecated Has no effect: a check that is disabled is white, as that of a `Checkbox` */
    caption?: string
  }
  typography?: DevupThemeTypographyKeys
  options?: {
    label?: string
    disabled?: boolean
    onClick?: (
      value: string | undefined,
      e?: React.MouseEvent<HTMLDivElement>,
    ) => void
    showCheck?: boolean
    icon?: ReactNode
    danger?: boolean
    value: string
  }[]
  triggerProps?: ComponentProps<typeof SelectTrigger>
  containerProps?: ComponentProps<typeof SelectContainer>
  optionProps?: ComponentProps<typeof SelectOption>
}

// forwardRef: React 18 does not pass `ref` to a function component as a prop
export const Select = forwardRef<HTMLDivElement, SelectProps>(function Select(
  {
    type = 'default',
    children,
    defaultValue,
    value: valueProp,
    onChange,
    defaultOpen,
    open: openProp,
    onOpenChange,
    colors,
    typography,
    options,
    triggerProps,
    containerProps,
    optionProps,
    ...props
  },
  forwardedRef,
) {
  const ref = useRef<HTMLDivElement>(null)
  // The list this one opens from an option of
  const parent = useContext(SelectContext) ?? undefined
  const generatedId = useId()
  const listboxId = `${props.id ?? generatedId}-listbox`
  const [triggerId, setTriggerId] = useState(
    `${props.id ?? generatedId}-trigger`,
  )
  const [open, setOpen] = useState(defaultOpen ?? false)
  const isOpen = openProp ?? open
  const [value, setValue] = useState<SelectValue<typeof type>>(
    defaultValue ?? (type === 'checkbox' ? [] : ''),
  )

  // A controlled select only tells its owner, which decides whether it closes
  useEffect(() => {
    if (!isOpen) return
    const handleOutsideClick = (e: MouseEvent) => {
      // Where it was as it was pressed: what closes a list in this one is gone by now
      if (ref.current && e.composedPath().includes(ref.current)) return
      onOpenChange?.(false)
      // Outside of the list around it as well, it goes with that one
      const around = parent?.ref.current
      if (around && !e.composedPath().includes(around)) return
      if (openProp === undefined) setOpen(false)
    }
    document.addEventListener('click', handleOutsideClick)
    return () => document.removeEventListener('click', handleOutsideClick)
  }, [isOpen, openProp, onOpenChange, parent?.ref])

  const handleOpenChange = (next: boolean) => {
    onOpenChange?.(next)
    if (openProp === undefined) setOpen(next)
  }

  const handleValueChange = (nextValue: string) => {
    onChange?.(nextValue)

    if (type === 'default') return
    if (type === 'radio') {
      setValue(nextValue)
      return
    }
    if (Array.isArray(value) && value.includes(nextValue)) {
      setValue(value.filter((v) => v !== nextValue))
    } else {
      setValue([...value, nextValue])
    }
  }

  return (
    <SelectContext.Provider
      value={{
        open: isOpen,
        setOpen: handleOpenChange,
        listboxId,
        triggerId,
        setTriggerId,
        value: valueProp ?? value,
        setValue: handleValueChange,
        type,
        ref,
        parent,
        // An option has the text of the design unless the select has one
        hasTypography: !!typography || parent?.hasTypography,
      }}
    >
      <Box
        display="inline-block"
        h="fit-content"
        selectors={{
          '&, & *': {
            boxSizing: 'border-box',
          },
        }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          // A color of its own is that of the list as well, which has another one without it
          listBackground: colors?.inputBackground,
          title: colors?.title,
          selectDisabled: colors?.selectDisabled,
          // Those of the theme belong to its own `primary`
          primaryBg: colors?.primaryBg ?? (colors?.primary && 'initial'),
          primaryFocus: colors?.primary && 'initial',
          primaryHover: colors?.primary && 'initial',
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          selectBoxBg: colors?.selectBoxBg,
        }}
        typography={typography}
        {...props}
        // After the spread: outside clicks and positioning need the root
        ref={mergeRefs(ref, forwardedRef)}
      >
        {options ? (
          <>
            <SelectTrigger {...triggerProps}>{children}</SelectTrigger>
            <SelectContainer {...containerProps}>
              {options?.map((option) => (
                <SelectOption
                  key={'option-' + option.value}
                  {...optionProps}
                  {...option}
                >
                  {option.label ?? option.value}
                </SelectOption>
              ))}
            </SelectContainer>
          </>
        ) : (
          children
        )}
      </Box>
    </SelectContext.Provider>
  )
})

interface SelectTriggerProps extends ComponentProps<typeof Button> {
  asChild?: boolean
}

type TriggerHandler = (e: React.SyntheticEvent<HTMLElement>) => void

/**
 * Runs the handlers in order, stopping once one prevents the event. An option that opens a list of
 * its own gives its value before the event
 */
function composeHandlers(...handlers: (TriggerHandler | undefined)[]) {
  return (...args: unknown[]) => {
    const e = args.at(-1) as React.SyntheticEvent<HTMLElement>
    for (const handler of handlers) {
      if (e.defaultPrevented) return
      handler?.(e)
    }
  }
}

/** The keys that open a list, which an option in another list has others for */
const opensList = (e: React.KeyboardEvent<HTMLElement>) =>
  (e.currentTarget.closest('[role=listbox]')
    ? ['ArrowRight']
    : ['ArrowDown', 'ArrowUp']
  ).includes(e.key)

export const SelectTrigger = forwardRef<HTMLElement, SelectTriggerProps>(
  function SelectTrigger(
    { className, children, asChild, onClick, onKeyDown, ...props },
    ref,
  ) {
    const { open, setOpen, listboxId, triggerId, setTriggerId } = useSelect()
    const child = asChild ? loadedChild(children) : undefined
    const childId = isValidElement<{ id?: string }>(child)
      ? child.props.id
      : undefined
    const id = props.id ?? childId ?? triggerId
    // The listbox is named by the trigger, whatever id the caller gave it
    useEffect(() => {
      if (id !== triggerId) setTriggerId(id)
    }, [id, triggerId, setTriggerId])
    const handleClick = () => {
      setOpen(!open)
    }
    const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
      if (open || !opensList(e)) return
      e.preventDefault()
      setOpen(true)
    }

    if (asChild) {
      if (!isValidElement<Record<string, unknown>>(child)) {
        throw new Error('SelectTrigger with asChild requires a single element')
      }

      const Comp = child.type
      const childRef = elementRef(child)
      const childProps = child.props as {
        className?: string
        onClick?: TriggerHandler
        onKeyDown?: TriggerHandler
      }
      return (
        <Comp
          id={id}
          {...props}
          {...childProps}
          ref={mergeRefs(ref, childRef)}
          aria-controls={listboxId}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={clsx(className, childProps.className) || undefined}
          onClick={composeHandlers(
            childProps.onClick,
            onClick as TriggerHandler | undefined,
            handleClick,
          )}
          onKeyDown={composeHandlers(
            childProps.onKeyDown,
            onKeyDown as TriggerHandler | undefined,
            handleKeyDown as TriggerHandler,
          )}
        />
      )
    }

    return (
      <Button
        ref={ref as React.Ref<HTMLButtonElement>}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={className}
        id={id}
        onClick={composeHandlers(
          onClick as TriggerHandler | undefined,
          handleClick,
        )}
        onKeyDown={composeHandlers(
          onKeyDown as TriggerHandler | undefined,
          handleKeyDown as TriggerHandler,
        )}
        {...props}
      >
        {children}
      </Button>
    )
  },
)
/** The nearest list around an element, with all that is in its box */
const boxAround = (element: Element | null | undefined) =>
  element?.closest<HTMLElement>('[data-select-box]')

/** Gives focus back to what opened the list, which a list over it has hidden */
function focusTrigger(root: HTMLElement | null) {
  const trigger = root?.querySelector<HTMLElement>('[aria-haspopup=listbox]')
  const box = boxAround(trigger)
  if (box) box.style.visibility = ''
  trigger?.focus()
}

/** Where to cut a list with room for so many pixels */
function endIn(list: HTMLElement, room: number) {
  const options = [...list.querySelectorAll('[role=option]')]
    // Those of a list that is open from it are over it
    .filter((option) => option.closest('[role=listbox]') === list)
  return cutHalfway(list, options, room)
}

/** Keeps the list of a box within the room there is, and lets it scroll there. What is over and under it stays */
function fitList(box: HTMLElement, room: number) {
  const { list, rest, whole } = measure(box)
  const cut = whole > room
  list.style.maxHeight = cut ? `${endIn(list, Math.max(room - rest, 0))}px` : ''
  list.style.overflowY = cut ? 'auto' : ''
}

/**
 * Moves a box to where it is to be on the screen. One that is fixed is so to the nearest element that is moved, or that is a
 * container in browsers that contain its layout, and not to the screen
 */
function settle(
  box: HTMLElement,
  to: { left: number; top?: number; bottom?: number },
) {
  const now = box.getBoundingClientRect()
  // Without a layout there is nothing to measure
  if (!now.width) return
  const move = (side: 'left' | 'top' | 'bottom', by: number) => {
    // Less than a pixel of it is of the screen, which has no such pixels
    if (Math.abs(by) < 1) return
    box.style[side] = `${Number.parseFloat(box.style[side]) + by}px`
  }
  move('left', to.left - now.left)
  if (to.top !== undefined) move('top', to.top - now.top)
  if (to.bottom !== undefined) move('bottom', now.bottom - to.bottom)
}

/** The list of a box, what is over and under it in pixels, and how tall the box is with all of its options */
function measure(box: HTMLElement) {
  // Those of the lists that open from it are after its own
  const list = box.querySelector<HTMLElement>('[role=listbox]')!
  const rest = box.offsetHeight - list.offsetHeight
  const all = list.style.maxHeight ? list.scrollHeight : list.offsetHeight
  return { list, rest, whole: rest + all }
}

interface SelectContainerProps extends ComponentPropsWithoutRef<'div'> {
  showConfirmButton?: boolean
  confirmButtonText?: string
  /** Called as the button that ends choosing is pressed, and not as the list is closed in another way */
  onConfirm?: () => void
  /** What the button back to the list around this one does, for a screen reader */
  backLabel?: string
  /**
   * Whether the list is under the trigger alone and as wide as it, and not 216px wide or as wide as
   * its options. One that opens from an option is beside it, and is not
   */
  matchTriggerWidth?: boolean
  x?: number
  y?: number
}

/** The ref is the box of the list, which the props go to but for its name */
export const SelectContainer = forwardRef<HTMLDivElement, SelectContainerProps>(
  function SelectContainer(
    {
      children,
      showConfirmButton,
      confirmButtonText = '완료',
      onConfirm,
      backLabel = 'Back',
      matchTriggerWidth = false,
      x = 0,
      y = 0,
      onBlur,
      onKeyDown,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      ...props
    },
    forwardedRef,
  ) {
    const {
      open,
      setOpen,
      type,
      ref,
      listboxId,
      triggerId,
      parent,
      hasTypography,
    } = useSelect()
    const nested = !!parent
    const containerRef = useRef<HTMLDivElement>(null)
    const scrollbarRef = useScrollbar()
    // The name of the option this list is in place of the list around it for, where neither side has room for it
    const [title, setTitle] = useState<string>()
    const covers = title !== undefined
    // The list around it takes it along as it goes
    const parentOpen = parent?.open ?? true
    const leaving = useLeaving(open, LEAVE)
    // The two lists change places at once
    const shown = open || (leaving && !(covers && parentOpen))
    // Lists that were open in it are closed as it opens again, also on its way out
    const [wasOpen, setWasOpen] = useState(open)
    const [count, setCount] = useState(0)
    if (wasOpen !== open) {
      setWasOpen(open)
      if (open) setCount(count + 1)
    }
    // An effect rather than a callback ref returning cleanup, which React 18 ignores
    useEffect(() => {
      const el = containerRef.current
      if (!shown || !ref.current || !el) return
      const combobox = ref.current
      const around = nested ? boxAround(combobox) : undefined

      /** Beside the option it is of, or in place of the list around it */
      const updateNested = (box: HTMLElement) => {
        const option = combobox.getBoundingClientRect()
        el.style.minWidth = ''
        const right = option.left + option.width + PADDING + GAP + x
        const left = option.left - PADDING - GAP - el.offsetWidth - x
        const beside =
          right + el.offsetWidth <= window.innerWidth
            ? right
            : left >= 0
              ? left
              : undefined
        box.style.visibility = beside === undefined ? 'hidden' : ''
        el.style.visibility = 'visible'
        setTitle(
          beside === undefined
            ? (combobox.querySelector('[aria-haspopup=listbox]')?.textContent ??
                '')
            : undefined,
        )
        if (beside === undefined) {
          el.style.top = box.style.top
          el.style.bottom = box.style.bottom
          el.style.left = box.style.left
          el.style.minWidth = `${box.offsetWidth}px`
          const inset = Number.parseFloat(box.style.top || box.style.bottom)
          fitList(el, window.innerHeight - inset - MARGIN)
          return
        }
        fitList(el, window.innerHeight - MARGIN * 2)
        el.style.bottom = ''
        el.style.left = `${beside}px`
        el.style.top = `${Math.max(Math.min(option.top - PADDING + y, window.innerHeight - el.offsetHeight - MARGIN), MARGIN)}px`
      }

      // 요소가 움직일 때마다(스크롤, 리사이즈 등) 위치를 갱신하도록 이벤트를 등록합니다.
      const updatePosition = () => {
        if (around) return updateNested(around)
        // The select can have more in it than its trigger, and be wider
        const anchor =
          (matchTriggerWidth &&
            combobox.querySelector<HTMLElement>('[aria-haspopup=listbox]')) ||
          combobox
        const {
          height,
          width,
          x: comboboxX,
          y: comboboxY,
          top,
          left,
        } = anchor.getBoundingClientRect()
        // First, as the options are taller where their text has less room
        if (matchTriggerWidth) el.style.width = `${width}px`

        // The container is fixed to the viewport, so it collides with the viewport
        const under = window.innerHeight - (top + height + GAP + y) - MARGIN
        const over = top - GAP - MARGIN
        // Where neither has room for all of it, on the side with more of it
        const isOverflowBottom = measure(el).whole > under && over > under
        fitList(el, isOverflowBottom ? over : under)

        const isOverflowRight = left + x + el.offsetWidth > window.innerWidth

        // One inset at a time: the other would keep a position from before
        if (isOverflowBottom) {
          el.style.top = ''
          el.style.bottom = `${window.innerHeight - comboboxY + GAP}px`
        } else {
          el.style.bottom = ''
          el.style.top = `${comboboxY + height + GAP + y}px`
        }

        if (isOverflowRight)
          el.style.left = `${Math.max(comboboxX - el.offsetWidth + anchor.offsetWidth, 0) + x}px`
        else el.style.left = `${comboboxX + x}px`

        settle(el, {
          left: isOverflowRight
            ? Math.max(comboboxX - el.offsetWidth + anchor.offsetWidth, 0) + x
            : comboboxX + x,
          ...(isOverflowBottom
            ? { bottom: comboboxY - GAP }
            : { top: comboboxY + height + GAP + y }),
        })
      }

      // 최초 위치 설정
      updatePosition()

      // 스크롤, 리사이즈, DOM 변경 등 요소 위치가 변할 수 있는 이벤트에 리스너 등록
      window.addEventListener('scroll', updatePosition, true)
      window.addEventListener('resize', updatePosition)

      // 컴포넌트 언마운트 시 이벤트 해제
      return () => {
        window.removeEventListener('scroll', updatePosition, true)
        window.removeEventListener('resize', updatePosition)
        if (around) around.style.visibility = ''
      }
      // The way back takes room from the list
    }, [shown, ref, x, y, nested, covers, matchTriggerWidth])

    // Opening moves focus to the selected option, or the first one
    useEffect(() => {
      if (!open) return
      const listbox = document.getElementById(listboxId)
      // A list that is open from it from the start has it
      if (listbox?.contains(document.activeElement)) return
      const option =
        listbox?.querySelector<HTMLElement>(
          '[role=option][aria-selected=true]:not([aria-disabled=true])',
        ) ??
        listbox?.querySelector<HTMLElement>(
          '[role=option]:not([aria-disabled=true])',
        )
      option?.focus()
    }, [open, listboxId])

    const close = () => {
      setOpen(false)
      focusTrigger(ref.current)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e)
      // A list in this one has taken it
      if (e.defaultPrevented) return
      const box = e.currentTarget
      const options = Array.from(
        box.querySelectorAll<HTMLElement>(
          '[role=option]:not([aria-disabled=true])',
        ),
      ).filter((option) => boxAround(option) === box)
      const index = options.findIndex(
        (option) => option === document.activeElement,
      )
      const moves: Partial<Record<string, number>> = {
        ArrowDown: index + 1,
        ArrowUp: Math.max(index, 0) - 1,
        Home: 0,
        End: options.length - 1,
      }
      const next = moves[e.key]
      if (next !== undefined) {
        e.preventDefault()
        options[(next + options.length) % options.length]?.focus()
        return
      }
      if (e.key === 'Escape' || (nested && e.key === 'ArrowLeft')) {
        e.preventDefault()
        close()
      }
    }

    // Focus that goes on to something else on the page, as by Tab, leaves the list
    const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
      onBlur?.(e)
      if (e.relatedTarget && !ref.current?.contains(e.relatedTarget))
        setOpen(false)
    }

    if (!shown) return null
    return (
      <VStack
        _motionReduce={{ animation: 'none' }}
        animation={
          leaving
            ? `${fadeOut} 150ms ease-in forwards`
            : `${fadeIn} 200ms ease-out`
        }
        bg="var(--listBackground, var(--containerBackground, light-dark(#FFFFFF, #2A2A32)))"
        border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
        borderRadius="12px"
        bottom="-4px"
        boxShadow="0 8px 24px light-dark(#1010151F, #00000080)"
        boxSize="fit-content"
        data-select-box
        // One in place of another, and one that goes along with the list around it
        data-still={covers || !parentOpen || undefined}
        fontSize={!hasTypography && '14px'}
        letterSpacing={!hasTypography && '-0.02em'}
        lineHeight={!hasTypography && '20px'}
        minW={nested ? '160px' : matchTriggerWidth ? '0' : '216px'}
        // The line around it is a part of the 4px
        p="3px"
        pointerEvents={leaving ? 'none' : undefined}
        pos="fixed"
        selectors={{
          '&[data-still]': { animation: 'none' },
          '&:lang(ja)': { letterSpacing: !hasTypography && '0' },
        }}
        styleOrder={1}
        userSelect="none"
        // Safari on iOS knows only the prefixed name
        WebkitUserSelect="none"
        zIndex={1}
        {...props}
        // After the spread: positioning needs the container
        ref={mergeRefs(containerRef, forwardedRef)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      >
        {covers && (
          <>
            <Flex
              _media={{ '(pointer: coarse)': { minH: '48px' } }}
              alignItems="center"
              aria-label={`${backLabel}, ${title}`}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              className={pageFont}
              color="var(--title, light-dark(#1B1B21, #FAFAFB))"
              cursor="pointer"
              flexShrink="0"
              fontSize="inherit"
              fontWeight="600"
              gap="8px"
              letterSpacing="inherit"
              lineHeight="inherit"
              minH="40px"
              onClick={close}
              overflowWrap="anywhere"
              p="8px"
              selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
              styleOrder={1}
              textAlign="start"
              type="button"
              wordBreak="keep-all"
            >
              <IconChevronLeft />
              {title}
            </Flex>
            <SelectDivider />
          </>
        )}
        <VStack
          ref={scrollbarRef}
          aria-label={ariaLabel}
          aria-labelledby={
            ariaLabelledBy ?? (ariaLabel ? undefined : triggerId)
          }
          aria-multiselectable={type === 'checkbox' || undefined}
          className={popupScrollbar}
          id={listboxId}
          // A scrollbar is in the room beside the options
          mr="-3px"
          overscrollBehavior="contain"
          pr="max(0px, calc(3px - 1px * var(--scrollbar, 0)))"
          role="listbox"
          // What does not fit scrolls, it does not get smaller
          selectors={{ '& > *': { flexShrink: 0 } }}
          styleOrder={1}
        >
          <Fragment key={count}>{children}</Fragment>
        </VStack>
        {showConfirmButton && type === 'checkbox' && (
          <>
            <SelectDivider />
            <Flex justifyContent="end" p="4px" styleOrder={1} w="100%">
              <Button
                onClick={() => {
                  onConfirm?.()
                  close()
                }}
                size="sm"
                variant="primary"
              >
                {confirmButtonText}
              </Button>
            </Flex>
          </>
        )}
      </VStack>
    )
  },
)

interface SelectOptionProps extends Omit<
  ComponentPropsWithoutRef<'div'>,
  'onClick'
> {
  value?: string
  disabled?: boolean
  onClick?: (
    value: string | undefined,
    e?: React.MouseEvent<HTMLDivElement>,
  ) => void
  showCheck?: boolean
  /** Before its text, 16px large */
  icon?: ReactNode
  /** Whether it does what cannot be undone, as deleting something does: it is red */
  danger?: boolean
}

export const SelectOption = forwardRef<HTMLDivElement, SelectOptionProps>(
  function SelectOption(
    {
      disabled,
      onClick,
      onKeyDown,
      children,
      value,
      showCheck: showCheckProp = true,
      icon,
      danger = false,
      ...props
    },
    forwardedRef,
  ) {
    const list = useSelect()
    const { setValue, value: selectedValue, type } = list

    const handleClose = () => {
      if (type === 'checkbox') return
      // The lists around it close as well, but for one that several are chosen in
      let last = list
      last.setOpen(false)
      while (last.parent && last.parent.type !== 'checkbox') {
        last = last.parent
        last.setOpen(false)
      }
      focusTrigger(last.ref.current)
    }

    // One that opens a list of its own, which stays open
    const opens = !!props['aria-haspopup']
    const showCheck = showCheckProp && !opens
    const handleClick = (e?: React.SyntheticEvent<HTMLDivElement>) => {
      // A custom handler replaces the value update, but choosing the option
      // still closes the list and returns focus to the trigger
      if (onClick) onClick(value, e as React.MouseEvent<HTMLDivElement>)
      else if (typeof value === 'string') setValue(value)
      if (!opens) handleClose()
    }

    const isSelected = {
      default: false,
      radio: selectedValue === value,
      checkbox:
        Array.isArray(selectedValue) && value && selectedValue.includes(value),
    }[type]

    // Of several that are chosen, the boxes tell which
    const isChosen = type === 'radio' && isSelected
    const litUp = isChosen
      ? 'var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent)))'
      : 'var(--containerHover, light-dark(#F4F4F6, #43434C))'

    return (
      <Flex
        ref={forwardedRef}
        _active={
          // The others close as they are pressed
          type === 'checkbox' && !disabled && { bg: litUp }
        }
        // With keys it looks as it does under a mouse
        _focusVisible={{
          bg: litUp,
          // Backgrounds are not drawn in forced colors, where this one is
          outline: '2px solid transparent',
          outlineOffset: '-2px',
        }}
        _media={{
          // A touch leaves hover behind
          '(hover: hover)': {
            selectors: {
              '&:hover': !disabled && { bg: litUp },
            },
          },
          // For fingers
          '(pointer: coarse)': { minH: '48px' },
        }}
        alignItems="center"
        aria-disabled={disabled}
        aria-selected={!!isSelected}
        bg={isChosen ? litUp : 'transparent'}
        borderRadius="8px"
        color={
          disabled
            ? 'var(--selectDisabled, var(--inputDisabledText, light-dark(#93939B, #595963)))'
            : danger
              ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
              : isChosen
                ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                : 'var(--title, light-dark(#1B1B21, #FAFAFB))'
        }
        cursor={disabled ? 'not-allowed' : 'pointer'}
        data-value={value}
        fontWeight={isChosen ? '600' : '400'}
        // What an option without a mark is made of keeps the room it has by itself
        gap={type !== 'default' || icon || opens ? '8px' : '0'}
        minH="40px"
        onClick={disabled ? undefined : handleClick}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (disabled || e.defaultPrevented) return
          if (e.key !== 'Enter' && e.key !== ' ') return
          handleClick(opens ? e : undefined)
          e.preventDefault()
        }}
        overflowWrap="anywhere"
        p="8px"
        role="option"
        // Where the list beside it is from
        selectors={{
          '&[aria-expanded=true]': { bg: litUp },
          '&:lang(ja)': { wordBreak: 'normal' },
        }}
        styleOrder={1}
        tabIndex={disabled ? undefined : -1}
        transition="background-color 0.1s ease-in-out"
        wordBreak="keep-all"
        {...props}
      >
        {showCheck && type === 'checkbox' && (
          <Center
            bg={
              isSelected
                ? disabled
                  ? 'var(--toggleBg, light-dark(#93939B, #595963))'
                  : 'var(--primary, #634AF8)'
                : disabled
                  ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
                  : 'var(--selectBoxBg, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
            }
            borderRadius="6px"
            // Not a border, which browsers draw 1px thick where it is 1.5px
            boxShadow={
              isSelected
                ? 'none'
                : disabled
                  ? 'inset 0 0 0 1.5px var(--border, light-dark(#E6E6E9, #43434C))'
                  : 'inset 0 0 0 1.5px var(--borderBold, light-dark(#93939B, #75757F))'
            }
            boxSize="20px"
            color={disabled ? '#FFF' : 'var(--onPrimary, #FFF)'}
            flexShrink="0"
            // Shadows are not drawn in forced colors, where this is the box
            outline="1px solid transparent"
            outlineOffset="-1px"
            styleOrder={1}
            transition="background-color 0.1s ease-in-out"
          >
            {isSelected && <CheckIcon alone={false} />}
          </Center>
        )}
        {icon && (
          <Center
            aria-hidden
            boxSize="16px"
            color={
              disabled || danger
                ? 'inherit'
                : 'var(--inputIcon, light-dark(#75757F, #93939B))'
            }
            flexShrink="0"
            // One that is drawn for another size is as large as the others
            selectors={{ '&>svg': { boxSize: '100%' } }}
            styleOrder={1}
          >
            {icon}
          </Center>
        )}
        {children}
        {showCheck && isChosen && (
          <IconCheck
            className={css({
              color: disabled
                ? 'inherit'
                : 'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))',
              ml: 'auto',
            })}
          />
        )}
        {opens && (
          <IconChevronRight
            className={css({
              color: disabled
                ? 'inherit'
                : 'var(--inputIcon, light-dark(#75757F, #93939B))',
              ml: 'auto',
            })}
          />
        )}
      </Flex>
    )
  },
)

export const SelectDivider = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(function SelectDivider(props, ref) {
  return (
    <Box
      ref={ref}
      bg="var(--border, light-dark(#E6E6E9, #43434C))"
      flexShrink="0"
      h="1px"
      my="4px"
      styleOrder={1}
      w="100%"
      {...props}
    />
  )
})
