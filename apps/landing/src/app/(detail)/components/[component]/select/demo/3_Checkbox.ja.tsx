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
        {value.length > 0 ? value.join(', ') : 'オプションを選択'}
      </SelectTrigger>
      <SelectContainer confirmButtonText="完了" showConfirmButton>
        <SelectOption value="オプション1">オプション1</SelectOption>
        <SelectOption value="オプション2">オプション2</SelectOption>
        <SelectOption value="オプション3">オプション3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
