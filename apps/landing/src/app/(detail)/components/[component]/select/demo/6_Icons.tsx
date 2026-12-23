import {
  Select,
  SelectContainer,
  SelectDivider,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'

const PENCIL =
  'M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6L7 20.7a2 2 0 0 0 .8-.5ZM15 5l4 4'
const DOWNLOAD =
  'M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5'
const TRASH =
  'M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'

const icon = (path: string) => (
  <svg
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="2.25"
    viewBox="0 0 24 24"
  >
    <path d={path} />
  </svg>
)

/**
 * **Icons**
 * Use `icon` for an icon of 16px before the text of an option, and `danger` for an option that does what cannot be undone.
 */
export default function Icons() {
  return (
    <Select>
      <SelectTrigger>Actions</SelectTrigger>
      <SelectContainer>
        <SelectOption icon={icon(PENCIL)} value="rename">
          Rename
        </SelectOption>
        <SelectOption disabled icon={icon(DOWNLOAD)} value="download">
          Download
        </SelectOption>
        <SelectDivider />
        <SelectOption danger icon={icon(TRASH)} value="delete">
          Delete
        </SelectOption>
      </SelectContainer>
    </Select>
  )
}
