import { Box } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react'

import { FieldPopup } from '../../utils/FieldPopup'
import { IconChevronDown } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'
import { useFieldPopup } from '../../utils/useFieldPopup'

interface FooterPopupProps {
  /** Names the list, and is on its button without a `text` */
  label: string
  /** What is chosen */
  text?: string
  icon?: ReactNode
  /** Pixels */
  width: number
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
      p="3px"
      styleOrder={1}
    >
      {children}
    </Box>
  )
}

/** A list that a button opens under it, or over it at the end of a page */
export function FooterPopup({
  label,
  text = label,
  icon,
  width,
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
        containerBackground: 'var(--familysiteBg, #2A2A32)',
        popupBorder: 'var(--footerField, #43434C)',
      }}
    >
      <div ref={fieldRef}>
        <Box
          ref={buttonRef}
          _focusVisible={{
            outline: '2px solid var(--primaryFocus, #7B6CFE)',
            outlineOffset: '-1px',
          }}
          _media={{
            '(hover: hover)': { _hover: { bg: 'var(--white10, #2A2A32)' } },
          }}
          alignItems="center"
          aria-controls={open ? id : undefined}
          aria-expanded={open}
          aria-label={text === label ? undefined : `${label} ${text}`}
          as="button"
          bg="transparent"
          border="1px solid var(--footerField, #43434C)"
          borderRadius="8px"
          className={pageFont}
          color="var(--footerBody, #D4D4D9)"
          cursor="pointer"
          display="flex"
          fontSize="14px"
          fontWeight="400"
          gap="8px"
          h="40px"
          letterSpacing="-0.02em"
          lineHeight="20px"
          onClick={toggle}
          onKeyDown={(event) => {
            if (open || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            toggle()
          }}
          px="11px"
          py="0"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
          type="button"
          whiteSpace="nowrap"
        >
          {icon}
          <Box as="span" color="var(--footerTitle, #FFFFFF)" styleOrder={1}>
            {text}
          </Box>
          <Box
            _motionReduce={{ transition: 'none' }}
            as="span"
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
        </Box>
      </div>
      {(open || popup.leaving) && (
        <FieldPopup
          id={id}
          label={label}
          popup={popup}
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
}

/** As one of a dropdown in the dark theme, which a footer looks like in either */
export function PopupItem({ as, chosen = false, ...props }: PopupItemProps) {
  return (
    <Box
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, #7B6CFE)',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: { bg: !chosen && 'var(--familyHover, #43434C)' },
        },
        '(pointer: coarse)': { py: '14px' },
      }}
      as={as}
      bg={chosen ? '#766EFF38' : 'transparent'}
      border="none"
      borderRadius="8px"
      color={
        chosen ? 'var(--primaryText, #9E95FF)' : 'var(--familysiteTxt, #FAFAFB)'
      }
      cursor="pointer"
      display="block"
      fontSize="14px"
      fontWeight={chosen ? 600 : 400}
      letterSpacing="-0.02em"
      lineHeight="20px"
      m="0"
      overflowWrap="anywhere"
      px="8px"
      py="10px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      textAlign="left"
      textDecoration="none"
      w="100%"
      {...props}
    />
  )
}
