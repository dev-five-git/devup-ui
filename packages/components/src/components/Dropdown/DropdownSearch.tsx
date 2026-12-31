import { Box, css, Input } from '@devup-ui/react'
import type { ComponentProps, Ref } from 'react'

import { clearSquare } from '../../utils/clearSquare'
import { clsx } from '../../utils/clsx'
import { IconSearch, IconX } from '../../utils/icons'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'

interface DropdownSearchProps extends Pick<
  ComponentProps<'input'>,
  'aria-activedescendant' | 'aria-controls' | 'onBlur' | 'onKeyDown'
> {
  inputRef: Ref<HTMLInputElement>
  value: string
  open: boolean
  labels: { search: string; clear: string }
  onSearch: (value: string) => void
}

/** What the options of a list are searched with, at the top of it */
export function DropdownSearch({
  inputRef,
  value,
  open,
  labels,
  onSearch,
  ...props
}: DropdownSearchProps) {
  return (
    // A press beside the text is one on it
    <Box
      _media={{ '(pointer: coarse)': { h: '47px' } }}
      alignItems="center"
      as="label"
      borderBottom="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      color="var(--inputIcon, light-dark(#75757F, #93939B))"
      cursor="text"
      display="flex"
      flexShrink="0"
      gap="8px"
      // The line around the list is a part of its 40px
      h="39px"
      px="11px"
      styleOrder={1}
    >
      <IconSearch />
      <Input
        {...props}
        ref={inputRef}
        _placeholder={{
          color: 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
          opacity: 1,
        }}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={labels.search}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        bg="transparent"
        border="none"
        className={clsx(pageFont, iosText)}
        color="var(--text, light-dark(#1B1B21, #FAFAFB))"
        // The reset has a pointer over what controls something else
        cursor="text"
        enterKeyHint="done"
        flex="1"
        fontSize="var(--dropdownText, 14px)"
        letterSpacing="-0.02em"
        lineHeight="20px"
        minW="0"
        onChange={(event) => onSearch(event.target.value)}
        // The field around it tells that it has the focus
        outline="none"
        p="0"
        placeholder={labels.search}
        role="combobox"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        spellCheck={false}
        styleOrder={1}
        // Tab goes on from the field while the list goes
        tabIndex={open ? undefined : -1}
        type="text"
        value={value}
      />
      {value && (
        <button
          aria-label={labels.clear}
          className={clsx(
            clearSquare,
            css({
              _before: { content: '""', inset: '-11px', pos: 'absolute' },
              bg: 'transparent',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              display: 'flex',
              flexShrink: 0,
              p: '0',
              pos: 'relative',
              styleOrder: 1,
            }),
          )}
          onClick={() => onSearch('')}
          // Escape and the keys that delete do so as well
          tabIndex={-1}
          type="button"
        >
          <IconX />
        </button>
      )}
    </Box>
  )
}
