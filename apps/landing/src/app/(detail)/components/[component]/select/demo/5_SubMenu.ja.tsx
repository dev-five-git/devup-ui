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
      <SelectTrigger>ファイル</SelectTrigger>
      <SelectContainer>
        <SelectOption value="open">開く</SelectOption>
        <SelectOption value="copy">コピーを作成</SelectOption>
        <SelectDivider />
        <Select>
          <SelectTrigger asChild>
            <SelectOption>エクスポート</SelectOption>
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
