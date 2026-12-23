import { Textarea } from '@devup-ui/components'

/**
 * **Rows**
 * It grows with its text. Use `rows` for how tall it is at least, and `maxRows` for how tall it gets before it scrolls.
 */
export default function Rows() {
  return (
    <Textarea
      aria-label="Notes"
      defaultValue={
        'It starts with two rows.\nIt grows as you type.\nThis is its third row,\nand the last one it grows to.\nMore than that scrolls.'
      }
      maxRows={4}
      rows={2}
    />
  )
}
