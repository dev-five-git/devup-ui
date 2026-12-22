import { ColorPicker } from '@devup-ui/components'

/**
 * **Opacity**
 * Use `alpha` for colors that can be transparent, which have eight digits.
 */
export default function Alpha() {
  return <ColorPicker alpha aria-label="Overlay" defaultValue="#774CC580" />
}
