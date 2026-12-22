'use client'

import {
  Box,
  css,
  type DevupThemeTypographyKeys,
  Flex,
  VStack,
} from '@devup-ui/react'
import clsx from 'clsx'
import {
  ComponentProps,
  ComponentPropsWithoutRef,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { SelectContext, useSelect } from '../../contexts/useSelect'
import { SelectType, SelectValue } from '../../types/select'
import { elementRef, loadedChild, mergeRefs } from '../../utils/dom'
import { Button } from '../Button'
import { IconCheck } from './IconCheck'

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
    border?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    base10?: string
    title?: string
    selectDisabled?: string
    primaryBg?: string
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
      if (ref.current && ref.current.contains(e.target as Node)) return
      onOpenChange?.(false)
      if (openProp === undefined) setOpen(false)
    }
    document.addEventListener('click', handleOutsideClick)
    return () => document.removeEventListener('click', handleOutsideClick)
  }, [isOpen, openProp, onOpenChange])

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
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          base10: colors?.base10,
          title: colors?.title,
          selectDisabled: colors?.selectDisabled,
          primaryBg: colors?.primaryBg,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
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
        className={clsx(
          css({
            borderRadius: '8px',
            styleOrder: 2,
          }),
          className,
        )}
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
interface SelectContainerProps extends ComponentPropsWithoutRef<'div'> {
  showConfirmButton?: boolean
  confirmButtonText?: string
  x?: number
  y?: number
}
export const SelectContainer = forwardRef<HTMLDivElement, SelectContainerProps>(
  function SelectContainer(
    {
      children,
      showConfirmButton,
      confirmButtonText = '완료',
      x = 0,
      y = 0,
      ...props
    },
    forwardedRef,
  ) {
    const { open, setOpen, type, ref, listboxId, triggerId } = useSelect()
    const containerRef = useRef<HTMLDivElement>(null)
    // An effect rather than a callback ref returning cleanup, which React 18 ignores
    useEffect(() => {
      const el = containerRef.current
      if (!open || !ref.current || !el) return
      const combobox = ref.current

      // 요소가 움직일 때마다(스크롤, 리사이즈 등) 위치를 갱신하도록 이벤트를 등록합니다.
      const updatePosition = () => {
        const {
          height,
          x: comboboxX,
          y: comboboxY,
          top,
          left,
        } = combobox.getBoundingClientRect()

        // The container is fixed to the viewport, so it collides with the viewport
        const isOverflowBottom =
          top + height + 10 + y + el.offsetHeight > window.innerHeight

        const isOverflowRight = left + x + el.offsetWidth > window.innerWidth

        // One inset at a time: the other would keep a position from before
        if (isOverflowBottom) {
          el.style.top = ''
          el.style.bottom = `${window.innerHeight - comboboxY + 10}px`
        } else {
          el.style.bottom = ''
          el.style.top = `${comboboxY + height + 10 + y}px`
        }

        if (isOverflowRight)
          el.style.left = `${Math.max(comboboxX - el.offsetWidth + combobox.offsetWidth, 0) + x}px`
        else el.style.left = `${comboboxX + x}px`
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
      }
    }, [open, ref, x, y])

    // Opening moves focus to the selected option, or the first one
    useEffect(() => {
      if (!open) return
      const listbox = document.getElementById(listboxId)
      const option =
        listbox?.querySelector<HTMLElement>(
          '[role=option][aria-selected=true]:not([aria-disabled=true])',
        ) ??
        listbox?.querySelector<HTMLElement>(
          '[role=option]:not([aria-disabled=true])',
        )
      option?.focus()
    }, [open, listboxId])

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      // A list in this one has taken it
      if (e.defaultPrevented) return
      const listbox = e.currentTarget
      const options = Array.from(
        listbox.querySelectorAll<HTMLElement>(
          '[role=option]:not([aria-disabled=true])',
        ),
      ).filter((option) => option.closest('[role=listbox]') === listbox)
      const index = options.findIndex(
        (option) => option === document.activeElement,
      )
      const moves: Partial<Record<string, number>> = {
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: options.length - 1,
      }
      const next = moves[e.key]
      if (next !== undefined) {
        e.preventDefault()
        options[(next + options.length) % options.length]?.focus()
        return
      }
      const inner = !!listbox.parentElement?.closest('[role=listbox]')
      if (e.key === 'Escape' || (inner && e.key === 'ArrowLeft')) {
        e.preventDefault()
        setOpen(false)
        ref.current
          ?.querySelector<HTMLElement>('[aria-haspopup=listbox]')
          ?.focus()
      }
    }

    if (!open) return null
    return (
      <VStack
        aria-labelledby={props['aria-label'] ? undefined : triggerId}
        aria-multiselectable={type === 'checkbox' || undefined}
        bg="var(--inputBackground, var(--inputBg, light-dark(#FFF,#2E2E2E)))"
        border="1px solid var(--border, light-dark(#E4E4E4,#434343))"
        borderRadius="8px"
        bottom="-4px"
        boxShadow="0 2px 2px 0 var(--base10, var(--negative10, light-dark(#0000001A,#FFFFFF1A)))"
        boxSize="fit-content"
        gap="6px"
        id={listboxId}
        minW="232px"
        onKeyDown={handleKeyDown}
        p="10px"
        pos="fixed"
        role="listbox"
        styleOrder={1}
        userSelect="none"
        zIndex={1}
        {...props}
        // After the spread: positioning needs the container
        ref={mergeRefs(containerRef, forwardedRef)}
      >
        {children}
        {showConfirmButton && type === 'checkbox' && (
          <Flex justifyContent="end" w="100%">
            <Button
              className={css({
                textAlign: 'end',
                w: 'fit-content',
                px: '30px',
                py: '10px',
                typography: 'buttonS',
              })}
              onClick={() => setOpen(false)}
              variant="primary"
            >
              {confirmButtonText}
            </Button>
          </Flex>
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
}

export const SelectOption = forwardRef<HTMLDivElement, SelectOptionProps>(
  function SelectOption(
    {
      disabled,
      onClick,
      onKeyDown,
      children,
      value,
      showCheck = true,
      ...props
    },
    forwardedRef,
  ) {
    const { setOpen, setValue, value: selectedValue, type, ref } = useSelect()

    const handleClose = () => {
      if (type === 'checkbox') return
      setOpen(false)
      ref.current
        ?.querySelector<HTMLElement>('[aria-haspopup=listbox]')
        ?.focus()
    }

    // One that opens a list of its own, which stays open
    const opens = !!props['aria-haspopup']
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

    const changesOnHover = !disabled && !(type === 'radio' && isSelected)

    return (
      <Flex
        ref={forwardedRef}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            _hover: changesOnHover && {
              bg: 'var(--primaryBg, light-dark(#F4F3FA, #F4F3FA0D))',
            },
          },
        }}
        alignItems="center"
        aria-disabled={disabled}
        aria-selected={!!isSelected}
        borderRadius="6px"
        color={
          disabled
            ? 'var(--selectDisabled, light-dark(#C4C5D1, #45464D))'
            : isSelected
              ? 'var(--primary, light-dark(#674DC7, #8163E1))'
              : 'var(--title, light-dark(#1A1A1A,#FAFAFA))'
        }
        cursor={changesOnHover ? 'pointer' : 'default'}
        data-value={value}
        fontWeight={isSelected ? '700' : '400'}
        gap={
          {
            checkbox: '10px',
            radio: '6px',
            default: '0',
          }[type]
        }
        h="40px"
        onClick={disabled ? undefined : handleClick}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (disabled || e.defaultPrevented) return
          if (e.key !== 'Enter' && e.key !== ' ') return
          handleClick(opens ? e : undefined)
          e.preventDefault()
        }}
        px="10px"
        role="option"
        styleOrder={1}
        tabIndex={disabled ? undefined : -1}
        transition="background-color 0.1s ease-in-out"
        {...props}
      >
        {showCheck &&
          {
            checkbox: (
              <Box
                bg={
                  disabled
                    ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))'
                    : isSelected
                      ? 'var(--primary, light-dark(#674DC7, #8163E1))'
                      : 'var(--border, light-dark(#E4E4E4, #434343))'
                }
                borderRadius="4px"
                boxSize="18px"
                pos="relative"
                transition="background-color 0.1s ease-in-out"
              >
                {isSelected && (
                  <IconCheck
                    className={css({
                      color: disabled
                        ? 'var(--inputDisabledText, light-dark(#E5E5E5, #373737))'
                        : '#FFF',
                      position: 'absolute',
                      top: '55%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                    })}
                  />
                )}
              </Box>
            ),
            radio: (
              <>
                {isSelected && (
                  <Box
                    borderRadius="4px"
                    boxSize="18px"
                    pos="relative"
                    transition="background-color 0.1s ease-in-out"
                  >
                    <IconCheck
                      className={css({
                        position: 'absolute',
                        top: '55%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        color: 'inherit',
                      })}
                    />
                  </Box>
                )}
              </>
            ),
            default: null,
          }[type]}
        {children}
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
      bg="var(--border, light-dark(#E4E4E4,#434343))"
      h="1px"
      styleOrder={1}
      w="100%"
      {...props}
    />
  )
})
