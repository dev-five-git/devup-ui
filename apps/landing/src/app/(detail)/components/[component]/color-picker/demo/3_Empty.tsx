import { ColorPicker } from '@devup-ui/components'

/**
 * **No color**
 * Without a color the panel starts from the main one of the theme, and takes it once it moves.
 */
export default function Empty() {
  return <ColorPicker aria-label="Accent" />
}
