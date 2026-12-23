import {
  Select,
  SelectContainer,
  SelectDivider,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'

/**
 * **Sub Menu**
 * Put a `Select` in the list of another one, with an option as its trigger. It opens beside the option, or in place of the list around it where neither side has room, as on a phone.
 */
export default function SubMenu() {
  return (
    <Select>
      <SelectTrigger>File</SelectTrigger>
      <SelectContainer>
        <SelectOption value="open">Open</SelectOption>
        <SelectOption value="copy">Make a copy</SelectOption>
        <SelectDivider />
        <Select>
          <SelectTrigger asChild>
            <SelectOption>Export as</SelectOption>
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
