import {
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'

export default function Default() {
  return (
    <Select>
      <SelectTrigger>オプションを選択</SelectTrigger>
      <SelectContainer>
        <SelectOption value="option1">オプション1</SelectOption>
        <SelectOption value="option2">オプション2</SelectOption>
        <SelectOption value="option3">オプション3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
