'use client'

import {
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'
import { useState } from 'react'

export default function Checkbox() {
  const [value, setValue] = useState<string[]>([])

  const handleChange = (nextValue: string) => {
    if (value.includes(nextValue)) {
      setValue(value.filter((v) => v !== nextValue))
    } else {
      setValue([...value, nextValue])
    }
  }

  return (
    <Select onChange={handleChange} type="checkbox" value={value}>
      <SelectTrigger>
        {value.length > 0 ? value.join(', ') : '옵션 선택'}
      </SelectTrigger>
      <SelectContainer showConfirmButton>
        <SelectOption value="옵션 1">옵션 1</SelectOption>
        <SelectOption value="옵션 2">옵션 2</SelectOption>
        <SelectOption value="옵션 3">옵션 3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
