import { Box } from '@devup-ui/react'
import {
  type ComponentProps,
  type ComponentType,
  type ElementType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react'

import { FieldPopup } from '../../utils/FieldPopup'
import { useFieldPopup } from '../../utils/useFieldPopup'

/** The button of a popup, which says `label` */
export interface PopupButtonProps extends ComponentProps<'button'> {
  label: string
  open: boolean
}

interface FooterPopupProps {
  label: string
  width: number | 'field'
  background: string
  button: ComponentType<PopupButtonProps>
  /** Items of a list */
  children: ReactNode
}

/** The item an arrow key, Home or End goes to from the one with focus */
function itemFor(key: string, items: HTMLElement[]) {
  const from = items.indexOf(document.activeElement as HTMLElement)
  if (key === 'ArrowDown') return items[(from + 1) % items.length]
  if (key === 'ArrowUp') return items.at(from - 1)
  if (key === 'Home') return items[0]
  if (key === 'End') return items.at(-1)
}

const itemsOf = (popup: HTMLElement) => [
  ...popup.querySelectorAll<HTMLElement>('a, button'),
]

/** Takes focus as it opens: what is chosen, or the first */
function PopupList({
  onChoose,
  children,
}: {
  onChoose: () => void
  children: ReactNode
}) {
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!listRef.current) return
    const items = itemsOf(listRef.current)
    const chosen = items.find((item) => item.hasAttribute('aria-current'))
    ;(chosen ?? items[0])?.focus({ preventScroll: true })
  }, [])

  return (
    <Box
      ref={listRef}
      as="ul"
      display="flex"
      flexDirection="column"
      gap="4px"
      listStyle="none"
      m="0"
      onClick={(event) => {
        if ((event.target as Element).closest('a, button')) onChoose()
      }}
      onKeyDown={(event) => {
        const next = itemFor(event.key, itemsOf(event.currentTarget))
        if (!next) return
        event.preventDefault()
        next.focus()
      }}
      p="4px"
      styleOrder={1}
    >
      {children}
    </Box>
  )
}

/** A list that a button opens under it, or over it at the end of a page */
export function FooterPopup({
  label,
  width,
  background,
  button: PopupButton,
  children,
}: FooterPopupProps) {
  const id = useId()
  const popup = useFieldPopup(false)
  const { open, toggle, rootRef, fieldRef, buttonRef } = popup

  return (
    <Box
      ref={rootRef}
      flexShrink="0"
      onBlur={popup.handleBlur}
      pos="relative"
      styleOrder={1}
      styleVars={{
        containerBackground: background,
        popupBorder: 'transparent',
      }}
    >
      <div ref={fieldRef}>
        <PopupButton
          ref={buttonRef}
          aria-controls={open ? id : undefined}
          aria-expanded={open}
          label={label}
          onClick={toggle}
          onKeyDown={(event) => {
            if (open || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            toggle()
          }}
          open={open}
        />
      </div>
      {(open || popup.leaving) && (
        <FieldPopup
          id={id}
          label={label}
          popup={popup}
          radius={4}
          role="group"
          width={width}
        >
          <PopupList key={popup.count} onChoose={popup.closeToButton}>
            {children}
          </PopupList>
        </FieldPopup>
      )}
    </Box>
  )
}

interface PopupItemProps extends ComponentProps<'a'> {
  as: ElementType
  chosen?: boolean
  /** Whether its name is in the middle */
  center?: boolean
}

export function PopupItem({
  as,
  chosen = false,
  center = false,
  ...props
}: PopupItemProps) {
  return (
    <Box
      _focusVisible={{
        bg: 'var(--footerItemHover)',
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': { _hover: { bg: 'var(--footerItemHover)' } },
      }}
      as={as}
      bg="transparent"
      border="none"
      borderRadius="2px"
      color="inherit"
      cursor="pointer"
      display="block"
      fontSize="14px"
      fontWeight={chosen ? 700 : 500}
      letterSpacing="-0.02em"
      lineHeight="18px"
      m="0"
      overflowWrap="anywhere"
      px="10px"
      py="8px"
      styleOrder={1}
      textAlign={center ? 'center' : 'left'}
      textDecoration="none"
      w="100%"
      {...props}
    />
  )
}
