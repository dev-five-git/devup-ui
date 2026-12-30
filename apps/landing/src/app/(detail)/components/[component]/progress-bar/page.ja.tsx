import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('progress-bar', 'ja')

export default function Page() {
  return (
    <ComponentDoc
      Api={Api}
      component="progress-bar"
      Index={Index}
      locale="ja"
    />
  )
}
