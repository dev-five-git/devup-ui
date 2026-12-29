import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('textarea', 'ja')

export default function Page() {
  return (
    <ComponentDoc Api={Api} component="textarea" Index={Index} locale="ja" />
  )
}
