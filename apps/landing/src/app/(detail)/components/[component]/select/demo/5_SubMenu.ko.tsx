import {
  Select,
  SelectContainer,
  SelectDivider,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'

export default function SubMenu() {
  return (
    <Select>
      <SelectTrigger>파일</SelectTrigger>
      <SelectContainer>
        <SelectOption value="open">열기</SelectOption>
        <SelectOption value="copy">복사본 만들기</SelectOption>
        <SelectDivider />
        <Select>
          <SelectTrigger asChild>
            <SelectOption>내보내기</SelectOption>
          </SelectTrigger>
          <SelectContainer>
            <SelectOption value="pdf">PDF</SelectOption>
            <SelectOption value="png">PNG</SelectOption>
            <SelectOption value="svg">SVG</SelectOption>
          </SelectContainer>
        </Select>
      </SelectContainer>
    </Select>
  )
}
