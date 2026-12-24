'use client'

import { type ReactNode, useState } from 'react'

import { IconListFilter } from '../../utils/icons'
import { Select, SelectContainer, SelectOption, SelectTrigger } from '../Select'
import { HeadButton } from './HeadButton'
import type { TableFilter, TableLabels } from './types'

interface HeadFilterProps {
  filter: TableFilter
  labels: Required<TableLabels>
  /** The name of its column */
  name: string
  /** What is there to see of the name, which is nothing beside a button that sorts by the column */
  children?: ReactNode
}

/** A list of what to narrow a column down to. It counts once the user is done with it, and is as it was before in any other case */
export function HeadFilter({
  children,
  filter,
  labels,
  name,
}: HeadFilterProps) {
  const { onChange, options, value } = filter
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const count = value.length

  return (
    <Select
      onChange={(next) =>
        setDraft(
          draft.includes(next)
            ? draft.filter((one) => one !== next)
            : [...draft, next],
        )
      }
      onOpenChange={(next) => {
        if (next) setDraft(value)
        setOpen(next)
      }}
      open={open}
      type="checkbox"
      value={draft}
    >
      <SelectTrigger asChild>
        <HeadButton
          aria-label={
            count
              ? `${name}, ${labels.filtered(count)}`
              : children === undefined
                ? name
                : undefined
          }
          icon={<IconListFilter />}
          on={count > 0}
        >
          {children}
        </HeadButton>
      </SelectTrigger>
      <SelectContainer
        aria-label={name}
        confirmButtonText={labels.done}
        onConfirm={() => onChange(draft)}
        showConfirmButton
      >
        {options.map((option) => (
          <SelectOption
            key={option.value}
            disabled={option.disabled}
            value={option.value}
          >
            {option.label ?? option.value}
          </SelectOption>
        ))}
      </SelectContainer>
    </Select>
  )
}
