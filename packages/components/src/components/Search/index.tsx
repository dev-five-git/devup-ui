'use client'

import { css } from '@devup-ui/react'
import { forwardRef, type KeyboardEvent, useRef } from 'react'

import { clearInput, mergeRefs } from '../../utils/dom'
import { IconSearch } from '../../utils/icons'
import { Button } from '../Button'
import { InputField, type InputProps } from '../Input'

export interface SearchProps extends Omit<InputProps, 'type' | 'labels'> {
  /** Called with the current query when the user presses Enter or the button */
  onSearch?: (value: string) => void
  /** Whether there is a button to search with */
  showButton?: boolean
  /** The text of the button, and the name of the one that clears */
  labels?: { clear?: string; search?: string }
}

const searchButton = css({
  borderRadius: '4px',
  fontSize: '14px',
  fontWeight: 600,
  h: '30px',
  letterSpacing: '-0.02em',
  lineHeight: '1.2',
  px: '20px',
  py: '0',
  styleOrder: 3,
  whiteSpace: 'nowrap',
})

/** The browser's own clear button and decoration, which would sit beside the Input clear button */
const nativeSearchParts = css({
  selectors: {
    '&::-webkit-search-cancel-button, &::-webkit-search-decoration': {
      appearance: 'none',
    },
  },
})

export const Search = forwardRef<HTMLInputElement, SearchProps>(function Search(
  {
    icon = <IconSearch />,
    onSearch,
    showButton = false,
    labels,
    disabled,
    onKeyDown,
    onClear,
    allowClear = true,
    className,
    enterKeyHint = 'search',
    // Its button would leave hardly any room for text otherwise
    width = showButton ? 300 : undefined,
    ...props
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null)
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e)
    // An Enter that confirms an IME composition (Korean, Japanese...) is not a search
    if (e.defaultPrevented || e.nativeEvent.isComposing) return
    const input = e.currentTarget
    if (e.key === 'Enter') {
      onSearch?.(input.value)
      return
    }
    if (
      e.key === 'Escape' &&
      allowClear &&
      input.value &&
      !input.readOnly &&
      !input.disabled
    ) {
      // Only an Escape that clears something is taken, so an empty search still lets it close a dialog
      e.preventDefault()
      clearInput(input)
      onClear?.()
    }
  }

  return (
    <InputField
      ref={mergeRefs(ref, inputRef)}
      allowClear={allowClear}
      className={`${nativeSearchParts} ${className || ''}`.trim()}
      disabled={disabled}
      end={
        showButton && (
          <Button
            className={searchButton}
            disabled={disabled}
            onClick={() => {
              const input = inputRef.current!
              onSearch?.(input.value)
              // As Enter does in a form
              input.form?.requestSubmit()
            }}
            variant="primary"
          >
            {labels?.search ?? 'Search'}
          </Button>
        )
      }
      enterKeyHint={enterKeyHint}
      icon={icon}
      labels={labels}
      onClear={onClear}
      onKeyDown={handleKeyDown}
      type="search"
      width={width}
      {...props}
    />
  )
})
