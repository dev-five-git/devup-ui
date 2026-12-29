'use client'

import {
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'
import { useState } from 'react'

export default function Radio() {
  const [value, setValue] = useState('')

  return (
    <Select onChange={setValue} type="radio" value={value}>
      <SelectTrigger>{value || '옵션 선택'}</SelectTrigger>
      <SelectContainer>
        <SelectOption value="옵션 1">옵션 1</SelectOption>
        <SelectOption value="옵션 2">옵션 2</SelectOption>
        <SelectOption value="옵션 3">옵션 3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
