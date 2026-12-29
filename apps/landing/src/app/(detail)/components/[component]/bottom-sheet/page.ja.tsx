import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('bottom-sheet', 'ja')

export default function Page() {
  return (
    <ComponentDoc
      Api={Api}
      component="bottom-sheet"
      Index={Index}
      locale="ja"
    />
  )
}
