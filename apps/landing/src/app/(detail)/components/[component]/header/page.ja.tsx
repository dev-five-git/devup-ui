import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('header', 'ja')

export default function Page() {
  return <ComponentDoc Api={Api} component="header" Index={Index} locale="ja" />
}
