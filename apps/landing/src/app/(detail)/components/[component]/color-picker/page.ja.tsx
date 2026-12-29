import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('color-picker', 'ja')

export default function Page() {
  return (
    <ComponentDoc
      Api={Api}
      component="color-picker"
      Index={Index}
      locale="ja"
    />
  )
}
