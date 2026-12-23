import { Uploader } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change what files are over it and the arc of one on its way (`primary`), the box (`background`), the line around it (`border`) and the rest.
 */
export default function Colors() {
  return (
    <Uploader
      aria-label="Receipts"
      colors={{
        background: 'light-dark(#F0FAF3, #1C2A20)',
        border: 'light-dark(#BFE3CA, #3C5A45)',
        icon: 'light-dark(#8FD3A3, #4F8A61)',
        primary: '#2CA353',
      }}
      multiple
    />
  )
}
