import {
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'

export default function Default() {
  return (
    <Select>
      <SelectTrigger>옵션 선택</SelectTrigger>
      <SelectContainer>
        <SelectOption value="option1">옵션 1</SelectOption>
        <SelectOption value="option2">옵션 2</SelectOption>
        <SelectOption value="option3">옵션 3</SelectOption>
      </SelectContainer>
    </Select>
  )
}
