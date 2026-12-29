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
      <SelectTrigger>{value || 'オプションを選択'}</SelectTrigger>
      <SelectContainer>
        <SelectOption value="オプション1">オプション1</SelectOption>
        <SelectOption value="オプション2">オプション2</SelectOption>
        <SelectOption value="オプション3">オプション3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
